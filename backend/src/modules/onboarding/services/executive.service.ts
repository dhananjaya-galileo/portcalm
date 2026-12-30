import { CandidateRepository } from "../repositories/candidate.repository";
import { prisma } from "../../../lib/prisma";


import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import {
  ApprovalAction,
} from "../../../../prisma/generated/prisma/client";
import { S3Service } from "../../../services/s3.service";
// import { CandidateCreationAuditService } from "../../audit/services/candidateCreationAudit.service";


import { UserRepository } from "../../user/repositories/user.repository";
import { DepartmentService } from "./department.service";
import { DivisionService } from "./division.service";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";
import { CandidateService } from "./candidate.service";
import { VisaDocumentService } from "../../visa/services/visaDocument.service";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { filterGmApprovable } from "../utils/gmApprovable.util";

export class ExecutiveService extends BaseService {
  private candidateRepository = new CandidateRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private divisionRepository = new DivisionsRepository();
  private workflowRepository = new WorkflowRepository();
  private s3Service = new S3Service();
  private userRepository = new UserRepository();
  private departmentService = new DepartmentService();
  private divisionService = new DivisionService();
  private leWorkOrderService = new LeWorkOrderService();
  private candidateService = new CandidateService();
  private visaDocumentService = new VisaDocumentService();



