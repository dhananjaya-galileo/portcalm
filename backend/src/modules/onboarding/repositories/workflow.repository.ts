import {
  ApplicantType,
  ApprovalAction,
  ApprovalTransaction,
  CandidateType,
  OnboardingForm,
  OnboardingStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { OnboardingFormDTO } from "../dtos/workflow.dto";
import { assertOnboardingWorkflowActive } from "../utils/workflowGuards";

interface GetWorkflowStepByCodeAndRoleParams {
  workflowCode: string;
  role: string;
}

interface VerifyMultipleFormsCurrentStepParams {
  formIds: string[];
  currentStepOrder: number;
}

export class WorkflowRepository {
  /* =====================================================
     WORKFLOW
  ====================================================== */

  createWorkflow(data: { code: string; name: string; isActive?: boolean }) {
    return prisma.workflow.create({ data });
  }

  async upsertWorkflow(
    data: { code: string; name: string; isActive?: boolean },
    steps: { stepOrder: number; role: string; conditionField?: string; conditionValue?: string }[],
  ) {
    // Upsert workflow by code (unique key)
    const workflow = await prisma.workflow.upsert({
      where: { code: data.code },
      create: data,
      update: { name: data.name, isActive: data.isActive ?? true },
    });

    // Upsert each step by (workflowId + stepOrder) — safe: only updates metadata, never deletes
    for (const step of steps) {
      const existing = await prisma.workflowStep.findFirst({
        where: { workflowId: workflow.id, stepOrder: step.stepOrder },
      });
      if (existing) {
        await prisma.workflowStep.update({
          where: { id: existing.id },
          data: {
            role: step.role,
            conditionField: step.conditionField ?? null,
            conditionValue: step.conditionValue ?? null,
          },
        });
      } else {
        await prisma.workflowStep.create({
          data: { ...step, workflowId: workflow.id },
        });
      }
    }

    return workflow;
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
    tx?: Prisma.TransactionClient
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

  private async assertWorkflowCanProceed(
    formId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = getPrismaClient(tx);
    const form = await client.onboardingForm.findUnique({
      where: { id: formId },
      select: { status: true },
    });

    if (!form) {
      throw new ErrorHandler("Onboarding form not found", 404);
    }

    assertOnboardingWorkflowActive(form.status);
  }

  async removePendingApprovalTransactions(
    formId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.approvalTransaction.deleteMany({
      where: {
        formId,
        action: ApprovalAction.PENDING,
      },
    });
  }

  createOnboardingForm(
    data: {
      id: string;
      candidateName: string;
      candidateType: CandidateType;
      applicantType?: ApplicantType;
      workflowId: string;
      actedBy: string;
      // Rejoin fields
      isRejoin?: boolean;
      isHrbpRequired?: boolean;
      previousSubdivisionCode?: string;
      linkedEmployeeId?: string;
      // Rehire compliance fields
      isRehireRestricted?: boolean;
      divisionHeadStepOrder?: number | null;
      reopenCount?: number;
      isPermanentlyRejected?: boolean;
    },
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);

    const { actedBy, ...rest } = data;

    return client.onboardingForm.create({
      data: {
        ...rest,
        createdBy: actedBy,
        currentStepOrder: 1,
        status: OnboardingStatus.IN_PROGRESS,
      },
    });
  }

  updateOnboardingForm(
    formId: string,
    data: {
      candidateName?: string,
      candidateType?: CandidateType,
      workflowId?: string;
      currentStepOrder?: number;
      status?: OnboardingStatus;
      isRejoin?: boolean;
      isHrbpRequired?: boolean;
      previousSubdivisionCode?: string | null;
      linkedEmployeeId?: string | null;
      // Rehire compliance fields
      isRehireRestricted?: boolean;
      divisionHeadStepOrder?: number | null;
      reopenCount?: number;
      isPermanentlyRejected?: boolean;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.onboardingForm.update({
      where: { id: formId },
      data,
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

  async updateFormStep(
    formId: string,
    nextStepOrder: number,
    tx?: Prisma.TransactionClient
  ) {
    await this.assertWorkflowCanProceed(formId, tx);
    const client = getPrismaClient(tx);
    return client.onboardingForm.update({
      where: { id: formId },
      data: {
        currentStepOrder: nextStepOrder,
        status: OnboardingStatus.IN_PROGRESS,
      },
    });
  }

  async updateFormStatus(
    formId: string,
    status: OnboardingStatus,
    tx?: Prisma.TransactionClient
  ) {
    if (status !== OnboardingStatus.CANCELLED) {
      await this.assertWorkflowCanProceed(formId, tx);
    }
    const client = getPrismaClient(tx);
    return client.onboardingForm.update({
      where: { id: formId },
      data: { status },
    });
  }

  /** Writes a Timeline-visible ApprovalTransaction entry without the
   *  assertWorkflowCanProceed guard. Used for RE_ONBOARDING submit/intermediate
   *  approve/reject steps, which happen while the OnboardingForm is still
   *  CANCELLED/REJECTED (before the final step reactivates it) — the guarded
   *  createApprovalTransaction would otherwise block these on a CANCELLED form. */
  async createTimelineEntry(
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

  /** Restores a CANCELLED/REJECTED onboarding form back to IN_PROGRESS at its
   *  preserved currentStepOrder (no re-approval needed). Used for the "Restore"
   *  action on withdrawals that happened before Offer Letter/LE issuance.
   *  Bypasses assertWorkflowCanProceed for the same reason as reactivateFormAsApproved. */
  async reactivateFormInProgress(formId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.onboardingForm.update({
      where: { id: formId },
      data: { status: OnboardingStatus.IN_PROGRESS },
    });
  }

  /* =====================================================
     APPROVAL TRANSACTIONS
  ====================================================== */

  async createApprovalTransaction(
    data: {
      formId: string;
      stepOrder: number;
      role: string;
      action: ApprovalAction;
      actedBy: string;
      comment?: string;
    },
    tx?: Prisma.TransactionClient
  ) {
    const isReopenOrRestoreAction =
      data.comment?.includes("[Reopen") ||
      data.comment?.includes("[Restored]") ||
      data.comment?.includes("[Application Reopened") ||
      data.comment?.includes("[Reopened]") ||
      data.comment?.toLowerCase().includes("reopen");

    if (data.action !== ApprovalAction.CANCELLED && !isReopenOrRestoreAction) {
      await this.assertWorkflowCanProceed(data.formId, tx);
    }
    const client = getPrismaClient(tx);
    return client.approvalTransaction.create({ data });
  }

  getApprovalHistory(formId: string) {
    return prisma.approvalTransaction.findMany({
      where: { formId },
      orderBy: { actedAt: "asc" },
    });
  }

  async getFormsWithFullHistoryByIds(formIds: string[]) {
    if (formIds.length === 0) return [];

    return prisma.onboardingForm.findMany({
      where: {
        id: { in: formIds },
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
          orderBy: { actedAt: "desc" },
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
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  getLastApproval(formId: string) {
    return prisma.approvalTransaction.findFirst({
      where: { formId },
      orderBy: { actedAt: "desc" },
    });
  }

  /** Form counts by status for dashboard summary (formId = candidateId). */
  async getFormCountsByStatus(
    formIds: string[]
  ): Promise<Record<string, number>> {
    if (formIds.length === 0) {
      return {
        PENDING: 0,
        IN_PROGRESS: 0,
        APPROVED: 0,
        REJECTED: 0,
        CANCELLED: 0,
      };
    }
    const groups = await prisma.onboardingForm.groupBy({
      by: ["status"],
      where: { id: { in: formIds } },
      _count: { id: true },
    });
    const counts: Record<string, number> = {
      PENDING: 0,
      IN_PROGRESS: 0,
      APPROVED: 0,
      REJECTED: 0,
      CANCELLED: 0,
    };
    for (const g of groups) {
      counts[g.status] = g._count.id;
    }
    return counts;
  }

  /** Recent approval transactions for dashboard activity (formId = candidateId). */
  getRecentApprovalTransactions(formIds: string[], limit: number) {
    const include = {
      form: { select: { id: true, candidateName: true, status: true } },
      user: { select: { id: true, name: true, email: true } },
    };
    if (formIds.length === 0) {
      return prisma.approvalTransaction.findMany({
        where: { formId: { in: [] } },
        include,
      });
    }
    return prisma.approvalTransaction.findMany({
      where: { formId: { in: formIds } },
      orderBy: { actedAt: "desc" },
      take: limit,
      include,
    });
  }

  /** Recent approval transactions across all forms (for super admin dashboard). */
  getRecentApprovalTransactionsGlobal(limit: number) {
    return prisma.approvalTransaction.findMany({
      orderBy: { actedAt: "desc" },
      take: limit,
      include: {
        form: { select: { id: true, candidateName: true, status: true } },
        user: { select: { id: true, name: true, email: true } },
      },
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
    tx?: Prisma.TransactionClient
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
          orderBy: { actedAt: "desc" },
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

  getUsersByIds(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, email: true },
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
    action: ApprovalAction
  ): Promise<ApprovalTransaction[]> {
    // console.log(formIds);
    // console.log(role);
    // console.log(action);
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

    // console.log(Array.from(lastTransactionPerForm.values()));

    return Array.from(lastTransactionPerForm.values());
  }

  /**
   * Get the most recent approval transaction per form for a given role (any action).
   * Used to classify each form by its single "last action" by that role.
   */
  async getLastApprovalTransactionPerFormByRole(
    formIds: string[],
    role: string
  ): Promise<ApprovalTransaction[]> {
    if (formIds.length === 0) {
      return [];
    }
    const transactions = await prisma.approvalTransaction.findMany({
      where: {
        formId: { in: formIds },
        role,
      },
      orderBy: { actedAt: "desc" },
    });
    const lastByForm = new Map<string, ApprovalTransaction>();
    for (const tx of transactions) {
      if (!lastByForm.has(tx.formId)) {
        lastByForm.set(tx.formId, tx);
      }
    }
    return Array.from(lastByForm.values());
  }

  /** Distinct form IDs with an APPROVED transaction by Division Head within an actedAt date range.
   *  Used to power the "Division Head approved date" Day/Month filter across candidate lists. */
  async getFormIdsApprovedByDivisionHeadInDateRange(
    dateFrom?: Date,
    dateTo?: Date,
    formIds?: string[]
  ): Promise<string[]> {
    const transactions = await prisma.approvalTransaction.findMany({
      where: {
        role: Role.DIVISION_HEAD,
        action: ApprovalAction.APPROVED,
        ...(formIds ? { formId: { in: formIds } } : {}),
        actedAt: {
          ...(dateFrom ? { gte: dateFrom } : {}),
          ...(dateTo ? { lte: dateTo } : {}),
        },
      },
      select: { formId: true },
      distinct: ["formId"],
    });
    return transactions.map((t) => t.formId);
  }

  // async getLastApprovalTransactionPerForm(
  //   formIds: string[],
  //   role: string,
  //   action: ApprovalAction,
  // ): Promise<ApprovalTransaction[]> {
  //   // Get all matching transactions
  //   const transactions = await prisma.approvalTransaction.findMany({
  //     where: {
  //       formId: {
  //         in: formIds,
  //       },
  //       role: role,
  //       action: action,
  //     },
  //     orderBy: {
  //       actedAt: "desc",
  //     },
  //     include: {
  //       user: true,
  //       form: true,
  //     },
  //   });

  //   // Group by formId and take the most recent for each
  //   const lastTransactionPerForm = new Map<string, ApprovalTransaction>();

  //   for (const transaction of transactions) {
  //     if (!lastTransactionPerForm.has(transaction.formId)) {
  //       lastTransactionPerForm.set(transaction.formId, transaction);
  //     }
  //   }

  //   // If action is PENDING, filter out forms that also have APPROVED transactions
  //   if (action === ApprovalAction.PENDING) {
  //     // Get all approved transactions for the same formIds and role
  //     const approvedTransactions = await prisma.approvalTransaction.findMany({
  //       where: {
  //         formId: {
  //           in: formIds,
  //         },
  //         role: role,
  //         action: ApprovalAction.APPROVED,
  //       },
  //     });

  //     // Create a set of formIds that have approved transactions
  //     const approvedFormIds = new Set(
  //       approvedTransactions.map((t) => t.formId),
  //     );

  //     // Filter out pending transactions if the same form has an approved transaction
  //     const filteredTransactions = Array.from(
  //       lastTransactionPerForm.values(),
  //     ).filter((transaction) => !approvedFormIds.has(transaction.formId));

  //     console.log(filteredTransactions);
  //     return filteredTransactions;
  //   }

  //   console.log(Array.from(lastTransactionPerForm.values()));
  //   return Array.from(lastTransactionPerForm.values());
  // }

  async updateLastApprovalTransaction(
    formId: string,
    role: string,
    stepOrder: number,
    actedBy: string,
    action: ApprovalAction,
    comment: string,
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    const lastTransaction = await client.approvalTransaction.findFirst({
      where: {
        formId,
        role,
        stepOrder,
      },
      orderBy: {
        actedAt: "desc",
      },
    });

    if (!lastTransaction) {
      throw new ErrorHandler("No matching approval transaction found", 404);
    }

    return await client.approvalTransaction.update({
      where: {
        id: lastTransaction.id,
      },
      data: {
        action,
        actedBy,
        comment,
      },
    });
  }

  async getTheLastApprovalTransaction(formId: string, role: string) {
    return await prisma.approvalTransaction.findFirst({
      where: {
        formId,
        role,
      },
      orderBy: {
        actedAt: "desc",
      },
    });
  }

  /** Form IDs (candidate ids) where the last CANDIDATE transaction is APPROVED (accepted offer). */
  async getFormIdsWhereCandidateAcceptedOffer(): Promise<string[]> {
    const txs = await prisma.approvalTransaction.findMany({
      where: { role: Role.CANDIDATE },
      orderBy: { actedAt: "desc" },
      select: { formId: true, action: true },
    });
    const lastByForm = new Map<string, string>();
    for (const tx of txs) {
      if (!lastByForm.has(tx.formId)) {
        lastByForm.set(tx.formId, tx.action);
      }
    }
    const acceptedFormIds = [...lastByForm.entries()]
      .filter(([, action]) => action === ApprovalAction.APPROVED)
      .map(([formId]) => formId);

    if (acceptedFormIds.length === 0) return [];

    const excludedForms = await prisma.onboardingForm.findMany({
      where: {
        id: { in: acceptedFormIds },
        status: { in: [OnboardingStatus.CANCELLED, OnboardingStatus.REJECTED] },
      },
      select: { id: true },
    });
    const excludedFormIds = new Set(excludedForms.map((f) => f.id));

    return acceptedFormIds.filter((formId) => !excludedFormIds.has(formId));
  }

  async getSecondLastApprovalTransaction(
    formId: string
  ): Promise<ApprovalTransaction | null> {
    return await prisma.approvalTransaction.findFirst({
      where: {
        formId,
      },
      orderBy: {
        actedAt: "desc",
      },
      skip: 1, // skip latest
    });
  }

  async getWorkflowStepByCodeAndRole({
    workflowCode,
    role,
  }: GetWorkflowStepByCodeAndRoleParams) {
    // First, find the workflow by its code
    const workflow = await prisma.workflow.findUnique({
      where: {
        code: workflowCode,
        isActive: true,
      },
      include: {
        steps: {
          orderBy: {
            stepOrder: "asc",
          },
        },
      },
    });

    if (!workflow) {
      throw new ErrorHandler(
        `Workflow with code '${workflowCode}' not found or is inactive`,
        404
      );
    }

    // Find the step with the matching role
    const step = workflow.steps.find((step) => step.role === role);

    if (!step) {
      throw new ErrorHandler(`Role '${role}' not found in workflow '${workflowCode}'`, 500);
    }

    return step;
  }

  async verifyAndGetMatchingFormsByCurrentStep({
    formIds,
    currentStepOrder,
  }: VerifyMultipleFormsCurrentStepParams): Promise<Array<{ formId: string }>> {
    const forms = await prisma.onboardingForm.findMany({
      where: {
        id: { in: formIds },
        currentStepOrder: currentStepOrder,
        status: {
          notIn: [
            OnboardingStatus.APPROVED,
            OnboardingStatus.REJECTED,
            OnboardingStatus.CANCELLED,
          ],
        },
      },
      select: { id: true },
    });

    return forms.map((form) => ({ formId: form.id }));
  }

  /**
   * Returns forms that are currently at the given step order AND have not yet
   * been approved by the specified role — regardless of the form's overall
   * status (so forms marked APPROVED by an earlier step are included as long
   * as this role has no APPROVED transaction).
   */
  async getFormsAtStepPendingRoleApproval({
    formIds,
    currentStepOrder,
    role,
  }: {
    formIds: string[];
    currentStepOrder: number;
    role: string;
  }): Promise<Array<{ formId: string }>> {
    const forms = await prisma.onboardingForm.findMany({
      where: {
        id: { in: formIds },
        currentStepOrder: currentStepOrder,
        status: {
          notIn: [OnboardingStatus.REJECTED, OnboardingStatus.CANCELLED],
        },
        transactions: {
          none: {
            role,
            action: ApprovalAction.APPROVED,
          },
        },
      },
      select: { id: true },
    });

    return forms.map((form) => ({ formId: form.id }));
  }

  /**
   * Forms at a workflow step that were returned by another role (incoming correction).
   */
  async getIncomingCorrectionFormIds(
    formIds: string[],
    atStepOrder: number,
    recipientRole: string,
  ): Promise<string[]> {
    if (formIds.length === 0) {
      return [];
    }

    const forms = await prisma.onboardingForm.findMany({
      where: {
        id: { in: formIds },
        currentStepOrder: atStepOrder,
        status: {
          notIn: [OnboardingStatus.APPROVED, OnboardingStatus.REJECTED],
        },
      },
      select: { id: true },
    });

    const atStepFormIds = forms.map((f) => f.id);
    if (atStepFormIds.length === 0) {
      return [];
    }

    // Look at each form's full transaction history to find the transaction that
    // actually caused its current arrival at `atStepOrder` — not just "the most
    // recent RETURNED action ever," which can be stale (e.g. a rejoin/re-onboarding
    // form that fully completed a prior cycle and was returned back then, but has
    // since been re-approved forward through every step and freshly arrived here
    // again). The most recent transaction overall is the "awaiting action" marker
    // for the current step; the one immediately before it is what routed the form
    // here, so only that one determines whether this is an incoming correction.
    const allTxs = await prisma.approvalTransaction.findMany({
      where: { formId: { in: atStepFormIds } },
      orderBy: { actedAt: "desc" },
      select: { formId: true, role: true, action: true },
    });

    const txsByForm = new Map<string, Array<{ role: string; action: string }>>();
    for (const tx of allTxs) {
      if (!txsByForm.has(tx.formId)) {
        txsByForm.set(tx.formId, []);
      }
      txsByForm.get(tx.formId)!.push({ role: tx.role, action: tx.action });
    }

    return atStepFormIds.filter((formId) => {
      const txs = txsByForm.get(formId) ?? [];
      // txs[0] is the current step's own "awaiting action" entry; txs[1] is the
      // transaction that caused arrival at this step.
      const causeTx = txs[1];
      return (
        !!causeTx &&
        causeTx.action === ApprovalAction.RETURNED &&
        causeTx.role !== recipientRole
      );
    });
  }

  /** Form IDs whose onboarding form was created by a user with one of the given roles. */
  async getFormIdsCreatedByUserRoles(
    formIds: string[],
    creatorRoles: string[],
  ): Promise<Set<string>> {
    if (formIds.length === 0 || creatorRoles.length === 0) {
      return new Set();
    }

    const forms = await prisma.onboardingForm.findMany({
      where: { id: { in: formIds } },
      select: {
        id: true,
        user: { select: { role: true } },
      },
    });

    return new Set(
      forms
        .filter((f) => creatorRoles.includes(f.user?.role ?? ""))
        .map((f) => f.id),
    );
  }

  async getLastReturnedTransaction(
    formId: string
  ): Promise<ApprovalTransaction | null> {
    const lastReturned = await prisma.approvalTransaction.findFirst({
      where: {
        formId: formId,
        action: ApprovalAction.RETURNED,
      },
      orderBy: {
        actedAt: "desc",
      },
    });

    return lastReturned;
  }

  async getFormsByCurrentStepAndType(
    stepOrder: number,
    candidateType: CandidateType
  ): Promise<OnboardingForm[]> {
    const forms = await prisma.onboardingForm.findMany({
      where: {
        currentStepOrder: stepOrder,
        candidateType,
        // Optional: Filter by active status if needed
        // status: {
        //   in: [OnboardingStatus.PENDING, OnboardingStatus.IN_PROGRESS]
        // }
      },
      include: {
        // Include workflow details
        workflow: {
          include: {
            steps: {
              orderBy: {
                stepOrder: "asc",
              },
            },
          },
        },
        // Include user who created the form
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        // Include approval transactions
        transactions: {
          orderBy: {
            actedAt: "desc",
          },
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
      // orderBy: {
      //   createdAt: "desc", // Assuming you have createdAt field, add if not exists
      // },
    });

    return forms;
  }

  async getFormsByCandidateType(
    candidateType?: CandidateType
  ): Promise<OnboardingFormDTO[]> {
    return prisma.onboardingForm.findMany({
      where: {
        candidateType,
      },
      select: {
        id: true,
        candidateName: true,
        candidateType: true,
        workflowId: true,
        currentStepOrder: true,
        createdBy: true,
        status: true,
      },
      // orderBy: {
      //   createdAt: "desc", // optional, remove if not needed
      // },
    });
  }

  async getLocalFormsStepGreaterThanFive() {
    return await prisma.onboardingForm.findMany({
      where: {
        candidateType: "LOCAL",
        currentStepOrder: {
          gt: 5,
        },
        status: "IN_PROGRESS",
      },
      include: {
        workflow: true,
        transactions: true,
        user: true,
      },
    });
  }

  /** Local forms at step 5 or beyond (offer stage). Used for reviewer “accepted offers” list. */
  async getLocalFormsStepFiveOrGreater() {
    return await prisma.onboardingForm.findMany({
      where: {
        candidateType: "LOCAL",
        currentStepOrder: {
          gte: 5,
        },
        status: "IN_PROGRESS",
      },
      include: {
        workflow: true,
        transactions: true,
        user: true,
      },
    });
  }

  /** All local in-progress forms (any step). Used when step-based filter returns none. */
  async getLocalFormsInProgress() {
    return await prisma.onboardingForm.findMany({
      where: {
        candidateType: "LOCAL",
        status: "IN_PROGRESS",
      },
      include: {
        workflow: true,
        transactions: true,
        user: true,
      },
    });
  }

  /** All local forms (any status/step) – used as last fallback for reviewer list. */
  async getAllLocalForms() {
    return prisma.onboardingForm.findMany({
      where: { candidateType: "LOCAL" },
      include: {
        workflow: true,
        transactions: true,
        user: true,
      },
    });
  }

  async getLocalFormsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return await prisma.onboardingForm.findMany({
      where: {
        id: { in: candidateIds },
        candidateType: "LOCAL",
      },
      include: {
        workflow: true,
        transactions: true,
        user: true,
      },
    });
  }

  // Add this to WorkflowRepository
  async getFormsAtOrPassedOrReturnedStep(
    role: string,
    stepOrder: number,
    candidateType?: CandidateType
  ): Promise<string[]> {
    // Get forms currently at this step
    const formsAtStep = await prisma.onboardingForm.findMany({
      where: {
        candidateType,
        currentStepOrder: stepOrder,
      },
      select: { id: true },
    });

    // Get forms that have approved OR returned transactions at this step
    const formsWithTransactions = await prisma.approvalTransaction.findMany({
      where: {
        role,
        stepOrder,
        action: {
          in: [ApprovalAction.APPROVED, ApprovalAction.RETURNED],
        },
        form: {
          candidateType,
        },
      },
      select: { formId: true },
      distinct: ["formId"],
    });

    // Combine and deduplicate
    const formIds = new Set([
      ...formsAtStep.map((f) => f.id),
      ...formsWithTransactions.map((f) => f.formId),
    ]);

    return Array.from(formIds);
  }

  // In your repository or service file

  async isOnboardingFormApproved(formId: string): Promise<boolean> {
    const form = await prisma.onboardingForm.findUnique({
      where: {
        id: formId,
      },
      select: {
        status: true,
      },
    });

    if (!form) {
      throw new ErrorHandler(
        `Onboarding form with ID ${formId} not found`,
        404
      );
    }

    return form.status === OnboardingStatus.APPROVED;
  }

  async isFormApprovedBySeniorManagerHR(formId: string): Promise<boolean> {
    const seniorManagerHRApproval = await prisma.approvalTransaction.findFirst({
      where: {
        formId: formId,
        role: Role.SENIOR_MANAGER_HR, // Make sure this constant exists in your roles config
        action: ApprovalAction.APPROVED,
      },
    });

    return seniorManagerHRApproval !== null;
  }

  // Add to WorkflowRepository
  async getFormsAtRoleStep(
    role: string,
    candidateType?: CandidateType
  ): Promise<{ formId: string; stepOrder: number; workflowId: string }[]> {
    // Get all forms with their workflow steps that match the role
    const forms = await prisma.onboardingForm.findMany({
      where: {
        ...(candidateType && { candidateType }),
        workflow: {
          isActive: true,
          steps: {
            some: {
              role: role,
            },
          },
        },
        // status: OnboardingStatus.IN_PROGRESS,
      },
      select: {
        id: true,
        currentStepOrder: true,
        workflowId: true,
        workflow: {
          select: {
            steps: {
              where: {
                role: role,
              },
              select: {
                stepOrder: true,
              },
            },
          },
        },
      },
    });

    // Map to get formId, stepOrder for that role, and workflowId
    return forms.map((form) => ({
      formId: form.id,
      stepOrder: form.workflow.steps[0].stepOrder, // The step order for this role in the workflow
      workflowId: form.workflowId,
    }));
  }



  async getFormsAtRoleStepForPending(
    role: string,
    candidateType?: CandidateType
  ): Promise<{ formId: string; stepOrder: number; workflowId: string }[]> {
    // Get all forms with their workflow steps that match the role
    const forms = await prisma.onboardingForm.findMany({
      where: {
        ...(candidateType && { candidateType }),
        workflow: {
          isActive: true,
          steps: {
            some: {
              role: role,
            },
          },
        },
        status: OnboardingStatus.IN_PROGRESS,
      },
      select: {
        id: true,
        currentStepOrder: true,
        workflowId: true,
        workflow: {
          select: {
            steps: {
              where: {
                role: role,
              },
              select: {
                stepOrder: true,
              },
            },
          },
        },
      },
    });

    // Map to get formId, stepOrder for that role, and workflowId
    return forms.map((form) => ({
      formId: form.id,
      stepOrder: form.workflow.steps[0].stepOrder, // The step order for this role in the workflow
      workflowId: form.workflowId,
    }));
  }

  /**
   * Counts onboarding forms currently pending at the given role's workflow step.
   * Uses a single DB query + in-memory filter — no candidate fetching.
   */
  async countPendingAtRole(role: string): Promise<number> {
    const forms = await prisma.onboardingForm.findMany({
      where: {
        status: OnboardingStatus.IN_PROGRESS,
        workflow: {
          isActive: true,
          steps: { some: { role } },
        },
      },
      select: {
        currentStepOrder: true,
        workflow: {
          select: {
            steps: {
              where: { role },
              select: { stepOrder: true },
            },
          },
        },
      },
    });

    return forms.filter(
      (f) => f.workflow.steps[0]?.stepOrder === f.currentStepOrder
    ).length;
  }

  async getFormsAtOrPassedOrReturnedStepByRole(
    role: string,
    candidateType?: CandidateType
  ): Promise<string[]> {
    // Get all forms and their role-specific step orders
    const formsWithSteps = await this.getFormsAtRoleStep(role, candidateType);

    if (formsWithSteps.length === 0) {
      return [];
    }

    const formIds: Set<string> = new Set();

    // Group forms by their step order
    const stepOrderGroups = new Map<number, string[]>();

    for (const form of formsWithSteps) {
      if (!stepOrderGroups.has(form.stepOrder)) {
        stepOrderGroups.set(form.stepOrder, []);
      }
      stepOrderGroups.get(form.stepOrder)!.push(form.formId);
    }

    // For each step order group, get forms at or passed that step
    for (const [stepOrder, formIdsInGroup] of stepOrderGroups) {
      // Get forms currently at this step
      const formsAtStep = await prisma.onboardingForm.findMany({
        where: {
          id: { in: formIdsInGroup },
          candidateType,
          currentStepOrder: stepOrder,
        },
        select: { id: true },
      });

      formsAtStep.forEach((f) => formIds.add(f.id));

      // Get forms that have approved OR returned transactions at this step
      const formsWithTransactions = await prisma.approvalTransaction.findMany({
        where: {
          formId: { in: formIdsInGroup },
          role,
          stepOrder,
          action: {
            in: [ApprovalAction.APPROVED, ApprovalAction.RETURNED],
          },
          form: {
            candidateType,
          },
        },
        select: { formId: true },
        distinct: ["formId"],
      });

      formsWithTransactions.forEach((f) => formIds.add(f.formId));
    }

    return Array.from(formIds);
  }

  /**
   * Form IDs (= candidate IDs) whose onboarding form is currently sitting exactly at
   * the given role's workflow step (not merely having passed through it earlier).
   * Used to gate documents that should only surface once the workflow has reached
   * a specific step, e.g. Offer Letter (Local) at the Senior Manager HR step.
   */
  async getFormIdsCurrentlyAtRoleStep(
    role: string,
    candidateType?: CandidateType,
  ): Promise<Set<string>> {
    const forms = await prisma.onboardingForm.findMany({
      where: {
        ...(candidateType && { candidateType }),
        status: OnboardingStatus.IN_PROGRESS,
        workflow: {
          isActive: true,
          steps: { some: { role } },
        },
      },
      select: {
        id: true,
        currentStepOrder: true,
        workflow: {
          select: {
            steps: {
              where: { role },
              select: { stepOrder: true },
            },
          },
        },
      },
    });

    return new Set(
      forms
        .filter((f) => f.workflow.steps[0]?.stepOrder === f.currentStepOrder)
        .map((f) => f.id),
    );
  }

  async roleHasActiveWorkflowStep(role: string): Promise<boolean> {
    const step = await prisma.workflowStep.findFirst({
      where: { role, workflow: { isActive: true } },
    });
    return step !== null;
  }

  async getAllActiveFormIds(): Promise<string[]> {
    const forms = await prisma.onboardingForm.findMany({ select: { id: true } });
    return forms.map((f) => f.id);
  }

  /**
   * Given a formId and a role, returns the stepOrder for that role in the
   * form's workflow. Returns null if the form or the role step doesn't exist.
   * Also checks whether a PENDING transaction already exists for that step
   * so callers can avoid creating duplicates.
   */
  async getStepOrderByFormIdAndRole(
    formId: string,
    role: string,
    tx?: Prisma.TransactionClient
  ): Promise<{ stepOrder: number; pendingAlreadyExists: boolean } | null> {
    const client = getPrismaClient(tx);

    const form = await client.onboardingForm.findUnique({
      where: { id: formId },
      select: {
        workflowId: true,
        workflow: {
          select: {
            steps: {
              where: { role },
              select: { stepOrder: true },
            },
          },
        },
      },
    });

    const step = form?.workflow.steps[0];
    if (!step) return null;

    const pendingTx = await client.approvalTransaction.findFirst({
      where: {
        formId,
        stepOrder: step.stepOrder,
        role,
        action: ApprovalAction.PENDING,
      },
      select: { id: true },
    });

    return {
      stepOrder: step.stepOrder,
      pendingAlreadyExists: !!pendingTx,
    };
  }

  async reopenAutoRejectedForm(formId: string, actedBy: string) {
    const form = await prisma.onboardingForm.findUnique({
      where: { id: formId },
      select: { status: true },
    });

    if (!form) {
      throw new ErrorHandler("Onboarding form not found.", 404);
    }

    assertOnboardingWorkflowActive(form.status);

    // Find the latest CANDIDATE-role rejected transaction to recover stepOrder
    const rejectedTx = await prisma.approvalTransaction.findFirst({
      where: {
        formId,
        role: "CANDIDATE",
        action: "REJECTED",
      },
      orderBy: { actedAt: "desc" },
      select: { stepOrder: true },
    });

    if (!rejectedTx) {
      throw new ErrorHandler("No rejected transaction found for this form.", 404);
    }

    await prisma.$transaction([
      prisma.onboardingForm.update({
        where: { id: formId },
        data: { status: "IN_PROGRESS", currentStepOrder: rejectedTx.stepOrder },
      }),
      prisma.approvalTransaction.create({
        data: {
          formId,
          stepOrder: rejectedTx.stepOrder,
          role: "CANDIDATE",
          action: "RESUBMITTED",
          actedBy,
          comment: "Form reopened by Super Admin.",
        },
      }),
    ]);
  }

  async getAutoRejectedCandidatesPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    status?: "REJECTED" | "CANCELLED" | "ALL";
  }) {
    const { page, limit, search, status = "REJECTED" } = params;
    const skip = (page - 1) * limit;

    // Resolve form IDs matching by name (on form), email, or NIC/passport (on Candidate)
    let searchIds: string[] | undefined;
    if (search) {
      const byEmailOrNic = await prisma.candidate.findMany({
        where: {
          isDeleted: false,
          OR: [
            { email: { contains: search, mode: "insensitive" } },
            { nicOrPassport: { contains: search, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });
      const candidateIds = byEmailOrNic.map((c) => c.id);

      // Combine: forms whose candidateName matches OR whose id is in candidateIds
      const byName = await prisma.onboardingForm.findMany({
        where: { candidateName: { contains: search, mode: "insensitive" } },
        select: { id: true },
      });
      const nameIds = byName.map((f) => f.id);

      searchIds = Array.from(new Set([...nameIds, ...candidateIds]));
      if (searchIds.length === 0) return { forms: [], total: 0 };
    }

    const rejectedShape: Prisma.OnboardingFormWhereInput = {
      status: "REJECTED",
      candidateType: "LOCAL",
      transactions: { some: { role: "CANDIDATE", action: "REJECTED" } },
    };
    const cancelledShape: Prisma.OnboardingFormWhereInput = {
      status: "CANCELLED",
      transactions: { some: { action: "CANCELLED" } },
    };

    const autoRejectFilter: Prisma.OnboardingFormWhereInput =
      status === "ALL"
        ? { OR: [rejectedShape, cancelledShape] }
        : status === "CANCELLED"
          ? cancelledShape
          : rejectedShape;

    const transactionFilter: Prisma.ApprovalTransactionWhereInput =
      status === "ALL"
        ? { OR: [{ role: "CANDIDATE", action: "REJECTED" }, { action: "CANCELLED" }] }
        : status === "CANCELLED"
          ? { action: "CANCELLED" }
          : { role: "CANDIDATE", action: "REJECTED" };

    const baseWhere: Prisma.OnboardingFormWhereInput = {
      ...autoRejectFilter,
      ...(searchIds !== undefined ? { id: { in: searchIds } } : {}),
    };

    const [forms, total] = await Promise.all([
      prisma.onboardingForm.findMany({
        where: baseWhere,
        include: {
          transactions: {
            where: transactionFilter,
            orderBy: { actedAt: "desc" },
            take: 1,
            select: { actedAt: true, comment: true },
          },
        },
        orderBy: { candidateName: "asc" },
        skip,
        take: limit,
      }),
      prisma.onboardingForm.count({ where: baseWhere }),
    ]);

    return { forms, total };
  }

  /* =====================================================
     DASHBOARD STATS (date / month / year counts)
  ====================================================== */

  /** Forms with the fields the dashboard stats need: current position and the
   *  workflow's steps (order and role). */
  async getFormsForDashboardStats(formIds: string[]) {
    if (formIds.length === 0) return [];
    return prisma.onboardingForm.findMany({
      where: { id: { in: formIds } },
      select: {
        id: true,
        status: true,
        currentStepOrder: true,
        workflow: {
          select: { steps: { select: { stepOrder: true, role: true } } },
        },
      },
    });
  }

  /** Every transaction of the given forms, oldest first. PENDING rows are kept: each
   *  one records the step a form was moved to, and when. */
  async getTransactionHistoryForDashboardStats(formIds: string[]) {
    if (formIds.length === 0) return [];
    return prisma.approvalTransaction.findMany({
      where: { formId: { in: formIds } },
      select: {
        formId: true,
        stepOrder: true,
        role: true,
        action: true,
        actedAt: true,
      },
      orderBy: { actedAt: "asc" },
    });
  }
}
