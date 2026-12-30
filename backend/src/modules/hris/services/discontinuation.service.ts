import * as path from "path";
import * as os from "os";
import { writeFileSync, existsSync, unlinkSync } from "fs";
import emailQueueService from "../../../services/queues/emailQueue.service";
import { randomUUID } from "crypto";
import { S3Service } from "../../../services/s3.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { UserSignService } from "../../user/services/userSign.service";
import { buildDateParts } from "../../../utils/date";
import { formatDepartmentName, splitAddress } from "../../../utils/stringFormat.util";
import { Role } from "../../../config/roles";

import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { DivisionHeadApprovalService } from "./division-head-approval.service";
import { DiscontinuationRepository } from "../repository/discontinuation.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { Logger } from "../../../utils/logger";
import { UserRepository } from "../../user/repositories/user.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HrisAccessService, HrisActor, HR_UNRESTRICTED_ROLES, SUBDIVISION_SCOPED_ROLES, OFFBOARDING_TEAM_ROLES } from "./hris-access.service";

const logger = Logger.getInstance();


const APPROVER_ROLE_LABELS: Record<string, string> = {
  GM: "General Manager",
  GENERAL_HR_MANAGER: "General HR Manager",
  SENIOR_MANAGER_HR: "Senior Manager Human Resources",
  CEO: "Chief Executive Officer",
  COO: "Chief Operating Officer",
};

export class DiscontinuationService {
  private s3Service = new S3Service();
  private appNotificationService = new AppNotificationService();
  private userSignService = new UserSignService();
  private divisionHeadApprovalService = new DivisionHeadApprovalService();
  private discontinuationRepository = new DiscontinuationRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private userRepository = new UserRepository();
  private access = new HrisAccessService();

  async initiateDiscontinuation(reviewId: string, lastWorkingDay: Date, reason?: string) {
    const review = await this.discontinuationRepository.getReviewWithEmployee(reviewId);

    if (!review) throw new ErrorHandler("Review not found", 404);
    if (!review.employee) throw new ErrorHandler("Employee record not found. Discontinuation is only for active employees.", 404);
    const employee = review.employee;

    // Update Employee record with inactive details (but keep active for now)
    await this.discontinuationRepository.updateEmployeeInactiveDetails(employee.id, lastWorkingDay, reason);

    const discontinuation = await this.discontinuationRepository.upsertDiscontinuation({
      reviewId,
      employeeId: employee.id,
      lastWorkingDay,
      reason,
      isExpat: employee.isExpat,
    });

    // Notify relevant roles to start checklist
    const notifyRoles = [
      Role.HR_OPS,
      Role.HR_MANAGER,
      Role.DIVISION_ER,
      Role.PAYROLL_HEAD,
      Role.PAYROLL_ANALYST,
      Role.PAYROLL_TEAM,
      Role.HRBP,
      Role.HRBP_HEAD
    ];

    if (employee.isExpat) {
      notifyRoles.push(Role.VISA_TEAM, Role.VISA_TEAM_HEAD);
    }

    for (const role of notifyRoles) {
      let redirectUrl = `/hr-ops/discontinuations`;
      if (role === Role.VISA_TEAM || role === Role.VISA_TEAM_HEAD) {
        redirectUrl = "/visa/team-head/visa-cancellations";
      } else if (role === Role.DIVISION_ER) {
        redirectUrl = "/division-er/offboarding";
      } else if (role === Role.PAYROLL_HEAD || role === Role.PAYROLL_ANALYST || role === Role.PAYROLL_TEAM) {
        redirectUrl = "/payroll/offboarding";
      } else if (role === Role.HRBP || role === Role.HRBP_HEAD) {
        redirectUrl = "/hrbp/offboarding";
      }

      await this.appNotificationService.notifyRole(role as Role, {
        title: "Discontinuation Initiated - Checklist Required",
        message: `Discontinuation process started for ${employee.fullName}. Please complete your assigned checklist items.`,
        candidateId: employee.id,
        event: "DISCONTINUATION_INITIATED",
        redirectUrl,
        divisionCode: employee.divisionCode,
      });
    }

    return discontinuation;
  }

