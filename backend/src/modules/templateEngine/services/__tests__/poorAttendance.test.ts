import { describe, it, expect } from "vitest";
import path from "path";
import PizZip from "pizzip";
import { DocumentService } from "../document.service";
import { buildAbsenceDateList } from "../../../../utils/absenceDates";

const text = (buf: Buffer) =>
  [...new PizZip(buf).file("word/document.xml")!.asText().matchAll(/<w:p[ >].*?<\/w:p>/gs)]
    .map((p) => [...p[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""))
    .join("\n");

const template = path.resolve(__dirname, "../../../hris/templates/Warning_Letter_Template_Poor_Attendance.docx");

describe("Poor attendance warning letter (PP-565)", () => {
  const out = text(
    DocumentService.generateDocxBuffer(template, {
      date: "05", date_suffix: "th", date_end: "December 2026",
      employee_short_name: "Nimal",
      list_of_dates: ["12th January 2026", "15th January 2026"],
    }),
  );

  it("lists every absence date", () => {
    expect(out).toContain("12th January 2026");
    expect(out).toContain("15th January 2026");
  });

  it("prints no loop markers or object text", () => {
    expect(out).not.toContain("list_of_dates");
    expect(out).not.toContain("[object Object]");
  });

  it("prints each date on its own line", () => {
    const lines = out.split("\n");
    expect(lines.filter((l) => /January 2026/.test(l))).toHaveLength(2);
    expect(lines.some((l) => /12th January 2026.*15th January 2026/.test(l))).toBe(false);
  });
});

describe("buildAbsenceDateList (PP-565)", () => {
  it("formats ISO dates and keeps free text as typed", () => {
    expect(buildAbsenceDateList("2026-01-12, 2026-01-15\n12 Jan")).toEqual([
      "12th January 2026", "15th January 2026", "12 Jan",
    ]);
  });
  it("falls back to the incident date, then to an empty list", () => {
    expect(buildAbsenceDateList("", new Date("2026-03-02T00:00:00Z"))).toEqual(["02nd March 2026"]);
    expect(buildAbsenceDateList(undefined, null)).toEqual([]);
  });
});
