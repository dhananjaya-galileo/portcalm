import { describe, it, expect } from "vitest";
import { OnboardingService } from "../onboarding.service";
import { BillingCategory } from "../../../../../../prisma/generated/prisma/client";

const service = new OnboardingService();
const period = { start: new Date("2026-03-01"), end: new Date("2026-03-31") };

const feeStructure = {
  localEmployeeFees: { onboardingFee: { amount: 200 } },
  expatEmployeeFees: { onboardingFee: { amount: 600 } },
};

describe("OnboardingService.evaluate — local employees", () => {
  it("returns nothing when there's no linked employee record", () => {
    expect(service.evaluate({ employees: null }, period.start, period.end, feeStructure)).toEqual([]);
  });

  it("bills exactly 30 days after joinDate when that lands in the billing period", () => {
    // Feb 1 + 30 days = Mar 3, inside the March billing period
    const employee = { employees: { id: "e1", isExpat: false, joiningDate: new Date("2026-02-01") } };
    const result = service.evaluate(employee, period.start, period.end, feeStructure);
    expect(result).toEqual([
      { category: BillingCategory.ONB, amount: 200, dependentVisaImmigrationId: "" },
    ]);
  });

  it("excludes an employee whose 30-day mark falls outside the billing period", () => {
    const employee = { employees: { id: "e1", isExpat: false, joiningDate: new Date("2026-01-01") } };
    const result = service.evaluate(employee, period.start, period.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("excludes an employee who went inactive before completing 30 days", () => {
    const employee = {
      employees: {
        id: "e1",
        isExpat: false,
        joiningDate: new Date("2026-02-01"),
        dateOfInactive: new Date("2026-02-10"), // left 9 days in, never reached day 30
      },
    };
    const result = service.evaluate(employee, period.start, period.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("still bills an employee who went inactive after completing 30 days", () => {
    const employee = {
      employees: {
        id: "e1",
        isExpat: false,
        joiningDate: new Date("2026-02-01"),
        dateOfInactive: new Date("2026-03-20"),
      },
    };
    const result = service.evaluate(employee, period.start, period.end, feeStructure);
    expect(result).toHaveLength(1);
  });

  it("bills internal transfers off their original groupDateOfJoin, not the local joiningDate", () => {
    const employee = {
      employees: {
        id: "e1",
        isExpat: false,
        isInternalTransfer: true,
        joiningDate: new Date("2026-01-01"), // would be outside the period alone
        groupDateOfJoin: new Date("2026-02-01"), // +30d = Mar 3, inside the period
      },
    };
    const result = service.evaluate(employee, period.start, period.end, feeStructure);
    expect(result).toHaveLength(1);
  });
});

describe("OnboardingService.evaluate — expat employees", () => {
  it("returns nothing when there's no SELF visa record", () => {
    const employee = { employees: { id: "e1", isExpat: true, visaImmigration: [{ relationWithCandidate: "SPOUSE" }] } };
    expect(service.evaluate(employee, period.start, period.end, feeStructure)).toEqual([]);
  });

  it("returns nothing when there's no health-check-passed date at all", () => {
    const employee = { employees: { id: "e1", isExpat: true, visaImmigration: [{ relationWithCandidate: "SELF" }] } };
    expect(service.evaluate(employee, period.start, period.end, feeStructure)).toEqual([]);
  });

  it("bills using the current visa's healthCheckPassedDate when in-period", () => {
    const employee = {
      employees: {
        id: "e1",
        isExpat: true,
        visaImmigration: [{ relationWithCandidate: "SELF", healthCheckPassedDate: new Date("2026-03-10") }],
      },
    };
    const result = service.evaluate(employee, period.start, period.end, feeStructure);
    expect(result).toEqual([
      { category: BillingCategory.ONB, amount: 600, dependentVisaImmigrationId: "" },
    ]);
  });

  it("prefers the oldest health-check history record over the current field", () => {
    const employee = {
      employees: {
        id: "e1",
        isExpat: true,
        visaImmigration: [
          {
            relationWithCandidate: "SELF",
            healthCheckPassedDate: new Date("2026-06-01"), // outside period
            healthCheckHistories: [{ healthCheckPassedDate: new Date("2026-03-10") }], // inside period
          },
        ],
      },
    };
    const result = service.evaluate(employee, period.start, period.end, feeStructure);
    expect(result).toHaveLength(1);
  });
});
