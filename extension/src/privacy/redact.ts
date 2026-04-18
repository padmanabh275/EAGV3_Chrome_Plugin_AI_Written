/**
 * Client-side anonymization before sending text to remote APIs.
 */

const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE = /\b(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}\b/g;
const CC_LIKE = /\b(?:\d[ -]*?){13,16}\b/g;

export type RedactOptions = {
  maxLength: number;
  customRegexSources: string[];
};

export function compileCustomPatterns(sources: string[]): RegExp[] {
  const out: RegExp[] = [];
  for (const s of sources) {
    const t = s.trim();
    if (!t) continue;
    try {
      out.push(new RegExp(t, "g"));
    } catch {
      // skip invalid
    }
  }
  return out;
}

export function redactAndTruncate(text: string, opts: RedactOptions): { text: string; stats: RedactionStats } {
  let out = text;
  let emails = 0;
  let phones = 0;
  let cards = 0;
  let custom = 0;

  out = out.replace(EMAIL, () => {
    emails++;
    return "[REDACTED_EMAIL]";
  });
  out = out.replace(PHONE, () => {
    phones++;
    return "[REDACTED_PHONE]";
  });
  out = out.replace(CC_LIKE, () => {
    cards++;
    return "[REDACTED_NUMERIC]";
  });

  for (const re of compileCustomPatterns(opts.customRegexSources)) {
    out = out.replace(re, () => {
      custom++;
      return "[REDACTED_CUSTOM]";
    });
  }

  if (out.length > opts.maxLength) {
    const head = Math.floor(opts.maxLength * 0.55);
    const tail = opts.maxLength - head - 40;
    out = `${out.slice(0, head)}\n...[TRUNCATED ${out.length - opts.maxLength} chars]...\n${out.slice(-Math.max(tail, 0))}`;
  }

  return {
    text: out,
    stats: { emails, phones, cards, custom, truncated: text.length > opts.maxLength },
  };
}

export type RedactionStats = {
  emails: number;
  phones: number;
  cards: number;
  custom: number;
  truncated: boolean;
};
