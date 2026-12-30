import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import { Role } from "../../../config/roles";
import {
  ApprovalAction,
} from "../../../../prisma/generated/prisma/enums";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { S3Service } from "../../../services/s3.service";
import { OfferLetterService } from "../../templateEngine/services/offerLetter.service";
import { UserRepository } from "../../user/repositories/user.repository";
import {
  AppNotificationService,
  getUserIdsByRole,
} from "../../onboarding/services/onboarding.notification.service";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { prisma } from "../../../lib/prisma";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";

// import { WorkflowRepository } from "../repositories/workflow.repository";
export class VisaApproverService extends BaseService {
  private workflowRepository = new WorkflowRepository();
  private s3Service = new S3Service();
  private offerLetterService = new OfferLetterService();
  private candidateRepository = new CandidateRepository();
  private userRepository = new UserRepository();
  private appNotificationService = new AppNotificationService();
  private divisionsRepository = new DivisionsRepository();

  async getReview(candidateId: string) {
    const [candidate, forms] = await Promise.all([
      this.candidateRepository.findById(candidateId),
      this.workflowRepository.getFormsWithFullHistoryByIds([candidateId]),
    ]);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    const subdivision = candidate.subdivisionCode
      ? await prisma.subDivisions.findUnique({
          where: {
            lobCode: candidate.subdivisionCode,
          },
          select: {
            lobName: true,
          },
        })
      : null;

    // Build timeline from approval transactions
    const form = forms[0];

    // Resolve who currently holds each pending step's role, so the timeline
    // can show who a PENDING entry is waiting on.
    const pendingWithByRole = new Map<
      string,
      { id: string; name: string | null; email: string }[]
    >();
    if (form?.transactions?.length) {
      const pendingRoles = Array.from(
        new Set(
          form.transactions
            .filter((t) => t.action === "PENDING")
            .map((t) => t.role),
        ),
      );
      // The CANDIDATE step is pending on this specific candidate, not on
      // "whoever holds the CANDIDATE role" (that would be every candidate in
      // the system, since it isn't a division-scoped role).
      if (pendingRoles.includes(Role.CANDIDATE)) {
        pendingWithByRole.set(Role.CANDIDATE, [
          {
            id: candidate.id,
            name: candidate.fullName,
            email: candidate.email,
          },
        ]);
      }
      const rolesToResolve = pendingRoles.filter((r) => r !== Role.CANDIDATE);
      if (rolesToResolve.length > 0) {
        const roleUserIds = await Promise.all(
          rolesToResolve.map((role) =>
            getUserIdsByRole(
              role,
              candidate.divisionCode,
              candidate.subdivisionCode ?? undefined,
            ),
          ),
        );
        const allUserIds = Array.from(new Set(roleUserIds.flat()));
        const users = await this.workflowRepository.getUsersByIds(allUserIds);
        const usersById = new Map(users.map((u) => [u.id, u]));
        rolesToResolve.forEach((role, i) => {
          pendingWithByRole.set(
            role,
            roleUserIds[i]
              .map((id) => usersById.get(id))
              .filter((u): u is NonNullable<typeof u> => u != null),
          );
        });
      }
    }

    const timeline = form?.transactions?.length
      ? (() => {
          const cycleStart = form.transactions
            .filter((t) => t.stepOrder === 0 && t.action === "APPROVED")
            .sort(
              (a, b) =>
                new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime(),
            )[0];
          const txs = cycleStart
            ? form.transactions.filter(
                (t) => new Date(t.actedAt) >= new Date(cycleStart.actedAt),
              )
            : form.transactions;
          return txs.map((t) => ({
            id: t.id,
            stepOrder: t.stepOrder,
            role: t.role,
            action: t.action,
            comment: t.comment,
            actedAt: t.actedAt,
            actedBy: {
              id: t.user.id,
              name: t.user.name,
              email: t.user.email,
            },
            pendingWith:
              t.action === "PENDING"
                ? (pendingWithByRole.get(t.role) ?? [])
                : undefined,
          }));
        })()
      : [];

    // Add signed fileUrl to each document for View/Download in the UI
    const documentsWithUrl = candidate.documents?.length
      ? await Promise.all(
          (
            candidate.documents as Array<{
              id: string;
              fileKey: string;
              [key: string]: unknown;
            }>
          ).map(async (doc) => {
            try {
              const fileUrl = await this.s3Service.getCandidateDownloadUrl({
                candidateId: candidateId,
                fileRecord: { candidateId: candidateId, s3Key: doc.fileKey },
                expiresIn: 3600,
              });
              return { ...doc, fileUrl };
            } catch {
              return { ...doc, fileUrl: null };
            }
          }),
        )
      : [];

    const currentStepData = form
      ? form.workflow.steps.find((s) => s.stepOrder === form.currentStepOrder)
      : null;
    const currentStep = currentStepData
      ? {
          id: currentStepData.id,
          stepOrder: currentStepData.stepOrder,
          role: currentStepData.role,
          conditionField: currentStepData.conditionField ?? null,
          conditionValue: currentStepData.conditionValue ?? null,
        }
      : null;

    // Subtract 1 day from contractEndDate
    let adjustedContractEndDate = candidate.contractEndDate;

    if (adjustedContractEndDate) {
      adjustedContractEndDate = new Date(adjustedContractEndDate);
      adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
    }

    return {
      ...candidate,
      contractEndDate: adjustedContractEndDate,
      subdivisionName: subdivision?.lobName ?? "",
      timeline,
      documents:
        documentsWithUrl.length > 0 ? documentsWithUrl : candidate.documents,
      currentStep,
    };
  }

