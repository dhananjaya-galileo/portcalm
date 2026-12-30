import * as path from "path";
import * as os from "os";
import * as fs from "fs";
import { randomUUID } from "crypto";
import { prisma } from "../../../lib/prisma";
import { Logger } from "../../../utils/logger";
import {
  UnauthorizedAbsenceStatus,
  AbsenceContactStatus,
  AbsenceLetterStatus,
  EmploymentStatus,
} from "../../../../prisma/generated/prisma/enums";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { Role } from "../../../config/roles";
import { DocumentService } from "../../templateEngine/services/document.service";
import { UserSignService } from "../../user/services/userSign.service";
import { S3Service } from "../../../services/s3.service";
import { UnauthorizedAbsenceRepository } from "../repository/unauthorizedAbsence.repository";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { formatAddress } from "../../../utils/address.util";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HrisAccessService } from "./hris-access.service";

const logger = Logger.getInstance();

export type NoticeStage = "FIRST" | "FINAL" | "TERMINATION";

const TEMPLATE_MAP: Record<NoticeStage, string> = {
  FIRST: "Unauthorized_Absence_First_Notice.docx",
  FINAL: "Unauthorized_Absence_Final_Warning.docx",
  TERMINATION: "Unauthorized_Absence_Termination.docx",
};

// Reuses the pre-existing document-type codes (already wired into
// documentAccess.config.ts with the right role access) instead of inventing new
// ones — these were clearly provisioned for this exact VOP/absence letter set.
const DOCUMENT_TYPE_MAP: Record<NoticeStage, string> = {
  FIRST: DOCUMENT_TYPES.VOP_FIRST_LETTER,
  FINAL: DOCUMENT_TYPES.VOP_SECOND_LETTER,
  TERMINATION: DOCUMENT_TYPES.CESSATION_OF_EMPLOYMENT,
};

const STAGE_LABEL: Record<NoticeStage, string> = {
  FIRST: "First Notice",
  FINAL: "Final Warning Notice",
  TERMINATION: "Termination Notice",
};

export class UnauthorizedAbsenceService {
  private repository = new UnauthorizedAbsenceRepository();
  private divisionsRepository = new DivisionsRepository();
  private access = new HrisAccessService();
  private notificationService = new AppNotificationService();
  private userSignService = new UserSignService();
  private s3Service = new S3Service();

  // ─────────────────────────────────────────────────────────────
  // Step 1 — Case creation & contact attempt
  // ─────────────────────────────────────────────────────────────

