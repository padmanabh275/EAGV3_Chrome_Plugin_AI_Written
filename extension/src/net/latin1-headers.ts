/**
 * Chrome's `fetch()` rejects `Headers` / `RequestInit.headers` values outside ISO-8859-1
 * (U+0000–U+00FF). User-configured detector headers often include smart quotes or other Unicode.
 */
export function toLatin1HeaderString(s: string): string {
  return Array.from(s)
    .map((ch) => {
      const cp = ch.codePointAt(0)!;
      return cp <= 0xff ? ch : "?";
    })
    .join("");
}

/** Build a plain Record safe to pass as `fetch(..., { headers })`. */
export function sanitizeHeadersRecord(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const name = toLatin1HeaderString(String(k)).trim();
    if (!name) continue;
    const val =
      v === null || v === undefined ? "" : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : JSON.stringify(v);
    out[name] = toLatin1HeaderString(val);
  }
  return out;
}
