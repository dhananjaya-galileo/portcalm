import { describe, it, expect } from "vitest";
import { ResidentVisaService } from "../residentVisa.service";
import { BillingCategory } from "../../../../../../prisma/generated/prisma/client";

const service = new ResidentVisaService();
const period = { start: new Date("2026-03-01"), end: new Date("2026-03-31") };

const feeStructure = {
  expatEmployeeFees: {
    visaProcessingFees: [
      { name: "Landing Endorsement", amount: 300 },
      { name: "Resident Visa", amount: 450 },
    ],
  },
};

function makeCandidate(visaImmigration: any[]) {
  return {
    id: "c1",
    isExpat: true,
    employees: { id: "e1", visaImmigration },
  };
}

describe("ResidentVisaService.evaluate", () => {
  it("returns nothing for local (non-expat) employees", () => {
    const result = service.evaluate({ isExpat: false }, period.start, period.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("returns nothing when there's no linked employee record", () => {
    const result = service.evaluate({ isExpat: true, employees: null }, period.start, period.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("bills using the default date field (RV_PAYMENT_DATE) when the payment date is in-period", () => {
    const candidate = makeCandidate([
      { id: "v1", residenceVisaPaymentDate: new Date("2026-03-15") },
    ]);
    const result = service.evaluate(candidate, period.start, period.end, feeStructure);
    expect(result).toEqual([
      { category: BillingCategory.RVP, amount: 450, dependentVisaImmigrationId: "" },
    ]);
  });

  it("does not match on issue date when the default field is payment date", () => {
    const candidate = makeCandidate([
      { id: "v1", residenceVisaIssuedDate: new Date("2026-03-15"), residenceVisaPaymentDate: null },
    ]);
    const result = service.evaluate(candidate, period.start, period.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("switches date field when RV_ISSUE_DATE is requested explicitly", () => {
    const candidate = makeCandidate([
      { id: "v1", residenceVisaIssuedDate: new Date("2026-03-15"), residenceVisaPaymentDate: null },
    ]);
    const result = service.evaluate(candidate, period.start, period.end, feeStructure, "RV_ISSUE_DATE");
    expect(result).toHaveLength(1);
  });

  it("falls back to renewal history when the current record is outside the period", () => {
    const candidate = makeCandidate([
      {
        id: "v1",
        residenceVisaPaymentDate: new Date("2026-06-01"),
        previousResidenceVisas: [{ visaPaymentDate: new Date("2026-03-15") }],
      },
    ]);
    const result = service.evaluate(candidate, period.start, period.end, feeStructure);
    expect(result).toHaveLength(1);
  });

  it("excludes a date outside the billing period with no matching history", () => {
    const candidate = makeCandidate([
      { id: "v1", residenceVisaPaymentDate: new Date("2026-06-01") },
    ]);
    const result = service.evaluate(candidate, period.start, period.end, feeStructure);
    expect(result).toEqual([]);
  });
});
