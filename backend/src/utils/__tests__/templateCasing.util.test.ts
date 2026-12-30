import { describe, it, expect } from "vitest";
import { applyTemplateCasing } from "../templateCasing.util";

describe("applyTemplateCasing", () => {
  it("leaves suffixes, references, currency, pronouns and free text alone", () => {
    const f = { id_suffix: "th", pcec_ref_no: "CPCEC/DIE/4315/NI/RK", currency: "USD",
      gender_pronoun_possessive: "his", reason_for_inactive: "serious misconduct", nic_or_passport: "000000000V" };
    expect(applyTemplateCasing(f)).toEqual(f);
  });
  it("capitalises names and titles, including inside loops", () => {
    expect(applyTemplateCasing({ tr: [{ full_name: "john SMITH", designation: "associate - IT support" }],
      employee_address: ["12 main street,"] })).toEqual({
      tr: [{ full_name: "John Smith", designation: "Associate - IT Support" }],
      employee_address: ["12 Main Street,"] });
  });
  it("capitalises salutations built from stored names and office locations", () => {
    expect(applyTemplateCasing({ salutation: "Mr smith", office_location: "port city colombo", designation_effective_date: "1st May 2026" }))
      .toEqual({ salutation: "Mr Smith", office_location: "Port City Colombo", designation_effective_date: "1st May 2026" });
  });
  it("does not touch signature paths or preserved tags", () => {
    const f = { sign: "/tmp/sign_ab.png", approver_sign: "/tmp/X/y.png", sign_name: "<%sign_name%>" };
    expect(applyTemplateCasing(f)).toEqual(f);
  });
  it("leaves non-string values and class instances untouched", () => {
    const d = new Date(0);
    expect(applyTemplateCasing({ n: 5, ok: true, nothing: null, when: d })).toEqual({ n: 5, ok: true, nothing: null, when: d });
  });
});
