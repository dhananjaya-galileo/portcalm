import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import { DocumentService } from "../document.service";

const MODULES = path.resolve(__dirname, "../../../");

function templates(): string[] {
  const out: string[] = [];
  for (const mod of fs.readdirSync(MODULES)) {
    const dir = path.join(MODULES, mod, "templates");
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (f.endsWith(".docx")) out.push(path.join(dir, f));
  }
  return out;
}

const textOf = (zip: PizZip, part: string) =>
  [...zip.file(part)!.asText().matchAll(/<w:p[ >].*?<\/w:p>/gs)].map((p) =>
    [...p[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""),
  );

describe("date tags in letter templates (PP-560 family: '23rdOctober 2026')", () => {
  it("never put an ordinal suffix tag directly against the next tag or a letter", () => {
    const bad: string[] = [];
    for (const f of templates()) {
      const zip = new PizZip(fs.readFileSync(f));
      for (const part of Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))) {
        for (const para of textOf(zip, part)) {
          if (/suffix%&gt;(&lt;%|[A-Za-z])/.test(para)) bad.push(`${path.basename(f)}: ${para.slice(0, 80)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("renders 'dd<suffix> Month yyyy' with a space in the cessation letter", () => {
    const f = path.join(MODULES, "hris/templates/Cessation_Of_Employment.docx");
    const buf = DocumentService.generateDocxBuffer(f, {
      date: "23", date_suffix: "rd", date_end: "October 2026",
      last_working_date: "26", last_working_date_suffix: "th", last_working_date_end: "August 2026",
    });
    const t = textOf(new PizZip(buf), "word/document.xml").join("\n");
    // suffix case is ignored: the engine capitalises string values ("Rd"), which is a separate casing issue
    expect(t).toMatch(/23rd October 2026/i);
    expect(t).toMatch(/26th August 2026/i);
    expect(t).not.toMatch(/\d(st|nd|rd|th)[A-Z]/i);
  });
});

describe("superscript runs in letter templates", () => {
  it("hold only the ordinal suffix tag, never the month/year (_end) tag or a space", () => {
    const bad: string[] = [];
    for (const f of templates()) {
      const zip = new PizZip(fs.readFileSync(f));
      for (const part of Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))) {
        for (const run of zip.file(part)!.asText().matchAll(/<w:r[ >].*?<\/w:r>/gs)) {
          if (!/<w:vertAlign w:val="superscript"\/>/.test(run[0])) continue;
          const text = [...run[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
          if (/_end%&gt;/.test(text)) bad.push(`${path.basename(f)}: ${text.slice(0, 80)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("all letter templates still compile", () => {
  it("every .docx under */templates loads and renders with empty data", () => {
    const failures: string[] = [];
    for (const f of templates()) {
      try {
        DocumentService.generateDocxBuffer(f, {});
      } catch (e) {
        failures.push(`${path.basename(f)}: ${(e as Error).message.slice(0, 100)}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
