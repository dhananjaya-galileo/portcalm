import { describe, it, expect } from "vitest";
import { contentDisposition } from "../contentDisposition";

describe("contentDisposition (PP-1248)", () => {
  it("keeps a plain name readable", () => {
    expect(contentDisposition("Birth Certificate_123.pdf")).toBe(
      `inline; filename="Birth Certificate_123.pdf"; filename*=UTF-8''Birth%20Certificate_123.pdf`,
    );
  });
  it("produces a header value Node accepts for non-Latin-1 names", () => {
    const v = contentDisposition("සහතිකය – certificate.pdf");
    expect(/^[\x20-\x7E]+$/.test(v)).toBe(true);
    expect(v).toContain("filename*=UTF-8''");
  });
  it("neutralises quotes and line breaks", () => {
    const v = contentDisposition('a"b\r\nSet-Cookie: x=1.pdf', "attachment");
    expect(v.startsWith("attachment;")).toBe(true);
    expect(v).not.toMatch(/[\r\n]/);
    expect(v.split('"')).toHaveLength(3); // only the two delimiters
  });
  it("falls back when the name is empty", () => {
    expect(contentDisposition("")).toContain('filename="document"');
  });
});
