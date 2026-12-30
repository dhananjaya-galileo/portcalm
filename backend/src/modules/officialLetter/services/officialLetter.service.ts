import * as path from "path";
import os from "os";
import { randomUUID } from "crypto";
import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { S3Service } from "../../../services/s3.service";
import { OfficialLetterRepository, approverRolesFor } from "../repository/officialLetter.repository";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { UserSignService } from "../../user/services/userSign.service";
import { Role } from "../../../config/roles";
import { prisma } from "../../../lib/prisma";
import fs from "fs/promises";
import { DocumentService } from "../../templateEngine/services/document.service";
import { buildDateParts, salaryInWords } from "../../../utils/date";
import { formatAddress } from "../../../utils/address.util";
import {
  CancelWithdrawStatus,
  CancelWithdrawType,
  OfficialLetterStatus,
} from "../../../../prisma/generated/prisma/client";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { logAudit } from "../../audit/hooks/manualAuditHook";

/* -------------------------------------------------------------------------- */
/*  Template mapping: OfficialLetterType.code → docx filename                 */
/* -------------------------------------------------------------------------- */

/**
 * Letters that must already exist as an EmployeeDocument before HR Ops can
 * generate them from a template.  Maps letterType.code → required documentType.
 */
const REQUIRES_EXISTING_DOCUMENT: Record<string, string> = {
  "ALLOW-CONF-HS": "ALLOW-CONF-HS",
  ALLOWANCE_ENTITLEMENT: "ALLOW-CONF-HS",
  CONFIRMATION_ALLOWANCE: "ALLOW-CONF-HS",
  "PROB-SAL-INC": "PROB-SAL-INC",
  CONFIRMATION_PROBATION_SALARY: "PROB-SAL-INC",
  "PROB-CONF": "PROB-CONF",
  CONFIRMATION_PROBATION: "PROB-CONF",
  "SAL-INC-CONF": "SAL-INC-CONF",
  CONFIRMATION_SALARY_INCREMENT: "SAL-INC-CONF",
  "SAL-INC": "SAL-INC",
  SALARY_INCREMENT: "SAL-INC",
  "PERF-PROMO": "PERF-PROMO",
  PROMOTION_SALARY_INCREMENT: "PERF-PROMO",
  "SERVICE-LETTER": "SERVICE-LETTER",
  SERVICE_LETTER: "SERVICE-LETTER",
  "WARN-1": "WARN-1",
  FIRST_WARNING_LETTER: "WARN-1",
  SUSPENSION: "SUSPENSION",
  SUSPENSION_LETTER: "SUSPENSION",
  "TERM-DET": "TERM-DET",
  TERMINATION_LETTER_DETAILED: "TERM-DET",
  TERM: "TERM",
  TERMINATION_LETTER: "TERM",
  "WARN-ATT": "WARN-ATT",
  WARNING_POOR_ATTENDANCE: "WARN-ATT",
  CESSATION: "CESSATION",
  CESSATION_OF_EMPLOYMENT: "CESSATION",
};

const TEMPLATE_MAP: Record<string, string> = {
  SERVICE_LETTER: "Service_Letter.docx",
  TERMINATION_LETTER: "Termination_Letter.docx",
  CONFIRMATION_PROBATION: "Confirmation_Of_Probation.docx",
  SALARY_INCREMENT: "Confirmation_Of_Salary_Increment.docx",
  CONFIRMATION_SALARY_INCREMENT: "Confirmation_Of_Salary_Increment.docx",
  CONFIRMATION_PROBATION_SALARY: "Confirmation_Of_Probation_And_Salary_Increment.docx",
  PROMOTION_SALARY_INCREMENT: "Promotion_With_Salary_Increment.docx",
  ALLOWANCE_ENTITLEMENT: "Confirmation_Of_Allowance_Entitlement.docx",
  CONFIRMATION_ALLOWANCE: "Confirmation_Of_Allowance_Entitlement.docx",
  EMPLOYMENT_CONFIRMATION: "employment_confirmation.docx",
  "EMP-CONF": "employment_confirmation.docx",
  DESIGNATION_REVISION_LETTER: "designation_revision_template.docx",
  "DESIG-REV": "designation_revision_template.docx",
  CESSATION_OF_EMPLOYMENT: "cessation_of_employment_template.docx",
  CESSATION: "cessation_of_employment_template.docx",
  DISCONTINUE_ALLOWANCE: "allowance_discontinue_template.doc",
  "ALLOW-DISC": "allowance_discontinue_template.doc",
  PROMOTION_LETTER: "promotion_letter_template.docx",
  "PROMO-LETTER": "promotion_letter_template.docx",
};

const TEMPLATES_DIR = path.resolve(__dirname, "../../hris/templates");
const OL_TEMPLATES_DIR = path.resolve(__dirname, "../templates");

// Codes whose templates live in officialLetter/templates instead of hris/templates
const OL_TEMPLATE_CODES = new Set([
  "EMP-CONF",
  "EMPLOYMENT_CONFIRMATION",
  "DESIG-REV",
  "DESIGNATION_REVISION_LETTER",
  "CESSATION",
  "CESSATION_OF_EMPLOYMENT",
  "ALLOW-DISC",
  "DISCONTINUE_ALLOWANCE",
  "PROMO-LETTER",
  "PROMOTION_LETTER",
]);

/**
 * Letter-type-code -> post-approval side effect, registered by owning modules
 * (e.g. the transfer module registers INTERNAL_TRANSFER_LETTER once at startup)
 * so this generic engine never has to import anything module-specific.
 * When a code has no registered hook, approveRequest falls back to the
 * default employee-ready notification.
 */
export const postApprovalHooks: Record<string, (requestId: string) => Promise<void>> = {};

