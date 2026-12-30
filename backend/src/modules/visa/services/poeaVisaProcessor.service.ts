import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import {
  ApprovalAction,
} from "../../../../prisma/generated/prisma/enums";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { EntryType } from "../../onboarding/dtos/candidate.dto";
import { CandidateService } from "../../onboarding/services/candidate.service";
import { S3Service } from "../../../services/s3.service";
import { UserRepository } from "../../user/repositories/user.repository";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";

export class PoeaVisaProcessorService extends BaseService {
  private repository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private candidateRepo = new CandidateRepository();
  private candidateService = new CandidateService();
  private s3Service = new S3Service();
  private userRepository = new UserRepository();
  private appNotificationService = new AppNotificationService();

  /** Returns candidate with timeline, documents (fileUrl), and approval history. */
  async getReview(candidateId: string) {
    const candidate = await this.candidateService.getCandidateById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }
    return candidate;
  }

  /** Dashboard summary: counts by status (total, pending, approved, reverted) for POEA processor. */
  async getDashboardSummary(role: string) {
    const getCurrentStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "VISA_PROCESSING_POEA",
        role,
      });

    const onboardingForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");

    const candidateIds = onboardingForms.map((form) => form.id);

    const candidatesRaw =
      await this.repository.getAllCandidatesByIdsWithProfilePhoto(candidateIds);

    const candidates = await Promise.all(
      candidatesRaw.map(
        async (
          c: (typeof candidatesRaw)[number] & {
            documents?: Array<{ fileKey: string }>;
          },
        ) => {
          const profileDoc = c.documents?.[0];
          let profilePhotoUrl: string | null = null;
          if (profileDoc?.fileKey) {
            try {
              profilePhotoUrl = await this.s3Service.getCandidateDownloadUrl({
                candidateId: c.id,
                fileRecord: { candidateId: c.id, s3Key: profileDoc.fileKey },
                expiresIn: 3600,
              });
            } catch {
              /* ignore */
            }
          }
          const { documents: _documents, ...rest } = c;
          return { ...rest, profilePhotoUrl } as typeof rest & {
            profilePhotoUrl: string | null;
          };
        },
      ),
    );

    const poeaCandidateIds = candidates
      .filter((c) => c.entryType === "POEA")
      .map((c) => c.id);

    if (poeaCandidateIds.length === 0) {
      return {
        total: 0,
        pending: 0,
        approved: 0,
        reverted: 0,
        recentActivity: [],
        lastUpdated: new Date().toISOString(),
      };
    }

    const [pendingForms, approvedTxs, returnedTxs, recentTransactions, clearedIds] =
      await Promise.all([
        this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
          formIds: poeaCandidateIds,
          currentStepOrder: getCurrentStep.stepOrder,
        }),
        this.workflowRepository.getLastApprovalTransactionPerForm(
          poeaCandidateIds,
          role,
          ApprovalAction.APPROVED,
        ),
        this.workflowRepository.getLastApprovalTransactionPerForm(
          poeaCandidateIds,
          role,
          ApprovalAction.RETURNED,
        ),
        this.workflowRepository.getRecentApprovalTransactions(
          poeaCandidateIds,
          10,
        ),
        this.repository.getCandidateIdsWithApprovedPoliceClearance(poeaCandidateIds),
      ]);

    type TxWithRelations = (typeof recentTransactions)[number] & {
      form?: { candidateName: string; status: string } | null;
      user?: { id: string; name: string; email: string } | null;
    };
    const recentActivity = (recentTransactions as TxWithRelations[]).map(
      (tx) => ({
        id: tx.id,
        candidateId: tx.formId,
        candidateName: tx.form?.candidateName ?? "",
        formStatus: tx.form?.status ?? null,
        action: tx.action,
        role: tx.role,
        actedBy: tx.user
          ? { id: tx.user.id, name: tx.user.name, email: tx.user.email }
          : null,
        actedAt: tx.actedAt,
        comment: tx.comment ?? undefined,
      }),
    );

    const clearedSet = new Set(clearedIds);
    const pendingWithClearance = pendingForms.filter((f) => clearedSet.has(f.formId));

    return {
      total: poeaCandidateIds.length,
      pending: pendingWithClearance.length,
      approved: approvedTxs.length,
      reverted: returnedTxs.length,
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }

  // get paginated candidates for POEA processor with optional status filter
// service.ts - Complete corrected method

