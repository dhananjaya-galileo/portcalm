import { describe, it, expect } from "vitest";
import path from "path";
import PizZip from "pizzip";
import { DocumentService } from "../../../templateEngine/services/document.service";

const template = path.resolve(__dirname, "../../templates/internal_transfer_letter.docx");

const fields = {
  letter_date: "5th December 2026",
  full_name: "Test Employee",
  address: ["12 Test Lane", "Colombo 05"],
  salutation: "Mr. Employee",
  agreement_date: "15th March 2024",
  current_client: "Client One",
  effective_date: "1st January 2027",
  new_client: "Client Two",
  office_location: "Kandy",
  contract_end_date: "31st December 2027",
  sign: "<%%sign%>",
  sign_name: "<%sign_name%>",
  sign_deg: "<%sign_deg%>",
  sign_employee: "<%sign_employee%>",
  acknowledgement_date: "<%acknowledgement_date%>",
};

const render = () => DocumentService.generateDocxBuffer(template, fields);
const parts = (buf: Buffer) => {
  const zip = new PizZip(buf);
  return Object.keys(zip.files)
    .filter((n) => /^word\/(document|styles|header\d|footer\d)\.xml$/.test(n))
    .map((n) => ({ name: n, xml: zip.file(n)!.asText() }));
};

describe("internal transfer letter template (PP-1063)", () => {
  const buf = render();
  const text = parts(buf).find((p) => p.name === "word/document.xml")!.xml.replace(/<[^>]+>/g, "");

  it("prints the employee's agreement date in both places, never the hard-coded one", () => {
    expect(text).not.toContain("01st October 2025");
    expect(text.split("15th March 2024").length - 1).toBe(2);
  });

  it("has no stray full stop after the office location", () => {
    expect(text).toContain("Kandy with effect");
    expect(text).not.toContain("Kandy. with");
  });

  it("uses Times New Roman only (no Georgia, so no server font dependency)", () => {
    for (const p of parts(buf)) expect(p.xml, p.name).not.toContain("Georgia");
  });

  it("keeps the signature block together with the closing line", () => {
    const xml = parts(buf).find((p) => p.name === "word/document.xml")!.xml;
    const paras = xml.match(/<w:p[ >](?:(?!<\/w:p>).)*<\/w:p>/gs)!;
    const idx = paras.findIndex((p) => p.replace(/<[^>]+>/g, "").includes("Yours faithfully"));
    expect(idx).toBeGreaterThan(-1);
    for (let i = idx; i < idx + 5; i++) expect(paras[i]).toContain("<w:keepNext/>");
  });
  it("prints the signatory name and designation in Times New Roman, not a monospace style", () => {
    const xml = parts(buf).find((p) => p.name === "word/document.xml")!.xml;
    expect(xml).not.toContain("SourceText");
    expect(xml).not.toContain("PreformattedText");
    const paras = xml.match(/<w:p[ >](?:(?!<\/w:p>).)*<\/w:p>/gs)!;
    for (const tag of ["&lt;%sign_name%&gt;", "&lt;%sign_deg%&gt;"]) {
      const para = paras.find((p) => p.replace(/<[^>]+>/g, "").includes(tag))!;
      expect(para).toContain('w:ascii="Times New Roman"');
    }
  });

  it("puts every address line in its own paragraph", () => {
    const xml = parts(buf).find((p) => p.name === "word/document.xml")!.xml;
    const paras = xml.match(/<w:p[ >](?:(?!<\/w:p>).)*<\/w:p>/gs)!;
    const text = (p: string) => p.replace(/<[^>]+>/g, "");
    const lane = paras.filter((p) => text(p).includes("12 Test Lane"));
    const colombo = paras.filter((p) => text(p).includes("Colombo 05"));
    expect(lane).toHaveLength(1);
    expect(colombo).toHaveLength(1);
    expect(text(lane[0])).not.toContain("Colombo");
  });
});
