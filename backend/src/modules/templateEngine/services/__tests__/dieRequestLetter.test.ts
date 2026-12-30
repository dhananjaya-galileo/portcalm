import { describe, it, expect } from "vitest";
import path from "path";
import PizZip from "pizzip";
import { DocumentService } from "../document.service";

const text = (buf: Buffer) =>
  new PizZip(buf).file("word/document.xml")!.asText().replace(/<[^>]+>/g, "");

describe("DIE request letter wording (PP-1339 items 4 to 6)", () => {
  const template = path.resolve(__dirname, "../../../visa/templates/Request_Letter_to_DIE.docx");
  const out = text(
    DocumentService.generateDocxBuffer(template, {
      id: "19", id_suffix: "th", id_my: "November 2026",
      pcec_ref_no: "CPCEC/DIE/4315/NI/RK", no_of_employees: 11,
      tr: [{ sl_no: 1, full_name: "calvin", designation: "associate", passport_no: "X3106736",
             nationality: "indonesian", ced: "10", ced_suffix: "th", ced_my: "November 2028" }],
      sign: "", sign_name: "", sign_deg: "",
    }),
  );

  it("uses the corrected header and salutation", () => {
    expect(out).toContain("Visa Type");
    expect(out).not.toContain("VISA Type");
    expect(out).toContain("Dear Sir / Madam,");
    expect(out).not.toContain("Dear Sir, Madam,");
  });

  it("capitalises Landing Endorsement everywhere it appears", () => {
    expect(out).toContain("Landing Endorsement");
    expect(out).not.toMatch(/landing endorsement/);
  });
});
