import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRepo, mockEmployeeRepo, mockDivisions, mockLogAudit, mockNotify } = vi.hoisted(() => ({
  mockRepo: {
    findCandidateForReview: vi.fn(),
    findOpenRejection: vi.fn(),
    findOpenRejections: vi.fn(),
    createRejection: vi.fn(),
    closeOpenRejections: vi.fn(),
    findCandidatesInScope: vi.fn(),
  },
  mockEmployeeRepo: { findDocumentByDocTypeAndEmployeeId: vi.fn() },
  mockDivisions: { getDivisionAndSubDivisionCodesByUserId: vi.fn() },
  mockLogAudit: vi.fn(),
  mockNotify: { notifyRole: vi.fn() },
}));

vi.mock("../../repositories/hrOpsAllowance.repository", () => ({
  HrOpsAllowanceRepository: vi.fn(function () {
    return mockRepo;
  }),
}));
vi.mock("../../../employeeMasterData/repository/employeeMasterData.repository", () => ({
  EmployeeMasterDataRepository: vi.fn(function () {
    return mockEmployeeRepo;
  }),
}));
vi.mock("../../../user/repositories/divisions.repository", () => ({
  DivisionsRepository: vi.fn(function () {
    return mockDivisions;
  }),
}));
vi.mock("../../../audit/hooks/manualAuditHook", () => ({ logAudit: mockLogAudit }));
vi.mock("../onboarding.notification.service", () => ({
  AppNotificationService: vi.fn(function () {
    return mockNotify;
  }),
}));

import { HrOpsAllowanceService } from "../hrOpsAllowance.service";
import { RejectAllowanceReviewSchema } from "../../validators/hrOpsAllowance.schema";

const candidate = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  fullName: "Test Candidate",
  divisionCode: "D1",
  subdivisionCode: "L1",
  allowances: [{ id: "a1" }],
  employees: { id: "e1" },
  ...over,
});

describe("HrOpsAllowanceService reject / resubmit", () => {
  let service: HrOpsAllowanceService;
  const hrOps = { id: "hr-1", role: "HR_OPS" };
  const er = { id: "er-1", role: "DIVISION_ER" };

  beforeEach(() => {
    vi.clearAllMocks();
    mockNotify.notifyRole.mockResolvedValue(undefined);
    mockRepo.findOpenRejection.mockResolvedValue(null);
    mockEmployeeRepo.findDocumentByDocTypeAndEmployeeId.mockResolvedValue(null);
    service = new HrOpsAllowanceService();
  });

  it("rejects, stores the rejection, audits and notifies Division ER and Division Head", async () => {
    mockRepo.findCandidateForReview.mockResolvedValue(candidate());
    mockRepo.createRejection.mockResolvedValue({ id: "r1" });

    await service.rejectAllowanceReview("c1", hrOps, "Amounts do not match the offer");

    expect(mockRepo.createRejection).toHaveBeenCalledWith({
      candidateId: "c1",
      reason: "Amounts do not match the offer",
      rejectedBy: "hr-1",
      rejectedByRole: "HR_OPS",
    });
    expect(mockLogAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "REJECT" }));
    const roles = mockNotify.notifyRole.mock.calls.map((c) => c[0]);
    expect(roles).toEqual(["DIVISION_ER", "DIVISION_HEAD"]);
    expect(mockNotify.notifyRole.mock.calls[0][1]).toMatchObject({ divisionCode: "D1", subdivisionCode: "L1" });
  });

  it("refuses to reject once the allowance letter exists (409)", async () => {
    mockRepo.findCandidateForReview.mockResolvedValue(candidate());
    mockEmployeeRepo.findDocumentByDocTypeAndEmployeeId.mockResolvedValue({ id: "doc" });
    await expect(service.rejectAllowanceReview("c1", hrOps, "Too late for this one")).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(mockRepo.createRejection).not.toHaveBeenCalled();
  });

  it("refuses a second rejection while one is open (409)", async () => {
    mockRepo.findCandidateForReview.mockResolvedValue(candidate());
    mockRepo.findOpenRejection.mockResolvedValue({ id: "r1" });
    await expect(service.rejectAllowanceReview("c1", hrOps, "Again for the same")).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("an open rejection blocks confirm", async () => {
    mockRepo.findOpenRejection.mockResolvedValue({ id: "r1" });
    await expect(service.assertNoOpenRejection("c1")).rejects.toMatchObject({ statusCode: 409 });
  });

  it("no open rejection lets confirm proceed", async () => {
    await expect(service.assertNoOpenRejection("c1")).resolves.toBeUndefined();
  });

  it("resubmit closes the rejection (reopens confirm) and tells HR Ops", async () => {
    mockRepo.findCandidateForReview.mockResolvedValue(candidate());
    mockDivisions.getDivisionAndSubDivisionCodesByUserId.mockResolvedValue({ productCodes: ["D1"], lobCodes: ["L1"] });
    mockRepo.closeOpenRejections.mockResolvedValue(1);

    await service.resubmitAllowanceReview("c1", er);

    expect(mockRepo.closeOpenRejections).toHaveBeenCalledWith("c1", "er-1");
    expect(mockNotify.notifyRole.mock.calls[0][0]).toBe("HR_OPS");
  });

  it("resubmit by someone outside the division is refused (403)", async () => {
    mockRepo.findCandidateForReview.mockResolvedValue(candidate());
    mockDivisions.getDivisionAndSubDivisionCodesByUserId.mockResolvedValue({ productCodes: ["D2"], lobCodes: ["L9"] });
    await expect(service.resubmitAllowanceReview("c1", er)).rejects.toMatchObject({ statusCode: 403 });
    expect(mockRepo.closeOpenRejections).not.toHaveBeenCalled();
  });

  it("resubmit with nothing open returns 409", async () => {
    mockRepo.findCandidateForReview.mockResolvedValue(candidate());
    mockDivisions.getDivisionAndSubDivisionCodesByUserId.mockResolvedValue({ productCodes: ["D1"], lobCodes: ["L1"] });
    mockRepo.closeOpenRejections.mockResolvedValue(0);
    await expect(service.resubmitAllowanceReview("c1", er)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("schema requires a reason", () => {
    expect(RejectAllowanceReviewSchema.safeParse({}).success).toBe(false);
    expect(RejectAllowanceReviewSchema.safeParse({ reason: " " }).success).toBe(false);
    expect(RejectAllowanceReviewSchema.safeParse({ reason: "Wrong amounts" }).success).toBe(true);
  });
});
