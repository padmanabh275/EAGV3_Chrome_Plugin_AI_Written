import { describe, expect, it } from "vitest";
import { redactAndTruncate } from "./redact";

describe("redactAndTruncate", () => {
  it("redacts email, phone-like, and cc-like patterns", () => {
    const input = "Mail me at a@b.co and call 555-123-4567 or 4111111111111111 end.";
    const { text, stats } = redactAndTruncate(input, { maxLength: 10_000, customRegexSources: [] });
    expect(text).not.toContain("@");
    expect(text).toContain("[REDACTED_EMAIL]");
    expect(stats.emails).toBe(1);
    expect(stats.phones).toBeGreaterThanOrEqual(1);
    expect(stats.cards).toBeGreaterThanOrEqual(1);
  });

  it("applies custom regex sources", () => {
    const { text } = redactAndTruncate("secretword here", {
      maxLength: 1000,
      customRegexSources: ["secretword"],
    });
    expect(text).toContain("[REDACTED_CUSTOM]");
    expect(text).not.toContain("secretword");
  });

  it("truncates beyond maxLength", () => {
    const input = "x".repeat(5000);
    const { text, stats } = redactAndTruncate(input, { maxLength: 2000, customRegexSources: [] });
    expect(text.length).toBeLessThanOrEqual(2100);
    expect(stats.truncated).toBe(true);
  });
});
