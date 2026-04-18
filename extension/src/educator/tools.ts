export type Snippet = { start: number; end: number; text: string };

export function extractEvidenceSnippets(text: string, maxSnippets: number): Snippet[] {
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 40);
  const out: Snippet[] = [];
  let offset = 0;
  for (const s of sentences.slice(0, maxSnippets)) {
    const idx = text.indexOf(s, offset);
    const start = idx >= 0 ? idx : 0;
    const end = start + s.length;
    out.push({ start, end, text: s.slice(0, 400) });
    offset = end;
  }
  return out;
}

export type CitationHit = { url: string; index: number };

export function citationScan(text: string): { hits: CitationHit[]; approxCitationCount: number } {
  const urlRe = /\bhttps?:\/\/[^\s)"']+/gi;
  const hits: CitationHit[] = [];
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(text)) !== null) {
    hits.push({ url: m[0], index: m.index });
  }
  const bracket = /\[[^\]]+\]\([^)]+\)/g;
  let n = 0;
  while (bracket.exec(text) !== null) n++;
  return { hits: hits.slice(0, 200), approxCitationCount: hits.length + n };
}

export type SegmentStat = { index: number; chars: number; avgWordLen: number; sentenceCount: number };

export function segmentBreakdown(text: string, numSegments: number): SegmentStat[] {
  const n = Math.max(1, Math.min(20, numSegments));
  const chunk = Math.ceil(text.length / n) || 1;
  const out: SegmentStat[] = [];
  for (let i = 0; i < n; i++) {
    const seg = text.slice(i * chunk, (i + 1) * chunk);
    const words = seg.trim().split(/\s+/).filter(Boolean);
    const avgWordLen = words.length ? words.reduce((a, w) => a + w.length, 0) / words.length : 0;
    const sentenceCount = seg.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
    out.push({
      index: i,
      chars: seg.length,
      avgWordLen: Math.round(avgWordLen * 100) / 100,
      sentenceCount,
    });
  }
  return out;
}
