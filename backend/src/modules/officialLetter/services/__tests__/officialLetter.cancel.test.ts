import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRepo, mockDivisions, mockLogAudit, mockNotify } = vi.hoisted(() => ({
  mockRepo: {
    findRequestById: vi.fn(),
    requestCancel: vi.fn(),
    decideCancel: vi.fn(),
    rejectRequest: vi.fn(),
    uploadLetter: vi.fn(),
    approveRequest: vi.fn(),
  },
  mockDivisions: {
    getDivisionAndSubDivisionCodesByUserId: vi.fn(),
    getDivisionScopeByHrbpId: vi.fn(),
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
  return { ...actual, OfficialLetterRepository: vi.fn(function () { return mockRepo; }) };
});
vi.mock("../../../user/repositories/divisions.repository", () => ({
  DivisionsRepository: vi.fn(function () { return mockDivisions; }),
}));
vi.mock("../../../audit/hooks/manualAuditHook", () => ({ logAudit: mockLogAudit }));
vi.mock("../../../onboarding/services/onboarding.notification.service", () => ({
  AppNotificationService: vi.fn(function () { return mockNotify; }),
}));
vi.mock("../../../../lib/prisma", () => ({ prisma: {} }));
vi.mock("../../../../services/s3.service", () => ({ S3Service: vi.fn(function () { return {}; }) }));
vi.mock("../../../user/services/userSign.service", () => ({ UserSignService: vi.fn() }));
vi.mock("../../../templateEngine/services/document.service", () => ({ DocumentService: {} }));

import { OfficialLetterService } from "../officialLetter.service";
import {
  CancelWithdrawLetterDecisionSchema,
  CancelWithdrawLetterSchema,
} from "../../validators/officialLetter.schema";

const req = (over: Record<string, unknown> = {}) => ({
  id: "req-1",
  employeeId: "emp-1",
  divisionCode: "D1",
  subdivisionCode: "L1",
  status: "PENDING_GENERATION",
  cancelWithdrawStatus: "NONE",
  cancelWithdrawType: null,
  cancelWithdrawRequestedById: null,
  cancelWithdrawRequestedByRole: null,
  employee: { fullName: "Test Employee" },
  letterType: { name: "Service Letter", code: "SERVICE-LETTER", approverRole: "GM" },
  ...over,
});

const er = { id: "er-1", role: "DIVISION_ER" };
const head = { id: "head-1", role: "DIVISION_HEAD" };

describe("OfficialLetterService cancel / withdraw", () => {
  let service: OfficialLetterService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockNotify.notifyRole.mockResolvedValue(undefined);
    mockNotify.notifyUserById.mockResolvedValue(undefined);
    mockDivisions.getDivisionAndSubDivisionCodesByUserId.mockResolvedValue({ productCodes: ["D1"], lobCodes: ["L1"] });
    mockDivisions.getDivisionScopeByHrbpId.mockResolvedValue({ productCodes: ["D1"], lobCodes: ["L1"] });
    service = new OfficialLetterService();
  });

  describe("request", () => {
    it("Division ER request becomes pending approval and the Division Head is notified", async () => {
      mockRepo.findRequestById.mockResolvedValue(req());
      mockRepo.requestCancel.mockResolvedValue(1);

      await service.cancelOrWithdraw("req-1", er, "CANCEL", "Raised by mistake");

      expect(mockRepo.requestCancel).toHaveBeenCalledWith("req-1", {
        type: "CANCEL",
        reason: "Raised by mistake",
        actorId: "er-1",
        actorRole: "DIVISION_ER",
        immediate: false,
      });
      expect(mockNotify.notifyRole.mock.calls[0][0]).toBe("DIVISION_HEAD");
      expect(mockLogAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "CANCEL_REQUESTED" }));
    });

    it("a Division Head request takes effect immediately and tells HR Ops", async () => {
      mockRepo.findRequestById.mockResolvedValue(req());
      mockRepo.requestCancel.mockResolvedValue(1);

      await service.cancelOrWithdraw("req-1", head, "WITHDRAW", "No longer needed");

      expect(mockRepo.requestCancel).toHaveBeenCalledWith("req-1", expect.objectContaining({ immediate: true, type: "WITHDRAW" }));
      expect(mockNotify.notifyRole.mock.calls.map((c) => c[0])).toEqual(["HR_OPS"]);
    });

    it("an employee can cancel their own request but not someone else's", async () => {
      mockRepo.findRequestById.mockResolvedValue(req());
      mockRepo.requestCancel.mockResolvedValue(1);
      await service.cancelOrWithdraw("req-1", { id: "u1", role: "EMPLOYEE", employeeId: "emp-1" }, "CANCEL", "Not needed");

      await expect(
        service.cancelOrWithdraw("req-1", { id: "u2", role: "EMPLOYEE", employeeId: "emp-2" }, "CANCEL", "Not mine"),
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it("refuses someone outside the division scope (403), HRBP uses its own scope", async () => {
      mockRepo.findRequestById.mockResolvedValue(req({ divisionCode: "D9" }));
      await expect(service.cancelOrWithdraw("req-1", er, "CANCEL", "Wrong division")).rejects.toMatchObject({ statusCode: 403 });

      mockRepo.findRequestById.mockResolvedValue(req());
      mockRepo.requestCancel.mockResolvedValue(1);
      await service.cancelOrWithdraw("req-1", { id: "h1", role: "HRBP" }, "CANCEL", "HRBP cancels");
      expect(mockDivisions.getDivisionScopeByHrbpId).toHaveBeenCalledWith("h1");
    });

    it.each(["COMPLETED", "CANCELLED", "REJECTED"])("refuses a %s request (400)", async (status) => {
      mockRepo.findRequestById.mockResolvedValue(req({ status }));
      await expect(service.cancelOrWithdraw("req-1", er, "CANCEL", "Too late")).rejects.toMatchObject({ statusCode: 400 });
      expect(mockRepo.requestCancel).not.toHaveBeenCalled();
    });

    it("allows cancelling while awaiting approval (until COMPLETED)", async () => {
      mockRepo.findRequestById.mockResolvedValue(req({ status: "PENDING_APPROVAL" }));
      mockRepo.requestCancel.mockResolvedValue(1);
      await expect(service.cancelOrWithdraw("req-1", er, "CANCEL", "Changed plan")).resolves.toBeDefined();
    });

    it("a second request while one is pending is refused (409), and a lost race is 409", async () => {
      mockRepo.findRequestById.mockResolvedValue(req({ cancelWithdrawStatus: "PENDING_APPROVAL" }));
      await expect(service.cancelOrWithdraw("req-1", er, "CANCEL", "Again please")).rejects.toMatchObject({ statusCode: 409 });

      mockRepo.findRequestById.mockResolvedValue(req());
      mockRepo.requestCancel.mockResolvedValue(0);
      await expect(service.cancelOrWithdraw("req-1", er, "CANCEL", "Lost the race")).rejects.toMatchObject({ statusCode: 409 });
    });

    it("404 for an unknown request", async () => {
      mockRepo.findRequestById.mockResolvedValue(null);
      await expect(service.cancelOrWithdraw("x", er, "CANCEL", "Nothing here")).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe("generation is blocked while a cancellation is pending", () => {
    const pending = () => req({ cancelWithdrawStatus: "PENDING_APPROVAL" });

    it("upload", async () => {
      mockRepo.findRequestById.mockResolvedValue(pending());
      await expect(service.uploadLetter("req-1", "hr-1", { buffer: Buffer.from("x") } as any)).rejects.toMatchObject({ statusCode: 409 });
      expect(mockRepo.uploadLetter).not.toHaveBeenCalled();
    });
    it("generate from template", async () => {
      mockRepo.findRequestById.mockResolvedValue(pending());
      await expect(service.generateFromTemplate("req-1", "hr-1")).rejects.toMatchObject({ statusCode: 409 });
    });
    it("approve", async () => {
      mockRepo.findRequestById.mockResolvedValue(req({ status: "PENDING_APPROVAL", cancelWithdrawStatus: "PENDING_APPROVAL" }));
      await expect(service.approveRequest("req-1", "gm-1", "GM")).rejects.toMatchObject({ statusCode: 409 });
      expect(mockRepo.approveRequest).not.toHaveBeenCalled();
    });
    it("reject", async () => {
      mockRepo.findRequestById.mockResolvedValue(pending());
      await expect(service.rejectRequest("req-1", "hr-1", "HR_OPS", "Not eligible")).rejects.toMatchObject({ statusCode: 409 });
      expect(mockRepo.rejectRequest).not.toHaveBeenCalled();
    });
  });

  describe("Division Head decision", () => {
    const pendingReq = () =>
      req({
        cancelWithdrawStatus: "PENDING_APPROVAL",
        cancelWithdrawType: "CANCEL",
        cancelWithdrawRequestedById: "er-1",
        cancelWithdrawRequestedByRole: "DIVISION_ER",
      });

    it("approve cancels, tells the requester and HR Ops", async () => {
      mockRepo.findRequestById.mockResolvedValue(pendingReq());
      mockRepo.decideCancel.mockResolvedValue(1);

      await service.decideCancelWithdraw("req-1", head, true, "OK");

      expect(mockRepo.decideCancel).toHaveBeenCalledWith("req-1", { approve: true, actorId: "head-1", comment: "OK" });
      expect(mockNotify.notifyUserById).toHaveBeenCalledWith("er-1", expect.objectContaining({ redirectUrl: "/division-er/official-letters" }));
      expect(mockNotify.notifyRole.mock.calls.map((c) => c[0])).toEqual(["HR_OPS"]);
      expect(mockLogAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "CANCEL_APPROVED" }));
    });

    it("reject puts it back in the queue: requester told, HR Ops not told", async () => {
      mockRepo.findRequestById.mockResolvedValue(pendingReq());
      mockRepo.decideCancel.mockResolvedValue(1);

      await service.decideCancelWithdraw("req-1", head, false, "Still needed");

      expect(mockRepo.decideCancel).toHaveBeenCalledWith("req-1", expect.objectContaining({ approve: false }));
      expect(mockNotify.notifyUserById).toHaveBeenCalledTimes(1);
      expect(mockNotify.notifyRole).not.toHaveBeenCalled();
    });

    it("409 when nothing is pending or the decision was already made", async () => {
      mockRepo.findRequestById.mockResolvedValue(req());
      await expect(service.decideCancelWithdraw("req-1", head, true)).rejects.toMatchObject({ statusCode: 409 });

      mockRepo.findRequestById.mockResolvedValue(pendingReq());
      mockRepo.decideCancel.mockResolvedValue(0);
      await expect(service.decideCancelWithdraw("req-1", head, true)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("a Division Head outside the division cannot decide (403)", async () => {
      mockRepo.findRequestById.mockResolvedValue({ ...pendingReq(), divisionCode: "D9" });
      await expect(service.decideCancelWithdraw("req-1", head, true)).rejects.toMatchObject({ statusCode: 403 });
      expect(mockRepo.decideCancel).not.toHaveBeenCalled();
    });
  });

  describe("schemas", () => {
    it("cancel needs a type and a reason", () => {
      expect(CancelWithdrawLetterSchema.safeParse({ type: "CANCEL" }).success).toBe(false);
      expect(CancelWithdrawLetterSchema.safeParse({ type: "CANCEL", reason: "   " }).success).toBe(false);
      expect(CancelWithdrawLetterSchema.safeParse({ type: "DELETE", reason: "x" }).success).toBe(false);
      expect(CancelWithdrawLetterSchema.safeParse({ type: "WITHDRAW", reason: "Not needed" }).success).toBe(true);
    });
    it("decision comment is optional", () => {
      expect(CancelWithdrawLetterDecisionSchema.safeParse({}).success).toBe(true);
    });
  });
});