  //   async getAllCandidateForOnboarding(
  //     userId: string,
  //     role: string,
  //     status?: ApprovalAction,
  //   ) {
  //     const getCurrentStep =
  //       await this.workflowRepository.getWorkflowStepByCodeAndRole({
  //         workflowCode: "VISA_PROCESSING_LE_ENTRY_VISA",
  //         role,
  //       });

  //     const onboardingForms =
  //       await this.workflowRepository.getFormsByCandidateType("EXPAT");

  //     const candidateIds = onboardingForms.map((form) => form.id);

  //     const candidates =
  //       await this.repository.getAllCandidatesByIds(candidateIds);

  //     // ✅ Filter LE / ENTRY_VISA only
  //     const leEntryVisaCandidates = candidates.filter(
  //       (candidate) =>
  //         candidate.entryType === "LE" || candidate.entryType === "ENTRY_VISA",
  //     );

  //     if (status) {
  //       let filteredCandidates;

  //       if (status === "PENDING") {
  //         filteredCandidates =
  //           await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
  //             formIds: candidateIds,
  //             currentStepOrder: getCurrentStep.stepOrder,
  //           });
  //       } else {
  //         filteredCandidates =
  //           await this.workflowRepository.getLastApprovalTransactionPerForm(
  //             candidateIds,
  //             role,
  //             status,
  //           );
  //       }

  //       const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

  //       return leEntryVisaCandidates.filter((candidate) =>
  //         formIdSet.has(candidate.id),
  //       );
  //     }

  //     return leEntryVisaCandidates.map((candidate) => {
  //       const form = onboardingForms.find((f) => f.id === candidate.id);

  //       if (!form) {
  //         return {
  //           ...candidate,
  //           timeline: [],
  //           currentStep: null,
  //         };
  //       }

  //       return {
  //         ...candidate,
  //         status: form.status,
  //       };
  //     });
  //   }

async getAllCandidateForOnboarding(
    _userId: string,
    role: string,
    params: {
      status?: ApprovalAction;
      page: number;
      limit: number;
      search?: string;
      entryType?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      sortBy?: string;
      sortOrder?: "asc" | "desc";
      createdFrom?: Date;
      createdTo?: Date;
      stageFilter?: string;
      /** Only these candidates (the records behind a dashboard stat card). */
      onlyIds?: string[];
    },
  ) {
    const {
      status,
      page,
      limit,
      search,
      entryType,
      divisionCode,
      subdivisionCode,
      sortBy,
      sortOrder,
      createdFrom,
      createdTo,
      stageFilter,
    } = params;

    const workflowCodes = [
      "VISA_PROCESSING_LE_ENTRY_VISA",
      "VISA_PROCESSING_POEA",
    ];

    const workflowSteps = await Promise.all(
      workflowCodes.map((workflowCode) =>
        this.workflowRepository.getWorkflowStepByCodeAndRole({
          workflowCode,
          role,
        }),
      ),
    );

    const onboardingForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");

    const allFormIds = onboardingForms.map((f) => f.id);
    const formStatusMap = new Map(onboardingForms.map((f) => [f.id, f.status]));

    const onlyIds = params.onlyIds && new Set(params.onlyIds);
    let scopedFormIds = onlyIds
      ? allFormIds.filter((id) => onlyIds.has(id))
      : allFormIds;

    if (status) {
      if (status === "PENDING") {
        const pendingResults = await Promise.all(
          workflowSteps.map(async (step) => {
            const formIdsForWorkflow = onboardingForms
              .filter((f) => f.workflowId === step.workflowId)
              .map((f) => f.id);
            if (formIdsForWorkflow.length === 0) return [];
            return this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep(
              {
                formIds: formIdsForWorkflow,
                currentStepOrder: step.stepOrder,
              },
            );
          }),
        );
        scopedFormIds = pendingResults.flat().map((r) => r.formId);
      } else {
        const txs =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            allFormIds,
            role,
            status,
          );
        scopedFormIds = txs.map((tx) => tx.formId);
      }
    }

