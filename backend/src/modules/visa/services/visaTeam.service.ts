import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import { Role } from "../../../config/roles";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import ExcelJS from "exceljs";
import { S3Service } from "../../../services/s3.service";
import fs from "fs";
import {
  EntryType,
  LandingEndorsementType,
} from "../../onboarding/dtos/candidate.dto";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { mapCandidateToEmployeeInput } from "../../employeeMasterData/dtos/employeeMasterData.mapper";

import { EmployeeMasterDataService } from "../../employeeMasterData/services/employeeMasterData.service";

import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { UserRolesRepository } from "../../user/repositories/userRoles.repository";
import { RolesRepository } from "../../user/repositories/roles.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { assertCandidateWorkflowActive } from "../../onboarding/utils/workflowGuards";
import { PettyCashService } from "../../pettyCash/services/pettyCash.service";
import { LeWorkOrderRepository } from "../repository/leWorkorder.repository";
import { RvWorkOrderRepository } from "../repository/rvWorkorder.repository";
import { RvRequestRepository } from "../repository/rvRequest.repository";
import { prisma } from "../../../lib/prisma";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { HcuWorkOrderService } from "./hcuWorkorder.service";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { formatContractEndDateForExport } from "../utils/exportDate";
import { formatAddress } from "../../../utils/address.util";
import { OnboardingStageService } from "../../onboarding/services/onboardingStage.service";

const BOOKED_HCU_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Ensures Visa Team picked one of Division ER's proposed pipe-separated HH:MM slots. */
function assertBookedSlotAgainstDivisionErProposals(
  proposedPipeSeparated: string | null | undefined,
  booked: string,
): string {
  const normalizedBooked = booked.trim();
  if (!normalizedBooked) {
    throw new ErrorHandler("Booked appointment time is required", 400);
  }
  if (!BOOKED_HCU_TIME_RE.test(normalizedBooked)) {
    throw new ErrorHandler("Invalid booked appointment time format", 400);
  }
  const proposed = (proposedPipeSeparated ?? "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  if (proposed.length === 0) {
    throw new ErrorHandler(
      "Division ER must propose health check time slots before uploading booking.",
      400,
    );
  }
  if (!proposed.includes(normalizedBooked)) {
    throw new ErrorHandler(
      "Selected time must be one of the slots proposed by Division ER.",
      400,
    );
  }
  return normalizedBooked;
}

export class VisaTeamService extends BaseService {
  private repository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private candidateRepo = new CandidateRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private s3Service = new S3Service();
  private rolesRepository = new RolesRepository();
  private onboardingStageService = new OnboardingStageService();
  private userRolesRepository = new UserRolesRepository();
  private employeeMasterDataService = new EmployeeMasterDataService();
  private userRepository = new UserRepository();
  private divisionsRepository = new DivisionsRepository();
  private appNotificationService = new AppNotificationService();
  private pettyCashService = new PettyCashService();
  private leWorkorderRepo = new LeWorkOrderRepository();
  private rvWorkorderRepo = new RvWorkOrderRepository();
  private rvRequestRepository = new RvRequestRepository();

  /** Block RV writes that would land on the previous cycle's RV request. */
  private async assertRenewalReachedRvRequest(employeeId: string) {
    if (await this.rvRequestRepository.isRenewalAwaitingRvRequest(employeeId)) {
      throw new ErrorHandler(
        "This employee's RV extension hasn't reached an RV request batch yet. Generate the renewal passport acknowledgement and RV request first.",
        409,
      );
    }
  }
  private hcuWorkOrderService = new HcuWorkOrderService();

  async getReview(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    return candidate;
  }

