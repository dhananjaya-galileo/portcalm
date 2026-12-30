import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  prisma: {
    $transaction: vi.fn(),
    user: { updateMany: vi.fn() },
  },
  candidateRepo: { findById: vi.fn(), hasOfferLetterGenerated: vi.fn(), resetJoiningAndReviewerFlags: vi.fn() },
  workflowRepo: {
    getOnboardingForm: vi.fn(),
    createTimelineEntry: vi.fn(),
    createApprovalTransaction: vi.fn(),
    reactivateFormInProgress: vi.fn(),
  },
  reOnboardingRepo: {
    findPendingEvent: vi.fn(),
    findActiveTemplate: vi.fn(),
    createEventWithApproval: vi.fn(),
    findEventForAction: vi.fn(),
    createApprovalTransaction: vi.fn(),
    finalizeApproval: vi.fn(),
    rejectApproval: vi.fn(),
  },
  restoreRepo: {
    hasTaggedCredentials: vi.fn(),
    assertNoUniqueCollisions: vi.fn(),
    restoreCredentials: vi.fn(),
  },
  notify: { notifyRole: vi.fn() },
}));

vi.mock("../../../../lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("../../../user/repositories/divisions.repository", () => ({
  DivisionsRepository: vi.fn(function () {
    return {};
  }),
}));
vi.mock("../../repositories/candidate.repository", () => ({
  CandidateRepository: vi.fn(function () {
    return m.candidateRepo;
  }),
}));
vi.mock("../../repositories/workflow.repository", () => ({
  WorkflowRepository: vi.fn(function () {
    return m.workflowRepo;
  }),
}));
vi.mock("../../repositories/candidateReOnboarding.repository", () => ({
  CandidateReOnboardingRepository: vi.fn(function () {
    return m.reOnboardingRepo;
  }),
}));
vi.mock("../../repositories/candidateRestore.repository", () => ({
  CandidateRestoreRepository: vi.fn(function () {
    return m.restoreRepo;
  }),
}));
vi.mock("../onboarding.notification.service", () => ({
  AppNotificationService: vi.fn(function () {
    return m.notify;
  }),
}));

import { CandidateReOnboardingService } from "../candidateReOnboarding.service";

describe("CandidateReOnboardingService credentials", () => {
  let service: CandidateReOnboardingService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CandidateReOnboardingService();
  });

  it("submit does not reactivate the tagged login and checks for collisions", async () => {
    m.candidateRepo.findById.mockResolvedValue({ id: "c1", email: "a@b.c__CANCELLED__1", isExpat: false });
    m.workflowRepo.getOnboardingForm.mockResolvedValue({ status: "CANCELLED", currentStepOrder: 3 });
    m.candidateRepo.hasOfferLetterGenerated.mockResolvedValue(true);
    m.reOnboardingRepo.findPendingEvent.mockResolvedValue(null);
    m.restoreRepo.hasTaggedCredentials.mockResolvedValue({ tagged: true, original: { email: "a@b.c" } });
    m.reOnboardingRepo.findActiveTemplate.mockResolvedValue({ id: "t", steps: [{ id: "s1", stepOrder: 1 }] });
    m.reOnboardingRepo.createEventWithApproval.mockResolvedValue({ id: "e1" });

    await service.submitReOnboarding("c1", "u1", "reason", "DIVISION_ER");

    expect(m.restoreRepo.assertNoUniqueCollisions).toHaveBeenCalledWith("c1", { email: "a@b.c" });
    expect(m.prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it("submit stops when the original credentials are already used", async () => {
    m.candidateRepo.findById.mockResolvedValue({ id: "c1", isExpat: false });
    m.workflowRepo.getOnboardingForm.mockResolvedValue({ status: "CANCELLED", currentStepOrder: 3 });
    m.candidateRepo.hasOfferLetterGenerated.mockResolvedValue(true);
    m.reOnboardingRepo.findPendingEvent.mockResolvedValue(null);
    m.restoreRepo.hasTaggedCredentials.mockResolvedValue({ tagged: true, original: {} });
    m.restoreRepo.assertNoUniqueCollisions.mockRejectedValue(new Error("clash"));

    await expect(service.submitReOnboarding("c1", "u1", "reason", "DIVISION_ER")).rejects.toThrow("clash");
    expect(m.reOnboardingRepo.createEventWithApproval).not.toHaveBeenCalled();
  });

  it("final approval removes the cancel tag before reactivating the form", async () => {
    const tx = { tx: true };
    m.prisma.$transaction.mockImplementation(async (fn: (t: unknown) => unknown) => fn(tx));
    m.reOnboardingRepo.findEventForAction.mockResolvedValue({
      candidate: { id: "c1", fullName: "A B" },
      reOnboardingRequest: { id: "r1" },
      approval: {
        id: "ap1",
        status: "PENDING",
        currentStep: 2,
        pendingAt: { role: { name: "ONBOARDING_REVIEWER" } },
        template: { steps: [{ stepOrder: 1 }, { stepOrder: 2 }] },
      },
    });
    m.workflowRepo.getOnboardingForm.mockResolvedValue({ currentStepOrder: 3 });

    const order: string[] = [];
    m.restoreRepo.restoreCredentials.mockImplementation(async () => {
      order.push("restore");
    });
    m.workflowRepo.reactivateFormInProgress.mockImplementation(async () => {
      order.push("reactivate");
    });

    await service.actOnReOnboardingApproval("e1", "APPROVE", "u2", "ONBOARDING_REVIEWER");

    expect(m.restoreRepo.restoreCredentials).toHaveBeenCalledWith("c1", tx);
    expect(order).toEqual(["restore", "reactivate"]);
  });

  it("a rejected re-onboarding does not touch credentials", async () => {
    const tx = {};
    m.prisma.$transaction.mockImplementation(async (fn: (t: unknown) => unknown) => fn(tx));
    m.reOnboardingRepo.findEventForAction.mockResolvedValue({
      candidate: { id: "c1", fullName: "A B" },
      reOnboardingRequest: { id: "r1" },
      approval: {
        id: "ap1",
        status: "PENDING",
        currentStep: 1,
        pendingAt: { role: { name: "ONBOARDING_REVIEWER" } },
        template: { steps: [{ stepOrder: 1 }] },
      },
    });
    m.workflowRepo.getOnboardingForm.mockResolvedValue({ currentStepOrder: 3 });

    await service.actOnReOnboardingApproval("e1", "REJECT", "u2", "ONBOARDING_REVIEWER");

    expect(m.restoreRepo.restoreCredentials).not.toHaveBeenCalled();
  });
});