async getAllCandidateForOnboarding(
  userId: string,
  role: string,
  status?: ApprovalAction,
  options?: {
    page?: number;
    limit?: number;
    search?: string;
    divisionCode?: string;
    subdivisionCode?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
      stageFilter?: string;
    /** Only these candidates (the records behind a dashboard stat card). */
    onlyIds?: string[];
  }
) {
  const {
    page = 1,
    limit = 10,
    search = "",
    divisionCode = "",
    subdivisionCode = "",
    sortBy = "updatedAt",
    sortOrder = "desc",
      stageFilter,
  } = options || {};

  const getCurrentStep =
    await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: "VISA_PROCESSING_POEA",
      role,
    });

  const relevantFormIds =
    options?.onlyIds ??
    (await this.workflowRepository.getFormsAtOrPassedOrReturnedStep(
      role,
      getCurrentStep.stepOrder,
      "EXPAT",
    ));

  const onboardingForms =
    await this.workflowRepository.getFormsByCandidateType("EXPAT");

  // Get ALL candidates first (without pagination)
  const allCandidatesRaw = await this.repository.getAllCandidatesByIdsWithProfilePhoto(
    relevantFormIds
  );

  const { divisionMap, subdivisionMap } =
  await getDivisionAndSubdivisionNameMaps(
    allCandidatesRaw.map((c) => c.divisionCode),
    allCandidatesRaw.map((c) => c.subdivisionCode),
  );


  const workflowForms =
  await this.workflowRepository.getFormsWithFullHistoryByIds(
    relevantFormIds,
  );

const workflowMap = new Map();

for (const form of workflowForms) {
  // form.transactions is already ordered newest-first (see
  // getFormsWithFullHistoryByIds), so .find() here returns the most
  // recent match without needing a .reverse().
  const pendingTx = form.transactions.find(
    (tx) =>
      tx.action === ApprovalAction.PENDING &&
      tx.stepOrder === form.currentStepOrder,
  );

  const previousTx = pendingTx
    ? form.transactions.find(
        (tx) =>
          tx.stepOrder !== pendingTx.stepOrder &&
          tx.action !== ApprovalAction.PENDING &&
          new Date(tx.actedAt).getTime() <
            new Date(pendingTx.actedAt).getTime(),
      )
    : null;

  workflowMap.set(form.id, {
    currentWorkflowStage: pendingTx?.role ?? null,
    receivedFrom: previousTx?.role ?? null,
    receivedAt: pendingTx?.actedAt ?? null,
  });
}

  // Process profile photos for all candidates
  const allCandidates = await Promise.all(
    allCandidatesRaw.map(
      async (
        c: (typeof allCandidatesRaw)[number] & {
          documents?: Array<{ fileKey: string }>;
        },
      ) => {
        const profileDoc = c.documents?.[0];
        let profilePhotoUrl: string | null = null;
        if (profileDoc?.fileKey) {
          try {
            profilePhotoUrl = await this.s3Service.getCandidateDownloadUrl({
              candidateId: c.id,
              fileRecord: { candidateId: c.id, s3Key: profileDoc.fileKey },
              expiresIn: 3600,
            });
          } catch {
            /* ignore */
          }
        }
        const { documents: _documents, ...rest } = c;
        return { ...rest, profilePhotoUrl } as typeof rest & {
          profilePhotoUrl: string | null;
        };
      },
    ),
  );

  // 1. Apply POEA-only filter
  let poeaCandidates = allCandidates.filter(
    (candidate) => candidate.entryType === "POEA",
  );

  // 2. Apply status filter (PENDING, APPROVED, RETURNED)
  if (status) {
    let filteredCandidates;

    if (status === "PENDING") {
      filteredCandidates =
        await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
          formIds: relevantFormIds,
          currentStepOrder: getCurrentStep.stepOrder,
        });
    } else {
      filteredCandidates =
        await this.workflowRepository.getLastApprovalTransactionPerForm(
          relevantFormIds,
          role,
          status,
        );
    }

    const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));
    poeaCandidates = poeaCandidates.filter((candidate) => formIdSet.has(candidate.id));

    if (status === "PENDING") {
      const clearedIds = await this.repository.getCandidateIdsWithApprovedPoliceClearance(
        poeaCandidates.map((c) => c.id),
      );
      const clearedSet = new Set(clearedIds);
      poeaCandidates = poeaCandidates.filter((c) => clearedSet.has(c.id));
    }
  }

  // 3. Add status to candidates
 let candidatesWithStatus = poeaCandidates.map((candidate) => {
  const form = onboardingForms.find((f) => f.id === candidate.id);
  const workflow = workflowMap.get(candidate.id);

  return {
    ...candidate,

    divisionName:
      divisionMap[candidate.divisionCode ?? ""] ?? null,

    subDivisionName:
      subdivisionMap[candidate.subdivisionCode ?? ""] ?? null,

    status: form?.status ?? null,

    currentWorkflowStage:
      workflow?.currentWorkflowStage ?? null,

    receivedFrom:
      workflow?.receivedFrom ?? null,

    receivedAt:
      workflow?.receivedAt ?? null,
  };
});

  // 4. Apply search filter
  if (search) {
    const searchLower = search.toLowerCase();
    candidatesWithStatus = candidatesWithStatus.filter((c) => {
      // Convert all values to strings safely
      const employeeId = String(c.employeeId || c.employeeNo || "").toLowerCase();
      const fullName = String(c.fullName || c.nameWithInitials || "").toLowerCase();
      const email = String(c.email || "").toLowerCase();
      const nicOrPassport = String(c.nicOrPassport || "").toLowerCase();
      const position = String(c.positionAppliedFor || c.designation || "").toLowerCase();
      const division = String(c.divisionCode || "").toLowerCase();
      const nationality = String(c.nationality || "").toLowerCase();

      return (
        employeeId.includes(searchLower) ||
        fullName.includes(searchLower) ||
        email.includes(searchLower) ||
        nicOrPassport.includes(searchLower) ||
        position.includes(searchLower) ||
        division.includes(searchLower) ||
        nationality.includes(searchLower)
      );
    });
  }

  // 5. Apply division filter
  if (divisionCode) {
    candidatesWithStatus = candidatesWithStatus.filter(
      (c) => c.divisionCode === divisionCode
    );
  }

  // 6. Apply subdivision filter
  if (subdivisionCode) {
    candidatesWithStatus = candidatesWithStatus.filter(
      (c) => c.subdivisionCode === subdivisionCode
    );
  }

  // 7. Apply stage filter
