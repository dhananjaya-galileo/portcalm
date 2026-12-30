// src/modules/hrbp/services/hrbp.service.ts

import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import {
  ApprovalAction,
  EmploymentType,
} from "../../../../prisma/generated/prisma/enums";

import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { HrbpHeadDataRepository } from "../repositories/hrbpHead.repository";
import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { resolveOrgUnitNames } from "../../../utils/orgUnitNames";
import { HrbpDataRepository } from "../repositories/hrbpData.repository";
import { computeCandidateSummary } from "../../onboarding/utils/candidateSummary.utils";
import { OnboardingStageService } from "../../onboarding/services/onboardingStage.service";
import {
  deriveOfferExportStatus,
  generateHrMasterExportExcel,
  mergeCandidateExportRows,
} from "./hrMasterExport.service";
import { isWithinDateRange } from "../utils/dateRangeFilter.utils";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { nationalityFilterValues } from "../../../utils/nationalityAliases";
import { CandidateService } from "./candidate.service";

export class HrbpHeadService {
  private candidateRepo = new CandidateRepository();
  private workflowRepo = new WorkflowRepository();
  private hrbpHeadRepo = new HrbpHeadDataRepository();
  private hrbpExportRepo = new HrbpDataRepository();
  private candidateService = new CandidateService();
  private onboardingStageService = new OnboardingStageService();

  private getMonthRange(month?: string) {
    const now = new Date();
    const base = month
      ? new Date(`${month}-01T00:00:00.000Z`)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const start = new Date(
      Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1),
    );
    const end = new Date(
      Date.UTC(
        base.getUTCFullYear(),
        base.getUTCMonth() + 1,
        0,
        23,
        59,
        59,
        999,
      ),
    );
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

  async getReview(
    candidateId: string,
    user?: { id: string; role: Role; email: string },
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }
   // Contract end date adjustment: subtract 1 day only for expats
   
  const adjustedContractEndDate = candidate.contractEndDate
    ? new Date(candidate.contractEndDate)
    : null;

  // if (adjustedContractEndDate && candidate.isExpat) {
  //   adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
  // }


  if (adjustedContractEndDate) {
    adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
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
      subdivisionName: subdivision?.lobName ?? "",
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
      summaryScope?: "filtered" | "unfiltered";
      currentRole?: string;
      nationality?: string;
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const onlyIds = params?.onlyIds && new Set(params.onlyIds);
    const candidates = (
      await this.hrbpHeadRepo.getAllCandidatesByDivisionAndSubDevonsCode(
        productCodes,
        lobCodes,
        nationalityFilterValues(params?.nationality),
      )
    ).filter((c) => !onlyIds || onlyIds.has(c.id));
    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        candidates.map((candidate) => candidate.divisionCode),
        candidates.map((candidate) => candidate.subdivisionCode),
      );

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

    const formIds = candidates.map((c) => c.id);

    const forms = await this.workflowRepo.getFormsWithFullHistoryByIds(formIds);