    // Day / month filter — scoped to the Division Head's APPROVED transaction date.
    if (createdFrom || createdTo) {
      scopedFormIds =
        await this.workflowRepository.getFormIdsApprovedByDivisionHeadInDateRange(
          createdFrom,
          createdTo,
          scopedFormIds,
        );
    }

    // STEP 1: Get workflow forms for ALL scoped form IDs
    const workflowForms =
      await this.workflowRepository.getFormsWithFullHistoryByIds(
        scopedFormIds,
      );

    // STEP 2: Build workflow map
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

    // STEP 3: Filter workflow forms by stage (if requested)
    let filteredWorkflowForms = workflowForms;
    if (stageFilter) {
      filteredWorkflowForms = workflowForms.filter((form) => {
        const workflow = workflowMap.get(form.id);
        return workflow?.currentWorkflowStage === stageFilter;
      });
    }

    // STEP 4: Determine ordering
    const workflowOrdered = sortBy === "receivedAt";
    let orderedFormIds: string[] = [];

    if (workflowOrdered) {
      // Sort workflow forms by receivedAt
      const dir = sortOrder === "asc" ? 1 : -1;
      const sortedForms = [...filteredWorkflowForms].sort((a, b) => {
        const aWorkflow = workflowMap.get(a.id);
        const bWorkflow = workflowMap.get(b.id);
        const aTime = aWorkflow?.receivedAt 
          ? new Date(aWorkflow.receivedAt).getTime() 
          : 0;
        const bTime = bWorkflow?.receivedAt 
          ? new Date(bWorkflow.receivedAt).getTime() 
          : 0;
        return (aTime - bTime) * dir;
      });
      orderedFormIds = sortedForms.map((form) => form.id);
    } else {
      // Use filtered form IDs (order doesn't matter for DB sorting)
      orderedFormIds = filteredWorkflowForms.map((form) => form.id);
    }

    // STEP 5: Get candidates with pagination
    const { items, total } =
      await this.candidateRepository.getPaginatedVisaApproverCandidates({
  formIds: orderedFormIds,
  search,
  entryType,
  divisionCode,
  subdivisionCode,
  sortBy: workflowOrdered ? undefined : sortBy,
  sortOrder: workflowOrdered ? undefined : sortOrder,
  page,
  limit,
  workflowOrdered,
});

const { divisionMap, subdivisionMap } =
  await getDivisionAndSubdivisionNameMaps(
    items.map((item) => item.divisionCode),
    items.map((item) => item.subdivisionCode),
  );

    // STEP 6: Enrich items with workflow data
    const enrichedItems = await Promise.all(
      items.map(
        async (
          c: (typeof items)[number] & {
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

          const workflow = workflowMap.get(c.id);

          return {
            ...rest,
            profilePhotoUrl,
            divisionName: divisionMap[c.divisionCode ?? ""] ?? null,
  subDivisionName: subdivisionMap[c.subdivisionCode ?? ""] ?? null,
            status: formStatusMap.get(c.id),
            currentWorkflowStage: workflow?.currentWorkflowStage ?? null,
            receivedFrom: workflow?.receivedFrom ?? null,
            receivedAt: workflow?.receivedAt ?? null,
          };
        },
      ),
    );

    return { 
      data: enrichedItems, 
      total, 
      page, 
      limit 
    };
  }

