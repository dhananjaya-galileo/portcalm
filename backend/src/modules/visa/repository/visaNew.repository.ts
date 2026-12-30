import {
  ApprovalAction,
  ApprovalTransaction,
  CandidateType,
  OnboardingStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class VisaApprovalRepository {
  /* =====================================================
     WORKFLOW
  ====================================================== */

  createWorkflow(data: { code: string; name: string; isActive?: boolean }) {
    return prisma.workflow.create({ data });
  }

  createWorkflowStep(data: {
    workflowId: string;
    stepOrder: number;
    role: string;
    conditionField?: string;
    conditionValue?: string;
  }) {
    return prisma.workflowStep.create({ data });
  }

  getWorkflowByCode(code: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.workflow.findUnique({
      where: { code },
      include: {
        steps: { orderBy: { stepOrder: "asc" } },
      },
    });
  }

  async getCandidatesByActionType(
    userId: string,
    action?: ApprovalAction,
    status?: OnboardingStatus,
  ) {
    const whereClause: any = {
      transactions: {
        some: {
          actedBy: userId,
          ...(action && { action }),
        },
      },
    };

    // Add status filter if provided
    if (status) {
      whereClause.status = status;
    }

    return prisma.onboardingForm.findMany({
      where: whereClause,
      include: {
        workflow: {
          include: {
            steps: {
              orderBy: { stepOrder: "asc" },
            },
          },
        },
      },
      // orderBy: { updatedAt: "desc" },
    });
  }

  getWorkflowById(workflowId: string) {
    return prisma.workflow.findUnique({
      where: { id: workflowId },
      include: {
        steps: { orderBy: { stepOrder: "asc" } },
      },
    });
  }

  listActiveWorkflows() {
    return prisma.workflow.findMany({
      where: { isActive: true },
    });
  }

  async getWorkFlowStepByCurrentStep(
    stepOrder: number,
    workflowId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return await client.workflowStep.findUnique({
      where: {
        workflowId_stepOrder: {
          workflowId,
          stepOrder,
        },
      },
    });
  }

  /* =====================================================
     ONBOARDING FORM
  ====================================================== */

  createOnboardingForm(
    data: {
      id: string;
      candidateName: string;
      candidateType: CandidateType;
      workflowId: string;
      actedBy: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const { workflowId, actedBy, ...rest } = data;

    return client.onboardingForm.create({
      data: {
        ...rest,
        currentStepOrder: 1,
        status: OnboardingStatus.IN_PROGRESS,

        user: {
          connect: { id: actedBy },
        },

        workflow: {
          connect: { id: workflowId },
        },
      },
    });
  }

  getOnboardingForm(formId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.onboardingForm.findUnique({
      where: { id: formId },
      include: {
        workflow: {
          include: {
            steps: { orderBy: { stepOrder: "asc" } },
          },
        },
        transactions: {
          orderBy: { actedAt: "asc" },
        },
      },
    });
  }

  updateFormStep(
    formId: string,
    nextStepOrder: number,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.onboardingForm.update({
      where: { id: formId },
      data: {
        currentStepOrder: nextStepOrder,
        status: OnboardingStatus.IN_PROGRESS,
      },
    });
  }

  updateFormStatus(
    formId: string,
    status: OnboardingStatus,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.onboardingForm.update({
      where: { id: formId },
      data: { status },
    });
  }

  /* =====================================================
     APPROVAL TRANSACTIONS
  ====================================================== */

  createApprovalTransaction(
    data: {
      formId: string;
      stepOrder: number;
      role: string;
      action: ApprovalAction;
      actedBy: string;
      comment?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.approvalTransaction.create({ data });
  }

  getApprovalHistory(formId: string) {
    return prisma.approvalTransaction.findMany({
      where: { formId },
      orderBy: { actedAt: "asc" },
    });
  }

  getLastApproval(formId: string) {
    return prisma.approvalTransaction.findFirst({
      where: { formId },
      orderBy: { actedAt: "desc" },
    });
  }

  /* =====================================================
     HELPERS (VERY IMPORTANT)
  ====================================================== */

  getCurrentWorkflowStep(formId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.onboardingForm.findUnique({
      where: { id: formId },
      select: {
        currentStepOrder: true,
        workflow: {
          select: {
            steps: true,
          },
        },
      },
    });
  }

  getNextStep(
    workflowId: string,
    currentStepOrder: number,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.workflowStep.findFirst({
      where: {
        workflowId,
        stepOrder: { gt: currentStepOrder },
      },
      orderBy: { stepOrder: "asc" },
    });
  }

  // getCandidateIdsByUserId(userId: string) {
  //   return prisma.approvalTransaction.findMany({
  //     where: { actedBy: userId },
  //     select: { id: true },
  //   });
  // }

  getCandidateIdsByUserId(userId: string) {
    return prisma.onboardingForm.findMany({
      where: { createdBy: userId },
      select: { id: true },
    });
  }

  // In WorkflowRepository class
  getCandidatesWithTimeline(userId: string) {
    return prisma.onboardingForm.findMany({
      where: { createdBy: userId },
      include: {
        workflow: {
          include: {
            steps: {
              orderBy: { stepOrder: "asc" },
            },
          },
        },
        transactions: {
          orderBy: { actedAt: "asc" },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });
  }

  // In WorkflowRepository class
  getCandidateWithTimelineById(candidateId: string) {
    return prisma.onboardingForm.findUnique({
      where: { id: candidateId },
      include: {
        workflow: {
          include: {
            steps: {
              orderBy: { stepOrder: "asc" },
            },
          },
        },
        transactions: {
          orderBy: { actedAt: "asc" },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });
  }

  // Get candidates where a specific user has acted on them
  getCandidatesWhereUserActed(userId: string, action?: ApprovalAction) {
    return prisma.onboardingForm.findMany({
      where: {
        transactions: {
          some: {
            actedBy: userId,
            ...(action && { action }),
          },
        },
      },
      include: {
        workflow: {
          include: {
            steps: {
              orderBy: { stepOrder: "asc" },
            },
          },
        },
        transactions: {
          orderBy: { actedAt: "asc" },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });
  }

  // Get candidates pending action for a specific user
  getCandidatesPendingForUser(userId: string, userRole: string) {
    return prisma.onboardingForm.findMany({
      where: {
        status: OnboardingStatus.IN_PROGRESS,
        workflow: {
          steps: {
            some: {
              role: userRole,
              // This gets forms where current step matches user's role
            },
          },
        },
      },
      include: {
        workflow: {
          include: {
            steps: {
              orderBy: { stepOrder: "asc" },
            },
          },
        },
        transactions: {
          orderBy: { actedAt: "asc" },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });
  }

  async getLastApprovalTransactionPerForm(
    formIds: string[],
    role: string,
    action: ApprovalAction,
  ): Promise<ApprovalTransaction[]> {
    // Get all matching transactions
    const transactions = await prisma.approvalTransaction.findMany({
      where: {
        formId: {
          in: formIds,
        },
        role: role,
        action: action,
      },
      orderBy: {
        actedAt: "desc",
      },
      include: {
        user: true,
        form: true,
      },
    });

    // Group by formId and take the most recent for each
    const lastTransactionPerForm = new Map<string, ApprovalTransaction>();

    for (const transaction of transactions) {
      if (!lastTransactionPerForm.has(transaction.formId)) {
        lastTransactionPerForm.set(transaction.formId, transaction);
      }
    }

    return Array.from(lastTransactionPerForm.values());
  }
}
