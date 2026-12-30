import { OnboardingStatus } from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { WorkflowRepository } from "../repositories/workflow.repository";

export function assertOnboardingWorkflowActive(
  status: OnboardingStatus | string | null | undefined,
): void {
  if (status === OnboardingStatus.CANCELLED) {
    throw new ErrorHandler(
      "This onboarding application has been cancelled or withdrawn and cannot be processed further",
      400,
    );
  }
}

export async function assertCandidateWorkflowActive(
  workflowRepository: WorkflowRepository,
  candidateId: string,
  tx?: Parameters<WorkflowRepository["getOnboardingForm"]>[1],
): Promise<void> {
  const form = await workflowRepository.getOnboardingForm(candidateId, tx);
  if (!form) {
    throw new ErrorHandler("Onboarding form not found", 404);
  }
  assertOnboardingWorkflowActive(form.status);
}
