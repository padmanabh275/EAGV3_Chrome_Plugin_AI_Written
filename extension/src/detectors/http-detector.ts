import type { HttpDetectorProfile } from "../messaging/types";
import { sanitizeHeadersRecord } from "../net/latin1-headers";
import type { DetectorProvider, DetectorResult } from "./types";
import { asNumber, asString, getByDotPath } from "./json-path";

async function ensureOptionalOriginPermission(urlStr: string): Promise<boolean> {
  try {
    const u = new URL(urlStr);
    const origin = `${u.protocol}//${u.host}/*`;
    const has = await chrome.permissions.contains({ origins: [origin] });
    if (has) return true;
    return await chrome.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

/** Insert user text into a JSON body template safely (expects a `{{TEXT}}` placeholder). */
function applyTemplate(tpl: string, text: string): string {
  if (!tpl.includes("{{TEXT}}")) return tpl;
  const inner = JSON.stringify(text).slice(1, -1);
  return tpl.replaceAll("{{TEXT}}", inner);
}

export function createHttpDetectorProvider(
  id: string,
  profile: HttpDetectorProfile,
): DetectorProvider | null {
  if (!profile.enabled || !profile.url.trim()) return null;

  return {
    id,
    name: profile.name || id,
    weight: profile.weight,
    async analyze(text: string): Promise<DetectorResult> {
      const ok = await ensureOptionalOriginPermission(profile.url);
      if (!ok) {
        return {
          provider: id,
          score: null,
          error: "Host permission not granted for detector URL",
        };
      }
      let headers: Record<string, string> = {};
      try {
        const parsed = JSON.parse(profile.headersJson || "{}") as Record<string, unknown>;
        headers = sanitizeHeadersRecord(parsed);
      } catch {
        return { provider: id, score: null, error: "Invalid headers JSON" };
      }

      let body: string | undefined;
      if (profile.method === "POST") {
        body = applyTemplate(profile.bodyTemplate, text);
      }

      const url =
        profile.method === "GET"
          ? `${profile.url}${profile.url.includes("?") ? "&" : "?"}text=${encodeURIComponent(text)}`
          : profile.url;

      try {
        const res = await fetch(url, {
          method: profile.method,
          headers,
          body: profile.method === "POST" ? body : undefined,
        });
        const txt = await res.text();
        let json: unknown;
        try {
          json = JSON.parse(txt) as unknown;
        } catch {
          return {
            provider: id,
            score: null,
            error: `Non-JSON response (${res.status})`,
            rawSnippet: txt.slice(0, 500),
          };
        }
        const scoreRaw = getByDotPath(json, profile.scoreJsonPath);
        let score = asNumber(scoreRaw);
        if (score !== null && score > 1 && score <= 100) score = score / 100;
        if (score !== null && (score < 0 || score > 1)) score = null;

        const labelPath = profile.labelJsonPath;
        const label = labelPath ? asString(getByDotPath(json, labelPath)) : null;

        return {
          provider: id,
          score,
          label,
          rawSnippet: JSON.stringify(json).slice(0, 800),
        };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        return { provider: id, score: null, error: msg };
      }
    },
  };
}
