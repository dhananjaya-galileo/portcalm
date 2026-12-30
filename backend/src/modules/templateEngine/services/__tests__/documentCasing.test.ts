import { describe, it, expect } from "vitest";
import path from "path";
import PizZip from "pizzip";
import { DocumentService } from "../document.service";

const text = (buf: Buffer) =>
  new PizZip(buf).file("word/document.xml")!.asText().replace(/<[^>]+>/g, "");

describe("Word letters keep supplied casing except names and titles (PP-1339)", () => {
  const template = path.resolve(__dirname, "../../../visa/templates/PCEC_LE.docx");
  const out = text(
    DocumentService.generateDocxBuffer(template, {
      id: "05", id_suffix: "th", id_my: "april 2026",
      req_no: "CPCEC/DIE/4315/NI/RK",
      tr: [{ sl_no: 1, full_name: "john SMITH", designation: "data analyst", passport_no: "AB123456",
             nationality: "indian", ced: "04", ced_suffix: "th", ced_my: "may 2027" }],
      ceo_sign: "", ceo_name: "ceo name",
    }),
  );

  it("keeps the reference number and ordinal suffix exactly as supplied", () => {
    expect(out).toContain("CPCEC/DIE/4315/NI/RK");
    expect(out).toContain("05th");
    expect(out).toContain("04th");
    expect(out).not.toMatch(/\dTh\b/);
  });

  it("still capitalises names and designations (PP-1018)", () => {
    expect(out).toContain("John Smith");
    expect(out).toContain("Data Analyst");
    expect(out).toContain("AB123456");
  });
});
