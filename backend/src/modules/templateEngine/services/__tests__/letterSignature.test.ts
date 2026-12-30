import { describe, it, expect } from "vitest";
import path from "path";
import PizZip from "pizzip";
import { DocumentService } from "../document.service";

const HRIS = path.resolve(__dirname, "../../../hris/templates");

const textOf = (buf: Buffer) =>
  [...new PizZip(buf).file("word/document.xml")!.asText().matchAll(/<w:p[ >].*?<\/w:p>/gs)]
    .map((p) =>
      [...p[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>|<w:br\/>/g)].map((m) => (m[1] ?? "\n")).join(""),
    )
    .join("\n")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// every text run in document order, including runs that follow a drawing or text box
const allTextOf = (buf: Buffer) =>
  [...new PizZip(buf).file("word/document.xml")!.asText().matchAll(/<w:t[^>]*>([^<]*)<\/w:t>|<w:br\/>/g)]
    .map((m) => (m[1] ?? "\n")).join("")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const FIELDS = {
  sign_name: "Signer Name",
  signature_role: "General Manager",
  salutation_name: "Ms. Perera",
  employee_short_name: "Ms. Perera",
};

const render = (file: string, fields: Record<string, any> = FIELDS) =>
  allTextOf(DocumentService.generateDocxBuffer(path.join(HRIS, file), fields));

const LETTERS = [
  "Cessation_Of_Employment.docx",
  "First_Warning_Letter.docx",
  "Confirmation_Of_Probation.docx",
  "Confirmation_Of_Salary_Increment.docx",
  "Confirmation_Of_Allowance_Entitlement.docx",
  "Warning_Letter_Template_Poor_Attendance.docx",
];

describe("salutation and printed signer name (PP-561..572)", () => {
  it.each(LETTERS)("%s greets 'Dear Ms. Perera,' and prints the signer name above the role", (f) => {
    const t = render(f);
    expect(t).toContain("Dear Ms. Perera,");
    expect(t).not.toMatch(/Dear,|Dear\s+Sir|Dear\s+Miss|Dear\s+Mr\s/);
    expect(t).toMatch(/Signer Name\s*\n?\s*General Manager/);
  });

  it("Suspension letter prints the signer name above the role (salutation unchanged)", () => {
    const t = render("Suspension_Letter.docx", { ...FIELDS, salutation: "Madam" });
    expect(t).toContain("Dear Madam,");
    expect(t).toMatch(/Signer Name\s*\n?\s*General Manager/);
  });

  it("a draft keeps the sign_name tag through the first pass and shows the name after the second", () => {
    const draftFields = {
      employee_short_name: "Ms. Perera",
      "%approver_sign": "<%%approver_sign%>",
      sign_name: "<%sign_name%>",
      signature_role: "<%signature_role%>",
    };
    const draft = DocumentService.generateDocxBuffer(path.join(HRIS, "First_Warning_Letter.docx"), draftFields);
    expect(textOf(draft)).toContain("<%sign_name%>");
    const tmp = path.join(require("os").tmpdir(), `sig_${process.pid}.docx`);
    require("fs").writeFileSync(tmp, draft);
    try {
      const final = textOf(DocumentService.generateDocxBuffer(tmp, FIELDS));
      expect(final).toMatch(/Signer Name\s*\n?\s*General Manager/);
      // preview blanking: rendering a draft with no data leaves no raw tag
      const blank = textOf(DocumentService.generateDocxBuffer(tmp, {}));
      expect(blank).not.toContain("<%");
    } finally {
      require("fs").unlinkSync(tmp);
    }
  });
});

describe("signer block layout (Sibasis, 9 Dec)", () => {
  const xmlOf = (file: string) => new PizZip(require("fs").readFileSync(path.join(HRIS, file))).file("word/document.xml")!.asText();
  const signerParagraph = (file: string) =>
    [...xmlOf(file).matchAll(/<w:p[ >](?:(?!<w:p[ >]|<\/w:p>).)*?<\/w:p>/gs)].map((m) => m[0]).find((p) => p.includes("sign_name"))!;

  it.each([
    "Cessation_Of_Employment.docx",
    "Suspension_Letter.docx",
    "Confirmation_Of_Probation.docx",
    "Confirmation_Of_Salary_Increment.docx",
  ])("%s: the signer name and role are not in a justified paragraph (a justified line that ends in a break is stretched)", (f) => {
    expect(signerParagraph(f)).not.toContain('w:jc w:val="both"');
  });

  it("Poor Attendance prints the role once", () => {
    expect(render("Warning_Letter_Template_Poor_Attendance.docx").match(/General Manager/g)).toHaveLength(1);
  });

  it("blankUnfilledTagsInFile clears the tags of an unfilled draft and leaves the stored file alone", () => {
    const fs = require("fs");
    const draft = DocumentService.generateDocxBuffer(path.join(HRIS, "First_Warning_Letter.docx"), {
      employee_short_name: "Ms. Perera",
      "%approver_sign": "<%%approver_sign%>",
      sign_name: "<%sign_name%>",
      signature_role: "<%signature_role%>",
    });
    const tmp = path.join(require("os").tmpdir(), `blank_${process.pid}.docx`);
    fs.writeFileSync(tmp, draft);
    try {
      expect(textOf(fs.readFileSync(tmp))).toContain("<%");
      DocumentService.blankUnfilledTagsInFile(tmp);
      expect(textOf(fs.readFileSync(tmp))).not.toContain("<%");
    } finally {
      fs.unlinkSync(tmp);
    }
  });
});