  async updateChecklist(discontinuationId: string, updates: {
    isAssetsReturned?: boolean;
    isFinalSalarySettled?: boolean;
    isDivFormalitiesDone?: boolean;
    isExitInterviewDone?: boolean;
    isEpfEtfClaimed?: boolean;
    isEpfClaimSubmitted?: boolean;
    isReturnTicketSubmitted?: boolean;
    returnTravelDate?: string | Date | null;
    isPassportHandedOver?: boolean;
    isPassportCollected?: boolean;
    passportCollectedDate?: string | Date | null;
    isVisaCancellationReqGenerated?: boolean;
    isGmApprovedVisaCancellation?: boolean;
    isGmSignedServiceLetter?: boolean;
  }, userRole: string) {
    const existing = await this.discontinuationRepository.findDiscontinuationById(discontinuationId);
    if (!existing) throw new ErrorHandler("Discontinuation not found", 404);

    // Enforce role-based ownership.
    // Workflow ownership:
    //  - Division ER: assets, division formalities, exit interview, return travel date (mandatory) + optional return ticket upload
    //  - Payroll: final salary settlement + EPF/ETF claim
    //  - HRBP: EPF Claim Application submission confirmation
    //  - Visa Team: passport handover + passport collection status/date
    //  - HR Ops: reviews the Return Air Ticket item based on availability of the required info
    //  - GM (Operations): visa cancellation approval (via batch approval) + service letter sign-off (via approval route)
    const isHrOps = userRole === Role.HR_OPS || userRole === Role.HR_MANAGER || userRole === Role.SUPER_ADMIN;
    const isDivisionEr = userRole === Role.DIVISION_ER || userRole === Role.DIVISION_HEAD;
    const isPayroll = userRole === Role.PAYROLL_HEAD || userRole === Role.PAYROLL_TEAM || userRole === Role.PAYROLL_ANALYST;
    const isHrbp = userRole === Role.HRBP || userRole === Role.HRBP_HEAD;
    const isVisaTeam = userRole === Role.VISA_TEAM || userRole === Role.VISA_TEAM_HEAD;

    const divisionErItems = ["isAssetsReturned", "isDivFormalitiesDone", "isExitInterviewDone", "returnTravelDate"];
    const payrollItems = ["isFinalSalarySettled", "isEpfEtfClaimed"];
    const hrbpItems = ["isEpfClaimSubmitted"];
    const visaTeamItems = ["isPassportHandedOver", "isPassportCollected", "passportCollectedDate"];
    const hrOpsReviewItems = ["isReturnTicketSubmitted", "isEpfClaimSubmitted"]; // HR Ops reviews based on availability of required information
    // GM-operated items (isGmApprovedVisaCancellation, isGmSignedServiceLetter) are set through
    // the dedicated GM approval flows, not through the checklist endpoint.

    const dataToUpdate: any = {};

    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined) continue;

      // Normalize date-like fields coming in as strings (query params arrive as strings)
      let normalized = value;
      if (["returnTravelDate", "passportCollectedDate"].includes(key) && typeof value === "string" && value.length > 0) {
        normalized = new Date(value);
      }

      // 1. Ownership check
      let hasOwnership = false;
      if (divisionErItems.includes(key) && isDivisionEr) hasOwnership = true;
      if (payrollItems.includes(key) && isPayroll) hasOwnership = true;
      if (hrbpItems.includes(key) && isHrbp) hasOwnership = true;
      if (visaTeamItems.includes(key) && isVisaTeam) hasOwnership = true;
      if (hrOpsReviewItems.includes(key) && isHrOps) hasOwnership = true;

      // Super admin can do anything
      if (userRole === Role.SUPER_ADMIN) hasOwnership = true;

      if (!hasOwnership) {
        throw new ErrorHandler(`You do not have permission to update the checklist item: ${key}`, 403);
      }

      // 2. Immutability check (cannot uncheck an already-completed item)
      const currentValue = (existing as any)[key];
      if (currentValue === true && normalized === false) {
        if (userRole !== Role.SUPER_ADMIN) {
          throw new ErrorHandler(`Checklist item '${key}' is already completed and cannot be changed.`, 409);
        }
      }

