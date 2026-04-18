/** Short label shown in the side panel “what we asked” timeline. */
export const SCAN_TRACE_LABEL = "Scan this webpage for AI-style writing.";

export function buildScanInstructions(params: {
  pageUrl: string;
  pageTitle: string;
  redactionSummary: string;
  optionalReaderNote?: string;
}): string {
  const parts = [
    "Your job: help a non-expert reader decide how likely it is that the visible text was produced or heavily edited by AI.",
    "Use every tool you are given (style checks, links, structure, optional detector scores) before you conclude.",
    "In your final answer, use plain language and short sections. Suggested headings: “What we looked at”, “What stood out”, “How sure we are”.",
    "Do not claim certainty you do not have. Avoid jargon and raw JSON in the final answer.",
    "",
    `Page title: ${params.pageTitle}`,
    `Page address: ${params.pageUrl}`,
    `Privacy note: ${params.redactionSummary}`,
  ];
  if (params.optionalReaderNote?.trim()) {
    parts.push("", `Optional note from the reader: ${params.optionalReaderNote.trim()}`);
  }
  return parts.join("\n");
}
