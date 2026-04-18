import { OPENAI_TOOLS } from "./openai-tools";
import { normalizeOpenAiApiKey } from "../net/openai-key";
import type { TraceEvent } from "../trace/trace";

type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type AgentTraceSink = (event: Omit<TraceEvent, "id" | "t"> & Partial<Pick<TraceEvent, "id" | "t">>) => void;

export async function runOpenAiAgentLoop(opts: {
  apiKey: string;
  /** Resolved base URL, e.g. https://api.openai.com/v1 (no trailing slash). */
  apiBaseUrl: string;
  model: string;
  userQuery: string;
  /** Shorter line for the visible “what we asked” timeline; full `userQuery` still goes to the model. */
  displayUserQuery?: string;
  analysisText: string;
  trace: AgentTraceSink;
  toolExecutor: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  maxTurns?: number;
}): Promise<string> {
  const maxTurns = opts.maxTurns ?? 10;
  const apiKey = normalizeOpenAiApiKey(opts.apiKey);
  const system = [
    "You help everyday readers understand whether text on a webpage might be AI-generated or heavily AI-edited.",
    "You have tools that look at writing style signals, links, how text is split into chunks, and optional third-party detector scores if the user configured them.",
    "Always run the relevant tools before your final answer. Never invent tool results.",
    "Final answers must be plain language: short paragraphs, honest about uncertainty, no raw JSON blocks.",
  ].join(" ");

  const messages: ChatMessage[] = [
    { role: "system", content: system },
    {
      role: "user",
      content: `Task instructions:\n${opts.userQuery}\n\n---\nVisible text from the page (already trimmed for privacy where possible):\n${opts.analysisText}`,
    },
  ];

  opts.trace({ type: "user_query", text: opts.displayUserQuery ?? opts.userQuery });

  for (let turn = 0; turn < maxTurns; turn++) {
    const res = await fetch(`${opts.apiBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        // Keys are ASCII; avoid Latin-1 sanitizer here so BOM/ZWSP never become "?" and break auth.
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: opts.model.trim(),
        messages,
        tools: OPENAI_TOOLS,
        tool_choice: "auto",
        temperature: 0.2,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 800)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { role: string; content?: string | null; tool_calls?: ToolCall[] } }>;
    };
    const msg = data.choices?.[0]?.message;
    if (!msg) throw new Error("OpenAI response missing choices[0].message");

    const assistantContent = msg.content ?? "";
    const toolCalls = msg.tool_calls;

    messages.push({
      role: "assistant",
      content: msg.content ?? null,
      tool_calls: toolCalls,
    });

    if (assistantContent.trim()) {
      opts.trace({ type: "assistant", text: assistantContent });
    }

    if (!toolCalls?.length) {
      return assistantContent || "(no textual reply)";
    }

    for (const tc of toolCalls) {
      const name = tc.function.name;
      let args: Record<string, unknown> = {};
      try {
        args = tc.function.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
      } catch {
        args = { parseError: true };
      }

      opts.trace({
        type: "tool_call",
        name,
        argumentsJson: JSON.stringify(args),
      });

      let result: unknown;
      try {
        result = await opts.toolExecutor(name, args);
      } catch (e) {
        result = { error: e instanceof Error ? e.message : String(e) };
      }

      const resultJson = JSON.stringify(result);

      opts.trace({
        type: "tool_result",
        toolCallId: tc.id,
        name,
        resultJson,
      });

      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: resultJson,
      });
    }
  }

  throw new Error(`Agent exceeded max turns (${maxTurns})`);
}
