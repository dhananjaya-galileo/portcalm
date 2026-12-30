import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import { Role } from "../../../config/roles";
import ExcelJS from "exceljs";
import {
  ApprovalAction,
} from "../../../../prisma/generated/prisma/enums";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { S3Service } from "../../../services/s3.service";
import { CandidateService } from "../../onboarding/services/candidate.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { formatContractEndDateForExport } from "../utils/exportDate";
import { formatAddress } from "../../../utils/address.util";

export class VisaApprovalService extends BaseService {
  private repository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private candidateRepo = new CandidateRepository();
  private s3Service = new S3Service();
  private appNotificationService = new AppNotificationService();
  private divisionsRepository = new DivisionsRepository();
  private userRepository = new UserRepository();

  async getReview(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    return candidate;
  }

  async getAllCandidateForOnboarding(params: {
  userId: string;
  role: string;
  status?: ApprovalAction;
  page?: number;
  limit?: number;
  search?: string;
  entryType?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  employmentType?: string;
  pendingPoliceClearance?: boolean;
  createdFrom?: Date;
  createdTo?: Date;
  stageFilter?: string;
  /** Only these candidates (the records behind a dashboard stat card). */
  onlyIds?: string[];
}) {
  const {
    userId: _userId,
    role,
    status,
    page = 1,
    limit = 10,
    search = "",
    entryType: entryTypeFilter = "",
    divisionCode,
    subdivisionCode,
    nationality,
    employmentType,
    pendingPoliceClearance = false,
    createdFrom,
    createdTo,
    stageFilter,
  } = params;

  const getCurrentStep =
    await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: "VISA_PROCESSING_LE_ENTRY_VISA",
      role,
    });

  const onlyIds = params.onlyIds && new Set(params.onlyIds);
  const onboardingForms = (
    await this.workflowRepository.getFormsByCandidateType("EXPAT")
  ).filter((form) => !onlyIds || onlyIds.has(form.id));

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

  // ✅ Filter LE / ENTRY_VISA only
  let leEntryVisaCandidates = candidates.filter(
    (candidate) =>
      candidate.entryType === "LE" || candidate.entryType === "ENTRY_VISA",
  );

  if (status) {
    let filteredCandidates;

    if (status === "PENDING") {
      filteredCandidates =
        await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
          formIds: candidateIds,
          currentStepOrder: getCurrentStep.stepOrder,
        });
    } else {
      filteredCandidates =
        await this.workflowRepository.getLastApprovalTransactionPerForm(
          candidateIds,
          role,
          status,
        );
    }

    const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

    leEntryVisaCandidates = leEntryVisaCandidates.filter((candidate) =>
      formIdSet.has(candidate.id),
    );

    if (status === "PENDING") {
      const clearedIds = await this.repository.getCandidateIdsWithApprovedPoliceClearance(
        leEntryVisaCandidates.map((c) => c.id),
      );
      const clearedSet = new Set(clearedIds);
      leEntryVisaCandidates = leEntryVisaCandidates.filter((c) => clearedSet.has(c.id));
    }
  }

  let resultList = leEntryVisaCandidates.map((candidate) => {
    const form = onboardingForms.find((f) => f.id === candidate.id);

    if (!form) {
      return {
        ...candidate,
        timeline: [],
        currentStep: null,
      };
    }

    return {
      ...candidate,
      status: form.status,
    };
  });

  // Apply stage filter (if provided)
  // Get workflow history once
