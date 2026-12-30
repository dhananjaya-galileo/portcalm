import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { PcecService } from "./pcec.service";

export class CeoService extends BaseService {
  private repository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private candidateRepo = new CandidateRepository();
  private pcecService = new PcecService();

  async getReview(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    return candidate;
  }

  async getAllCandidateForOnboarding(
    userId: string,
    role: string,
    status?: ApprovalAction
  ) {
    const getCurrentStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "VISA_PROCESSING_LE_ENTRY_VISA",
        role,
      });

    const onboardingForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");

    const candidateIds = onboardingForms.map((form) => form.id);

    const candidates = await this.repository.getAllCandidatesByIds(
      candidateIds
    );

    if (status) {
      let filteredCandidates;

      if (status === "PENDING") {
        filteredCandidates =
          await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: candidateIds,
            currentStepOrder: getCurrentStep.stepOrder,
          });
      } else {
        filteredCandidates =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            candidateIds,
            role,
            status
          );
      }

      const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

      return candidates.filter((candidate) => formIdSet.has(candidate.id));
    }

    return candidates.map((candidate) => {
      const form = onboardingForms.find((f) => f.id === candidate.id);

      if (!form) {
        return {
          ...candidate,
          timeline: [],
          currentStep: null,
        };
      }

      return {
        ...candidate,
        status: form.status,
      };
    });
  }

  async getSidebarStats() {
    const pcecStats = await this.pcecService.getPcecBatchInfo();

    return {
      pcecOpenBatches: pcecStats.open || 0,
    };
  }
}
