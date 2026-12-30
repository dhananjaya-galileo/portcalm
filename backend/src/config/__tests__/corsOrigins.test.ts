import { describe, expect, it } from "vitest";
import { resolveCorsOrigins } from "../corsOrigins";

describe("resolveCorsOrigins", () => {
  it("returns only the configured list outside development", () => {
    expect(
      resolveCorsOrigins("https://a.example, https://b.example/", "https://front.example", false),
    ).toEqual(["https://a.example", "https://b.example"]);
  });

  it("never returns a wildcard or a reflect-all value", () => {
    for (const dev of [true, false]) {
      const out = resolveCorsOrigins("*", "https://front.example", dev);
      expect(out).not.toContain("*");
      expect(Array.isArray(out)).toBe(true);
    }
    expect(resolveCorsOrigins("*", undefined, false)).toEqual([]);
  });

  it("in development allows the configured origins, the frontend URL and localhost only", () => {
    const out = resolveCorsOrigins("*", "https://front.example", true);
    expect(out).toEqual(
      expect.arrayContaining(["https://front.example", "http://localhost:3000"]),
    );
    expect(out).not.toContain("https://evil.example");
  });

  it("does not repeat an origin", () => {
    const out = resolveCorsOrigins("http://localhost:3000", "http://localhost:3000", true);
    expect(out.filter((o) => o === "http://localhost:3000")).toHaveLength(1);
  });
});