const workflowForms =
  await this.workflowRepository.getFormsWithFullHistoryByIds(
    resultList.map((c) => c.id),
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

// Apply stage filter
if (stageFilter) {
  resultList = resultList.filter((candidate) => {
    const workflow = workflowMap.get(candidate.id);
    return workflow?.currentWorkflowStage === stageFilter;
  });
}

  // Apply search filter
  if (search) {
    const q = search.toLowerCase();
    resultList = resultList.filter((c) => {
      const id = (c.id ?? "").toLowerCase();
      const emp = ((c as { employeeId?: string }).employeeId ?? "")
        .toLowerCase();
      const name = ((c as { fullName?: string }).fullName ?? "").toLowerCase();
      const nameWithInitials =
        ((c as { nameWithInitials?: string }).nameWithInitials ?? "").toLowerCase();
      const email = ((c as { email?: string }).email ?? "").toLowerCase();
      const nationality =
        ((c as { nationality?: string }).nationality ?? "").toLowerCase();
      const pos =
        ((c as { positionAppliedFor?: string }).positionAppliedFor ?? "").toLowerCase();
      const passport =
        ((c as { nicOrPassport?: string }).nicOrPassport ?? "").toLowerCase();
      return (
        id.includes(q) ||
        emp.includes(q) ||
        name.includes(q) ||
        nameWithInitials.includes(q) ||
        email.includes(q) ||
        nationality.includes(q) ||
        pos.includes(q) ||
        passport.includes(q)
      );
    });
  }

  // Apply entryType filter
  if (entryTypeFilter) {
    resultList = resultList.filter(
      (c) => (c.entryType ?? "") === entryTypeFilter,
    );
  }

  // Apply division filter
  if (divisionCode) {
    resultList = resultList.filter(
      (c) => c.divisionCode === divisionCode,
    );
  }

  // Apply subdivision filter
  if (subdivisionCode) {
    resultList = resultList.filter(
      (c) => c.subdivisionCode === subdivisionCode,
    );
  }

  // Apply nationality filter
  if (nationality) {
    resultList = resultList.filter(
      (c) => (c as { nationality?: string }).nationality === nationality,
    );
  }

  // Apply employment type filter
  if (employmentType) {
    resultList = resultList.filter(
      (c) => (c as { employmentType?: string }).employmentType === employmentType,
    );
  }

  // Day / month filter — scoped to the Division Head's APPROVED transaction date.
  if (createdFrom || createdTo) {
    const approvedIds = await this.workflowRepository.getFormIdsApprovedByDivisionHeadInDateRange(
      createdFrom,
      createdTo,
      resultList.map((c) => c.id),
    );
    const approvedSet = new Set(approvedIds);
    resultList = resultList.filter((c) => approvedSet.has(c.id));
  }

  // Pending Police Clearance filter — candidates with no police clearance document uploaded at all.
  if (pendingPoliceClearance) {
    const noClearanceIds = await this.candidateRepo.filterIdsByNoPoliceClearanceDoc(
      resultList.map((c) => c.id),
    );
    const noClearanceSet = new Set(noClearanceIds);
    resultList = resultList.filter((c) => noClearanceSet.has(c.id));
  }

  const totalCount = resultList.length;
const totalPages = Math.ceil(totalCount / limit) || 1;
const offset = (page - 1) * limit;

let data = resultList.slice(offset, offset + limit);

const { divisionMap, subdivisionMap } =
  await getDivisionAndSubdivisionNameMaps(
    data.map((candidate) => candidate.divisionCode),
    data.map((candidate) => candidate.subdivisionCode),
  );

data = data.map((candidate) => {
  const workflow = workflowMap.get(candidate.id);

  return {
    ...candidate,
    divisionName: divisionMap[candidate.divisionCode ?? ""] ?? null,
    subDivisionName:
      subdivisionMap[candidate.subdivisionCode ?? ""] ?? null,
    currentWorkflowStage: workflow?.currentWorkflowStage ?? null,
    receivedFrom: workflow?.receivedFrom ?? null,
    receivedAt: workflow?.receivedAt ?? null,
  };
});

return {
  data,
  pagination: {
    totalCount,
    totalPages,
    currentPage: page,
    limit,
  },
};
}

  /** Exports the reviewer's filtered candidate list as an Excel workbook.
   * Accepts the same filters as getAllCandidateForOnboarding so the export
   * always matches whatever search/filters are active on screen. */
  async exportCandidatesExcel(params: {
    userId: string;
    role: string;
    status?: ApprovalAction;
    search?: string;
    entryType?: string;
    divisionCode?: string;
    subdivisionCode?: string;
    nationality?: string;
    employmentType?: string;
    pendingPoliceClearance?: boolean;
    createdFrom?: Date;
    createdTo?: Date;
    stageFilter?: string;
    onlyIds?: string[];
  }): Promise<Buffer> {
    const result = await this.getAllCandidateForOnboarding({
      ...params,
      page: 1,
      limit: Number.MAX_SAFE_INTEGER,
    });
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
      {
        header: "Passport Place Issued",
        key: "passportPlaceIssued",
        width: 24,
      },
      { header: "Passport Date Issued", key: "passportDateIssued", width: 20 },
      { header: "Passport Date Expiry", key: "passportDateExpiry", width: 20 },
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
      { header: "POEA Clearance Date", key: "poeaClearanceDate", width: 22 },
      { header: "Flight Number", key: "flightNumber", width: 16 },
      { header: "Departure Date Time", key: "departureDateTime", width: 22 },
      { header: "Arrival Date Time", key: "arrivalDateTime", width: 22 },
      { header: "Status", key: "status", width: 14 },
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
        landingEndorsementType: (vi.landingEndorsementType ?? "").replace(
          /_/g,
          " ",
        ),
        landingEndorsementIssuedDate: fmt(vi.landingEndorsementIssuedDate),
        residenceVisaNumber: vi.residenceVisaNumber ?? "",
        residenceVisaIssuedDate: fmt(vi.residenceVisaIssuedDate),
        residenceVisaExpiryDate: fmt(vi.residenceVisaExpiryDate),
        healthCheckAppointment: fmtDt(vi.healthCheckAppointment),
        healthCheckResultStatus: (vi.healthCheckResultStatus ?? "").replace(
          /_/g,
          " ",
        ),
        poeaClearanceDate: fmt(c.poeaClearanceDate),
        flightNumber: c.flightNumber ?? "",
        departureDateTime: fmtDt(c.departureDateTime),
        arrivalDateTime: fmtDt(c.arrivalDateTime),
        status: c.status ?? "",
      });
    }

    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  /** Dashboard summary: counts by status (total, pending, approved, reverted) for visa reviewer.
   * Pending = forms at visa reviewer's current step; approved/reverted = by last approval action. */
  async getDashboardSummary(userId: string, role: string) {
    const getCurrentStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "VISA_PROCESSING_LE_ENTRY_VISA",
        role,
      });

    const onboardingForms =
      await this.workflowRepository.getFormsByCandidateType("EXPAT");

    const candidateIds = onboardingForms.map((form) => form.id);

    const candidates =
      await this.repository.getAllCandidatesByIds(candidateIds);

    const leEntryVisaCandidateIds = candidates
      .filter((c) => c.entryType === "LE" || c.entryType === "ENTRY_VISA")
      .map((c) => c.id);

    if (leEntryVisaCandidateIds.length === 0) {
      return { total: 0, pending: 0, approved: 0, reverted: 0 };
    }

    const [pendingForms, approvedTxs, returnedTxs, clearedIds] = await Promise.all([
      this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
        formIds: leEntryVisaCandidateIds,
        currentStepOrder: getCurrentStep.stepOrder,
      }),
      this.workflowRepository.getLastApprovalTransactionPerForm(
        leEntryVisaCandidateIds,
        role,
        ApprovalAction.APPROVED,
      ),
      this.workflowRepository.getLastApprovalTransactionPerForm(
        leEntryVisaCandidateIds,
        role,
        ApprovalAction.RETURNED,
      ),
      this.repository.getCandidateIdsWithApprovedPoliceClearance(leEntryVisaCandidateIds),
    ]);

    const clearedSet = new Set(clearedIds);
    const pendingWithClearance = pendingForms.filter((f) => clearedSet.has(f.formId));

    return {
      total: leEntryVisaCandidateIds.length,
      pending: pendingWithClearance.length,
      approved: approvedTxs.length,
      reverted: returnedTxs.length,
    };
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

    const onboardingForm = await this.workflowRepository.getOnboardingForm(candidateId);
    const isRejoin = !!(onboardingForm as any)?.isRejoin;

    // For rejoin: check only for a NEW cycle offer letter (uploaded after rejoinDate).
    // This prevents the old cycle's approved letter from falsely gating police clearance.
    const hasOfferLetter = isRejoin
      ? await this.candidateRepo.hasOfferLetterForCurrentCycle(candidateId)
      : await this.candidateRepo.hasOfferLetter(candidateId);

    const checkPoliceClearanceStatus =
      await candidateService.checkPoliceClearanceStatus(candidateId);

    console.log("checkPoliceClearanceStatus", checkPoliceClearanceStatus);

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
          form.workflowId,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

      // ✅ Mark current step APPROVED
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

        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "IN_PROGRESS",
          tx,
        );

        // 🔔 🔥 SEND NOTIFICATION TO NEXT ROLE
        await this.appNotificationService.notifyRole(nextStep.role, {
          title: "Candidate Awaiting Your Approval",
          message: `${candidate.fullName} visa process is pending your approval and being approved by ${approvedBy.name}`,
          candidateId,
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
      }

      await this.candidateRepo.approveDocuments(candidateId, [
        DOCUMENT_TYPES.POLICE_CLEARANCE
      ], tx);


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

    await this.workflowRepository.updateFormStep(updatedCandidate.formId, targetStepOrder);

    // =======================================================
    // 🔔 NOTIFY CREATOR (DIVISION HEAD or DIVISION ER)
    // =======================================================

    const candidate = await this.candidateRepo.findById(candidateId);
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