function buildLetterFields(emp: {
  fullName: string | null;
  nicOrPassport: string | null;
  nameWithInitials: string | null;
  employeeId: string | null;
  employeeNo: string | null;
  email: string | null;
  grade: string | null;
  currencyType: string | null;
  basicSalary: string | null;
  commencementDate: Date | null;
  contractEndDate: Date | null;
  workLocation: string | null;
  positionAppliedFor: string | null;
  permanentAddress: string | null;
  residentialAddress: string | null;
  gender: string | null;
  probationPeriod: string | null;
  designation: { title: string; level: string } | null;
  department: { name: string } | null;
  dateOfInactive: Date | null;
  reasonForInactive: string | null;
  currentReasonOfLeaving?: string | null;
  allowances?: { amount: string; currencyType?: string }[];
  otherAllowance?: string | null;
}): Record<string, string> {
  const now = new Date();
  const dateParts = buildDateParts(now);
  const todayFullDate = `${dateParts.day}${dateParts.suffix} ${dateParts.monthyear}`;

  const fullName = emp.fullName ?? "";
  const nameParts = fullName.split(" ");
  const firstName = nameParts[0] ?? "";
  const lastName = nameParts[nameParts.length - 1] ?? "";

  const salutation = emp.gender === "FEMALE" ? "Ms." : "Mr.";

  const formatLevel = (l: string | null | undefined) => {
    if (!l) return "";
    const v = String(l).toUpperCase();
    if (v === "ENTRY_MID" || v === "MIDLEVEL") return "Entry Mid";
    if (v === "JUNIOR") return "Junior";
    if (v === "SENIOR") return "Senior";
    return v.charAt(0) + v.slice(1).toLowerCase();
  };

  const genderPronoun = emp.gender === "FEMALE" ? "she" : "he";
  const genderPronounCap = emp.gender === "FEMALE" ? "She" : "He";
  const genderPronounPossessive = emp.gender === "FEMALE" ? "her" : "his";

  const startParts = emp.commencementDate ? buildDateParts(new Date(emp.commencementDate)) : null;
  const joiningFullDate = startParts
    ? `${startParts.day}${startParts.suffix} ${startParts.monthyear}`
    : "";

  const contractParts = emp.contractEndDate ? buildDateParts(new Date(emp.contractEndDate)) : null;
  const contractEndDate = contractParts
    ? `${contractParts.day}${contractParts.suffix} ${contractParts.monthyear}`
    : "";

  const probDays = Number(emp.probationPeriod ?? 0);
  let probationEndDateStr = "";
  if (emp.commencementDate && probDays > 0) {
    const pEnd = new Date(emp.commencementDate);
    pEnd.setDate(pEnd.getDate() + probDays);
    const pParts = buildDateParts(pEnd);
    probationEndDateStr = `${pParts.day}${pParts.suffix} ${pParts.monthyear}`;
  }

  const probMonths = Math.floor(probDays / 30);
  const currency = emp.currencyType ?? "USD";
  const salary = emp.basicSalary ?? "";

  const totalAllowance = (emp.allowances ?? []).reduce(
    (sum, a) => sum + (parseFloat(a.amount) || 0),
    0,
  );
  const allowanceAmount = String(totalAllowance);
  const allowanceInWords = totalAllowance > 0 ? salaryInWords(totalAllowance) : "";

  return {
    nicOrPassport: emp.nicOrPassport ?? "",
    date: todayFullDate,
    today_date: todayFullDate,
    effective_date: todayFullDate,
    salary_effective_date: todayFullDate,

    employee_name: fullName,
    full_name: fullName,
    first_name: firstName,
    last_name: lastName,
    short_name: firstName,
    employee_short_name: lastName ? `${salutation} ${lastName}` : "Employee",
    name_with_initials: emp.nameWithInitials ?? "",
    employee_id: emp.employeeNo ?? "",
    employee_no: emp.employeeNo ?? "",
    email: emp.email ?? "",
    gender: emp.gender ?? "",

    permanent_address: formatAddress(emp.permanentAddress),
    residential_address: formatAddress(emp.residentialAddress),
    address_line_1: formatAddress(emp.permanentAddress ?? emp.residentialAddress),
    address_line_2: emp.permanentAddress && emp.residentialAddress ? formatAddress(emp.residentialAddress) : "",

    salutation,
    salutation_name: `${salutation} ${lastName || fullName}`,
    reason_for_termination: emp.reasonForInactive || emp.currentReasonOfLeaving || "N/A",
    gender_pronoun: genderPronoun,
    gender_pronoun_cap: genderPronounCap,
    gender_pronoun_possessive: genderPronounPossessive,

    designation: emp.designation?.title
      ? `${formatLevel(emp.designation.level)} ${emp.designation.title}`.trim()
      : "",
    designation_title: emp.designation?.title ?? "",
    designation_level: formatLevel(emp.designation?.level),
    department: emp.department?.name ?? "",
    department_name: emp.department?.name ?? "",
    grade: emp.grade ?? "",
    work_location: emp.workLocation ?? "",
    position_applied_for: emp.positionAppliedFor ?? "",

    currency,
    previous_salary: salary,
    previousSalary: salary,
    new_salary: salary,
    newSalary: salary,
    salary: salary,
    basic_salary: salary,
    increment_amount: "0",
    increment_amount_formatted: "0",
    salary_in_words: "",
    new_salary_in_words: "",

    allowance_amount: allowanceAmount,
    allowance_amount_in_words: allowanceInWords,
    other_allowance: emp.otherAllowance ?? "",

    probation_period: String(probMonths),
    probation_period_label: `${probMonths} Months`,
    probation_end_date: probationEndDateStr,

    commencement_date: joiningFullDate,
    joining_date: joiningFullDate,
    appointment_date: joiningFullDate,
    contract_date: joiningFullDate,
    contract_end_date: contractEndDate,

    previous_level: "",
    new_level: formatLevel(emp.designation?.level),
    previous_designation_title: "",
    new_designation_title: emp.designation?.title ?? "",

    last_working_day: emp.dateOfInactive ? new Date(emp.dateOfInactive).toISOString().slice(0, 10) : "",
    reasonForInactive: emp.reasonForInactive ?? "",

    "%signature": "<%%signature%>",
    "%approver_sign": "<%%approver_sign%>",
    signature_role: "<%signature_role%>",
  };
}

