import { describe, expect, it } from "vitest";
import { normalizeOpenAiApiKey } from "./openai-key";

describe("normalizeOpenAiApiKey", () => {
  it("trims whitespace", () => {
    expect(normalizeOpenAiApiKey("  sk-x  ")).toBe("sk-x");
  });

  it("removes BOM and zero-width characters", () => {
    const key = "sk-test";
    expect(normalizeOpenAiApiKey(`\uFEFF${key}`)).toBe(key);
    expect(normalizeOpenAiApiKey(`${key}\u200B`)).toBe(key);
  });

  it("unwraps one layer of quotes", () => {
    expect(normalizeOpenAiApiKey('"sk-abc"')).toBe("sk-abc");
    expect(normalizeOpenAiApiKey("'sk-abc'")).toBe("sk-abc");
  });

  it("strips Bearer prefix", () => {
    expect(normalizeOpenAiApiKey("Bearer sk-abc")).toBe("sk-abc");
  });

  it("extracts key from a line of pasted text", () => {
    expect(normalizeOpenAiApiKey('Key: sk-proj-AbCdEfGh123456789012')).toBe("sk-proj-AbCdEfGh123456789012");
  });

  it("prefers the line that contains sk-", () => {
    const blob = "noise\nsk-second-line-key\n";
    expect(normalizeOpenAiApiKey(blob)).toBe("sk-second-line-key");
  });

  it("when several sk- tokens exist, keeps the longest (real key vs noise)", () => {
    const blob = '{"x":"sk-short","secret":"sk-thisOneIsMuchLonger12345678901234567890"}';
    expect(normalizeOpenAiApiKey(blob)).toBe("sk-thisOneIsMuchLonger12345678901234567890");
  });
});
