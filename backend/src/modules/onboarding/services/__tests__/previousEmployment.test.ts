import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../../../config/roles";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    employee: { findUnique: vi.fn() },
    divisions: { findFirst: vi.fn() },
    subDivisions: { findFirst: vi.fn() },
    onboardingForm: { findMany: vi.fn() },
  },
}));

vi.mock("../../../../lib/prisma", () => ({
  prisma: mockPrisma,
  getPrismaClient: () => mockPrisma,
}));
vi.mock("../../../../utils/logger", () => ({
  Logger: {
    getInstance: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  },
}));

import { CandidateService } from "../candidate.service";
import { HrbpService } from "../hrbp.service";
import {
  buildPreviousEmploymentView,
  canViewPreviousEmployment,
} from "../previousEmployment.util";
import { EmployeeRepository } from "../../repositories/employee.repository.ts";

// Fields that must never reach Reviewer / Approver. The fake row below holds
// every one of them, as a widened select or a full Employee row would.
const FORBIDDEN = [
  "nicOrPassport",
  "passportNumber",
  "bankAccountNumber",
  "bankName",
  "accountNumber",
  "salary",
  "basicSalary",
  "permanentAddress",
  "residentialAddress",
  "tinNumber",
  "email",
  "contactNumber",
  "dateOfBirth",
];

const fullRow: any = {
  employeeId: "E-100",
  employeeNo: "100",
  divisionCode: "D1",
  subdivisionCode: "S1",
  designation: { title: "Engineer" },
  commencementDate: new Date("2020-01-01"),
  joiningDate: new Date("2020-01-01"),
  contractEndDate: new Date("2023-01-01"),
  dateOfInactive: new Date("2022-12-31"),
  reasonForInactive: "Resigned",
  employmentStatus: "CONFIRMED",
  remark: "Good",
  isBlacklisted: true,
  blacklistReason: "Disciplinary",
  blacklistedAt: new Date("2023-01-02"),
  rejoins: [
    {
      rejoinDate: new Date("2021-01-01"),
      previousInactiveDate: new Date("2020-06-01"),
      previousSubdivisionCode: "S0",
      previousDesignationId: "des-1",
      remarks: "r",
      employeeNo: "100",
      bankAccountNumber: "9999",
    },
  ],
  resignations: [
    {
      reason: "Better offer",
      confirmedLwd: new Date("2022-12-30"),
      effectiveDate: null,
      discontinuation: { lastWorkingDay: new Date("2022-12-31") },
      resignationFileKey: "secret/key",
    },
  ],
  // sensitive extras that must be dropped by the whitelist
  nicOrPassport: "NIC-SECRET",
  passportNumber: "P-SECRET",
  bankAccountNumber: "ACC-SECRET",
  bankName: "Bank",
  salary: 1,
  permanentAddress: "addr",
  email: "x@y.z",
  contactNumber: "077",
};

describe("canViewPreviousEmployment", () => {
  it.each([
    Role.ONBOARDING_REVIEWER,
    Role.ONBOARDING_APPROVER,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ])("allows %s", (role) => expect(canViewPreviousEmployment(role)).toBe(true));

  it.each([Role.DIVISION_ER, Role.CANDIDATE, Role.HRBP, undefined, null])(
    "denies %s",
    (role) => expect(canViewPreviousEmployment(role as any)).toBe(false),
  );
});

