import { describe, it, expect, vi } from "vitest";

vi.mock("../../../../config/prisma", () => ({ default: {}, prisma: {} }));

import { BehavioralIssueService } from "../behavioral-issue.service";
import { ContractAllowanceService } from "../contract-allowance.service";

const behavioralFields = (gender: string | null, fullName = "Nimal Kumar Perera", outcomeType = "FIRST_WARNING") => {
  const svc = Object.create(BehavioralIssueService.prototype);
  return svc.buildBehavioralLetterFields({
    outcomeType,
    issueType: "MISCONDUCT",
    employee: { fullName, gender, designation: { title: "Agent" }, department: { name: "ops" } },
  });
};

describe("behavioral letter salutation (PP-561, 562, 564)", () => {
  it("female -> Ms. Surname, male -> Mr. Surname, never 'Miss' or a bare 'Mr'", () => {
    for (const [g, want] of [["FEMALE", "Ms. Perera"], ["MALE", "Mr. Perera"]] as const) {
      const f = behavioralFields(g);
      expect(f.employee_short_name).toBe(want);
      expect(f.salutation_name).toBe(want);
    }
  });

  it("unknown gender falls back to 'Sir / Madam' instead of guessing Mr.", () => {
    expect(behavioralFields(null).employee_short_name).toBe("Sir / Madam");
  });

  it("suspension keeps the Sir / Madam salutation (assumption pending HR)", () => {
    expect(behavioralFields("FEMALE", "A B", "SUSPENSION").salutation).toBe("Madam");
  });

  it("drafts keep the signer tags so approval can fill them", () => {
    const f = behavioralFields("MALE");
    expect(f.sign_name).toBe("<%sign_name%>");
    expect(f.signature_role).toBe("<%signature_role%>");
  });
});

describe("allowance letter fields (PP-569)", () => {
  const letter = { effectiveDate: new Date("2026-12-01"), allowanceAmount: "100", allowanceType: "Fuel" };
  const emp = { fullName: "Nimal Perera", gender: "FEMALE", department: { name: "ops" } };

  it("draft carries the sign_name tag and a Ms. Surname salutation", () => {
    const svc = Object.create(ContractAllowanceService.prototype);
    const f = svc.buildAllowanceLetterFields(letter, emp, null);
    expect(f.sign_name).toBe("<%sign_name%>");
    expect(f.salutation_name).toBe("Ms. Perera");
  });
});
