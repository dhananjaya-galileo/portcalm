import * as path from "path";
import * as os from "os";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";
import { TransferRepository } from "../repositories/transfer.repository";
import { TransferNotificationService } from "./transfer.notification.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { UserSignService } from "../../user/services/userSign.service";
import { syncWordPressUser } from "../../../services/wordpress.service";
import { resolveOrgUnitNames } from "../../../utils/orgUnitNames";
import { buildDateParts } from "../../../utils/date";
import { formatAddress } from "../../../utils/address.util";

const LETTER_TEMPLATE_PATH = path.resolve(__dirname, "../templates/internal_transfer_letter.docx");

const APPROVER_ROLE_LABELS: Record<string, string> = {
  SENIOR_MANAGER_HR: "Senior Manager Human Resources",
  GM: "General Manager – Operations",
  CEO: "Chief Executive Officer",
  COO: "Chief Operating Officer",
  GENERAL_HR_MANAGER: "General HR Manager",
};

/**
 * Builds the Internal Transfer Letter's docx merge fields. Deliberately owned
 * by the transfer module (not imported from officialLetter) so the two
 * modules never cross-import — see .claude/rules/backend.md §3. Field-tag
 * names match the actual template exactly:
 *   letter_date, full_name, {#address}{.}{/address}, salutation,
 *   agreement_date, current_client, effective_date, new_client,
 *   office_location, contract_end_date, sign, sign_name, sign_deg,
 *   sign_employee, acknowledgement_date
 *
 * `sign`/`sign_name`/`sign_deg` (the approver's signature block) and
 * `sign_employee`/`acknowledgement_date` (the employee's own acknowledgement)
 * are deliberately round-tripped back to their own literal tag text here —
 * same "<%%tag%>" preserve trick used throughout this codebase (see
 * leWorkorder.service.ts) — so a plain render doesn't blow up on them.
 * `sign`/`sign_name`/`sign_deg` get their real values later, when the
 * configured approver approves (see approveInternalTransferLetter).
 * `sign_employee`/`acknowledgement_date` are NEVER filled by this module —
 * they stay literal in the final saved file for the employee to complete.
 */
function buildTransferLetterFields(
  emp: NonNullable<Awaited<ReturnType<TransferRepository["getEmployeeLetterFields"]>>>,
  transfer: {
    currentClient: string;
    newClient: string;
    effectiveTransferDate: Date | null;
  },
): Record<string, string | string[]> {
  const dateParts = buildDateParts(new Date());
  const letterDate = `${dateParts.day}${dateParts.suffix} ${dateParts.monthyear}`;

  const fullName = emp.fullName ?? "";
  const lastName = fullName.trim().split(/\s+/).pop() ?? fullName;
  const honorific = emp.gender === "FEMALE" ? "Ms." : "Mr.";

  const formatDate = (d: Date | null) => {
    if (!d) return "";
    const p = buildDateParts(new Date(d));
    return `${p.day}${p.suffix} ${p.monthyear}`;
  };

  const addressSource = formatAddress(emp.residentialAddress || emp.permanentAddress || "");
  const address = addressSource
    .split(/\n|,/)
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    letter_date: letterDate,
    full_name: fullName,
    address,
    salutation: `${honorific} ${lastName}`,
    agreement_date: formatDate(emp.commencementDate),
    current_client: transfer.currentClient,
    effective_date: formatDate(transfer.effectiveTransferDate),
    new_client: transfer.newClient,
    office_location: emp.workLocation ?? "",
    contract_end_date: formatDate(emp.contractEndDate),

    sign: "<%%sign%>",
    sign_name: "<%sign_name%>",
    sign_deg: "<%sign_deg%>",
    sign_employee: "<%sign_employee%>",
    acknowledgement_date: "<%acknowledgement_date%>",
  };
}

export class TransferService extends BaseService {
  private repo = new TransferRepository();
  private notify = new TransferNotificationService();
  private appNotify = new AppNotificationService();
  private s3Service = new S3Service();

  private async getLobCodes(userId: string): Promise<string[]> {
    const rows = await this.repo.getSubdivisionCodesByUserId(userId);
    return rows.map((r) => r.lobCode);
  }

  /* =====================================================
     DIVISION ER — Form Data (employees + subdivisions)
  ====================================================== */

