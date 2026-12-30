import { prisma } from "../../../lib/prisma";
import { Logger } from "../../../utils/logger";
import {
  BehavioralInitiatorRole,
  BehavioralIssueStatus,
  BehavioralLetterStatus,
  BehavioralIssueType,
  BehavioralOutcomeType,
  EmploymentStatus,
  CancelWithdrawType,
  CancelWithdrawStatus,
} from "../../../../prisma/generated/prisma/enums";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { BehavioralIssueRepository } from "../repository/behavioral-issue.repository";
import { Role } from "../../../config/roles";
import * as path from "path";
import * as os from "os";
import * as fs from "fs";
import { randomUUID } from "crypto";
import { DocumentService } from "../../templateEngine/services/document.service";
import { UserSignService } from "../../user/services/userSign.service";
import { S3Service } from "../../../services/s3.service";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { buildDateParts } from "../../../utils/date";
import { buildAbsenceDateList } from "../../../utils/absenceDates";
import { splitAddress, formatDepartmentName } from "../../../utils/stringFormat.util";
import { DocumentSignatoryRuleRepository } from "../../documentSignatory/repository/documentSignatoryRule.repository";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { UserRepository } from "../../user/repositories/user.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HrisAccessService, HrisActor, HR_UNRESTRICTED_ROLES, SUBDIVISION_SCOPED_ROLES } from "./hris-access.service";

const logger = Logger.getInstance();

const ROLE_SIGNATORY_LABEL: Record<string, string> = {
  SENIOR_MANAGER_HR: "Senior Manager HR",
  GM: "General Manager",
  GENERAL_HR_MANAGER: "General HR Manager",
  HR_MANAGER: "Manager HR",
  CEO: "CEO",
  COO: "COO",
};

const SIGNATORY_LABEL_TO_ROLE: Record<string, Role> = {
  "Senior Manager HR": Role.SENIOR_MANAGER_HR,
  "General Manager": Role.GM,
  "General HR Manager": Role.GENERAL_HR_MANAGER,
  "Manager HR": Role.HR_MANAGER,
  CEO: Role.CEO,
  COO: Role.COO,
};

function resolveContractSignatoryRule(
  rules: {
    id: string;
    documentName: string;
    fromSalary: unknown;
    toSalary: unknown;
    signatory: string;
    isActive: boolean;
  }[],
  salary: number,
) {
  return rules.find(
    (r) =>
      r.isActive &&
      r.documentName === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT &&
      salary >= Number(r.fromSalary) &&
      (r.toSalary === null || salary <= Number(r.toSalary)),
  );
}

export class BehavioralIssueService {
  private notificationService = new AppNotificationService();
  private userSignService = new UserSignService();
  private s3Service = new S3Service();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private cancelWithdrawRepo = new BehavioralIssueRepository();
  private documentSignatoryRuleRepo = new DocumentSignatoryRuleRepository();
  private userRepository = new UserRepository();
  private access = new HrisAccessService();

  private async resolveTerminationSignatory(basicSalary: unknown) {
    const rules = await this.documentSignatoryRuleRepo.findAll();
    const salary = Number(basicSalary) || 0;
    return resolveContractSignatoryRule(rules, salary);
  }

  /** Blocks every normal workflow action while a cancel/withdraw request is awaiting Division Head approval. */
  /** Division Heads may only act on cases in their own subdivision(s), or cases already assigned to them directly. */
  private async assertDivisionHeadAuthorizedForIssue(userId: string, issue: { divisionHeadId: string | null; employee?: { subdivisionCode: string | null } | null }) {
    if (issue.divisionHeadId === userId) return;
    const lobCodes = await this.getDivisionHeadLobCodes(userId);
    if (!lobCodes.includes(issue.employee?.subdivisionCode ?? "")) {
      throw new ErrorHandler("You are not authorized to act on this behavioral issue", 403);
    }
  }

  private async getDivisionHeadLobCodes(userId: string): Promise<string[]> {
    const subDivs = await prisma.subDivisions.findMany({
      where: { divisionHeadId: userId },
      select: { lobCode: true },
    });
    return subDivs.map((s) => s.lobCode);
  }

  private assertNotPendingCancelWithdraw(issue: { cancelWithdrawStatus: CancelWithdrawStatus }) {
    if (issue.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("A cancel/withdraw request is pending approval for this issue", 400);
    }
  }

  private readonly BEHAVIORAL_TEMPLATE_MAP: Record<string, string> = {
    [BehavioralOutcomeType.FIRST_WARNING]: "First_Warning_Letter.docx",
    [BehavioralOutcomeType.SUSPENSION]: "Suspension_Letter.docx",
    [BehavioralOutcomeType.TERMINATION]: "Termination_Letter.docx",
    [BehavioralOutcomeType.DETAILED_TERMINATION]: "Termination_Letter_Detailed.docx",
    [BehavioralOutcomeType.CESSATION_OF_EMPLOYMENT]: "Cessation_Of_Employment.docx",
  };

  /** Inclusive calendar days between suspension start and end (e.g. May 29–Jun 4 = 7). */
  private computeSuspensionDurationDays(
    start?: Date | string | null,
    end?: Date | string | null,
  ): string | null {
    if (!start || !end) return null;
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return null;
    const startUtc = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
    const endUtc = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
    const days = Math.floor((endUtc - startUtc) / 86_400_000) + 1;
    return String(days);
  }

  private resolveSuspensionDuration(issue: {
    suspensionDuration?: string | null;
    suspensionStartDate?: Date | string | null;
    suspensionEndDate?: Date | string | null;
  }): string {
    if (issue.suspensionDuration) return String(issue.suspensionDuration);
    const computed = this.computeSuspensionDurationDays(
      issue.suspensionStartDate,
      issue.suspensionEndDate,
    );
    return computed ?? "7";
  }

  /** Suspension letter: Dear Sir / Dear Madam based on employee gender. */
  private resolveFormalSalutation(emp: { gender?: string | null }): string {
    const gender = String(emp?.gender ?? "").toUpperCase();
    if (gender === "MALE") return "Sir";
    if (gender === "FEMALE") return "Madam";
    return "Sir";
  }

  private getTemplateName(outcome: BehavioralOutcomeType, issueType: BehavioralIssueType): string | null {
    if (outcome === BehavioralOutcomeType.FIRST_WARNING) {
      if (issueType === BehavioralIssueType.PUNCTUALITY) {
        return "Warning_Letter_Template_Poor_Attendance.docx";
      }
      return "First_Warning_Letter.docx";
    }
    return this.BEHAVIORAL_TEMPLATE_MAP[outcome] || null;
  }

