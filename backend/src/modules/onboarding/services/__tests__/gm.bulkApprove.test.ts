import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../../../config/roles";

vi.mock("../../../../lib/prisma", () => ({ prisma: {} }));

import { GmService } from "../gm.service";
import ErrorHandler from "../../../../middlewares/errorHandler.middleware";
import { GmBulkApproveSchema } from "../../validators/gmBulkApprove.schema";

const approver = {
  id: "user-1",
  role: Role.GM,
  email: "gm@example.com",
  name: "GM User",
};

describe("GmService.bulkGmApprove (PP-1338)", () => {
  let service: GmService;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let anyService: any;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    service = new GmService();
    anyService = service;
  });

  it("splits candidates into approved, skipped and failed", async () => {
    anyService.workflowRepository = {
      isOnboardingFormApproved: vi.fn(async (id: string) => id === "b"),
    };
    const approve = vi
      .spyOn(service, "GmApprove")
      .mockImplementation(async (id: string) => {
        if (id === "c") throw new ErrorHandler("Pending Onboarding Reviewer to confirm", 401);
        return {} as never;
      });

    const summary = await service.bulkGmApprove(["a", "b", "c"], approver, "ok");

    expect(summary.approved).toEqual(["a"]);
    expect(summary.skipped).toEqual([{ candidateId: "b", reason: "Already approved" }]);
    expect(summary.failed).toEqual([
      { candidateId: "c", reason: "Pending Onboarding Reviewer to confirm" },
    ]);
    expect(approve).toHaveBeenCalledTimes(2);
  });

  it("does not echo non-operational error messages", async () => {
    anyService.workflowRepository = {
      isOnboardingFormApproved: vi.fn(async () => false),
    };
    vi.spyOn(service, "GmApprove").mockRejectedValue(
      new Error('connect ECONNREFUSED 10.0.0.5:5432 password=secret'),
    );

    const summary = await service.bulkGmApprove(["a"], approver);

    expect(summary.failed).toHaveLength(1);
    expect(summary.failed[0].reason).toBe("Unexpected error while approving this candidate");
    expect(JSON.stringify(summary)).not.toContain("secret");
  });

  it("keeps going after a failure and reports a missing form as failed", async () => {
    anyService.workflowRepository = {
      isOnboardingFormApproved: vi.fn(async (id: string) => {
        if (id === "a") throw new ErrorHandler("Onboarding form with ID a not found", 404);
        return false;
      }),
    };
    vi.spyOn(service, "GmApprove").mockResolvedValue({} as never);

    const summary = await service.bulkGmApprove(["a", "b"], approver);

    expect(summary.failed.map((f) => f.candidateId)).toEqual(["a"]);
    expect(summary.approved).toEqual(["b"]);
  });
});

describe("GmService.GmApprove side effects after commit (PP-1337)", () => {
  it("reports success when the contract e-mail or notification fails after the commit", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const service = new GmService();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = service as any;
    const committed = { id: "tx-1", formId: "cand-1", stepOrder: 3 };
    s.candidateRepository = {
      findById: vi.fn(async () => ({
        id: "cand-1",
        email: "c@example.com",
        fullName: "Test Candidate",
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
      })),
    };
    s.employeeMasterDataRepository = {
      findDocumentByDocTypeAndEmployeeId: vi.fn(async () => ({ isApproved: true, fileKey: "k" })),
    };
    s.userRepository = {
      findById: vi.fn(async () => ({ id: "user-1" })),
      findUserRoleDisplayName: vi.fn(async () => "General Manager"),
    };
    s.workflowRepository = { isOnboardingFormApproved: vi.fn(async () => false) };
    s.executeInTransaction = vi.fn(async () => committed);
    s.s3Service = { getFileByKey: vi.fn(async () => { throw new Error("S3 down"); }) };

    await expect(service.GmApprove("cand-1", approver)).resolves.toBe(committed);
    // The contract e-mail is switched off for now (PP-1334): nothing is downloaded or queued.
    // When the e-mail is restored, change this back to toHaveBeenCalled().
    expect(s.s3Service.getFileByKey).not.toHaveBeenCalled();
  });
});

describe("GmBulkApproveSchema", () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";

  it("accepts a single multipart string id as a one element list", () => {
    expect(GmBulkApproveSchema.parse({ candidateIds: id }).candidateIds).toEqual([id]);
  });

  it("rejects an empty list, non-uuid ids and more than 50 ids", () => {
    expect(GmBulkApproveSchema.safeParse({ candidateIds: [] }).success).toBe(false);
    expect(GmBulkApproveSchema.safeParse({ candidateIds: ["x"] }).success).toBe(false);
    expect(GmBulkApproveSchema.safeParse({ candidateIds: Array(51).fill(id) }).success).toBe(false);
    expect(GmBulkApproveSchema.safeParse({ candidateIds: Array(50).fill(id) }).success).toBe(true);
  });
});
