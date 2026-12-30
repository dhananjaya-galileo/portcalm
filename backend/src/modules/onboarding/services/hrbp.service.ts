import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ApprovalAction, EmploymentType, OnboardingStatus } from "../../../../prisma/generated/prisma/enums";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { CandidateRepository } from "../repositories/candidate.repository";
import { EmployeeRepository } from "../repositories/employee.repository.ts";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { HrbpDataRepository } from "../repositories/hrbpData.repository";
import { prisma } from "../../../lib/prisma";
import { isWithinDateRange } from "../utils/dateRangeFilter.utils";
import { Role } from "../../../config/roles";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { AppNotificationService, PENDING_REDIRECT_BY_ROLE } from "./onboarding.notification.service";
import { BaseService } from "../../../core/BaseService";
import { resolveOrgUnitNames } from "../../../utils/orgUnitNames";
import {
  deriveOfferExportStatus,
  generateHrMasterExportExcel,
  mergeCandidateExportRows,
} from "./hrMasterExport.service";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { computeCandidateSummary } from "../utils/candidateSummary.utils";
import {
  deriveOnboardingStatusColumns,
  matchesStatusColumnFilter,
  OFFER_NOT_SENT,
} from "../utils/onboardingStatusColumns.utils";
import { S3Service } from "../../../services/s3.service";
import { inductionSyncService } from "../../induction/services/inductionSync.service";
import {
  REJOIN_HRBP_STEP_OFFSET,
  REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET,
} from "../../../constants/rehireCompliance.constants";
import { CandidateService } from "./candidate.service";
import { OnboardingStageService } from "./onboardingStage.service";

export class HrbpService extends BaseService {
  private candidateRepo = new CandidateRepository();
  private employeeRepo = new EmployeeRepository();
  private s3Service = new S3Service();
  private workflowRepo = new WorkflowRepository();
  private hrbpdataRepo = new HrbpDataRepository();
  private appNotificationService = new AppNotificationService();
  private candidateService = new CandidateService();
  private onboardingStageService = new OnboardingStageService();