  async getTransferInitiatorFormData(userId: string) {
    const mySubdivisions = await this.repo.getSubdivisionCodesByUserId(userId);
    if (!mySubdivisions.length) throw new ErrorHandler("No subdivision assigned to this user", 403);

    const lobCodes = mySubdivisions.map((s) => s.lobCode);

    const [employees, allSubdivisions] = await Promise.all([
      prisma.employee.findMany({
        where: { isDeleted: false, subdivisionCode: { in: lobCodes }, activeCarder: true },
        select: {
          id: true,
          fullName: true,
          employeeNo: true,
          employeeId: true,
          subdivisionCode: true,
          divisionCode: true,
          grade: true,
          basicSalary: true,
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, title: true, level: true } },
        },
        orderBy: { fullName: "asc" },
      }),
      prisma.subDivisions.findMany({
        select: {
          lobCode: true,
          lobName: true,
          division: { select: { productCode: true, companyName: true } },
        },
        orderBy: { lobCode: "asc" },
      }),
    ]);

    return { mySubdivisions, employees, subdivisions: allSubdivisions };
  }

  /* =====================================================
     DIVISION ER — Initiate Transfer
  ====================================================== */

  async initiateTransfer(
    initiatedBy: string,
    data: {
      employeeId: string;
      fromSubdivisionCode: string;
      toSubdivisionCode: string;
      remarks?: string;
      effectiveTransferDate: Date;
      reason: string;
      newDesignationId?: string;
      newBasicSalary?: string;
      newGrade?: string;
    },
  ) {
    // Authorization: initiator must actually be assigned to the claimed originating subdivision
    const lobCodes = await this.getLobCodes(initiatedBy);
    if (!lobCodes.includes(data.fromSubdivisionCode)) {
      throw new ErrorHandler("You are not authorized to initiate transfers from this subdivision", 403);
    }

    // Validate employee exists
    const employee = await prisma.employee.findUnique({
      where: { id: data.employeeId, isDeleted: false },
      select: { id: true, fullName: true, employeeNo: true, subdivisionCode: true },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    if (employee.subdivisionCode !== data.fromSubdivisionCode) {
      throw new ErrorHandler("Employee does not belong to the specified originating subdivision", 400);
    }

    if (data.fromSubdivisionCode === data.toSubdivisionCode) {
      throw new ErrorHandler("From and To subdivision cannot be the same", 400);
    }

    // Check no active transfer already in progress
    const existing = await prisma.transferRequest.findFirst({
      where: {
        employeeId: data.employeeId,
        status: "IN_PROGRESS",
      },
    });
    if (existing) throw new ErrorHandler("An active transfer request already exists for this employee", 409);

    return this.executeInTransaction(async (tx) => {
      const request = await this.repo.createTransferRequest({ ...data, initiatedBy }, tx);

      // Initial PENDING transaction for step 1 (HRBP_HEAD)
      await this.repo.createApprovalTransaction(
        {
          transferRequestId: request.id,
          stepOrder: 1,
          role: "HRBP_HEAD",
          action: "PENDING",
          actedBy: initiatedBy,
        },
        tx,
      );

      await this.notify.notifyOldHrbpHead(employee.fullName, request.id, data.fromSubdivisionCode);

      return { success: true, transferRequestId: request.id, message: "Transfer request initiated" };
    });
  }

  /* =====================================================
     STEP 1 — HRBP Head: Approve / Reject
     (the only approval in the request phase — per spec, approval by
     HRBP Head routes straight to HR Ops for letter preparation)
  ====================================================== */

  async hrbpHeadApprove(
    transferRequestId: string,
    actedBy: { id: string; name: string },
    comment?: string,
  ) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.currentStepOrder !== 1) throw new ErrorHandler("Transfer request is not at HRBP Head step", 400);

    // Authorization: must belong to fromSubdivision
    const lobCodes = await this.getLobCodes(actedBy.id);
    if (!lobCodes.includes(request.fromSubdivisionCode)) {
      throw new ErrorHandler("You are not the HRBP Head of the originating subdivision", 403);
    }

    const pendingTx = request.transactions.find((t) => t.action === "PENDING" && t.role === "HRBP_HEAD");
    if (!pendingTx) throw new ErrorHandler("No pending HRBP Head transaction found", 400);

    // Approve and hand off directly to letter generation. NOTE: the employee
    // record is not moved here — it only moves once the letter is approved,
    // Move-Out is approved, and Move-In is submitted (see activateTransfer).
    await this.executeInTransaction(async (tx) => {
      await this.repo.createApprovalTransaction(
        { transferRequestId, stepOrder: 1, role: "HRBP_HEAD", action: "APPROVED", actedBy: actedBy.id, comment },
        tx,
      );

      await this.repo.updateTransferRequest(
        transferRequestId,
        { status: "APPROVED", stage: "AWAITING_LETTER_GENERATION" },
        tx,
      );
    });

    this.appNotify
      .notifyRole(Role.HR_OPS, {
        title: "Internal Transfer Letter Ready for Generation",
        message: `${request.employee.fullName} transfer has been approved and is ready for letter generation.`,
        candidateId: request.employee.id,
        event: "INTERNAL_TRANSFER_LETTER_PENDING_GENERATION",
        redirectUrl: "/hr-ops/internal-transfer-letters",
      })
      .catch(() => {});

    return {
      success: true,
      message: "Transfer approved. The Internal Transfer Letter is ready for HR Ops to generate.",
    };
  }

  async hrbpHeadReject(
    transferRequestId: string,
    actedBy: { id: string; name: string },
    comment: string,
  ) {
    if (!comment) throw new ErrorHandler("Comment is required for rejection", 400);

    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.currentStepOrder !== 1) throw new ErrorHandler("Transfer request is not at HRBP Head step", 400);

    const lobCodes = await this.getLobCodes(actedBy.id);
    if (!lobCodes.includes(request.fromSubdivisionCode)) {
      throw new ErrorHandler("You are not the HRBP Head of the originating subdivision", 403);
    }

    return this.executeInTransaction(async (tx) => {
      await this.repo.createApprovalTransaction(
        { transferRequestId, stepOrder: 1, role: "HRBP_HEAD", action: "REJECTED", actedBy: actedBy.id, comment },
        tx,
      );
      await this.repo.updateTransferRequest(transferRequestId, { status: "REJECTED" }, tx);

      await this.notify.notifyRejected(request.employee.fullName, transferRequestId, request.fromSubdivisionCode);

      return { success: true, message: "Transfer request rejected" };
    });
  }

  /* =====================================================
     INTERNAL TRANSFER LETTER SETTINGS — Super Admin
  ====================================================== */

  async getLetterSettings() {
    return this.repo.getLetterSettings();
  }

  async updateLetterSettings(approverRole: string, updatedBy: string) {
    return this.repo.updateLetterSettings(approverRole, updatedBy);
  }

  /* =====================================================
     INTERNAL TRANSFER LETTER — HR Ops generates the draft
  ====================================================== */

  async getPendingLetterGeneration() {
    return this.repo.getPendingLetterGeneration();
  }

  async getAllLetters() {
    return this.repo.getAllLetters();
  }

  async generateInternalTransferLetter(transferRequestId: string, generatedBy: string) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.stage !== "AWAITING_LETTER_GENERATION") {
      throw new ErrorHandler("This transfer is not awaiting letter generation", 400);
    }

    const emp = await this.repo.getEmployeeLetterFields(request.employeeId);
    if (!emp) throw new ErrorHandler("Employee record not found", 404);

    // "Client" = the main Division a subdivision serves (not the subdivision itself).
    const [fromSubdivision, toSubdivision] = await Promise.all([
      prisma.subDivisions.findUnique({
        where: { lobCode: request.fromSubdivisionCode },
        select: { division: { select: { companyName: true } } },
      }),
      prisma.subDivisions.findUnique({
        where: { lobCode: request.toSubdivisionCode },
        select: { division: { select: { companyName: true } } },
      }),
    ]);

    const fields = buildTransferLetterFields(emp, {
      currentClient: fromSubdivision?.division?.companyName ?? request.fromSubdivisionCode,
      newClient: toSubdivision?.division?.companyName ?? request.toSubdivisionCode,
      effectiveTransferDate: request.effectiveTransferDate,
    });

    const docxBuffer = DocumentService.generateDocxBuffer(LETTER_TEMPLATE_PATH, fields);

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      request.employeeId,
      "INTERNAL_TRANSFER_LETTER",
      undefined,
      "docx",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      metadata: { generatedBy, transferRequestId },
    });

    await this.repo.updateTransferRequest(transferRequestId, {
      letterFileKey: s3Key,
      letterGeneratedBy: generatedBy,
      letterGeneratedAt: new Date(),
      stage: "AWAITING_FINAL_APPROVAL",
    });

    const settings = await this.repo.getLetterSettings();
    this.appNotify
      .notifyRole(settings.approverRole as Role, {
        title: "Internal Transfer Letter Awaiting Your Approval",
        message: `The Internal Transfer Letter for ${request.employee.fullName} has been generated and requires your approval.`,
        candidateId: request.employeeId,
        event: "INTERNAL_TRANSFER_LETTER_PENDING_APPROVAL",
        redirectUrl: "/executive/internal-transfer-letters",
      })
      .catch(() => {});

    return { success: true, message: "Internal Transfer Letter generated and sent for final approval" };
  }

  async getLetterFileStream(transferRequestId: string) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request?.letterFileKey) throw new ErrorHandler("Letter not found or not yet generated", 404);
    return this.s3Service.getFileStreamByPath(request.letterFileKey);
  }

  /* =====================================================
     INTERNAL TRANSFER LETTER — Final approval (signs + attaches
     the finished letter to the employee's document list)
  ====================================================== */

  async getPendingFinalApproval(viewerRole: string) {
    const settings = await this.repo.getLetterSettings();
    // Only the role currently configured in InternalTransferLetterSettings is
    // the approver — same rule enforced in approve/reject below. Anyone else
    // in the broader management-role gate sees an empty "Awaiting Your
    // Approval" list rather than requests that aren't actually theirs to act on.
    if (settings.approverRole !== viewerRole) return [];
    return this.repo.getPendingFinalApproval();
  }

  async getFinalApprovalHistory(viewerRole: string) {
    const requests = await this.repo.getFinalApprovalHistory();

    // Prefer `letterApprovedBy` (set directly on the request the moment it's
    // approved) to attribute the deciding role — some older rows were
    // approved before the FINAL_APPROVER transaction log existed, so they
    // have no matching transactions[0] to fall back on. Rejections never set
    // letterApprovedBy, so those still resolve from the transaction actor.
    const approverIds = requests
      .map((r: any) => r.letterApprovedBy)
      .filter((id: string | null): id is string => !!id);
    const approverById = await this.repo.getUsersByIds([...new Set(approverIds)]);

    // A letter's final-approval action belongs to whichever role acted on it.
    // Only show a request in this viewer's history if they're the role that
    // actually decided it — same "your approval" scoping as the pending list above.
    const own = requests.filter((r: any) => {
      const decidingRole = r.letterApprovedBy
        ? approverById.get(r.letterApprovedBy)?.role
        : r.transactions[0]?.actedByUser?.role;
      return decidingRole === viewerRole;
    });
    return own.map((r: any) => ({
      ...r,
      transactions: r.transactions.map((t: any) => ({ ...t, actorName: t.actedByUser?.name ?? null })),
    }));
  }

  async approveInternalTransferLetter(
    transferRequestId: string,
    approverId: string,
    approverRole: string,
    signatureFile?: Express.Multer.File,
  ) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.stage !== "AWAITING_FINAL_APPROVAL") {
      throw new ErrorHandler("This transfer is not awaiting final approval", 400);
    }
    if (!request.letterFileKey) throw new ErrorHandler("Letter draft not found", 400);

    const settings = await this.repo.getLetterSettings();
    if (settings.approverRole !== approverRole) {
      throw new ErrorHandler("You are not the configured approver for internal transfer letters", 403);
    }

    const userSignService = new UserSignService();

    // An uploaded signature replaces the approver's saved profile signature
    // (same convention used for service letters / offer letters) and is then
    // used for this letter too.
    if (signatureFile) {
      await userSignService.uploadSign(approverId, signatureFile);
    }

    const signBuffer = await userSignService.getUserSignBuffer(approverId);
    if (!signBuffer) {
      throw new ErrorHandler(
        "No signature found. Please upload your signature in your profile before approving.",
        400,
      );
    }

    const approver = await prisma.user.findUnique({ where: { id: approverId }, select: { name: true } });

    const signTempPath = path.join(os.tmpdir(), `itl_sign_${approverId}_${randomUUID()}.png`);
    await fs.writeFile(signTempPath, signBuffer);

    const { buffer: docxBuffer } = await this.s3Service.getFileByKey(request.letterFileKey);
    const docxTempPath = path.join(os.tmpdir(), `itl_doc_${transferRequestId}_${randomUUID()}.docx`);
    await fs.writeFile(docxTempPath, docxBuffer);

    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await DocumentService.generatePdfWithSignature(
        docxTempPath,
        {
          sign_name: approver?.name ?? "",
          sign_deg: APPROVER_ROLE_LABELS[approverRole] ?? approverRole,
        },
        { sign: signTempPath },
      );
    } finally {
      fs.unlink(signTempPath).catch(() => {});
      fs.unlink(docxTempPath).catch(() => {});
    }

    const signedKey = this.s3Service.generateEntityKey(
      "employees",
      request.employeeId,
      "INTERNAL_TRANSFER_LETTER",
      undefined,
      "pdf",
    );

    await this.s3Service.uploadFile({
      key: signedKey,
      body: pdfBuffer,
      contentType: "application/pdf",
      metadata: { approvedBy: approverId, transferRequestId },
    });

    const now = new Date();

    await this.executeInTransaction(async (tx) => {
      await this.repo.updateTransferRequest(
        transferRequestId,
        {
          letterFileKey: signedKey,
          letterApprovedBy: approverId,
          letterApprovedAt: now,
          stage: "AWAITING_MOVE_OUT",
        },
        tx,
      );

      await this.repo.createApprovalTransaction(
        { transferRequestId, stepOrder: 2, role: "FINAL_APPROVER", action: "APPROVED", actedBy: approverId },
        tx,
      );

      await this.repo.createEmployeeDocument(
        {
          employeeId: request.employeeId,
          documentType: "INTERNAL_TRANSFER_LETTER",
          fileName: `Internal_Transfer_Letter_${request.employee.fullName ?? request.employeeId}.pdf`,
          fileKey: signedKey,
          fileSize: pdfBuffer.length,
          mimeType: "application/pdf",
          isApproved: true,
          approvedBy: approverId,
          approvedAt: now,
        },
        tx,
      );

      await this.repo.createMoveOut(transferRequestId, tx).catch(() => {
        // MoveOut row may already exist — ignore.
      });
    });

    await this.notify.notifyOldDivisionMoveOut(request.employee.fullName, request.id, request.fromSubdivisionCode);

    return { success: true, message: "Internal Transfer Letter approved, signed, and saved to employee documents" };
  }

  async rejectInternalTransferLetter(transferRequestId: string, approverId: string, approverRole: string, comment: string) {
    if (!comment) throw new ErrorHandler("Comment is required for rejection", 400);

    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.stage !== "AWAITING_FINAL_APPROVAL") {
      throw new ErrorHandler("This transfer is not awaiting final approval", 400);
    }

    const settings = await this.repo.getLetterSettings();
    if (settings.approverRole !== approverRole) {
      throw new ErrorHandler("You are not the configured approver for internal transfer letters", 403);
    }

    await this.executeInTransaction(async (tx) => {
      await this.repo.createApprovalTransaction(
        { transferRequestId, stepOrder: 2, role: "FINAL_APPROVER", action: "REJECTED", actedBy: approverId, comment },
        tx,
      );
      await this.repo.updateTransferRequest(transferRequestId, { status: "REJECTED" }, tx);
    });

    await this.notify.notifyRejected(request.employee.fullName, transferRequestId, request.fromSubdivisionCode);

    return { success: true, message: "Internal Transfer Letter rejected" };
  }

  /* =====================================================
     MOVE-OUT — Current/old division ER or HRBP submits the
     checklist; old-side Division Head approves it
  ====================================================== */

  async getMoveOutFormData(transferRequestId: string, userId: string) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);

    const lobCodes = await this.getLobCodes(userId);
    if (!lobCodes.includes(request.fromSubdivisionCode)) {
      throw new ErrorHandler("You are not authorized for the originating subdivision", 403);
    }

    // Once the checklist has been submitted, show who it's pending with (or
    // was approved by) — the old-side Division Head for this subdivision.
    const oldDivisionHead = request.moveOut
      ? await this.repo.getSubdivisionDivisionHead(request.fromSubdivisionCode)
      : null;

    return { ...request, oldDivisionHeadName: oldDivisionHead?.divisionHead?.name ?? null };
  }

  async submitMoveOutChecklist(
    transferRequestId: string,
    actedBy: { id: string; name: string },
    data: {
      lastWorkingDate: Date;
      isSalaryAllowancesVerified: boolean;
      isReimbursementsCleared: boolean;
      isAssetsReturned: boolean;
      isPipApplicable: boolean;
      isPipCompleted: boolean;
      isDisciplinaryCasesReviewed: boolean;
      isOutstandingTasksCompleted: boolean;
      remarks?: string;
    },
  ) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.stage !== "AWAITING_MOVE_OUT") {
      throw new ErrorHandler("This transfer is not awaiting a Move-Out checklist", 400);
    }

    const lobCodes = await this.getLobCodes(actedBy.id);
    if (!lobCodes.includes(request.fromSubdivisionCode)) {
      throw new ErrorHandler("You are not authorized for the originating subdivision", 403);
    }

    if (data.isPipApplicable && !data.isPipCompleted) {
      throw new ErrorHandler("PIP is marked applicable but not yet completed", 400);
    }

    await this.repo.updateMoveOut(transferRequestId, {
      ...data,
      status: "PENDING_OLD_DIVISION_HEAD_APPROVAL",
      submittedBy: actedBy.id,
      submittedAt: new Date(),
    });

    await this.repo.updateTransferRequest(transferRequestId, { stage: "AWAITING_MOVE_OUT_APPROVAL" });

    await this.notify.notifyOldDivisionHeadMoveOutApproval(
      request.employee.fullName,
      transferRequestId,
      request.fromSubdivisionCode,
    );

    return { success: true, message: "Move-Out checklist submitted for Division Head approval" };
  }

  async moveOutDivisionHeadApprove(
    transferRequestId: string,
    actedBy: { id: string; name: string },
    comment?: string,
  ) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.stage !== "AWAITING_MOVE_OUT_APPROVAL") {
      throw new ErrorHandler("This transfer is not awaiting Move-Out approval", 400);
    }

    const lobCodes = await this.getLobCodes(actedBy.id);
    if (!lobCodes.includes(request.fromSubdivisionCode)) {
      throw new ErrorHandler("You are not the Division Head of the originating subdivision", 403);
    }

    const moveOut = request.moveOut;
    if (!moveOut || !moveOut.lastWorkingDate) {
      throw new ErrorHandler("Move-Out checklist is incomplete", 400);
    }

    await this.executeInTransaction(async (tx) => {
      await this.repo.updateMoveOut(
        transferRequestId,
        {
          status: "APPROVED",
          approvedBy: actedBy.id,
          approvedAt: new Date(),
          approvalComment: comment,
        },
        tx,
      );

      await this.repo.updateEmployeeAfterMoveOut(
        request.employee.id,
        {
          activeCarder: false,
          reasonForInactive: "Internal Transfer",
          dateOfInactive: moveOut.lastWorkingDate as Date,
        },
        tx,
      );

      await this.repo.updateTransferRequest(transferRequestId, { stage: "AWAITING_MOVE_IN" }, tx);
    });

    await this.notify.notifyNewDivisionMoveIn(request.employee.fullName, transferRequestId, request.toSubdivisionCode);

    return { success: true, message: "Move-Out approved. Employee is ready for Move-In in the new division." };
  }

  async moveOutDivisionHeadReject(
    transferRequestId: string,
    actedBy: { id: string; name: string },
    comment: string,
  ) {
    if (!comment) throw new ErrorHandler("Comment is required for rejection", 400);

    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.stage !== "AWAITING_MOVE_OUT_APPROVAL") {
      throw new ErrorHandler("This transfer is not awaiting Move-Out approval", 400);
    }

    const lobCodes = await this.getLobCodes(actedBy.id);
    if (!lobCodes.includes(request.fromSubdivisionCode)) {
      throw new ErrorHandler("You are not the Division Head of the originating subdivision", 403);
    }

    await this.repo.updateMoveOut(transferRequestId, {
      status: "REJECTED",
      approvedBy: actedBy.id,
      approvedAt: new Date(),
      approvalComment: comment,
    });

    // Sent back to the current division to correct and resubmit the checklist.
    await this.repo.updateTransferRequest(transferRequestId, { stage: "AWAITING_MOVE_OUT" });

    return { success: true, message: "Move-Out checklist rejected and sent back for correction" };
  }

  async getPendingMoveOutChecklist(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getPendingMoveOutChecklist(lobCodes);
  }

  async getPendingMoveOutApproval(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getPendingMoveOutApproval(lobCodes);
  }

  async getMoveOutHistory(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getMoveOutHistory(lobCodes);
  }

  /* =====================================================
     MOVE-IN — New division ER or HRBP submits the form,
     which either activates the employee immediately (if the
     effective date has passed) or defers to the daily cron
  ====================================================== */

  async getMoveInFormData(transferRequestId: string, userId: string) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);

    const lobCodes = await this.getLobCodes(userId);
    if (!lobCodes.includes(request.toSubdivisionCode)) {
      throw new ErrorHandler("You are not authorized for the receiving subdivision", 403);
    }

    // New division's configured shift options, so the Move-In form can offer
    // them as a dropdown instead of free text.
    const toSubdivision = await this.repo.getSubdivisionByCode(request.toSubdivisionCode);

    return { ...request, toSubdivision };
  }

  async submitMoveInForm(
    transferRequestId: string,
    actedBy: { id: string; name: string },
    data: {
      joiningDate?: Date;
      designationId?: string;
      reportingManagerUserId?: string;
      shiftTime?: string;
      departmentId?: string;
      revisedBasicSalary?: string;
      revisedGrade?: string;
      otherInfo?: string;
      revisedAllowances?: { allowanceType: string; amount: string; currencyType?: string }[];
    },
  ) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (request.stage !== "AWAITING_MOVE_IN") {
      throw new ErrorHandler("This transfer is not awaiting Move-In", 400);
    }

    const lobCodes = await this.getLobCodes(actedBy.id);
    if (!lobCodes.includes(request.toSubdivisionCode)) {
      throw new ErrorHandler("You are not authorized for the receiving subdivision", 403);
    }

    const existingMoveIn = await this.repo.getMoveInByTransferId(transferRequestId);
    if (!existingMoveIn) {
      await this.repo.createMoveIn(transferRequestId);
    }

    await this.repo.updateMoveIn(transferRequestId, {
      joiningDate: data.joiningDate,
      designationId: data.designationId,
      reportingManagerUserId: data.reportingManagerUserId,
      shiftTime: data.shiftTime,
      departmentId: data.departmentId,
      revisedBasicSalary: data.revisedBasicSalary,
      revisedGrade: data.revisedGrade,
      otherInfo: data.otherInfo,
      revisedAllowances: data.revisedAllowances as any,
      status: "SUBMITTED",
      submittedBy: actedBy.id,
      submittedAt: new Date(),
    });

    const effectiveDate = request.effectiveTransferDate ?? new Date();
    if (effectiveDate <= new Date()) {
      return this.activateTransfer(transferRequestId);
    }

    await this.repo.updateTransferRequest(transferRequestId, { stage: "AWAITING_ACTIVATION" });
    return {
      success: true,
      message: `Move-In submitted. The employee will be activated in the new division on ${effectiveDate.toDateString()}.`,
    };
  }

  async getPendingMoveIn(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getPendingMoveIn(lobCodes);
  }

  async getMoveInHistory(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getMoveInHistory(lobCodes);
  }

  /* =====================================================
     ACTIVATION — moves the employee into the new division,
     applies Move-In field changes, and fires the closure
     notification fan-out. Called either immediately from
     submitMoveInForm or by the daily activation cron.
  ====================================================== */

  async activateTransfer(transferRequestId: string) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);

    // Idempotency guard — safe against double invocation (e.g. immediate +
    // cron both racing on the same request around midnight).
    if (request.stage !== "AWAITING_MOVE_IN" && request.stage !== "AWAITING_ACTIVATION") {
      return { success: true, message: "Transfer already activated or not ready", alreadyProcessed: true };
    }

    const employee = request.employee;
    const moveIn = request.moveIn;
    const moveOut = request.moveOut;
    if (!moveIn) throw new ErrorHandler("Move-In has not been submitted for this transfer", 400);

    const transferDate = request.effectiveTransferDate ?? new Date();

    // groupDateOfJoin is never backfilled elsewhere, so resolve it here from
    // joiningDate/commencementDate and persist it back onto the employee the
    // first time it's needed.
    const resolvedGroupDateOfJoin = employee.groupDateOfJoin ?? employee.joiningDate ?? employee.commencementDate;

    const result = await this.executeInTransaction(async (tx) => {
      // Employee No / Employee ID regeneration on transfer is disabled for now —
      // keep the employee's original identifiers unchanged. To re-enable, restore
      // the generateEmployeeIdentifiers() call and the employeeNo/employeeId fields
      // below (and in createInternalTransferRecord further down).
      // const { employeeNo: newEmployeeNo, employeeId: newEmployeeId } =
      //   await this.repo.generateEmployeeIdentifiers(request.toSubdivisionCode, tx);

      const newDivisionCode = await this.repo.getDivisionCodeBySubdivision(request.toSubdivisionCode, tx);

      await this.repo.updateEmployeeAfterTransfer(
        employee.id,
        {
          subdivisionCode: request.toSubdivisionCode,
          divisionCode: newDivisionCode,
          // employeeNo: newEmployeeNo,
          // employeeId: newEmployeeId,
          ...(moveIn.designationId ?? request.newDesignationId
            ? { designationId: moveIn.designationId ?? request.newDesignationId! }
            : {}),
          ...(moveIn.revisedBasicSalary ?? request.newBasicSalary
            ? { basicSalary: moveIn.revisedBasicSalary ?? request.newBasicSalary! }
            : {}),
          ...(moveIn.revisedGrade ?? request.newGrade ? { grade: moveIn.revisedGrade ?? request.newGrade! } : {}),
          ...(moveIn.departmentId ? { departmentId: moveIn.departmentId } : {}),
          ...(moveIn.shiftTime ? { shiftTime: moveIn.shiftTime } : {}),
          ...(moveIn.joiningDate ? { joiningDate: moveIn.joiningDate } : {}),
          ...(!employee.groupDateOfJoin ? { groupDateOfJoin: resolvedGroupDateOfJoin } : {}),
          activeCarder: true,
          dateOfInactive: null,
          reasonForInactive: null,
        },
        tx,
      );

      if (moveIn.reportingManagerUserId) {
        await this.repo.upsertSupervisorMapping(
          {
            supervisorId: moveIn.reportingManagerUserId,
            subordinateId: employee.id,
            divisionCode: newDivisionCode,
            subdivisionCode: request.toSubdivisionCode,
            departmentId: moveIn.departmentId ?? (employee as any).departmentId ?? "",
          },
          tx,
        );
      }

      if (moveIn.revisedAllowances) {
        const allowances = moveIn.revisedAllowances as unknown as {
          allowanceType: string;
          amount: string;
          currencyType?: string;
        }[];
        if (Array.isArray(allowances) && allowances.length > 0) {
          await this.repo.replaceEmployeeAllowances(employee.id, allowances, tx);
        }
      }

      await this.repo.createInternalTransferRecord(
        {
          employeeId: employee.id,
          employeeNo: employee.employeeNo ?? "",
          groupDateOfJoin: resolvedGroupDateOfJoin,
          fromSubdivisionCode: request.fromSubdivisionCode,
          toSubdivisionCode: request.toSubdivisionCode,
          fromDesignationId: employee.designationId ?? undefined,
          toDesignationId: moveIn.designationId ?? request.newDesignationId ?? undefined,
          transferDate,
          remarks: request.reason ?? undefined,
          previousInactiveDate: moveOut?.lastWorkingDate ?? undefined,
        },
        tx,
      );

      await this.repo.updateMoveIn(transferRequestId, { status: "ACTIVATED" }, tx);
      await this.repo.updateTransferRequest(transferRequestId, { stage: "COMPLETED", transferDate }, tx);

      return {
        success: true,
        message: "Employee activated in new division",
        newEmployeeNo: employee.employeeNo,
        newEmployeeId: employee.employeeId,
      };
    });

    await this.fireCompletionNotifications(request, employee);

    // CALM: the new division / sub-division / designation must reach the LMS.
    // Non-blocking: a CALM failure never fails or rolls back the transfer.
    void this.syncTransferredEmployeeToCalm(employee.id);

    return result;
  }

  /**
   * Push the employee's updated organisation data to CALM after a transfer.
   * Reads the committed record, so it carries the new division, sub-division,
   * designation and join date. Profile sync only: the person stays in the same
   * CALM status, and an inactive person is not given groups or courses.
   */
  private async syncTransferredEmployeeToCalm(employeeId: string): Promise<void> {
    try {
      const emp: any = await this.repo.getEmployeeForCalmSync(employeeId);
      if (!emp?.email) return;
      const { designation, ...scalars } = emp;
      const orgNames = await resolveOrgUnitNames(emp.divisionCode, emp.subdivisionCode);
      const inactive =
        emp.activeCarder === false || ["RESIGNED", "TERMINATED", "DISCONTINUED"].includes(emp.employmentStatus);
      const payload = {
        ...scalars,
        designation: designation?.title ?? undefined,
        first_name: emp.fullName ?? "",
        last_name: "",
        full_name: emp.fullName ?? "",
        display_name: emp.fullName ?? "",
        // Division -> CALM "company"; Sub-division -> CALM "division" and the LearnDash group
        company: orgNames.divisionName ?? emp.divisionCode,
        companyName: orgNames.divisionName ?? emp.divisionCode,
        division: orgNames.subdivisionName ?? emp.subdivisionCode,
        divisionName: orgNames.subdivisionName ?? emp.subdivisionCode,
      };
      await syncWordPressUser(payload, emp.email, { skipGroupsAndCourses: inactive });
    } catch (err: any) {
      console.error(`Failed to sync internal transfer to CALM for employee ${employeeId}`, err?.message || err);
    }
  }

  private async fireCompletionNotifications(request: any, employee: any) {
    const payrollMessage = `${employee.fullName} has moved to subdivision ${request.toSubdivisionCode}; payroll assignment may need review.`;

    await Promise.allSettled([
      this.appNotify.notifyRole(Role.PAYROLL_TEAM, {
        title: "Employee Transferred",
        message: payrollMessage,
        candidateId: employee.id,
        event: "INTERNAL_TRANSFER_COMPLETED",
        redirectUrl: "/payroll/employees",
      }),
      this.appNotify.notifyRole(Role.PAYROLL_HEAD, {
        title: "Employee Transferred",
        message: payrollMessage,
        candidateId: employee.id,
        event: "INTERNAL_TRANSFER_COMPLETED",
        redirectUrl: "/payroll/employees",
      }),
      this.appNotify.notifyEmployee(employee.id, {
        title: "Your Internal Transfer is Complete",
        message: "Your Internal Transfer Letter has been finalized and your transfer to the new division is now complete.",
        event: "OFFICIAL_LETTER_COMPLETED",
        redirectUrl: "/employee/official-letters",
      }),
      this.notify.notifyOnFinalApproval(employee.fullName, request.id, request.toSubdivisionCode),
      this.notify.notifyOldDivisionTransferCompleted(employee.fullName, request.id, request.fromSubdivisionCode),
    ]);

    if ((employee as any).isExpat) {
      const expatMessage = `${employee.fullName} (expatriate) has completed an internal transfer to subdivision ${request.toSubdivisionCode}.`;
      await Promise.allSettled([
        this.appNotify.notifyRole(Role.VISA_TEAM, {
          title: "Expatriate Employee Transferred",
          message: expatMessage,
          candidateId: employee.id,
          event: "INTERNAL_TRANSFER_COMPLETED",
          redirectUrl: "/visa-team/employees",
        }),
        this.appNotify.notifyRole(Role.VISA_TEAM_HEAD, {
          title: "Expatriate Employee Transferred",
          message: expatMessage,
          candidateId: employee.id,
          event: "INTERNAL_TRANSFER_COMPLETED",
          redirectUrl: "/visa-team/employees",
        }),
      ]);
    }
  }

  /* =====================================================
     GET — Listing methods
  ====================================================== */

  /**
   * Business rule: the current (old) division must not see new-division
   * details and vice versa during an in-flight transfer. `viewerUserId` is
   * required from every controller call site so this redaction can be
   * enforced; it is optional only for internal/system callers.
   *
   * HRBP and HRBP Head are exempt from this wall — they need full visibility
   * into both sides of a transfer regardless of which subdivision they're
   * assigned to. Only Division-ER / Division-Head style viewers get redacted.
   */
  async getById(transferRequestId: string, viewerUserId?: string) {
    const request = await this.repo.getTransferRequestById(transferRequestId);
    if (!request) throw new ErrorHandler("Transfer request not found", 404);
    if (!viewerUserId) return request;

    const viewer = await prisma.user.findUnique({ where: { id: viewerUserId }, select: { role: true } });
    const lobCodes = await this.getLobCodes(viewerUserId).catch(() => [] as string[]);
    const isFromSide = lobCodes.includes(request.fromSubdivisionCode);
    const isToSide = lobCodes.includes(request.toSubdivisionCode);
    const isPrivileged =
      viewer?.role === Role.SUPER_ADMIN ||
      viewer?.role === Role.HR_OPS ||
      viewer?.role === Role.HR_MANAGER ||
      viewer?.role === Role.HRBP ||
      viewer?.role === Role.HRBP_HEAD;

    if (!isFromSide && !isToSide && !isPrivileged) {
      throw new ErrorHandler("You do not have visibility into this transfer", 403);
    }

    // newDesignationId is a plain string field, not a Prisma relation — resolve
    // it here so the details page can show the requested title/department.
    const newDesignation = request.newDesignationId
      ? await this.repo.getDesignationById(request.newDesignationId)
      : null;

    // Attach a display name to each approval step. For completed steps,
    // actedByUser is the real actor. The still-pending HRBP Head step's
    // actedBy is only a placeholder (set to the initiator — see
    // createApprovalTransaction in initiateTransfer) until someone actually
    // acts, so resolve the actual assigned HRBP Head for that step instead.
    const pendingHrbpHeadTx = request.transactions.find(
      (t: any) => t.action === "PENDING" && t.role === "HRBP_HEAD",
    );
    const assignedHrbpHead = pendingHrbpHeadTx
      ? await this.repo.getSubdivisionHrbpHead(request.fromSubdivisionCode)
      : null;

    const transactions = request.transactions.map((t: any) => ({
      ...t,
      actorName:
        t.action === "PENDING" && t.role === "HRBP_HEAD"
          ? (assignedHrbpHead?.hrbpHead?.name ?? null)
          : (t.actedByUser?.name ?? null),
    }));

    const redacted = this.redactForViewer(
      { ...request, transactions, newDesignation },
      { isFromSide, isToSide, isPrivileged },
    );

    // Post-HRBP-Head lifecycle (letter generation -> final approval ->
    // move-out -> move-in -> activation) as a single ordered list, computed
    // from whatever the redacted request still exposes — so HRBP/HRBP Head
    // viewers see the full picture (who's acted, who's next) instead of just
    // the HRBP Head step, without this module ever needing a dedicated
    // transaction row for every one of those stages (only HRBP Head and
    // Final Approver get one — see hrbpHeadApprove/approveInternalTransferLetter).
    const historySteps = await this.buildHistorySteps(redacted, { isFromSide, isToSide, isPrivileged });

    return { ...redacted, historySteps };
  }

  /**
   * Single choke point for the confidentiality wall between the old and new
   * division. Any new field added to TransferRequest/TransferMoveOut/
   * TransferMoveIn that is side-specific must be added here too.
   */
  private redactForViewer(
    request: any,
    ctx: { isFromSide: boolean; isToSide: boolean; isPrivileged: boolean },
  ) {
    if (ctx.isPrivileged || (ctx.isFromSide && ctx.isToSide)) return request;

    const redacted: any = { ...request };

    if (ctx.isFromSide) {
      // Old-side viewer: no visibility into new-division / Move-In specifics.
      redacted.toSubdivisionCode = "NEW_DIVISION";
      redacted.newDesignationId = undefined;
      redacted.newDesignation = undefined;
      redacted.newBasicSalary = undefined;
      redacted.newGrade = undefined;
      redacted.moveIn = undefined;
    } else if (ctx.isToSide) {
      // New-side viewer: no visibility into old-division / Move-Out internals.
      redacted.fromSubdivisionCode = "PREVIOUS_DIVISION";
      redacted.reason = undefined;
      if (redacted.moveOut) {
        redacted.moveOut = { status: redacted.moveOut.status };
      }
    }

    return redacted;
  }

  /**
   * Builds the "what's happened / what's next" list for everything after the
   * HRBP Head step. Each stage only ever leaves a `stage` transition behind
   * (not a transactions row — see the module header comment on
   * hrbpHeadApprove), so this reconstructs the timeline from the plain
   * letterGeneratedBy/letterApprovedBy/moveOut/moveIn fields instead. Stops
   * as soon as it hits a step that hasn't happened yet or was rejected.
   */
  private async buildHistorySteps(
    request: any,
    ctx: { isFromSide: boolean; isToSide: boolean; isPrivileged: boolean },
  ) {
    type Step = {
      key: string;
      label: string;
      actorRole: string;
      actorName?: string | null;
      status: "APPROVED" | "REJECTED" | "PENDING" | "UPCOMING";
      actedAt?: string | Date | null;
      comment?: string | null;
    };
    const steps: Step[] = [];

    const hrbpHeadTx = (request.transactions ?? []).find(
      (t: any) => t.role === "HRBP_HEAD" && t.action !== "PENDING",
    );
    // Still pending (or rejected) at HRBP Head — nothing downstream exists yet.
    if (!hrbpHeadTx || hrbpHeadTx.action === "REJECTED") return steps;

    const settings = await this.repo.getLetterSettings();
    const approverRoleLabel = APPROVER_ROLE_LABELS[settings.approverRole] ?? settings.approverRole;

    const userIds = [
      request.letterGeneratedBy,
      request.letterApprovedBy,
      request.moveOut?.submittedBy,
      request.moveOut?.approvedBy,
      request.moveIn?.submittedBy,
    ].filter((id): id is string => !!id);
    const usersById = await this.repo.getUsersByIds([...new Set(userIds)]);

    if (request.stage === "AWAITING_LETTER_GENERATION") {
      steps.push({ key: "LETTER_GENERATION", label: "Letter Generation", actorRole: "HR Ops", status: "PENDING" });
      steps.push({ key: "FINAL_APPROVAL", label: "Final Approval & Signature", actorRole: approverRoleLabel, status: "UPCOMING" });
      return steps;
    }

    steps.push({
      key: "LETTER_GENERATION",
      label: "Letter Generation",
      actorRole: "HR Ops",
      actorName: usersById.get(request.letterGeneratedBy)?.name ?? null,
      status: "APPROVED",
      actedAt: request.letterGeneratedAt,
    });

    const finalTx = (request.transactions ?? []).find((t: any) => t.role === "FINAL_APPROVER");
    if (finalTx) {
      steps.push({
        key: "FINAL_APPROVAL",
        label: "Final Approval & Signature",
        actorRole: approverRoleLabel,
        actorName: finalTx.actedByUser?.name ?? null,
        status: finalTx.action,
        actedAt: finalTx.actedAt,
        comment: finalTx.comment ?? null,
      });
      if (finalTx.action !== "APPROVED") return steps;
    } else if (request.letterApprovedAt) {
      // Legacy rows approved before the FINAL_APPROVER transaction log existed.
      steps.push({
        key: "FINAL_APPROVAL",
        label: "Final Approval & Signature",
        actorRole: approverRoleLabel,
        actorName: usersById.get(request.letterApprovedBy)?.name ?? null,
        status: "APPROVED",
        actedAt: request.letterApprovedAt,
      });
    } else {
      steps.push({ key: "FINAL_APPROVAL", label: "Final Approval & Signature", actorRole: approverRoleLabel, status: "PENDING" });
      return steps;
    }

    const moveOut = request.moveOut;
    if (!moveOut) {
      steps.push({ key: "MOVE_OUT", label: "Move-Out Checklist", actorRole: "Current Division", status: "UPCOMING" });
      return steps;
    }
    // Branch on `status` rather than `submittedAt`/`submittedBy` — for a
    // to-side (new division) viewer, redactForViewer collapses moveOut down
    // to just { status }, so those detail fields won't exist even once the
    // checklist really has been submitted.
    const moveOutSubmitted = moveOut.status !== "PENDING_CHECKLIST";
    steps.push({
      key: "MOVE_OUT_SUBMITTED",
      label: "Move-Out Checklist Submitted",
      actorRole: "Current Division",
      actorName: usersById.get(moveOut.submittedBy)?.name ?? null,
      status: moveOutSubmitted ? "APPROVED" : "PENDING",
      actedAt: moveOut.submittedAt,
    });
    if (!moveOutSubmitted) return steps;

    if (moveOut.status === "REJECTED") {
      steps.push({
        key: "MOVE_OUT_APPROVAL",
        label: "Move-Out Approval",
        actorRole: "Division Head",
        actorName: usersById.get(moveOut.approvedBy)?.name ?? null,
        status: "REJECTED",
        actedAt: moveOut.approvedAt,
        comment: moveOut.approvalComment ?? null,
      });
      return steps;
    }
    if (moveOut.status !== "APPROVED") {
      steps.push({ key: "MOVE_OUT_APPROVAL", label: "Move-Out Approval", actorRole: "Division Head", status: "PENDING" });
      return steps;
    }
    steps.push({
      key: "MOVE_OUT_APPROVAL",
      label: "Move-Out Approval",
      actorRole: "Division Head",
      actorName: usersById.get(moveOut.approvedBy)?.name ?? null,
      status: "APPROVED",
      actedAt: moveOut.approvedAt,
      comment: moveOut.approvalComment ?? null,
    });

    const moveIn = request.moveIn;
    if (!moveIn) {
      // For an old-side (from-subdivision) viewer, redactForViewer strips
      // moveIn entirely regardless of its real state — Move-In carries the
      // new division's revised salary/grade/allowances, which is exactly
      // the cross-division confidentiality wall this module enforces. Don't
      // claim "UPCOMING" in that case; it may already be done, we just
      // can't say. Only assert UPCOMING when we're actually allowed to see
      // it and it's genuinely not started.
      if (!ctx.isFromSide || ctx.isPrivileged || ctx.isToSide) {
        steps.push({ key: "MOVE_IN", label: "Move-In", actorRole: "New Division HRBP", status: "UPCOMING" });
      }
      return steps;
    }
    if (moveIn.status === "PENDING") {
      steps.push({ key: "MOVE_IN", label: "Move-In", actorRole: "New Division HRBP", status: "PENDING" });
      return steps;
    }
    steps.push({
      key: "MOVE_IN_SUBMITTED",
      label: "Move-In Submitted",
      actorRole: "New Division HRBP",
      actorName: usersById.get(moveIn.submittedBy)?.name ?? null,
      status: "APPROVED",
      actedAt: moveIn.submittedAt,
    });

    if (moveIn.status !== "ACTIVATED") {
      steps.push({ key: "ACTIVATION", label: "Activation", actorRole: "System", status: "PENDING" });
      return steps;
    }
    steps.push({
      key: "ACTIVATION",
      label: "Transfer Activated",
      actorRole: "System",
      status: "APPROVED",
      actedAt: request.transferDate ?? request.updatedAt,
    });

    return steps;
  }

  async getPendingForHrbpHead(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getPendingForHrbpHead(lobCodes);
  }

  async getAllForFrom(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getAllBySubdivision(lobCodes, "fromSubdivisionCode");
  }

  async getHrbpHeadHistory(userId: string) {
    const lobCodes = await this.getLobCodes(userId);
    return this.repo.getHrbpHeadHistory(lobCodes);
  }
}