  async getDashboardSummary() {
    const effectiveRole = Role.VISA_TEAM;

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

    const pendingPerWorkflow = await Promise.all(
      workflowSteps.map(async (step) => {
        const formIdsForWorkflow = onboardingForms
          .filter((f) => f.workflowId === step.workflowId)
          .map((f) => f.id)
          .filter((id) => leEntryVisaCandidateIds.includes(id));

        if (formIdsForWorkflow.length === 0) return [];

        return this.workflowRepository.getFormsAtStepPendingRoleApproval({
          formIds: formIdsForWorkflow,
          currentStepOrder: step.stepOrder,
          role: effectiveRole,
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
    const workflowCodes = [
      "VISA_PROCESSING_LE_ENTRY_VISA",
      "VISA_PROCESSING_POEA",
    ];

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

    let filteredIds: string[];

    if (status) {
      let filteredFormIds: string[] = [];

      if (status === "PENDING") {
        const workflowSteps = await Promise.all(
          workflowCodes.map((workflowCode) =>
            this.workflowRepository.getWorkflowStepByCodeAndRole({
              workflowCode,
              role,
            }),
          ),
        );

        const pendingPerWorkflow = await Promise.all(
          workflowSteps.map(async (step) => {
            const formIdsForWorkflow = onboardingForms
              .filter((f) => f.workflowId === step.workflowId)
              .map((f) => f.id);

            if (formIdsForWorkflow.length === 0) return [];

            return this.workflowRepository.getFormsAtStepPendingRoleApproval({
              formIds: formIdsForWorkflow,
              currentStepOrder: step.stepOrder,
              role,
            });
          }),
        );

        filteredFormIds = pendingPerWorkflow.flat().map((r) => r.formId);
      } else {
        const txs = await this.workflowRepository.getLastApprovalTransactionPerForm(
          allCandidateIds,
          role,
          status,
        );
        filteredFormIds = txs.map((tx) => tx.formId);
      }

      filteredIds = await this.repository.getLeEntryVisaIdsByIds(filteredFormIds, nonDateFilters);
    } else {
      filteredIds = await this.repository.getLeEntryVisaIdsByIds(allCandidateIds, nonDateFilters);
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

if (pendingPoliceClearance) {
  filteredIds =
    await this.repository.filterIdsByNoPoliceClearanceDoc(filteredIds);
}

if (stageFilter && stageFilter !== "all") {
  const workflowForms =
    await this.workflowRepository.getFormsWithFullHistoryByIds(filteredIds);
  const candidatesForStage =
    await this.repository.getCandidatesForOnboardingStageByIds(filteredIds);
  const stageKeyByCandidateId =
    await this.onboardingStageService.computeCurrentStageKeys(
      candidatesForStage,
      workflowForms,
    );
  filteredIds = filteredIds.filter((id) =>
    stageKeyByCandidateId.get(id) === stageFilter,
  );
}

    const total = filteredIds.length;
const skip = (page - 1) * pageSize;
const pageIds = filteredIds.slice(skip, skip + pageSize);

const candidatesRaw =
  await this.repository.getAllCandidatesByIdsWithProfilePhoto(pageIds);

const { divisionMap, subdivisionMap } =
  await getDivisionAndSubdivisionNameMaps(
    candidatesRaw.map((candidate) => candidate.divisionCode),
    candidatesRaw.map((candidate) => candidate.subdivisionCode),
  );

const workflowForms =
  await this.workflowRepository.getFormsWithFullHistoryByIds(pageIds);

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

    const data = await Promise.all(
      candidatesRaw.map(
        async (c: (typeof candidatesRaw)[number] & { documents?: Array<{ fileKey: string }> }) => {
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
          const form = onboardingForms.find((f) => f.id === c.id);
          const workflow = workflowMap.get(c.id);
          return {
            ...rest,
            profilePhotoUrl,
             divisionName: divisionMap[c.divisionCode ?? ""] ?? null,
  subDivisionName:
    subdivisionMap[c.subdivisionCode ?? ""] ?? null,
            status: form?.status ?? (status as string),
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
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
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
      { header: "Employee No", key: "employeeNo", width: 16 },
      { header: "Full Name", key: "fullName", width: 28 },
      { header: "Name With Initials", key: "nameWithInitials", width: 24 },
      { header: "Email", key: "email", width: 32 },
      { header: "Contact Number", key: "contactNumber", width: 18 },
      { header: "Date Of Birth", key: "dateOfBirth", width: 16 },
      { header: "Gender", key: "gender", width: 12 },
      { header: "Marital Status", key: "maritalStatus", width: 16 },
      { header: "NIC / Passport ID", key: "nicOrPassport", width: 22 },
      { header: "Nationality", key: "nationality", width: 16 },
      { header: "Permanent Address", key: "permanentAddress", width: 36 },
      { header: "Residential Address", key: "residentialAddress", width: 36 },
      { header: "Country Of Residence", key: "countryOfResidence", width: 22 },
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
      { header: "Passport No", key: "passportNumber", width: 20 },
      { header: "Passport Place Issued", key: "passportPlaceIssued", width: 24 },
      { header: "Passport Date Issued", key: "passportDateIssued", width: 20 },
      { header: "Passport Date Expiry", key: "passportDateExpiry", width: 20 },
      { header: "Entry Visa Issued Date", key: "entryVisaIssuedDate", width: 22 },
      { header: "Entry Visa Reissued Date", key: "entryVisaReissuedDate", width: 24 },
      { header: "Landing Endorsement Type", key: "landingEndorsementType", width: 26 },
      { header: "Landing Endorsement Issued", key: "landingEndorsementIssuedDate", width: 28 },
      { header: "Residence Visa No", key: "residenceVisaNumber", width: 20 },
      { header: "Residence Visa Issued Date", key: "residenceVisaIssuedDate", width: 26 },
      { header: "Residence Visa Expiry Date", key: "residenceVisaExpiryDate", width: 26 },
      { header: "Health Check Appointment", key: "healthCheckAppointment", width: 26 },
      { header: "Health Check Result", key: "healthCheckResultStatus", width: 22 },
      { header: "POEA Clearance Date", key: "poeaClearanceDate", width: 22 },
      { header: "Flight Number", key: "flightNumber", width: 16 },
      { header: "Departure Date Time", key: "departureDateTime", width: 22 },
      { header: "Arrival Date Time", key: "arrivalDateTime", width: 22 },
      { header: "Status", key: "status", width: 14 },
    ];

    const headerRow = ws.getRow(1);
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    });

    const fmt = (d?: string | Date | null) =>
      d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
    const fmtDt = (d?: string | Date | null) =>
      d ? new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

    for (const c of candidates as any[]) {
      const vi = c.visaImmigration?.[0] ?? {};
      ws.addRow({
        employeeNo: c.employeeNo ?? "",
        fullName: c.fullName ?? "",
        nameWithInitials: c.nameWithInitials ?? "",
        email: c.email ?? "",
        contactNumber: c.contactNumber ?? "",
        dateOfBirth: fmt(c.dateOfBirth),
        gender: c.gender ?? "",
        maritalStatus: c.maritalStatus ?? "",
        nicOrPassport: c.nicOrPassport ?? "",
        nationality: c.nationality ?? "",
        permanentAddress: formatAddress(c.permanentAddress),
        residentialAddress: formatAddress(c.residentialAddress),
        countryOfResidence: c.countryOfResidence ?? "",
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
        passportNumber: vi.passportNumber ?? "",
        passportPlaceIssued: vi.passportPlaceIssued ?? "",
        passportDateIssued: fmt(vi.passportDateIssued),
        passportDateExpiry: fmt(vi.passportDateExpiry),
        entryVisaIssuedDate: fmt(vi.entryVisaIssuedDate),
        entryVisaReissuedDate: fmt(vi.entryVisaReissuedDate),
        landingEndorsementType: (vi.landingEndorsementType ?? "").replace(/_/g, " "),
        landingEndorsementIssuedDate: fmt(vi.landingEndorsementIssuedDate),
        residenceVisaNumber: vi.residenceVisaNumber ?? "",
        residenceVisaIssuedDate: fmt(vi.residenceVisaIssuedDate),
        residenceVisaExpiryDate: fmt(vi.residenceVisaExpiryDate),
        healthCheckAppointment: fmtDt(vi.healthCheckAppointment),
        healthCheckResultStatus: (vi.healthCheckResultStatus ?? "").replace(/_/g, " "),
        poeaClearanceDate: fmt(c.poeaClearanceDate),
        flightNumber: c.flightNumber ?? "",
        departureDateTime: fmtDt(c.departureDateTime),
        arrivalDateTime: fmtDt(c.arrivalDateTime),
        status: c.status ?? "",
      });
    }

    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  async approve(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string },
    comment?: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const hcuReceipt = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
        visaImmigrationId: null,
      },
      select: { id: true },
    });

    if (!hcuReceipt) {
      throw new ErrorHandler(
        "The candidate is not an active carder yet",
        400,
      );
    }

    return this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form?.workflowId as string,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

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

      if (!form) {
        throw new ErrorHandler("Form not found", 404);
      }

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

  async updateLePayment(
    candidateId: string,
    leIssuedDate: Date,
    file: Express.Multer.File,
    coverLetterFile: Express.Multer.File | undefined,
    userId: string,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    // ── Petty Cash pre-upload validation ──────────────────────────────
    const leBatch =
      await this.leWorkorderRepo.findBatchByCandidateId(candidateId);
    if (!leBatch) {
      throw new ErrorHandler(
        "Candidate is not assigned to any LE batch. Cannot upload payment slip.",
        400,
      );
    }

    const pettyCash = (leBatch as any).pettyCash;
    if (!pettyCash) {
      throw new ErrorHandler(
        "No petty cash record found for this LE batch. Please create and approve a petty cash request before uploading payment slips.",
        400,
      );
    }

    if (pettyCash.status === "PENDING") {
      throw new ErrorHandler(
        "Petty cash for this LE batch is still pending approval. It must be approved and issued before uploading payment slips.",
        400,
      );
    }
    if (pettyCash.status === "APPROVED") {
      throw new ErrorHandler(
        "Petty cash for this LE batch has been approved but not yet issued. It must be issued before uploading payment slips.",
        400,
      );
    }
    if (!["ISSUED"].includes(pettyCash.status)) {
      throw new ErrorHandler(
        `Petty cash for this LE batch has status "${pettyCash.status}". It must be approved and issued before uploading payment slips.`,
        400,
      );
    }

    // if(candidate.entryType !== EntryType.LE) {
    //   throw new ErrorHandler("Candidate is not LE", 400);
    // }

    const allVisaImmigrations =
      await this.candidateRepo.findAllVisaImmigrationsByCandidateId(
        candidateId,
      );
    if (!allVisaImmigrations.length) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    allVisaImmigrations.find(
        (vi) =>
          vi.relationWithCandidate === "SELF" ||
          vi.relationWithCandidate === null,
      ) ?? allVisaImmigrations[0];

    // if (
    //   candidate.entryType === EntryType.LE
    //   //  &&
    //   // selfVisaImmigration.landingEndorsementType !==
    //   // LandingEndorsementType.FIRST_ISSUANCE
    // ) {
    //   throw new ErrorHandler(
    //     "Candidate landing endorsement type is not First time",
    //     404,
    //   );
    // }

    // Read file buffers once, then clean up local temp files
    const fileBuffer = fs.readFileSync(file.path);
    fs.unlinkSync(file.path);

    let coverLetterBuffer: Buffer | undefined;
    if (coverLetterFile) {
      coverLetterBuffer = fs.readFileSync(coverLetterFile.path);
      fs.unlinkSync(coverLetterFile.path);
    }

    // Update LE issue date only for the SELF visa immigration record
    await prisma.candidateVisaImmigration.updateMany({
      where: {
        candidateId,
        OR: [
          { relationWithCandidate: "SELF" },
          { relationWithCandidate: null },
        ],
      },
      data: { landingEndorsementIssuedDate: leIssuedDate },
    });

    // Upload payment slip for SELF only
    const s3Key = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      DOCUMENT_TYPES.LE_PAYMENT_SLIP,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    const documents = [
      await this.candidateRepo.addCandidateDocument(candidateId, {
        documentType: DOCUMENT_TYPES.LE_PAYMENT_SLIP,
        fileName: `${DOCUMENT_TYPES.LE_PAYMENT_SLIP}`,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      }),
    ];

    // Upload LE cover letter for each visa immigration (self + dependents)
    if (coverLetterFile && coverLetterBuffer) {
      await Promise.all(
        allVisaImmigrations.map(async (vi) => {
          const isSelf =
            vi.relationWithCandidate === "SELF" ||
            vi.relationWithCandidate === null;

          const coverLetterKey = isSelf
            ? this.s3Service.generateEntityKey(
              "candidates",
              candidateId,
              DOCUMENT_TYPES.LE_COVER_LETTER,
            )
            : this.s3Service.generateEntityKey(
              "visa-immigration",
              vi.id,
              DOCUMENT_TYPES.LE_COVER_LETTER,
            );

          await this.s3Service.uploadFile({
            key: coverLetterKey,
            body: coverLetterBuffer!,
            contentType: coverLetterFile.mimetype,
          });

          if (isSelf) {
            return this.candidateRepo.addCandidateDocument(candidateId, {
              documentType: DOCUMENT_TYPES.LE_COVER_LETTER,
              fileName: `${DOCUMENT_TYPES.LE_COVER_LETTER}`,
              fileKey: coverLetterKey,
              fileSize: coverLetterFile.size,
              mimeType: coverLetterFile.mimetype,
            });
          } else {
            return this.candidateRepo.addCandidateDocument(
              candidateId,
              {
                documentType: DOCUMENT_TYPES.LE_COVER_LETTER,
                fileName:
                  `${vi.passportFullName} ${DOCUMENT_TYPES.LE_COVER_LETTER}`.toUpperCase(),
                fileKey: coverLetterKey,
                fileSize: coverLetterFile.size,
                mimeType: coverLetterFile.mimetype,
              },
              vi.id,
            );
          }
        }),
      );
    }

    // =======================================================
    // 🔔 NOTIFY DIVISION ER TO UPDATE HEALTH CHECK DATE
    // =======================================================

    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "LE Payment Uploaded",
      message: `LE payment slip has been uploaded for ${candidate.fullName}. Please update/set the health check date to proceed.`,
      candidateId: candidateId,
      event: "UPDATE_HEALTH_CHECK_DATE_REQUIRED",
      redirectUrl: `/division-er/le-arrival-hcu`,
      divisionCode: candidate.divisionCode,
    });

    if (candidate.subdivisionCode) {
      const subdivision = await prisma.subDivisions.findUnique({
        where: { lobCode: candidate.subdivisionCode },
        select: { divisionErId: true, divisionHeadId: true },
      });

      if (subdivision) {
        const userIds = [
          subdivision.divisionErId,
          subdivision.divisionHeadId,
        ].filter(Boolean) as string[];

        if (userIds.length > 0) {
          const divisionUsers = await prisma.user.findMany({
            where: { id: { in: userIds }, isActive: true },
            select: { email: true },
          });
          const divisionEmails = divisionUsers
            .map((u) => u.email)
            .filter(Boolean) as string[];

          if (divisionEmails.length > 0) {
            await emailQueueService.queueHealthCheckDateRequired({
              email: divisionEmails,
              employeeName:
                candidate.fullName || candidate.calledName || "Candidate",
            });
          }
        }
      }
    }

    // =======================================================
    // AUTO-SETTLE PETTY CASH WHEN ALL BATCH SLIPS UPLOADED
    // =======================================================
    if (pettyCash.status === "ISSUED") {
      const { total, withSlip } =
        await this.leWorkorderRepo.countBatchCandidatesWithPaymentSlip(
          leBatch.id,
        );

      if (total > 0 && withSlip === total) {
        await this.pettyCashService.settle(pettyCash.id, userId);
      }
    }

    return {
      visaImmigrations: allVisaImmigrations,
      documents,
    };
  }

  async updateDependantLePayment(
    candidateId: string,
    visaImmigrationId: string,
    leIssuedDate: Date,
    file: Express.Multer.File,
    _userId: string,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const vi =
      await this.candidateRepo.findVisaImmigrationById(visaImmigrationId);
    if (!vi || vi.candidateId !== candidateId) {
      throw new ErrorHandler("Visa immigration record not found", 404);
    }

    const fileBuffer = fs.readFileSync(file.path);
    fs.unlinkSync(file.path);

    // Update LE issue date for this dependant only
    await prisma.candidateVisaImmigration.update({
      where: { id: visaImmigrationId },
      data: { landingEndorsementIssuedDate: leIssuedDate },
    });

    const s3Key = this.s3Service.generateEntityKey(
      "visa-immigration",
      visaImmigrationId,
      DOCUMENT_TYPES.LE_PAYMENT_SLIP,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    await this.candidateRepo.addCandidateDocument(
      candidateId,
      {
        documentType: DOCUMENT_TYPES.LE_PAYMENT_SLIP,
        fileName:
          `${vi.passportFullName} ${DOCUMENT_TYPES.LE_PAYMENT_SLIP}`.toUpperCase(),
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
      visaImmigrationId,
    );

    return { success: true };
  }

  async uploadLeCoverLetter(
    candidateId: string,
    coverLetterFile: Express.Multer.File,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const coverLetterBuffer = fs.readFileSync(coverLetterFile.path);
    fs.unlinkSync(coverLetterFile.path);

    const coverLetterKey = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      DOCUMENT_TYPES.LE_COVER_LETTER,
    );

    await this.s3Service.uploadFile({
      key: coverLetterKey,
      body: coverLetterBuffer,
      contentType: coverLetterFile.mimetype,
    });

    await this.candidateRepo.addCandidateDocument(candidateId, {
      documentType: DOCUMENT_TYPES.LE_COVER_LETTER,
      fileName: `${DOCUMENT_TYPES.LE_COVER_LETTER}`,
      fileKey: coverLetterKey,
      fileSize: coverLetterFile.size,
      mimeType: coverLetterFile.mimetype,
    });

    return { success: true };
  }

  async uploadDependantLeCoverLetter(
    candidateId: string,
    visaImmigrationId: string,
    coverLetterFile: Express.Multer.File,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const vi =
      await this.candidateRepo.findVisaImmigrationById(visaImmigrationId);
    if (!vi || vi.candidateId !== candidateId) {
      throw new ErrorHandler("Visa immigration record not found", 404);
    }

    const coverLetterBuffer = fs.readFileSync(coverLetterFile.path);
    fs.unlinkSync(coverLetterFile.path);

    const coverLetterKey = this.s3Service.generateEntityKey(
      "visa-immigration",
      visaImmigrationId,
      DOCUMENT_TYPES.LE_COVER_LETTER,
    );

    await this.s3Service.uploadFile({
      key: coverLetterKey,
      body: coverLetterBuffer,
      contentType: coverLetterFile.mimetype,
    });

    await this.candidateRepo.addCandidateDocument(
      candidateId,
      {
        documentType: DOCUMENT_TYPES.LE_COVER_LETTER,
        fileName:
          `${vi.passportFullName} ${DOCUMENT_TYPES.LE_COVER_LETTER}`.toUpperCase(),
        fileKey: coverLetterKey,
        fileSize: coverLetterFile.size,
        mimeType: coverLetterFile.mimetype,
      },
      visaImmigrationId,
    );

    return { success: true };
  }

  async updateAppointmentStatus(
    candidateId: string,
    data: {
      healthCheckAppointment?: Date;
      healthCheckAppointmentTime?: string;
      healthCheckResultStatus?:
      | "PENDING"
      | "COMPLETED"
      | "APPROVED"
      | "REJECTED";
    },
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    await assertCandidateWorkflowActive(this.workflowRepository, candidateId);

    const visaImmigration =
      await this.candidateRepo.findVisaImmigrationByCandidateId(candidateId);
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    const user = await this.userRepository.findByEmail(candidate.email);
    if (!user) {
      throw new ErrorHandler("No user account found for candidate email", 404);
    }
    const employeeRole = await this.rolesRepository.findByName(Role.EMPLOYEE);
    if (!employeeRole) {
      throw new ErrorHandler("Employee role not found in system", 500);
    }

    const updatedVisaImmigration =
      await this.candidateRepo.updateVisaImmigration(visaImmigration.id, data);

    if (updatedVisaImmigration.healthCheckResultStatus === "APPROVED") {
      const user = await this.userRepository.findByEmail(candidate.email);
      if (!user) {
        throw new ErrorHandler(
          "No user account found for candidate email",
          404,
        );
      }
      const employeeRole = await this.rolesRepository.findByName(Role.EMPLOYEE);
      if (!employeeRole) {
        throw new ErrorHandler("Employee role not found in system", 500);
      }
      console.log("Confirming onboarding reviewer for candidate:", candidateId);
      await this.candidateRepo.confirmOnboardingReviewer(candidateId);

      // Mark candidate as active carder
      await this.candidateRepo.update(candidateId, { activeCarder: true });

      await this.userRolesRepository.removeAllRolesFromUser(user.id);
      await this.userRolesRepository.create({
        userId: user.id,
        roleId: employeeRole.id,
      });
      await this.userRepository.update(user.id, { role: Role.EMPLOYEE });

      // Shift candidate data to Employee Master Data table
      const employeeInput = mapCandidateToEmployeeInput(candidate);

      const onboardingForm = await this.workflowRepository.getOnboardingForm(candidateId);
      const isRejoin = !!(onboardingForm as any)?.isRejoin;

      if (isRejoin) {
        // Rejoin: update existing Employee record + assign new employeeNo/employeeId
        // Employee.id === candidateId always
        await this.employeeMasterDataService.updateEmployeeForRejoin(candidateId, employeeInput);
      } else {
        await this.employeeMasterDataService.createEmployee(employeeInput);
      }
    }

    return updatedVisaImmigration;
  }

  async updateRvPayment(
    employeeId: string,
    data: {
      residenceVisaApplicationType?: "FIRST_ISSUANCE" | "EXTENSION";
      residenceVisaIssuedDate?: Date;
      residenceVisaPaymentDate?: Date;
      residenceVisaValidityPeriod?: string;
      residenceVisaExpiryDate?: Date;
      residenceVisaNumber?: string;
      balancePeriodStatus?: "NOT_REQUIRED" | "REQUIRED";
    },
    paymentSlipFile: Express.Multer.File | undefined,
    rvStampFile: Express.Multer.File | undefined,
    userId: string,
  ) {
    const employee =
      await this.employeeMasterDataRepository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }
    await this.assertRenewalReachedRvRequest(employeeId);

    // ── Petty Cash pre-upload validation (only when uploading payment slip) ──
    let rvBatch: any = null;
    if (paymentSlipFile) {
      rvBatch = await this.rvWorkorderRepo.findBatchByEmployeeId(employeeId);
      if (!rvBatch) {
        throw new ErrorHandler(
          "Employee is not assigned to any RV batch. Cannot upload payment slip.",
          400,
        );
      }

      const pettyCash = (rvBatch as any).pettyCash;
      if (!pettyCash) {
        throw new ErrorHandler(
          "No petty cash record found for this RV batch. Please create and approve a petty cash request before uploading payment slips.",
          400,
        );
      }

      if (pettyCash.status === "PENDING") {
        throw new ErrorHandler(
          "Petty cash for this RV batch is still pending approval. It must be approved and issued before uploading payment slips.",
          400,
        );
      }
      if (pettyCash.status === "APPROVED") {
        throw new ErrorHandler(
          "Petty cash for this RV batch has been approved but not yet issued. It must be issued before uploading payment slips.",
          400,
        );
      }
      if (!["ISSUED", "SETTLED"].includes(pettyCash.status)) {
        throw new ErrorHandler(
          `Petty cash for this RV batch has status "${pettyCash.status}". It must be approved and issued before uploading payment slips.`,
          400,
        );
      }
    }

    const visaImmigration =
      await this.employeeMasterDataRepository.findVisaImmigrationByEmployeeId(
        employeeId,
      );
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this Employee",
        404,
      );
    }

    // Upload RV payment slip to S3 if provided
    let paymentSlipDocument = null;
    if (paymentSlipFile) {
      const paymentSlipBuffer = fs.readFileSync(paymentSlipFile.path);
      const paymentSlipS3Key = this.s3Service.generateEntityKey(
        "employees",
        employeeId,
        `${DOCUMENT_TYPES.RV_PAYMENT_SLIP}`,
      );

      await this.s3Service.uploadFile({
        key: paymentSlipS3Key,
        body: paymentSlipBuffer,
        contentType: paymentSlipFile.mimetype,
      });

      fs.unlinkSync(paymentSlipFile.path);

      paymentSlipDocument =
        await this.employeeMasterDataRepository.addEmployeeDocument(
          employeeId,
          {
            documentType: DOCUMENT_TYPES.RV_PAYMENT_SLIP,
            fileName: `${DOCUMENT_TYPES.RV_PAYMENT_SLIP}.pdf`,
            fileKey: paymentSlipS3Key,
            fileSize: paymentSlipFile.size,
            mimeType: paymentSlipFile.mimetype,
            contractEndDate: employee.contractEndDate,
          },
        );
    }

    // Upload RV stamp to S3 if provided
    let rvStampDocument = null;
    if (rvStampFile) {
      const rvStampBuffer = fs.readFileSync(rvStampFile.path);
      const rvStampS3Key = this.s3Service.generateEntityKey(
        "employees",
        employeeId,
        `${DOCUMENT_TYPES.RV_STAMP}`,
      );

      await this.s3Service.uploadFile({
        key: rvStampS3Key,
        body: rvStampBuffer,
        contentType: rvStampFile.mimetype,
      });

      fs.unlinkSync(rvStampFile.path);

      rvStampDocument =
        await this.employeeMasterDataRepository.addEmployeeDocument(
          employeeId,
          {
            documentType: DOCUMENT_TYPES.RV_STAMP,
            fileName: `${DOCUMENT_TYPES.RV_STAMP}.pdf`,
            fileKey: rvStampS3Key,
            fileSize: rvStampFile.size,
            mimeType: rvStampFile.mimetype,
            contractEndDate: employee.contractEndDate,
          },
        );
    }

    // Update residence visa fields
    const updatedVisaImmigration =
      await this.employeeMasterDataRepository.updateVisaImmigration(
        visaImmigration.id,
        data,
      );

    // Send passport collection email to candidate
    if (employee.email) {
      const division = employee.divisionCode
        ? await this.divisionsRepository.getDivisionByCode(
          employee.divisionCode,
        )
        : null;

      await emailQueueService.queuePassportCollection({
        email: employee.email,
        candidateName: employee.fullName || employee.calledName || "Employee",
        companyName: division?.companyName || "the Company",
      });
    }

    // =======================================================
    // AUTO-SETTLE PETTY CASH WHEN ALL BATCH SLIPS UPLOADED
    // =======================================================
    if (paymentSlipFile && rvBatch) {
      const pettyCash = (rvBatch as any).pettyCash;
      if (pettyCash?.status === "ISSUED") {
        const { total, withSlip } =
          await this.rvWorkorderRepo.countBatchEmployeeWithPaymentSlip(
            rvBatch.id,
          );

        if (total > 0 && withSlip === total) {
          await this.pettyCashService.settle(pettyCash.id, userId);
        }
      }
    }

    // =======================================================
    // 📧 SEND PASSPORT COLLECTION EMAIL TO SUBDIVISION USERS
    // =======================================================
    if (employee.subdivisionCode) {
      const subdivisionEmails =
        await this.divisionsRepository.getAllSubdivisionEmailsByLobCode(
          employee.subdivisionCode,
        );

      if (subdivisionEmails) {
        const division = employee.divisionCode
          ? await this.divisionsRepository.getDivisionByCode(
            employee.divisionCode,
          )
          : null;

        const recipientEmails = [
          employee.email,
          subdivisionEmails.divisionErEmail,
          subdivisionEmails.divisionHeadEmail,
          subdivisionEmails.hrbpEmail,
          subdivisionEmails.hrbpHeadEmail,
        ].filter((e): e is string => Boolean(e));

        for (const email of recipientEmails) {
          await emailQueueService.queuePassportCollection({
            email,
            candidateName:
              employee.fullName || employee.calledName || "Employee",
            companyName: division?.companyName || "the Company",
          });
        }
      }
    }

    return {
      visaImmigration: updatedVisaImmigration,
      paymentSlipDocument,
      rvStampDocument,
    };
  }

  async updateDependantRvPayment(
    visaImmigrationId: string,
    paymentSlipFile: Express.Multer.File | undefined,
    rvStampFile: Express.Multer.File | undefined,
    data: Record<string, any> = {},
  ) {
    const visaImmigration =
      await this.employeeMasterDataRepository.findVisaImmigrationById(
        visaImmigrationId,
      );
    if (!visaImmigration) {
      throw new ErrorHandler("Visa immigration record not found", 404);
    }

    const { employee } = visaImmigration;

    let paymentSlipDocument = null;
    if (paymentSlipFile) {
      const buffer = fs.readFileSync(paymentSlipFile.path);
      const s3Key = this.s3Service.generateEntityKey(
        "visa-immigration",
        visaImmigrationId,
        `${DOCUMENT_TYPES.RV_PAYMENT_SLIP}`,
      );

      await this.s3Service.uploadFile({
        key: s3Key,
        body: buffer,
        contentType: paymentSlipFile.mimetype,
      });

      fs.unlinkSync(paymentSlipFile.path);

      paymentSlipDocument =
        await this.employeeMasterDataRepository.addEmployeeDocument(
          employee.id,
          {
            documentType: DOCUMENT_TYPES.RV_PAYMENT_SLIP,
            fileName: `${DOCUMENT_TYPES.RV_STAMP}.pdf`,
            fileKey: s3Key,
            fileSize: paymentSlipFile.size,
            mimeType: paymentSlipFile.mimetype,
            contractEndDate: employee.contractEndDate,
          },
          visaImmigrationId,
        );
    }

    let rvStampDocument = null;
    if (rvStampFile) {
      const buffer = fs.readFileSync(rvStampFile.path);
      const s3Key = this.s3Service.generateEntityKey(
        "visa-immigration",
        visaImmigrationId,
        `${DOCUMENT_TYPES.RV_STAMP}`,
      );

      await this.s3Service.uploadFile({
        key: s3Key,
        body: buffer,
        contentType: rvStampFile.mimetype,
      });

      fs.unlinkSync(rvStampFile.path);

      rvStampDocument =
        await this.employeeMasterDataRepository.addEmployeeDocument(
          employee.id,
          {
            documentType: DOCUMENT_TYPES.RV_STAMP,
            fileName: `${DOCUMENT_TYPES.RV_STAMP}.pdf`,
            fileKey: s3Key,
            fileSize: rvStampFile.size,
            mimeType: rvStampFile.mimetype,
            contractEndDate: employee.contractEndDate,
          },
          visaImmigrationId,
        );
    }

    // Update RV detail fields on the visa immigration record if provided
    if (Object.keys(data).length > 0) {
      await this.employeeMasterDataRepository.updateVisaImmigration(
        visaImmigrationId,
        data,
      );
    }

    return { paymentSlipDocument, rvStampDocument };
  }

  async updateEntryVisaPayment(
    candidateId: string,
    entryVisaIssuedDate: Date,
    file: Express.Multer.File,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }
    if (candidate.entryType !== EntryType.ENTRY_VISA) {
      throw new ErrorHandler("Candidate entry type is not entry visa", 404);
    }

    const visaImmigration =
      await this.candidateRepo.findVisaImmigrationByCandidateId(candidateId);
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    // Upload entry visa payment slip to S3
    const fileBuffer = fs.readFileSync(file.path);
    const s3Key = this.s3Service.generateEntityKey(
      candidateId,
      "ENTRY_VISA_PAYMENT_SLIP",
      "candidates",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    // Clean up local temp file
    fs.unlinkSync(file.path);

    // Update entry visa issued date
    const updatedVisaImmigration =
      await this.candidateRepo.updateVisaImmigration(visaImmigration.id, {
        entryVisaIssuedDate,
      });

    // Create document record
    const document = await this.candidateRepo.addCandidateDocument(
      candidateId,
      {
        documentType: "ENTRY_VISA_PAYMENT_SLIP",
        fileName: "ENTRY_VISA_PAYMENT_SLIP",
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
    );

    return {
      visaImmigration: updatedVisaImmigration,
      document,
    };
  }

  async updateEntryVisaReissuePayment(
    candidateId: string,
    entryVisaReissuedDate: Date,
    file: Express.Multer.File,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const visaImmigration =
      await this.candidateRepo.findVisaImmigrationByCandidateId(candidateId);
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }
    if (visaImmigration.entryVisaIssuedDate === null) {
      throw new ErrorHandler("Entry visa is not issued", 404);
    }

    // Upload entry visa reissue payment slip to S3
    const fileBuffer = fs.readFileSync(file.path);
    const s3Key = this.s3Service.generateEntityKey(
      candidateId,
      "ENTRY_VISA_REISSUE_PAYMENT_SLIP",
      "candidates",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    // Clean up local temp file
    fs.unlinkSync(file.path);

    // Update entry visa reissued date
    const updatedVisaImmigration =
      await this.candidateRepo.updateVisaImmigration(visaImmigration.id, {
        entryVisaReissuedDate,
      });

    // Create document record
    const document = await this.candidateRepo.addCandidateDocument(
      candidateId,
      {
        documentType: "ENTRY_VISA_REISSUE_PAYMENT_SLIP",
        fileName: "ENTRY_VISA_REISSUE_PAYMENT_SLIP",
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
    );

    return {
      visaImmigration: updatedVisaImmigration,
      document,
    };
  }

  async updateLeReissuePayment(
    candidateId: string,
    leReissuedDate: Date,
    file: Express.Multer.File,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    // if(candidate.entryType !== EntryType.LE)  {
    //   throw new ErrorHandler("Candidate entry type is not LE", 404);
    // }
    if (
      candidate.visaImmigration[0].landingEndorsementType !==
      LandingEndorsementType.REAPPLY
    ) {
      throw new ErrorHandler(
        "Candidate landing endorsement type is not REAPPLY",
        404,
      );
    }

    const visaImmigration =
      await this.candidateRepo.findVisaImmigrationByCandidateId(candidateId);
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    // Upload payment slip to S3
    const fileBuffer = fs.readFileSync(file.path);
    const s3Key = this.s3Service.generateEntityKey(
      candidateId,
      "REISSUE_PAYMENT_SLIP",
      "candidates",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    // Clean up local temp file
    fs.unlinkSync(file.path);

    // Update LE reissue date
    const updatedVisaImmigration =
      await this.candidateRepo.updateVisaImmigration(visaImmigration.id, {
        landingEndorsementReissuedDate: leReissuedDate,
      });

    // Create document record
    const document = await this.candidateRepo.addCandidateDocument(
      candidateId,
      {
        documentType: "REISSUE_PAYMENT_SLIP",
        fileName: "REISSUE_PAYMENT_SLIP",
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
    );

    return {
      visaImmigration: updatedVisaImmigration,
      document,
    };
  }

  async markPassportCollected(employeeId: string) {
    const employee =
      await this.employeeMasterDataRepository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }
    await this.assertRenewalReachedRvRequest(employeeId);

    // Update dependant visa records
    await this.employeeMasterDataRepository.updateDependantVisaImmigrations(
      employeeId,
      {
        isPassportCollected: true,
        isPassportHandOvered: true,
      },
    );

    // Update main candidate record
    const updatedCandidate = await this.employeeMasterDataRepository.update(
      employeeId,
      {
        isPassportCollected: true,
        isPassportHandOvered: true,
      },
    );

    // =======================================================
    // 🔔 NOTIFY CANDIDATE - PASSPORT HANDOVER COMPLETED
    // =======================================================

    const user = await this.userRepository.findByEmail(employee.email);
    if (user) {
      await this.appNotificationService.notifyUserById(user.id, {
        title: "Passport Handover Completed",
        message: `Dear ${employee.fullName}, your passport handover process has been successfully completed.`,
        candidateId: employeeId,
        event: "PASSPORT_HANDOVER_COMPLETED",
        redirectUrl: `/employee/dashboard`,
      });
    }

    return updatedCandidate;
  }

  async markDependantPassportCollected(visaImmigrationId: string) {
    const visaImmigration =
      await this.employeeMasterDataRepository.findVisaImmigrationById(
        visaImmigrationId,
      );
    if (!visaImmigration) {
      throw new ErrorHandler("Visa immigration record not found", 404);
    }

    return this.employeeMasterDataRepository.updateVisaImmigration(
      visaImmigrationId,
      {
        isPassportCollected: true,
      },
    );
  }

  async getCandidatesForHcuAppointment() {
    return this.candidateRepo.getCandidatesForHcuAppointment(false);
  }

  async uploadHcuBookingDetails(
    candidateId: string,
    file: Express.Multer.File,
    scope?: string,
    bookedAppointmentTime?: string,
  ) {
    const bookingFileExt =
      file.mimetype === "image/jpeg" || file.mimetype === "image/jpg"
        ? "jpg"
        : file.mimetype === "image/png"
          ? "png"
          : "pdf";

    /* ── EMPLOYEE batch ── */
    if (scope === "EMPLOYEE") {
      const employee = await prisma.employee.findUnique({
        where: { id: candidateId, isDeleted: false },
      });
      if (!employee) throw new ErrorHandler("Employee not found", 404);

      const employeeVisas = await prisma.employeeVisaImmigration.findMany({
        where: { employeeId: candidateId },
      });
      const employeeSelfVi =
        employeeVisas.find(
          (vi) =>
            vi.relationWithCandidate === "SELF" ||
            vi.relationWithCandidate === null,
        ) ?? employeeVisas[0];
      if (!employeeSelfVi) {
        throw new ErrorHandler(
          "Visa immigration record not found for this employee",
          404,
        );
      }
      // Division ER can upload booking ticket first.
      // Only enforce health-check proposal when a booked slot is being confirmed.
      if (
        bookedAppointmentTime?.trim() &&
        !employeeSelfVi.healthCheckAppointment
      ) {
        throw new ErrorHandler(
          "Health check appointment date must be set by Division ER before booking an HCU slot. Please update health check date and proposed times first.",
          400,
        );
      }
      const normalizedBookedEmployee = bookedAppointmentTime?.trim()
        ? assertBookedSlotAgainstDivisionErProposals(
          employeeSelfVi.healthCheckAppointmentTime,
          bookedAppointmentTime,
        )
        : null;

      // A slot time means Visa Team is confirming the HCU appointment; no slot
      // time means Division is just attaching the air/booking ticket.
      const isBookingConfirmationEmployee = !!normalizedBookedEmployee;
      const uploadDocTypeEmployee = isBookingConfirmationEmployee
        ? DOCUMENT_TYPES.HEALTH_CHECK_BOOKING
        : DOCUMENT_TYPES.AIR_TICKET;

      // Check the employee can go into an HCU batch before saving anything,
      // so a failure doesn't leave the slot confirmed with no batch.
      if (isBookingConfirmationEmployee) {
        await this.hcuWorkOrderService.assertEmployeeCanJoinBatch(
          employee.divisionCode,
          candidateId,
          "EMPLOYEE",
          "RENEWAL",
        );
      }

      const fileBuffer = fs.readFileSync(file.path);
      const s3Key = this.s3Service.generateEntityKey(
        "employees",
        candidateId,
        uploadDocTypeEmployee,
        undefined,
        bookingFileExt,
      );

      await this.s3Service.uploadFile({
        key: s3Key,
        body: fileBuffer,
        contentType: file.mimetype,
      });
      fs.unlinkSync(file.path);

      // Create document record for the employee
      const document =
        await this.employeeMasterDataRepository.addEmployeeDocument(
          employee.id,
          {
            documentType: uploadDocTypeEmployee,
            fileName: uploadDocTypeEmployee,
            fileKey: s3Key,
            fileSize: file.size,
            mimeType: file.mimetype,
            contractEndDate: employee.contractEndDate,
          },
          isBookingConfirmationEmployee ? undefined : employeeSelfVi.id,
        );

      // Only mark as booked when Visa Team submits a selected slot.
      if (normalizedBookedEmployee) {
        await prisma.employee.update({
          where: { id: candidateId },
          data: { hcuAppointmentConfirm: true },
        });
        await prisma.employeeVisaImmigration.updateMany({
          where: { employeeId: candidateId, relationWithCandidate: "SELF" },
          data: {
            hcuAppointmentConfirm: true,
            hcuBookedAppointmentTime: normalizedBookedEmployee,
          },
        });

        // Slot confirmed by Visa Team: push the employee into an
        // EMPLOYEE/RENEWAL HCU batch.
        await this.hcuWorkOrderService.addEmployeeWithBatch(
          employee.divisionCode,
          employee.subdivisionCode ?? null,
          candidateId,
          "RENEWAL",
        );
      }

      return { document };
    }

    /* ── DEPENDANT: candidateId here is the employee visa immigration id ── */
    if (scope === "DEPENDANT") {
      const visaImmigration = await prisma.employeeVisaImmigration.findUnique({
        where: { id: candidateId },
      });
      if (!visaImmigration) throw new ErrorHandler("Dependant not found", 404);

      // Division ER can upload booking ticket first.
      // Only enforce health-check proposal when a booked slot is being confirmed.
      if (
        bookedAppointmentTime?.trim() &&
        !visaImmigration.healthCheckAppointment
      ) {
        throw new ErrorHandler(
          "Health check appointment date must be set by Division ER before booking an HCU slot. Please update health check date and proposed times first.",
          400,
        );
      }
      const normalizedBookedDependant = bookedAppointmentTime?.trim()
        ? assertBookedSlotAgainstDivisionErProposals(
          visaImmigration.healthCheckAppointmentTime,
          bookedAppointmentTime,
        )
        : null;

      const isBookingConfirmationDependant = !!normalizedBookedDependant;
      const uploadDocTypeDependant = isBookingConfirmationDependant
        ? DOCUMENT_TYPES.HEALTH_CHECK_BOOKING
        : DOCUMENT_TYPES.AIR_TICKET;

      // If this confirms the employee's last pending dependant, the employee
      // goes into a dependant HCU batch. Check that is possible before saving
      // anything, so a failure doesn't leave the slot confirmed with no batch.
      let dependantEmployee: { divisionCode: string; subdivisionCode: string | null } | null = null;
      if (isBookingConfirmationDependant) {
        const otherUnconfirmed = await prisma.employeeVisaImmigration.count({
          where: {
            employeeId: visaImmigration.employeeId,
            relationWithCandidate: { not: "SELF" },
            id: { not: candidateId },
            OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }],
          },
        });
        if (otherUnconfirmed === 0) {
          dependantEmployee = await prisma.employee.findUnique({
            where: { id: visaImmigration.employeeId },
            select: { divisionCode: true, subdivisionCode: true },
          });
          if (!dependantEmployee) throw new ErrorHandler("Employee not found for this dependant", 404);
          await this.hcuWorkOrderService.assertEmployeeCanJoinBatch(
            dependantEmployee.divisionCode,
            visaImmigration.employeeId,
            "DEPENDANT",
          );
        }
      }

      const fileBuffer = fs.readFileSync(file.path);
      const s3Key = this.s3Service.generateEntityKey(
        "visa-immigration",
        candidateId,
        uploadDocTypeDependant,
        undefined,
        bookingFileExt,
      );

      await this.s3Service.uploadFile({
        key: s3Key,
        body: fileBuffer,
        contentType: file.mimetype,
      });
      fs.unlinkSync(file.path);

      const document = await this.employeeMasterDataRepository.addEmployeeDocument(
        visaImmigration.employeeId,
        {
          documentType: uploadDocTypeDependant,
          fileName: uploadDocTypeDependant,
          fileKey: s3Key,
          fileSize: file.size,
          mimeType: file.mimetype,
        },
        candidateId,
      );

      if (normalizedBookedDependant) {
        await prisma.employeeVisaImmigration.update({
          where: { id: candidateId },
          data: {
            hcuAppointmentConfirm: true,
            hcuBookedAppointmentTime: normalizedBookedDependant,
          },
        });

        // Once every dependant of this employee has their HCU slot confirmed,
        // push the employee into the HCU batch (batchType DEPENDANT). The
        // pre-save count above can miss this when several dependants are
        // confirmed in parallel, so re-check after saving under a lock.
        const batchEmployee =
          dependantEmployee ??
          (await prisma.employee.findUnique({
            where: { id: visaImmigration.employeeId },
            select: { divisionCode: true, subdivisionCode: true },
          }));
        if (batchEmployee) {
          await this.hcuWorkOrderService.pushEmployeeToDependantBatchIfComplete(
            batchEmployee.divisionCode,
            batchEmployee.subdivisionCode ?? null,
            visaImmigration.employeeId,
          );
        }
      }

      return { document };
    }

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const allVisaImmigrations =
      await this.candidateRepo.findAllVisaImmigrationsByCandidateId(
        candidateId,
      );
    const visaImmigration =
      allVisaImmigrations?.find(
        (vi) =>
          vi.relationWithCandidate === "SELF" ||
          vi.relationWithCandidate === null,
      ) ?? allVisaImmigrations?.[0];
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    // Require LE payment slip before HCU booking upload
    const documents =
      await this.candidateRepo.getDocumentsByCandidateId(candidateId);
    const hasLePaymentSlip = documents.some(
      (d) => d.documentType === DOCUMENT_TYPES.LE_PAYMENT_SLIP,
    );
    if (!hasLePaymentSlip) {
      throw new ErrorHandler(
        "LE payment slip must be uploaded before HCU booking. Please upload the payment slip first.",
        400,
      );
    }

    // Division ER can upload booking ticket first.
    // Only enforce health-check proposal when a booked slot is being confirmed.
    if (
      bookedAppointmentTime?.trim() &&
      !visaImmigration.healthCheckAppointment
    ) {
      throw new ErrorHandler(
        "Health check appointment date must be set by Division ER before booking an HCU slot. Please update health check date and proposed times first.",
        400,
      );
    }
    const hasArrival =
      !!candidate.arrivalDateTime ||
      (visaImmigration as { arrivalDateToSriLanka?: Date })
        .arrivalDateToSriLanka;
    if (!hasArrival) {
      throw new ErrorHandler(
        "Arrival date must be set by Division ER before uploading HCU booking. Please ask Division ER to update arrival date and health check date.",
        400,
      );
    }

    const normalizedBooked = bookedAppointmentTime?.trim()
      ? assertBookedSlotAgainstDivisionErProposals(
        visaImmigration.healthCheckAppointmentTime,
        bookedAppointmentTime,
      )
      : null;

    // A slot time means Visa Team is confirming the HCU appointment; no slot
    // time means Division is just attaching the air/booking ticket.
    const isBookingConfirmation = !!normalizedBooked;
    const uploadDocType = isBookingConfirmation
      ? DOCUMENT_TYPES.HEALTH_CHECK_BOOKING
      : DOCUMENT_TYPES.AIR_TICKET;

    // Stop a stale page from confirming again (and saving a second booking) once
    // the candidate is already in an HCU batch.
    if (isBookingConfirmation) {
      await this.hcuWorkOrderService.assertCandidateNotInBatch(candidateId);
    }

    // Upload the booking confirmation / air ticket document to S3
    const fileBuffer = fs.readFileSync(file.path);
    const s3Key = isBookingConfirmation
      ? this.s3Service.generateEntityKey(
        "candidates",
        candidateId,
        uploadDocType,
        undefined,
        bookingFileExt,
      )
      : this.s3Service.generateEntityKey(
        "visa-immigration",
        visaImmigration.id,
        uploadDocType,
        undefined,
        bookingFileExt,
      );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    // Clean up local temp file
    fs.unlinkSync(file.path);

    // Create document record for the candidate
    const document = await this.candidateRepo.addCandidateDocument(
      candidateId,
      {
        documentType: uploadDocType,
        fileName: uploadDocType,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
      isBookingConfirmation ? undefined : visaImmigration.id,
    );

    if (normalizedBooked) {
      // Mark HCU booking confirmed only when a slot was selected/booked.
      await this.candidateRepo.update(candidateId, {
        hcuAppointmentConfirm: true,
      });
    }

    // Upload booking document and mark hcuAppointmentConfirm for all dependents
    // Must exclude null (which means SELF) as well as the explicit "SELF" value.


    if (normalizedBooked) {
      await this.candidateRepo.updateSelfVisaImmigrationByCandidateId(
        candidateId,
        {
          hcuAppointmentConfirm: true,
          hcuBookedAppointmentTime: normalizedBooked,
        },
      );

      // Push candidate into the HCU onboarding batch
      if (candidate.divisionCode) {
        await this.hcuWorkOrderService.addCandidateWithBatch(
          candidate.divisionCode,
          candidate.subdivisionCode ?? null,
          candidateId,
        );
      }
    }

    return {
      document,
    };
  }
}