if (stageFilter) {
  candidatesWithStatus = candidatesWithStatus.filter((candidate) => {
    return candidate.currentWorkflowStage === stageFilter;
  });
}

  // 7. Apply sorting
  const sortedCandidates = this.sortCandidates(candidatesWithStatus, sortBy, sortOrder);

  // 8. Apply pagination (AFTER all filters are applied)
  const total = sortedCandidates.length;
  const totalPages = Math.ceil(total / limit);
  const startIndex = (page - 1) * limit;
  const endIndex = startIndex + limit;
  const paginatedCandidates = sortedCandidates.slice(startIndex, endIndex);

  return {
    data: paginatedCandidates,
    total,
    page,
    limit,
    totalPages,
  };
}

private sortCandidates(
  candidates: any[],
  sortBy: string,
  sortOrder: "asc" | "desc"
): any[] {
  const sorted = [...candidates];
  
  sorted.sort((a, b) => {
    let aVal: any;
    let bVal: any;

    // Handle special cases for date fields
    if (sortBy === "updatedAt" || sortBy === "createdAt") {
      aVal = a[sortBy] ? new Date(a[sortBy]).getTime() : 0;
      bVal = b[sortBy] ? new Date(b[sortBy]).getTime() : 0;
    } else {
      // Handle fields that might have different property names
      let aField = a[sortBy];
      let bField = b[sortBy];
      
      // Handle special cases for property name variations
      if (sortBy === "employeeId" && !aField) {
        aField = a.employeeNo;
      }
      if (sortBy === "employeeId" && !bField) {
        bField = b.employeeNo;
      }
      if (sortBy === "fullName" && !aField) {
        aField = a.nameWithInitials;
      }
      if (sortBy === "fullName" && !bField) {
        bField = b.nameWithInitials;
      }
      if (sortBy === "positionAppliedFor" && !aField) {
        aField = a.designation;
      }
      if (sortBy === "positionAppliedFor" && !bField) {
        bField = b.designation;
      }
      
      aVal = String(aField ?? "").toLowerCase();
      bVal = String(bField ?? "").toLowerCase();
    }

    if (typeof aVal === "number" && typeof bVal === "number") {
      return sortOrder === "desc" ? bVal - aVal : aVal - bVal;
    }
    
    const cmp = String(aVal).localeCompare(String(bVal));
    return sortOrder === "asc" ? cmp : -cmp;
  });

  return sorted;
}


  async approve(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
  ) {
    const candidateService = new CandidateService();
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const hasOfferLetter = await this.candidateRepo.hasOfferLetter(candidateId);

    const checkPoliceClearanceStatus =
      await candidateService.checkPoliceClearanceStatus(candidateId);

    // console.log("checkPoliceClearanceStatus", checkPoliceClearanceStatus);

    if (
      hasOfferLetter &&
      (!candidate.policeClearanceCertificate ||
        !checkPoliceClearanceStatus.allCleared)
    ) {
      const missing: string[] = [];

      if (!checkPoliceClearanceStatus.candidateHasPoliceClearance) {
        missing.push("candidate");
      }

      checkPoliceClearanceStatus.dependents
        .filter((d) => !d.hasPoliceClearance)
        .forEach((d) => {
          const relation = d.relation ? d.relation.toLowerCase() : "dependent";
          const label = d.fullName
            ? `${relation} (${d.fullName})`
            : relation;
          missing.push(label);
        });

      const missingList = missing.join(", ");
      throw new ErrorHandler(
        `Police clearance certificate has not been submitted for: ${missingList}.`,
        400,
      );
    }

    return this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );

      if (!form) {
        throw new ErrorHandler("Form not found", 404);
      }

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form.workflowId as string,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

      // ✅ Approve Current Step
      const updatedCandidate =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateId,
            stepOrder: getCurrentWorkflowRole.stepOrder,
            role: approvedBy.role,
            action: "APPROVED",
            actedBy: approvedBy.id,
            comment,
          },
          tx,
        );

      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedCandidate.stepOrder,
        tx,
      );

      if (nextStep) {
        // ✅ Create Pending Next Step
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );

        await this.workflowRepository.updateFormStep(
          updatedCandidate.formId,
          nextStep.stepOrder,
          tx,
        );

        // ====================================================
        // 🔔 NOTIFY VISA APPROVER (POEA FLOW)
        // ====================================================
        if (nextStep.role === Role.VISA_APPROVER) {
          await this.appNotificationService.notifyVisaApprover(
            candidate.fullName,
            candidateId,
            approvedBy.name,
          );
        }

        // Optional: If you want fully dynamic notification:
        // await this.appNotificationService.notifyRole(nextStep.role, {
        //   title: "Candidate Pending Approval",
        //   message: `${candidate.fullName} is pending your approval.`,
        //   candidateId,
        //   event: "NEXT_APPROVAL_STEP",
        // });
      } else {
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "APPROVED",
          tx,
        );
      }

      return updatedCandidate;
    });
  }

  async reject(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string; name: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);

    const getCurrentWorkflowRole =
      await this.workflowRepository.getWorkFlowStepByCurrentStep(
        currentStep?.currentStepOrder as number,
        form?.workflowId as string,
      );

    if (getCurrentWorkflowRole?.role !== rejectedBy.role) {
      throw candidateNotInReviewError(rejectedBy.role);
    }

    const updatedCandidate =
      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: getCurrentWorkflowRole.stepOrder,
        role: rejectedBy.role,
        action: "REJECTED",
        actedBy: rejectedBy.id,
        comment,
      });

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    await this.workflowRepository.updateFormStatus(
      updatedCandidate.formId,
      "REJECTED",
    );

    // Example: pretend DB update succeeded
    return updatedCandidate;
  }

  async updatePoeaClearanceDate(candidateId: string, poeaClearanceDate: Date) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }
    if (candidate.entryType !== EntryType.POEA) {
      throw new ErrorHandler("Candidate is not POEA", 400);
    }

    const visaImmigration =
      await this.candidateRepo.findVisaImmigrationByCandidateId(candidateId);
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    const updatedVisaImmigration =
      await this.candidateRepo.updateVisaImmigration(visaImmigration.id, {
        poeaClearanceDate,
      });

    return updatedVisaImmigration;
  }

  async updateAirmailNumber(candidateId: string, airmailNumber: string) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const updated = await this.candidateRepo.update(candidateId, {
      airMailNumber: airmailNumber,
    });

    return updated;
  }

  async requestCorrection(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string; name: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);

    const getCurrentWorkflowRole =
      await this.workflowRepository.getWorkFlowStepByCurrentStep(
        currentStep?.currentStepOrder as number,
        form?.workflowId as string,
      );

    if (getCurrentWorkflowRole?.role !== rejectedBy.role) {
      throw candidateNotInReviewError(rejectedBy.role);
    }

    const updatedCandidate =
      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: getCurrentWorkflowRole.stepOrder,
        role: rejectedBy.role,
        action: "RETURNED",
        actedBy: rejectedBy.id,
        comment,
      });

    await this.workflowRepository.createApprovalTransaction({
      formId: candidateId,
      stepOrder: 0,
      role: "DIVISION_ER",
      action: "PENDING",
      actedBy: rejectedBy.id,
      comment,
    });

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    await this.workflowRepository.updateFormStep(updatedCandidate.formId, 0);

    return updatedCandidate;
  }
}
