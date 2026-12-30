// onboarding/repositories/workflow.repository.ts
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class VisaWorkflowRepository {
  /**
   * Get current workflow step for a role in visa processing workflow
   */
  async getCurrentWorkflowStepForVisaProcessing(role: string) {
    console.log(
      `Looking for workflow step: role=${role}, workflowCode=VISA_PROCESSING_LE_ENTRY_VISA`
    );

    const workflow = await prisma.workflow.findUnique({
      where: { code: "VISA_PROCESSING_LE_ENTRY_VISA" },
    });

    console.log("Workflow found:", workflow);

    if (!workflow) {
      throw new ErrorHandler("VISA_PROCESSING_LE_ENTRY_VISA workflow not found", 404);
    }

    const step = await prisma.workflowStep.findFirst({
      where: {
        workflowId: workflow.id,
        role: role,
      },
      orderBy: {
        stepOrder: "asc",
      },
    });

    console.log("Workflow step found:", step);
    return step;
  }

  /**
   * Get pending forms for visa processing (forms at current step)
   * FIX: Include both PENDING and IN_PROGRESS statuses
   */
  async getPendingVisaProcessingForms(role: string, currentStepOrder: number) {
    console.log(
      `Getting pending forms: role=${role}, stepOrder=${currentStepOrder}`
    );

    const workflow = await prisma.workflow.findUnique({
      where: { code: "VISA_PROCESSING_LE_ENTRY_VISA" },
    });

    if (!workflow) {
      return [];
    }

    console.log("Workflow ID:", workflow.id);

    // FIX: Include both PENDING and IN_PROGRESS statuses
    const forms = await prisma.onboardingForm.findMany({
      where: {
        candidateType: "EXPAT",
        currentStepOrder: currentStepOrder,
        workflowId: workflow.id,
        status: {
          in: ["PENDING", "IN_PROGRESS"], // Changed from just "PENDING"
        },
      },
      include: {
        workflow: {
          include: {
            steps: true,
          },
        },
      },
    });

    console.log(
      `Found ${forms.length} forms at step ${currentStepOrder} with status PENDING/IN_PROGRESS`
    );

    forms.forEach((form, index) => {
      console.log(`Form ${index + 1}:`, {
        id: form.id,
        candidateName: form.candidateName,
        currentStepOrder: form.currentStepOrder,
        status: form.status, // Will show IN_PROGRESS
        workflowCode: form.workflow.code,
      });
    });

    return forms;
  }

  /**
   * Get all forms for expat candidates with specific workflow
   */
  async getFormsByWorkflowCodeForExpats(
    workflowCode: string,
    candidateIds?: string[]
  ) {
    const workflow = await prisma.workflow.findUnique({
      where: { code: workflowCode },
    });

    if (!workflow) {
      return [];
    }

    const whereCondition: any = {
      candidateType: "EXPAT",
      workflowId: workflow.id,
    };

    if (candidateIds && candidateIds.length > 0) {
      whereCondition.id = { in: candidateIds };
    }

    return await prisma.onboardingForm.findMany({
      where: whereCondition,
      include: {
        workflow: true,
      },
    });
  }

  /**
   * Get forms by candidate IDs
   */
  async getFormsByCandidateIds(candidateIds: string[]) {
    return await prisma.onboardingForm.findMany({
      where: {
        id: { in: candidateIds },
        candidateType: "EXPAT",
      },
      include: {
        workflow: true,
      },
    });
  }
}
