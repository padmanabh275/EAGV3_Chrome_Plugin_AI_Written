import { describe, expect, it } from "vitest";
import { sanitizeHeadersRecord, toLatin1HeaderString } from "./latin1-headers";

describe("toLatin1HeaderString", () => {
  it("passes ASCII through", () => {
    expect(toLatin1HeaderString("Bearer sk-abc")).toBe("Bearer sk-abc");
  });

  it("replaces non Latin-1 code points", () => {
    expect(toLatin1HeaderString("a\u2019b")).toBe("a?b");
    expect(toLatin1HeaderString("π")).toBe("?");
  });

  it("keeps U+00FF", () => {
    expect(toLatin1HeaderString("\xff")).toBe("\xff");
  });
});

describe("sanitizeHeadersRecord", () => {
  it("coerces values and sanitizes keys", () => {
    const h = sanitizeHeadersRecord({
      "X-Test": "ok\u2019",
      Authorization: 123,
    });
    expect(h["X-Test"]).toBe("ok?");
    expect(h.Authorization).toBe("123");
  });
});
