import { describe, expect, it } from "vitest";
import { hasPdfSignature } from "../pdf-buffer.util";

describe("hasPdfSignature", () => {
  it("is true for PDF bytes", () => {
    expect(hasPdfSignature(Buffer.from("%PDF-1.7 rest"))).toBe(true);
  });
  it("is false for a docx (zip) file", () => {
    expect(hasPdfSignature(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]))).toBe(false);
  });
  it("is false for short or empty buffers", () => {
    expect(hasPdfSignature(Buffer.alloc(0))).toBe(false);
    expect(hasPdfSignature(Buffer.from("%PDF"))).toBe(false);
  });
});