      dataToUpdate[key] = normalized;
    }

    if (dataToUpdate.isGmSignedServiceLetter) {
      dataToUpdate.gmSignedAt = new Date();
    }

    console.log(`[DiscontinuationService] Updating discontinuation ${discontinuationId}...`);
    const discontinuation = await this.discontinuationRepository.updateDiscontinuation(discontinuationId, dataToUpdate);
    console.log(`[DiscontinuationService] Discontinuation updated. Status: ${discontinuation?.status}, Employee loaded: ${!!discontinuation?.employee}`);

    // If all items are checked, move to PENDING_GM_SIGN_OFF
    const allDone = this.isChecklistComplete(discontinuation);
    if (allDone && discontinuation.status === "PENDING_CHECKLIST") {
      await this.discontinuationRepository.updateDiscontinuation(discontinuationId, { status: "PENDING_GM_SIGN_OFF" });

      // Notify GM
      if (discontinuation.employee) {
        await this.appNotificationService.notifyRole(Role.GM, {
          title: "Service Letter Signature Required",
          message: `Exit checklist for ${discontinuation.employee?.fullName || "an employee"} is complete. Please sign the service letter.`,
          candidateId: discontinuation.employee.id,
          event: "SERVICE_LETTER_SIGNATURE_REQUIRED",
          redirectUrl: `/executive/service-letters`,
        });
      } else {
        logger.warn(`[DiscontinuationService] Cannot notify GM: employee relation missing for discontinuation ${discontinuationId}`);
      }
    }

    return discontinuation;
  }

  async getDivisionErPending(params: { page: number; limit: number; search?: string; lobCodes?: string[] | null }) {
    return this.discontinuationRepository.findDivisionErPending(params);
  }

  async getDivisionErHistory(params: { page: number; limit: number; search?: string; lobCodes?: string[] | null }) {
    return this.discontinuationRepository.findDivisionErHistory(params);
  }

  private isChecklistComplete(d: any) {
    const common = d.isAssetsReturned && d.isFinalSalarySettled && d.isDivFormalitiesDone && d.isEpfEtfClaimed && d.isEpfClaimSubmitted && d.isServiceLetterGenerated && d.isExitInterviewDone;
    if (d.isExpat) {
      // Expat offboarding workflow:
      //  - Return Travel Date is MANDATORY (updated by Division ER) — gates completion.
      //  - Return Air Ticket upload is OPTIONAL (reviewed by HR Ops based on info availability) — never blocks.
      //  - Passport handover + passport collection are completed by the Visa Team as part of the
      //    visa-cancellation workflow ON POST-SIGNATURE records, so they do NOT gate the
      //    pre-signature checklist completion (which unlocks service-letter generation).
      //  - Visa cancellation approval is performed by GM (Operations) via the batch approval flow
      //    AFTER service-letter sign-off — also does not gate completion.
      return common && d.returnTravelDate;
    }
    return common;
  }

  async generateServiceLetter(discontinuationId: string) {
    const d = await this.discontinuationRepository.findDiscontinuationWithEmployee(discontinuationId);

    if (!d || !d.employee) throw new ErrorHandler("Discontinuation or employee not found", 404);

    const templatePath = path.resolve(
      __dirname,
      "../templates/Service_Letter.docx",
    );

    const fields = this.buildServiceLetterFields(d, d.employee);

    // Use generateDocxWithSignature + preserveImageTags so the sign image placeholder
    // stays as an active template tag in the stored DOCX for the signing step.
    const docxBuffer = DocumentService.generateDocxWithSignature(
      templatePath,
      fields,
      undefined,
      ["general_manager_sign", "approver_sign", "sign"],
    );

    const safeName = d.employee.fullName.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "");
    const docxS3Key = `employees/${d.employeeId}/Service_Letter_${safeName}.docx`;

    // 2. Upload DOCX
    await this.s3Service.uploadFile({
      key: docxS3Key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    const discontinuation = await this.discontinuationRepository.updateDiscontinuation(discontinuationId, {
      isServiceLetterGenerated: true,
      serviceLetterFileKey: docxS3Key,
      serviceLetterPdfFileKey: docxS3Key,
      isGmSignedServiceLetter: false,
    });

    // If all items are checked, move to PENDING_GM_SIGN_OFF
    const allDone = this.isChecklistComplete(discontinuation);
    if (allDone && discontinuation.status === "PENDING_CHECKLIST") {
      await this.discontinuationRepository.updateDiscontinuation(discontinuationId, { status: "PENDING_GM_SIGN_OFF" });

      // Notify GM
      await this.appNotificationService.notifyRole(Role.GM, {
        title: "Service Letter Signature Required",
        message: `Exit checklist for ${discontinuation.employee?.fullName || "an employee"} is complete. Please sign the service letter.`,
        candidateId: discontinuation.employee.id ?? "",
        event: "SERVICE_LETTER_SIGNATURE_REQUIRED",
        redirectUrl: `/executive/service-letters`,
      });
    }

    await this.broadcastStats();
    return discontinuation;
  }

  /**
   * Return the service letter as a PDF Buffer + Filename for viewing.
   * Restricted: Only available to GM/CEO/SuperAdmin before LWD. 
   * Available to everyone else ONLY on or after LWD.
   */
  async getServiceLetterPdf(discontinuationId: string, userRole: string | undefined, actor: HrisActor) {
    const d = await this.discontinuationRepository.findDiscontinuationWithEmployeeMinimal(discontinuationId);
    if (!d) throw new ErrorHandler("Discontinuation not found", 404);

    // Only the employee, the people working on the offboarding, or HR / management may open the letter.
    await this.access.assertCanAccessEmployee(actor, d.employee, {
      self: true,
      scopedRoles: SUBDIVISION_SCOPED_ROLES,
      unrestrictedRoles: [...HR_UNRESTRICTED_ROLES, ...OFFBOARDING_TEAM_ROLES],
    }, "You are not authorized to view this service letter");

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lwdDate = new Date(d.lastWorkingDay);
    lwdDate.setHours(0, 0, 0, 0);

    const isAuthorizedRole =
      userRole === Role.GM ||
      userRole === Role.CEO ||
      userRole === Role.SUPER_ADMIN ||
      userRole === Role.HR_OPS;

    const isLwdReached = today.getTime() >= lwdDate.getTime();

    if (!isLwdReached && !isAuthorizedRole) {
      throw new ErrorHandler("Service Letter access is restricted until the employee's Last Working Day.", 400);
    }

    // Order: Signed PDF -> Cached PDF -> Original DOCX (fallback + convert)
    const fileKey = d.signedServiceLetterFileKey ?? d.serviceLetterPdfFileKey ?? d.serviceLetterFileKey;
    if (!fileKey) throw new ErrorHandler("Document not generated yet", 400);

    const safeName = d.employee.fullName.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "");
    const filename = `Service_Letter_${safeName}.pdf`;

    const result = await this.s3Service.getFileStreamByPath(fileKey);
    return { ...result, filename };
  }

  /**
   * GM approves and signs the service letter.
   */
  async approveServiceLetter(
    discontinuationId: string,
    approvedBy: { id: string; name: string },
    signatureFile?: Express.Multer.File,
    approverRole?: string,
  ) {
    const d = await this.discontinuationRepository.findDiscontinuationWithEmployee(discontinuationId);

    if (!d || !d.employee || !d.serviceLetterFileKey)
      throw new ErrorHandler("Service letter not found or not yet generated", 404);

    // ----------------------------------------------------------------
    // Resolve signature buffer
    // ----------------------------------------------------------------
    if (signatureFile) {
      await this.userSignService.uploadSign(approvedBy.id, signatureFile);
    }

    const signBuffer = await this.userSignService.getUserSignBuffer(approvedBy.id);
    if (!signBuffer) {
      throw new ErrorHandler(
        "No signature found for GM. Please upload your signature in Profile first.",
       400);
    }

    const signatureTempPath = path.join(
      os.tmpdir(),
      `sl_sign_${approvedBy.id}_${randomUUID()}.png`,
    );
    writeFileSync(signatureTempPath, signBuffer);

    let pdfBuffer: Buffer;
    try {
      // Re-render from the ORIGINAL template (not the stored DOCX).
      // Reason: the stored DOCX has general_manager_name baked as literal text — no longer
      // an active tag. Re-rendering from the template ensures all placeholders (name + sign)
      // are resolved correctly in a single pass.
      const templatePath = path.resolve(
        __dirname,
        "../templates/Service_Letter.docx",
      );

      const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(
        approvedBy.id,
      );
      const resolvedApproverRole =
        approverRoleDisplayName ??
        (approverRole ? APPROVER_ROLE_LABELS[approverRole] : undefined);

      const fields = this.buildServiceLetterFields(
        d,
        d.employee,
        approvedBy.name,
        resolvedApproverRole,
      );

      pdfBuffer = await DocumentService.generatePdfWithSignature(
        templatePath,
        fields,
        {
          general_manager_sign: signatureTempPath,
          approver_sign: signatureTempPath,
          sign: signatureTempPath,
        },
      );
    } finally {
      if (existsSync(signatureTempPath)) unlinkSync(signatureTempPath);
    }

    // Upload signed PDF — same base key, swap .docx → .pdf
    const s3SignedKey = d.serviceLetterFileKey.replace(/\.docx$/, ".pdf");

    await this.s3Service.uploadFile({
      key: s3SignedKey,
      body: pdfBuffer,
      contentType: "application/pdf",
    });

    const updateData = await this.discontinuationRepository.updateDiscontinuation(discontinuationId, {
      isGmSignedServiceLetter: true,
      gmSignedAt: new Date(),
      signedServiceLetterFileKey: s3SignedKey,
      status: "READY_FOR_FINALIZE",
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lwdDate = new Date(d.lastWorkingDay);
    lwdDate.setHours(0, 0, 0, 0);

    // Only execute offboarding AFTER the LWD has passed (not on the LWD itself),
    // so employees can still log in on their last working day.
    if (lwdDate.getTime() < today.getTime()) {
      try {
        await this.executeOffboarding(discontinuationId);
      } catch (offboardingError) {
        logger.error("Offboarding execution failed:", offboardingError);
      }
    }

    // Notify Employee that their resignation/exit is officially approved
    await this.appNotificationService.notifyEmployee(d.employeeId, {
      title: "Resignation Approved",
      message: `Your resignation has been officially approved by the General Manager. Your Service Letter will be emailed to you on your Last Working Day (${lwdDate.toLocaleDateString("en-GB")}).`,
      event: "RESIGNATION_APPROVED_BY_GM",
      redirectUrl: "/employee/resignations",
    });

    // If expat: notify Visa Team & Visa Team Head to create a cancellation batch
    if (d.isExpat) {
      const visaNotifPayload = {
        title: "Visa Cancellation Required",
        message: `${d.employee.fullName} (Expat) has been separated. Please generate a visa cancellation batch request.`,
        candidateId: d.employeeId,
        event: "VISA_CANCELLATION_BATCH_REQUIRED",
        redirectUrl: "/visa/team/visa-cancellations",
      };
      await Promise.all([
        this.appNotificationService.notifyRole(Role.VISA_TEAM, {
          ...visaNotifPayload,
          redirectUrl: "/visa/team/visa-cancellations",
        }),
        this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
          ...visaNotifPayload,
          redirectUrl: "/visa/team-head/visa-cancellations",
        }),
      ]);
    }

    await this.broadcastStats();
    return updateData;
  }

  private async syncServiceLetterToEmployeeDocuments(employeeId: string, fileKey: string) {
    try {
      await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
        documentType: DOCUMENT_TYPES.SERVICE_LETTER,
        fileName: "Service_Letter.pdf",
        fileKey: fileKey,
        mimeType: "application/pdf",
        isApproved: true,
        notes: "Automatically synced from Discontinuation/Offboarding workflow upon GM signature.",
      });
      logger.info(`[DiscontinuationService] Service Letter synced to EmployeeDocument for employee: ${employeeId}`);
    } catch (err: any) {
      logger.error(`[DiscontinuationService] Failed to sync Service Letter to EmployeeDocument: ${err.message}`);
    }
  }

  async executeOffboarding(discontinuationId: string) {
    const d = await this.discontinuationRepository.findDiscontinuationWithEmployee(discontinuationId);

    if (!d || !d.employee || (d.status !== "COMPLETED" && d.status !== "READY_FOR_FINALIZE") || !d.signedServiceLetterFileKey) {
      throw new ErrorHandler(`Cannot execute offboarding - missing or unapproved discontinuation (Status: ${d?.status})`, 400);
    }

    if (d.isSystemAccessRevoked && d.isEmailSent && d.status === "COMPLETED") {
      return d; // Already offboarded
    }

    // 1. Update Employee Status to INACTIVE
    if (!d.isSystemAccessRevoked) {
      const targetStatus = d.resignationId ? "RESIGNED" : "DISCONTINUED";
      await this.discontinuationRepository.updateEmployeeOffboarding(d.employeeId, d.lastWorkingDay, d.reason ?? undefined, targetStatus);

      if (d.employee.employeeId) {
        await this.discontinuationRepository.updateCentralEmployeeOffboarding(d.employee.employeeId);
      }

      // 2. Revoke System Access (Deactivate User Account)
      if (d.employee.email) {
        await this.discontinuationRepository.deactivateUser(d.employee.email);
      }
    }

    let emailSentSuccessfully = !!d.isEmailSent;

    // 3. Sync Service Letter to Employee Documents (Final check)
    if (d.signedServiceLetterFileKey) {
      await this.syncServiceLetterToEmployeeDocuments(d.employeeId, d.signedServiceLetterFileKey);
    }

    // 4. Send Signed Service Letter to Employee via Email
    if (!d.isEmailSent && d.employee.email) {
      try {
        logger.info(`[Email] Attempting to send service letter to: ${d.employee.email}`);
        const fileObj = await this.s3Service.getFileByKey(d.signedServiceLetterFileKey);
        const pdfBuffer = fileObj.buffer;

        // Lookup HRBP email via employee's subdivision
        let hrbpEmail: string | undefined;
        if (d.employee.subdivisionCode) {
          const subdivision = await this.discontinuationRepository.findSubdivisionWithHrbp(d.employee.subdivisionCode);
          hrbpEmail = subdivision?.hrbp?.email ?? undefined;
        }

        if (pdfBuffer) {
          await emailQueueService.queueServiceLetter({
            email: d.employee.email,
            employeeName: d.employee.fullName,
            companyName: "Port City BPO",
            hrContact: "hr@portcitybpo.lk",
            attachmentBuffer: pdfBuffer.toString("base64"),
            attachmentFilename: `Service_Letter_${d.employee.fullName.replace(
              /\s+/g,
              "_",
            )}.pdf`,
            attachmentMimeType: "application/pdf",
            cc: hrbpEmail,
          });

          logger.info(`[Email] Service letter queued for: ${d.employee.email}`);
          emailSentSuccessfully = true;
        } else {
          logger.error(`[Email] Could not fetch pdf buffer from S3 for offboarding email`);
        }
      } catch (emailError: any) {
        logger.error("Failed to send service letter email to employee:", emailError);
      }
    }

    return this.discontinuationRepository.updateDiscontinuation(discontinuationId, {
      status: "COMPLETED",
      isSystemAccessRevoked: true,
      isEmailSent: emailSentSuccessfully,
    });
  }

  private async broadcastStats() {
    try {
      const stats = await this.divisionHeadApprovalService.getSidebarStats();
      emitSidebarStatsUpdate(
        [Role.HR_MANAGER, Role.HR_OPS, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER, Role.GM, Role.CEO],
        stats
      );
    } catch (err: any) {
      console.error("Error broadcasting stats:", err.message);
    }
  }

  private buildServiceLetterFields(d: any, employee: any, approvedByName?: string, approvedByRole?: string) {
    const designation = employee?.designation?.title?.trim() || "—";

    const lwdParts = buildDateParts(new Date(d.lastWorkingDay));
    const todayParts = buildDateParts(new Date());

    const salutationPrefix = employee?.gender === "FEMALE" ? "Ms." : "Mr.";
    const genderPronoun = employee?.gender === "FEMALE" ? "she" : "he";
    const genderPronounCap = employee?.gender === "FEMALE" ? "She" : "He";
    const genderPronounPossessive = employee?.gender === "FEMALE" ? "her" : "his";

    const fullName = (employee?.fullName || "").trim();
    const nameParts = fullName.split(/\s+/);
    const lastName = nameParts[nameParts.length - 1] ?? "";
    const firstName = nameParts[0] ?? "";

    const joiningDateParts = employee?.commencementDate ? buildDateParts(new Date(employee.commencementDate)) : null;
    const joiningDateStr = joiningDateParts ? `${joiningDateParts.day}${joiningDateParts.suffix} ${joiningDateParts.monthyear}` : "—";

    const nicOrPassport = employee?.nicOrPassport || "";
    const isPassport = !!employee?.isPassport;
    const lwdStr = `${lwdParts.day}${lwdParts.suffix} ${lwdParts.monthyear}`;

    // Derive the separation wording from the discontinuation source:
    //  - resignationId present   → employee voluntarily resigned
    //  - reason mentions "contract" → contract completion
    //  - anything else           → termination by mutual consent
    const reasonLower = (d.reason || "").toLowerCase();
    const separationReason = d.resignationId
      ? "resignation"
      : reasonLower.includes("contract")
        ? "contract completion"
        : "termination by mutual consent";

    return {
      date: todayParts.day,
      date_suffix: todayParts.suffix,
      date_end: todayParts.monthyear,
      requestor_name: fullName || "—",
      requestor_address: splitAddress(employee?.permanentAddress || employee?.residentialAddress || ""),
      full_name: fullName || "—",
      address_line_1: employee?.permanentAddress || employee?.residentialAddress || "—",
      employee_id: employee?.employeeNo || "—",
      salutation: salutationPrefix,
      salutation_name: `${salutationPrefix} ${lastName}`,
      designation: designation,
      department: formatDepartmentName(employee?.department?.name) || "—",
      joining_date: joiningDateStr,
      employee_joining_date: joiningDateParts ? joiningDateParts.day : "—",
      employee_joining_suffix: joiningDateParts ? joiningDateParts.suffix : "",
      employee_joining_date_end: joiningDateParts ? joiningDateParts.monthyear : "",
      employee_commencement_date: joiningDateParts ? joiningDateParts.day : "—",
      employee_commencement_date_suffix: joiningDateParts ? joiningDateParts.suffix : "",
      employee_commencement_date_end: joiningDateParts ? joiningDateParts.monthyear : "",
      last_working_date: lwdStr,
      last_working_day: lwdStr,
      employee_last_working_date: lwdParts.day,
      employee_last_working_date_suffix: lwdParts.suffix,
      employee_last_working_date_end: lwdParts.monthyear,
      employee_nic_or_passport: nicOrPassport || "—",
      employee_nic_no: isPassport ? "—" : (nicOrPassport || "—"),
      employee_passport_no: isPassport ? (nicOrPassport || "—") : "—",
      separation_reason: separationReason,
      conduct_rating: d.conductRating || "satisfactory",
      gender_pronoun: genderPronoun,
      gender_pronoun_cap: genderPronounCap,
      gender_pronoun_possessive: genderPronounPossessive,
      short_name: firstName,
      // Deferred at generation time; filled with real name/role at signing time
      general_manager_name: approvedByName || "<%general_manager_name%>",
      approver_role_title: approvedByRole || "<%approver_role_title%>",
      signature_role: approvedByRole || "<%signature_role%>",
      sign_name: approvedByName || "<%sign_name%>",
      sign_deg: approvedByRole || "<%sign_deg%>",
      // NOTE: general_manager_sign and approver_sign are NOT set here intentionally.
      // They are passed exclusively via the `signatures` object in generatePdfWithSignature,
      // so that docxtemplater-image-module-free embeds them correctly as images.
    };
  }

  async finalizeDiscontinuation(discontinuationId: string) {
    return this.executeOffboarding(discontinuationId);
  }
}