/** Official letters page of the role that raised a request. */
function officialLettersPageFor(role?: string | null): string {
  switch (role) {
    case Role.DIVISION_ER:
      return "/division-er/official-letters";
    case Role.DIVISION_HEAD:
      return "/division-head/official-letters";
    case Role.HRBP:
    case Role.HRBP_HEAD:
      return "/hrbp/official-letters";
    default:
      return "/employee/official-letters";
  }
}

export class OfficialLetterService extends BaseService {
  private repository = new OfficialLetterRepository();
  private s3Service = new S3Service();
  private notificationService = new AppNotificationService();
  private divisionsRepository = new DivisionsRepository();

  /* -------------------------------------------------------------------------- */
  /*                           LETTER TYPES                                     */
  /* -------------------------------------------------------------------------- */

  async createLetterType(data: {
    name: string;
    code: string;
    allowedRoles?: string[];
    approverRole?: string | null;
  }) {
    return this.repository.createLetterType(data);
  }

  /**
   * Super Admin gets all types.
   * All other roles get only the types they are allowed to request.
   */
  async getLetterTypes(requesterRole: string, onlyActive = false) {
    if (requesterRole === Role.SUPER_ADMIN || requesterRole === Role.HR_OPS) {
      return this.repository.findAllLetterTypes(onlyActive);
    }
    return this.repository.findLetterTypesForRole(requesterRole, onlyActive);
  }

  async toggleLetterType(id: string, isActive: boolean) {
    const existing = await this.repository.findLetterTypeById(id);
    if (!existing) throw new ErrorHandler("Letter type not found", 404);
    return this.repository.updateLetterType(id, { isActive });
  }

  async updateLetterTypeRoles(id: string, allowedRoles: string[]) {
    const existing = await this.repository.findLetterTypeById(id);
    if (!existing) throw new ErrorHandler("Letter type not found", 404);
    return this.repository.updateLetterTypeRoles(id, allowedRoles);
  }

  async updateLetterTypeApprover(id: string, approverRole: string | null) {
    const existing = await this.repository.findLetterTypeById(id);
    if (!existing) throw new ErrorHandler("Letter type not found", 404);
    return this.repository.updateLetterTypeApprover(id, approverRole);
  }

  /* -------------------------------------------------------------------------- */
  /*         Shared notification: broadcast to all relevant parties             */
  /* -------------------------------------------------------------------------- */

  private notifyAllParties(params: {
    employeeId: string;
    employeeName: string;
    letterTypeName: string;
    divisionCode: string;
    initiatedByRole?: string;
  }) {
    const { employeeId, employeeName, letterTypeName, divisionCode, initiatedByRole } = params;
    const title = "New Official Letter Request";
    const message = `A ${letterTypeName} has been requested for ${employeeName}.`;

    // Do NOT notify DIVISION_ER when they are the one raising the request —
    // they already know about it since they submitted it themselves.
    if (initiatedByRole !== Role.DIVISION_ER) {
      this.notificationService
        .notifyRole(Role.DIVISION_ER, {
          title,
          message,
          candidateId: employeeId,
          event: "OFFICIAL_LETTER_REQUESTED",
          divisionCode,
          redirectUrl: "/division-er/official-letters",
        })
        .catch(() => { });
    }

    this.notificationService
      .notifyRole(Role.HRBP, {
        title,
        message,
        candidateId: employeeId,
        event: "OFFICIAL_LETTER_REQUESTED",
        divisionCode,
        redirectUrl: "/hrbp/official-letters",
      })
      .catch(() => { });

    this.notificationService
      .notifyRole(Role.HRBP_HEAD, {
        title,
        message,
        candidateId: employeeId,
        event: "OFFICIAL_LETTER_REQUESTED",
        divisionCode,
        redirectUrl: "/hrbp/official-letters",
      })
      .catch(() => { });

    this.notificationService
      .notifyRole(Role.HR_OPS, {
        title: "Official Letter Ready for Generation",
        message,
        candidateId: employeeId,
        event: "OFFICIAL_LETTER_REQUESTED",
        redirectUrl: "/hr-ops/official-letters",
      })
      .catch(() => { });
  }

  /* -------------------------------------------------------------------------- */
  /*                  EMPLOYEE — Raise request (self-service)                   */
  /* -------------------------------------------------------------------------- */

  async raiseRequest(data: {
    employeeId: string;
    divisionCode: string;
    subdivisionCode: string;
    letterTypeId: string;
    reason?: string;
  }) {
    const letterType = await this.repository.findLetterTypeById(data.letterTypeId);
    if (!letterType) throw new ErrorHandler("Letter type not found", 404);
    if (!letterType.isActive) throw new ErrorHandler("This letter type is no longer available", 400);
    if (letterType.allowedRoles.length > 0 && !letterType.allowedRoles.includes(Role.EMPLOYEE)) {
      throw new ErrorHandler("You are not allowed to request this letter type", 403);
    }

    await this.assertPromotionEligibility(letterType.code, data.employeeId);

    const request = await this.repository.createRequest(data);

    this.notifyAllParties({
      employeeId: data.employeeId,
      employeeName: (request.employee as any).fullName ?? "",
      letterTypeName: letterType.name,
      divisionCode: data.divisionCode,
      // Employee self-service: EMPLOYEE role raised this, so always notify DIVISION_ER.
      initiatedByRole: Role.EMPLOYEE,
    });

    return request;
  }

  /* -------------------------------------------------------------------------- */
  /*   ER / HRBP / HRBP Head — Raise request on behalf of employee             */
  /* -------------------------------------------------------------------------- */

