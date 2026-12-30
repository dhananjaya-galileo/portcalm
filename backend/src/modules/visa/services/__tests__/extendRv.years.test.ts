import { describe, it, expect, vi, beforeEach } from "vitest";

const { employeeRepo, configRepo, renewalRepo, prismaMock } = vi.hoisted(() => ({
  employeeRepo: {
    findByEmployeeId: vi.fn(),
    findVisaImmigrationByEmployeeId: vi.fn(),
    updateContractEndDate: vi.fn(),
    resetVisaImmigrationForRvExtension: vi.fn(),
  },
  configRepo: {
    getPassportValidityRules: vi.fn(),
    getRvExtensionWindowWeeks: vi.fn(),
  },
  renewalRepo: {
    findLatestRenewalEvent: vi.fn(),
  },
  prismaMock: {
    approvalTemplate: { findFirst: vi.fn() },
  },
}));

vi.mock("../../../../lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("../../../employeeMasterData/repository/employeeMasterData.repository", () => ({
  EmployeeMasterDataRepository: vi.fn(function () {
    return employeeRepo;
  }),
}));
vi.mock("../../../config/repository/config.repository", () => ({
  ConfigRepository: vi.fn(function () {
    return configRepo;
  }),
}));
vi.mock("../../repository/renewalEvent.repository", () => ({
  RenewalEventRepository: vi.fn(function () {
    return renewalRepo;
  }),
}));
vi.mock("../../repository/pcec.repository", () => ({ PcecRepository: vi.fn(function () { return {}; }) }));
vi.mock("../pcec.service", () => ({ PcecService: vi.fn(function () { return {}; }) }));
vi.mock("../../../onboarding/services/division.service", () => ({ DivisionService: vi.fn(function () { return {}; }) }));
vi.mock("../../../user/repositories/divisions.repository", () => ({ DivisionsRepository: vi.fn(function () { return {}; }) }));
vi.mock("../../../onboarding/services/onboarding.notification.service", () => ({
  AppNotificationService: vi.fn(function () {
    return {};
  }),
}));

import { ExtendRvService } from "../extendRv.service";

const monthsFromNow = (m: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + m);
  d.setDate(d.getDate() + 3);
  return d;
};

function employeeWithPassportMonths(months: number) {
  const inTwoYears = new Date();
  inTwoYears.setFullYear(inTwoYears.getFullYear() + 2);
  return {
    id: "emp-1",
    fullName: "Test Person",
    employeeNo: "E1",
    isExpat: true,
    activeCarder: true,
    contractEndDate: inTwoYears,
    visaImmigration: [
      {
        relationWithCandidate: "SELF",
        // Current visa is 1 year: the OLD code keyed the rule to this
        residenceVisaValidityPeriod: "1Y",
        residenceVisaExpiryDate: new Date(Date.now() + 14 * 86400000),
        residenceVisaIssuedDate: null,
        passportDateExpiry: monthsFromNow(months),
      },
    ],
  };
}

describe("ExtendRvService passport rule by requested years", () => {
  let service: ExtendRvService;

  beforeEach(() => {
    vi.clearAllMocks();
    configRepo.getPassportValidityRules.mockResolvedValue({ 1: 18, 2: 30, 3: 42, 4: 54 });
    configRepo.getRvExtensionWindowWeeks.mockResolvedValue(6);
    renewalRepo.findLatestRenewalEvent.mockResolvedValue(null);
    // Stops the flow right after the passport check: nothing is written
    prismaMock.approvalTemplate.findFirst.mockResolvedValue(null);
    service = new ExtendRvService();
  });

  it("submit rejects 40 months of passport for a 3-year renewal before any write", async () => {
    employeeRepo.findByEmployeeId.mockResolvedValue(employeeWithPassportMonths(40));
    await expect(
      service.submitExtendRvRequest("emp-1", "2029-01-01", "user-1", undefined, 3),
    ).rejects.toThrow("Passport must be valid for 42 months for a 3-year renewal");
    expect(prismaMock.approvalTemplate.findFirst).not.toHaveBeenCalled();
    expect(employeeRepo.updateContractEndDate).not.toHaveBeenCalled();
  });

  it("submit accepts 40 months of passport for a 1-year renewal (gets past the passport check)", async () => {
    employeeRepo.findByEmployeeId.mockResolvedValue(employeeWithPassportMonths(40));
    // Template is mocked as missing, so reaching it proves the passport check passed
    await expect(
      service.submitExtendRvRequest("emp-1", "2027-01-01", "user-1", undefined, 1),
    ).rejects.toThrow("No active approval template");
  });

  it("checkEligibility without years uses the 1-year rule, with years the requested rule", async () => {
    employeeRepo.findByEmployeeId.mockResolvedValue(employeeWithPassportMonths(40));
    await expect(service.checkEligibility("emp-1")).resolves.toBeDefined();
    await expect(service.checkEligibility("emp-1", 4)).rejects.toThrow(/minimum 54 months/);
  });

  it("bulk submit passes each row's years to the checks and reports the failure", async () => {
    employeeRepo.findByEmployeeId.mockResolvedValue(employeeWithPassportMonths(40));
    const divisionsRepo = (service as any).divisionsRepository;
    divisionsRepo.getDivisionAndSubDivisionCodesByUserId = vi
      .fn()
      .mockResolvedValue({ productCodes: [], lobCodes: [] });
    (service as any).renewalEventRepository.findEmployeeIdsInScope = vi.fn().mockResolvedValue(["emp-1"]);
    const res = await service.bulkSubmitExtendRvRequests(
      [{ employeeId: "emp-1", contractEndDate: "2029-01-01", contractYears: 3 }],
      "user-1",
    );
    expect(res.failedCount).toBe(1);
    expect(res.results[0].message).toMatch(/42 months/);
  });
});