  async createCase(employeeId: string, initiatorId: string, absenceStartDate: Date, requesterUserId: string) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: { fullName: true, divisionCode: true, subdivisionCode: true },
    });
    if (!employee || !(await this.isEmployeeInUserScope(employee.subdivisionCode, requesterUserId, Role.DIVISION_ER))) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const existing = await this.repository.findActiveCaseForEmployee(employeeId);
    if (existing) {
      throw new ErrorHandler(
        `Cannot open a new case. This employee already has an active unauthorized absence case (${existing.status.replace(/_/g, " ")}) in progress.`,
       409);
    }

    const absenceCase = await this.repository.create({
      employeeId,
      initiatorId,
      absenceStartDate,
    });

    // Division Head + HRBP notified for visibility/oversight (case creation itself
    // is not gated on their approval — GS's clarifications only describe a DH
    // approval gate at the First/Final Notice stages).
    await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
      candidateId: employeeId,
      divisionCode: employee.divisionCode,
      subdivisionCode: employee.subdivisionCode ?? undefined,
      event: "UNAUTHORIZED_ABSENCE_CASE_OPENED",
      title: "Unauthorized Absence Case Opened",
      message: `An unauthorized absence case has been opened for ${employee.fullName}.`,
      redirectUrl: `/division-head/unauthorized-absence/${absenceCase.id}`,
    });
    await this.notificationService.notifyRole(Role.HRBP, {
      candidateId: employeeId,
      divisionCode: employee.divisionCode,
      subdivisionCode: employee.subdivisionCode ?? undefined,
      event: "UNAUTHORIZED_ABSENCE_CASE_OPENED",
      title: "Unauthorized Absence Case Opened",
      message: `An unauthorized absence case has been opened for ${employee.fullName}.`,
    });

    return absenceCase;
  }

  async recordContactAttempt(
    caseId: string,
    actorId: string,
    contactStatus: AbsenceContactStatus,
    remarks: string,
  ) {
    const existing = await this.repository.findById(caseId);
    if (!existing || !(await this.isCaseInUserScope(existing, actorId, Role.DIVISION_ER))) {
      throw new ErrorHandler("Unauthorized absence case not found", 404);
    }
    if (existing.status !== UnauthorizedAbsenceStatus.CONTACT_PENDING) {
      throw new ErrorHandler("Contact attempt has already been recorded for this case", 409);
    }

    return this.repository.update(caseId, {
      contactStatus,
      contactRemarks: remarks,
      contactAttemptedAt: new Date(),
      contactAttemptedBy: actorId,
      status: UnauthorizedAbsenceStatus.CONTACT_ATTEMPTED,
    });
  }

  async recordReturnToWork(caseId: string, actorId: string, returnToWorkDate: Date) {
    const existing = await this.repository.findById(caseId);
    if (!existing || !(await this.isCaseInUserScope(existing, actorId, Role.DIVISION_ER))) {
      throw new ErrorHandler("Unauthorized absence case not found", 404);
    }
    if (
      existing.status === UnauthorizedAbsenceStatus.CLOSED_RETURNED_TO_WORK ||
      existing.status === UnauthorizedAbsenceStatus.CLOSED_TERMINATED
    ) {
      throw new ErrorHandler("This case is already closed", 409);
    }

    const updated = await this.repository.update(caseId, {
      returnToWorkDate,
      closedBy: actorId,
      closedAt: new Date(),
      status: UnauthorizedAbsenceStatus.CLOSED_RETURNED_TO_WORK,
    });

    await this.notificationService.notifyRole(Role.HRBP, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_CASE_CLOSED",
      title: "Unauthorized Absence Case Closed",
      message: `${updated.employee?.fullName ?? "The employee"} has returned to work. Case closed.`,
    });

    return updated;
  }

  // System-only (called by the cron job): nudge Division ER if a contact
  // attempt still hasn't been recorded 24 hours after the case was opened.
  async sendContactAttemptReminder(caseId: string) {
    const existing = await this.repository.findById(caseId);
    if (!existing) return;

    const updated = await this.repository.update(caseId, {
      contactReminderSentAt: new Date(),
    });

    const empName = updated.employee?.fullName ?? "the employee";
    await this.notificationService.notifyRole(Role.DIVISION_ER, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_CONTACT_REMINDER",
      title: "Contact Attempt Overdue",
      message: `It has been over 24 hours since the unauthorized absence case for ${empName} was opened. Please record the contact attempt outcome.`,
      redirectUrl: `/division-er/unauthorized-absence/${caseId}`,
    });
    await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_CONTACT_REMINDER",
      title: "Contact Attempt Overdue",
      message: `The contact attempt for ${empName}'s unauthorized absence case is overdue (over 24 hours since it was opened).`,
    });

    return updated;
  }

  // ─────────────────────────────────────────────────────────────
  // Stage 2/3 — Division Head approval → HR Ops processing → GM sign-off
  // ─────────────────────────────────────────────────────────────

  async divisionHeadApproveNotice(
    caseId: string,
    actorId: string,
    approved: boolean,
    comment?: string,
  ) {
    const existing = await this.repository.findById(caseId);
    if (!existing || !(await this.isCaseInUserScope(existing, actorId, Role.DIVISION_HEAD))) {
      throw new ErrorHandler("Unauthorized absence case not found", 404);
    }

    const stage: NoticeStage =
      existing.status === UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_DH_APPROVAL
        ? "FIRST"
        : existing.status === UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_DH_APPROVAL
          ? "FINAL"
          : (() => {
              throw new ErrorHandler("This case is not awaiting Division Head approval", 400);
            })();

    const dhIdField = stage === "FIRST" ? "firstNoticeDivisionHeadId" : "finalNoticeDivisionHeadId";
    const dhAtField = stage === "FIRST" ? "firstNoticeDHApprovedAt" : "finalNoticeDHApprovedAt";
    const dhCommentField = stage === "FIRST" ? "firstNoticeDHComment" : "finalNoticeDHComment";

    const nextStatus = approved
      ? stage === "FIRST"
        ? UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_HR_PROCESSING
        : UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_HR_PROCESSING
      : UnauthorizedAbsenceStatus.REJECTED_PENDING_ER_CLOSURE;

    const updated = await this.repository.update(caseId, {
      [dhIdField]: actorId,
      [dhAtField]: new Date(),
      [dhCommentField]: comment,
      status: nextStatus,
      pendingActionReminderSentOn: null,
      ...(approved
        ? {}
        : { rejectedFromStatus: existing.status, rejectedAt: new Date() }),
    } as any);

    const empName = updated.employee?.fullName ?? "the employee";

    if (approved) {
      await this.notificationService.notifyRole(Role.HR_OPS, {
        candidateId: updated.employeeId,
        event: "UNAUTHORIZED_ABSENCE_HR_PROCESSING_PENDING",
        title: `${STAGE_LABEL[stage]} Ready for Processing`,
        message: `Division Head approved the ${STAGE_LABEL[stage]} for ${empName}. Please process and route for GM approval.`,
        redirectUrl: `/hr-ops/unauthorized-absence/${caseId}`,
      });
      await this.notificationService.notifyRole(Role.HR_MANAGER, {
        candidateId: updated.employeeId,
        event: "UNAUTHORIZED_ABSENCE_HR_PROCESSING_PENDING",
        title: `${STAGE_LABEL[stage]} Ready for Processing`,
        message: `Division Head approved the ${STAGE_LABEL[stage]} for ${empName}.`,
      });
    } else {
      await this.notificationService.notifyRole(Role.DIVISION_ER, {
        candidateId: updated.employeeId,
        event: "UNAUTHORIZED_ABSENCE_NOTICE_REJECTED",
        title: `${STAGE_LABEL[stage]} Rejected — Action Required`,
        message: `Division Head rejected the ${STAGE_LABEL[stage]} for ${empName}. Comment: ${comment || "No comment provided"}. Please review and close the case with a remark.`,
        redirectUrl: `/division-er/unauthorized-absence/${caseId}`,
      });
    }

    return updated;
  }

  async hrOpsProcessNotice(caseId: string, stage: NoticeStage, reportByDate: Date) {
    const existing = await this.repository.findById(caseId);
    if (!existing) throw new ErrorHandler("Unauthorized absence case not found", 404);

    const expectedStatus =
      stage === "FIRST"
        ? UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_HR_PROCESSING
        : stage === "FINAL"
          ? UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_HR_PROCESSING
          : UnauthorizedAbsenceStatus.TERMINATION_PENDING_HR_PROCESSING;

    if (existing.status !== expectedStatus) {
      throw new ErrorHandler(`This case is not awaiting HR Ops processing for the ${STAGE_LABEL[stage]}`, 400);
    }

    // Not persisted yet at this point in the flow — attach it so buildLetterFields()
    // can read it off the same object; approveNoticeLetter() later re-reads the
    // persisted column instead (see the fallback in buildLetterFields()).
    (existing as any).reportByDate = reportByDate;

    const empName = existing.employee?.fullName ?? "the employee";
    const templateName = TEMPLATE_MAP[stage];
    const templatePath = path.join(process.cwd(), "src", "modules", "hris", "templates", templateName);
    const fields = this.buildLetterFields(existing, stage);

    logger.info(`[UNAUTHORIZED_ABSENCE] Generating ${stage} letter using template: ${templateName}`);
    // Uses the signing helper (with no real signature yet) purely to keep the
    // "<%%gm_sign%>" tag intact in the stored document — a plain generateDocxBuffer
    // call would resolve it to an empty string here (no ImageModule attached) and
    // the later GM sign-off pass would then find nothing left to fill in.
    const docxBuffer = DocumentService.generateDocxWithSignature(templatePath, fields, undefined, ["gm_sign"]);
    const key = this.s3Service.generateEntityKey(
      "employees",
      existing.employeeId,
      DOCUMENT_TYPE_MAP[stage],
      undefined,
      "docx",
    );
    const uploadRes = await this.s3Service.uploadFile({
      key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    const docKeyField =
      stage === "FIRST" ? "firstNoticeDocumentKey" : stage === "FINAL" ? "finalNoticeDocumentKey" : "terminationDocumentKey";
    const letterStatusField =
      stage === "FIRST" ? "firstNoticeLetterStatus" : stage === "FINAL" ? "finalNoticeLetterStatus" : "terminationLetterStatus";
    const reportByDateField =
      stage === "FIRST" ? "firstNoticeReportByDate" : stage === "FINAL" ? "finalNoticeReportByDate" : "terminationReportByDate";
    const nextStatus =
      stage === "FIRST"
        ? UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_GM_APPROVAL
        : stage === "FINAL"
          ? UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_GM_APPROVAL
          : UnauthorizedAbsenceStatus.TERMINATION_PENDING_GM_APPROVAL;

    const updated = await this.repository.update(caseId, {
      [docKeyField]: uploadRes.key,
      [letterStatusField]: AbsenceLetterStatus.PENDING_GM_APPROVAL,
      [reportByDateField]: reportByDate,
      status: nextStatus,
      pendingActionReminderSentOn: null,
    } as any);

    await this.notificationService.notifyRole(Role.GM, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_LETTER_APPROVAL",
      title: `${STAGE_LABEL[stage]} Approval Required`,
      message: `${STAGE_LABEL[stage]} for ${empName} requires your approval before issuing.`,
      redirectUrl: `/executive/unauthorized-absence/${caseId}`,
    });
    await this.notificationService.notifyRole(Role.GENERAL_HR_MANAGER, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_LETTER_APPROVAL",
      title: `${STAGE_LABEL[stage]} Approval Required`,
      message: `${STAGE_LABEL[stage]} for ${empName} requires your approval before issuing.`,
      redirectUrl: `/executive/unauthorized-absence/${caseId}`,
    });

    return updated;
  }

  async approveNoticeLetter(
    caseId: string,
    approverId: string,
    approved: boolean,
    stage: NoticeStage,
    comment?: string,
    signatureFile?: Express.Multer.File,
  ) {
    const existing = await this.repository.findById(caseId);
    if (!existing) throw new ErrorHandler("Unauthorized absence case not found", 404);

    const letterStatusField =
      stage === "FIRST" ? "firstNoticeLetterStatus" : stage === "FINAL" ? "finalNoticeLetterStatus" : "terminationLetterStatus";
    const docKeyField =
      stage === "FIRST" ? "firstNoticeDocumentKey" : stage === "FINAL" ? "finalNoticeDocumentKey" : "terminationDocumentKey";
    const gmIdField = stage === "FIRST" ? "firstNoticeGmId" : stage === "FINAL" ? "finalNoticeGmId" : "terminationGmId";
    const gmAtField = stage === "FIRST" ? "firstNoticeGmActedAt" : stage === "FINAL" ? "finalNoticeGmActedAt" : "terminationGmActedAt";
    const gmCommentField = stage === "FIRST" ? "firstNoticeGmComment" : stage === "FINAL" ? "finalNoticeGmComment" : undefined;
    const issuedAtField = stage === "FIRST" ? "firstNoticeIssuedAt" : stage === "FINAL" ? "finalNoticeIssuedAt" : undefined;

    const currentLetterStatus = (existing as any)[letterStatusField];
    if (currentLetterStatus !== AbsenceLetterStatus.PENDING_GM_APPROVAL) {
      throw new ErrorHandler(`The ${STAGE_LABEL[stage]} letter is not pending approval`, 409);
    }

    const empName = existing.employee?.fullName ?? "the employee";

    if (!approved) {
      const updated = await this.repository.update(caseId, {
        [letterStatusField]: AbsenceLetterStatus.GM_REJECTED,
        [gmIdField]: approverId,
        [gmAtField]: new Date(),
        ...(gmCommentField ? { [gmCommentField]: comment } : {}),
        status: UnauthorizedAbsenceStatus.REJECTED_PENDING_ER_CLOSURE,
        pendingActionReminderSentOn: null,
        rejectedFromStatus: existing.status,
        rejectedAt: new Date(),
      } as any);

      await this.notificationService.notifyRole(Role.DIVISION_ER, {
        candidateId: updated.employeeId,
        event: "UNAUTHORIZED_ABSENCE_LETTER_REJECTED",
        title: `${STAGE_LABEL[stage]} Rejected — Action Required`,
        message: `The ${STAGE_LABEL[stage]} for ${empName} was rejected by the executive. Comment: ${comment || "No comment provided"}. Please review and close the case with a remark.`,
        redirectUrl: `/division-er/unauthorized-absence/${caseId}`,
      });
      return updated;
    }

    const documentKey = (existing as any)[docKeyField];
    if (!documentKey) throw new ErrorHandler("No document found for this case", 404);

    const tempFiles: string[] = [];
    let signedBuffer: Buffer;
    const isFinalPdf = stage === "TERMINATION";

    try {
      const { buffer: docxBuffer } = await this.s3Service.getFileByKey(documentKey);
      const tempDocxPath = path.join(os.tmpdir(), `absence_sign_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, docxBuffer);
      tempFiles.push(tempDocxPath);

      if (signatureFile) {
        await this.userSignService.uploadSign(approverId, signatureFile);
      }
      const approverSignBuffer = await this.userSignService.getUserSignBuffer(approverId);
      if (!approverSignBuffer) {
        throw new ErrorHandler("Approver signature not found. Please upload a signature in your profile.", 400);
      }
      const signPath = path.join(os.tmpdir(), `approver_sign_${randomUUID()}.png`);
      fs.writeFileSync(signPath, approverSignBuffer);
      tempFiles.push(signPath);

      const approverUser = await prisma.user.findUnique({ where: { id: approverId }, select: { name: true, role: true } });
      const ROLE_LABELS: Record<string, string> = {
        GM: "General Manager",
        GENERAL_HR_MANAGER: "General HR Manager",
      };
      const signatures: Record<string, string> = {
        gm_sign: signPath,
        gm_signature: signPath,
        approver_sign: signPath,
      };
      const fields = {
        ...this.buildLetterFields(existing, stage),
        signature_role: ROLE_LABELS[approverUser?.role || ""] || approverUser?.role || "General Manager",
        approver_name: approverUser?.name || "",
      };

      if (isFinalPdf) {
        signedBuffer = await DocumentService.generatePdfWithSignature(tempDocxPath, fields, signatures);
        await this.s3Service.uploadFile({
          key: documentKey,
          body: signedBuffer,
          contentType: "application/pdf",
        });
      } else {
        // No preserveImageTags here — our First/Final Notice templates only ever
        // have the one image tag (gm_sign). Passing a preserve list for tags that
        // don't exist in the template forces an extra no-image-module render pass
        // that silently strips ANY unlisted image tag — including gm_sign itself,
        // which is exactly why the signature wasn't showing up.
        signedBuffer = DocumentService.generateDocxWithSignature(tempDocxPath, fields, signatures);
        await this.s3Service.uploadFile({
          key: documentKey,
          body: signedBuffer,
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });
      }
    } catch (err) {
      logger.error("[UNAUTHORIZED_ABSENCE] Failed to sign letter:", err);
      if (err instanceof ErrorHandler) throw err; // keep the real message and status for the user
      throw new Error("Failed to process document signing: " + (err as Error).message);
    } finally {
      tempFiles.forEach((f) => {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      });
    }

    const finalStatus =
      stage === "FIRST"
        ? UnauthorizedAbsenceStatus.FIRST_NOTICE_ISSUED
        : stage === "FINAL"
          ? UnauthorizedAbsenceStatus.FINAL_NOTICE_ISSUED
          : UnauthorizedAbsenceStatus.CLOSED_TERMINATED;

    const updated = await this.repository.update(caseId, {
      [letterStatusField]: AbsenceLetterStatus.ISSUED,
      [gmIdField]: approverId,
      [gmAtField]: new Date(),
      ...(gmCommentField ? { [gmCommentField]: comment } : {}),
      ...(issuedAtField ? { [issuedAtField]: new Date() } : {}),
      status: finalStatus,
      pendingActionReminderSentOn: null,
    } as any);

    {
      if (updated.employee?.email) {
        await emailQueueService.queueUnauthorizedAbsenceNotice({
          email: updated.employee.email,
          employeeName: empName,
          stage: STAGE_LABEL[stage],
          companyName: "Port City BPO",
          hrContact: "hr@portcitybpo.lk",
          attachmentBuffer: signedBuffer.toString("base64"),
          attachmentFilename: isFinalPdf
            ? `${stage}_Notice_${empName.replace(/\s+/g, "_")}.pdf`
            : `${stage}_Notice_${empName.replace(/\s+/g, "_")}.docx`,
          attachmentMimeType: isFinalPdf
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });
      }

      await this.notificationService.notifyRole(Role.HRBP, {
        candidateId: updated.employeeId,
        event: "UNAUTHORIZED_ABSENCE_NOTICE_ISSUED",
        title: `${STAGE_LABEL[stage]} Issued`,
        message: `The ${STAGE_LABEL[stage]} for ${empName} has been issued${stage === "TERMINATION" ? "." : " and is visible in ESS."}`,
      });
    }

    if (stage === "TERMINATION") {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const lwd = updated.lastWorkingDate ? new Date(updated.lastWorkingDate) : today;
      lwd.setHours(0, 0, 0, 0);

      await prisma.employee.update({
        where: { id: updated.employeeId },
        data: {
          employmentStatus: EmploymentStatus.TERMINATED,
          dateOfInactive: lwd,
          reasonForInactive: "Voluntary Termination due to Absence (Not Reporting to Work)",
        },
      });

      if (lwd.getTime() <= today.getTime()) {
        if (updated.employee?.activeCarder === true) {
          await prisma.employee.update({ where: { id: updated.employeeId }, data: { activeCarder: false } });
        }
        if (updated.employee?.email) {
          await prisma.user.updateMany({
            where: { email: updated.employee.email, isActive: true },
            data: { isActive: false },
          });
        }
      }
    }

    return updated;
  }

  async recordRegisteredPostDispatch(
    caseId: string,
    actorId: string,
    dispatchDate: Date,
    trackingNumber?: string,
  ) {
    const existing = await this.repository.findById(caseId);
    if (!existing) throw new ErrorHandler("Unauthorized absence case not found", 404);
    if (existing.status !== UnauthorizedAbsenceStatus.FINAL_NOTICE_ISSUED) {
      throw new ErrorHandler("Registered post can only be recorded after the Final Notice has been issued", 400);
    }

    return this.repository.update(caseId, {
      registeredPostDispatchDate: dispatchDate,
      registeredPostTrackingNumber: trackingNumber,
      registeredPostRecordedBy: actorId,
      status: UnauthorizedAbsenceStatus.REGISTERED_POST_SENT,
    });
  }

  // Division ER closes out a case that was rejected (by DH or GM) at any stage —
  // the case ends here, it does not resume the notice chain.
  async closeRejectedCase(caseId: string, actorId: string, remark: string) {
    const existing = await this.repository.findById(caseId);
    if (!existing || !(await this.isCaseInUserScope(existing, actorId, Role.DIVISION_ER))) {
      throw new ErrorHandler("Unauthorized absence case not found", 404);
    }
    if (existing.status !== UnauthorizedAbsenceStatus.REJECTED_PENDING_ER_CLOSURE) {
      throw new ErrorHandler("This case is not awaiting closure", 400);
    }

    const updated = await this.repository.update(caseId, {
      erClosureRemark: remark,
      erClosedAt: new Date(),
      erClosedBy: actorId,
      status: UnauthorizedAbsenceStatus.CLOSED_REJECTED,
      pendingActionReminderSentOn: null,
    });

    await this.notificationService.notifyRole(Role.HRBP, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_CASE_CLOSED",
      title: "Unauthorized Absence Case Closed",
      message: `The case for ${updated.employee?.fullName ?? "the employee"} was closed by Division ER following a rejection.`,
    });

    return updated;
  }

  // ─────────────────────────────────────────────────────────────
  // System-triggered stage transitions (called by the daily cron job)
  // ─────────────────────────────────────────────────────────────

  async triggerFirstNotice(caseId: string) {
    const existing = await this.repository.findById(caseId);
    if (!existing) return;

    const updated = await this.repository.update(caseId, {
      firstNoticeTriggeredAt: new Date(),
      status: UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_DH_APPROVAL,
      pendingActionReminderSentOn: null,
    });

    const empName = updated.employee?.fullName ?? "the employee";
    await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_DH_APPROVAL_PENDING",
      title: "First Notice Approval Required",
      message: `${empName} has not returned to work. Please approve the First Notice.`,
      redirectUrl: `/division-head/unauthorized-absence/${caseId}`,
    });
    await this.notificationService.notifyRole(Role.HRBP, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_FIRST_NOTICE_TRIGGERED",
      title: "First Notice Triggered",
      message: `A First Notice has been triggered for ${empName}.`,
    });

    return updated;
  }

  async triggerFinalNotice(caseId: string) {
    const existing = await this.repository.findById(caseId);
    if (!existing) return;

    const updated = await this.repository.update(caseId, {
      finalNoticeTriggeredAt: new Date(),
      status: UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_DH_APPROVAL,
      pendingActionReminderSentOn: null,
    });

    const empName = updated.employee?.fullName ?? "the employee";
    await this.notificationService.notifyRole(Role.DIVISION_HEAD, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_DH_APPROVAL_PENDING",
      title: "Final Warning Notice Approval Required",
      message: `${empName} still has not returned to work. Please approve the Final Warning Notice.`,
      redirectUrl: `/division-head/unauthorized-absence/${caseId}`,
    });
    await this.notificationService.notifyRole(Role.HRBP, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_FINAL_NOTICE_TRIGGERED",
      title: "Final Warning Notice Triggered",
      message: `A Final Warning Notice has been triggered for ${empName}.`,
    });

    return updated;
  }

  async triggerTermination(caseId: string) {
    const existing = await this.repository.findById(caseId);
    if (!existing) return;

    const updated = await this.repository.update(caseId, {
      terminationTriggeredAt: new Date(),
      lastWorkingDate: new Date(),
      status: UnauthorizedAbsenceStatus.TERMINATION_PENDING_HR_PROCESSING,
      pendingActionReminderSentOn: null,
    });

    const empName = updated.employee?.fullName ?? "the employee";
    await this.notificationService.notifyRole(Role.HR_OPS, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_TERMINATION_TRIGGERED",
      title: "Termination Process Required",
      message: `${empName} has not responded after the Final Warning Notice. Please process the termination.`,
      redirectUrl: `/hr-ops/unauthorized-absence/${caseId}`,
    });
    await this.notificationService.notifyRole(Role.HRBP, {
      candidateId: updated.employeeId,
      event: "UNAUTHORIZED_ABSENCE_TERMINATION_TRIGGERED",
      title: "Termination Process Triggered",
      message: `Termination process has been triggered for ${empName} due to unauthorized absence.`,
    });

    return updated;
  }

  private getPendingActionRoles(status: UnauthorizedAbsenceStatus): Role[] {
    switch (status) {
      case UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_DH_APPROVAL:
      case UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_DH_APPROVAL:
        return [Role.DIVISION_HEAD];
      case UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_HR_PROCESSING:
      case UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_HR_PROCESSING:
      case UnauthorizedAbsenceStatus.TERMINATION_PENDING_HR_PROCESSING:
        return [Role.HR_OPS, Role.HR_MANAGER];
      case UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_GM_APPROVAL:
      case UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_GM_APPROVAL:
      case UnauthorizedAbsenceStatus.TERMINATION_PENDING_GM_APPROVAL:
        return [Role.GM, Role.GENERAL_HR_MANAGER];
      default:
        return [];
    }
  }

  // System-only (called by the 9am/2pm reminder cron): re-notify whoever currently
  // owns a pending approval, twice a working day, for as long as it stays pending.
  async sendPendingActionReminder(caseId: string) {
    const existing = await this.repository.findById(caseId);
    if (!existing) return;

    const roles = this.getPendingActionRoles(existing.status);
    if (roles.length === 0) return;

    const empName = existing.employee?.fullName ?? "the employee";
    for (const role of roles) {
      await this.notificationService.notifyRole(role, {
        candidateId: existing.employeeId,
        event: "UNAUTHORIZED_ABSENCE_APPROVAL_REMINDER",
        title: "Reminder: Approval Still Pending",
        message: `The unauthorized absence case for ${empName} is still awaiting your action (${existing.status.replace(/_/g, " ")}).`,
      });
    }

    return this.repository.update(caseId, { pendingActionReminderSentOn: new Date() } as any);
  }

  // ─────────────────────────────────────────────────────────────
  // Reads
  // ─────────────────────────────────────────────────────────────

  async getCasesForRole(
    userId: string,
    userRole: string,
    filters: { page?: number; limit?: number; status?: UnauthorizedAbsenceStatus },
  ) {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;

    let employeeId: string | undefined;
    if (userRole === Role.EMPLOYEE) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
      const selfEmployee = user?.email
        ? await prisma.employee.findFirst({ where: { email: user.email, isDeleted: false }, select: { id: true } })
        : null;
      employeeId = selfEmployee?.id ?? "__no_match__";
    }

    const subdivisionCodes = await this.getScopedSubdivisionCodes(userId, userRole);

    const [data, total] = await this.repository.findList({
      page,
      limit,
      employeeId,
      subdivisionCodes,
      status: filters.status,
    });
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getCaseById(caseId: string, userId: string, userRole: string) {
    const absenceCase = await this.repository.findById(caseId);
    if (!absenceCase) return null;

    if (userRole === Role.EMPLOYEE) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
      if (!user?.email || absenceCase.employee?.email !== user.email) return null;
    }

    if (!(await this.isCaseInUserScope(absenceCase, userId, userRole))) return null;

    return absenceCase;
  }

  // Division ER / Division Head only see and act on cases for employees in their
  // subdivisions — the same scope the employee master-data list (and so the
  // "Open Case" employee picker) uses. Returns undefined for roles that aren't
  // division-scoped.
  private async getScopedSubdivisionCodes(userId: string, userRole: string): Promise<string[] | undefined> {
    if (userRole === Role.HRBP || userRole === Role.HRBP_HEAD) {
      return (await this.access.subdivisionScope({ id: userId, role: userRole })) ?? [];
    }
    if (userRole !== Role.DIVISION_ER && userRole !== Role.DIVISION_HEAD) return undefined;
    const { lobCodes } = await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    return lobCodes;
  }

  private async isEmployeeInUserScope(
    subdivisionCode: string | null | undefined,
    userId: string,
    userRole: string,
  ): Promise<boolean> {
    const subdivisionCodes = await this.getScopedSubdivisionCodes(userId, userRole);
    if (!subdivisionCodes) return true;
    return !!subdivisionCode && subdivisionCodes.includes(subdivisionCode);
  }

  private isCaseInUserScope(
    absenceCase: { employee?: { subdivisionCode?: string | null } | null },
    userId: string,
    userRole: string,
  ): Promise<boolean> {
    return this.isEmployeeInUserScope(absenceCase.employee?.subdivisionCode, userId, userRole);
  }

  getLetterKeyForStage(absenceCase: any, stage: NoticeStage): string | null {
    if (stage === "FIRST") return absenceCase.firstNoticeDocumentKey;
    if (stage === "FINAL") return absenceCase.finalNoticeDocumentKey;
    return absenceCase.terminationDocumentKey;
  }

  getLetterStatusForStage(absenceCase: any, stage: NoticeStage): string | null {
    if (stage === "FIRST") return absenceCase.firstNoticeLetterStatus;
    if (stage === "FINAL") return absenceCase.finalNoticeLetterStatus;
    return absenceCase.terminationLetterStatus;
  }

  // ─────────────────────────────────────────────────────────────
  // Letter fields
  // ─────────────────────────────────────────────────────────────

  private buildLetterFields(absenceCase: any, stage: NoticeStage) {
    const emp = absenceCase.employee;
    const formattedDate = new Date().toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
    const fmt = (d: Date | string | null | undefined) =>
      d && !isNaN(new Date(d).getTime())
        ? new Date(d).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" })
        : "N/A";

    // reportByDate is only set as a plain property (not yet persisted) while
    // hrOpsProcessNotice() is running; approveNoticeLetter() re-reads the
    // already-persisted per-stage column instead.
    const reportByDate =
      absenceCase.reportByDate ??
      (stage === "FIRST"
        ? absenceCase.firstNoticeReportByDate
        : stage === "FINAL"
          ? absenceCase.finalNoticeReportByDate
          : absenceCase.terminationReportByDate);

    const previousLetterDate =
      stage === "FINAL" ? absenceCase.firstNoticeIssuedAt : stage === "TERMINATION" ? absenceCase.finalNoticeIssuedAt : null;

    return {
      date: formattedDate,
      full_name: emp.fullName,
      employee_full_name: emp.fullName,
      employee_designation: emp.designation?.title || "N/A",
      employee_department: emp.department?.name || emp.departmentId || "N/A",
      employee_no: emp.employeeNo || "N/A",
      epf_no: emp.employeeNo || "N/A",
      employee_nic_no: emp.nicOrPassport || "N/A",
      employee_address: formatAddress(emp.residentialAddress || emp.permanentAddress) || "N/A",
      contact_number: emp.contactNumber || "N/A",
      salutation: emp.gender === "FEMALE" ? "Miss" : "Mr",
      absence_start_date: fmt(absenceCase.absenceStartDate),
      contact_status: absenceCase.contactStatus ? String(absenceCase.contactStatus).replace(/_/g, " ") : "N/A",
      contact_remarks: absenceCase.contactRemarks || "N/A",
      tele_message_date: fmt(absenceCase.contactAttemptedAt),
      report_by_date: fmt(reportByDate),
      previous_letter_date: fmt(previousLetterDate),
      notice_stage: STAGE_LABEL[stage],
      last_working_date: fmt(absenceCase.lastWorkingDate),
      termination_reason: "Voluntary Termination due to Absence (Not Reporting to Work)",
    };
  }
}