  async approve(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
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

      // ✅ Approve current step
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

      // ================= NEXT WORKFLOW STEP =================
      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedCandidate.stepOrder,
        tx,
      );

      if (nextStep) {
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

        // =====================================================
        // 🔔 SEND NOTIFICATION TO VISA TEAM HEAD
        // =====================================================
        await this.appNotificationService.notifyRole(nextStep.role, {
          title: "Visa Process Advanced",
          message: `${candidate.fullName} is pending your approval after being approved by ${approvedBy.name}.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "VISA_NEXT_APPROVAL_STEP",
          redirectUrl: `/visa/applications/${candidateId}`,
          divisionCode: candidate.divisionCode,
        });
      } else {
        // 🔥 FINAL STEP COMPLETED
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "APPROVED",
          tx,
        );

        // 🔔 Notify Visa Team Head and Visa Team about full approval
        await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
          title: "Visa Approval Completed",
          message: `${candidate.fullName} has been fully approved by ${approvedBy.name}.`,
          candidateId,
          candidateName: candidate.fullName,
          event: "VISA_APPROVAL_COMPLETED",
          redirectUrl: `/visa/applications/${candidateId}`,
          divisionCode: candidate.divisionCode,
        });

        await this.appNotificationService.notifyRole(Role.VISA_TEAM, {
          title: "Visa Approval Completed",
          message: `${candidate.fullName} has been fully approved by ${approvedBy.name}.`,
          candidateId,
          candidateName: candidate.fullName,
          event: "VISA_APPROVAL_COMPLETED",
          redirectUrl: `/visa/applications/${candidateId}`,
          divisionCode: candidate.divisionCode,
        });

        const candidateUser = await this.userRepository.findByEmail(
          candidate.email,
        );

        if (candidateUser) {
          await this.appNotificationService.notifyCandidate(
            candidate.fullName,
            candidateId,
            candidateUser.id,
          );
        }
      }

      await this.candidateRepository.approveDocuments(
        candidateId,
        [DOCUMENT_TYPES.POLICE_CLEARANCE],
        tx,
      );

      return updatedCandidate;
    });
  }

  async reject(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string },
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

  async requestCorrection(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string },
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

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    // 🔍 Determine who created the form so we route correction to the right role
    const creatorUser = form.createdBy
      ? await this.userRepository.findById(form.createdBy)
      : null;
    const creatorRole =
      creatorUser?.role === Role.DIVISION_HEAD
        ? Role.DIVISION_HEAD
        : Role.DIVISION_ER;
    const correctionRedirectUrl =
      creatorRole === Role.DIVISION_HEAD
        ? `/division-head/candidates/${candidateId}`
        : `/division-er/candidates/${candidateId}`;

    const targetStepOrder = creatorRole === Role.DIVISION_HEAD ? 1 : 0;

    await this.workflowRepository.createApprovalTransaction({
      formId: candidateId,
      stepOrder: targetStepOrder,
      role: creatorRole,
      action: "PENDING",
      actedBy: rejectedBy.id,
      comment,
    });

    await this.workflowRepository.updateFormStep(
      updatedCandidate.formId,
      targetStepOrder,
    );

    const candidate = await this.candidateRepository.findById(candidateId);
    await this.appNotificationService.notifyRole(creatorRole, {
      title: "Correction Request Received",
      message: `A correction has been requested for ${candidate?.fullName ?? candidateId}. Please review the comments and update the onboarding details.`,
      candidateId: candidateId,
      event: "CORRECTION_REQUESTED",
      redirectUrl: correctionRedirectUrl,
      divisionCode: candidate?.divisionCode,
      subdivisionCode: candidate?.subdivisionCode ?? undefined,
    });

    if (candidate?.subdivisionCode) {
      const subdivisionEmails =
        await this.divisionsRepository.getAllSubdivisionEmailsByLobCode(
          candidate.subdivisionCode,
        );

      const toEmails = [
        subdivisionEmails?.hrbpEmail,
        subdivisionEmails?.hrbpHeadEmail,
        subdivisionEmails?.divisionErEmail,
        subdivisionEmails?.divisionHeadEmail,
      ].filter((email): email is string => !!email);

      if (toEmails.length > 0) {
        await emailQueueService.queueVisaAdditionalInfoRequired({
          email: toEmails,
          employeeName: candidate.fullName,
        });
      }
    }

    // Example: pretend DB update succeeded
    return updatedCandidate;
  }
}