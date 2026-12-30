import { describe, it, expect } from "vitest";
import { LandingEndorsementService } from "../landingEndorsement.service";
import { BillingCategory } from "../../../../../../prisma/generated/prisma/client";

const service = new LandingEndorsementService();
const period = { start: new Date("2026-03-01"), end: new Date("2026-03-31") };

const feeStructure = {
  expatEmployeeFees: {
    visaProcessingFees: [{ name: "Landing Endorsement", amount: 300 }],
  },
};

describe("LandingEndorsementService.evaluate", () => {
  it("returns nothing for local (non-expat) employees", () => {
    const result = service.evaluate(
      { isExpat: false, visaImmigration: [{ landingEndorsementIssuedDate: new Date("2026-03-10") }] },
      period.start,
      period.end,
      feeStructure,
    );
    expect(result).toEqual([]);
  });

  it("returns nothing when there are no visa records", () => {
    const result = service.evaluate({ isExpat: true, visaImmigration: [] }, period.start, period.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("bills when the current record's issue date falls inside the period", () => {
    const result = service.evaluate(
      {
        id: "e1",
        isExpat: true,
        visaImmigration: [{ id: "v1", landingEndorsementIssuedDate: new Date("2026-03-15") }],
      },
      period.start,
      period.end,
      feeStructure,
    );
    expect(result).toEqual([
      { category: BillingCategory.LEP, amount: 300, dependentVisaImmigrationId: "" },
    ]);
  });

  it("falls back to re-endorsement history when the current date is outside the period", () => {
    const result = service.evaluate(
      {
        id: "e1",
        isExpat: true,
        visaImmigration: [
          {
            id: "v1",
            landingEndorsementIssuedDate: new Date("2026-05-01"),
            leHistories: [{ leIssueDate: new Date("2026-03-15") }],
          },
        ],
      },
      period.start,
      period.end,
      feeStructure,
    );
    expect(result).toHaveLength(1);
  });

  it("tags a dependent's own charge with its visa id instead of blank", () => {
    const result = service.evaluate(
      {
        id: "e1",
        isExpat: true,
        visaImmigration: [
          { id: "dep-visa-1", relationWithCandidate: "SPOUSE", landingEndorsementIssuedDate: new Date("2026-03-15") },
        ],
      },
      period.start,
      period.end,
      feeStructure,
    );
    expect(result[0].dependentVisaImmigrationId).toBe("dep-visa-1");
  });

  it("excludes a date outside the billing period", () => {
    const result = service.evaluate(
      { id: "e1", isExpat: true, visaImmigration: [{ id: "v1", landingEndorsementIssuedDate: new Date("2026-04-01") }] },
      period.start,
      period.end,
      feeStructure,
    );
    expect(result).toEqual([]);
  });
});
