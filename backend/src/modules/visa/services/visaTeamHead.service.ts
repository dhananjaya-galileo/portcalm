import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import { Role } from "../../../config/roles";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import ExcelJS from "exceljs";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import * as path from "path";
import fs from "fs";
import { existsSync, unlinkSync } from "fs";
import { DepartmentService } from "../../onboarding/services/department.service";
import {
  buildDateParts,
  formatDate,
  formatSalary,
  formatShift,
  getContractPeriodInWords,
  periodLabel,
  probationLabel,
  salaryInWords,
} from "../../../utils/date";
import { DivisionService } from "../../onboarding/services/division.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { DepartmentRepository } from "../../onboarding/repositories/department.repository";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { CandidateService } from "../../onboarding/services/candidate.service";
import { UserSignService } from "../../user/services/userSign.service";
import { UserRepository } from "../../user/repositories/user.repository";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { PcecService } from "./pcec.service";
import { DieRequestService } from "./dieRequest.service";
import { LeWorkOrderService } from "./leWorkorder.service";
import { HcuWorkOrderService } from "./hcuWorkorder.service";
import { formatContractEndDateForExport } from "../utils/exportDate";
import { RvWorkOrderService } from "./rvWorkorder.service";
import { PettyCashService } from "../../pettyCash/services/pettyCash.service";


import { capitalizeWords, splitAddress, toTitleCase } from "../../../utils/stringFormat.util";
import { formatAddress } from "../../../utils/address.util";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { OnboardingStageService } from "../../onboarding/services/onboardingStage.service";
import { randomUUID } from "crypto";

// import { WorkflowRepository } from "../repositories/workflow.repository";
export class VisaTeamheadService extends BaseService {
  private workflowRepository = new WorkflowRepository();
  private userSignService = new UserSignService();
  private candidateRepo = new CandidateRepository();
  private s3Service = new S3Service();
  private departmentService = new DepartmentService();
  private divisionService = new DivisionService();
  private departmentRepository = new DepartmentRepository();
  private userRepository = new UserRepository();
  private appNotificationService = new AppNotificationService();
  private divisionsRepository = new DivisionsRepository();
  private onboardingStageService = new OnboardingStageService();

  async getReview(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    return candidate;
  }

