export const OPENAI_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "run_detector_ensemble",
      description:
        "If the reader added optional detector websites in settings, call this to get their combined score. If none are set, you still get a clear note.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string", description: "Short reason for calling this tool" },
        },
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "extract_evidence_snippets",
      description: "Pull a few longer quotes from the page so you can describe writing style in plain language.",
      parameters: {
        type: "object",
        properties: {
          maxSnippets: { type: "integer", minimum: 1, maximum: 12 },
        },
        required: ["maxSnippets"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "citation_scan",
      description: "List links on the page so you can mention sources or lack of sources in simple terms.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "segment_breakdown",
      description: "See whether the page text is very uniform from start to end (one simple signal among many).",
      parameters: {
        type: "object",
        properties: {
          numSegments: { type: "integer", minimum: 2, maximum: 12 },
        },
        required: ["numSegments"],
      },
    },
  },
];
