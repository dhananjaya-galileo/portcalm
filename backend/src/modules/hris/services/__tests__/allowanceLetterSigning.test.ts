import { describe, it, expect, afterAll } from "vitest";
import * as path from "path";
import * as os from "os";
import { writeFileSync, unlinkSync } from "fs";
import PizZip from "pizzip";
import { DocumentService } from "../../../templateEngine/services/document.service";

const template = path.resolve(__dirname, "../../templates/Confirmation_Of_Allowance_Entitlement.docx");

// 1x1 transparent PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

const xmlOf = (buf: Buffer) => new PizZip(buf).file("word/document.xml")!.asText();
const textOf = (buf: Buffer) =>
  xmlOf(buf).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const drawings = (buf: Buffer) => (xmlOf(buf).match(/<w:drawing/g) || []).length;

// The deferred fields the generate step passes (see contract-allowance.service buildAllowanceLetterFields)
const generateFields = {
  employee_full_name: "Test Person",
  signature_role: "<%signature_role%>",
  sign_name: "<%sign_name%>",
};

const tmp: string[] = [];
afterAll(() => tmp.forEach((f) => { try { unlinkSync(f); } catch { /* ignore */ } }));

describe("Allowance letter: generate then sign (GM > Signatory Documents)", () => {
  it("keeps the signature image, name and role tags after generate", () => {
    const generated = DocumentService.generateDocxWithSignature(
      template, { ...generateFields }, undefined, ["general_manager_sign", "approver_sign"],
    );
    const text = textOf(generated);
    expect(text).toContain("<%%approver_sign%>");
    expect(text).toContain("<%sign_name%>");
    expect(text).toContain("<%signature_role%>");
  });

  it("puts the signature image, name and role on signing", () => {
    const generated = DocumentService.generateDocxWithSignature(
      template, { ...generateFields }, undefined, ["general_manager_sign", "approver_sign"],
    );
    const docPath = path.join(os.tmpdir(), `allowance_tpl_${Date.now()}.docx`);
    const signPath = path.join(os.tmpdir(), `allowance_sig_${Date.now()}.png`);
    tmp.push(docPath, signPath);
    writeFileSync(docPath, generated);
    writeFileSync(signPath, PNG);

    const before = drawings(generated);
    const signed = DocumentService.generateDocxWithSignature(
      docPath,
      { sign_name: "Gale Mayer", signature_role: "General Manager", sign_deg: "General Manager" },
      { approver_sign: signPath },
    );

    expect(drawings(signed)).toBe(before + 1);
    const text = textOf(signed);
    expect(text).toContain("Gale Mayer");
    expect(text).toContain("General Manager");
    expect(text).not.toContain("<%");
  });
});