  async getAllCandidates(
    userId: string,
    role: string,
    status?: ApprovalAction,
    options?: {
      page?: number;
      limit?: number;
      search?: string;
      employmentType?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      isExpat?: "LOCAL" | "EXPAT" | "all";
      status?: string;
      /** For GENERAL_HR_MANAGER: restrict pending results to candidates at this specific workflow step role */
      pendingAtRole?: string;
      createdFrom?: Date;
      createdTo?: Date;
      /** Only these candidates (the records behind a dashboard stat card). */
      onlyIds?: string[];
    }
  ): Promise<
    | Array<Record<string, unknown>>
    | {
      data: Array<Record<string, unknown>>;
      pagination: { total: number; page: number; limit: number; totalPages: number };
      filterOptions: { divisions: string[]; employmentTypes: string[]; statuses: string[] };
    }
  > {
    // Get form IDs that are at, have passed, or been returned at the Senior Manager HR step
    // This dynamically finds the step order based on the workflow

    // console.log("role", role);
    let relevantFormIds =
      options?.onlyIds ??
      (await this.workflowRepository.getFormsAtOrPassedOrReturnedStepByRole(
        role
        // "LOCAL", // or make this dynamic too
      ));

    // console.log("relevantFormIds", relevantFormIds);

    // An empty stat card stays empty; it must not fall through to "show all".
    if (relevantFormIds.length === 0 && options?.onlyIds) {
      return this.applyFiltersAndPaginate([], options);
    }

    if (relevantFormIds.length === 0) {
      const hasStep = await this.workflowRepository.roleHasActiveWorkflowStep(role);
      if (hasStep) {
        // Role is in workflow but no candidates have reached it yet
        return options ? this.applyFiltersAndPaginate([], options) : [];
      }
      // Role is not an approver in any workflow — show all candidates
      relevantFormIds = await this.workflowRepository.getAllActiveFormIds();
      if (relevantFormIds.length === 0) return [];
    }

    // Get candidate details with profile photo for avatar display
    const candidatesRaw =
      await this.candidateRepository.getAllCandidatesByIdsWithProfilePhoto(
        relevantFormIds
      );

    const { divisionMap, subdivisionMap } =
  await getDivisionAndSubdivisionNameMaps(
    candidatesRaw.map((candidate) => candidate.divisionCode),
    candidatesRaw.map((candidate) => candidate.subdivisionCode),
  );

    const candidates = await Promise.all(
      candidatesRaw.map(
        async (c: {
          id: string;
          documents?: Array<{ fileKey: string }>;
          [key: string]: unknown;
        }) => {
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
          return { ...rest, profilePhotoUrl,divisionName:
  divisionMap[(c.divisionCode as string) ?? ""] ?? null,

subDivisionName:
  subdivisionMap[(c.subdivisionCode as string) ?? ""] ?? null, };
        },
      )
    );

    if (status) {
      // console.log("status", status);
      let filteredCandidates;

      if (status === "PENDING") {
        // For GENERAL_HR_MANAGER: use GENERAL_HR_MANAGER step by default (not SM_HR or GM).
        // pendingAtRole can still override if needed.
        const effectiveRoles =
          role === Role.GENERAL_HR_MANAGER
            ? [options?.pendingAtRole ?? Role.GENERAL_HR_MANAGER]
            : [role];

        const allFormsWithSteps = (
          await Promise.all(
            effectiveRoles.map((r) =>
              this.workflowRepository
                .getFormsAtRoleStepForPending(r)
                .then((forms) => forms.map((f) => ({ ...f, pendingAtRole: r }))),
            ),
          )
        ).flat();

        // For GENERAL_HR_MANAGER remove duplicates (prefer SM_HR entry)
        const formsWithSteps =
          role === Role.GENERAL_HR_MANAGER
            ? Object.values(
                allFormsWithSteps.reduce(
                  (acc, f) => {
                    if (!acc[f.formId]) acc[f.formId] = f;
                    return acc;
                  },
                  {} as Record<string, typeof allFormsWithSteps[0]>,
                ),
              )
            : allFormsWithSteps;

        // Build formId → pendingAtRole map for attaching to the response
        const formRoleMap = new Map<string, string>(
          formsWithSteps.map((f) => [f.formId, f.pendingAtRole]),
        );

        // Group by step order and verify
        const verificationPromises = [];
        const stepOrderGroups = new Map<number, string[]>();

        for (const form of formsWithSteps) {
          if (relevantFormIds.includes(form.formId)) {
            if (!stepOrderGroups.has(form.stepOrder)) {
              stepOrderGroups.set(form.stepOrder, []);
            }
            stepOrderGroups.get(form.stepOrder)!.push(form.formId);
          }
        }

        // Verify for each step order group
        for (const [stepOrder, formIds] of stepOrderGroups) {
          verificationPromises.push(
            this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
              formIds,
              currentStepOrder: stepOrder,
            })
          );
        }

        const results = await Promise.all(verificationPromises);
        filteredCandidates = results.flat();

        const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

        // GM step: only show candidates the General Manager can actually approve —
        // the onboarding reviewer has confirmed and the General Employment Contract is
        // approved (GmApprove rejects the others anyway).
        const isGmStep = effectiveRoles.includes(Role.GM);

        let matchedCandidates = candidates.filter((c) => formIdSet.has(c.id));
        if (isGmStep) {
          const contractDocs =
            await this.employeeMasterDataRepository.getDocumentsByTypesAndEmployeeIds(
              matchedCandidates.map((c) => c.id),
              [DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT],
            );
          const approvedContractIds = new Set(
            contractDocs.filter((d) => d.isApproved).map((d) => d.employeeId),
          );
          matchedCandidates = filterGmApprovable(
            matchedCandidates as Array<
              (typeof matchedCandidates)[number] & { onBoardingReviewerConfirmed?: boolean | null }
            >,
            approvedContractIds,
          );
        }

        const [localForms, expatForms] = await Promise.all([
          this.workflowRepository.getFormsByCandidateType("LOCAL"),
          this.workflowRepository.getFormsByCandidateType("EXPAT"),
        ]);
        const onboardingForms = [...localForms, ...expatForms];

        return this.applyFiltersAndPaginate(
          matchedCandidates.map((candidate) => {
            const form = onboardingForms.find((f) => f.id === candidate.id);
            return {
              ...(form ? { ...candidate, status: form.status } : { ...candidate, status: null }),
              pendingAtRole: formRoleMap.get(candidate.id) ?? role,
            };
          }),
          options,
        );
      } else {
        // For APPROVED/REJECTED, we can still use the existing method
        filteredCandidates =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            relevantFormIds,
            role,
            status
          );
      }

      const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

      const matchedCandidates = candidates.filter((candidate) =>
        formIdSet.has(candidate.id)
      );

      // Fetch onboarding forms to attach status
      const [localForms, expatForms] = await Promise.all([
        this.workflowRepository.getFormsByCandidateType("LOCAL"),
        this.workflowRepository.getFormsByCandidateType("EXPAT"),
      ]);
      const onboardingForms = [...localForms, ...expatForms];

      return this.applyFiltersAndPaginate(
        matchedCandidates.map((candidate) => {
          const form = onboardingForms.find((f) => f.id === candidate.id);
          return form ? { ...candidate, status: form.status } : { ...candidate, status: null };
        }),
        options,
      );
    }

    // Get onboarding forms for status mapping (both LOCAL and EXPAT so expat candidates get status)
    const [localForms, expatForms] = await Promise.all([
      this.workflowRepository.getFormsByCandidateType("LOCAL"),
      this.workflowRepository.getFormsByCandidateType("EXPAT"),
    ]);
    const onboardingForms = [...localForms, ...expatForms];

    // Merge the data with approval flow information
    const merged = candidates.map((candidate) => {
      const form = onboardingForms.find((f) => f.id === candidate.id);

      if (!form) {
        return {
          ...candidate,
          status: null,
          timeline: [],
          currentStep: null,
        };
      }

      return {
        ...candidate,
        status: form.status,
      };
    });

    return this.applyFiltersAndPaginate(merged, options);
  }

  private async applyFiltersAndPaginate(
    list: Array<Record<string, unknown>>,
    options?: {
      page?: number;
      limit?: number;
      search?: string;
      employmentType?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      isExpat?: "LOCAL" | "EXPAT" | "all";
      status?: string;
      createdFrom?: Date;
      createdTo?: Date;
    },
  ): Promise<
    | Array<Record<string, unknown>>
    | {
      data: Array<Record<string, unknown>>;
      pagination: { total: number; page: number; limit: number; totalPages: number };
      filterOptions: { divisions: string[]; employmentTypes: string[]; statuses: string[] };
    }
  > {
    let filtered = [...list];

    if (options?.search?.trim()) {
      const q = options.search.trim().toLowerCase();
      filtered = filtered.filter((c) => {
        const fullName = String(c.fullName ?? "").toLowerCase();
        const email = String(c.email ?? "").toLowerCase();
        const positionAppliedFor = String(c.positionAppliedFor ?? "").toLowerCase();
        const employeeId = String(c.employeeId ?? "").toLowerCase();
        const nicOrPassport = String(c.nicOrPassport ?? "").toLowerCase();
        const designation =
          c.designation && typeof c.designation === "object" && "title" in c.designation
            ? String((c.designation as { title: string }).title ?? "").toLowerCase()
            : String(c.designation ?? "").toLowerCase();
        return (
          fullName.includes(q) ||
          email.includes(q) ||
          positionAppliedFor.includes(q) ||
          employeeId.includes(q) ||
          nicOrPassport.includes(q) ||
          designation.includes(q)
        );
      });
    }

    if (options?.employmentType?.trim()) {
      filtered = filtered.filter((c) => c.employmentType === options.employmentType);
    }
    if (options?.divisionCode?.trim()) {
      filtered = filtered.filter((c) => c.divisionCode === options.divisionCode);
    }
    if (options?.subdivisionCode?.trim()) {
      filtered = filtered.filter((c) => c.subdivisionCode === options.subdivisionCode);
    }
    if (options?.isExpat && options.isExpat !== "all") {
      const wantExpat = options.isExpat === "EXPAT";
      filtered = filtered.filter((c) => !!(c.isExpat as boolean) === wantExpat);
    }

    if (options?.status?.trim()) {
      filtered = filtered.filter((c) => String(c.status ?? "") === options!.status!.trim());
    }

    // Day / month filter — scoped to the Division Head's APPROVED transaction date.
    if (options?.createdFrom || options?.createdTo) {
      const approvedIds = await this.workflowRepository.getFormIdsApprovedByDivisionHeadInDateRange(
        options.createdFrom,
        options.createdTo,
        filtered.map((c) => c.id as string),
      );
      const approvedSet = new Set(approvedIds);
      filtered = filtered.filter((c) => approvedSet.has(c.id as string));
    }

    if (!options?.page && !options?.limit) {
      return filtered;
    }

    const page = Math.max(1, options?.page ?? 1);
    const limit = Math.min(100, Math.max(1, options?.limit ?? 20));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const data = filtered.slice(start, start + limit);

    const divisions = Array.from(
      new Set(filtered.map((c) => String(c.divisionCode ?? "")).filter(Boolean))
    ).sort();
    const employmentTypes = Array.from(
      new Set(filtered.map((c) => String(c.employmentType ?? "")).filter(Boolean))
    ).sort();
    const statuses = Array.from(
      new Set(filtered.map((c) => String(c.status ?? "")).filter(Boolean))
    ).sort();

    return {
      data,
      pagination: { total, page, limit, totalPages },
      filterOptions: { divisions, employmentTypes, statuses },
    };
  }

  /**
   * Role-scoped dashboard counts matching getAllCandidates (so stats cards align with list views).
   */
  async getDashboardCounts(userId: string, role: string): Promise<{
    total: number;
    pending: number;
    approved: number;
    reverted: number;
    smHrPending?: number;
    gmPending?: number;
  }> {
    const isGeneralHrManager = role === Role.GENERAL_HR_MANAGER;

    const [allCandidates, pendingCandidates, approvedCandidates, revertedCandidates, smHrPending, gmPending] =
      await Promise.all([
        this.getAllCandidates(userId, role),
        // For GENERAL_HR_MANAGER: pending/approved stats reflect only candidates at the
        // GENERAL_HR_MANAGER workflow step, not the SENIOR_MANAGER_HR or GM steps.
        isGeneralHrManager
          ? this.getAllCandidates(userId, role, ApprovalAction.PENDING, { pendingAtRole: Role.GENERAL_HR_MANAGER })
          : this.getAllCandidates(userId, role, ApprovalAction.PENDING),
        this.getAllCandidates(userId, role, ApprovalAction.APPROVED),
        this.getAllCandidates(userId, role, ApprovalAction.RETURNED),
        isGeneralHrManager
  ? this.getAllCandidates(userId, role, ApprovalAction.PENDING, {
      pendingAtRole: Role.SENIOR_MANAGER_HR,
    })
  : Promise.resolve(undefined),

isGeneralHrManager
  ? this.getAllCandidates(userId, role, ApprovalAction.PENDING, {
      pendingAtRole: Role.GM,
    })
  : Promise.resolve(undefined),

      ]);


    const toCount = (
      r: Array<Record<string, unknown>> | { data: Array<Record<string, unknown>> }
    ): number => (Array.isArray(r) ? r : r.data).length;


    return {
      total: toCount(allCandidates),
      pending: toCount(pendingCandidates),
      approved: toCount(approvedCandidates),
      reverted: toCount(revertedCandidates),
      ...(isGeneralHrManager && {  smHrPending: smHrPending ? toCount(smHrPending) : 0,
    gmPending: gmPending ? toCount(gmPending) : 0,}),
    };
  }

  
  async getSidebarStats(userId: string, role: string) {
    const [
      generalContracts,
      pendingGmPerformance,
      pendingGmAllowance,
      renewals,
      pendingGmServiceLetters,
      pendingGmVisaCancellations,
      pendingBehavioralLetters,
      executiveCounts,
      pendingOfficialLetters,
      pendingUnauthorizedAbsence,
    ] = await Promise.all([
      this.visaDocumentService.getGeneralContractEmployes(
        role as Role,
        "pending",
      ),
      prisma.confirmationChangeLog.count({
        where: {
          documentFileKey: { not: null },
          approvedBySeniorManagerId: null,
          signedDocumentFileKey: null,
        },
      }),
      prisma.contractAllowanceLetter.count({
        where: {
          documentFileKey: { not: null },
          isApprovedByGm: false,
        },
      }),
      prisma.performanceReview.findMany({
        where: {
          type: "CONTRACT_RENEWAL",
        },
        select: { evaluationData: true },
      }),
      prisma.employeeDiscontinuation.count({
        where: {
          status: "PENDING_GM_SIGN_OFF",
          isGmSignedServiceLetter: false,
        },
      }),
      prisma.visaCancellationBatch.count({
        where: {
          status: "PENDING",
        },
      }),
      prisma.behavioralIssue.count({
        where: {
          status: "PENDING_LETTER_APPROVAL",
          letterStatus: "PENDING_GM_APPROVAL",
        },
      }),
      this.candidateRepository.getExecutiveSidebarCounts(),
      prisma.officialLetterRequest.count({
        where: {
          status: "PENDING_APPROVAL",
          cancelWithdrawStatus: "NONE",
          letterType: {
            approverRole: { in: ["GM", "SENIOR_MANAGER_HR", "CEO", "COO", "GENERAL_HR_MANAGER"] },
          },
        },
      }),
      prisma.unauthorizedAbsenceCase.count({
        where: {
          status: {
            in: [
              "FIRST_NOTICE_PENDING_GM_APPROVAL",
              "FINAL_NOTICE_PENDING_GM_APPROVAL",
              "TERMINATION_PENDING_GM_APPROVAL",
            ],
          },
        },
      }),
    ]);

    const pendingGmContractRenewal = renewals.filter((r) => {
      const evalData = (r.evaluationData as any) || {};
      return (
        evalData.contractRenewalDocKey &&
        evalData.contractRenewalStatus !== "APPROVED"
      );
    }).length;

    return {
      pendingGeneralContracts: generalContracts.totalCount,
      pendingGmPerformance,
      pendingGmAllowance,
      pendingGmContractRenewal,
      pendingGmServiceLetters,
      pendingGmVisaCancellations,
      pendingBehavioralLetters,
      pendingOfficialLetters,
      pendingUnauthorizedAbsence,
      rvPending: executiveCounts.rvPending || 0,
    };
  }
}
