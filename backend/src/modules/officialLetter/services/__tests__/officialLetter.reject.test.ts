import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRepo, mockLogAudit, mockNotify } = vi.hoisted(() => ({
  mockRepo: {
    findRequestById: vi.fn(),
    rejectRequest: vi.fn(),
  },
  mockLogAudit: vi.fn(),
  mockNotify: {
    notifyUserById: vi.fn(),
    notifyEmployee: vi.fn(),
    notifyRole: vi.fn(),
  },
}));

vi.mock("../../repository/officialLetter.repository", async () => {
  const actual = await vi.importActual<typeof import("../../repository/officialLetter.repository")>(
    "../../repository/officialLetter.repository",
  );
  return {
    ...actual,
    OfficialLetterRepository: vi.fn(function () {
      return mockRepo;
    }),
  };
});
vi.mock("../../../audit/hooks/manualAuditHook", () => ({ logAudit: mockLogAudit }));
vi.mock("../../../onboarding/services/onboarding.notification.service", () => ({
  AppNotificationService: vi.fn(function () {
    return mockNotify;
  }),
}));
vi.mock("../../../../lib/prisma", () => ({ prisma: {} }));
vi.mock("../../../../services/s3.service", () => ({ S3Service: vi.fn(function () { return {}; }) }));
vi.mock("../../../user/services/userSign.service", () => ({ UserSignService: vi.fn() }));
vi.mock("../../../templateEngine/services/document.service", () => ({ DocumentService: {} }));

import { OfficialLetterService } from "../officialLetter.service";
import { RejectSchema } from "../../validators/officialLetter.schema";

const baseRequest = (over: Record<string, unknown> = {}) => ({
  id: "req-1",
  employeeId: "emp-1",
  divisionCode: "D1",
  status: "PENDING_GENERATION",
  initiatedBy: "user-er",
  initiatedByRole: "DIVISION_ER",
  letterType: { name: "Service Letter", approverRole: "GM" },
  ...over,
});

describe("OfficialLetterService.rejectRequest", () => {
  let service: OfficialLetterService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockNotify.notifyUserById.mockResolvedValue(undefined);
    mockNotify.notifyEmployee.mockResolvedValue(undefined);
    service = new OfficialLetterService();
  });

  it("lets HR Ops reject at PENDING_GENERATION, audits it and tells the initiator the reason", async () => {
    mockRepo.findRequestById
      .mockResolvedValueOnce(baseRequest())
      .mockResolvedValueOnce(baseRequest({ status: "REJECTED" }));
    mockRepo.rejectRequest.mockResolvedValue(1);

    const result = await service.rejectRequest("req-1", "hr-1", "HR_OPS", "Employee not eligible");

    expect(mockRepo.rejectRequest).toHaveBeenCalledWith("req-1", "PENDING_GENERATION", {
      rejectedBy: "hr-1",
      rejectedByRole: "HR_OPS",
      rejectionReason: "Employee not eligible",
    });
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "REJECT", entity: "OfficialLetterRequest", entityId: "req-1" }),
    );
    expect(mockNotify.notifyUserById).toHaveBeenCalledWith(
      "user-er",
      expect.objectContaining({ message: expect.stringContaining("Employee not eligible") }),
    );
    expect(result).toMatchObject({ status: "REJECTED" });
  });

  it("notifies the employee when the request was self-service (no initiator)", async () => {
    mockRepo.findRequestById
      .mockResolvedValueOnce(baseRequest({ initiatedBy: null, initiatedByRole: null }))
      .mockResolvedValueOnce(baseRequest({ status: "REJECTED" }));
    mockRepo.rejectRequest.mockResolvedValue(1);

    await service.rejectRequest("req-1", "hr-1", "HR_OPS", "Duplicate request");

    expect(mockNotify.notifyUserById).not.toHaveBeenCalled();
    expect(mockNotify.notifyEmployee).toHaveBeenCalledWith("emp-1", expect.anything());
  });

  it("lets the configured approver reject at PENDING_APPROVAL", async () => {
    mockRepo.findRequestById
      .mockResolvedValueOnce(baseRequest({ status: "PENDING_APPROVAL" }))
      .mockResolvedValueOnce(baseRequest({ status: "REJECTED" }));
    mockRepo.rejectRequest.mockResolvedValue(1);

    await service.rejectRequest("req-1", "gm-1", "GM", "Salary figure is wrong");

    expect(mockRepo.rejectRequest).toHaveBeenCalledWith("req-1", "PENDING_APPROVAL", expect.anything());
  });

  it("refuses a user who is not the approver (403)", async () => {
    mockRepo.findRequestById.mockResolvedValueOnce(baseRequest({ status: "PENDING_APPROVAL" }));
    await expect(service.rejectRequest("req-1", "ceo-1", "CEO", "Not for me to see")).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(mockRepo.rejectRequest).not.toHaveBeenCalled();
  });

  it("refuses HR Ops once the request is waiting for approval, and any role once completed", async () => {
    mockRepo.findRequestById.mockResolvedValueOnce(baseRequest({ status: "PENDING_APPROVAL" }));
    await expect(service.rejectRequest("req-1", "hr-1", "HR_OPS", "Changed my mind")).rejects.toMatchObject({
      statusCode: 403,
    });
    mockRepo.findRequestById.mockResolvedValueOnce(baseRequest({ status: "COMPLETED" }));
    await expect(service.rejectRequest("req-1", "admin", "SUPER_ADMIN", "Too late now")).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("returns 409 when someone else actioned it first (second call)", async () => {
    mockRepo.findRequestById.mockResolvedValue(baseRequest());
    mockRepo.rejectRequest.mockResolvedValueOnce(1).mockResolvedValueOnce(0);

    await service.rejectRequest("req-1", "hr-1", "HR_OPS", "First rejection");
    await expect(service.rejectRequest("req-1", "hr-2", "HR_OPS", "Second rejection")).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(mockLogAudit).toHaveBeenCalledTimes(1);
  });

  it("returns 404 for an unknown request", async () => {
    mockRepo.findRequestById.mockResolvedValueOnce(null);
    await expect(service.rejectRequest("nope", "hr-1", "HR_OPS", "Does not exist")).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe("RejectSchema", () => {
  it("requires a reason", () => {
    expect(RejectSchema.safeParse({}).success).toBe(false);
    expect(RejectSchema.safeParse({ reason: "" }).success).toBe(false);
    expect(RejectSchema.safeParse({ reason: "     " }).success).toBe(false);
    expect(RejectSchema.safeParse({ reason: "abc" }).success).toBe(false);
    expect(RejectSchema.safeParse({ reason: "x".repeat(1001) }).success).toBe(false);
  });
  it("accepts and trims a real reason", () => {
    const r = RejectSchema.safeParse({ reason: "  Not eligible  " });
    expect(r.success && r.data.reason).toBe("Not eligible");
  });
});