  private getMonthRange(month?: string) {
    const now = new Date();
    const base = month ? new Date(`${month}-01T00:00:00.000Z`) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1));
    const end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0, 23, 59, 59, 999));
    return { start, end };
  }

  private resolveReportScope(
    lobCodes: string[],
    filters?: { divisionCode?: string; subDivisionCode?: string },
  ) {
    const scopedLobCodes = filters?.subDivisionCode
      ? lobCodes.includes(filters.subDivisionCode)
        ? [filters.subDivisionCode]
        : []
      : lobCodes;
    return { lobCodes: scopedLobCodes, divisionCode: filters?.divisionCode };
  }

  /**
   * =====================================================
   * Get All Divisions
   * =====================================================
   */
  async getAllDivisions(userId: string) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    if (!productCodes.length) {
      return [];
    }

    const divisions =
      await this.hrbpdataRepo.getDivisionsByProductCodes(productCodes);

    return divisions.map((division: any) => ({
      id: division.id,
      divisionCode: division.productCode,
      divisionName: division.companyName,
      email: division.email,
      isActive: division.isActive,
      subDivisionId: division.subDivisionId,
      subDivisionCount: division._count?.subDivisions || 0, // Add this
      subDivisions: (division.subDivisions || []).filter((sub: any) => lobCodes.includes(sub.lobCode)),
    }));
  }

  /**
   * =====================================================
   * Get Division By ID
   * =====================================================
   */
  async getDivisionById(userId: string, divisionId: string) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    if (!divisionId) {
      throw new ErrorHandler("DIVISION_ID_REQUIRED", 400);
    }

    // First, check if the user has access to this division
    const { productCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    // Get the division details
    const division = await this.hrbpdataRepo.getDivisionById(divisionId);

    if (!division) {
      throw new ErrorHandler("DIVISION_NOT_FOUND", 404);
    }

    // Check if the user has access to this division's product code
    if (!productCodes.includes(division.productCode || "")) {
      throw new ErrorHandler("UNAUTHORIZED_DIVISION_ACCESS", 403);
    }

    // Transform the data for response - matching Senior Manager HR format
    return {
      id: division.id,
      companyName: division.companyName,
      productCode: division.productCode,
      subDivisionId: division.subDivisionId,
      isActive: division.isActive,
      phone: division.phone,
      email: division.email,
      ownerName: division.ownerName,
      registrationNumber: division.registrationNumber,
      address: division.address,
      countryName: division.countryName,
      createdAt: division.createdAt,
      updatedAt: division.updatedAt,
      // Include subDivisions with enriched user data
      subDivisions:
        division.subDivisions?.map((sub: any) => ({
          id: sub.id,
          divisionId: sub.divisionId,
          lobCode: sub.lobCode,
          lobName: sub.lobName,
          isActive: sub.isActive,
          location: sub.location,
          shiftTime: sub.shiftTime,
          hrbpId: sub.hrbpId,
          hrbpHeadId: sub.hrbpHeadId,
          divisionHeadId: sub.divisionHeadId,
          divisionErId: sub.divisionErId,
          createdAt: sub.createdAt,
          updatedAt: sub.updatedAt,
          // Enriched user objects
          hrbp: sub.hrbp
            ? {
              id: sub.hrbp.id,
              name: sub.hrbp.name,
            }
            : null,
          hrbpHead: sub.hrbpHead
            ? {
              id: sub.hrbpHead.id,
              name: sub.hrbpHead.name,
            }
            : null,
          divisionEr: sub.divisionEr
            ? {
              id: sub.divisionEr.id,
              name: sub.divisionEr.name,
            }
            : null,
          divisionHead: sub.divisionHead
            ? {
              id: sub.divisionHead.id,
              name: sub.divisionHead.name,
            }
            : null,
        })) || [],
      // Include user division scopes if needed
      userDivisionScopes:
        division.userDivisionScopes?.map((scope: any) => ({
          id: scope.id,
          userId: scope.userId,
          divisionId: scope.divisionId,
          scopeLevel: scope.scopeLevel,
          createdAt: scope.createdAt,
          updatedAt: scope.updatedAt,
          user: scope.user
            ? {
              id: scope.user.id,
              name: scope.user.name,
            }
            : null,
        })) || [],
    };
  }

  async getReview(
    candidateId: string,
    user?: { id: string; role: Role; email: string },
  ) {


    if (!candidateId) {
      throw new ErrorHandler("CANDIDATE_ID_REQUIRED", 400);
    }

    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    // Subtract 1 day from contractEndDate

    let adjustedContractEndDate = candidate.contractEndDate;

    if (adjustedContractEndDate) {
      adjustedContractEndDate = new Date(adjustedContractEndDate);
      adjustedContractEndDate.setDate(
        adjustedContractEndDate.getDate() - 1,
      );
    }

    // For a rejoin, candidateId === employeeId — the full former-employment
    // record. HRBP is the role authorized to see this in full, so no
    // field narrowing here (unlike the rest of the app's Employee lookups).
    const previousEmployment = await this.employeeRepo.findById(candidateId);

    let previousEmploymentWithDocs = previousEmployment as (typeof previousEmployment & {
      documents?: Array<{ id: string; fileKey: string; [key: string]: unknown; fileUrl: string | null }>;
    }) | null;

    if (previousEmployment) {
      const documents = await this.employeeRepo.findDocumentsByEmployeeId(candidateId);
      const documentsWithUrl = await Promise.all(
        documents.map(async (doc) => {
          try {
            // No filename passed — opens inline (view) rather than forcing
            // a download, matching how documents are usually reviewed here.
            const fileUrl = await this.s3Service.getSignedDownloadUrl(doc.fileKey, 3600);
            return { ...doc, fileUrl };
          } catch {
            return { ...doc, fileUrl: null };
          }
        }),
      );
      previousEmploymentWithDocs = { ...previousEmployment, documents: documentsWithUrl };
    }

    // Reuse CandidateService's timeline computation rather than duplicating
    // the dozens of batch/document lookups it already does — see
    // candidate.service.ts's getCandidateById / onboardingTimeline.ts.
    const { onboardingTimeline } = await this.candidateService.getCandidateById(
      candidateId,
      user,
    );

    return {
      ...candidate,
      contractEndDate: adjustedContractEndDate,
      previousEmployment: previousEmploymentWithDocs,
      onboardingTimeline,
    };
  }

  /**
   * =====================================================
   * Get All Candidates (HRBP Scope)
   * =====================================================
   */
  async getAllCandidates(
    userId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      candidateType?: "LOCAL" | "EXPAT";
      status?: string;
      commencementDate?: string;
      fromDate?: string;
      toDate?: string;
      createdFrom?: string;
      createdTo?: string;
      stepOrders?: number[];
      excludeStatus?: string;
      offerLetterStatus?: string;
      onboardingStatus?: string;
      summaryScope?: "filtered" | "unfiltered";
      /** Local/Expat onboarding timeline stage key (see onboardingTimeline.ts's
       *  LOCAL_TIMELINE_STAGES / EXPAT_TIMELINE_STAGES) — matched against each
       *  candidate's currently-computed stage. */
      stageKey?: string;
      /** Only these candidates (the records behind a dashboard stat card). */
      onlyIds?: string[];
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const scopedCandidates =
      await this.hrbpdataRepo.getAllCandidatesByDivisionAndSubDevonsCode(
        productCodes,
        lobCodes,
      );
    const onlyIds = params?.onlyIds && new Set(params.onlyIds);
    const candidates = onlyIds
      ? scopedCandidates.filter((c) => onlyIds.has(c.id))
      : scopedCandidates;

    if (!candidates.length) {
      const page = params?.page && params.page > 0 ? params.page : 1;
      const limit = params?.limit && params.limit > 0 ? params.limit : 10;
      return {
        items: [],
        total: 0,
        page,
        limit,
        summary: computeCandidateSummary([]),
      };
    }

    const candidateMap = new Map(candidates.map((c) => [c.id, c]));

    const formIds = candidates.map((c) => c.id);

    const forms = await this.workflowRepo.getFormsWithFullHistoryByIds(formIds);

    let rows = forms.map((form) => {
      const currentStep = form.workflow.steps.find(
        (step) => step.stepOrder === form.currentStepOrder,
      );

      const candidate = candidateMap.get(form.id);

      // transactions are ordered ascending by actedAt — the last match is the most recent approval.
      const divisionHeadApproval = form.transactions
        .filter((t) => t.role === Role.DIVISION_HEAD && t.action === ApprovalAction.APPROVED)
        .pop();

      const { offerLetterStatus, onboardingStatus } =
        deriveOnboardingStatusColumns({
          status: form.status,
          candidateType: form.candidateType,
          healthCheckResultStatus:
            candidate?.visaImmigration?.[0]?.healthCheckResultStatus ?? null,
          divisionErMarkJoined: candidate?.divisionErMarkJoined ?? false,
          currentRole: currentStep?.role ?? null,
          transactions: form.transactions,
        });

      return {
        id: form.id,
        candidateName: form.candidateName,
        email: candidate?.email,
        contactNumber: candidate?.contactNumber,
        nicOrPassport: candidate?.nicOrPassport,
        employeeNo: candidate?.employeeNo ?? null,
        divisionCode: candidate?.divisionCode,
        subDivisionCode: candidate?.subdivisionCode ?? null,
        candidateType: form.candidateType,
        status: form.status,
        currentStepOrder: form.currentStepOrder,
        currentRole: currentStep?.role ?? null,
        isRejoin: form.isRejoin ?? false,
        isHrbpRequired: form.isHrbpRequired ?? false,
        commencementDate: candidate?.commencementDate ?? null,
        workLocation: candidate?.workLocation ?? null,
        divisionHeadApprovedAt: divisionHeadApproval?.actedAt ?? null,
        offerLetterStatus,
        onboardingStatus,
        offerAccepted: offerLetterStatus === "ACCEPTED",
      };
    });

    if (params?.stageKey && params.stageKey !== "all") {
      const stageKeyByCandidateId = await this.onboardingStageService.computeCurrentStageKeys(
        candidates,
        forms,
      );
      rows = rows.filter(
        (r) => stageKeyByCandidateId.get(r.id) === params.stageKey,
      );
    }

    if (params?.candidateType) {
      rows = rows.filter((r) => r.candidateType === params.candidateType);
    }

    // Type-scoped rows, before any other filter — used for "unfiltered"
    // summary counts (totals that shouldn't move when the user tweaks
    // search/division/status/date filters).
    const typeScopedRows = rows;

    if (params?.status && params.status !== "all") {
      rows = rows.filter((r) => r.status === params.status);
    }
    if (params?.excludeStatus) {
      rows = rows.filter((r) => r.status !== params.excludeStatus);
    }
    if (params?.offerLetterStatus) {
      rows = rows.filter((r) =>
        matchesStatusColumnFilter(
          r.offerLetterStatus,
          params.offerLetterStatus,
          OFFER_NOT_SENT,
        ),
      );
    }
    if (params?.onboardingStatus) {
      rows = rows.filter((r) =>
        matchesStatusColumnFilter(
          r.onboardingStatus,
          params.onboardingStatus,
        ),
      );
    }
    if (params?.divisionCode && params.divisionCode !== "all") {
      rows = rows.filter((r) => r.divisionCode === params.divisionCode);
    }
    if (params?.subDivisionCode && params.subDivisionCode !== "all") {
      rows = rows.filter((r) => r.subDivisionCode === params.subDivisionCode);
    }
    if (params?.commencementDate) {
      rows = rows.filter((r) => {
        if (!r.commencementDate) return false;
        const rowDate = new Date(r.commencementDate).toISOString().split('T')[0];
        const targetDate = new Date(params.commencementDate as string).toISOString().split('T')[0];
        return rowDate === targetDate;
      });
    }
    if (params?.fromDate || params?.toDate) {
      rows = rows.filter((r) =>
        isWithinDateRange(r.commencementDate, params.fromDate, params.toDate),
      );
    }
    if (params?.createdFrom || params?.createdTo) {
      rows = rows.filter((r) =>
        isWithinDateRange(r.divisionHeadApprovedAt, params.createdFrom, params.createdTo),
      );
    }
    if (params?.search?.trim()) {
      const term = params.search.trim().toLowerCase();

      rows = rows.filter(
        (r) =>
          r.candidateName?.toLowerCase().includes(term) ||
          r.id?.toLowerCase().includes(term) ||
          r.email?.toLowerCase().includes(term) ||
          r.contactNumber?.toLowerCase().includes(term) ||
          r.nicOrPassport?.toLowerCase().includes(term),
      );
    }
    if (params?.stepOrders?.length) {
      const allowedSteps = new Set(params.stepOrders);
      rows = rows.filter((r) => allowedSteps.has(r.currentStepOrder));
    }

    const summary = computeCandidateSummary(
      params?.summaryScope === "unfiltered" ? typeScopedRows : rows,
    );
    const { divisionMap, subdivisionMap } =
  await getDivisionAndSubdivisionNameMaps(
    rows.map((row) => row.divisionCode),
    rows.map((row) => row.subDivisionCode),
  );

rows = rows.map((row) => ({
  ...row,
  divisionName: divisionMap[row.divisionCode ?? ""] ?? null,
  subDivisionName: subdivisionMap[row.subDivisionCode ?? ""] ?? null,
}));

    const total = rows.length;
    const page = params?.page && params.page > 0 ? params.page : 1;
    const limit =
      params?.limit && params.limit > 0 ? params.limit : total > 0 ? total : 10;
    const start = (page - 1) * limit;
    const items = rows.slice(start, start + limit);

    return {
      items,
      total,
      page,
      limit,
      summary,
    };
  }

  /**
   * =====================================================
   * Get Candidate Workflow Details
   * =====================================================
   */
  async getCandidateWorkflowDetails(candidateId: string) {
    if (!candidateId) {
      throw new ErrorHandler("CANDIDATE_ID_REQUIRED", 400);
    }

    const form =
      await this.workflowRepo.getCandidateWithTimelineById(candidateId);

    if (!form) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    const currentStep = form.workflow.steps.find(
      (step) => step.stepOrder === form.currentStepOrder,
    );

    // Same Offer Letter / Onboarding status as the Local / Expat list and Excel
    const statusInputs =
      await this.hrbpdataRepo.getOnboardingStatusInputs(form.id);
    const { offerLetterStatus, onboardingStatus } =
      deriveOnboardingStatusColumns({
        status: form.status,
        candidateType: form.candidateType,
        currentRole: currentStep?.role ?? null,
        transactions: form.transactions,
        ...statusInputs,
      });

    // Full, unfiltered history — HRBP is authorized to see every past cycle
    // (including any prior rejection/resubmission), not just the current one.
    const timeline = form.transactions.map((tx) => ({
      id: tx.id,
      stepOrder: tx.stepOrder,
      role: tx.role,
      action: tx.action,
      comment: tx.comment,
      actedAt: tx.actedAt,
      actedBy: {
        id: tx.user.id,
        name: tx.user.name,
        email: tx.user.email,
      },
    }));

    return {
      id: form.id,
      candidateName: form.candidateName,
      candidateType: form.candidateType,
      status: form.status,
      currentStepOrder: form.currentStepOrder,
      currentRole: currentStep?.role ?? null,
      offerLetterStatus,
      onboardingStatus,
      timeline,
      workflow: {
        id: form.workflow.id,
        code: form.workflow.code,
        name: form.workflow.name,
      },
    };
  }

  /**
   * =====================================================
   * Get All Contracts
   * =====================================================
   */
  async getAllContracts(
    userId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      contractType?: string;
      status?: string;
      days?: number;
      sort?: string;
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const employees = await this.hrbpdataRepo.getEmployeesWithContracts(
      productCodes,
      lobCodes,
    );

    const today = new Date();

    const rows = employees.map((emp) => {
      let status: "Active" | "Expiring Soon" | "Expired" = "Active";

      if (
        emp.employmentType !== EmploymentType.PERMANENT &&
        emp.contractEndDate
      ) {
        const endDate = new Date(emp.contractEndDate);
        const diffDays = Math.ceil(
          (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
        );

        if (diffDays < 0) {
          status = "Expired";
        } else if (diffDays <= 60) {
          status = "Expiring Soon";
        }
      }

      return {
        employeeId: emp.employeeId,
        employeeNo: emp.employeeNo,
        employeeName: emp.fullName,
        email: emp.email,
        nicOrPassport: emp.nicOrPassport,
        contractType: emp.employmentType,
        endDate: emp.contractEndDate,
        status,
      };
    });

    let filteredRows = rows;

    if (params?.search?.trim()) {
      const term = params.search.trim().toLowerCase();
      filteredRows = filteredRows.filter(
        (row) =>
          row.employeeName?.toLowerCase().includes(term) ||
          row.employeeId?.toLowerCase().includes(term) ||
          row.employeeNo?.toLowerCase().includes(term) ||
          row.email?.toLowerCase().includes(term) ||
          row.nicOrPassport?.toLowerCase().includes(term),
      );
    }

    if (params?.contractType && params.contractType !== "all") {
      filteredRows = filteredRows.filter(
        (row) => row.contractType === params.contractType,
      );
    }

    if (params?.status && params.status !== "all") {
      filteredRows = filteredRows.filter((row) => row.status === params.status);
    }

    if (params?.days && params.days > 0) {
      filteredRows = filteredRows.filter((row) => {
        if (!row.endDate) return false;
        const endDate = new Date(row.endDate);
        const diffDays = Math.ceil(
          (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
        );
        return diffDays >= 0 && diffDays <= params.days!;
      });
    }

    const sort = params?.sort ?? "endDate_desc";
    filteredRows = [...filteredRows].sort((a, b) => {
      const aTs = a.endDate ? new Date(a.endDate).getTime() : 0;
      const bTs = b.endDate ? new Date(b.endDate).getTime() : 0;
      if (sort === "endDate_asc") return aTs - bTs;
      return bTs - aTs;
    });

    const contractTypes = Array.from(
      new Set(rows.map((row) => row.contractType).filter(Boolean)),
    ).sort((a, b) => String(a).localeCompare(String(b)));
    const statuses = Array.from(
      new Set(rows.map((row) => row.status).filter(Boolean)),
    ).sort((a, b) => String(a).localeCompare(String(b)));

    const total = filteredRows.length;
    const page = params?.page && params.page > 0 ? params.page : 1;
    const limit = params?.limit && params.limit > 0 ? params.limit : 10;
    const totalPages = total > 0 ? Math.ceil(total / limit) : 1;
    const start = (page - 1) * limit;
    const items = filteredRows.slice(start, start + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages,
      contractTypes,
      statuses,
    };
  }

  /**
   * =====================================================
   * Get Candidates Marked As Joined
   * =====================================================
   */
  async confirmHrbpJoined(candidateId: string, confirmedByUserId?: string) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const result = await this.candidateRepo.confirmHrbpJoined(
      candidateId,
      confirmedByUserId,
    );

    await inductionSyncService.syncCandidateById(candidateId).catch(() => undefined);

    // Send notification to onboarding reviewer — final step before contract generation
    await this.appNotificationService.notifyRole(Role.ONBOARDING_REVIEWER, {
      title: "Contract Letter Generation Pending",
      message: `${candidate.fullName} has joined. Please generate the contract letter at the earliest.`,
      candidateId: candidateId,
      event: "GENERATE_CONTRACT_LETTER",
      redirectUrl: `/onboarding/reviewer/total/${candidateId}`,
      divisionCode: candidate.divisionCode,
    });

    return result;
  }

  async getDivisionErJoinedCandidates(
    userId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      employmentType?: string;
      candidateType?: string;
      fromDate?: string;
      toDate?: string;
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const candidates = await this.hrbpdataRepo.getJoinedCandidates(
      productCodes,
      lobCodes,
    );

    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      candidates.map((candidate) => candidate.divisionCode),
      candidates.map((candidate) => candidate.subdivisionCode),
    );

    let rows = candidates.map((emp) => ({
      id: emp.id,
      employeeId: emp.employeeId,
      employeeNo: emp.employeeNo,
      name: emp.fullName,
      email: emp.email,
      nicOrPassport: emp.nicOrPassport,
      contactNumber: emp.contactNumber,
      designation: emp.designation,
      employmentType: emp.employmentType,
      divisionCode: emp.divisionCode,
      subDivisionCode: emp.subdivisionCode,
      subDivisionName: subdivisionMap[emp.subdivisionCode ?? ""] ?? null,
      divisionName: divisionMap[emp.divisionCode ?? ""] ?? null,
      candidateType: emp.isExpat ? ("EXPAT" as const) : ("LOCAL" as const),
      isExpat: emp.isExpat ?? false,
      joiningDate: emp.joiningDate,
      divisionHeadConfirmed: emp.joiningConfirmation?.divisionHeadConfirmed ?? false,
      hrbpConfirmed: emp.joiningConfirmation?.hrbpConfirmed ?? false,
      onBoardingReviewerConfirmed: emp.onBoardingReviewerConfirmed ?? false,
      joinedAt: emp.updatedAt, // change if you have proper field
    }));

    const divisions = Array.from(
      new Set(rows.map((row) => row.divisionCode).filter(Boolean)),
    ).sort((a, b) => String(a).localeCompare(String(b)));

    const subdivisions = Array.from(
      new Set(
        candidates
          .map((c) => c.subdivisionCode)
          .filter((code): code is string => Boolean(code)),
      ),
    ).sort((a, b) => String(a).localeCompare(String(b)));

    const subdivisionOptions = Array.from(
      new Map(
        candidates
          .filter((c) => c.subdivisionCode)
          .map((c) => [
            `${c.divisionCode}::${c.subdivisionCode}`,
            {
              code: c.subdivisionCode as string,
              divisionCode: c.divisionCode as string,
            },
          ]),
      ).values(),
    ).sort((a, b) => a.code.localeCompare(b.code));

    const employmentTypes = Array.from(
      new Set(rows.map((row) => row.employmentType).filter(Boolean)),
    ).sort((a, b) => String(a).localeCompare(String(b)));

    const candidateTypes = Array.from(
      new Set(rows.map((row) => row.candidateType).filter(Boolean)),
    ).sort((a, b) => String(a).localeCompare(String(b)));

    if (params?.search?.trim()) {
      const term = params.search.trim().toLowerCase();
      rows = rows.filter(
        (row) =>
          row.name?.toLowerCase().includes(term) ||
          row.employeeNo?.toLowerCase().includes(term) ||
          row.employeeId?.toLowerCase().includes(term) ||
          row.email?.toLowerCase().includes(term) ||
          row.nicOrPassport?.toLowerCase().includes(term) ||
          row.contactNumber?.toLowerCase().includes(term) ||
          row.divisionCode?.toLowerCase().includes(term) ||
          row.subDivisionCode?.toLowerCase().includes(term),
      );
    }

    if (params?.divisionCode && params.divisionCode !== "all") {
      rows = rows.filter((row) => row.divisionCode === params.divisionCode);
    }

    if (params?.subDivisionCode && params.subDivisionCode !== "all") {
      rows = rows.filter(
        (row) => row.subDivisionCode === params.subDivisionCode,
      );
    }

    if (params?.employmentType && params.employmentType !== "all") {
      rows = rows.filter((row) => row.employmentType === params.employmentType);
    }

    if (params?.candidateType && params.candidateType !== "all") {
      rows = rows.filter((row) => row.candidateType === params.candidateType);
    }

    if (params?.fromDate || params?.toDate) {
      rows = rows.filter((row) =>
        isWithinDateRange(row.joinedAt, params?.fromDate, params?.toDate),
      );
    }

    const total = rows.length;
    const page = params?.page && params.page > 0 ? params.page : 1;
    const limit = params?.limit && params.limit > 0 ? params.limit : 10;
    const totalPages = total > 0 ? Math.ceil(total / limit) : 1;
    const start = (page - 1) * limit;
    const items = rows.slice(start, start + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages,
      divisions,
      subdivisions,
      subdivisionOptions,
      employmentTypes,
      candidateTypes,
    };
  }

  /**
 * =====================================================
 * Get All Employees By Division (HRBP Scope)
 * =====================================================
 */
  private mapEmployeeListItem(
    emp: import("../repositories/hrbpData.repository").EmployeeListRow,
  ) {
    return {
      id: emp.id,
      employeeId: emp.employeeId,
      employeeNo: emp.employeeNo,
      name: emp.fullName,
      email: emp.email,
      contactNumber: emp.contactNumber,
      divisionCode: emp.divisionCode,
      subDivisionCode: emp.subdivisionCode,
      employmentStatus: emp.employmentStatus,
      employmentType: emp.employmentType,
      isExpat: emp.isExpat ?? false,
      department: emp.department?.name ?? null,
      designation: emp.designation?.title ?? null,
      commencementDate: emp.commencementDate,
      activeCarder: emp.activeCarder ?? false,
      lastWorkingDate: emp.dateOfInactive ?? null,
    };
  }

  async getAllEmployees(
    userId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      employmentStatus?: string;
      department?: string;
      designation?: string;
      activeCarder?: boolean;
      isExpat?: boolean;
      includeFilterOptions?: boolean;
      fromDate?: string;
      toDate?: string;
      /** Only these employees (the records behind a dashboard stat card). */
      onlyIds?: string[];
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const usePagination =
      params?.page !== undefined || params?.limit !== undefined;

    if (!usePagination) {
      const employees = await this.hrbpdataRepo.getEmployeesByDivision(
        productCodes,
        lobCodes,
        params?.activeCarder,
      );
        const { divisionMap, subdivisionMap } =
    await getDivisionAndSubdivisionNameMaps(
      employees.map((emp) => emp.divisionCode),
      employees.map((emp) => emp.subdivisionCode),
    );

  return employees.map((emp) => ({
    ...this.mapEmployeeListItem(emp),
    divisionName: divisionMap[emp.divisionCode ?? ""] ?? null,
    subDivisionName: subdivisionMap[emp.subdivisionCode ?? ""] ?? null,
  }));


    }

    const page = params?.page && params.page > 0 ? params.page : 1;
    const limit = params?.limit && params.limit > 0 ? params.limit : 10;

    const filters = {
      divisionCode: params?.divisionCode,
      subDivisionCode: params?.subDivisionCode,
      employmentStatus: params?.employmentStatus,
      department: params?.department,
      designation: params?.designation,
      activeCarder: params?.activeCarder,
      isExpat: params?.isExpat,
      search: params?.search,
      fromDate: params?.fromDate,
      toDate: params?.toDate,
      ids: params?.onlyIds,
    };

    const [{ items, total }, stats, filterOptions] = await Promise.all([
      this.hrbpdataRepo.getEmployeesByDivisionPaginated(
        productCodes,
        lobCodes,
        page,
        limit,
        filters,
      ),
      this.hrbpdataRepo.getEmployeeListStats(productCodes, lobCodes, filters),
      params?.includeFilterOptions
        ? this.hrbpdataRepo.getEmployeeListFilterOptions(productCodes, lobCodes)
        : Promise.resolve(undefined),
    ]);

    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        items.map((item) => item.divisionCode),
        items.map((item) => item.subdivisionCode),
      );

    return {
      items: items.map((emp) => ({
        ...this.mapEmployeeListItem(emp),
        divisionName: divisionMap[emp.divisionCode ?? ""] ?? null,
        subDivisionName: subdivisionMap[emp.subdivisionCode ?? ""] ?? null,
      })),
      total,
      page,
      limit,
      totalPages: total > 0 ? Math.ceil(total / limit) : 1,
      stats,
      filterOptions,
    };
  }

  /**
   * =====================================================
   * Get Employees On Probation
   * =====================================================
   */
  async getEmployeesOnProbation(
    userId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      department?: string;
      status?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      /** Only these employees (the records behind a dashboard stat card). */
      onlyIds?: string[];
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const employees = await this.hrbpdataRepo.getEmployeesWithProbationDetails(
      params?.divisionCode
        ? productCodes.filter((code) => code === params.divisionCode)
        : productCodes,
      params?.subDivisionCode
        ? lobCodes.filter((code) => code === params.subDivisionCode)
        : lobCodes,
      params?.onlyIds,
    );

    const today = new Date();

    const rows = employees.map((emp: any) => {
      const startDate = emp.commencementDate;

      // probationPeriod is stored as a number of DAYS (e.g. 90)
      const days = parseInt(emp.probationPeriod || "0");

      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + days);

      const daysRemaining = Math.ceil(
        (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );

      const probationStatus =
        daysRemaining < 0
          ? "Expired"
          : daysRemaining <= 30
            ? "Ending Soon"
            : "Active";

      return {
        employeeId: emp.employeeId,
        employeeNo: emp.employeeNo,
        name: emp.fullName,
        email: emp.email,
        nicOrPassport: emp.nicOrPassport,
        department: emp.department?.name ?? null,
        probationStartDate: startDate,
        probationEndDate: endDate,
        daysRemaining: Math.max(0, daysRemaining),
        probationStatus,
      };
    });

    const departments = Array.from(
      new Set(rows.map((row: any) => row.department).filter(Boolean)),
    ).sort((a: any, b: any) => String(a).localeCompare(String(b)));

    let filteredRows = rows;

    if (params?.search?.trim()) {
      const term = params.search.trim().toLowerCase();
      filteredRows = filteredRows.filter((row: any) =>
        row.name?.toLowerCase().includes(term) ||
        row.employeeId?.toLowerCase().includes(term) ||
        row.employeeNo?.toLowerCase().includes(term) ||
        row.email?.toLowerCase().includes(term) ||
        row.nicOrPassport?.toLowerCase().includes(term) ||
        row.department?.toLowerCase().includes(term),
      );
    }

    if (params?.department && params.department !== "all") {
      filteredRows = filteredRows.filter(
        (row: any) => row.department === params.department,
      );
    }

    if (params?.status && params.status !== "all") {
      filteredRows = filteredRows.filter((row: any) => {
        const diffDays = Math.ceil(
          (new Date(row.probationEndDate).getTime() - today.getTime()) /
          (1000 * 60 * 60 * 24),
        );
        const derivedStatus =
          diffDays < 0 ? "Expired" : diffDays <= 30 ? "Ending Soon" : "Active";
        return derivedStatus === params.status;
      });
    }

    filteredRows.sort(
      (a: any, b: any) =>
        new Date(b.probationStartDate).getTime() -
        new Date(a.probationStartDate).getTime(),
    );

    const total = filteredRows.length;
    const page = params?.page && params.page > 0 ? params.page : 1;
    const limit = params?.limit && params.limit > 0 ? params.limit : 10;
    const totalPages = total > 0 ? Math.ceil(total / limit) : 1;
    const start = (page - 1) * limit;
    const items = filteredRows.slice(start, start + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages,
      departments,
    };
  }

  // ============================= REPORTS =============================
  async getTotalEmployeesReport(
    userId: string,
    filters?: { divisionCode?: string; subDivisionCode?: string },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes } = this.resolveReportScope(lobCodes, filters);

    let employees = await this.hrbpdataRepo.getEmployeesByDivision(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : lobCodes,
    );

    if (filters?.divisionCode) {
      employees = employees.filter((e: any) => e.divisionCode === filters.divisionCode);
    }
    if (filters?.subDivisionCode) {
      employees = employees.filter(
        (e: any) => e.subdivisionCode === filters.subDivisionCode,
      );
    }

    return employees.map((emp: any, idx: number) => ({
      itemNo: idx + 1,
      employeeNo: emp.employeeNo,
      fullName: emp.fullName,
      employmentStatus: emp.employmentStatus,
      groupDateOfJoin: emp.groupDateOfJoin ?? emp.commencementDate ?? null,
      designation: emp.designation?.title ?? null,
      employmentLevel: emp.designation?.level ?? null,
    }));
  }

  async getDivisionEmployeesReport(
    userId: string,
    filters?: { divisionCode?: string; subDivisionCode?: string },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes } = this.resolveReportScope(lobCodes, filters);

    let employees = await this.hrbpdataRepo.getEmployeesByDivision(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : lobCodes,
    );

    if (filters?.divisionCode) {
      employees = employees.filter((e: any) => e.divisionCode === filters.divisionCode);
    }
    if (filters?.subDivisionCode) {
      employees = employees.filter(
        (e: any) => e.subdivisionCode === filters.subDivisionCode,
      );
    }

    return employees.map((emp: any, idx: number) => ({
      division: emp.divisionCode,
      itemNo: idx + 1,
      employeeNo: emp.employeeNo,
      fullName: emp.fullName,
      employmentStatus: emp.employmentStatus,
      groupDateOfJoin: emp.groupDateOfJoin ?? emp.commencementDate ?? null,
      designation: emp.designation?.title ?? null,
    }));
  }

  async getTotalVisaStampedReport(
    userId: string,
    range?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      range,
    );

    const fromDate = range?.from ? new Date(range.from) : undefined;
    const toDate = range?.to ? new Date(range.to) : undefined;

    const safeFrom =
      fromDate && !Number.isNaN(fromDate.getTime()) ? fromDate : undefined;
    const safeTo =
      toDate && !Number.isNaN(toDate.getTime()) ? toDate : undefined;

    let rows = await this.hrbpdataRepo.getVisaStampedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      safeFrom,
      safeTo,
    );

    if (divisionCode) {
      rows = rows.filter((r: any) => r.division === divisionCode);
    }

    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      visaStampedDate: r.residenceVisaIssuedDate,
    }));
  }

  async getDivisionVisaStampedReport(
    userId: string,
    range?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      range,
    );
    let rows = await this.hrbpdataRepo.getVisaStampedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      range?.from ? new Date(range.from) : undefined,
      range?.to ? new Date(range.to) : undefined,
    );
    if (divisionCode) {
      rows = rows.filter((r: any) => r.division === divisionCode);
    }
    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      division: r.division,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      visaStampedDate: r.residenceVisaIssuedDate,
      employeeType: r.isExpat ? "EXPAT" : "LOCAL",
    }));
  }

  async getTotalLandingEndorsementIssuedReport(
    userId: string,
    range?: {
      from?: string;
      to?: string;
      status?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      range,
    );

    let rows = await this.hrbpdataRepo.getLandingEndorsementIssuedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      range?.from ? new Date(range.from) : undefined,
      range?.to ? new Date(range.to) : undefined,
      range?.status,
    );

    if (divisionCode) {
      rows = rows.filter((r: any) => r.division === divisionCode);
    }

    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      landingEndorsementIssuedDate: r.landingEndorsementIssuedDate,
      employmentStatus: r.employmentStatus,
    }));
  }

  async getDivisionLandingEndorsementIssuedReport(
    userId: string,
    range?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      range,
    );

    let rows = await this.hrbpdataRepo.getLandingEndorsementIssuedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      range?.from ? new Date(range.from) : undefined,
      range?.to ? new Date(range.to) : undefined,
    );

    if (divisionCode) {
      rows = rows.filter((r: any) => r.division === divisionCode);
    }

    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      division: r.division,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      landingEndorsementIssuedDate: r.landingEndorsementIssuedDate,
    }));
  }

  async getTotalApprovedEmployeesReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      employmentStatus?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );

    let rows = await this.hrbpdataRepo.getApprovedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      params?.from ? new Date(params.from) : undefined,
      params?.to ? new Date(params.to) : undefined,
      params?.employmentStatus,
    );

    if (divisionCode) {
      const employees = await this.hrbpdataRepo.getEmployeesByDivision(
        productCodes,
        lobCodes,
      );
      const allowedEmpNos = new Set(
        employees
          .filter((e: any) => e.divisionCode === divisionCode)
          .map((e: any) => e.employeeNo),
      );
      rows = rows.filter((r: any) => allowedEmpNos.has(r.employeeNo));
    }

    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      confirmedOrProbation: r.employmentStatus,
      statusOfEmployee: r.activeCarder ? "ACTIVE" : "INACTIVE",
      approvedDate: r.updatedAt,
    }));
  }

  async getDivisionApprovedEmployeesReport(
    userId: string,
    params?: {
      divisionCode?: string;
      subDivisionCode?: string;
      employmentStatus?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes } = this.resolveReportScope(lobCodes, params);
    const raw = await this.hrbpdataRepo.getApprovedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      undefined,
      undefined,
      params?.employmentStatus,
    );
    let scoped = raw;
    if (params?.divisionCode || params?.subDivisionCode) {
      const employees = await this.hrbpdataRepo.getEmployeesByDivision(
        productCodes,
        lobCodes,
      );
      const allowedEmpNos = new Set(
        employees
          .filter((e: any) => {
            if (params?.divisionCode && e.divisionCode !== params.divisionCode) {
              return false;
            }
            if (
              params?.subDivisionCode &&
              e.subdivisionCode !== params.subDivisionCode
            ) {
              return false;
            }
            return true;
          })
          .map((e: any) => e.employeeNo),
      );
      scoped = raw.filter((r: any) => allowedEmpNos.has(r.employeeNo));
    }
    return scoped.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      division: params?.divisionCode ?? "-",
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      confirmedOrProbation: r.employmentStatus,
      statusOfEmployee: r.activeCarder ? "ACTIVE" : "INACTIVE",
    }));
  }

  async getMonthWiseVisaStampedReport(
    userId: string,
    month?: string,
    scope?: { divisionCode?: string; subDivisionCode?: string },
  ) {
    const { start, end } = this.getMonthRange(month);
    const rows = await this.getTotalVisaStampedReport(userId, {
      from: start.toISOString(),
      to: end.toISOString(),
      divisionCode: scope?.divisionCode,
      subDivisionCode: scope?.subDivisionCode,
    });
    return rows.map((r: any) => ({
      visaStampedDate: r.visaStampedDate,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
    }));
  }

  async getTotalLandingEndorsementExpiredReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    const issued = await this.hrbpdataRepo.getAllIssuedLandingEndorsements(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
    );
    const fromDate = params?.from ? new Date(params.from) : undefined;
    const toDate = params?.to ? new Date(params.to) : undefined;
    const rows = issued
      .filter((r: any) => !divisionCode || r.employee.divisionCode === divisionCode)
      .map((r: any) => {
        const expiry = new Date(r.landingEndorsementIssuedDate);
        expiry.setDate(expiry.getDate() + 30);
        return {
          employeeNo: r.employee.employeeNo,
          fullName: r.employee.fullName,
          landingEndorsementExpiryDate: expiry,
          employmentStatus: r.employee.employmentStatus,
        };
      })
      .filter((r: any) => {
        if (fromDate && r.landingEndorsementExpiryDate < fromDate) return false;
        if (toDate && r.landingEndorsementExpiryDate > toDate) return false;
        return r.landingEndorsementExpiryDate < new Date();
      });

    return rows.map((r: any, idx: number) => ({ itemNo: idx + 1, ...r }));
  }

  async getMonthWiseLandingEndorsementExpiredReport(
    userId: string,
    month?: string,
    scope?: { divisionCode?: string; subDivisionCode?: string },
  ) {
    const { start, end } = this.getMonthRange(month);
    const rows = await this.getTotalLandingEndorsementExpiredReport(userId, {
      from: start.toISOString(),
      to: end.toISOString(),
      divisionCode: scope?.divisionCode,
      subDivisionCode: scope?.subDivisionCode,
    });
    return rows.map((r: any) => ({
      landingEndorsementExpiryDate: r.landingEndorsementExpiryDate,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
    }));
  }

  async getLandingEndorsementReissuedReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      status?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpdataRepo.getLandingEndorsementReissuedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      params?.from ? new Date(params.from) : undefined,
      params?.to ? new Date(params.to) : undefined,
      params?.status,
    );

    if (divisionCode) {
      rows = rows.filter((r: any) => r.division === divisionCode);
    }

    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      landingEndorsementReissuedDate: r.landingEndorsementReissuedDate,
      employmentStatus: r.employmentStatus,
    }));
  }

  async getDivisionLandingEndorsementReissuedReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpdataRepo.getLandingEndorsementReissuedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      params?.from ? new Date(params.from) : undefined,
      params?.to ? new Date(params.to) : undefined,
    );
    if (divisionCode) {
      rows = rows.filter((r: any) => r.division === divisionCode);
    }
    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      division: r.division,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      landingEndorsementReissuedDate: r.landingEndorsementReissuedDate,
    }));
  }

  async getDivisionOfferLetterIssuedReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      joinedStatus?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const fromDate = params?.from ? new Date(params.from) : undefined;
    const toDate = params?.to ? new Date(params.to) : undefined;

    const docs = await prisma.candidateDocument.findMany({
      where: {
        visaImmigrationId: null,
        documentType: {
          in: [
            DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
            DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
          ],
        },
        ...(fromDate || toDate
          ? {
            uploadedAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
          : {}),
        candidate: {
          divisionCode: { in: productCodes },
          isDeleted: false,
        },
      },
      orderBy: { uploadedAt: "desc" },
      select: {
        candidateId: true,
        uploadedAt: true,
        candidate: {
          select: {
            divisionCode: true,
            subdivisionCode: true,
            employeeNo: true,
            fullName: true,
            isExpat: true,
            divisionErMarkJoined: true,
          },
        },
      },
    });

    const byCandidateId = new Map<
      string,
      {
        division: string;
        subdivisionCode: string | null;
        employeeNo: string | null;
        fullName: string;
        isExpat: boolean;
        issuedAt: Date;
        divisionErMarkJoined: boolean;
      }
    >();

    for (const doc of docs) {
      if (!doc.candidateId) continue;
      if (byCandidateId.has(doc.candidateId)) continue; // already have latest (ordered desc)
      if (!doc.candidate) continue;
      if (!doc.uploadedAt) continue;
      byCandidateId.set(doc.candidateId, {
        division: doc.candidate.divisionCode,
        subdivisionCode: doc.candidate.subdivisionCode ?? null,
        employeeNo: doc.candidate.employeeNo,
        fullName: doc.candidate.fullName,
        isExpat: doc.candidate.isExpat,
        issuedAt: doc.uploadedAt,
        divisionErMarkJoined: doc.candidate.divisionErMarkJoined,
      });
    }

    let rows = Array.from(byCandidateId.values());

    // Ensure HRBP/HRBP-Head sees only assigned subdivisions.
    // Some expat candidates may have null `candidate.subdivisionCode`, so we also
    // filter using `employee.subdivisionCode` when employeeNo is present.
    if (lobCodes.length) {
      const employeeNos = rows.map((r) => r.employeeNo).filter(Boolean) as string[];
      const employees = employeeNos.length
        ? await prisma.employee.findMany({
          where: { employeeNo: { in: employeeNos }, isDeleted: false },
          select: { employeeNo: true, subdivisionCode: true },
        })
        : [];

      const allowedEmpNos = new Set(
        employees
          .filter((e) => e.subdivisionCode && lobCodes.includes(e.subdivisionCode))
          .map((e) => e.employeeNo),
      );

      rows = rows.filter((r) => {
        if (r.subdivisionCode && lobCodes.includes(r.subdivisionCode)) return true;
        if (r.employeeNo && allowedEmpNos.has(r.employeeNo)) return true;
        return false;
      });
    }

    rows.sort(
      (a, b) => (b.issuedAt?.getTime?.() ?? 0) - (a.issuedAt?.getTime?.() ?? 0),
    );

    if (params?.divisionCode) {
      rows = rows.filter((r) => r.division === params.divisionCode);
    }
    if (params?.subDivisionCode) {
      rows = rows.filter((r) => r.subdivisionCode === params.subDivisionCode);
    }
    if (params?.joinedStatus) {
      const wantJoined = params.joinedStatus.toLowerCase() === "joined";
      rows = rows.filter((r) => r.divisionErMarkJoined === wantJoined);
    }

    return rows.map((r: any, idx: number) => ({
      itemNo: idx + 1,
      division: r.division,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      offerLetterIssuedDate: r.issuedAt ? r.issuedAt.toISOString() : null,
      candidateType: r.isExpat ? "EXPAT" : "LOCAL",
      joinedStatus: r.divisionErMarkJoined ? "Joined" : "Not Joined",
    }));
  }

  async getDivisionOfferLetterAcceptedReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
    },
  ) {
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const candidates = await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
      },
      select: {
        id: true,
        divisionCode: true,
        subdivisionCode: true,
        employeeNo: true,
        fullName: true,
        isExpat: true,
      },
    });

    if (!candidates.length) return [];

    const fromDate = params?.from ? new Date(params.from) : undefined;
    const toDate = params?.to ? new Date(params.to) : undefined;

    const candidateIds = candidates.map((c) => c.id);

    const txs = await prisma.approvalTransaction.findMany({
      where: {
        role: Role.CANDIDATE,
        action: ApprovalAction.APPROVED,
        formId: { in: candidateIds },
        ...(fromDate || toDate
          ? {
            actedAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
          : {}),
      },
      orderBy: { actedAt: "desc" },
      select: { formId: true, actedAt: true },
    });

    const latestByFormId = new Map<string, Date>();
    for (const tx of txs) {
      if (!latestByFormId.has(tx.formId)) {
        latestByFormId.set(tx.formId, tx.actedAt);
      }
    }

    const candidateById = new Map(candidates.map((c) => [c.id, c]));
    let rows: Array<{
      division: string;
      subdivisionCode: string | null;
      employeeNo: string | null;
      fullName: string;
      isExpat: boolean;
      acceptedAt: Date;
    }> = [];

    for (const [formId, actedAt] of latestByFormId.entries()) {
      const c = candidateById.get(formId);
      if (!c) continue;
      rows.push({
        division: c.divisionCode,
        subdivisionCode: c.subdivisionCode ?? null,
        employeeNo: c.employeeNo,
        fullName: c.fullName,
        isExpat: c.isExpat,
        acceptedAt: actedAt,
      });
    }

    if (lobCodes.length) {
      const employeeNos = rows.map((r) => r.employeeNo).filter(Boolean) as string[];
      const employees = employeeNos.length
        ? await prisma.employee.findMany({
          where: { employeeNo: { in: employeeNos }, isDeleted: false },
          select: { employeeNo: true, subdivisionCode: true },
        })
        : [];

      const allowedEmpNos = new Set(
        employees
          .filter((e) => e.subdivisionCode && lobCodes.includes(e.subdivisionCode))
          .map((e) => e.employeeNo),
      );

      rows = rows.filter((r) => {
        if (r.subdivisionCode && lobCodes.includes(r.subdivisionCode)) return true;
        if (r.employeeNo && allowedEmpNos.has(r.employeeNo)) return true;
        return false;
      });
    }

    rows.sort((a, b) => b.acceptedAt.getTime() - a.acceptedAt.getTime());

    if (params?.divisionCode) {
      rows = rows.filter((r) => r.division === params.divisionCode);
    }
    if (params?.subDivisionCode) {
      rows = rows.filter((r) => r.subdivisionCode === params.subDivisionCode);
    }

    return rows.map((r, idx) => ({
      itemNo: idx + 1,
      division: r.division,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      offerLetterAcceptedDate: r.acceptedAt ? r.acceptedAt.toISOString() : null,
      candidateType: r.isExpat ? "EXPAT" : "LOCAL",
    }));
  }

  async getAuditLogTurnaroundReport(
    userId: string,
    params?: {
      division?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      task?: string;
      submittedFrom?: string;
      submittedTo?: string;
      completedFrom?: string;
      completedTo?: string;
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode: divisionCodeFilter } =
      this.resolveReportScope(lobCodes, params);

    // Candidate form timeline is stored in onboardingForm + approvalTransaction.
    // To scope "employee wise audit", we only include candidates within the
    // HRBP user's allowed division/subdivision codes.
    const candidates = await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: scopedLobCodes.length ? scopedLobCodes : lobCodes },
      },
      select: {
        id: true,
        fullName: true,
        employeeNo: true,
        activeCarder: true,
        divisionCode: true,
        subdivisionCode: true,
      },
    });

    if (candidates.length === 0) return [];

    const employeeNos = candidates
      .filter((c) => c.activeCarder && c.employeeNo)
      .map((c) => c.employeeNo!) as string[];

    const employees = employeeNos.length
      ? await prisma.employee.findMany({
        where: { employeeNo: { in: employeeNos }, isDeleted: false },
        select: {
          employeeNo: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
        },
      })
      : [];

    const employeeMap = new Map(
      employees.map((e) => [e.employeeNo as string, e]),
    );

    const formIds = candidates.map((c) => c.id);
    const forms = await this.workflowRepo.getFormsWithFullHistoryByIds(formIds);

    const candidateMap = new Map(candidates.map((c) => [c.id, c]));

    const taskMatch = params?.task ? params.task.toLowerCase() : null;
    const divisionMatch = params?.division ? params.division.toLowerCase() : null;
    const submittedFrom = params?.submittedFrom ? new Date(params.submittedFrom) : null;
    const submittedTo = params?.submittedTo ? new Date(params.submittedTo) : null;
    const completedFrom = params?.completedFrom ? new Date(params.completedFrom) : null;
    const completedTo = params?.completedTo ? new Date(params.completedTo) : null;

    type StageRow = {
      employeeNo: string;
      employeeName: string;
      division: string;
      taskProcess: string;
      stageRole: string;
      rowTimestamp: string;
      submittedDate: string;
      completionDate: string;
      turnaroundHours: number;
      workedBy: string;
      nextStageRole: string | null;
      nextStageName: string | null;
    };

    const stageRows: StageRow[] = [];

    for (const form of forms) {
      const candidate = candidateMap.get(form.id);
      if (!candidate) continue;

      const employee = candidate.activeCarder
        ? employeeMap.get(candidate.employeeNo ?? "")
        : undefined;

      const displayName = employee?.fullName ?? candidate.fullName;
      const division = employee?.divisionCode ?? candidate.divisionCode;
      const employeeNo = employee?.employeeNo ?? candidate.employeeNo;

      const taskProcess =
        (form.workflow?.name as string | undefined) ??
        (form.workflow?.code as string | undefined) ??
        "-";

      if (divisionCodeFilter && division !== divisionCodeFilter) {
        continue;
      }
      if (divisionMatch && !division?.toLowerCase().includes(divisionMatch)) {
        continue;
      }
      if (taskMatch && !taskProcess.toLowerCase().includes(taskMatch)) {
        continue;
      }

      const transactions = (form.transactions ?? []).slice().sort((a, b) => a.actedAt.getTime() - b.actedAt.getTime());
      if (transactions.length === 0) continue;

      const stepOrders = Array.from(new Set(transactions.map((t: any) => t.stepOrder))).sort((a, b) => a - b);

      // Build stage timeline rows (one row per candidate per stepOrder).
      for (let i = 0; i < stepOrders.length; i++) {
        const stepOrder = stepOrders[i];
        const stepTxs = transactions.filter((t: any) => t.stepOrder === stepOrder);
        if (stepTxs.length === 0) continue;

        const submitted = stepTxs[0].actedAt as Date;
        const approvedTxs = stepTxs.filter((t: any) => t.action === "APPROVED");
        const completionTx =
          approvedTxs.length > 0 ? approvedTxs[approvedTxs.length - 1] : stepTxs[stepTxs.length - 1];
        const completed = completionTx.actedAt as Date;

        const tatHours = Math.max(
          0,
          (completed.getTime() - submitted.getTime()) / (1000 * 60 * 60),
        );

        const workedBy =
          completionTx.user?.name ??
          completionTx.user?.email ??
          completionTx.actedBy ??
          "-";

        const stageRole =
          stepTxs[0].role ??
          completionTx.role ??
          "-";

        // Next stage duration (based on next stepOrder completion/submission)
        let nextStageRole: string | null = null;
        let nextStageName: string | null = null;
        if (i + 1 < stepOrders.length) {
          const nextStepOrder = stepOrders[i + 1];
          const nextStepTxs = transactions.filter(
            (t: any) => t.stepOrder === nextStepOrder,
          );
          if (nextStepTxs.length > 0) {
            nextStageRole = nextStepTxs[0].role ?? null;
            nextStageName =
              nextStageRole
                ? `Step ${nextStepOrder} - ${nextStageRole}`
                : `Step ${nextStepOrder}`;
            const nextSubmitted = nextStepTxs[0].actedAt as Date;
            const nextApprovedTxs = nextStepTxs.filter(
              (t: any) => t.action === "APPROVED",
            );
            const nextCompletionTx =
              nextApprovedTxs.length > 0
                ? nextApprovedTxs[nextApprovedTxs.length - 1]
                : nextStepTxs[nextStepTxs.length - 1];
            const nextCompleted = nextCompletionTx.actedAt as Date;
            const nextTatHours = Math.max(
              0,
              (nextCompleted.getTime() - nextSubmitted.getTime()) /
              (1000 * 60 * 60),
            );
            void nextTatHours; // duration not shown in this report view
          }
        }

        // Apply stage-level filters
        if (submittedFrom && submitted < submittedFrom) continue;
        if (submittedTo && submitted > submittedTo) continue;
        if (completedFrom && completed < completedFrom) continue;
        if (completedTo && completed > completedTo) continue;

        stageRows.push({
          employeeNo: employeeNo ?? "-",
          employeeName: displayName,
          division,
          taskProcess,
          stageRole,
          rowTimestamp: completed.toISOString(),
          submittedDate: submitted.toISOString(),
          completionDate: completed.toISOString(),
          turnaroundHours: Number(tatHours.toFixed(2)),
          workedBy: String(workedBy),
          nextStageRole,
          nextStageName,
        });
      }
    }

    // Deterministic ordering for stable Excel/PDF
    stageRows.sort((a, b) => {
      // Latest rows first (most recent completion/timestamp on top)
      const aTs = a.rowTimestamp ? new Date(a.rowTimestamp).getTime() : 0;
      const bTs = b.rowTimestamp ? new Date(b.rowTimestamp).getTime() : 0;
      const byTimestamp = bTs - aTs;
      if (byTimestamp !== 0) return byTimestamp;

      // Tie-breakers for deterministic order
      const byDivision = String(a.division ?? "").localeCompare(String(b.division ?? ""));
      if (byDivision !== 0) return byDivision;
      const byEmployeeNo = String(a.employeeNo ?? "").localeCompare(String(b.employeeNo ?? ""));
      if (byEmployeeNo !== 0) return byEmployeeNo;
      const byEmployeeName = String(a.employeeName ?? "").localeCompare(String(b.employeeName ?? ""));
      if (byEmployeeName !== 0) return byEmployeeName;
      return String(a.submittedDate).localeCompare(String(b.submittedDate));
    });

    return stageRows.map((r, idx) => ({
      itemNo: idx + 1,
      ...r,
    }));
  }

  async getGenderWiseReport(
    userId: string,
    params?: {
      divisionCode?: string;
      subDivisionCode?: string;
      gender?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let employees = await this.hrbpdataRepo.getEmployeesWithDemographics(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
    );
    if (divisionCode) {
      employees = employees.filter((e) => e.divisionCode === divisionCode);
    }
    if (params?.gender) {
      employees = employees.filter(
        (e) => e.gender.toUpperCase() === params.gender!.toUpperCase(),
      );
    }
    return employees.map((e, idx) => ({
      itemNo: idx + 1,
      division: e.divisionCode,
      employeeNo: e.employeeNo,
      fullName: e.fullName,
      gender: e.gender,
      employmentStatus: e.employmentStatus,
    }));
  }

  async getNationalityWiseReport(
    userId: string,
    params?: {
      divisionCode?: string;
      subDivisionCode?: string;
      nationality?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let employees = await this.hrbpdataRepo.getEmployeesWithDemographics(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
    );
    if (divisionCode) {
      employees = employees.filter((e) => e.divisionCode === divisionCode);
    }
    if (params?.nationality) {
      employees = employees.filter(
        (e) =>
          e.nationality.toLowerCase() === params.nationality!.toLowerCase(),
      );
    }
    return employees.map((e, idx) => ({
      itemNo: idx + 1,
      division: e.divisionCode,
      employeeNo: e.employeeNo,
      fullName: e.fullName,
      nationality: e.nationality,
      employmentStatus: e.employmentStatus,
    }));
  }

  async getAgeWiseReport(
    userId: string,
    params?: {
      divisionCode?: string;
      subDivisionCode?: string;
      minAge?: string;
      maxAge?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let employees = await this.hrbpdataRepo.getEmployeesWithDemographics(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
    );
    if (divisionCode) {
      employees = employees.filter((e) => e.divisionCode === divisionCode);
    }
    const now = new Date();
    const calculateAge = (dob: Date) => {
      let age = now.getFullYear() - dob.getFullYear();
      const hasHadBirthdayThisYear =
        now.getMonth() > dob.getMonth() ||
        (now.getMonth() === dob.getMonth() && now.getDate() >= dob.getDate());
      if (!hasHadBirthdayThisYear) age -= 1;
      return age;
    };
    const minAge = params?.minAge ? Number(params.minAge) : undefined;
    const maxAge = params?.maxAge ? Number(params.maxAge) : undefined;
    let rows = employees.map((e) => ({
      division: e.divisionCode,
      employeeNo: e.employeeNo,
      fullName: e.fullName,
      dateOfBirth: e.dateOfBirth,
      age: e.dateOfBirth ? calculateAge(e.dateOfBirth) : null,
    }));
    if (minAge !== undefined && !Number.isNaN(minAge)) {
      rows = rows.filter((r) => r.age !== null && r.age >= minAge);
    }
    if (maxAge !== undefined && !Number.isNaN(maxAge)) {
      rows = rows.filter((r) => r.age !== null && r.age <= maxAge);
    }
    return rows.map((r, idx) => ({
      itemNo: idx + 1,
      division: r.division,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      dateOfBirth: r.dateOfBirth ? r.dateOfBirth.toISOString() : null,
      age: r.age,
    }));
  }

  async getResignationWiseReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      status?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpdataRepo.getResignationsByDivision(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      params?.from ? new Date(params.from) : undefined,
      params?.to ? new Date(params.to) : undefined,
    );
    if (divisionCode) {
      rows = rows.filter((r) => r.employee.divisionCode === divisionCode);
    }
    if (params?.status) {
      rows = rows.filter(
        (r) => r.status.toUpperCase() === params.status!.toUpperCase(),
      );
    }
    return rows.map((r, idx) => ({
      itemNo: idx + 1,
      division: r.employee.divisionCode,
      employeeNo: r.employee.employeeNo,
      fullName: r.employee.fullName,
      reason: r.reason,
      status: r.status,
      proposedLwd: r.proposedLwd ? r.proposedLwd.toISOString() : null,
      confirmedLwd: r.confirmedLwd ? r.confirmedLwd.toISOString() : null,
      effectiveDate: r.effectiveDate ? r.effectiveDate.toISOString() : null,
    }));
  }

  private static CONTRACT_TYPE_LABELS: Record<string, string> = {
    [DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT]: "General Employment Contract",
    [DOCUMENT_TYPES.CENTRAL_TEAM_CONTRACT]: "Central Team Contract",
    [DOCUMENT_TYPES.CONTRACT_ACKNOWLEDGEMENT]: "Contract Acknowledgement",
  };

  async getContractIssuedReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      contractType?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    const docs = await this.hrbpdataRepo.getContractDocumentsByDivision(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      params?.from ? new Date(params.from) : undefined,
      params?.to ? new Date(params.to) : undefined,
    );

    const latestByEmployeeAndType = new Map<string, (typeof docs)[number]>();
    for (const doc of docs) {
      const key = `${doc.employeeId}::${doc.documentType}`;
      if (!latestByEmployeeAndType.has(key)) {
        latestByEmployeeAndType.set(key, doc); // docs already ordered desc by uploadedAt
      }
    }

    let rows = Array.from(latestByEmployeeAndType.values());
    if (divisionCode) {
      rows = rows.filter((r) => r.employee.divisionCode === divisionCode);
    }
    if (params?.contractType) {
      rows = rows.filter(
        (r) =>
          (HrbpService.CONTRACT_TYPE_LABELS[r.documentType] ?? r.documentType) ===
          params.contractType,
      );
    }

    return rows.map((r, idx) => ({
      itemNo: idx + 1,
      division: r.employee.divisionCode,
      employeeNo: r.employee.employeeNo,
      fullName: r.employee.fullName,
      contractType:
        HrbpService.CONTRACT_TYPE_LABELS[r.documentType] ?? r.documentType,
      contractIssuedDate: r.uploadedAt ? r.uploadedAt.toISOString() : null,
    }));
  }

  async getContractRenewalIssuedReport(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      recommendedAction?: string;
    },
  ) {
    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpdataRepo.getContractRenewalsByDivision(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      params?.from ? new Date(params.from) : undefined,
      params?.to ? new Date(params.to) : undefined,
    );
    if (divisionCode) {
      rows = rows.filter((r) => r.employee.divisionCode === divisionCode);
    }
    if (params?.recommendedAction) {
      rows = rows.filter(
        (r) =>
          r.recommendedAction.toUpperCase() ===
          params.recommendedAction!.toUpperCase(),
      );
    }
    return rows.map((r, idx) => ({
      itemNo: idx + 1,
      division: r.employee.divisionCode,
      employeeNo: r.employee.employeeNo,
      fullName: r.employee.fullName,
      status: r.status,
      recommendedAction: r.recommendedAction,
      isExpatVisaRenewalRequired: r.isExpatVisaRenewalRequired,
      renewalIssuedDate: r.finalDivisionApprovedAt
        ? r.finalDivisionApprovedAt.toISOString()
        : null,
    }));
  }

  async getReportsSummary(
    userId: string,
    params?: {
      from?: string;
      to?: string;
      month?: string;
    },
  ) {
    const now = new Date();
    const toDate = params?.to ? new Date(params.to) : now;
    const fromDate = params?.from
      ? new Date(params.from)
      : new Date(toDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    const month =
      params?.month ??
      `${toDate.getFullYear()}-${String(toDate.getMonth() + 1).padStart(2, "0")}`;

    const from = fromDate.toISOString().slice(0, 10);
    const to = toDate.toISOString().slice(0, 10);

    const [
      total,
      division,
      visa,
      divisionVisa,
      landing,
      divisionLanding,
      approved,
      divisionApproved,
      monthVisa,
      landingExpired,
      monthLandingExpired,
      landingReissued,
      divisionLandingReissued,
      auditTurnaround,
      divisionOfferLetterIssued,
      divisionOfferLetterAccepted,
      genderWise,
      nationalityWise,
      ageWise,
      resignationWise,
      contractIssued,
      contractRenewalIssued,
    ] = await Promise.all([
      this.getTotalEmployeesReport(userId),
      this.getDivisionEmployeesReport(userId),
      this.getTotalVisaStampedReport(userId, { from, to }),
      this.getDivisionVisaStampedReport(userId, { from, to }),
      this.getTotalLandingEndorsementIssuedReport(userId, { from, to }),
      this.getDivisionLandingEndorsementIssuedReport(userId, { from, to }),
      this.getTotalApprovedEmployeesReport(userId),
      this.getDivisionApprovedEmployeesReport(userId),
      this.getMonthWiseVisaStampedReport(userId, month),
      this.getTotalLandingEndorsementExpiredReport(userId, { from, to }),
      this.getMonthWiseLandingEndorsementExpiredReport(userId, month),
      this.getLandingEndorsementReissuedReport(userId, { from, to }),
      this.getDivisionLandingEndorsementReissuedReport(userId, { from, to }),
      this.getAuditLogTurnaroundReport(userId),
      this.getDivisionOfferLetterIssuedReport(userId, { from, to }),
      this.getDivisionOfferLetterAcceptedReport(userId, { from, to }),
      this.getGenderWiseReport(userId),
      this.getNationalityWiseReport(userId),
      this.getAgeWiseReport(userId),
      this.getResignationWiseReport(userId, { from, to }),
      this.getContractIssuedReport(userId, { from, to }),
      this.getContractRenewalIssuedReport(userId, { from, to }),
    ]);

    return {
      total: total.length,
      division: division.length,
      visa: visa.length,
      divisionVisa: divisionVisa.length,
      landing: landing.length,
      divisionLanding: divisionLanding.length,
      approved: approved.length,
      divisionApproved: divisionApproved.length,
      monthVisa: monthVisa.length,
      landingExpired: landingExpired.length,
      monthLandingExpired: monthLandingExpired.length,
      landingReissued: landingReissued.length,
      divisionLandingReissued: divisionLandingReissued.length,
      auditTurnaround: auditTurnaround.length,
      divisionOfferLetterIssued: divisionOfferLetterIssued.length,
      divisionOfferLetterAccepted: divisionOfferLetterAccepted.length,
      genderWise: genderWise.length,
      nationalityWise: nationalityWise.length,
      ageWise: ageWise.length,
      resignationWise: resignationWise.length,
      contractIssued: contractIssued.length,
      contractRenewalIssued: contractRenewalIssued.length,
    };
  }

  async getEmployeeDetails(userId: string, id: string) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    if (!id) {
      throw new ErrorHandler("EMPLOYEE_ID_REQUIRED", 400);
    }

    // Fetch directly from the Employee table. Employees listed in the HRBP
    // employees endpoint are all in the Employee table; some were created
    // directly via the Employee Master Data module without a linked Candidate
    // record, so requiring a Candidate lookup here would incorrectly return
    // "not found" for those employees.
    const employee = await this.hrbpdataRepo.getEmployeeDetails(id);

    if (!employee) {
      throw new ErrorHandler("EMPLOYEE_NOT_FOUND", 400);
    }

    // Subtract 1 day from contractEndDate
    let adjustedContractEndDate = employee.contractEndDate;

    if (adjustedContractEndDate) {
      adjustedContractEndDate = new Date(adjustedContractEndDate);
      adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
    }

    const orgNames = await resolveOrgUnitNames(
      employee.divisionCode,
      employee.subdivisionCode,
    );

    return { ...employee, contractEndDate: adjustedContractEndDate, ...orgNames };
  }

  // =====================================================
  // REJOIN PENDING APPROVALS — candidates pending THIS HRBP's approval
  // (scoped by previousSubdivisionCode, not current subdivision)
  // =====================================================

  async getRejoinPendingApprovals(userId: string, tab: "pending" | "approved" | "rejected" = "pending") {
    const { lobCodes } = await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    // console.log("lobcodes", lobCodes);

    const baseWhere = {
      isRejoin: true,
      OR: [{ isHrbpRequired: true }, { isRehireRestricted: true }],
      previousSubdivisionCode: { in: lobCodes },
    };

    let whereClause: any;
    if (tab === "pending") {
      // currentStepOrder in [500, 1000) means the form is currently sitting at
      // the HRBP virtual step. Virtual steps are always divisionHeadStep + 500
      // (HRBP), + 1000 (Previous Division Head), or + 2000/2001/2002 (reopen
      // chain) — the upper bound keeps this query scoped to HRBP only, since
      // all of those buckets are otherwise >= 500 too.
      whereClause = {
        ...baseWhere,
        currentStepOrder: { gte: REJOIN_HRBP_STEP_OFFSET, lt: REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET },
        status: {
          notIn: [OnboardingStatus.APPROVED, OnboardingStatus.REJECTED, OnboardingStatus.CANCELLED],
        },
      };
    } else {
      // approved / rejected — query ApprovalTransaction directly
      const txAction = tab === "approved" ? ApprovalAction.APPROVED : ApprovalAction.REJECTED;

      const hrbpTxs = await prisma.approvalTransaction.findMany({
        where: {
          role: Role.HRBP,
          action: txAction,
          actedBy: userId,
          form: { isRejoin: true, OR: [{ isHrbpRequired: true }, { isRehireRestricted: true }] },
        },
        orderBy: { actedAt: "desc" },
        select: {
          id: true,
          action: true,
          comment: true,
          actedAt: true,
          form: {
            select: {
              id: true,
              candidateName: true,
              candidateType: true,
              status: true,
              previousSubdivisionCode: true,
              isRejoin: true,
              isHrbpRequired: true,
              isRehireRestricted: true,
            },
          },
        },
      });

      if (!hrbpTxs.length) return [];

      const candidateIds = hrbpTxs.map((tx) => tx.form.id);
      const candidates = await prisma.candidate.findMany({
        where: { id: { in: candidateIds }, isDeleted: false },
        select: { id: true, email: true, contactNumber: true, divisionCode: true, subdivisionCode: true },
      });
      const candidateMap = new Map(candidates.map((c) => [c.id, c]));

      return hrbpTxs.map((tx) => {
        const form = tx.form;
        const candidate = candidateMap.get(form.id);
        return {
          id: form.id,
          candidateId: form.id,
          candidateName: form.candidateName,
          email: candidate?.email ?? null,
          contactNumber: candidate?.contactNumber ?? null,
          divisionCode: candidate?.divisionCode ?? null,
          subDivisionCode: candidate?.subdivisionCode ?? null,
          candidateType: form.candidateType,
          status: form.status,
          previousSubdivisionCode: form.previousSubdivisionCode,
          isRejoin: form.isRejoin,
          isHrbpRequired: form.isHrbpRequired,
          isRehireRestricted: (form as any).isRehireRestricted,
          hrbpAction: tx.action,
          hrbpComment: tx.comment ?? null,
          hrbpActedAt: tx.actedAt,
        };
      });
    }

    // pending tab — query OnboardingForm with some/none transaction filter
    const forms = await prisma.onboardingForm.findMany({
      where: whereClause,
      select: {
        id: true,
        candidateName: true,
        candidateType: true,
        status: true,
        previousSubdivisionCode: true,
        isRejoin: true,
        isHrbpRequired: true,
        isRehireRestricted: true,
        transactions: {
          where: { role: Role.HRBP },
          orderBy: { actedAt: "desc" },
          take: 1,
          select: { action: true, comment: true, actedAt: true },
        },
      },
    });

    // console.log("fomrs", forms);

    if (!forms.length) return [];

    const candidateIds = forms.map((f) => f.id);
    const candidates = await prisma.candidate.findMany({
      where: { id: { in: candidateIds }, isDeleted: false },
      select: { id: true, email: true, contactNumber: true, divisionCode: true, subdivisionCode: true },
    });
    const candidateMap = new Map(candidates.map((c) => [c.id, c]));

    return forms.map((form) => {
      const candidate = candidateMap.get(form.id);
      const lastHrbpTx = form.transactions[0];
      return {
        id: form.id,
        candidateId: form.id,
        candidateName: form.candidateName,
        email: candidate?.email ?? null,
        contactNumber: candidate?.contactNumber ?? null,
        divisionCode: candidate?.divisionCode ?? null,
        subDivisionCode: candidate?.subdivisionCode ?? null,
        candidateType: form.candidateType,
        status: form.status,
        previousSubdivisionCode: form.previousSubdivisionCode,
        isRejoin: form.isRejoin,
        isHrbpRequired: form.isHrbpRequired,
        isRehireRestricted: (form as any).isRehireRestricted,
        hrbpAction: lastHrbpTx?.action ?? null,
        hrbpComment: lastHrbpTx?.comment ?? null,
        hrbpActedAt: lastHrbpTx?.actedAt ?? null,
      };
    });
  }

  // =====================================================
  // REJOIN APPROVAL — called by HRBP of previous subdivision
  // =====================================================

  async approveRejoinCandidate(
    candidateId: string,
    approvedBy: { id: string; role: Role; name: string },
    comment?: string,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepo.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    if (
      !(form as any).isRejoin ||
      (!(form as any).isHrbpRequired && !(form as any).isRehireRestricted)
    ) {
      throw new ErrorHandler("This candidate does not require HRBP rejoin approval", 400);
    }

    // Confirm the HRBP belongs to the previous subdivision
    const { lobCodes } = await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(approvedBy.id);
    const previousSubdivisionCode = (form as any).previousSubdivisionCode;
    if (previousSubdivisionCode && !lobCodes.includes(previousSubdivisionCode)) {
      throw new ErrorHandler("You are not the HRBP of the previous subdivision for this candidate", 403);
    }

    // Confirm there is a PENDING transaction at the current virtual HRBP step
    const pendingTx = form.transactions.find(
      (t) => t.action === "PENDING" && t.role === Role.HRBP,
    );
    if (!pendingTx) throw new ErrorHandler("No pending HRBP approval found for this candidate", 400);

    return this.executeInTransaction(async (tx: Prisma.TransactionClient) => {
      // Approve the HRBP step
      await this.workflowRepo.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder: pendingTx.stepOrder,
          role: Role.HRBP,
          action: "APPROVED",
          actedBy: approvedBy.id,
          comment,
        },
        tx,
      );

      // Activate the rejoin user account now that HRBP has approved
      if (candidate.email) {
        await prisma.user.updateMany({
          where: { email: candidate.email, isDeleted: false },
          data: { isActive: true },
        });
      }

      const divisionHeadStepOrder =
        (form as any).divisionHeadStepOrder ?? pendingTx.stepOrder - 500;

      if ((form as any).isRehireRestricted) {
        // Rehire compliance: HRBP approval doesn't resume the standard
        // workflow yet — it must go to the Previous Division Head next.
        const prevDivisionHeadStep =
          divisionHeadStepOrder + REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET;

        await this.workflowRepo.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: prevDivisionHeadStep,
            role: Role.DIVISION_HEAD,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );
        await this.workflowRepo.updateFormStep(form.id, prevDivisionHeadStep, tx);
        await this.workflowRepo.updateFormStatus(form.id, "IN_PROGRESS", tx);

        await this.appNotificationService.notifyPreviousDivisionHead(
          candidate.fullName,
          candidateId,
          previousSubdivisionCode,
        );

        return {
          success: true,
          message: "Rejoin candidate approved by HRBP — forwarded to Previous Division Head",
        };
      }

      // Resume the normal workflow — get the next step after Division Head
      const nextStep = await this.workflowRepo.getNextStep(form.workflowId, divisionHeadStepOrder, tx);

      if (nextStep) {
        await this.workflowRepo.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );
        await this.workflowRepo.updateFormStep(form.id, nextStep.stepOrder, tx);
        await this.workflowRepo.updateFormStatus(form.id, "IN_PROGRESS", tx);

        await this.appNotificationService.notifyRole(nextStep.role, {
          title: "Rejoin Candidate Awaiting Your Approval",
          message: `${candidate.fullName} rejoining candidate has been approved by HRBP and is pending your approval.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "REJOIN_NEXT_APPROVAL_STEP",
          redirectUrl: PENDING_REDIRECT_BY_ROLE[nextStep.role]?.(candidateId, candidate.fullName),
        });
      } else {
        await this.workflowRepo.updateFormStatus(form.id, "APPROVED", tx);
      }

      return { success: true, message: "Rejoin candidate approved by HRBP" };
    });
  }

  async rejectRejoinCandidate(
    candidateId: string,
    rejectedBy: { id: string; role: Role; name: string },
    comment: string,
  ) {
    if (!comment) throw new ErrorHandler("Comment is required for rejection", 400);

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepo.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    if (
      !(form as any).isRejoin ||
      (!(form as any).isHrbpRequired && !(form as any).isRehireRestricted)
    ) {
      throw new ErrorHandler("This candidate does not require HRBP rejoin approval", 400);
    }

    // Confirm the HRBP belongs to the previous subdivision
    const { lobCodes } = await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(rejectedBy.id);
    const previousSubdivisionCode = (form as any).previousSubdivisionCode;
    if (previousSubdivisionCode && !lobCodes.includes(previousSubdivisionCode)) {
      throw new ErrorHandler("You are not the HRBP of the previous subdivision for this candidate", 403);
    }

    const pendingTx = form.transactions.find(
      (t) => t.action === "PENDING" && t.role === Role.HRBP,
    );
    if (!pendingTx) throw new ErrorHandler("No pending HRBP approval found for this candidate", 400);

    return this.executeInTransaction(async (tx: Prisma.TransactionClient) => {
      // Reject the HRBP step
      await this.workflowRepo.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder: pendingTx.stepOrder,
          role: Role.HRBP,
          action: "REJECTED",
          actedBy: rejectedBy.id,
          comment,
        },
        tx,
      );

      // Mark form as REJECTED — stays visible to central team
      await this.workflowRepo.updateFormStatus(form.id, "REJECTED", tx);

      if ((form as any).isRehireRestricted) {
        // Rehire compliance rejection — notify Current Division Head + Division ER only.
        await this.appNotificationService.notifyRehireRestrictionRejection(
          candidate.fullName,
          candidateId,
          candidate.divisionCode,
          candidate.subdivisionCode ?? undefined,
        );
      } else {
        // Notify Division ER of new subdivision
        await this.appNotificationService.notifyDivisionErRejoinRejected(
          candidate.fullName,
          candidateId,
          candidate.divisionCode,
        );
      }

      return { success: true, message: "Rejoin request rejected by HRBP" };
    });
  }

  async exportEmployeesExcel(
    userId: string,
    params?: {
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      employmentStatus?: string;
      department?: string;
      designation?: string;
      activeCarder?: boolean;
      isExpat?: boolean;
      fromDate?: string;
      toDate?: string;
      dateField?: "commencementDate" | "updatedAt";
      employeeNos?: string[];
      employeeIds?: string[];
    },
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const hasExplicitSelection =
      (params?.employeeIds?.length ?? 0) > 0 ||
      (params?.employeeNos?.length ?? 0) > 0;

    const filters = hasExplicitSelection
      ? {
        employeeIds: params?.employeeIds,
        employeeNos: params?.employeeIds?.length
          ? undefined
          : params?.employeeNos,
      }
      : {
        divisionCode: params?.divisionCode,
        subDivisionCode: params?.subDivisionCode,
        employmentStatus: params?.employmentStatus,
        department: params?.department,
        designation: params?.designation,
        activeCarder: params?.activeCarder,
        isExpat: params?.isExpat,
        search: params?.search,
        fromDate: params?.fromDate,
        toDate: params?.toDate,
        dateField: params?.dateField,
      };

    const employees = await this.hrbpdataRepo.getEmployeesForExport(
      productCodes,
      lobCodes,
      filters,
    );

    const buffer = await generateHrMasterExportExcel(employees, "Employees");
    const dateStr = new Date().toISOString().slice(0, 10);
    return { buffer, filename: `hrbp_employees_${dateStr}.xlsx` };
  }

  async exportJoinedCandidatesExcel(
    userId: string,
    params?: {
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      employmentType?: string;
      candidateType?: string;
      fromDate?: string;
      toDate?: string;
      candidateIds?: string[];
    },
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpdataRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const candidates = await this.hrbpdataRepo.getJoinedCandidatesForExport(
      productCodes,
      lobCodes,
      {
        search: params?.search,
        divisionCode:
          params?.divisionCode && params.divisionCode !== "all"
            ? params.divisionCode
            : undefined,
        subDivisionCode:
          params?.subDivisionCode && params.subDivisionCode !== "all"
            ? params.subDivisionCode
            : undefined,
        employmentType:
          params?.employmentType && params.employmentType !== "all"
            ? params.employmentType
            : undefined,
        candidateType:
          params?.candidateType && params.candidateType !== "all"
            ? params.candidateType
            : undefined,
        fromDate: params?.candidateIds?.length ? undefined : params?.fromDate,
        toDate: params?.candidateIds?.length ? undefined : params?.toDate,
        candidateIds: params?.candidateIds,
      },
    );

    const buffer = await generateHrMasterExportExcel(
      candidates,
      "Division Marked Joined",
    );
    const dateStr = new Date().toISOString().slice(0, 10);
    return { buffer, filename: `division_marked_joined_${dateStr}.xlsx` };
  }

  private async resolveFilteredCandidatesForExport(
    userId: string,
    params?: {
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      candidateType?: "LOCAL" | "EXPAT";
      status?: string;
      commencementDate?: string;
      fromDate?: string;
      toDate?: string;
      stepOrders?: number[];
      currentRole?: string;
      excludeStatus?: string;
      offerLetterStatus?: string;
      onboardingStatus?: string;
      workLocation?: string;
      slaFilter?: string;
      createdFrom?: string;
      createdTo?: string;
      candidateIds?: string[];
    },
  ): Promise<
    Array<{
      id: string;
      status?: string;
      offerStatus?: string;
      offerLetterStatus?: string | null;
      onboardingStatus?: string | null;
    }>
  > {
    if (params?.candidateIds?.length) {
      const list = await this.getAllCandidates(userId, {});
      const statusById = new Map(
        (
          list.items as Array<{
            id: string;
            status?: string;
            currentRole?: string | null;
            currentStepOrder?: number;
            offerLetterStatus?: string | null;
            onboardingStatus?: string | null;
          }>
        ).map((row) => [row.id, row]),
      );

      return params.candidateIds.map((id) => {
        const row = statusById.get(id);
        return {
          id,
          status: row?.status,
          offerStatus: row ? deriveOfferExportStatus(row) : undefined,
          offerLetterStatus: row?.offerLetterStatus ?? null,
          onboardingStatus: row?.onboardingStatus ?? null,
        };
      });
    }

    const list = await this.getAllCandidates(userId, {
      search: params?.search,
      divisionCode: params?.divisionCode,
      subDivisionCode: params?.subDivisionCode,
      candidateType: params?.candidateType,
      status: params?.status,
      commencementDate: params?.commencementDate,
      stepOrders: params?.stepOrders,
      offerLetterStatus: params?.offerLetterStatus,
      onboardingStatus: params?.onboardingStatus,
    });

    let rows = list.items as Array<{
      id: string;
      status?: string;
      currentRole?: string | null;
      currentStepOrder?: number;
      commencementDate?: string | Date | null;
      workLocation?: string | null;
      divisionHeadApprovedAt?: string | Date | null;
      offerLetterStatus?: string | null;
      onboardingStatus?: string | null;
    }>;

    if (params?.commencementDate) {
      rows = rows.filter((r) => {
        if (!r.commencementDate) return false;
        const rowDate = new Date(r.commencementDate).toISOString().split("T")[0];
        const targetDate = new Date(params.commencementDate as string)
          .toISOString()
          .split("T")[0];
        return rowDate === targetDate;
      });
    }

    if (params?.fromDate || params?.toDate) {
      rows = rows.filter((r) =>
        isWithinDateRange(r.commencementDate, params?.fromDate, params?.toDate),
      );
    }

    if (params?.createdFrom || params?.createdTo) {
      rows = rows.filter((r) =>
        isWithinDateRange(r.divisionHeadApprovedAt, params?.createdFrom, params?.createdTo),
      );
    }

    if (params?.excludeStatus) {
      rows = rows.filter((r) => r.status !== params.excludeStatus);
    }

    if (params?.currentRole) {
      rows = rows.filter((r) => r.currentRole === params.currentRole);
    }

    if (params?.workLocation && params.workLocation !== "all") {
      rows = rows.filter((r) => r.workLocation === params.workLocation);
    }

    if (params?.slaFilter && params.slaFilter !== "all") {
      const today = new Date();
      rows = rows.filter((r) => {
        if (!r.commencementDate) return false;
        const start = new Date(r.commencementDate);
        const daysUntilStart = Math.ceil(
          (start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
        );
        if (params.slaFilter === "within") return daysUntilStart > 0;
        if (params.slaFilter === "exceeded") return daysUntilStart <= 0;
        if (params.slaFilter === "urgent") {
          return daysUntilStart >= 0 && daysUntilStart <= 3;
        }
        return true;
      });
    }

    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      offerStatus: deriveOfferExportStatus(r),
      offerLetterStatus: r.offerLetterStatus ?? null,
      onboardingStatus: r.onboardingStatus ?? null,
    }));
  }

  async exportCandidatesExcel(
    userId: string,
    params?: {
      search?: string;
      divisionCode?: string;
      subDivisionCode?: string;
      candidateType?: "LOCAL" | "EXPAT";
      status?: string;
      commencementDate?: string;
      fromDate?: string;
      toDate?: string;
      stepOrders?: number[];
      currentRole?: string;
      excludeStatus?: string;
      offerLetterStatus?: string;
      onboardingStatus?: string;
      splitStatusColumns?: boolean;
      workLocation?: string;
      slaFilter?: string;
      createdFrom?: string;
      createdTo?: string;
      sheetName?: string;
      filenamePrefix?: string;
      employeeNos?: string[];
      candidateIds?: string[];
    },
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    let filteredRows: Array<{
      id: string;
      status?: string;
      offerStatus?: string;
      offerLetterStatus?: string | null;
      onboardingStatus?: string | null;
    }>;
    let candidates;

    if (params?.candidateIds?.length) {
      filteredRows = await this.resolveFilteredCandidatesForExport(userId, {
        candidateIds: params.candidateIds,
      });
      candidates = await this.hrbpdataRepo.getCandidatesForExportByIds(
        params.candidateIds,
      );
    } else if (params?.employeeNos?.length) {
      candidates = await this.hrbpdataRepo.getCandidatesForExportByEmployeeNos(
        params.employeeNos,
      );
      filteredRows = await this.resolveFilteredCandidatesForExport(userId, {
        candidateIds: candidates.map((candidate) => candidate.id),
      });
    } else {
      filteredRows = await this.resolveFilteredCandidatesForExport(
        userId,
        params,
      );
      candidates = await this.hrbpdataRepo.getCandidatesForExportByIds(
        filteredRows.map((row) => row.id),
      );
    }
    const recordsWithStatus = mergeCandidateExportRows(
      candidates,
      filteredRows,
    );

    const buffer = await generateHrMasterExportExcel(
      recordsWithStatus,
      params?.sheetName ?? "Candidates",
      {
        splitStatusColumns: params?.splitStatusColumns,
        omitOfferLetterStatus: params?.candidateType === "EXPAT",
      },
    );
    const dateStr = new Date().toISOString().slice(0, 10);
    const prefix = params?.filenamePrefix ?? "hrbp_candidates";
    return { buffer, filename: `${prefix}_${dateStr}.xlsx` };
  }
}
