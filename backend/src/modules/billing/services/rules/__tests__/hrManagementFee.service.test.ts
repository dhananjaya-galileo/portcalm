import { describe, it, expect } from "vitest";
import { HRManagementFeeService } from "../hrManagementFee.service";
import { BillingCategory } from "../../../../../../prisma/generated/prisma/client";

const service = new HRManagementFeeService();

const feeStructure = {
  localEmployeeFees: { hrManagement: { amount: 500 } },
  expatEmployeeFees: { hrManagement: { amount: 1000 } },
};

const billingMonth = { start: new Date("2026-03-01"), end: new Date("2026-03-31") };

function makeEmployee(overrides: Record<string, any> = {}) {
  return {
    id: "e1",
    employees: {
      id: "e1",
      joiningDate: new Date("2026-01-01"),
      commencementDate: new Date("2026-01-01"),
      isInternalTransfer: false,
      isExpat: false,
      dateOfInactive: null,
      transferHistory: [],
      ...overrides,
    },
  };
}

describe("HRManagementFeeService.evaluate", () => {
  it("returns nothing when there's no linked employee record", () => {
    const result = service.evaluate({ employees: null }, billingMonth.start, billingMonth.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("excludes an employee who joined after the 15th of the billing month", () => {
    const employee = makeEmployee({ joiningDate: new Date("2026-03-20") });
    const result = service.evaluate(employee, billingMonth.start, billingMonth.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("bills an active local employee who joined on/before the 15th", () => {
    const employee = makeEmployee();
    const result = service.evaluate(employee, billingMonth.start, billingMonth.end, feeStructure);
    expect(result).toEqual([
      { category: BillingCategory.HRM, amount: 500, dependentVisaImmigrationId: "", subdivisionCode: undefined },
    ]);
  });

  it("uses the expat fee structure for expat employees", () => {
    const employee = makeEmployee({ isExpat: true });
    const result = service.evaluate(employee, billingMonth.start, billingMonth.end, feeStructure);
    expect(result[0].amount).toBe(1000);
  });

  it("excludes an employee who resigned before the billing period started", () => {
    const employee = makeEmployee({ dateOfInactive: new Date("2026-02-01") });
    const result = service.evaluate(employee, billingMonth.start, billingMonth.end, feeStructure);
    expect(result).toEqual([]);
  });

  it("excludes an employee who resigned before the payroll cycle started", () => {
    const employee = makeEmployee({ dateOfInactive: new Date("2026-03-10") });
    const result = service.evaluate(
      employee,
      billingMonth.start,
      billingMonth.end,
      feeStructure,
      new Date("2026-03-15"), // payrollCycleStart — resignation predates it
    );
    expect(result).toEqual([]);
  });

  it("still bills an employee who resigned within the billing period and after payroll cycle start", () => {
    const employee = makeEmployee({ dateOfInactive: new Date("2026-03-20") });
    const result = service.evaluate(
      employee,
      billingMonth.start,
      billingMonth.end,
      feeStructure,
      new Date("2026-03-01"),
    );
    expect(result).toHaveLength(1);
  });
});
