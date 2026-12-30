import { describe, it, expect } from "vitest";
import path from "path";
import PizZip from "pizzip";
import { DocumentService } from "../../../templateEngine/services/document.service";
import { splitAddress, splitAddressWithFullStop } from "../../../../utils/stringFormat.util";

const TEMPLATE = path.resolve(__dirname, "../../templates/Confirmation_Of_Salary_Increment.docx");

const paragraphs = (buf: Buffer) =>
  [...new PizZip(buf).file("word/document.xml")!.asText().matchAll(/<w:p[ >].*?<\/w:p>/gs)]
    .map((p) => [...p[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""))
    .filter((t) => t.trim());

describe("splitAddressWithFullStop (PP-566)", () => {
  it("ends the last line with one full stop and leaves earlier lines alone", () => {
    const lines = splitAddressWithFullStop("12 Galle Road, Colombo 02");
    expect(lines[lines.length - 1]).toMatch(/Colombo 02\.$/);
    expect(lines.slice(0, -1)).toEqual(splitAddress("12 Galle Road, Colombo 02").slice(0, -1));
  });

  it("does not double up an existing full stop or comma", () => {
    expect(splitAddressWithFullStop("1 A Road, Colombo 02.").at(-1)).toMatch(/02\.$/);
    expect(splitAddressWithFullStop("1 A Road, Colombo 02.").at(-1)).not.toMatch(/\.\.$/);
    expect(splitAddressWithFullStop("1 A Road, Colombo 02,").at(-1)).toMatch(/02\.$/);
  });

  it("returns no lines for an empty address", () => {
    expect(splitAddressWithFullStop("")).toEqual([]);
  });
});

describe("Confirmation_Of_Salary_Increment.docx address block", () => {
  it("renders the address with a full stop after the last line", () => {
    const buf = DocumentService.generateDocxBuffer(TEMPLATE, {
      employee_full_name: "Test Person",
      employee_address: splitAddressWithFullStop("12 Galle Road, Kollupitiya, Colombo 02"),
    });
    const t = paragraphs(buf);
    const last = t.find((l) => /Colombo 02/i.test(l));
    expect(last).toBeDefined();
    expect(last!.trim()).toMatch(/02\.$/);
    // no other address line carries a stray full stop
    expect(t.filter((l) => /Galle Road/i.test(l) && /\.$/.test(l.trim()))).toEqual([]);
  });
});
