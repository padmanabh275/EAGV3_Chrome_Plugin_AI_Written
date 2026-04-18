import { normalizeOpenAiApiKey } from "../net/openai-key";
import { resolveOpenAiV1Base } from "./openai-endpoint";

export type VerifyOpenAiResult =
  | { ok: true }
  | { ok: false; status: number; detail: string };

/**
 * Lightweight auth check (lists one model). Uses the same host as chat completions.
 */
export async function verifyOpenAiCredentials(params: {
  apiKey: string;
  apiBaseUrl?: string;
}): Promise<VerifyOpenAiResult> {
  const key = normalizeOpenAiApiKey(params.apiKey);
  if (!key) {
    return { ok: false, status: 0, detail: "No API key found after cleaning the field (paste the key from platform.openai.com)." };
  }

  const base = resolveOpenAiV1Base(params.apiBaseUrl);
  const url = `${base}/models?limit=1`;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${key}`,
      },
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, detail: text.slice(0, 900) };
    }
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, status: 0, detail: `Network error calling ${url}: ${msg}` };
  }
}
