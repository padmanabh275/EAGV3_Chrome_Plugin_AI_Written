/**
 * From a large paste (JSON, emails, etc.), pick the longest token that looks like an OpenAI secret.
 */
export function extractLongestOpenAiSecretToken(full: string): string | null {
  const re = /\b(sk-proj-[A-Za-z0-9_-]+|sk-[A-Za-z0-9_-]+)\b/g;
  let best: string | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(full)) !== null) {
    const tok = m[1];
    if (!best || tok.length > best.length) best = tok;
  }
  return best;
}

/**
 * OpenAI keys are ASCII, but copy/paste often adds BOM, zero-width spaces, wrapping quotes,
 * a `Bearer ` prefix, or extra words around the token. Those break auth.
 */
export function normalizeOpenAiApiKey(raw: string): string {
  let s = raw.replace(/^\uFEFF/, "").trim();
  s = s.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "");

  if (/^bearer\s+/i.test(s)) {
    s = s.replace(/^bearer\s+/i, "").trim();
  }

  while (true) {
    const t = s.trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      s = t.slice(1, -1).trim();
      continue;
    }
    break;
  }

  const fromWhole = extractLongestOpenAiSecretToken(s);
  if (fromWhole) {
    return fromWhole;
  }

  const lines = s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const keyLine = lines.find((l) => /\bsk-/.test(l)) ?? lines[0] ?? s;
  s = keyLine;

  const extracted = s.match(/\b(sk-proj-[A-Za-z0-9_-]+|sk-[A-Za-z0-9_-]+)\b/);
  if (extracted) {
    return extracted[1];
  }

  return s.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "").trim();
}