    let rows = forms.map((form) => {
      const currentStep = form.workflow.steps.find(
        (step) => step.stepOrder === form.currentStepOrder,
      );

      // find candidate details
      const candidate = candidates.find((c) => c.id === form.id);

      // transactions are ordered ascending by actedAt — the last match is the most recent approval.
      const divisionHeadApproval = form.transactions
        .filter(
          (t) =>
            t.role === Role.DIVISION_HEAD &&
            t.action === ApprovalAction.APPROVED,
        )
        .pop();

      return {
        id: form.id,
        candidateName: form.candidateName,
        email: candidate?.email ?? null,
        nicOrPassport: candidate?.nicOrPassport ?? null,
        contactNumber: candidate?.contactNumber ?? null,
        employeeNo: candidate?.employeeNo ?? null,
        nationality: candidate?.nationality ?? null,
        divisionCode: candidate?.divisionCode ?? null,
        divisionName: divisionMap[candidate?.divisionCode ?? ""] ?? null,

        subDivisionCode: candidate?.subdivisionCode ?? null,
        subDivisionName:
        subdivisionMap[candidate?.subdivisionCode ?? ""] ?? null,
        candidateType: form.candidateType,
        status: form.status,
        currentStepOrder: form.currentStepOrder,
        currentRole: currentStep?.role ?? null,
        commencementDate: candidate?.commencementDate ?? null,
        workLocation: candidate?.workLocation ?? null,
        divisionHeadApprovedAt: divisionHeadApproval?.actedAt ?? null,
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

    if (params?.status && params.status !== "all") {
      rows = rows.filter((r) => r.status === params.status);
    }
    if (params?.excludeStatus) {
      rows = rows.filter((r) => r.status !== params.excludeStatus);
    }

    // Rows after candidateType + status/excludeStatus (the "fixed floor"
    // filters every request for this page always applies) but before
    // division/subdivision/role/date/search filters — used for "unfiltered"
    // summary counts (totals that shouldn't move as the user tweaks those
    // interactive filters).
    const typeScopedRows = rows;

    if (params?.currentRole && params.currentRole !== "all") {
      rows = rows.filter((r) => r.currentRole === params.currentRole);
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
        const rowDate = new Date(r.commencementDate)
          .toISOString()
          .split("T")[0];
        const targetDate = new Date(params.commencementDate as string)
          .toISOString()
          .split("T")[0];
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
        isWithinDateRange(
          r.divisionHeadApprovedAt,
          params.createdFrom,
          params.createdTo,
        ),
      );
    }

    if (params?.search?.trim()) {
      const term = params.search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.candidateName?.toLowerCase().includes(term) ||
          r.id?.toLowerCase().includes(term) ||
          r.email?.toLowerCase().includes(term) ||
          r.nicOrPassport?.toLowerCase().includes(term) ||
          r.contactNumber?.toLowerCase().includes(term),
      );
    }

    if (params?.stepOrders?.length) {
      const allowedSteps = new Set(params.stepOrders);
      rows = rows.filter((r) => allowedSteps.has(r.currentStepOrder));
    }

    const summary = computeCandidateSummary(
      params?.summaryScope === "unfiltered" ? typeScopedRows : rows,
    );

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
   * Get All Employees (HRBP HEAD Scope)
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
      nationality: emp.nationality ?? null,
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
      nationality?: string;
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const nationalities = nationalityFilterValues(params?.nationality);
    const usePagination =
      params?.page !== undefined || params?.limit !== undefined;

    if (!usePagination) {
      const employees = await this.hrbpHeadRepo.getEmployeesByDivision(
        productCodes,
        lobCodes,
        params?.activeCarder,
        nationalities,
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
      nationalities,
      ids: params?.onlyIds,
    };

    const [{ items, total }, stats, filterOptions] = await Promise.all([
      this.hrbpHeadRepo.getEmployeesByDivisionPaginated(
        productCodes,
        lobCodes,
        page,
        limit,
        filters,
      ),
      this.hrbpHeadRepo.getEmployeeListStats(productCodes, lobCodes, filters),
      params?.includeFilterOptions
        ? this.hrbpHeadRepo.getEmployeeListFilterOptions(productCodes, lobCodes)
        : Promise.resolve(undefined),
    ]);


    const { divisionMap, subdivisionMap } =
  await getDivisionAndSubdivisionNameMaps(
    items.map((emp) => emp.divisionCode),
    items.map((emp) => emp.subdivisionCode),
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

  async getDashboardSummary(userId: string, filters?: { nationality?: string }) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const nationality = filters?.nationality;
    const [candidatesResult, employees] = await Promise.all([
      this.getAllCandidates(userId, nationality ? { nationality } : undefined),
      this.getAllEmployees(userId, nationality ? { nationality } : undefined),
    ]);
    const candidates = candidatesResult.items;

    const totalCandidates = candidates.length;
    const totalEmployees = Array.isArray(employees)
      ? employees.length
      : employees.total;
    const inProgress = candidates.filter(
      (c) => c.status === "IN_PROGRESS",
    ).length;
    const approved = candidates.filter((c) => c.status === "APPROVED").length;
    const pending = candidates.filter((c) => c.status === "PENDING").length;
    const rejected = candidates.filter((c) => c.status === "REJECTED").length;
    const localCandidates = candidates.filter(
      (c) => c.candidateType === "LOCAL",
    ).length;
    const expatCandidates = candidates.filter(
      (c) => c.candidateType === "EXPAT",
    ).length;
    const divisionErTasks = candidates.filter(
      (c) => c.currentRole === "DIVISION_ER",
    ).length;
    const divisionHeadTasks = candidates.filter(
      (c) => c.currentRole === "DIVISION_HEAD",
    ).length;
    const hrbpTasks = candidates.filter((c) => c.currentRole === "HRBP").length;
    const conversionRate =
      totalCandidates > 0
        ? Number(((totalEmployees / totalCandidates) * 100).toFixed(1))
        : 0;

    return {
      totalCandidates,
      totalEmployees,
      inProgress,
      approved,
      completed: totalEmployees,
      pending,
      rejected,
      localCandidates,
      expatCandidates,
      divisionErTasks,
      divisionHeadTasks,
      hrbpTasks,
      conversionRate,
      byStepOrder: {
        0: candidates.filter((c) => c.currentStepOrder === 0).length,
        1: candidates.filter((c) => c.currentStepOrder === 1).length,
        2: candidates.filter((c) => c.currentStepOrder === 2).length,
        3: candidates.filter((c) => c.currentStepOrder === 3).length,
        4: candidates.filter((c) => c.currentStepOrder === 4).length,
        5: candidates.filter((c) => c.currentStepOrder === 5).length,
        6: candidates.filter((c) => c.currentStepOrder === 6).length,
      },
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

    const cycleStart = form.transactions
      .filter((t) => t.stepOrder === 0 && t.action === "APPROVED")
      .sort(
        (a, b) => new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime(),
      )[0];
    const currentCycleTxs = cycleStart
      ? form.transactions.filter(
          (t) => new Date(t.actedAt) >= new Date(cycleStart.actedAt),
        )
      : form.transactions;
    const timeline = currentCycleTxs.map((tx) => ({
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
   * Get Division ER Joined Candidates
   * =====================================================
   */
  async getDivisionErJoinedCandidates(userId: string) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const candidates = await this.hrbpHeadRepo.getJoinedCandidates(
      productCodes,
      lobCodes,
    );

    return candidates.map((emp) => ({
      id: emp.id,
      employeeId: emp.employeeId,
      name: emp.fullName,
      email: emp.email,
      contactNumber: emp.contactNumber,
      designation: emp.designation,
      employmentType: emp.employmentType,
      divisionCode: emp.divisionCode,
      subDivisionCode: emp.subdivisionCode,
      joinedAt: emp.updatedAt,
    }));
  }
  /**
   * =====================================================
   * Get All Contracts
   * =====================================================
   */
  async getAllContracts(userId: string) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const employees = await this.hrbpHeadRepo.getEmployeesWithContracts(
      productCodes,
      lobCodes,
    );

    const today = new Date();

    return employees.map(
      (emp: {
        employmentType: string;
        contractEndDate: string | number | Date;
        employeeId: any;
        fullName: any;
      }) => {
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
          employeeName: emp.fullName,
          contractType: emp.employmentType,
          endDate: emp.contractEndDate,
          status,
        };
      },
    );
  }

  /**
   * =====================================================
   * Get Employees On Probation (HRBP HEAD Scope)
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
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const employees = await this.hrbpHeadRepo.getEmployeesWithProbationDetails(
      productCodes,
      lobCodes,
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
      filteredRows = filteredRows.filter(
        (row: any) =>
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes } = this.resolveReportScope(
      lobCodes,
      filters,
    );

    let employees = await this.hrbpHeadRepo.getEmployeesByDivision(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : lobCodes,
    );

    if (filters?.divisionCode) {
      employees = employees.filter(
        (e: any) => e.divisionCode === filters.divisionCode,
      );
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes } = this.resolveReportScope(
      lobCodes,
      filters,
    );

    let employees = await this.hrbpHeadRepo.getEmployeesByDivision(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : lobCodes,
    );

    if (filters?.divisionCode) {
      employees = employees.filter(
        (e: any) => e.divisionCode === filters.divisionCode,
      );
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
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

    let rows = await this.hrbpHeadRepo.getVisaStampedEmployees(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      range,
    );
    let rows = await this.hrbpHeadRepo.getVisaStampedEmployees(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      range,
    );
    let rows = await this.hrbpHeadRepo.getLandingEndorsementIssuedEmployees(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      range,
    );
    let rows = await this.hrbpHeadRepo.getLandingEndorsementIssuedEmployees(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpHeadRepo.getApprovedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      params?.from ? new Date(params.from) : undefined,
      params?.to ? new Date(params.to) : undefined,
      params?.employmentStatus,
    );

    if (divisionCode) {
      const employees = await this.hrbpHeadRepo.getEmployeesByDivision(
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
    if (!userId) throw new ErrorHandler("USER_ID_REQUIRED", 400);
    const { productCodes, lobCodes } =
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpHeadRepo.getApprovedEmployees(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
      undefined,
      undefined,
      params?.employmentStatus,
    );
    if (params?.divisionCode || params?.subDivisionCode) {
      const employees = await this.hrbpHeadRepo.getEmployeesByDivision(
        productCodes,
        lobCodes,
      );
      const allowedEmpNos = new Set(
        employees
          .filter((e: any) => {
            if (
              params?.divisionCode &&
              e.divisionCode !== params.divisionCode
            ) {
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
      rows = rows.filter((r: any) => allowedEmpNos.has(r.employeeNo));
    }
    return rows.map((r: any, idx: number) => ({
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    const issued = await this.hrbpHeadRepo.getAllIssuedLandingEndorsements(
      productCodes,
      scopedLobCodes.length ? scopedLobCodes : undefined,
    );
    const fromDate = params?.from ? new Date(params.from) : undefined;
    const toDate = params?.to ? new Date(params.to) : undefined;
    const rows = issued
      .filter(
        (r: any) => !divisionCode || r.employee.divisionCode === divisionCode,
      )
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpHeadRepo.getLandingEndorsementReissuedEmployees(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpHeadRepo.getLandingEndorsementReissuedEmployees(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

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
      if (byCandidateId.has(doc.candidateId)) continue; // docs are desc by uploadedAt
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

    // Ensure HRBP-Head sees only assigned subdivisions.
    // Some expat candidates may have null `candidate.subdivisionCode`, so we
    // also match using `employee.subdivisionCode` when employeeNo exists.
    if (lobCodes.length) {
      const employeeNos = rows
        .map((r) => r.employeeNo)
        .filter(Boolean) as string[];
      const employees = employeeNos.length
        ? await prisma.employee.findMany({
            where: { employeeNo: { in: employeeNos }, isDeleted: false },
            select: { employeeNo: true, subdivisionCode: true },
          })
        : [];

      const allowedEmpNos = new Set(
        employees
          .filter(
            (e) => e.subdivisionCode && lobCodes.includes(e.subdivisionCode),
          )
          .map((e) => e.employeeNo),
      );

      rows = rows.filter((r) => {
        if (r.subdivisionCode && lobCodes.includes(r.subdivisionCode))
          return true;
        if (r.employeeNo && allowedEmpNos.has(r.employeeNo)) return true;
        return false;
      });
    }

    rows.sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());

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

    return rows.map((r, idx) => ({
      itemNo: idx + 1,
      division: r.division,
      employeeNo: r.employeeNo,
      fullName: r.fullName,
      offerLetterIssuedDate: r.issuedAt.toISOString(),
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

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
      if (!latestByFormId.has(tx.formId))
        latestByFormId.set(tx.formId, tx.actedAt);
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
      const employeeNos = rows
        .map((r) => r.employeeNo)
        .filter(Boolean) as string[];
      const employees = employeeNos.length
        ? await prisma.employee.findMany({
            where: { employeeNo: { in: employeeNos }, isDeleted: false },
            select: { employeeNo: true, subdivisionCode: true },
          })
        : [];

      const allowedEmpNos = new Set(
        employees
          .filter(
            (e) => e.subdivisionCode && lobCodes.includes(e.subdivisionCode),
          )
          .map((e) => e.employeeNo),
      );

      for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i];
        const ok =
          (r.subdivisionCode && lobCodes.includes(r.subdivisionCode)) ||
          (r.employeeNo && allowedEmpNos.has(r.employeeNo));
        if (!ok) rows.splice(i, 1);
      }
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
      offerLetterAcceptedDate: r.acceptedAt.toISOString(),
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode: divisionCodeFilter } =
      this.resolveReportScope(lobCodes, params);

    const candidates = await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        subdivisionCode: {
          in: scopedLobCodes.length ? scopedLobCodes : lobCodes,
        },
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
    const divisionMatch = params?.division
      ? params.division.toLowerCase()
      : null;
    const submittedFrom = params?.submittedFrom
      ? new Date(params.submittedFrom)
      : null;
    const submittedTo = params?.submittedTo
      ? new Date(params.submittedTo)
      : null;
    const completedFrom = params?.completedFrom
      ? new Date(params.completedFrom)
      : null;
    const completedTo = params?.completedTo
      ? new Date(params.completedTo)
      : null;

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

      const transactions = (form.transactions ?? [])
        .slice()
        .sort((a, b) => a.actedAt.getTime() - b.actedAt.getTime());
      if (transactions.length === 0) continue;

      const stepOrders = Array.from(
        new Set(transactions.map((t: any) => t.stepOrder)),
      ).sort((a, b) => a - b);

      for (let i = 0; i < stepOrders.length; i++) {
        const stepOrder = stepOrders[i];
        const stepTxs = transactions.filter(
          (t: any) => t.stepOrder === stepOrder,
        );
        if (stepTxs.length === 0) continue;

        const submitted = stepTxs[0].actedAt as Date;
        const approvedTxs = stepTxs.filter((t: any) => t.action === "APPROVED");
        const completionTx =
          approvedTxs.length > 0
            ? approvedTxs[approvedTxs.length - 1]
            : stepTxs[stepTxs.length - 1];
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

        const stageRole = stepTxs[0].role ?? completionTx.role ?? "-";

        let nextStageRole: string | null = null;
        let nextStageName: string | null = null;
        if (i + 1 < stepOrders.length) {
          const nextStepOrder = stepOrders[i + 1];
          const nextStepTxs = transactions.filter(
            (t: any) => t.stepOrder === nextStepOrder,
          );
          if (nextStepTxs.length > 0) {
            nextStageRole = nextStepTxs[0].role ?? null;
            nextStageName = nextStageRole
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

    stageRows.sort((a, b) => {
      // Latest rows first (most recent completion/timestamp on top)
      const aTs = a.rowTimestamp ? new Date(a.rowTimestamp).getTime() : 0;
      const bTs = b.rowTimestamp ? new Date(b.rowTimestamp).getTime() : 0;
      const byTimestamp = bTs - aTs;
      if (byTimestamp !== 0) return byTimestamp;

      // Tie-breakers for deterministic order
      const byDivision = String(a.division ?? "").localeCompare(
        String(b.division ?? ""),
      );
      if (byDivision !== 0) return byDivision;
      const byEmployeeNo = String(a.employeeNo ?? "").localeCompare(
        String(b.employeeNo ?? ""),
      );
      if (byEmployeeNo !== 0) return byEmployeeNo;
      const byEmployeeName = String(a.employeeName ?? "").localeCompare(
        String(b.employeeName ?? ""),
      );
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let employees = await this.hrbpExportRepo.getEmployeesWithDemographics(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let employees = await this.hrbpExportRepo.getEmployeesWithDemographics(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let employees = await this.hrbpExportRepo.getEmployeesWithDemographics(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpExportRepo.getResignationsByDivision(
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    const docs = await this.hrbpExportRepo.getContractDocumentsByDivision(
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
          (HrbpHeadService.CONTRACT_TYPE_LABELS[r.documentType] ?? r.documentType) ===
          params.contractType,
      );
    }

    return rows.map((r, idx) => ({
      itemNo: idx + 1,
      division: r.employee.divisionCode,
      employeeNo: r.employee.employeeNo,
      fullName: r.employee.fullName,
      contractType:
        HrbpHeadService.CONTRACT_TYPE_LABELS[r.documentType] ?? r.documentType,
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const { lobCodes: scopedLobCodes, divisionCode } = this.resolveReportScope(
      lobCodes,
      params,
    );
    let rows = await this.hrbpExportRepo.getContractRenewalsByDivision(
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

    

    const employee = await this.hrbpHeadRepo.getEmployeeDetails(id);

    if (!employee) {
      throw new ErrorHandler("EMPLOYEE_NOT_FOUND", 400);
    }
    // Contract end date adjustment: subtract 1 day from the contract end date

const adjustedContractEndDate = employee.contractEndDate
  ? new Date(employee.contractEndDate)
  : null;

  // if (adjustedContractEndDate && employee.isExpat) {
  //   adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
  // }
  if (adjustedContractEndDate) {
    adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
  }

    const orgNames = await resolveOrgUnitNames(
      employee.divisionCode,
      employee.subdivisionCode,
    );

    return { ...employee,  contractEndDate: adjustedContractEndDate, ...orgNames };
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
      await this.hrbpHeadRepo.getDivisionAndSubDivisionCodesByUserId(userId);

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

    const employees = await this.hrbpExportRepo.getEmployeesForExport(
      productCodes,
      lobCodes,
      filters,
    );

    const buffer = await generateHrMasterExportExcel(employees, "Employees");
    const dateStr = new Date().toISOString().slice(0, 10);
    return { buffer, filename: `hrbp_head_employees_${dateStr}.xlsx` };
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
      workLocation?: string;
      slaFilter?: string;
      createdFrom?: string;
      createdTo?: string;
      candidateIds?: string[];
    },
  ): Promise<Array<{ id: string; status?: string; offerStatus?: string }>> {
    if (params?.candidateIds?.length) {
      const list = await this.getAllCandidates(userId, {});
      const statusById = new Map(
        (
          list.items as Array<{
            id: string;
            status?: string;
            currentRole?: string | null;
            currentStepOrder?: number;
          }>
        ).map((row) => [row.id, row]),
      );

      return params.candidateIds.map((id) => {
        const row = statusById.get(id);
        return {
          id,
          status: row?.status,
          offerStatus: row ? deriveOfferExportStatus(row) : undefined,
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
    });

    let rows = list.items as Array<{
      id: string;
      status?: string;
      currentRole?: string | null;
      currentStepOrder?: number;
      commencementDate?: string | Date | null;
      workLocation?: string | null;
      divisionHeadApprovedAt?: string | Date | null;
    }>;

    if (params?.commencementDate) {
      rows = rows.filter((r) => {
        if (!r.commencementDate) return false;
        const rowDate = new Date(r.commencementDate)
          .toISOString()
          .split("T")[0];
        const targetDate = new Date(params.commencementDate as string)
          .toISOString()
          .split("T")[0];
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
        isWithinDateRange(r.divisionHeadApprovedAt, params?.createdFrom, params?.createdTo),
      );
    }

    if (params?.excludeStatus) {
      rows = rows.filter((r) => r.status !== params.excludeStatus);
    }
    if (params?.currentRole) {
      rows = rows.filter((r) => r.currentRole === params.currentRole);
    }
    if (params?.stepOrders?.length) {
      const allowedSteps = new Set(params.stepOrders);
      rows = rows.filter((r) => allowedSteps.has(r.currentStepOrder as number));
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
    }>;
    let candidates;

    if (params?.candidateIds?.length) {
      filteredRows = await this.resolveFilteredCandidatesForExport(userId, {
        candidateIds: params.candidateIds,
      });
      candidates = await this.hrbpExportRepo.getCandidatesForExportByIds(
        params.candidateIds,
      );
    } else if (params?.employeeNos?.length) {
      candidates =
        await this.hrbpExportRepo.getCandidatesForExportByEmployeeNos(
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
      candidates = await this.hrbpExportRepo.getCandidatesForExportByIds(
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
    );
    const dateStr = new Date().toISOString().slice(0, 10);
    const prefix = params?.filenamePrefix ?? "hrbp_head_candidates";
    return { buffer, filename: `${prefix}_${dateStr}.xlsx` };
  }
}