  private buildBehavioralLetterFields(issue: any, includeAck = false, _includeSmSign = false, _includeEmpSign = false) {
    const emp = issue.employee;
    const dateObj = new Date();
    const formattedDate = dateObj.toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });

    // First_Warning_Letter.docx, Warning_Letter_Template_Poor_Attendance.docx,
    // Cessation_Of_Employment.docx, Termination_Letter.docx, and Termination_Letter_Detailed.docx
    // (unlike the other behavioral templates) render dates as split day/suffix/month-year tags
    // and employee_address as a docxtemplater loop array.
    const isFirstWarningLetter =
      issue.outcomeType === BehavioralOutcomeType.FIRST_WARNING &&
      issue.issueType !== BehavioralIssueType.PUNCTUALITY;
    // Poor-attendance first warnings use a separate template (no date_of_incident tags there),
    // but it needs the same split date/address treatment as the other First Warning letter.
    const isPoorAttendanceWarning =
      issue.outcomeType === BehavioralOutcomeType.FIRST_WARNING &&
      issue.issueType === BehavioralIssueType.PUNCTUALITY;
    const isCessationOfEmployment = issue.outcomeType === BehavioralOutcomeType.CESSATION_OF_EMPLOYMENT;
    const isTermination = issue.outcomeType === BehavioralOutcomeType.TERMINATION;
    const isDetailedTermination = issue.outcomeType === BehavioralOutcomeType.DETAILED_TERMINATION;
    const isSuspension = issue.outcomeType === BehavioralOutcomeType.SUSPENSION;
    const usesSplitDateFormat =
      isFirstWarningLetter || isPoorAttendanceWarning || isCessationOfEmployment || isTermination || isDetailedTermination || isSuspension;
    const todayParts = buildDateParts(dateObj);
    const incidentDateParts =
      issue.incidentDate && !isNaN(new Date(issue.incidentDate).getTime())
        ? buildDateParts(new Date(issue.incidentDate))
        : null;
    const commencementDateParts =
      emp.commencementDate && !isNaN(new Date(emp.commencementDate).getTime())
        ? buildDateParts(new Date(emp.commencementDate))
        : null;
    const lastWorkingDateParts =
      issue.lastWorkingDate && !isNaN(new Date(issue.lastWorkingDate).getTime())
        ? buildDateParts(new Date(issue.lastWorkingDate))
        : null;
    const suspStartDateParts =
      issue.suspensionStartDate && !isNaN(new Date(issue.suspensionStartDate).getTime())
        ? buildDateParts(new Date(issue.suspensionStartDate))
        : null;
    const suspEndDateParts =
      issue.suspensionEndDate && !isNaN(new Date(issue.suspensionEndDate).getTime())
        ? buildDateParts(new Date(issue.suspensionEndDate))
        : null;

    const nameParts = (emp.fullName || "").trim().split(/\s+/).filter(Boolean);
    const lastName = nameParts[nameParts.length - 1] || "";
    const salutationPrefix = emp.gender === "FEMALE" ? "Ms." : emp.gender === "MALE" ? "Mr." : "";
    const formattedShortName = salutationPrefix && lastName ? `${salutationPrefix} ${lastName}` : "Sir / Madam";

    const fields: any = {
      date: usesSplitDateFormat ? todayParts.day : formattedDate,
      date_suffix: usesSplitDateFormat ? todayParts.suffix : "",
      date_end: usesSplitDateFormat ? todayParts.monthyear : "",
      full_name: emp.fullName,
      employee_full_name: emp.fullName,
      employee_designation: emp.designation?.title || "N/A",
      employee_department: formatDepartmentName(emp.department?.name) || emp.departmentId || "N/A",
      employee_no: emp.employeeNo || "N/A",
      employee_nic_no: emp.nicOrPassport || "N/A",
      nic_or_passport: emp.nicOrPassport || "N/A",
      salutation:
        issue.outcomeType === BehavioralOutcomeType.SUSPENSION
          ? this.resolveFormalSalutation(emp)
          : emp.gender === "FEMALE"
            ? "Miss"
            : "Mr",
      employee_commencement_date: isCessationOfEmployment
        ? (commencementDateParts?.day ?? "")
        : (emp.commencementDate && !isNaN(new Date(emp.commencementDate).getTime())) ? new Date(emp.commencementDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",
      employee_commencement_date_suffix: isCessationOfEmployment ? (commencementDateParts?.suffix ?? "") : "",
      employee_commencement_date_end: isCessationOfEmployment ? (commencementDateParts?.monthyear ?? "") : "",
      salutation_name: formattedShortName,
      employee_short_name: formattedShortName,
      incident_date: (issue.incidentDate && !isNaN(new Date(issue.incidentDate).getTime())) ? new Date(issue.incidentDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",
      date_of_incident: (isFirstWarningLetter || isSuspension)
        ? (incidentDateParts?.day ?? "")
        : (issue.incidentDate && !isNaN(new Date(issue.incidentDate).getTime())) ? new Date(issue.incidentDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",
      date_of_incident_suffix: (isFirstWarningLetter || isSuspension) ? (incidentDateParts?.suffix ?? "") : "",
      date_of_incident_end: (isFirstWarningLetter || isSuspension) ? (incidentDateParts?.monthyear ?? "") : "",
      issue_type: issue.issueType ? issue.issueType.replace(/_/g, " ") : "N/A",
      description: issue.description || "N/A",
      sop_reference: issue.sopReference || "Company Code of Conduct and Policies",
      explanation_days: issue.explanationDays || "3",
      division_name: issue.divisionErName || "N/A",
      susp_start_date: isSuspension
        ? (suspStartDateParts?.day ?? "")
        : (issue.suspensionStartDate && !isNaN(new Date(issue.suspensionStartDate).getTime())) ? new Date(issue.suspensionStartDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",
      susp_start_date_suffix: isSuspension ? (suspStartDateParts?.suffix ?? "") : "",
      susp_start_date_end: isSuspension ? (suspStartDateParts?.monthyear ?? "") : "",
      susp_end_date: isSuspension
        ? (suspEndDateParts?.day ?? "")
        : (issue.suspensionEndDate && !isNaN(new Date(issue.suspensionEndDate).getTime())) ? new Date(issue.suspensionEndDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",
      susp_end_date_suffix: isSuspension ? (suspEndDateParts?.suffix ?? "") : "",
      susp_end_date_end: isSuspension ? (suspEndDateParts?.monthyear ?? "") : "",
      // Redundant date fields for templates using different names
      suspension_start_date: (issue.suspensionStartDate && !isNaN(new Date(issue.suspensionStartDate).getTime())) ? new Date(issue.suspensionStartDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",
      suspension_end_date: (issue.suspensionEndDate && !isNaN(new Date(issue.suspensionEndDate).getTime())) ? new Date(issue.suspensionEndDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",

      // Dynamic suspension placeholders stored in database
      susp_duration: this.resolveSuspensionDuration(issue),
      susp_pay_status: issue.suspensionPayStatus || "without",
      preliminary_investigation_date: (issue.preliminaryInvestigationDate && !isNaN(new Date(issue.preliminaryInvestigationDate).getTime()))
        ? new Date(issue.preliminaryInvestigationDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" })
        : "[Date]",
      investigation_subject: issue.investigationSubject || "[brief description of the matter]",
      statement_date: (issue.statementDate && !isNaN(new Date(issue.statementDate).getTime()))
        ? new Date(issue.statementDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" })
        : "[Date]",
      incident_dates: issue.incidentDates || "[date(s)]",
      // Poor-attendance warning letter loops over individual absence/late dates.
      // incidentDates is a free-text field (e.g. "12 Jan 2026, 15 Jan 2026") — split it.
      list_of_dates: buildAbsenceDateList(issue.incidentDates, issue.incidentDate),
      misconduct_description: issue.misconductDescription || "[brief description of incident/misconduct]",
      susp_effective_status: issue.suspensionEffectiveStatus || "effective immediately",
      susp_effective_date: (issue.suspensionEffectiveDate && !isNaN(new Date(issue.suspensionEffectiveDate).getTime()))
        ? new Date(issue.suspensionEffectiveDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" })
        : "",
      handover_recipient: issue.handoverRecipient || "the respective Division HR",

      reason_for_inactive: issue.cessationReason || "N/A",
      reason_for_termination: issue.cessationReason || issue.misconductDescription || issue.description || "N/A",
      last_working_date: (isCessationOfEmployment || isTermination || isDetailedTermination)
        ? (lastWorkingDateParts?.day ?? "")
        : (issue.lastWorkingDate && !isNaN(new Date(issue.lastWorkingDate).getTime())) ? new Date(issue.lastWorkingDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",
      last_working_date_suffix: (isCessationOfEmployment || isTermination || isDetailedTermination) ? (lastWorkingDateParts?.suffix ?? "") : "",
      last_working_date_end: (isCessationOfEmployment || isTermination || isDetailedTermination) ? (lastWorkingDateParts?.monthyear ?? "") : "",
      last_working_dates: (issue.lastWorkingDate && !isNaN(new Date(issue.lastWorkingDate).getTime())) ? new Date(issue.lastWorkingDate).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "N/A",

      employee_address: usesSplitDateFormat
        ? splitAddress(emp.residentialAddress || "")
        : emp.residentialAddress || "N/A",

      // General placeholders to avoid "Multi error" if present in template
      company_name: "Port City BPO",
      hr_manager_name: "Senior Manager HR",
      approver_name: "",
      signature_role: "<%signature_role%>",
      approver_role_title: "<%approver_role_title%>",
      // employee_sign: "<%%employee_sign%>",
      "%employee_signature": "<%%employee_signature%>",
      // senior_manager_sign: "<%%senior_manager_sign%>",
      "%ceo_sign": "<%%ceo_sign%>",
      "%sign": "<%%sign%>",
      sign_name: "<%sign_name%>",
      "%sign_name": "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
      "%sign_deg": "<%sign_deg%>",
      "%ceo_signature": "<%%ceo_signature%>",
      "%gm_sign": "<%%gm_sign%>",
      "%gm_signature": "<%%gm_signature%>",
      "%approver_sign": "<%%approver_sign%>",
      "%ceo_name": "<%%ceo_name%>",
      "%gm_name": "<%%gm_name%>",


      "%senior_manager_sign": "<%%senior_manager_sign%>",
      "%employee_sign": "<%%employee_sign%>",

      employee_name: emp?.fullName || "N/A",
      acknowledgment_employee_name: emp?.fullName || "N/A",
      " acknowledgment_employee_name ": emp?.fullName || "N/A",
      acknowledgment_date: includeAck ? formattedDate : "<%acknowledgment_date%>",
    };

    return fields;
  }

  async createIssue(data: {
    employeeId: string;
    initiatorId: string;
    initiatorRole: BehavioralInitiatorRole;
    issueType: BehavioralIssueType;
    description: string;
    incidentDate: Date;
    evidenceKeys?: string[];
    sopReference?: string;
    explanationDays?: string;
  }) {
    const employee = await prisma.employee.findUnique({
      where: { id: data.employeeId, isDeleted: false },
      select: { fullName: true, divisionCode: true, subdivisionCode: true },
    });

    if (!employee) throw new ErrorHandler("Employee not found", 404);

    // 🛡️ Guard: Check if there is already a pending behavioral review for this employee
    const existingPending = await prisma.behavioralIssue.findFirst({
      where: {
        employeeId: data.employeeId,
        NOT: {
          status: {
            in: [BehavioralIssueStatus.COMPLETED, BehavioralIssueStatus.REJECTED]
          }
        }
      },
      select: { id: true, status: true }
    });

    if (existingPending) {
      throw new ErrorHandler(`Cannot initiate a new review. This employee already has an active behavioral case (${existingPending.status.replace(/_/g, " ")}) in progress.`, 409);
    }

    // Find the SubDivision to identify the Division Head and HRBP
    const subDivision = employee.subdivisionCode
      ? await prisma.subDivisions.findFirst({
        where: { lobCode: employee.subdivisionCode },
        select: { divisionHeadId: true, hrbpId: true, divisionErId: true }
      })
      : null;

    // Find the supervisor via SupervisorMapping
    const mapping = await prisma.supervisorMapping.findFirst({
      where: {
        subordinateId: data.employeeId,
        subordinate: { isDeleted: false },
      },
      select: { supervisorId: true },
    });

    let initialStatus: BehavioralIssueStatus = BehavioralIssueStatus.PENDING_INITIAL_APPROVAL;
    if (data.initiatorRole === BehavioralInitiatorRole.DIVISION_ER) {
      initialStatus = BehavioralIssueStatus.PENDING_SUPERVISOR_APPROVAL;
    } else if (data.initiatorRole === BehavioralInitiatorRole.DIVISION_HEAD) {
      initialStatus = BehavioralIssueStatus.PENDING_SUPERVISOR_COMMENT;
    }

    const issue = await prisma.behavioralIssue.create({
      data: {
        employeeId: data.employeeId,
        initiatorId: data.initiatorId,
        initiatorRole: data.initiatorRole,
        issueType: data.issueType,
        description: data.description,
        incidentDate: data.incidentDate,
        evidenceKeys: data.evidenceKeys || [],
        sopReference: data.sopReference || null,
        explanationDays: data.explanationDays || null,
        status: initialStatus,
        // If Division Head initiates, they don't need to approve their own request
        divisionHeadId: data.initiatorRole === BehavioralInitiatorRole.DIVISION_HEAD ? null : subDivision?.divisionHeadId,
        hrbpId: subDivision?.hrbpId,
        supervisorId: mapping?.supervisorId,
      },
      include: { employee: true }
    });

    // 🔔 System Socket Notifications ONLY (No Mails)
    await this.handleInitialNotifications(issue, employee.fullName, employee.divisionCode);

    return issue;
  }

  private async handleInitialNotifications(issue: any, empName: string, divisionCode: string) {
    const commonPayload = {
      candidateId: issue.employeeId,
      candidateName: empName,
      divisionCode,
      event: "BEHAVIORAL_ISSUE_RAISED",
    };

    // 1. Always notify HRBP and HR Ops Head (Standard for all initiators)
    await this.notificationService.notifyRole(Role.HRBP, {
      ...commonPayload,
      title: "Behavioral Issue Raised",
      message: `A behavioral issue has been raised for ${empName}. Review pending.`,
    });

    await this.notificationService.notifyRole(Role.HR_MANAGER, {
      ...commonPayload,
      title: "Behavioral Issue Alert",
      message: `New behavioral issue request for ${empName}.`,
    });

    // 2. Routing based on Initiator
    switch (issue.initiatorRole) {
      case BehavioralInitiatorRole.SUPERVISOR:
        // Approver: Division Head
        await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
          ...commonPayload,
          title: "Behavioral Warning Approval Required",
          message: `Supervisor has raised a behavioral issue for ${empName}. Please approve or reject.`,
          redirectUrl: `/division-head/behavioral-issues/${issue.id}`,
        });
        // Notify Division ER
        await this.notificationService.notifyRole(Role.DIVISION_ER, {
          ...commonPayload,
          title: "Behavioral Issue Notification",
          message: `Supervisor raised a behavioral issue for ${empName}.`,
        });
        break;

      case BehavioralInitiatorRole.DIVISION_ER:
        // Approvers: Division Head AND Supervisor
        await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
          ...commonPayload,
          title: "Behavioral Warning Approval Required",
          message: `Division ER has raised a behavioral issue for ${empName}. Please review and approve.`,
          redirectUrl: `/division-head/behavioral-issues/${issue.id}`,
        });
        // Notify Supervisor
        if (issue.supervisorId) {
          await this.notificationService.notifyUserById(issue.supervisorId, {
            ...commonPayload,
            title: "Behavioral Warning Approval Required",
            message: `Division ER has raised a behavioral issue for your subordinate ${empName}. Your approval is required.`,
            redirectUrl: `/employee/supervisor/behavioral-issues/${issue.id}`,
            candidateId: issue.employeeId,
          });
        }
        break;

      case BehavioralInitiatorRole.DIVISION_HEAD:
        // Notification for Supervisor comments
        if (issue.supervisorId) {
          await this.notificationService.notifyUserById(issue.supervisorId, {
            ...commonPayload,
            title: "Behavioral Issue Comment Required",
            message: `Division Head has raised a behavioral issue for ${empName}. Please provide your comments.`,
            redirectUrl: `/employee/supervisor/behavioral-issues/${issue.id}`,
            candidateId: issue.employeeId,
          });
        }
        // Notification for Division ER
        await this.notificationService.notifyRole(Role.DIVISION_ER, {
          ...commonPayload,
          title: "Behavioral Issue Notification",
          message: `Division Head raised a behavioral issue for ${empName}.`,
        });
        break;
    }
  }

  async divisionHeadApprove(issueId: string, actorId: string, approved: boolean, comment?: string) {
    const existing = await prisma.behavioralIssue.findUnique({ where: { id: issueId } });
    if (!existing) throw new ErrorHandler("Behavioral issue not found", 404);
    this.assertNotPendingCancelWithdraw(existing);

    let nextStatus: BehavioralIssueStatus = approved ? BehavioralIssueStatus.PENDING_HRBP_REVIEW : BehavioralIssueStatus.REJECTED;

    const issue = await prisma.behavioralIssue.update({
      where: { id: issueId },
      data: {
        divisionHeadId: actorId, // Update with the person who actually approved (DH or ER)
        divisionHeadApprovedAt: new Date(),
        divisionHeadComment: comment,
        status: nextStatus,
      },
      include: { employee: { select: { fullName: true } } },
    });

    const empName = issue.employee?.fullName ?? "the employee";

    if (approved) {
      // Notify HRBP for review
      await this.notificationService.notifyRole(Role.HRBP, {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_HRBP_REVIEW_PENDING",
        title: "HRBP Review Required",
        message: `Behavioral issue for ${empName} has been approved by the Division Head. Please record your feedback.`,
        redirectUrl: `/hrbp/behavioral-issues/${issueId}`,
      });

      // Also notify HR Manager
      await this.notificationService.notifyRole(Role.HR_MANAGER, {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_NOTIFICATION",
        title: "Behavioral Issue Progress",
        message: `Division Head approved the behavioral case for ${empName}. HRBP is now reviewing.`,
      });
    } else {
      // Rejected — notify initiator
      if (issue.initiatorId) {
        await this.notificationService.notifyEmployee(issue.initiatorId, {
          title: "Behavioral Issue Rejected",
          message: `Division Head has rejected the behavioral issue for ${empName}. Comment: ${comment || "No comment provided"}.`,
          event: "BEHAVIORAL_ISSUE_REJECTED",
          candidateId: issue.employeeId,
        });
      }
    }

    return issue;
  }

  async hrbpReview(issueId: string, hrbpId: string, approved: boolean, comment?: string, feedbackNotes?: string) {
    const existing = await prisma.behavioralIssue.findUnique({ where: { id: issueId } });
    if (!existing) throw new ErrorHandler("Behavioral issue not found", 404);
    this.assertNotPendingCancelWithdraw(existing);

    const issue = await prisma.behavioralIssue.update({
      where: { id: issueId },
      data: {
        hrbpId,
        hrbpReviewedAt: new Date(),
        hrbpComment: comment,
        hrbpFeedbackNotes: feedbackNotes,
        status: approved ? BehavioralIssueStatus.UNDER_INVESTIGATION : BehavioralIssueStatus.REJECTED,
      },
      include: { employee: { select: { fullName: true } } },
    });

    const empName = issue.employee?.fullName ?? "the employee";

    if (approved) {
      // Notify HR Ops for investigation
      await this.notificationService.notifyRole(Role.HR_OPS, {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_INVESTIGATION_PENDING",
        title: "HR Investigation Required",
        message: `Behavioral issue for ${empName} has been approved by HRBP. Please conduct the investigation.`,
        redirectUrl: `/hr-ops/behavioral-issues/${issueId}`,
      });
      // Also notify HR Manager
      await this.notificationService.notifyRole(Role.HR_MANAGER, {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_INVESTIGATION_PENDING",
        title: "Behavioral Issue: Investigation Stage",
        message: `HRBP approved the behavioral case for ${empName}. HR Ops is now conducting the investigation.`,
      });
    } else {
      // Rejected — notify Division Head and initiator
      await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_ISSUE_REJECTED",
        title: "Behavioral Issue Rejected by HRBP",
        message: `HRBP has rejected the behavioral issue for ${empName}. Comment: ${comment || "No comment provided"}.`,
      });
    }

    return issue;
  }

  async recordInvestigation(issueId: string, investigatorId: string, notes: string) {
    const existing = await prisma.behavioralIssue.findUnique({ where: { id: issueId } });
    if (!existing) throw new ErrorHandler("Behavioral issue not found", 404);
    this.assertNotPendingCancelWithdraw(existing);

    return prisma.behavioralIssue.update({
      where: { id: issueId },
      data: {
        isInvestigated: true,
        investigatedAt: new Date(),
        investigationNotes: notes,
        investigatedBy: investigatorId,
        status: BehavioralIssueStatus.OUTCOME_PENDING,
      },
    });
  }

  async finalizeOutcome(
    issueId: string,
    outcome: BehavioralOutcomeType,
    pipDuration?: number,
    suspensionStartDate?: Date,
    suspensionEndDate?: Date,
    lastWorkingDate?: Date,
    cessationReason?: string,
    suspensionDuration?: string,
    suspensionPayStatus?: string,
    preliminaryInvestigationDate?: Date,
    investigationSubject?: string,
    statementDate?: Date,
    incidentDates?: string,
    misconductDescription?: string,
    suspensionEffectiveStatus?: string,
    suspensionEffectiveDate?: Date,
    handoverRecipient?: string
  ) {
    const existing = await prisma.behavioralIssue.findUnique({
      where: { id: issueId },
      include: {
        employee: {
          include: {
            designation: true,
            department: true,
          }
        }
      },
    });
    if (!existing) throw new ErrorHandler("Behavioral issue not found", 404);
    this.assertNotPendingCancelWithdraw(existing);

    const empName = existing.employee?.fullName ?? "the employee";

    // Attach suspension dates and custom dynamic fields for building fields
    (existing as any).suspensionStartDate = suspensionStartDate;
    (existing as any).suspensionEndDate = suspensionEndDate;
    (existing as any).lastWorkingDate = lastWorkingDate;

    const resolvedSuspensionDuration =
      suspensionDuration ??
      this.computeSuspensionDurationDays(suspensionStartDate, suspensionEndDate) ??
      undefined;
    (existing as any).suspensionDuration = resolvedSuspensionDuration;
    (existing as any).suspensionPayStatus = suspensionPayStatus;
    (existing as any).preliminaryInvestigationDate = preliminaryInvestigationDate;
    (existing as any).investigationSubject = investigationSubject;
    (existing as any).statementDate = statementDate;
    (existing as any).incidentDates = incidentDates;
    (existing as any).misconductDescription = misconductDescription;
    (existing as any).suspensionEffectiveStatus = suspensionEffectiveStatus;
    (existing as any).suspensionEffectiveDate = suspensionEffectiveDate;
    (existing as any).handoverRecipient = handoverRecipient;
    (existing as any).outcomeType = outcome;

    const finalReason = cessationReason && cessationReason.trim() !== ""
      ? cessationReason
      : `Behavioral Issue - ${outcome.replace(/_/g, " ")}`;
    (existing as any).cessationReason = finalReason;

    // Fetch Division ER name for the division_name placeholder
    let divisionErName = "N/A";
    if (existing.employee?.subdivisionCode) {
      const subDiv = await prisma.subDivisions.findFirst({
        where: { lobCode: existing.employee.subdivisionCode },
        include: { divisionEr: true }
      });
      if (subDiv?.divisionEr) {
        divisionErName = subDiv.divisionEr.name || "N/A";
      }
    }
    (existing as any).divisionErName = divisionErName;

    let documentFileKey = existing.documentFileKey;

    // 1. Generate DOCX if outcome requires it
    const templateName = this.getTemplateName(outcome, existing.issueType);
    if (templateName) {
      const templatePath = path.join(process.cwd(), "src", "modules", "hris", "templates", templateName);
      const fields = this.buildBehavioralLetterFields(existing);
      logger.info(`[BEHAVIORAL] Generating document with template: ${templatePath}`);

      try {
        logger.info(`[BEHAVIORAL] Generating DOCX for ${outcome} using template: ${templateName}`);
        const docxBuffer = DocumentService.generateDocxBuffer(templatePath, fields);
        const key = this.s3Service.generateEntityKey(
          "employees",
          existing.employeeId,
          `BEHAVIORAL_${outcome}`,
          undefined,
          "docx"
        );

        const uploadRes = await this.s3Service.uploadFile({
          key,
          body: docxBuffer,
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        });
        documentFileKey = uploadRes.key;
        logger.info(`[BEHAVIORAL] DOCX uploaded to: ${documentFileKey}`);
      } catch (err: any) {
        logger.error("[BEHAVIORAL] Failed to generate/upload document:", err);
        // If it's a mandatory letter, we shouldn't proceed without it
        if (outcome !== BehavioralOutcomeType.PIP) {
          throw new Error(`Failed to generate the required document: ${err.message}`);
        }
      }
    }

    // ──────────────────────────────────────────────────────────────
    // LETTER FLOW OUTCOMES → Warning / Suspension Letter → Approval required
    // ──────────────────────────────────────────────────────────────
    if (outcome === BehavioralOutcomeType.FIRST_WARNING ||
      outcome === BehavioralOutcomeType.SUSPENSION ||
      outcome === BehavioralOutcomeType.CESSATION_OF_EMPLOYMENT) {

      const finalReasonForIssue = finalReason;

      let nextStatus: BehavioralIssueStatus = BehavioralIssueStatus.PENDING_LETTER_APPROVAL;
      let nextLetterStatus: BehavioralLetterStatus = BehavioralLetterStatus.PENDING_GM_APPROVAL;

      const issue = await prisma.behavioralIssue.update({
        where: { id: issueId },
        data: {
          outcomeType: outcome as BehavioralOutcomeType,
          outcomeIssuedAt: new Date(),
          documentFileKey,
          suspensionStartDate: suspensionStartDate ? new Date(suspensionStartDate) : undefined,
          suspensionEndDate: suspensionEndDate ? new Date(suspensionEndDate) : undefined,
          suspensionDuration: resolvedSuspensionDuration,
          suspensionPayStatus,
          preliminaryInvestigationDate: preliminaryInvestigationDate ? new Date(preliminaryInvestigationDate) : undefined,
          investigationSubject,
          statementDate: statementDate ? new Date(statementDate) : undefined,
          incidentDates,
          misconductDescription,
          suspensionEffectiveStatus,
          suspensionEffectiveDate: suspensionEffectiveDate ? new Date(suspensionEffectiveDate) : undefined,
          handoverRecipient,
          lastWorkingDate: lastWorkingDate ? new Date(lastWorkingDate) : undefined,
          cessationReason: finalReasonForIssue,
          status: nextStatus,
          letterStatus: nextLetterStatus,
          letterSentToGmAt: nextStatus === BehavioralIssueStatus.PENDING_LETTER_APPROVAL ? new Date() : null,
        },
      });

      let label = "Warning Letter";
      if (outcome === BehavioralOutcomeType.SUSPENSION) label = "Suspension Notice";
      if (outcome === BehavioralOutcomeType.CESSATION_OF_EMPLOYMENT) label = "Cessation of Employment";

      if (nextStatus === BehavioralIssueStatus.PENDING_LETTER_APPROVAL) {
        await this.notificationService.notifyRole(Role.GM, {
          candidateId: issue.employeeId,
          event: "BEHAVIORAL_LETTER_APPROVAL",
          title: "Letter Approval Required",
          message: `${label} for ${empName} requires your approval before issuing.`,
          redirectUrl: `/executive/behavioral-issues/${issueId}`,
        });
      } else {
        // Direct to employee for acknowledgement
        await this.notificationService.notifyUserById(issue.employeeId, {
          candidateId: issue.employeeId,
          event: "BEHAVIORAL_ACK_PENDING",
          title: `Behavioral Issue: ${label} Issued`,
          message: `A ${label} has been issued following the behavioral review. Please acknowledge.`,
          redirectUrl: `/employee/behavioral-issues`,
        });
      }

      if (outcome === BehavioralOutcomeType.CESSATION_OF_EMPLOYMENT) {
        await prisma.employee.update({
          where: { id: existing.employeeId },
          data: {
            dateOfInactive: lastWorkingDate ? new Date(lastWorkingDate) : null,
            reasonForInactive: finalReasonForIssue,
            employmentStatus: EmploymentStatus.TERMINATED,
          }
        });
      }

      return issue;
    }

    // ──────────────────────────────────────────────────────────────
    // MODERATE OUTCOME → Auto-trigger PIP workflow (No letter)
    // ──────────────────────────────────────────────────────────────
    if (outcome === BehavioralOutcomeType.PIP) {
      const issue = await prisma.behavioralIssue.update({
        where: { id: issueId },
        data: {
          outcomeType: outcome,
          outcomeIssuedAt: new Date(),
          status: BehavioralIssueStatus.COMPLETED,
        },
      });

      // --- Resolve Supervisor's User.id to Employee.id for PIP record ---
      let supervisorEmployeeId = issue.supervisorId; // Fallback
      if (issue.supervisorId) {
        const supervisorUser = await prisma.user.findUnique({
          where: { id: issue.supervisorId },
          select: { email: true }
        });
        if (supervisorUser?.email) {
          const supervisorEmp = await prisma.employee.findUnique({
            where: { email: supervisorUser.email, isDeleted: false },
            select: { id: true }
          });
          if (supervisorEmp) {
            supervisorEmployeeId = supervisorEmp.id;
          }
        }
      }

      // --- Create the PIP record in the database ---
      const duration = pipDuration || 30;
      const startDate = new Date();
      const endDate = new Date();
      endDate.setDate(startDate.getDate() + duration);

      await prisma.employeePIP.create({
        data: {
          employeeId: issue.employeeId,
          supervisorId: supervisorEmployeeId || issue.initiatorId, // Use initiator as fallback if no supervisor
          behavioralIssueId: issue.id,
          reason: `Behavioral Issue: ${issue.issueType.replace(/_/g, " ")} - ${issue.description}`,
          startDate,
          endDate,
          durationDays: duration,
          status: "ACTIVE",
        }
      });

      const pipPayload = {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_PIP_INITIATED",
        title: "PIP Initiated",
        message: `Behavioral issue for ${empName} outcome is PIP (${duration} Days). The PIP record has been created.`,
        redirectUrl: `/employee/supervisor/pips`, // Link to the supervisor's PIP dashboard
      };

      await Promise.all([
        this.notificationService.notifyRole(Role.HR_OPS, pipPayload),
        this.notificationService.notifyRole(Role.HRBP, pipPayload),
        this.notificationService.notifyRole(Role.DIVISION_HEAD, {
          candidateId: issue.employeeId,
          event: "BEHAVIORAL_PIP_INITIATED",
          title: "Behavioral Issue — PIP Initiated",
          message: `HR has determined that ${empName} requires a Performance Improvement Plan.`,
        }),
      ]);

      if (issue.initiatorId) {
        await this.notificationService.notifyEmployee(issue.initiatorId, {
          title: "Behavioral Issue — PIP Initiated",
          message: `The behavioral issue for ${empName} has been resolved. Outcome: PIP has been initiated.`,
          event: "BEHAVIORAL_PIP_INITIATED",
          candidateId: issue.employeeId,
        });
      }

      return issue;
    }

    // ──────────────────────────────────────────────────────────────
    // SEVERE OUTCOME → Termination Letter → CEO Approval → Discontinuation
    // ──────────────────────────────────────────────────────────────
    if (outcome === BehavioralOutcomeType.TERMINATION || outcome === BehavioralOutcomeType.DETAILED_TERMINATION) {

      let nextStatus: BehavioralIssueStatus = BehavioralIssueStatus.PENDING_LETTER_APPROVAL;
      let nextLetterStatus: BehavioralLetterStatus = BehavioralLetterStatus.PENDING_GM_APPROVAL;

      const issue = await prisma.behavioralIssue.update({
        where: { id: issueId },
        data: {
          outcomeType: outcome as BehavioralOutcomeType,
          outcomeIssuedAt: new Date(),
          documentFileKey,
          lastWorkingDate: lastWorkingDate ? new Date(lastWorkingDate) : undefined,
          cessationReason: finalReason,
          status: nextStatus,
          letterStatus: nextLetterStatus,
          letterSentToGmAt: nextStatus === BehavioralIssueStatus.PENDING_LETTER_APPROVAL ? new Date() : null,
        },
      });

      const label = "Termination Letter";

      if (nextStatus === BehavioralIssueStatus.PENDING_LETTER_APPROVAL) {
        const matchedRule = await this.resolveTerminationSignatory(
          existing.employee?.basicSalary,
        );
        const targetRole =
          (matchedRule ? SIGNATORY_LABEL_TO_ROLE[matchedRule.signatory] : null) ??
          Role.CEO;

        await this.notificationService.notifyRole(targetRole, {
          candidateId: issue.employeeId,
          event: "BEHAVIORAL_LETTER_APPROVAL",
          title: "Termination Approval Required",
          message: `${label} for ${empName} requires your approval.`,
          redirectUrl: `/executive/behavioral-issues/${issueId}`,
        });
      } else {
        // Direct to employee for acknowledgement
        await this.notificationService.notifyUserById(issue.employeeId, {
          candidateId: issue.employeeId,
          event: "BEHAVIORAL_ACK_PENDING",
          title: `Behavioral Issue: ${label} Issued`,
          message: `A ${label} has been issued following the behavioral review. Please acknowledge.`,
          redirectUrl: `/employee/behavioral-issues`,
        });
      }

      await prisma.employee.update({
        where: { id: existing.employeeId },
        data: {
          dateOfInactive: lastWorkingDate ? new Date(lastWorkingDate) : null,
          reasonForInactive: finalReason,
          employmentStatus: EmploymentStatus.TERMINATED,
        }
      });

      return issue;
    }

    throw new ErrorHandler(`Unknown outcome type: ${outcome}`, 400);
  }

  async supervisorComment(issueId: string, supervisorId: string, approved: boolean, comment: string) {
    const existing = await prisma.behavioralIssue.findUnique({ where: { id: issueId } });
    if (!existing) throw new ErrorHandler("Behavioral issue not found", 404);
    // Only the supervisor of this case (or the employee's mapped supervisor) may give the supervisor input.
    if (existing.supervisorId !== supervisorId &&
        !(await this.access.isSupervisorOf({ id: supervisorId, role: "" }, existing.employeeId))) {
      throw new ErrorHandler("You are not the supervisor for this case", 403);
    }
    this.assertNotPendingCancelWithdraw(existing);

    const data: any = {
      isSupervisorApproved: approved,
      supervisorActionAt: new Date(),
      supervisorComment: comment,
    };

    // Routing Logic based on Initiator
    if (existing.initiatorRole === BehavioralInitiatorRole.DIVISION_HEAD) {
      // DH initiated: supervisor comment/input moves it directly to Outcome Pending (skipping HR investigation stage as per user flow)
      // or to PENDING_EMPLOYEE_ACK if outcome was already set (though usually it's not)
      data.status = BehavioralIssueStatus.OUTCOME_PENDING;
    } else if (existing.initiatorRole === BehavioralInitiatorRole.DIVISION_ER) {
      // ER initiated: supervisor approval moves it to Division Head for final approval
      data.status = approved ? BehavioralIssueStatus.PENDING_INITIAL_APPROVAL : BehavioralIssueStatus.REJECTED;
    }

    const issue = await prisma.behavioralIssue.update({
      where: { id: issueId },
      data,
      include: { employee: true },
    });

    if (data.status === BehavioralIssueStatus.PENDING_INITIAL_APPROVAL) {
      // Notify DH for final approval (for ER initiated cases)
      if (issue.divisionHeadId) {
        await this.notificationService.notifyUserById(issue.divisionHeadId, {
          candidateId: issue.employeeId,
          event: "BEHAVIORAL_DH_APPROVAL_PENDING",
          title: "DH Approval Required (ER Case)",
          message: `Supervisor has approved an ER-initiated case for ${issue.employee?.fullName}. Your final approval is required.`,
          redirectUrl: `/division-head/behavioral-issues/${issueId}`,
        });
      }
    }

    if (data.status === BehavioralIssueStatus.OUTCOME_PENDING) {
      // Notify HR Ops to set outcome (for DH initiated cases)
      await this.notificationService.notifyRole(Role.HR_OPS, {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_OUTCOME_PENDING",
        title: "Behavioral Outcome Required",
        message: `Division Head case for ${issue.employee?.fullName} is ready for outcome selection.`,
        redirectUrl: `/hr-ops/behavioral-issues/${issueId}`,
      });
    }

    return issue;
  }

  async approveLetter(issueId: string, approverId: string, approved: boolean, comment?: string, signatureFile?: Express.Multer.File) {
    const issue = await prisma.behavioralIssue.findUnique({
      where: { id: issueId },
      include: { employee: { include: { designation: true, department: true } } }
    });

    if (!issue) throw new ErrorHandler("Behavioral issue not found", 404);
    this.assertNotPendingCancelWithdraw(issue);
    if (issue.letterStatus !== BehavioralLetterStatus.PENDING_GM_APPROVAL) throw new ErrorHandler("Letter is not pending approval", 409);

    const approverUser = await prisma.user.findUnique({
      where: { id: approverId },
      select: { name: true, role: true },
    });

    if (
      issue.outcomeType === BehavioralOutcomeType.TERMINATION ||
      issue.outcomeType === BehavioralOutcomeType.DETAILED_TERMINATION
    ) {
      const matchedRule = await this.resolveTerminationSignatory(
        issue.employee?.basicSalary,
      );
      if (
        matchedRule &&
        ROLE_SIGNATORY_LABEL[approverUser?.role || ""] !== matchedRule.signatory
      ) {
        throw new ErrorHandler("You are not the designated signatory for this termination letter", 403);
      }
    }

    const empName = issue.employee?.fullName ?? "the employee";

    // Fetch Division ER name for the division_name placeholder
    let divisionErName = "N/A";
    if (issue.employee?.subdivisionCode) {
      const subDiv = await prisma.subDivisions.findFirst({
        where: { lobCode: issue.employee.subdivisionCode },
        include: { divisionEr: true }
      });
      if (subDiv?.divisionEr) {
        divisionErName = subDiv.divisionEr.name || "N/A";
      }
    }
    (issue as any).divisionErName = divisionErName;

    if (!approved) {
      const updated = await prisma.behavioralIssue.update({
        where: { id: issueId },
        data: {
          letterStatus: BehavioralLetterStatus.GM_REJECTED,
          gmId: approverId,
          gmRejectedAt: new Date(),
          gmComment: comment,
          status: BehavioralIssueStatus.OUTCOME_PENDING
        }
      });
      await this.notificationService.notifyRole(Role.HR_OPS, {
        candidateId: issue.employeeId,
        event: "BEHAVIORAL_LETTER_REJECTED",
        title: "Letter Rejected",
        message: `The letter for ${empName} was rejected by the executive. Please revise.`
      });
      return updated;
    }

    if (!issue.documentFileKey) throw new ErrorHandler("No document found for this issue.", 404);

    let documentFileKey = issue.documentFileKey;
    const tempFiles: string[] = [];

    try {
      // Fetch the DOCX from S3 that was stored during finalizeOutcome
      const { buffer: docxBuffer } = await this.s3Service.getFileByKey(issue.documentFileKey);
      const tempDocxPath = path.join(os.tmpdir(), `behavioral_sign_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, docxBuffer);
      tempFiles.push(tempDocxPath);

      let approverSignPath = "";
      const signatures: Record<string, string> = {};

      if (signatureFile) {
        await this.userSignService.uploadSign(approverId, signatureFile);
      }

      const approverSignBuffer = await this.userSignService.getUserSignBuffer(approverId);
      if (approverSignBuffer) {
        const signPath = path.join(os.tmpdir(), `approver_sign_${randomUUID()}.png`);
        fs.writeFileSync(signPath, approverSignBuffer);
        tempFiles.push(signPath);
        approverSignPath = signPath;
      }

      if (!approverSignPath) {
        throw new ErrorHandler("Approver signature not found. Please upload a signature in your profile.", 400);
      }

      signatures["senior_manager_sign"] = approverSignPath;
      signatures["ceo_sign"] = approverSignPath;
      signatures["sign"] = approverSignPath;
      signatures["ceo_signature"] = approverSignPath;
      signatures["gm_sign"] = approverSignPath;
      signatures["gm_signature"] = approverSignPath;
      signatures["approver_sign"] = approverSignPath;

      const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approverId);
      const ROLE_LABELS: Record<string, string> = {
        SENIOR_MANAGER_HR: "Senior Manager Human Resources",
        GM: "General Manager",
        GENERAL_HR_MANAGER: "General HR Manager",
        CEO: "Chief Executive Officer",
        COO: "Chief Operating Officer",
      };

      const resolvedRoleLabel =
        approverRoleDisplayName ||
        ROLE_LABELS[approverUser?.role || ""] ||
        approverUser?.role ||
        "General Manager";

      const fields = {
        ...this.buildBehavioralLetterFields(issue),
        signature_role: resolvedRoleLabel,
        approver_role_title: resolvedRoleLabel,
        approver_name: approverUser?.name || "",
        sign_name: approverUser?.name || "",
        sign_deg: resolvedRoleLabel,
      };

      // First Warning (covers First_Warning_Letter + Warning_Letter_Template_Poor_Attendance for PUNCTUALITY)
      // and Suspension letters are saved as DOCX — employee still needs to sign.
      // Cessation, Termination, and Detailed Termination are saved as final signed PDFs.
      const saveAsDocx =
        issue.outcomeType === BehavioralOutcomeType.FIRST_WARNING || // includes poor attendance warning
        issue.outcomeType === BehavioralOutcomeType.SUSPENSION;

      logger.info(`Saving document as: ${saveAsDocx ? "DOCX" : "PDF"}`);

      if (saveAsDocx) {
        const docxBuffer = DocumentService.generateDocxWithSignature(tempDocxPath, fields, signatures, ["employee_sign", "employee_signature"]);
        logger.info(`Document saved as DOCX: ${documentFileKey}`);
        await this.s3Service.uploadFile({
          key: documentFileKey,
          body: docxBuffer,
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

      } else {
        const pdfBuffer = await DocumentService.generatePdfWithSignature(tempDocxPath, fields, signatures);
        // Swap .docx -> .pdf so the S3 key extension matches the actual content —
        // otherwise the file/view route feeds these PDF bytes to LibreOffice as if
        // they were a docx and conversion fails ("invalid document").
        documentFileKey = documentFileKey.replace(/\.docx$/i, ".pdf");
        await this.s3Service.uploadFile({
          key: documentFileKey,
          body: pdfBuffer,
          contentType: "application/pdf",
        });
      }

      // Add to Employee Documents if it's a final letter (Termination/Cessation)
      if (!saveAsDocx && issue.outcomeType) {
        await this.employeeMasterDataRepository.addEmployeeDocument(issue.employeeId, {
          documentType: `BEHAVIORAL_${issue.outcomeType}`,
          fileName: `${issue.outcomeType.replace(/_/g, " ")} Letter.pdf`,
          fileKey: documentFileKey,
          mimeType: "application/pdf",
          isApproved: true,
          notes: `Formal ${issue.outcomeType.toLowerCase().replace(/_/g, " ")} letter issued via behavioral review.`,
        });
      }
    } catch (err) {
      logger.error("Failed to sign behavioral letter:", err);
      if (err instanceof ErrorHandler) throw err; // keep the real message and status for the user
      throw new Error("Failed to process document signing: " + (err as Error).message);
    } finally {
      tempFiles.forEach(f => { if (fs.existsSync(f)) fs.unlinkSync(f); });
    }

    const updated = await prisma.behavioralIssue.update({
      where: { id: issueId },
      data: {
        letterStatus: BehavioralLetterStatus.ISSUED,
        gmId: approverId,
        gmApprovedAt: new Date(),
        gmComment: comment,
        status: BehavioralIssueStatus.PENDING_EMPLOYEE_ACK,
        documentFileKey: documentFileKey
      }
    });

    if (
      issue.outcomeType === BehavioralOutcomeType.CESSATION_OF_EMPLOYMENT ||
      issue.outcomeType === BehavioralOutcomeType.TERMINATION ||
      issue.outcomeType === BehavioralOutcomeType.DETAILED_TERMINATION
    ) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const lwd = issue.lastWorkingDate ? new Date(issue.lastWorkingDate) : null;
      if (lwd) lwd.setHours(0, 0, 0, 0);

      // Only deactivate immediately if LWD is today or in the past.
      // If LWD is in the future, the scheduled cron job will deactivate them.
      if (!lwd || lwd.getTime() <= today.getTime()) {
        if (issue.employee?.activeCarder === true) {
          await prisma.employee.update({
            where: { id: issue.employeeId },
            data: { activeCarder: false }
          });
        }

        if (issue.employee?.email) {
          await prisma.user.updateMany({
            where: { email: issue.employee.email, isActive: true },
            data: { isActive: false }
          });
        }
      }
    }

    await this.notifyEmployeeForAck(updated);
    return updated;
  }

  async employeeAcknowledge(issueId: string, employeeUserId: string, comment?: string, signatureFile?: Express.Multer.File) {
    const issue = await (prisma.behavioralIssue.findFirst({
      where: { id: issueId },
      include: {
        employee: { include: { designation: true, department: true } },
        initiator: true,
      }
    }) as any);

    if (!issue) throw new ErrorHandler("Behavioral issue not found.", 404);
    this.assertNotPendingCancelWithdraw(issue);

    // Fetch Division ER name for the division_name placeholder
    let divisionErName = "N/A";
    if (issue.employee?.subdivisionCode) {
      const subDiv = await prisma.subDivisions.findFirst({
        where: { lobCode: issue.employee.subdivisionCode },
        include: { divisionEr: true }
      });
      if (subDiv?.divisionEr) {
        divisionErName = subDiv.divisionEr.name || "N/A";
      }
    }
    issue.divisionErName = divisionErName;

    if (issue.status !== BehavioralIssueStatus.PENDING_EMPLOYEE_ACK) {
      throw new ErrorHandler("This issue is not pending your acknowledgement.", 409);
    }

    const user = await prisma.user.findUnique({
      where: { id: employeeUserId },
      select: { email: true }
    });

    if (!user || issue.employee.email !== user.email) {
      throw new ErrorHandler("You are not authorized to acknowledge this issue.", 403);
    }

    const acknowledgedAt = new Date();

    // Only First Warning / Suspension letters are stored as an editable DOCX with an
    // employee_sign placeholder (see saveAsDocx in approveLetter) — Termination, Detailed
    // Termination, and Cessation are already finalized as signed PDFs with no such tag, so
    // re-fetching and re-rendering them as a docx here would fail (the bytes aren't a docx).
    const letterAcceptsEmployeeSignature =
      issue.outcomeType === BehavioralOutcomeType.FIRST_WARNING ||
      issue.outcomeType === BehavioralOutcomeType.SUSPENSION;

    // Fetch existing DOCX from S3, embed employee signature, convert to PDF, overwrite same key
    if (issue.documentFileKey && letterAcceptsEmployeeSignature) {
      const tempFiles: string[] = [];
      try {
        const { buffer: docxBuffer } = await this.s3Service.getFileByKey(issue.documentFileKey);
        const tempDocxPath = path.join(os.tmpdir(), `behavioral_ack_${randomUUID()}.docx`);
        fs.writeFileSync(tempDocxPath, docxBuffer);
        tempFiles.push(tempDocxPath);

        const signatures: Record<string, string> = {};

        if (signatureFile) {
          await this.userSignService.uploadSign(employeeUserId, signatureFile);
        }

        const signBuffer = await this.userSignService.getUserSignBuffer(employeeUserId);
        if (signBuffer) {
          const signPath = path.join(os.tmpdir(), `emp_sign_${randomUUID()}.png`);
          fs.writeFileSync(signPath, signBuffer);
          tempFiles.push(signPath);
          signatures["employee_signature"] = signPath;
          signatures["employee_sign"] = signPath;
        }

        const fields = {
          ...this.buildBehavioralLetterFields(issue, true),
          approver_name: "",
          signature_role: "Authorized Signatory",
        };

        logger.info(`[BEHAVIORAL ACK] Signing fetched DOCX for issue ${issueId}, signature keys: ${Object.keys(signatures).join(", ")}`);

        const finalPdfBuffer = await DocumentService.generatePdfWithSignature(tempDocxPath, fields, signatures);

        await this.s3Service.uploadFile({
          key: issue.documentFileKey,
          body: finalPdfBuffer,
          contentType: "application/pdf"
        });

        // Add/Update in Employee Documents after final acknowledgement
        if (issue.outcomeType) {
          await this.employeeMasterDataRepository.addEmployeeDocument(issue.employeeId, {
            documentType: `BEHAVIORAL_${issue.outcomeType}`,
            fileName: `${issue.outcomeType.replace(/_/g, " ")} Letter (Signed).pdf`,
            fileKey: issue.documentFileKey,
            mimeType: "application/pdf",
            isApproved: true,
            notes: `Formal ${issue.outcomeType.toLowerCase().replace(/_/g, " ")} letter signed and acknowledged by employee.`,
          });
        }
      } catch (err) {
        logger.error("Failed to add employee signature to behavioral letter:", err);
      } finally {
        tempFiles.forEach(f => { if (fs.existsSync(f)) fs.unlinkSync(f); });
      }
    }

    const updated = await prisma.behavioralIssue.update({
      where: { id: issueId },
      data: {
        isEmployeeAcknowledged: true,
        employeeAcknowledgedAt: acknowledgedAt,
        employeeComment: comment,
        status: BehavioralIssueStatus.COMPLETED,
      },
      include: { employee: true },
    });

    // ... notifications ...
    await this.notificationService.notifyRole(Role.HRBP, {
      candidateId: updated.employeeId,
      event: "BEHAVIORAL_ISSUE_COMPLETED",
      title: "Behavioral Case Completed",
      message: `Employee ${updated.employee.fullName} has acknowledged the formal letter. The behavioral case is now closed.`,
    });

    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CANCEL / WITHDRAW: Supervisor, Division ER, or HRBP requests it (needs Division
  // Head approval); Division Head requesting it applies immediately since they are
  // also the approver.
  // ─────────────────────────────────────────────────────────────────────────────
  async requestCancelOrWithdraw(
    issueId: string,
    actedBy: { userId: string; employeeId?: string; role: Role },
    reason: string,
    type: "CANCEL" | "WITHDRAW" = "CANCEL",
  ) {
    if (!reason?.trim()) throw new ErrorHandler("Reason is required", 400);

    const issue = await this.cancelWithdrawRepo.findById(issueId);
    if (!issue) throw new ErrorHandler("Behavioral issue not found", 404);

    const terminalStatuses: BehavioralIssueStatus[] = [
      BehavioralIssueStatus.COMPLETED,
      BehavioralIssueStatus.REJECTED,
      BehavioralIssueStatus.CANCELLED,
    ];
    if (terminalStatuses.includes(issue.status)) {
      throw new ErrorHandler("This behavioral issue has already been finalized and cannot be cancelled or withdrawn", 409);
    }
    this.assertNotPendingCancelWithdraw(issue);

    if (
      actedBy.role === Role.EMPLOYEE &&
      actedBy.employeeId !== issue.supervisorId &&
      actedBy.employeeId !== issue.initiatorId
    ) {
      throw new ErrorHandler("You are not authorized to cancel or withdraw this behavioral issue", 403);
    }

    if (actedBy.role === Role.DIVISION_HEAD) {
      await this.assertDivisionHeadAuthorizedForIssue(actedBy.userId, issue);
    }

    const cancelType = type === "WITHDRAW" ? CancelWithdrawType.WITHDRAW : CancelWithdrawType.CANCEL;
    const actionLabel = cancelType === CancelWithdrawType.WITHDRAW ? "withdraw" : "cancel";
    const empName = issue.employee?.fullName ?? "the employee";

    // Division Head is also the approver for this workflow — nothing to route to.
    if (actedBy.role === Role.DIVISION_HEAD) {
      const updated = await this.cancelWithdrawRepo.updateStatus(issueId, BehavioralIssueStatus.CANCELLED, {
        cancelWithdrawType: cancelType,
        cancelWithdrawReason: reason.trim(),
        cancelWithdrawRequestedById: actedBy.userId,
        cancelWithdrawRequestedAt: new Date(),
        cancelWithdrawDecisionById: actedBy.userId,
        cancelWithdrawDecisionAt: new Date(),
        cancelWithdrawDecisionComment: "Auto-approved (raised by Division Head)",
      });

      await this.notificationService.notifyEmployee(issue.employeeId, {
        title: `Behavioral Issue ${actionLabel}led`,
        message: `The behavioral issue involving you has been ${actionLabel}led by the Division Head.`,
        event: "BEHAVIORAL_ISSUE_CANCELLED",
        redirectUrl: `/employee/behavioral-issues`,
      }).catch(() => {});

      return updated;
    }

    const updated = await this.cancelWithdrawRepo.updateStatus(issueId, issue.status, {
      cancelWithdrawType: cancelType,
      cancelWithdrawStatus: CancelWithdrawStatus.PENDING_APPROVAL,
      cancelWithdrawReason: reason.trim(),
      cancelWithdrawRequestedById: actedBy.userId,
      cancelWithdrawRequestedAt: new Date(),
    });

    await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
      title: `Behavioral Issue — ${actionLabel === "withdraw" ? "Withdrawal" : "Cancellation"} Approval Required`,
      message: `A request to ${actionLabel} the behavioral issue for ${empName} needs your approval.`,
      candidateId: issue.employeeId,
      candidateName: empName,
      event: "BEHAVIORAL_ISSUE_CANCEL_WITHDRAW_REQUESTED",
      redirectUrl: `/division-head/behavioral-issues`,
    }).catch(() => {});

    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Get all behavioral issues with a cancel/withdraw request awaiting approval
  // ─────────────────────────────────────────────────────────────────────────────
  async getPendingCancelWithdrawals(actedBy: { userId: string; role: Role }) {
    const lobCodes = await this.getDivisionHeadLobCodes(actedBy.userId);
    return this.cancelWithdrawRepo.findPendingCancelWithdrawals({ userId: actedBy.userId, lobCodes });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Approve or reject a pending cancel/withdraw request
  // ─────────────────────────────────────────────────────────────────────────────
  async decideCancelWithdraw(
    issueId: string,
    actedBy: { userId: string; role: Role },
    decision: "APPROVE" | "REJECT",
    comment?: string,
  ) {
    const issue = await this.cancelWithdrawRepo.findById(issueId);
    if (!issue) throw new ErrorHandler("Behavioral issue not found", 404);

    if (actedBy.role === Role.DIVISION_HEAD) {
      await this.assertDivisionHeadAuthorizedForIssue(actedBy.userId, issue);
    }

    if (issue.cancelWithdrawStatus !== CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("There is no pending cancel/withdraw request for this behavioral issue", 400);
    }

    const isWithdraw = issue.cancelWithdrawType === CancelWithdrawType.WITHDRAW;
    const actionLabel = isWithdraw ? "withdrawal" : "cancellation";
    const empName = issue.employee?.fullName ?? "the employee";

    const updated = await this.cancelWithdrawRepo.updateStatus(
      issueId,
      decision === "APPROVE" ? BehavioralIssueStatus.CANCELLED : issue.status,
      {
        cancelWithdrawStatus: CancelWithdrawStatus.NONE,
        cancelWithdrawDecisionById: actedBy.userId,
        cancelWithdrawDecisionAt: new Date(),
        cancelWithdrawDecisionComment: comment ?? "",
      },
    );

    // Notify whoever actually raised the request — not always the Division ER/HRBP/Supervisor.
    const requester = issue.cancelWithdrawRequestedBy;
    if (requester) {
      await this.notificationService.notifyUserById(requester.id, {
        title: decision === "APPROVE" ? `Behavioral Issue ${actionLabel} approved` : `Behavioral Issue ${actionLabel} request rejected`,
        message:
          decision === "APPROVE"
            ? `Your request to ${isWithdraw ? "withdraw" : "cancel"} the behavioral issue for ${empName} has been approved.`
            : `Your request to ${isWithdraw ? "withdraw" : "cancel"} the behavioral issue for ${empName} has been rejected.`,
        event: decision === "APPROVE" ? "BEHAVIORAL_ISSUE_CANCEL_WITHDRAW_APPROVED" : "BEHAVIORAL_ISSUE_CANCEL_WITHDRAW_REJECTED",
      }).catch(() => {});
    }

    if (decision === "APPROVE") {
      await this.notificationService.notifyEmployee(issue.employeeId, {
        title: `Behavioral Issue ${actionLabel}`,
        message: `The behavioral issue involving you has been ${isWithdraw ? "withdrawn" : "cancelled"}.`,
        event: "BEHAVIORAL_ISSUE_CANCELLED",
        redirectUrl: `/employee/behavioral-issues`,
      }).catch(() => {});
    }

    return updated;
  }

  private async notifyEmployeeForAck(issue: any) {
    await this.notificationService.notifyEmployee(issue.employeeId, {
      title: "Behavioral Issue Notification",
      message: `A behavioral issue has been raised and approved. Please review and acknowledge.`,
      event: "BEHAVIORAL_EMPLOYEE_ACK",
      redirectUrl: `/employee/behavioral-issues`,
    });
  }

  async getIssuesForRole(
    userId: string,
    role: Role,
    options: {
      page?: number;
      limit?: number;
      search?: string;
      status?: string;
    } = {}
  ) {
    const { page = 1, limit = 10, search, status } = options;
    const skip = (page - 1) * limit;

    // Resolve the current user to their employee profile via email
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ErrorHandler("User not found", 404);

    const currentEmployee = await prisma.employee.findFirst({
      where: { email: user.email, isDeleted: false },
    });

    const where: any = {};
    const empId = currentEmployee?.id;

    let roleDefaultRestriction: any = undefined;

    // Roles that never see behavioral cases must not fall through to "see everything".
    const rolesWithCaseAccess: Role[] = [
      Role.EMPLOYEE, Role.DIVISION_HEAD, Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD,
      ...HR_UNRESTRICTED_ROLES,
    ];
    if (!rolesWithCaseAccess.includes(role)) {
      throw new ErrorHandler("You are not authorized to view behavioral cases", 403);
    }

    if (role === Role.EMPLOYEE) {
      // An undefined value in a Prisma filter means "no filter", so only add conditions that have a value.
      where.OR = [
        ...(empId ? [{
          employeeId: empId,
          status: { in: [BehavioralIssueStatus.PENDING_EMPLOYEE_ACK, BehavioralIssueStatus.COMPLETED] }
        }, { initiatorId: empId }] : []),
        { supervisorId: userId },
      ];
    } else if (role === Role.DIVISION_HEAD) {
      const headSubDivs = await prisma.subDivisions.findMany({
        where: { divisionHeadId: userId },
        select: { lobCode: true }
      });
      const headSubDivCodes = headSubDivs.map(s => s.lobCode);

      where.OR = [
        ...(empId ? [{ initiatorId: empId }] : []),
        { divisionHeadId: userId },
        { employee: { subdivisionCode: { in: headSubDivCodes } } },
      ];
    } else if (role === Role.DIVISION_ER) {
      const erSubDivs = await prisma.subDivisions.findMany({
        where: { divisionErId: userId },
        select: { lobCode: true }
      });
      const erSubDivCodes = erSubDivs.map(s => s.lobCode);

      where.OR = [
        ...(empId ? [{ initiatorId: empId }] : []),
        { employee: { subdivisionCode: { in: erSubDivCodes } } },
      ];
    } else if (role === Role.HRBP || role === Role.HRBP_HEAD) {
      const hrbpSubDivs = await prisma.subDivisions.findMany({
        where: { OR: [{ hrbpId: userId }, { hrbpHeadId: userId }] },
        select: { lobCode: true }
      });
      const hrbpSubDivCodes = hrbpSubDivs.map(s => s.lobCode);

      where.employee = { subdivisionCode: { in: hrbpSubDivCodes } };
      roleDefaultRestriction = { not: BehavioralIssueStatus.PENDING_INITIAL_APPROVAL };
    } else if (role === Role.HR_OPS || role === Role.HR_MANAGER) {
      roleDefaultRestriction = { notIn: [BehavioralIssueStatus.PENDING_INITIAL_APPROVAL, BehavioralIssueStatus.PENDING_HRBP_REVIEW] };
    } else if (
      role === Role.CEO ||
      role === Role.GENERAL_HR_MANAGER ||
      role === Role.SENIOR_MANAGER_HR ||
      role === Role.GM ||
      role === Role.COO
    ) {
      roleDefaultRestriction = {
        in: [
          BehavioralIssueStatus.PENDING_LETTER_APPROVAL,
          BehavioralIssueStatus.PENDING_EMPLOYEE_ACK,
          BehavioralIssueStatus.COMPLETED,
        ],
      };
      if (role === Role.CEO) {
        where.outcomeType = { in: ["TERMINATION", "DETAILED_TERMINATION"] };
      }
    }

    const isExecutiveRole =
      role === Role.CEO ||
      role === Role.GENERAL_HR_MANAGER ||
      role === Role.SENIOR_MANAGER_HR ||
      role === Role.GM ||
      role === Role.COO;

    // 1. Apply status filters (Normalize to uppercase)
    const normalizedStatus = status?.toUpperCase();

    if (normalizedStatus === "ALL") {
      // Show everything visible to the role
      if (roleDefaultRestriction) where.status = roleDefaultRestriction;
      else delete where.status;
    } else if (normalizedStatus === "COMPLETED") {
      where.status = BehavioralIssueStatus.COMPLETED;
    } else if (normalizedStatus === "PENDING") {
      // Active items only
      const pendingStatuses = [
        BehavioralIssueStatus.PENDING_INITIAL_APPROVAL,
        BehavioralIssueStatus.PENDING_SUPERVISOR_APPROVAL,
        BehavioralIssueStatus.PENDING_SUPERVISOR_COMMENT,
        BehavioralIssueStatus.PENDING_EMPLOYEE_ACK,
        BehavioralIssueStatus.PENDING_HRBP_REVIEW,
        BehavioralIssueStatus.UNDER_INVESTIGATION,
        BehavioralIssueStatus.OUTCOME_PENDING,
        BehavioralIssueStatus.PENDING_LETTER_APPROVAL
      ];

      // Filter these by role restrictions if they exist
      if (roleDefaultRestriction) {
        if (roleDefaultRestriction.notIn) {
          where.status = { in: pendingStatuses.filter(s => !roleDefaultRestriction.notIn.includes(s)) };
        } else if (roleDefaultRestriction.not) {
          where.status = { in: pendingStatuses.filter(s => s !== roleDefaultRestriction.not) };
        } else {
          where.status = { in: pendingStatuses };
        }
      } else {
        where.status = { in: pendingStatuses };
      }
    } else if (normalizedStatus) {
      // Check if the requested status is a valid enum value
      if (Object.values(BehavioralIssueStatus).includes(normalizedStatus as any)) {
        where.status = normalizedStatus;
      }
    } else {
      // Default: use role restriction
      if (roleDefaultRestriction) where.status = roleDefaultRestriction;
    }

    const employeeNotDeleted: Record<string, unknown> = { isDeleted: false };
    if (search?.trim()) {
      employeeNotDeleted.fullName = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    if (where.employee) {
      where.employee = { AND: [where.employee, employeeNotDeleted] };
    } else if (where.OR) {
      const roleOr = where.OR;
      delete where.OR;
      where.AND = [
        { employee: employeeNotDeleted },
        { OR: roleOr },
        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
      ];
    } else {
      where.employee = employeeNotDeleted;
    }

    const includeConfig = {
      employee: {
        select: {
          fullName: true,
          employeeNo: true,
          email: true,
          isExpat: true,
          basicSalary: true,
          designation: { select: { title: true } },
          department: { select: { name: true } },
        },
      },
      initiator: { select: { fullName: true } },
      cancelWithdrawRequestedBy: { select: { id: true, name: true, email: true, role: true } },
      cancelWithdrawDecisionBy: { select: { id: true, name: true, email: true, role: true } },
    };

    if (isExecutiveRole) {
      const [allRows, rules] = await Promise.all([
        prisma.behavioralIssue.findMany({
          where,
          include: includeConfig,
          orderBy: { createdAt: "desc" },
        }),
        this.documentSignatoryRuleRepo.findAll(),
      ]);

      const actingSignatoryLabel = ROLE_SIGNATORY_LABEL[role];
      const filtered = allRows
        .map((item) => {
          const isTerminationOutcome =
            item.outcomeType === BehavioralOutcomeType.TERMINATION ||
            item.outcomeType === BehavioralOutcomeType.DETAILED_TERMINATION;

          if (!isTerminationOutcome) {
            return { ...item, resolvedSignatory: null as string | null };
          }

          const matchedRule = resolveContractSignatoryRule(
            rules,
            Number(item.employee?.basicSalary) || 0,
          );
          return {
            ...item,
            resolvedSignatory: matchedRule?.signatory ?? "CEO",
          };
        })
        .filter((item) => {
          const isTerminationOutcome =
            item.outcomeType === BehavioralOutcomeType.TERMINATION ||
            item.outcomeType === BehavioralOutcomeType.DETAILED_TERMINATION;

          if (isTerminationOutcome) {
            return item.resolvedSignatory === actingSignatoryLabel;
          }
          // Non-termination letters (First Warning, Suspension, Cessation) are handled by GM / SM HR / COO
          return role !== Role.CEO && role !== Role.GENERAL_HR_MANAGER;
        });

      const total = filtered.length;
      const data = filtered.slice(skip, skip + limit);

      return {
        data,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    const [rawData, total] = await Promise.all([
      prisma.behavioralIssue.findMany({
        where,
        skip,
        take: limit,
        include: includeConfig,
        orderBy: { createdAt: "desc" },
      }),
      prisma.behavioralIssue.count({ where }),
    ]);

    const rules = await this.documentSignatoryRuleRepo.findAll();
    const data = rawData.map((item) => {
      const isTerminationOutcome =
        item.outcomeType === BehavioralOutcomeType.TERMINATION ||
        item.outcomeType === BehavioralOutcomeType.DETAILED_TERMINATION;
      if (!isTerminationOutcome) return item;
      const matchedRule = resolveContractSignatoryRule(
        rules,
        Number(item.employee?.basicSalary) || 0,
      );
      return { ...item, resolvedSignatory: matchedRule?.signatory ?? "CEO" };
    });

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Who may open a case: HR and management, the sub-division roles for their own employees,
   * the case's supervisor and initiator, and the employee once the case reached them.
   */
  async assertCanViewIssue(issueId: string, actor: HrisActor) {
    const issue = await this.cancelWithdrawRepo.findById(issueId);
    if (!issue) throw new ErrorHandler("Behavioral issue not found", 404);

    const role = actor.role as Role;
    if (HR_UNRESTRICTED_ROLES.includes(role)) return;
    if (issue.supervisorId && issue.supervisorId === actor.id) return;
    if (issue.divisionHeadId && issue.divisionHeadId === actor.id) return;

    const myEmployeeId = await this.access.employeeIdOf(actor);
    if (myEmployeeId && issue.initiatorId === myEmployeeId) return;

    if (await this.access.canAccessEmployee(actor, issue.employee, { scopedRoles: SUBDIVISION_SCOPED_ROLES })) return;

    const employeeSeesIt =
      issue.status === BehavioralIssueStatus.PENDING_EMPLOYEE_ACK ||
      issue.status === BehavioralIssueStatus.COMPLETED;
    if (employeeSeesIt && (await this.access.canAccessEmployee(actor, issue.employee, { self: true }))) return;

    throw new ErrorHandler("You are not authorized to view this case", 403);
  }

  async getIssueById(issueId: string) {
    return prisma.behavioralIssue.findUnique({
      where: { id: issueId, employee: { isDeleted: false } },
      include: {
        employee: { select: { fullName: true, employeeNo: true, department: { select: { name: true } }, designation: { select: { title: true } } } },
        initiator: { select: { fullName: true } },
        cancelWithdrawRequestedBy: { select: { id: true, name: true, email: true, role: true } },
        cancelWithdrawDecisionBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  async getSignedLetterUrl(issueId: string, userId: string) {
    const issue = await prisma.behavioralIssue.findUnique({
      where: { id: issueId, employee: { isDeleted: false } },
      include: { employee: true }
    });

    if (!issue || !issue.documentFileKey) {
      throw new ErrorHandler("Signed letter not found for this issue.", 404);
    }

    // Authorization check: only HR, Initiator, or the Employee themselves can view
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, email: true } });
    if (!user) throw new ErrorHandler("User not found.", 404);

    const isHr = [Role.HRBP, Role.HR_MANAGER, Role.HR_OPS, Role.SENIOR_MANAGER_HR, Role.CEO, Role.GM].includes(user.role as any);
    const isEmployee = issue.employee.email === user.email;

    if (!isHr && !isEmployee) {
      throw new ErrorHandler("You are not authorized to view this document.", 403);
    }

    return this.s3Service.getSignedDownloadUrl(issue.documentFileKey, 3600); // 1 hour expiry
  }

}