  /** Dashboard summary: counts and recent activity for Visa Team Head. SUPER_ADMIN sees all data (uses VISA_TEAM_HEAD workflow step). */
  async getDashboardSummary(userId: string, role: string) {
    const effectiveRole =
      role === Role.SUPER_ADMIN ? Role.VISA_TEAM_HEAD : role;

    // EXPAT has 2 workflows
    const workflowCodes = [
      "VISA_PROCESSING_LE_ENTRY_VISA",
      "VISA_PROCESSING_POEA",
    ];

    const workflowSteps = await Promise.all(
      workflowCodes.map((workflowCode) =>
        this.workflowRepository.getWorkflowStepByCodeAndRole({
          workflowCode,
          role: effectiveRole,
        }),
      ),
    );

    const onboardingForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");
    const candidateIds = onboardingForms.map((form) => form.id);
    const candidates =
      await this.candidateRepo.getAllCandidatesByIds(candidateIds);

    const leEntryVisaCandidateIds = candidates
      .filter(
        (c) =>
          c.entryType === "LE" ||
          c.entryType === "ENTRY_VISA" ||
          c.entryType === "POEA",
      )
      .map((c) => c.id);

    if (leEntryVisaCandidateIds.length === 0) {
      return {
        total: 0,
        pending: 0,
        approved: 0,
        reverted: 0,
        recentActivity: [],
        lastUpdated: new Date().toISOString(),
      };
    }

    // Count pending per workflow (each workflow has its own step order)
    const pendingPerWorkflow = await Promise.all(
      workflowSteps.map(async (step) => {
        const formIdsForWorkflow = onboardingForms
          .filter((f) => f.workflowId === step.workflowId)
          .map((f) => f.id)
          .filter((id) => leEntryVisaCandidateIds.includes(id));

        if (formIdsForWorkflow.length === 0) return [];

        return this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
          formIds: formIdsForWorkflow,
          currentStepOrder: step.stepOrder,
        });
      }),
    );

    const [approvedTxs, returnedTxs, recentTransactions] = await Promise.all([
      this.workflowRepository.getLastApprovalTransactionPerForm(
        leEntryVisaCandidateIds,
        effectiveRole,
        ApprovalAction.APPROVED,
      ),
      this.workflowRepository.getLastApprovalTransactionPerForm(
        leEntryVisaCandidateIds,
        effectiveRole,
        ApprovalAction.RETURNED,
      ),
      this.workflowRepository.getRecentApprovalTransactions(
        leEntryVisaCandidateIds,
        10,
      ),
    ]);

    const pendingForms = pendingPerWorkflow.flat();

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

    return {
      total: leEntryVisaCandidateIds.length,
      pending: pendingForms.length,
      approved: approvedTxs.length,
      reverted: returnedTxs.length,
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }

  async getAllCandidateForOnboarding(
    userId: string,
    role: string,
    status?: ApprovalAction,
    page: number = 1,
    pageSize: number = 10,
    pendingPoliceClearance: boolean = false,
    filters?: {
      search?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      nationality?: string;
      employmentType?: string;
      createdFrom?: Date;
      createdTo?: Date;
      /** Only these candidates (the records behind a dashboard stat card). */
      onlyIds?: string[];
      stageFilter?: string;
    },
  ) {
    const effectiveRole =
      role === Role.SUPER_ADMIN ? Role.VISA_TEAM_HEAD : role;

    // EXPAT has 2 workflows
    const workflowCodes = [
      "VISA_PROCESSING_LE_ENTRY_VISA",
      "VISA_PROCESSING_POEA",
    ];

    // Get role step for each workflow
    const workflowSteps = await Promise.all(
      workflowCodes.map((workflowCode) =>
        this.workflowRepository.getWorkflowStepByCodeAndRole({
          workflowCode,
          role: effectiveRole,
        }),
      ),
    );

    const onlyIds = filters?.onlyIds && new Set(filters.onlyIds);
    const onboardingForms = (
      await this.workflowRepository.getFormsByCandidateType("EXPAT")
    ).filter((form) => !onlyIds || onlyIds.has(form.id));

    const allCandidateIds = onboardingForms.map((form) => form.id);

    // createdFrom/createdTo are handled separately below against the Division
    // Head's approval date, not passed through to the createdAt-based repo filter.
    const {
      createdFrom,
      createdTo,
      stageFilter,
      onlyIds: _onlyIds,
      ...nonDateFilters
    } = filters ?? {};

    // Resolve the full filtered ID set cheaply (no S3 yet)
    let filteredIds: string[];

    if (status) {
      let filteredFormIds: string[] = [];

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

        filteredFormIds = pendingResults.flat().map((result) => result.formId);
      } else {
        const txs =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            allCandidateIds,
            effectiveRole,
            status,
          );
        filteredFormIds = txs.map((tx) => tx.formId);
      }

      // Pre-filter to only LE/ENTRY_VISA/POEA candidates using lightweight query
      const leIds = await this.candidateRepo.getLeEntryVisaIdsByIds(filteredFormIds, nonDateFilters);
      filteredIds = leIds;
    } else {
      const leIds = await this.candidateRepo.getLeEntryVisaIdsByIds(allCandidateIds, nonDateFilters);
      filteredIds = leIds;
    }

    // Day / month filter — scoped to the Division Head's APPROVED transaction date.
    if (createdFrom || createdTo) {
      const approvedIds = await this.workflowRepository.getFormIdsApprovedByDivisionHeadInDateRange(
        createdFrom,
        createdTo,
        filteredIds,
      );
      const approvedSet = new Set(approvedIds);
      filteredIds = filteredIds.filter((id) => approvedSet.has(id));
    }

    // Build workflow map for all filtered IDs
    const workflowForms = await this.workflowRepository.getFormsWithFullHistoryByIds(
      filteredIds,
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

    // Apply stage filter (if provided) - matched against computed onboarding timeline stage
    if (stageFilter && stageFilter !== "all") {
      const candidatesForStage =
        await this.candidateRepo.getCandidatesForOnboardingStageByIds(filteredIds);
      const stageKeyByCandidateId =
        await this.onboardingStageService.computeCurrentStageKeys(
          candidatesForStage,
          workflowForms,
        );
      filteredIds = filteredIds.filter(
        (id) => stageKeyByCandidateId.get(id) === stageFilter,
      );
    }

    if (pendingPoliceClearance) {
      filteredIds = await this.candidateRepo.filterIdsByNoPoliceClearanceDoc(filteredIds);
    }

    const total = filteredIds.length;
    const skip = (page - 1) * pageSize;
    const pageIds = filteredIds.slice(skip, skip + pageSize);

    // Fetch only the current page's candidates (with profile photos)
    const candidatesRaw =
      await this.candidateRepo.getAllCandidatesByIdsWithProfilePhoto(pageIds);
    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        candidatesRaw.map((candidate) => candidate.divisionCode),
        candidatesRaw.map((candidate) => candidate.subdivisionCode),
      );

    const data = await Promise.all(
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
                fileRecord: {
                  candidateId: c.id,
                  s3Key: profileDoc.fileKey,
                },
                expiresIn: 3600,
              });
            } catch {
              /* ignore */
            }
          }
          const { documents: _documents, ...rest } = c;
          const form = onboardingForms.find((f) => f.id === c.id);
          const workflow = workflowMap.get(c.id);

          return {
            ...rest,
            profilePhotoUrl,
            divisionName: divisionMap[c.divisionCode ?? ""] ?? null,
            subDivisionName:
              subdivisionMap[c.subdivisionCode ?? ""] ?? null,
            status: form?.status ?? (c as any).status,
            currentWorkflowStage: workflow?.currentWorkflowStage ?? null,
            receivedFrom: workflow?.receivedFrom ?? null,
            receivedAt: workflow?.receivedAt ?? null,
          };
        },
      ),
    );

    return {
      data,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }
  async exportCandidatesExcel(
    userId: string,
    role: string,
    status?: ApprovalAction,
    pendingPoliceClearance: boolean = false,
    filters?: {
      search?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      nationality?: string;
      employmentType?: string;
      createdFrom?: Date;
      createdTo?: Date;
      stageFilter?: string;
      onlyIds?: string[];
    },
  ): Promise<Buffer> {
    const result = await this.getAllCandidateForOnboarding(
      userId,
      role,
      status,
      1,
      Number.MAX_SAFE_INTEGER,
      pendingPoliceClearance,
      filters,
    );
    const candidates = result.data;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Visa Applications");

    ws.columns = [
      // Identifiers
      // { header: "Employee ID", key: "employeeId", width: 16 },
      { header: "Employee No", key: "employeeNo", width: 16 },
      // { header: "HR No", key: "hrNo", width: 14 },
      { header: "Full Name", key: "fullName", width: 28 },
      { header: "Name With Initials", key: "nameWithInitials", width: 24 },
      { header: "Email", key: "email", width: 32 },
      { header: "Contact Number", key: "contactNumber", width: 18 },
      // Personal
      { header: "Date Of Birth", key: "dateOfBirth", width: 16 },
      { header: "Gender", key: "gender", width: 12 },
      { header: "Marital Status", key: "maritalStatus", width: 16 },
      { header: "NIC / Passport ID", key: "nicOrPassport", width: 22 },
      { header: "Nationality", key: "nationality", width: 16 },
      { header: "Permanent Address", key: "permanentAddress", width: 36 },
      { header: "Residential Address", key: "residentialAddress", width: 36 },
      { header: "Country Of Residence", key: "countryOfResidence", width: 22 },
      // Position & Employment
      { header: "Position Applied For", key: "positionAppliedFor", width: 28 },
      { header: "Division", key: "divisionCode", width: 14 },
      { header: "Subdivision", key: "subdivisionCode", width: 14 },
      { header: "Employment Type", key: "employmentType", width: 20 },
      { header: "Grade", key: "grade", width: 12 },
      { header: "Visa / Entry Type", key: "entryType", width: 18 },
      { header: "Work Location", key: "workLocation", width: 22 },
      { header: "Work Email", key: "workEmail", width: 28 },
      { header: "Commencement Date", key: "commencementDate", width: 20 },
      { header: "Contract End Date", key: "contractEndDate", width: 20 },
      // Passport (from visa immigration)
      { header: "Passport No", key: "passportNumber", width: 20 },
      {
        header: "Passport Place Issued",
        key: "passportPlaceIssued",
        width: 24,
      },
      { header: "Passport Date Issued", key: "passportDateIssued", width: 20 },
      { header: "Passport Date Expiry", key: "passportDateExpiry", width: 20 },
      // Visa dates
      {
        header: "Entry Visa Issued Date",
        key: "entryVisaIssuedDate",
        width: 22,
      },
      {
        header: "Entry Visa Reissued Date",
        key: "entryVisaReissuedDate",
        width: 24,
      },
      {
        header: "Landing Endorsement Type",
        key: "landingEndorsementType",
        width: 26,
      },
      {
        header: "Landing Endorsement Issued",
        key: "landingEndorsementIssuedDate",
        width: 28,
      },
      { header: "Residence Visa No", key: "residenceVisaNumber", width: 20 },
      {
        header: "Residence Visa Issued Date",
        key: "residenceVisaIssuedDate",
        width: 26,
      },
      {
        header: "Residence Visa Expiry Date",
        key: "residenceVisaExpiryDate",
        width: 26,
      },
      // Health
      {
        header: "Health Check Appointment",
        key: "healthCheckAppointment",
        width: 26,
      },
      {
        header: "Health Check Result",
        key: "healthCheckResultStatus",
        width: 22,
      },
      // POEA / Flight
      { header: "POEA Clearance Date", key: "poeaClearanceDate", width: 22 },
      { header: "Flight Number", key: "flightNumber", width: 16 },
      { header: "Departure Date Time", key: "departureDateTime", width: 22 },
      { header: "Arrival Date Time", key: "arrivalDateTime", width: 22 },
      // Processing flags
      // { header: "Is Expat", key: "isExpat", width: 10 },
      // { header: "LE Visa Issued", key: "isLeVisaIssued", width: 16 },
      // { header: "Entry Visa Issued", key: "isEntryVisaIssued", width: 18 },
      // { header: "RV Issued", key: "isRvIssued", width: 12 },
      // { header: "POEA Approval", key: "hasPoeaApproval", width: 16 },
      // { header: "PCEC Cleared", key: "isPcecCleared", width: 14 },
      // Join status
      // { header: "Division ER Joined", key: "divisionErMarkJoined", width: 20 },
      // { header: "Onboarding Reviewer Confirmed", key: "onBoardingReviewerConfirmed", width: 30 },
      // Workflow
      { header: "Status", key: "status", width: 14 },
      // { header: "Updated At", key: "updatedAt", width: 16 },
      // { header: "Created At", key: "createdAt", width: 16 },
    ];

    const headerRow = ws.getRow(1);
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1F4E79" },
      };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    });

    const fmt = (d?: string | Date | null) =>
      d
        ? new Date(d).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
        : "";
    const fmtDt = (d?: string | Date | null) =>
      d
        ? new Date(d).toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
        : "";
    

    for (const c of candidates as any[]) {
      const vi = c.visaImmigration?.[0] ?? {};
      ws.addRow({
        // Identifiers
        // employeeId: c.employeeId ?? "",
        employeeNo: c.employeeNo ?? "",
        // hrNo: c.hrNo ?? "",
        fullName: c.fullName ?? "",
        nameWithInitials: c.nameWithInitials ?? "",
        email: c.email ?? "",
        contactNumber: c.contactNumber ?? "",
        // Personal
        dateOfBirth: fmt(c.dateOfBirth),
        gender: c.gender ?? "",
        maritalStatus: c.maritalStatus ?? "",
        nicOrPassport: c.nicOrPassport ?? "",
        nationality: c.nationality ?? "",
        permanentAddress: formatAddress(c.permanentAddress),
        residentialAddress: formatAddress(c.residentialAddress),
        countryOfResidence: c.countryOfResidence ?? "",
        // Position & Employment
        positionAppliedFor: c.positionAppliedFor ?? "",
        divisionCode: c.divisionCode ?? "",
        subdivisionCode: c.subdivisionCode ?? "",
        employmentType: c.employmentType ?? "",
        grade: c.grade ?? "",
        entryType: (c.entryType ?? "").replace(/_/g, " "),
        workLocation: c.workLocation ?? "",
        workEmail: c.workEmail ?? "",
        commencementDate: fmt(c.commencementDate),
        contractEndDate: formatContractEndDateForExport(c.contractEndDate),
        // Passport
        passportNumber: vi.passportNumber ?? "",
        passportPlaceIssued: vi.passportPlaceIssued ?? "",
        passportDateIssued: fmt(vi.passportDateIssued),
        passportDateExpiry: fmt(vi.passportDateExpiry),
        // Visa dates
        entryVisaIssuedDate: fmt(vi.entryVisaIssuedDate),
        entryVisaReissuedDate: fmt(vi.entryVisaReissuedDate),
        landingEndorsementType: (vi.landingEndorsementType ?? "").replace(
          /_/g,
          " ",
        ),
        landingEndorsementIssuedDate: fmt(vi.landingEndorsementIssuedDate),
        residenceVisaNumber: vi.residenceVisaNumber ?? "",
        residenceVisaIssuedDate: fmt(vi.residenceVisaIssuedDate),
        residenceVisaExpiryDate: fmt(vi.residenceVisaExpiryDate),
        // Health
        healthCheckAppointment: fmtDt(vi.healthCheckAppointment),
        healthCheckResultStatus: (vi.healthCheckResultStatus ?? "").replace(
          /_/g,
          " ",
        ),
        // POEA / Flight
        poeaClearanceDate: fmt(c.poeaClearanceDate),
        flightNumber: c.flightNumber ?? "",
        departureDateTime: fmtDt(c.departureDateTime),
        arrivalDateTime: fmtDt(c.arrivalDateTime),
        // Processing flags
        // isExpat: yesNo(c.isExpat),
        // isLeVisaIssued: yesNo(c.isLeVisaIssued),
        // isEntryVisaIssued: yesNo(c.isEntryVisaIssued),
        // isRvIssued: yesNo(c.isRvIssued),
        // hasPoeaApproval: yesNo(c.hasPoeaApproval),
        // isPcecCleared: yesNo(c.isPcecCleared),
        // Join status
        // divisionErMarkJoined: yesNo(c.divisionErMarkJoined),
        // onBoardingReviewerConfirmed: yesNo(c.onBoardingReviewerConfirmed),
        // Workflow
        status: c.status ?? "",
        // updatedAt: fmt(c.updatedAt),
        // createdAt: fmt(c.createdAt),
      });
    }

    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  async getCandidatesWithoutPoliceClearance(params?: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
    offerLetterStatus?: "pending" | "approved" | "all";
  }) {
    return this.candidateRepo.getCandidatesWithoutPoliceClearance(params);
  }

  /** Dashboard widget: expats with an approved offer letter still missing police clearance. */
  async getExpatsAwaitingPoliceClearance(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(50, Math.max(5, params?.limit ?? 10));
    return this.candidateRepo.getExpatsAwaitingPoliceClearance({
      page,
      limit,
      search: params?.search,
    });
  }

  /**
   * Visa Team Head flags the police clearance document as needing correction.
   * Unlike the standard requestCorrection, this doesn't require the candidate
   * to currently be at the Team Head's workflow step — Police Clearance is
   * checked while the candidate sits at VISA_REVIEWER/POEA_VISA_PROCESSOR —
   * so the Team Head can return the form to the division from there.
   */
  async requestPoliceClearanceCorrection(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string; name: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }
    if (!comment?.trim()) {
      throw new ErrorHandler("Comment is required", 400);
    }

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Form not found", 404);

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);

    const updatedCandidate =
      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: currentStep?.currentStepOrder ?? 0,
        role: rejectedBy.role,
        action: "RETURNED",
        actedBy: rejectedBy.id,
        comment,
      });

    // Route correction back to whoever originally created the form
    const creatorUser = form.createdBy
      ? await this.userRepository.findById(form.createdBy)
      : null;
    const creatorRole =
      creatorUser?.role === Role.DIVISION_HEAD
        ? Role.DIVISION_HEAD
        : Role.DIVISION_ER;
    const correctionRedirectUrl =
      creatorRole === Role.DIVISION_HEAD
        ? `/division-head/corrections/${candidateId}`
        : `/division-er/candidate/${candidateId}`;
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

    await this.appNotificationService.notifyRole(creatorRole, {
      title: "Police Clearance Correction Requested",
      message: `A police clearance correction has been requested for candidate ${candidate.fullName} by ${rejectedBy.name}: "${comment}"`,
      candidateId,
      candidateName: candidate.fullName,
      approverName: rejectedBy.name,
      event: "POLICE_CLEARANCE_CORRECTION_REQUESTED",
      redirectUrl: correctionRedirectUrl,
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });

    if (candidate.subdivisionCode) {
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

    return updatedCandidate;
  }

  async generatePoliceClearanceOfferLetter(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    // For rejoin: hasOfferLetter() finds the old cycle's approved letter and incorrectly blocks
    // generation of the new cycle's conditional offer letter. Skip the guard for rejoin.
    const onboardingForm =
      await this.workflowRepository.getOnboardingForm(candidateId);
    const isRejoin = !!(onboardingForm as any)?.isRejoin;

    if (!isRejoin) {
      const hasOfferLetter =
        await this.candidateRepo.hasOfferLetter(candidateId);
      if (hasOfferLetter) {
        throw new ErrorHandler(
          "Offer letter already generated for this candidate",
          409,
        );
      }
    }

    const getDesignation = await this.departmentRepository.getDesignationById(
      candidate.designationId,
    );

    let salutationName = candidate.calledName;
    if (candidate.gender === "MALE") {
      salutationName = `Mr. ${candidate.calledName}`;
    } else if (candidate.gender === "FEMALE") {
      salutationName = `Madam`;
    } else {
      salutationName = `Sir/Madam`;
    }

    Number(candidate.basicSalary ?? 0);

    const templatePath = path.resolve(
      __dirname,
      "../templates/Expact_Offer_Letter_Police_Clearence.docx",
    );

    const issueDate = buildDateParts(new Date());
    const startDate = buildDateParts(candidate.commencementDate);

    const contractPeriod = getContractPeriodInWords(
      candidate.commencementDate,
      candidate.contractEndDate,
    );

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      dep_country: candidate.visaImmigration?.find((v) => v.relationWithCandidate === "SELF")?.departureCountry ?? "",
      full_name: candidate.fullName,
      permanent_address: formatAddress(candidate.permanentAddress),
      passport_number: candidate.nicOrPassport,
      salutation_name: salutationName,
      designation: getDesignation?.title ?? candidate.positionAppliedFor,
      sd: startDate.day,
      sd_suffix: startDate.suffix,
      sd_my: startDate.monthyear,
      contract_period: contractPeriod,
      visa_team_head_sign: "<%%visa_team_head_sign%>",
      visa_team_head_name: "<%visa_team_head_name%>",
    });

    // Reuse the existing offer letter's S3 key if this candidate already has
    // one, so regenerating overwrites the same object in place instead of
    // uploading to a new key and leaving the old one orphaned.
    const existingOfferLetter =
      await this.candidateRepo.findCandidateDocumentByType(
        candidateId,
        DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
      );

    const s3Key =
      existingOfferLetter?.fileKey ??
      this.s3Service.generateEntityKey(
        "candidates",
        candidateId,
        DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
      );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    // fileKey matches the existing row when there is one, so this upsert
    // updates it in place instead of adding another one.
    await this.candidateRepo.addCandidateDocument(candidateId, {
      documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
      fileName: `${DOCUMENT_TYPES.OFFER_LETTER_EXPAT}`,
      fileKey: s3Key,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    return {
      candidateId,
      documentKey: s3Key,
    };
  }

  async signPoliceClearanceOfferLetter(
    candidateId: string,
    signedFile: Express.Multer.File | null,
    user: { id: string; role: string; email: string; name: string },
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    console.log("workflow code:_____________", form.workflow.code);


    const document = await this.candidateRepo.hasSignedOfferLetter(candidateId);
    if (!document) throw new ErrorHandler("Offer Letter not found", 404);
    if (document && document.isApproved) {
      throw new ErrorHandler(
        "Offer letter already signed and sent for this candidate",
        409,
      );
    }

    const s3Key = document.fileKey;

    // Fetch existing offer letter DOCX from S3
    const { buffer: offerLetterDocxBuffer } =
      await this.s3Service.getFileByKey(s3Key);

    const isPdf =
      offerLetterDocxBuffer[0] === 0x25 &&
      offerLetterDocxBuffer[1] === 0x50 &&
      offerLetterDocxBuffer[2] === 0x44 &&
      offerLetterDocxBuffer[3] === 0x46;

    // console.log("isPdf", isPdf);
    if (isPdf) return;

    // Save DOCX to temp file
    const tempDocxPath = path.resolve(
      __dirname,
      `temp_pc_offer_${randomUUID()}.docx`,
    );
    fs.writeFileSync(tempDocxPath, offerLetterDocxBuffer);

    // Convert signature to temp file (from upload or profile)
    let signatureTempPath: string | undefined;
    if (signedFile) {
      const fileBuffer = await fs.promises.readFile(signedFile.path);
      signatureTempPath = path.resolve(
        __dirname,
        `temp_vth_sign_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, fileBuffer);
    } else {
      const profileSignBuffer = await this.userSignService.getUserSignBuffer(
        user.id,
      );
      if (!profileSignBuffer) {
        throw new ErrorHandler(
          "Please upload your signature in the Profile section first, or attach a signature file.",
          400,
        );
      }
      signatureTempPath = path.resolve(
        __dirname,
        `temp_vth_sign_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, profileSignBuffer);
    }

    try {
      // Generate signed PDF using existing DOCX + signature
      const pdfBuffer = await DocumentService.generatePdfWithSignature(
        tempDocxPath,
        { visa_team_head_name: user.name },
        signatureTempPath
          ? { visa_team_head_sign: signatureTempPath }
          : undefined,
      );

      if (!pdfBuffer || pdfBuffer.length === 0) {
        throw new ErrorHandler("Error while signing offer letter", 400);
      }

      // Upload signed PDF to S3 (outside transaction — S3 is not rollback-able)
      await this.s3Service.uploadFile({
        key: s3Key,
        body: pdfBuffer,
        contentType: "application/pdf",
      });

      // Send email to candidate (outside transaction — side effect)
      
      await emailQueueService.queueOfferLetterIssued({
        email: candidate.email,
        candidateName: candidate.fullName,
        // position: designation,
        attachmentBuffer: pdfBuffer.toString("base64"),
        attachmentFilename: `${DOCUMENT_TYPES.OFFER_LETTER_EXPAT}.pdf`,
        attachmentMimeType: "application/pdf",
      });

      // All DB writes in a single atomic transaction
      await this.executeInTransaction(async (tx) => {
        // Persist the signed PDF document record (upserts over existing generated docx)
        await this.candidateRepo.addCandidateDocument(
          candidateId,
          {
            documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
            fileName: `${DOCUMENT_TYPES.OFFER_LETTER_EXPAT}`,
            fileKey: s3Key,
            mimeType: "application/pdf",
            isApproved: true,
            approvedBy: user.id,
          },
          undefined,
          tx,
        );

        // Record the Visa Team Head's own sign-off, then a Timeline-visible
        // entry so the process reads as pending on whichever role owns
        // police clearance collection for this candidate's workflow (POEA
        // processor or Visa Reviewer) — not the candidate, who doesn't act
        // on this workflow directly. Both use createTimelineEntry (no
        // assertWorkflowCanProceed guard) since this is a side-channel
        // action that doesn't move the main workflow's currentStepOrder.
        await this.workflowRepository.createTimelineEntry(
          {
            formId: form.id,
            stepOrder: form.currentStepOrder,
            role: Role.VISA_TEAM_HEAD,
            action: ApprovalAction.APPROVED,
            actedBy: user.id,
            comment: "Police clearance request letter signed and sent.",
          },
          tx,
        );

        const policeClearanceOwnerRole =
          form.workflow.code === "VISA_PROCESSING_POEA"
            ? Role.POEA_VISA_PROCESSOR
            : Role.VISA_REVIEWER;

        await this.workflowRepository.createTimelineEntry(
          {
            formId: form.id,
            stepOrder: form.currentStepOrder,
            role: policeClearanceOwnerRole,
            action: ApprovalAction.PENDING,
            actedBy: user.id,
          },
          tx,
        );
      });

      return {
        candidateId,
        documentKey: s3Key,
        signed: true,
      };
    } finally {
      if (existsSync(tempDocxPath)) unlinkSync(tempDocxPath);
      if (signatureTempPath && existsSync(signatureTempPath))
        unlinkSync(signatureTempPath);
    }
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

    console.log("checkPoliceClearanceStatus", checkPoliceClearanceStatus);

    console.log("hasOfferLetter", candidate.policeClearanceCertificate);

    console.log(
      "checkPoliceClearanceStatus",
      candidate.isExpat &&
      !candidate.policeClearanceCertificate &&
      !checkPoliceClearanceStatus.allCleared,
    );

    if (
      !candidate.policeClearanceCertificate ||
      !checkPoliceClearanceStatus.allCleared
    ) {
      if (!hasOfferLetter) {
        throw new ErrorHandler(
          "As the candidate has not yet obtained a police clearance certificate, a conditional offer letter should be issued.",
          400,
        );
      }
      throw new ErrorHandler(
        "The candidate has not submitted the police clearance certificate yet.",
        400,
      );
    }

    const updatedCandidateTx = await this.executeInTransaction(async (tx) => {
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

      // ✅ Mark Current Step Approved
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

      // ============================================================
      // 🔔 HANDLE NEXT STEP + NOTIFICATION
      // ============================================================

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

        // 🔔 Notify Next Role Dynamically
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
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "APPROVED",
          tx,
        );

        // 🔔 Final Step → Notify Candidate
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

      // ============================================================
      // 📝 OFFER LETTER GENERATION (disabled — visa team head approval
      // should not generate the expat offer letter)
      // ============================================================

      // const getDesignation = await this.departmentRepository.getDesignationById(
      //   candidate.designationId,
      // );

      // // Determine salutation based on gender and marital status
      // let salutationName = candidate.calledName;
      // if (candidate.gender === "MALE") {
      //   salutationName = `Mr. ${candidate.calledName}`;
      // } else if (candidate.gender === "FEMALE") {
      //   salutationName = `Madam`;
      // } else {
      //   salutationName = `Sir/Madam`;
      // }

      // // For rejoin candidates: always generate a fresh offer letter for the new cycle.
      // // hasOfferLetter() would return true (old cycle's signed letter) and incorrectly skip generation.
      // const isRejoin = !!(form as any).isRejoin;
      // const hasExistingOfferLetter = isRejoin
      //   ? false
      //   : await this.candidateRepo.hasOfferLetter(candidateId);

      // if (!hasExistingOfferLetter) {
      //   const monthlySalary = Number(candidate.basicSalary ?? 0);

      //   const expactOfferLetterPath = path.resolve(
      //     __dirname,
      //     "../templates/Expact_Offer_Letter.docx",
      //   );

      //   const contractPeriod = getContractPeriodInWords(
      //     candidate.commencementDate,
      //     candidate.contractEndDate,
      //   );

      //   const issueDate = buildDateParts(new Date());
      //   const startDate = buildDateParts(candidate.commencementDate);

      //   const docxBuffer = DocumentService.generateDocxBuffer(
      //     expactOfferLetterPath,
      //     {
      //       id: issueDate.day,
      //       id_suffix: issueDate.suffix,
      //       id_my: issueDate.monthyear,
      //       full_name: candidate.nameWithInitials,
      //       address_line_1: splitAddress(candidate.permanentAddress || ""),
      //       address_line_2: "",
      //       salutation_name: salutationName,
      //       designation: getDesignation?.title ?? candidate.positionAppliedFor,
      //       sd: startDate.day,
      //       sd_suffix: startDate.suffix,
      //       sd_my: startDate.monthyear,
      //       monthly_salary: formatSalary(monthlySalary),
      //       monthly_salary_in_words: salaryInWords(monthlySalary),
      //       contract_period: contractPeriod,
      //       sign: "<%%sign%>",
      //       sign_name: "<%sign_name%>",
      //       sign_deg: "<%sign_deg%>",
      //     },
      //   );

      //   const generatedOfferLetterKey = this.s3Service.generateEntityKey(
      //     "candidates",
      //     candidateId,
      //     DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
      //   );

      //   await this.s3Service.uploadFile({
      //     key: generatedOfferLetterKey,
      //     body: docxBuffer,
      //     contentType:
      //       "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      //   });

      //   await this.candidateRepo.addCandidateDocument(candidateId, {
      //     documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
      //     fileName: `${DOCUMENT_TYPES.OFFER_LETTER_EXPAT}`,
      //     fileKey: generatedOfferLetterKey,
      //     mimeType: "application/pdf",
      //   });
      // }

      // ============================================================
      // 📄 CONTRACT PDF GENERATION
      // ============================================================

      const templatePath = path.resolve(
        __dirname,
        "../templates/Contract_Letter.docx",
      );

      const department = candidate.departmentId
        ? await this.departmentService.getDepartmentById(candidate.departmentId)
        : null;

      const designation = await this.departmentService.getDesignationById(
        candidate.designationId,
      );

      const division = await this.divisionService.getDivisionByDivisionCode(
        candidate.divisionCode,
      );

      const subDivision = candidate.subdivisionCode
        ? await this.divisionService.getSubDivisionByLobCode(
          candidate.subdivisionCode,
        )
        : null;

      const jd_templatePath = department?.name
        ? path.resolve(__dirname, `../templates/jds/${department.name}.docx`)
        : null;

      const issueDate = buildDateParts(new Date());
      const doc = buildDateParts(candidate?.commencementDate);
      const contractEndDateRaw = new Date(candidate.contractEndDate);
      contractEndDateRaw.setDate(contractEndDateRaw.getDate() - 1);
      const doe = buildDateParts(contractEndDateRaw);

      const contractPdfBuffer = await DocumentService.generatePdf(
        templatePath,
        {
          id: issueDate.day,
          id_suffix: issueDate.suffix,
          id_my: issueDate.monthyear,
          name: capitalizeWords(candidate.fullName),
          residential_address_line_1: splitAddress(candidate.permanentAddress || ""),
          residential_address_line_2: "",
          prefix: "Sir / Madam",
          position: designation?.title,
          main_division: division?.companyName,
          work_location: candidate?.workLocation,
          doc: doc.day,
          doc_suffix: doc.suffix,
          doc_my: doc.monthyear,
          doe: doe.day,
          doe_suffix: doe.suffix,
          doe_my: doe.monthyear,
          contract_period_year: periodLabel(
            candidate.commencementDate,
            candidate.contractEndDate,
          ),
          probation_period: probationLabel(Number(candidate.probationPeriod)),
          salary: formatSalary(candidate.basicSalary),
          salary_in_words: salaryInWords(candidate.basicSalary),
          working_hr: subDivision?.shiftTime?.length
            ? formatShift(subDivision.shiftTime)
            : [],
          sign: "<%%sign%>",
          sign_name: "<%sign_name%>",
          sign_deg: "<%sign_deg%>",
        }
      );

      // If JD template is present on disk, attach it; otherwise proceed with contract PDF only
      const pdfBuffer =
        jd_templatePath && fs.existsSync(jd_templatePath)
          ? await DocumentService.generatePdfWithJD(
              contractPdfBuffer,
              jd_templatePath,
            )
          : contractPdfBuffer;

      // Reuse the existing contract letter's S3 key if this candidate already
      // has one, so re-approving overwrites the same object in place instead
      // of uploading to a new key and leaving a duplicate document row behind.
      const existingContractDocument =
        await this.candidateRepo.findCandidateDocumentByType(
          candidateId,
          DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
          undefined,
          tx,
        );

      const generatedContractLetterKey =
        existingContractDocument?.fileKey ??
        this.s3Service.generateEntityKey(
          "candidates",
          candidateId,
          DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
        );

      await this.s3Service.uploadFile({
        key: generatedContractLetterKey,
        body: pdfBuffer,
        contentType: "application/pdf",
      });

      await this.candidateRepo.addCandidateDocument(
        candidateId,
        {
          documentType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
          fileName: `${DOCUMENT_TYPES.VISA_PROCESS_CONTRACT}`,
          fileKey: generatedContractLetterKey,
          mimeType: "application/pdf",
        },
        undefined,
        tx,
      );

      // ============================================================
      // 📄 RECOMMENDATION LETTER (LE) GENERATION
      // ============================================================

      const recommendationLetterTemplatePath = path.resolve(
        __dirname,
        "../templates/Recommendation_Letter_LE.docx",
      );

      const candidateWithNextRequestNo =
        await this.candidateRepo.updateCandidateRequestNo(candidateId);
      const candidateWithDependant =
        await candidateService.getCandidateWithDependant(candidateId);

      // Build numbered slots for the LE table (main applicant + up to 4 dependants)
      const allPeople = [
        { name: candidate.fullName, passport: candidate.nicOrPassport },
        ...candidateWithDependant.visaImmigration
          .filter((d) => d.relationWithCandidate !== "SELF")
          .map((d) => ({ name: d.passportFullName ?? "", passport: d.passportNumber ?? "" })),
      ];
      const leTableData: Record<string, string> = {};
      for (let i = 1; i <= 5; i++) {
        const person = allPeople[i - 1];
        leTableData[`f${i}_name`] = person?.name ?? "";
        leTableData[`p${i}_number`] = person?.passport ?? "";
        leTableData[`ced${i}`] = person ? `Till ${doe.day}` : "";
        leTableData[`ced_suffix${i}`] = person ? doe.suffix : "";
        leTableData[`ced_my${i}`] = person ? doe.monthyear : "";
      }

      const selfVi = candidateWithDependant.visaImmigration.find(
        (v) => v.relationWithCandidate === "SELF",
      );
      const employmentVisaReferences = Array.isArray(selfVi?.employmentVisaReferences)
        ? (selfVi.employmentVisaReferences as Array<{
          countryOfEmployment?: string;
          visaReferenceNumber?: string;
        }>)
        : [];
      const visaRefFields: Record<string, string> = {};
      for (let i = 1; i <= 3; i++) {
        const ref = employmentVisaReferences[i - 1];
        visaRefFields[`country_${i}`] = ref?.countryOfEmployment ?? "";
        visaRefFields[`v_ref_no_${i}`] = ref?.visaReferenceNumber ?? "";
      }

      const recommendationPdfBuffer = await DocumentService.generatePdf(
        recommendationLetterTemplatePath,
        {
          request_number: candidateWithNextRequestNo.requestNumber ?? "12000",
          ced: doe.day,
          ced_suffix: doe.suffix,
          ced_my: doe.monthyear,
          applicant_name: candidate.fullName,
          passport_no: candidate.nicOrPassport,
          dob: formatDate(candidate.dateOfBirth),
          nationality: candidate.nationality,
          gender: toTitleCase(candidate.gender ?? ""),
          mobile: candidate.contactNumber,
          email: candidate.email,
          ...leTableData,
          ...visaRefFields,
        },
      );

      // Reuse the existing recommendation letter's S3 key if this candidate
      // already has one, so re-approving overwrites the same object in place
      // instead of uploading to a new key and leaving a duplicate document
      // row behind — same behavior as the Contract Letter above.
      const existingRecommendationDocument =
        await this.candidateRepo.findCandidateDocumentByType(
          candidateId,
          DOCUMENT_TYPES.RECOMMENDATION_LETTER,
          undefined,
          tx,
        );

      const generatedRecommendationLetterKey =
        existingRecommendationDocument?.fileKey ??
        this.s3Service.generateEntityKey(
          "candidates",
          candidateId,
          DOCUMENT_TYPES.RECOMMENDATION_LETTER,
        );

      await this.s3Service.uploadFile({
        key: generatedRecommendationLetterKey,
        body: recommendationPdfBuffer,
        contentType: "application/pdf",
      });

      await this.candidateRepo.addCandidateDocument(
        candidateId,
        {
          documentType: DOCUMENT_TYPES.RECOMMENDATION_LETTER,
          fileName: `${DOCUMENT_TYPES.RECOMMENDATION_LETTER}`,
          fileKey: generatedRecommendationLetterKey,
          fileSize: recommendationPdfBuffer.length,
          mimeType: "application/pdf",
          isApproved: true,
        },
        undefined,
        tx,
      );

      return updatedCandidate;
    });

    return updatedCandidateTx;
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
    rejectedBy: { id: string; role: Role; email: string; name: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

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

    // Route correction back to whoever originally created the form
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

    await this.appNotificationService.notifyRole(creatorRole, {
      title: "Correction Request Received",
      message: `A correction has been requested for candidate ${candidate.fullName} by ${rejectedBy.name}. Please review the comments and update the onboarding details.`,
      candidateId: candidateId,
      candidateName: candidate.fullName,
      approverName: rejectedBy.name,
      event: "CORRECTION_REQUESTED",
      redirectUrl: correctionRedirectUrl,
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });

    if (candidate.subdivisionCode) {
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

  async getSidebarStats() {
    const pcecService = new PcecService();
    const dieService = new DieRequestService();
    const leService = new LeWorkOrderService();
    const hcuService = new HcuWorkOrderService();
    const rvService = new RvWorkOrderService();
    const pettyCashService = new PettyCashService();

    const [
      pcecStats,
      dieStats,
      leStats,
      hcuStats,
      rvStats,
      rvRequestStats,
      pendingPettyCash,
      passportPending,
    ] = await Promise.all([
      pcecService.getPcecBatchInfo(),
      dieService.getBatchInfo(),
      leService.getLeBatchInfo(),
      hcuService.getHcuBatchInfo(),
      rvService.getRvBatchInfo(),
      rvService.getRvRequestBatchInfo(),
      pettyCashService.getPendingCountByRole(Role.VISA_TEAM_HEAD),
      hcuService.getPassportAcknowledgementPendingCount(),
    ]);

    return {
      pcecOpenBatches: pcecStats.open || 0,
      dieOpenBatches: dieStats.open || 0,
      leOpenBatches: leStats.open || 0,
      hcuOpenBatches: hcuStats.open || 0,
      rvOpenBatches: rvStats.open || 0,
      rvRequestPendingHandover: rvRequestStats.pendingHandover || 0,
      pendingPettyCash: pendingPettyCash || 0,
      passportPending: passportPending || 0,
    };
  }
}