describe("buildPreviousEmploymentView", () => {
  const view = buildPreviousEmploymentView(fullRow, {
    divisionName: "Div",
    subdivisionName: "Sub",
  });

  it("returns the agreed fields", () => {
    expect(view).toMatchObject({
      employeeId: "E-100",
      designation: "Engineer",
      divisionName: "Div",
      subdivisionName: "Sub",
      exitReason: "Better offer",
      isBlacklisted: true,
      blacklistReason: "Disciplinary",
    });
    expect(view.lastWorkingDay).toEqual(new Date("2022-12-31"));
    expect(view.rejoinHistory).toHaveLength(1);
  });

  it("never returns a forbidden field, nor its value", () => {
    const json = JSON.stringify(view);
    for (const key of FORBIDDEN) {
      expect(view).not.toHaveProperty(key);
      expect(json).not.toContain(`"${key}"`);
    }
    expect(view.rejoinHistory[0]).not.toHaveProperty("bankAccountNumber");
    for (const secret of ["NIC-SECRET", "P-SECRET", "ACC-SECRET", "9999", "secret/key"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("falls back to Employee inactive data when there is no resignation", () => {
    const v = buildPreviousEmploymentView(
      { ...fullRow, resignations: [] },
      { divisionName: null, subdivisionName: null },
    );
    expect(v.exitReason).toBe("Resigned");
    expect(v.lastWorkingDay).toEqual(new Date("2022-12-31"));
  });
});

describe("EmployeeRepository.findPreviousEmploymentSummary select", () => {
  beforeEach(() => vi.clearAllMocks());

  it("selects only whitelisted columns", async () => {
    mockPrisma.employee.findUnique.mockResolvedValue(null);
    await new EmployeeRepository().findPreviousEmploymentSummary("e1");
    const arg = mockPrisma.employee.findUnique.mock.calls[0][0];
    expect(arg.where).toEqual({ id: "e1", isDeleted: false });
    expect(arg.select).toBeDefined();
    const json = JSON.stringify(arg.select);
    for (const key of FORBIDDEN) {
      expect(json).not.toContain(`"${key}"`);
    }
  });
});

describe("CandidateService.getPreviousEmploymentForViewer", () => {
  const service = new CandidateService();
  const findSummary = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (service as any).employeeRepository = {
      findPreviousEmploymentSummary: findSummary,
    };
    findSummary.mockResolvedValue(fullRow);
    mockPrisma.divisions.findFirst.mockResolvedValue({ companyName: "Div" });
    mockPrisma.subDivisions.findFirst.mockResolvedValue({ lobName: "Sub" });
  });

  it.each([Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER, Role.GENERAL_HR_MANAGER])(
    "rejoin + %s gets previous employment without sensitive keys",
    async (role) => {
      const result: any = await service.getPreviousEmploymentForViewer("c1", true, { role });
      expect(result).not.toBeNull();
      expect(result.designation).toBe("Engineer");
      for (const key of FORBIDDEN) expect(result).not.toHaveProperty(key);
      expect(JSON.stringify(result)).not.toContain("NIC-SECRET");
    },
  );

  it("Division ER gets null and the row is not even loaded", async () => {
    const result = await service.getPreviousEmploymentForViewer("c1", true, { role: Role.DIVISION_ER });
    expect(result).toBeNull();
    expect(findSummary).not.toHaveBeenCalled();
  });

  it("non-rejoin gets null", async () => {
    const result = await service.getPreviousEmploymentForViewer("c1", false, { role: Role.ONBOARDING_REVIEWER });
    expect(result).toBeNull();
    expect(findSummary).not.toHaveBeenCalled();
  });

  it("no user gets null", async () => {
    expect(await service.getPreviousEmploymentForViewer("c1", true)).toBeNull();
  });

  it("rejoin without an Employee row gets null", async () => {
    findSummary.mockResolvedValue(null);
    expect(
      await service.getPreviousEmploymentForViewer("c1", true, { role: Role.ONBOARDING_REVIEWER }),
    ).toBeNull();
  });
});

describe("HrbpService.getRejoinPendingApprovals pending filter (PP-1074)", () => {
  it("excludes APPROVED, REJECTED and CANCELLED forms", async () => {
    const service = new HrbpService();
    (service as any).hrbpdataRepo = {
      getDivisionAndSubDivisionCodesByUserId: vi.fn().mockResolvedValue({ lobCodes: ["S0"] }),
    };
    mockPrisma.onboardingForm.findMany.mockResolvedValue([]);
    await service.getRejoinPendingApprovals("u1", "pending");
    const where = mockPrisma.onboardingForm.findMany.mock.calls[0][0].where;
    expect(where.status.notIn).toEqual(
      expect.arrayContaining(["APPROVED", "REJECTED", "CANCELLED"]),
    );
    expect(where.previousSubdivisionCode).toEqual({ in: ["S0"] });
  });
});
