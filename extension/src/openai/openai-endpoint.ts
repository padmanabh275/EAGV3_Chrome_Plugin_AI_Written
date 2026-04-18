const DEFAULT_V1 = "https://api.openai.com/v1";

/** Normalize user-configured OpenAI API root (must end up as …/v1 with no trailing slash). */
export function resolveOpenAiV1Base(raw: string | undefined): string {
  const t = raw?.trim();
  if (!t) return DEFAULT_V1;
  return t.replace(/\/$/, "");
}
