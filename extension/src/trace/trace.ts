export type TraceEvent =
  | {
      type: "user_query";
      id: string;
      t: number;
      text: string;
    }
  | {
      type: "assistant";
      id: string;
      t: number;
      text: string;
    }
  | {
      type: "tool_call";
      id: string;
      t: number;
      name: string;
      argumentsJson: string;
    }
  | {
      type: "tool_result";
      id: string;
      t: number;
      toolCallId: string;
      name: string;
      resultJson: string;
    }
  | {
      type: "final";
      id: string;
      t: number;
      summaryJson: string;
    };

export type TraceExport = {
  events: TraceEvent[];
  chainString: string;
  resultSummary?: string;
};

function esc(s: string): string {
  return s.replaceAll("→", "->").replaceAll("\n", " ");
}

function segmentForEvent(ev: TraceEvent): string {
  switch (ev.type) {
    case "user_query":
      return `Query:${esc(ev.text)}`;
    case "assistant":
      return `LLM Response:${esc(ev.text)}`;
    case "tool_call":
      return `Tool Call:${ev.name}(${esc(ev.argumentsJson)})`;
    case "tool_result":
      return `Tool Result:${ev.name}:${esc(ev.resultJson)}`;
    case "final":
      return `Result:${esc(ev.summaryJson)}`;
    default:
      return "";
  }
}

export function buildChainString(events: TraceEvent[]): string {
  return events.map(segmentForEvent).join("→");
}

export function buildTraceExport(events: TraceEvent[], resultSummary?: string): TraceExport {
  const finalEvents = [...events];
  if (resultSummary) {
    finalEvents.push({
      type: "final",
      id: crypto.randomUUID(),
      t: Date.now(),
      summaryJson: resultSummary,
    });
  }
  return {
    events: finalEvents,
    chainString: buildChainString(finalEvents),
    resultSummary,
  };
}

export function newTrace(): { events: TraceEvent[]; push: (e: Omit<TraceEvent, "id" | "t"> & Partial<Pick<TraceEvent, "id" | "t">>) => void } {
  const events: TraceEvent[] = [];
  return {
    events,
    push(ev) {
      const base = { id: ev.id ?? crypto.randomUUID(), t: ev.t ?? Date.now() } as const;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      events.push({ ...ev, ...base } as TraceEvent);
    },
  };
}
