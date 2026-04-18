import { describe, expect, it } from "vitest";
import { buildChainString, buildTraceExport } from "./trace";
import type { TraceEvent } from "./trace";

describe("trace serialization", () => {
  it("builds chainString in order", () => {
    const events: TraceEvent[] = [
      { type: "user_query", id: "1", t: 1, text: "Q" },
      { type: "assistant", id: "2", t: 2, text: "A" },
      { type: "tool_call", id: "3", t: 3, name: "t", argumentsJson: "{}" },
      { type: "tool_result", id: "4", t: 4, toolCallId: "tc", name: "t", resultJson: "{}" },
    ];
    expect(buildChainString(events)).toContain("Query:Q");
    expect(buildChainString(events)).toContain("LLM Response:A");
    expect(buildChainString(events)).toContain("Tool Call:t");
    expect(buildChainString(events)).toContain("Tool Result:t");
  });

  it("buildTraceExport appends final when summary provided", () => {
    const events: TraceEvent[] = [{ type: "user_query", id: "1", t: 1, text: "hi" }];
    const exp = buildTraceExport(events, "done");
    expect(exp.resultSummary).toBe("done");
    expect(exp.events.at(-1)?.type).toBe("final");
    expect(exp.chainString).toContain("Result:done");
  });
});
