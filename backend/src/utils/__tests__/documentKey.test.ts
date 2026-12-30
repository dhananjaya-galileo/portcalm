import { describe, expect, it } from "vitest";
import { canonicalKey, keyVariants } from "../documentKey";

describe("canonicalKey", () => {
  it("accepts a normal key and trims it", () => {
    expect(canonicalKey("  candidates/abc/NIC_123.pdf ")).toBe("candidates/abc/NIC_123.pdf");
  });
  it.each([
    ["parent segment", "candidates/../employees/x/NIC_1.pdf"],
    ["leading slash", "/candidates/abc/NIC_1.pdf"],
    ["backslash", "candidates\\abc\\NIC_1.pdf"],
    ["empty", "   "],
  ])("rejects %s", (_n, key) => {
    expect(canonicalKey(key)).toBeNull();
  });
  it("rejects non-strings", () => {
    expect(canonicalKey(undefined)).toBeNull();
    expect(canonicalKey(["a", "b"])).toBeNull();
  });
});

describe("keyVariants", () => {
  it("adds the prefixed and unprefixed spelling", () => {
    const v = keyVariants("candidates/a/NIC_1.pdf", "uat");
    expect(v).toContain("candidates/a/NIC_1.pdf");
    expect(v).toContain("uat/candidates/a/NIC_1.pdf");
    const w = keyVariants("uat/candidates/a/NIC_1.pdf", "/uat/");
    expect(w).toContain("candidates/a/NIC_1.pdf");
  });
  it("adds single and double URL-decoded spellings", () => {
    const v = keyVariants("candidates/a/My%2520File_1.pdf", "");
    expect(v).toContain("candidates/a/My%20File_1.pdf");
    expect(v).toContain("candidates/a/My File_1.pdf");
  });
  it("survives malformed encoding", () => {
    expect(keyVariants("candidates/a/100%_1.pdf", "")).toEqual(["candidates/a/100%_1.pdf"]);
  });
  it("never returns a key with a parent segment", () => {
    expect(keyVariants("a/%2e%2e/b", "").some((k) => k.includes(".."))).toBe(false);
  });
});