  async raiseRequestByRole(data: {
    employeeId: string;
    letterTypeId: string;
    reason?: string;
    initiatedBy: string;
    initiatedByRole: string;
  }) {
    const employee = await prisma.employee.findUnique({
      where: { id: data.employeeId, isDeleted: false },
      select: { id: true, fullName: true, divisionCode: true, subdivisionCode: true },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    if (!employee.subdivisionCode) throw new ErrorHandler("Employee has no subdivision assigned", 400);

    const letterType = await this.repository.findLetterTypeById(data.letterTypeId);
    if (!letterType) throw new ErrorHandler("Letter type not found", 404);
    if (!letterType.isActive) throw new ErrorHandler("This letter type is no longer available", 400);
    if (
      letterType.allowedRoles.length > 0 &&
      !letterType.allowedRoles.includes(data.initiatedByRole)
    ) {
      throw new ErrorHandler("Your role is not allowed to request this letter type", 403);
    }

    await this.assertPromotionEligibility(letterType.code, employee.id);

    const request = await this.repository.createRequest({
      employeeId: employee.id,
      divisionCode: employee.divisionCode,
      subdivisionCode: employee.subdivisionCode,
      letterTypeId: data.letterTypeId,
      reason: data.reason,
      initiatedBy: data.initiatedBy,
      initiatedByRole: data.initiatedByRole,
    });

    this.notifyAllParties({
      employeeId: employee.id,
      employeeName: employee.fullName ?? "",
      letterTypeName: letterType.name,
      divisionCode: employee.divisionCode,
      // Pass initiator role so DIVISION_ER is skipped when they raise the request themselves.
      initiatedByRole: data.initiatedByRole,
    });

    return request;
  }

  async getMyRequests(employeeId: string) {
    const requests = await this.repository.findMyRequests(employeeId);

    return Promise.all(
      requests.map(async (req) => {
        if (req.fileKey && req.status === "COMPLETED") {
          try {
            const fileUrl = await this.s3Service.getCandidateDownloadUrl({
              candidateId: req.employeeId,
              fileRecord: { candidateId: req.employeeId, s3Key: req.fileKey },
              expiresIn: 3600,
            });
            return { ...req, fileUrl };
          } catch {
            return { ...req, fileUrl: null };
          }
        }
        return { ...req, fileUrl: null };
      }),
    );
  }

  /* -------------------------------------------------------------------------- */
  /*                  DIVISION ER — View requests (read-only)                   */
  /* -------------------------------------------------------------------------- */

  async getAllByDivision(divisionCode: string, subdivisionCodes: string[]) {
    return this.repository.findAllByDivision(divisionCode, subdivisionCodes);
  }

  /* -------------------------------------------------------------------------- */
  /*                  HRBP — View requests (read-only)                          */
  /* -------------------------------------------------------------------------- */

  async getAllByHrbpScope(divisionCodes: string[], subdivisionCodes: string[]) {
    return this.repository.findAllByHrbpScope(divisionCodes, subdivisionCodes);
  }

  /* -------------------------------------------------------------------------- */
  /*         HR OPS — Upload letter (manual) or generate from template          */
  /* -------------------------------------------------------------------------- */

  async getPendingGeneration() {
    return this.repository.findPendingGeneration();
  }

  async getAllForHrOps() {
    return this.repository.findAllForHrOps();
  }

  async uploadLetter(requestId: string, uploadedBy: string, file: Express.Multer.File) {
    const request = await this.repository.findRequestById(requestId);
    if (!request) throw new ErrorHandler("Request not found", 404);
    if (request.status === "COMPLETED") throw new ErrorHandler("Letter already generated for this request", 400);
    if (request.status !== "PENDING_GENERATION") {
      throw new ErrorHandler("Request is not ready for letter generation", 400);
    }
    if (request.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("Cancellation is pending for this request", 409);
    }

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      request.employeeId,
      request.letterType.code,
    );

    const body = file.buffer ?? (await fs.readFile(file.path));
    if (file.path) fs.unlink(file.path).catch(() => { });

    await this.s3Service.uploadFile({
      key: s3Key,
      body,
      contentType: file.mimetype,
      metadata: { uploadedBy, requestId },
    });

    const approverRole = request.letterType.approverRole;
    const targetStatus = approverRole
      ? OfficialLetterStatus.PENDING_APPROVAL
      : "COMPLETED";

    const updated = await this.repository.uploadLetter(requestId, {
      fileKey: s3Key,
      fileName: request.letterType.code,
      fileSize: file.size,
      mimeType: file.mimetype,
      uploadedBy,
      uploadedAt: new Date(),
      status: targetStatus,
    });

    if (approverRole) {
      this.notifyApprover(request.employeeId, (request.employee as any).fullName ?? "", request.letterType.name, approverRole, request.divisionCode);
    } else {
      this.notifyEmployeeLetterReady(request.employeeId, request.letterType.name);
    }

    return updated;
  }

  async generateFromTemplate(requestId: string, generatedBy: string) {
    const request = await this.repository.findRequestById(requestId);
    if (!request) throw new ErrorHandler("Request not found", 404);
    if (request.status === "COMPLETED") throw new ErrorHandler("Letter already generated for this request", 400);
    if (request.status !== "PENDING_GENERATION") {
      throw new ErrorHandler("Request is not ready for letter generation", 400);
    }
    if (request.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("Cancellation is pending for this request", 409);
    }

    const approverRole = request.letterType.approverRole;


    const requiredDocType = REQUIRES_EXISTING_DOCUMENT[request.letterType.code];
    if (requiredDocType) {
      const existingDoc = await prisma.employeeDocument.findFirst({
        where: { employeeId: request.employeeId, documentType: requiredDocType },
        orderBy: { uploadedAt: "desc" },
        select: { fileKey: true, fileName: true, fileSize: true, mimeType: true },
      });
      if (!existingDoc) {
        throw new ErrorHandler(
          `This document cannot be generated. The "${request.letterType.name}" document is not available in the employee's records yet.`,
          422,
        );
      }

      const updated = await this.repository.uploadLetter(requestId, {
        fileKey: existingDoc.fileKey,
        fileName: existingDoc.fileName,
        fileSize: existingDoc.fileSize ?? 0,
        mimeType: existingDoc.mimeType ?? "application/pdf",
        uploadedBy: generatedBy,
        uploadedAt: new Date(),
        status: OfficialLetterStatus.COMPLETED,
      });

      this.notifyEmployeeLetterReady(request.employeeId, request.letterType.name);
      return updated;
    }


    const templateFile = TEMPLATE_MAP[request.letterType.code];
    if (!templateFile) {
      throw new ErrorHandler(
        `No template found for letter type "${request.letterType.code}".`,
        422,
      );
    }

    const dir = OL_TEMPLATE_CODES.has(request.letterType.code) ? OL_TEMPLATES_DIR : TEMPLATES_DIR;
    const templatePath = path.join(dir, templateFile);

    const emp = await prisma.employee.findUnique({
      where: { id: request.employeeId, isDeleted: false },
      select: {
        id: true,
        nicOrPassport: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        grade: true,
        currencyType: true,
        basicSalary: true,
        commencementDate: true,
        contractEndDate: true,
        workLocation: true,
        positionAppliedFor: true,
        permanentAddress: true,
        residentialAddress: true,
        gender: true,
        probationPeriod: true,
        designation: { select: { title: true, level: true } },
        department: { select: { name: true } },
        dateOfInactive: true,
        reasonForInactive: true,
        currentReasonOfLeaving: true,
        allowances: true,
        otherAllowance: true,
        variablePays: true,
      },
    });

    if (!emp) throw new ErrorHandler("Employee record not found", 404);

    const fields = buildLetterFields(emp as any);

    if (request.letterType.code === "PROMOTION_LETTER" || request.letterType.code === "PROMO-LETTER") {
      const review = await prisma.performanceReview.findFirst({
        where: { employeeId: request.employeeId, isPromotionRecommended: true },
        orderBy: { createdAt: "desc" },
        select: { effectiveDate: true },
      });
      if (review?.effectiveDate) {
        const effParts = buildDateParts(new Date(review.effectiveDate));
        fields.promotion_effective_date = `${effParts.day}${effParts.suffix} ${effParts.monthyear}`;
      } else {
        fields.promotion_effective_date = "";
      }
    }

    if (request.letterType.code === "DESIGNATION_REVISION_LETTER" || request.letterType.code === "DESIG-REV") {
      const changeLog = await prisma.confirmationChangeLog.findFirst({
        where: { employeeId: request.employeeId },
        orderBy: { effectiveDate: "desc" },
        select: { previousDesignationTitle: true, newDesignationTitle: true, effectiveDate: true },
      });
      fields.old_designation = changeLog?.previousDesignationTitle ?? "";
      fields.new_designation = changeLog?.newDesignationTitle ?? "";
      if (changeLog?.effectiveDate) {
        const effParts = buildDateParts(new Date(changeLog.effectiveDate));
        fields.designation_effective_date = `${effParts.day}${effParts.suffix} ${effParts.monthyear}`;
      } else {
        fields.designation_effective_date = "";
      }
    }

    if (
      request.letterType.code === "DISCONTINUE_ALLOWANCE" ||
      request.letterType.code === "ALLOW-DISC"
    ) {
      const payrollCycle = await prisma.payrollCycle.findFirst({
        where: { subdivisionCode: request.subdivisionCode },
        orderBy: [{ year: "desc" }, { month: "desc" }],
        select: { startDate: true },
      });
      if (payrollCycle?.startDate) {
        const cycleParts = buildDateParts(new Date(payrollCycle.startDate));
        fields.payroll_cycle_start_date = `${cycleParts.day}${cycleParts.suffix} ${cycleParts.monthyear}`;
      } else {
        fields.payroll_cycle_start_date = "";
      }
    }

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, fields);

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      emp.id,
      request.letterType.code,
      undefined,
      "docx",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      metadata: { generatedBy, requestId },
    });

    const targetStatus = approverRole ? OfficialLetterStatus.PENDING_APPROVAL : "COMPLETED";

    const updated = await this.repository.uploadLetter(requestId, {
      fileKey: s3Key,
      fileName: `${request.letterType.code}_${requestId}.docx`,
      fileSize: docxBuffer.length,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      uploadedBy: generatedBy,
      uploadedAt: new Date(),
      status: targetStatus,
    });

    if (approverRole) {
      this.notifyApprover(request.employeeId, (request.employee as any).fullName ?? "", request.letterType.name, approverRole, request.divisionCode);
    } else {
      this.notifyEmployeeLetterReady(request.employeeId, request.letterType.name);
    }

    return updated;
  }

  async getPendingApprovalForRole(approverRole: string) {
    return this.repository.findPendingApprovalForRole(approverRole);
  }

  async getAllForApproverRole(approverRole: string) {
    return this.repository.findAllForApproverRole(approverRole);
  }

  async approveRequest(requestId: string, approvedBy: string, approverRole: string) {
    const request = await this.repository.findRequestById(requestId);
    if (!request) throw new ErrorHandler("Request not found", 404);

    if (request.status !== OfficialLetterStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("This letter is not pending approval", 400);
    }
    if (request.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("Cancellation is pending for this request", 409);
    }
    if (!request.letterType.approverRole) {
      throw new ErrorHandler("This letter type has no approver configured", 400);
    }
    if (!approverRolesFor(approverRole).includes(request.letterType.approverRole)) {
      throw new ErrorHandler("You are not the configured approver for this letter type", 403);
    }

    const ROLE_LABELS: Record<string, string> = {
      SENIOR_MANAGER_HR: "Senior Manager Human Resources",
      GM: "General Manager",
      CEO: "Chief Executive Officer",
      COO: "Chief Operating Officer",
      GENERAL_HR_MANAGER: "General HR Manager",
    };

    const isOlTemplate = OL_TEMPLATE_CODES.has(request.letterType.code);

    if (isOlTemplate && request.fileKey) {
      const userSignService = new UserSignService();
      const signBuffer = await userSignService.getUserSignBuffer(approvedBy);
      if (!signBuffer) {
        throw new ErrorHandler(
          "No signature found. Please upload your signature in your profile before approving.",
          400,
        );
      }

      const approver = await prisma.user.findUnique({
        where: { id: approvedBy },
        select: { name: true },
      });

      const signTempPath = path.join(os.tmpdir(), `ol_sign_${approvedBy}_${randomUUID()}.png`);
      await fs.writeFile(signTempPath, signBuffer);

      const { buffer: docxBuffer } = await this.s3Service.getFileByKey(request.fileKey);
      const docxTempPath = path.join(os.tmpdir(), `ol_doc_${requestId}_${randomUUID()}.docx`);
      await fs.writeFile(docxTempPath, docxBuffer);

      try {
        const pdfBuffer = await DocumentService.generatePdfWithSignature(docxTempPath, {
          signature_role: ROLE_LABELS[approverRole] ?? approverRole,
          approver_name: approver?.name ?? "",
        }, {
          signature: signTempPath,
          approver_sign: signTempPath,
        });

        await this.s3Service.uploadFile({
          key: request.fileKey,
          body: pdfBuffer,
          contentType: "application/pdf",
          metadata: { approvedBy, requestId },
        });
      } finally {
        fs.unlink(signTempPath).catch(() => { });
        fs.unlink(docxTempPath).catch(() => { });
      }
    }

    const updated = await this.repository.approveRequest(requestId, approvedBy);

    const hook = postApprovalHooks[request.letterType.code];
    if (hook) {
      await hook(requestId);
    } else {
      this.notifyEmployeeLetterReady(request.employeeId, request.letterType.name);
    }

    return updated;
  }

  /**
   * Reject a request. HR Ops (and HR Manager / Super Admin) can reject while it
   * awaits generation; the configured approver can reject while it awaits approval.
   * The request is closed with the reason, the initiator is told, and the
   * employee/ER can raise a fresh request that goes through the normal flow.
   */
  async rejectRequest(requestId: string, actorId: string, actorRole: string, reason: string) {
    const request = await this.repository.findRequestById(requestId);
    if (!request) throw new ErrorHandler("Request not found", 404);
    if (request.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("Cancellation is pending for this request", 409);
    }

    const isHrOps = ([Role.HR_OPS, Role.HR_MANAGER, Role.SUPER_ADMIN] as string[]).includes(actorRole);
    const atGeneration = request.status === OfficialLetterStatus.PENDING_GENERATION && isHrOps;
    const atApproval =
      request.status === OfficialLetterStatus.PENDING_APPROVAL &&
      (actorRole === Role.SUPER_ADMIN ||
        approverRolesFor(actorRole).includes(request.letterType.approverRole ?? ""));
    if (!atGeneration && !atApproval) {
      throw new ErrorHandler("This request is not pending your action", 403);
    }

    const count = await this.repository.rejectRequest(requestId, request.status, {
      rejectedBy: actorId,
      rejectedByRole: actorRole,
      rejectionReason: reason,
    });
    if (!count) throw new ErrorHandler("This request was already actioned. Please refresh.", 409);

    await logAudit({
      action: "REJECT",
      entity: "OfficialLetterRequest",
      entityId: requestId,
      before: { status: request.status },
      after: { status: OfficialLetterStatus.REJECTED, reason },
    });

    this.notifyInitiatorRejected(request, reason);
    return this.repository.findRequestById(requestId);
  }

  private notifyInitiatorRejected(
    request: {
      id: string;
      employeeId: string;
      divisionCode: string;
      initiatedBy: string | null;
      initiatedByRole: string | null;
      letterType: { name: string };
    },
    reason: string,
  ) {
    const title = "Official Letter Request Rejected";
    const message = `Your ${request.letterType.name} request was rejected. Reason: ${reason}`;
    const redirectByRole: Record<string, string> = {
      [Role.DIVISION_ER]: "/division-er/official-letters",
      [Role.DIVISION_HEAD]: "/division-head/official-letters",
      [Role.HRBP]: "/hrbp/official-letters",
      [Role.HRBP_HEAD]: "/hrbp/official-letters",
      [Role.HR_OPS]: "/hr-ops/official-letters",
    };
    if (request.initiatedBy) {
      this.notificationService
        .notifyUserById(request.initiatedBy, {
          title,
          message,
          candidateId: request.employeeId,
          event: "OFFICIAL_LETTER_REJECTED",
          divisionCode: request.divisionCode,
          redirectUrl: redirectByRole[request.initiatedByRole ?? ""] ?? "/employee/official-letters",
        })
        .catch(() => { });
    } else {
      // employee self-service request: tell the employee
      this.notificationService
        .notifyEmployee(request.employeeId, {
          title,
          message,
          event: "OFFICIAL_LETTER_REJECTED",
          redirectUrl: "/employee/official-letters",
        })
        .catch(() => { });
    }
  }

  /* -------------------------------------------------------------------------- */
  /*                     Cancel / withdraw a request                            */
  /* -------------------------------------------------------------------------- */

  /**
   * Requester (employee, Division ER, HRBP, HRBP Head, Division Head) cancels or
   * withdraws a request that is not yet completed. The Division Head approves;
   * when the Division Head is the requester it takes effect immediately.
   */
  async cancelOrWithdraw(
    id: string,
    actor: { id: string; role: string; employeeId?: string },
    type: "CANCEL" | "WITHDRAW",
    reason: string,
  ) {
    const request = await this.repository.findRequestById(id);
    if (!request) throw new ErrorHandler("Request not found", 404);
    if (
      request.status === OfficialLetterStatus.COMPLETED ||
      request.status === OfficialLetterStatus.CANCELLED ||
      request.status === OfficialLetterStatus.REJECTED
    ) {
      throw new ErrorHandler("This request can no longer be cancelled", 400);
    }
    if (request.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("A cancellation is already pending", 409);
    }
    await this.assertRequestScope(request, actor);

    const immediate = actor.role === Role.DIVISION_HEAD;
    const count = await this.repository.requestCancel(id, {
      type: type === "WITHDRAW" ? CancelWithdrawType.WITHDRAW : CancelWithdrawType.CANCEL,
      reason,
      actorId: actor.id,
      actorRole: actor.role,
      immediate,
    });
    if (!count) throw new ErrorHandler("This request was already actioned. Please refresh.", 409);

    await logAudit({
      action: immediate ? "CANCEL" : "CANCEL_REQUESTED",
      entity: "OfficialLetterRequest",
      entityId: id,
      before: { status: request.status },
      after: { type, reason, immediate },
    });

    const label = type === "WITHDRAW" ? "withdrawal" : "cancellation";
    if (immediate) {
      this.notifyCancelled(request, `The ${request.letterType.name} request was cancelled by the Division Head.`);
    } else {
      this.notificationService
        .notifyRole(Role.DIVISION_HEAD, {
          title: `Official Letter ${label === "withdrawal" ? "Withdrawal" : "Cancellation"} Approval Required`,
          message: `A ${label} of the ${request.letterType.name} request for ${(request.employee as any).fullName ?? "an employee"} needs your approval.`,
          candidateId: request.employeeId,
          event: "OFFICIAL_LETTER_CANCEL_REQUESTED",
          divisionCode: request.divisionCode,
          subdivisionCode: request.subdivisionCode,
          redirectUrl: "/division-head/official-letters",
        })
        .catch(() => { });
    }
    return this.repository.findRequestById(id);
  }

  /** Division Head: pending and decided cancellations in their scope. */
  async getCancelWithdrawals(actorId: string) {
    const { productCodes, lobCodes } = await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(actorId);
    if (!productCodes.length) throw new ErrorHandler("No division scope found", 403);
    return this.repository.findCancelRequestsForDivision(productCodes, lobCodes);
  }

  /** Division Head approves or rejects a pending cancel / withdraw request. */
  async decideCancelWithdraw(
    id: string,
    actor: { id: string; role: string },
    approve: boolean,
    comment?: string,
  ) {
    const request = await this.repository.findRequestById(id);
    if (!request) throw new ErrorHandler("Request not found", 404);
    if (request.cancelWithdrawStatus !== CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("There is no pending cancellation for this request", 409);
    }
    await this.assertRequestScope(request, actor);

    const count = await this.repository.decideCancel(id, {
      approve,
      actorId: actor.id,
      comment: comment ?? "",
    });
    if (!count) throw new ErrorHandler("This request was already actioned. Please refresh.", 409);

    await logAudit({
      action: approve ? "CANCEL_APPROVED" : "CANCEL_REJECTED",
      entity: "OfficialLetterRequest",
      entityId: id,
      after: { comment: comment ?? "" },
    });

    const word = request.cancelWithdrawType === CancelWithdrawType.WITHDRAW ? "withdrawal" : "cancellation";
    const subject = `${request.letterType.name} for ${(request.employee as any).fullName ?? "the employee"}`;
    if (request.cancelWithdrawRequestedById) {
      this.notificationService
        .notifyUserById(request.cancelWithdrawRequestedById, {
          title: approve ? `Official letter ${word} approved` : `Official letter ${word} rejected`,
          message: approve
            ? `Your ${word} request for the ${subject} was approved.`
            : `Your ${word} request for the ${subject} was rejected${comment ? `: ${comment}` : "."}`,
          candidateId: request.employeeId,
          event: approve ? "OFFICIAL_LETTER_CANCEL_APPROVED" : "OFFICIAL_LETTER_CANCEL_REJECTED",
          divisionCode: request.divisionCode,
          redirectUrl: officialLettersPageFor(request.cancelWithdrawRequestedByRole),
        })
        .catch(() => { });
    }
    if (approve) {
      this.notifyCancelled(request, `The ${subject} was cancelled.`);
    }
    return this.repository.findRequestById(id);
  }

  /** HR Ops is told when a request leaves their queue because it was cancelled. */
  private notifyCancelled(
    request: { employeeId: string; divisionCode: string; letterType: { name: string } },
    message: string,
  ) {
    this.notificationService
      .notifyRole(Role.HR_OPS, {
        title: "Official Letter Request Cancelled",
        message,
        candidateId: request.employeeId,
        event: "OFFICIAL_LETTER_CANCELLED",
        divisionCode: request.divisionCode,
        redirectUrl: "/hr-ops/official-letters",
      })
      .catch(() => { });
  }

  /** Employee: own request. Division ER / Head / HRBP / HRBP Head: their division and subdivision. */
  private async assertRequestScope(
    request: { employeeId: string; divisionCode: string; subdivisionCode: string },
    actor: { id: string; role: string; employeeId?: string },
  ) {
    if (actor.role === Role.EMPLOYEE) {
      if (!actor.employeeId || actor.employeeId !== request.employeeId) {
        throw new ErrorHandler("You can only cancel your own request", 403);
      }
      return;
    }
    let scope: { productCodes: string[]; lobCodes: string[] };
    if (actor.role === Role.DIVISION_ER || actor.role === Role.DIVISION_HEAD) {
      scope = await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(actor.id);
    } else if (actor.role === Role.HRBP || actor.role === Role.HRBP_HEAD) {
      scope = await this.divisionsRepository.getDivisionScopeByHrbpId(actor.id);
    } else {
      throw new ErrorHandler("You are not allowed to cancel this request", 403);
    }
    if (
      !scope.productCodes.includes(request.divisionCode) ||
      !scope.lobCodes.includes(request.subdivisionCode)
    ) {
      throw new ErrorHandler("This request is outside your division scope", 403);
    }
  }

  async viewLetter(requestId: string) {
    const request = await this.repository.findRequestById(requestId);
    if (!request || !request.fileKey) {
      throw new ErrorHandler("Letter not found or not yet generated", 404);
    }
    return this.s3Service.getFileStreamByPath(request.fileKey);
  }

  /* -------------------------------------------------------------------------- */
  /*                     EMPLOYEE — Acknowledge letter                          */
  /* -------------------------------------------------------------------------- */

  async acknowledgeRequest(requestId: string, employeeId: string) {
    const request = await this.repository.findRequestById(requestId);
    if (!request) throw new ErrorHandler("Request not found", 404);
    if (request.employeeId !== employeeId) throw new ErrorHandler("Forbidden", 403);
    if (request.status !== "COMPLETED") throw new ErrorHandler("Letter is not ready for acknowledgement", 400);
    if ((request as any).isAcknowledged) throw new ErrorHandler("Letter already acknowledged", 400);

    const updated = await this.repository.acknowledge(requestId);

    this.notificationService
      .notifyRole(Role.DIVISION_ER, {
        title: "Letter Acknowledged",
        message: `${(updated.employee as any).fullName} has acknowledged their ${updated.letterType.name}.`,
        candidateId: employeeId,
        event: "OFFICIAL_LETTER_ACKNOWLEDGED",
        divisionCode: request.divisionCode,
        redirectUrl: "/division-er/official-letters",
      })
      .catch(() => { });

    this.notificationService
      .notifyRole(Role.HRBP, {
        title: "Letter Acknowledged",
        message: `${(updated.employee as any).fullName} has acknowledged their ${updated.letterType.name}.`,
        candidateId: employeeId,
        event: "OFFICIAL_LETTER_ACKNOWLEDGED",
        divisionCode: request.divisionCode,
        redirectUrl: "/hrbp/official-letters",
      })
      .catch(() => { });

    return updated;
  }

  /* -------------------------------------------------------------------------- */
  /*                           HELPERS                                          */
  /* -------------------------------------------------------------------------- */

  private async assertPromotionEligibility(letterTypeCode: string, employeeId: string) {
    const PROMOTION_LETTER_CODES = new Set(["PROMOTION_LETTER", "PROMO-LETTER"]);
    if (PROMOTION_LETTER_CODES.has(letterTypeCode)) {
      const review = await prisma.performanceReview.findFirst({
        where: { employeeId, isPromotionRecommended: true, effectiveDate: { not: null } },
        select: { effectiveDate: true },
      });

      if (!review) {
        throw new ErrorHandler(
          "This employee has not been promoted yet. A promotion letter can only be requested for promoted employees.",
          400,
        );
      }
    }

    const DESIGNATION_REVISION_CODES = new Set(["DESIGNATION_REVISION_LETTER", "DESIG-REV"]);
    if (DESIGNATION_REVISION_CODES.has(letterTypeCode)) {
      const changeLog = await prisma.confirmationChangeLog.findFirst({
        where: { employeeId },
        select: { id: true },
      });

      if (!changeLog) {
        throw new ErrorHandler(
          "A designation revision letter can only be requested for promoted employees.",
          400,
        );
      }
    }

    const DISCONTINUE_ALLOWANCE_CODES = new Set(["DISCONTINUE_ALLOWANCE", "ALLOW-DISC"]);
    if (DISCONTINUE_ALLOWANCE_CODES.has(letterTypeCode)) {
      const employee = await prisma.employee.findUnique({
        where: { id: employeeId, isDeleted: false },
        select: { subdivisionCode: true },
      });
      if (!employee?.subdivisionCode) {
        throw new ErrorHandler("Employee has no subdivision assigned.", 400);
      }

      const allowanceCount = await prisma.employeeAllowance.count({
        where: { employeeId },
      });
      if (allowanceCount === 0) {
        throw new ErrorHandler(
          "This employee is not receiving any allowance. A discontinuation letter can only be raised for employees with active allowances.",
          400,
        );
      }

      const payrollCycle = await prisma.payrollCycle.findFirst({
        where: { subdivisionCode: employee.subdivisionCode },
        select: { id: true },
      });
      if (!payrollCycle) {
        throw new ErrorHandler(
          "No payroll cycle found for this employee's subdivision. An allowance discontinuation letter requires an active payroll cycle.",
          400,
        );
      }
    }
  }

  private notifyApprover(
    employeeId: string,
    employeeName: string,
    letterTypeName: string,
    approverRole: string,
    divisionCode: string,
  ) {
    const title = "Official Letter Awaiting Your Approval";
    const message = `A ${letterTypeName} for ${employeeName} has been generated and requires your approval.`;

    const redirectByRole: Record<string, string> = {
      [Role.DIVISION_ER]: "/division-er/official-letters",
      [Role.DIVISION_HEAD]: "/division-head/official-letters",
      [Role.HRBP]: "/hrbp/official-letters",
      [Role.HRBP_HEAD]: "/hrbp/official-letters",
      [Role.SENIOR_MANAGER_HR]: "/executive/official-letters",
      [Role.GM]: "/executive/official-letters",
      [Role.CEO]: "/executive/official-letters",
      [Role.COO]: "/executive/official-letters",
      [Role.GENERAL_HR_MANAGER]: "/executive/official-letters",
    };

    const redirectUrl = redirectByRole[approverRole] ?? "/executive/official-letters";

    this.notificationService
      .notifyRole(approverRole as Role, {
        title,
        message,
        candidateId: employeeId,
        event: "OFFICIAL_LETTER_PENDING_APPROVAL",
        divisionCode,
        redirectUrl,
      })
      .catch(() => { });

    // General HR Manager covers GM and Senior Manager HR approval queues,
    // so also notify them when a letter lands in either of those queues.
    if (approverRole === Role.GM || approverRole === Role.SENIOR_MANAGER_HR) {
      this.notificationService
        .notifyRole(Role.GENERAL_HR_MANAGER, {
          title,
          message,
          candidateId: employeeId,
          event: "OFFICIAL_LETTER_PENDING_APPROVAL",
          divisionCode,
          redirectUrl: "/executive/official-letters",
        })
        .catch(() => { });
    }
  }

  private notifyEmployeeLetterReady(employeeId: string, letterTypeName: string) {
    this.notificationService
      .notifyEmployee(employeeId, {
        title: "Your Official Letter is Ready",
        message: `Your ${letterTypeName} has been generated and is now available for download.`,
        event: "OFFICIAL_LETTER_COMPLETED",
        redirectUrl: "/employee/official-letters",
      })
      .catch(() => { });
  }
}
