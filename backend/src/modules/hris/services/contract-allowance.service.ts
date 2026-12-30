import * as path from "path";
import * as os from "os";
import { writeFileSync, existsSync, unlinkSync } from "fs";
import { randomUUID } from "crypto";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { UserRepository } from "../../user/repositories/user.repository";
import { UserSignService } from "../../user/services/userSign.service";
import { buildDateParts, salaryInWords, formatSalary } from "../../../utils/date";
import { splitAddress, formatDepartmentName } from "../../../utils/stringFormat.util";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { DivisionHeadApprovalService } from "./division-head-approval.service";
import { Role } from "../../../config/roles";
import { ContractAllowanceRepository } from "../repository/contract-allowance.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const APPROVER_ROLE_LABELS: Record<string, string> = {
  GM: "General Manager",
  GENERAL_HR_MANAGER: "General HR Manager",
  SENIOR_MANAGER_HR: "Senior Manager Human Resources",
  CEO: "Chief Executive Officer",
  COO: "Chief Operating Officer",
};

export class ContractAllowanceService {
  private s3Service = new S3Service();
  private appNotificationService = new AppNotificationService();
  private userRepo = new UserRepository();
  private userSignService = new UserSignService();
  private divisionHeadApprovalService = new DivisionHeadApprovalService();
  private contractAllowanceRepository = new ContractAllowanceRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();

  /**
   * Fetch approved contract renewals that either have no allowance letter or are pending GM approval.
   */
  async getPendingAllowanceLetters(params?: {
    page?: number;
    limit?: number;
    search?: string;
    hasAllowanceLetter?: boolean;
  }) {
    const page = params?.page ? parseInt(params.page as any) : undefined;
    const limit = params?.limit ? parseInt(params.limit as any) : undefined;
    const search = params?.search;
    const hasAllowanceLetter = params?.hasAllowanceLetter;

    const where: any = {
      type: "CONTRACT_RENEWAL",
      status: "APPROVED_BY_DIVISION",
      OR: [
        {
          contractRenewals: {
            some: {
              recommendedAction: {
                in: ["RENEW", "RENEW_WITH_CHANGES", "EXTEND"],
              },
            },
          },
        },
        {
          contractRenewals: { none: {} },
        },
      ],
      employee: { isDeleted: false },
    };

    if (hasAllowanceLetter === true) {
      where.allowanceLetter = { isNot: null };
    } else if (hasAllowanceLetter === false) {
      where.allowanceLetter = null;
    }

    if (search) {
      where.employee = {
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeNo: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
        ],
      };
    }

    const include = {
      employee: {
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          fullName: true,
          isExpat: true,
          designation: { select: { title: true, level: true } },
          department: { select: { name: true } },
          permanentAddress: true,
          residentialAddress: true,
          gender: true,
        },
      },
      allowanceLetter: true,
    };

    if (page && limit) {
      const skip = (page - 1) * limit;
      const [data, total] = await Promise.all([
        this.contractAllowanceRepository.findPendingAllowanceLetters({
          where,
          orderBy: { createdAt: "desc" },
          include,
          skip,
          take: limit,
        }),
        this.contractAllowanceRepository.countPendingAllowanceLetters(where),
      ]);

      return {
        data,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    const reviews = await this.contractAllowanceRepository.findPendingAllowanceLetters({
      where,
      orderBy: { createdAt: "desc" },
      include,
    });

    return reviews;
  }

  /**
   * Generate allowance letter pdf, save to S3, create ContractAllowanceLetter record, and notify GM.
   */
  async generateAllowanceLetter(
    reviewId: string,
    data: {
      date: string;
      fullName: string;
      addressLine1: string;
      employeeId: string;
      salutationName: string;
      allowanceType: string;
      allowanceAmount: number;
      effectiveDate: string;
    },
  ) {
    const review = await this.contractAllowanceRepository.findReviewById(reviewId);

    if (!review) throw new ErrorHandler("Review not found", 404);
    if (!review.employeeId) throw new ErrorHandler("Employee not found on review", 404);

    // If promotion is recommended, fetch the new designation details
    let recommendedDesignation = null;
    if (review.isPromotionRecommended && review.recommendedDesignationId) {
      recommendedDesignation = await this.contractAllowanceRepository.findDesignationById(review.recommendedDesignationId);
    }

    const templatePath = path.resolve(
      __dirname,
      "../templates/Confirmation_Of_Allowance_Entitlement.docx",
    );

    const fields = this.buildAllowanceLetterFields(
      {
        allowanceType: data.allowanceType,
        allowanceAmount: data.allowanceAmount,
        effectiveDate: data.effectiveDate
          ? new Date(data.effectiveDate)
          : (review.effectiveDate ?? new Date()),
      },
      review.employee,
      recommendedDesignation,
    );

    // Step 1: Generate DOCX with deferred GM placeholders (same pattern as confirmation service)
    // The GM name/sign will be embedded at approval time via generatePdfWithSignature.
    // At view time, S3Service.getFileStreamByPath() auto-converts .docx → PDF via LibreOffice.
    const docxBuffer = DocumentService.generateDocxWithSignature(
      templatePath,
      fields,
      undefined,
      ["general_manager_sign", "approver_sign"],
    );

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      review.employeeId,
      DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
      undefined,
      "docx",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    // Create or update Allowance Letter record
    const allowanceLetter = await this.contractAllowanceRepository.upsertAllowanceLetter({
      reviewId,
      employeeId: review.employeeId,
      allowanceType: data.allowanceType,
      allowanceAmount: data.allowanceAmount,
      effectiveDate: data.effectiveDate
        ? new Date(data.effectiveDate)
        : (review.effectiveDate ?? new Date()),
      documentFileKey: s3Key,
    });

    // Sync to EmployeeAllowance table
    const existingAllowance = await this.contractAllowanceRepository.findEmployeeAllowance(review.employeeId, data.allowanceType);

    if (existingAllowance) {
      await this.contractAllowanceRepository.updateEmployeeAllowance(existingAllowance.id, data.allowanceAmount.toString());
    } else {
      await this.contractAllowanceRepository.createEmployeeAllowance({
        employeeId: review.employeeId,
        allowanceType: data.allowanceType,
        amount: data.allowanceAmount.toString(),
      });
    }

    // Notify GM
    const gms = await this.contractAllowanceRepository.findGms();

    for (const gm of gms) {
      await this.appNotificationService.notifyUserById(gm.id, {
        title: "Allowance Letter Pending Approval",
        message: `Allowance letter generated for ${data.fullName} is pending your approval.`,
        event: "ALLOWANCE_LETTER_APPROVAL",
        redirectUrl: `/executive/`,
      });
    }

    // 📊 Broadcast stats update for HR Ops sidebar counts
    try {
      const stats = await this.divisionHeadApprovalService.getSidebarStats();
      emitSidebarStatsUpdate(
        [Role.HR_MANAGER, Role.HR_OPS, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER],
        stats
      );
    } catch (err) {
      console.error("Failed to broadcast sidebar stats after allowance generation:", err);
    }

    return allowanceLetter;
  }

  async generateAllowanceLetterForOnboarding(
    employeeId: string,
    data: {
      allowanceType: string;
      allowanceAmount: number;
      effectiveDate?: string;
    },
  ) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      include: { designation: true },
    });

    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const templatePath = path.resolve(
      __dirname,
      "../templates/Confirmation_Of_Allowance_Entitlement.docx",
    );

    const fields = this.buildAllowanceLetterFields(
      {
        allowanceType: data.allowanceType,
        allowanceAmount: data.allowanceAmount,
        effectiveDate: data.effectiveDate
          ? new Date(data.effectiveDate)
          : new Date(),
      },
      employee,
      null,
    );

    const docxBuffer = DocumentService.generateDocxWithSignature(
      templatePath,
      fields,
      undefined,
      ["general_manager_sign", "approver_sign"],
    );

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      employeeId,
      DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
      undefined,
      "docx",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
      documentType: DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
      fileName: DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
      fileKey: s3Key,
      fileSize: docxBuffer.length,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      isApproved: false,
    });

    try {
      const stats = await this.divisionHeadApprovalService.getSidebarStats();
      emitSidebarStatsUpdate(
        [Role.HR_MANAGER, Role.HR_OPS, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER],
        stats,
      );
    } catch (err) {
      console.error("Failed to broadcast sidebar stats:", err);
    }

    return { s3Key, employeeId };
  }

  /**
   * Get pre-signed URL for the allowance document
   */
  async getAllowanceDocumentUrl(reviewId: string, expiresIn = 300) {
    const letter = await this.contractAllowanceRepository.findAllowanceLetterByReviewId(reviewId);

    const fileKey = letter?.signedDocumentFileKey ?? letter?.documentFileKey;
    if (!fileKey) return null;
    return this.s3Service.getSignedDownloadUrl(fileKey, expiresIn);
  }

  /**
   * Return the allowance letter as a PDF Buffer for viewing.
   */
  async getAllowanceDocumentPdf(reviewId: string) {
    const letter = await this.contractAllowanceRepository.findAllowanceLetterByReviewId(reviewId);
    if (!letter) throw new ErrorHandler("Document not generated yet", 400);

    const fileKey = letter.signedDocumentFileKey ?? letter.documentFileKey;
    if (!fileKey) throw new ErrorHandler("Document key missing", 400);

    // Stream the file — S3Service auto-converts .docx → PDF via LibreOffice if needed
    return this.s3Service.getFileStreamByPath(fileKey);
  }

  /**
   * GM approves the allowance letter.
   * Signature is fetched from the GM's UserDocument (S3) via UserSignService — same pattern as
   * ConfirmationService.approveSalaryIncrementLetter. If a new signature file is uploaded it is
   * saved via UserSignService before being used.
   */
  async approveAllowanceLetter(
    reviewId: string,
    approvedBy: { id: string; name: string },
    signatureFile?: Express.Multer.File,
    approverRole?: string,
  ) {
    const letter = await this.contractAllowanceRepository.findAllowanceLetterDetail(reviewId);

    if (!letter || !letter.documentFileKey)
      throw new ErrorHandler("Allowance letter not found or not yet generated", 404);

    // Resolve recommended designation if any
    let recommendedDesignation = null;
    if (letter.review.isPromotionRecommended && letter.review.recommendedDesignationId) {
      recommendedDesignation = await this.contractAllowanceRepository.findDesignationById(letter.review.recommendedDesignationId);
    }

    // ----------------------------------------------------------------
    // Resolve signature buffer (upload new → UserSignService, or fetch existing)
    // ----------------------------------------------------------------
    let signatureTempPath: string;

    if (signatureFile) {
      // Persist the new signature so it is available for future approvals (same as profile sign)
      await this.userSignService.uploadSign(approvedBy.id, signatureFile);
    }

    // Always read from UserDocument so behaviour is identical to ConfirmationService
    const signBuffer = await this.userSignService.getUserSignBuffer(approvedBy.id);
    if (!signBuffer) {
      throw new ErrorHandler(
        "No signature found for GM. Please upload your signature in Profile first, or upload a signature file.",
       400);
    }

    signatureTempPath = path.join(
      os.tmpdir(),
      `allowance_sign_${approvedBy.id}_${randomUUID()}.png`,
    );
    writeFileSync(signatureTempPath, signBuffer);

    try {
      const templatePath = path.resolve(
        __dirname,
        "../templates/Confirmation_Of_Allowance_Entitlement.docx",
      );

      // Re-build all fields from the original template
      const fields = this.buildAllowanceLetterFields(letter, letter.employee, recommendedDesignation);

      // Signer info — overwrite deferred placeholder fields with the real approver details
      const approverName = approvedBy.name || "";
      fields.general_manager_name = approverName;
      (fields as any)["-general_manager_name"] = approverName;
      (fields as any).sr_manager_name = approverName;
      (fields as any)["-sr_manager_name"] = approverName;
      (fields as any).hr_manager_name = approverName;
      (fields as any).ceo_name = approverName;
      (fields as any)["-ceo_name"] = approverName;
      (fields as any).hr_manager_sign_name = approverName;
      (fields as any).approver_role_title = APPROVER_ROLE_LABELS[approverRole ?? "GM"] ?? "General Manager";
      (fields as any).signature_role = APPROVER_ROLE_LABELS[approverRole ?? "GM"] ?? "General Manager";
      (fields as any).sign_name = approverName;

      // Generate signed DOCX (not PDF) — LibreOffice converts to PDF at view time
      const signedDocxBuffer = DocumentService.generateDocxWithSignature(
        templatePath,
        fields,
        {
          general_manager_sign: signatureTempPath,
          sr_manager_sign: signatureTempPath,
          hr_manager_sign: signatureTempPath,
          ceo_sign: signatureTempPath,
          approver_sign: signatureTempPath,
        },
      );

      // Overwrite the SAME S3 key — no new key needed, same as confirmation service pattern
      const signedKey = letter.documentFileKey;

      await this.s3Service.uploadFile({
        key: signedKey,
        body: signedDocxBuffer,
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      // Mark letter as approved — signedDocumentFileKey = same as documentFileKey
      const approvedLetter = await this.contractAllowanceRepository.updateAllowanceLetter(reviewId, {
        isApprovedByGm: true,
        approvedByGmId: approvedBy.id,
        approvedByGmAt: new Date(),
        signedDocumentFileKey: signedKey,
      });

      // Sync to EmployeeDocument table so it appears in the Document Center
      await this.employeeMasterDataRepository.addEmployeeDocument(letter.employeeId, {
        documentType: DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
        fileName: `Confirmation Of Allowance Entitlement Letter (Signed).docx`,
        fileKey: signedKey,
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        isApproved: true,
        notes: "Final signed and approved allowance entitlement letter.",
      });

      return approvedLetter;
    } finally {
      if (existsSync(signatureTempPath)) unlinkSync(signatureTempPath);
    }
  }

  private buildAllowanceLetterFields(
    letter: {
      allowanceType: string;
      allowanceAmount: number;
      effectiveDate: Date;
    },
    employee: any,
    recommendedDesignation: any = null,
  ) {
    const formatLevel = (l: string | null) => {
      if (!l) return "";
      const val = String(l).toUpperCase();
      if (val === "ENTRY_MID" || val === "MIDLEVEL") return "Entry Mid";
      if (val === "JUNIOR") return "Junior";
      if (val === "SENIOR") return "Senior";
      return val.charAt(0) + val.slice(1).toLowerCase();
    };

    const effectiveDateParts = buildDateParts(letter.effectiveDate);
    const todayParts = buildDateParts(new Date());

    // Salutation and name logic
    const salutationPrefix = employee?.gender === "FEMALE" ? "Ms." : "Mr.";
    const fullName = (employee?.fullName || "").trim();
    const nameParts = fullName.split(/\s+/);
    const lastName = nameParts[nameParts.length - 1] ?? "";

    const finalDesignation = recommendedDesignation || employee?.designation;

    return {
      date: todayParts.day,
      date_suffix: todayParts.suffix,
      date_end: todayParts.monthyear,
      full_name: fullName || "—",
      employee_full_name: fullName || "—",
      address_line_1:
        employee?.permanentAddress || employee?.residentialAddress || "—",
      employee_address: splitAddress(
        employee?.permanentAddress || employee?.residentialAddress || "",
      ),
      employee_id: employee?.employeeNo || "—",
      employee_no: employee?.employeeNo || "—",
      salutation_name: `${salutationPrefix} ${lastName}`,
      salutation: `${salutationPrefix} ${lastName}`,
      allowance_type: letter.allowanceType,
      allowance_amount: formatSalary(letter.allowanceAmount),
      effective_date: effectiveDateParts.day,
      effective_date_suffix: effectiveDateParts.suffix,
      effective_date_end: effectiveDateParts.monthyear,
      designation: finalDesignation
        ? `${formatLevel(finalDesignation.level)} ${finalDesignation.title
          }`.trim()
        : "—",
      employee_designation: finalDesignation
        ? `${formatLevel(finalDesignation.level)} ${finalDesignation.title
          }`.trim()
        : "—",
      designation_title: finalDesignation?.title || "—",
      employee_department: formatDepartmentName(employee?.department?.name) || "—",
      allowance_amount_in_words: salaryInWords(letter.allowanceAmount),
      // Deferred approver fields — filled at signing time via generatePdfWithSignature
      // (same deferred pattern as confirmation service)
      general_manager_name: "<%general_manager_name%>",
      "-general_manager_name": "<%-general_manager_name%>",
      sr_manager_name: "<%sr_manager_name%>",
      hr_manager_name: "<%hr_manager_name%>",
      ceo_name: "<%ceo_name%>",
      hr_manager_sign_name: "<%hr_manager_sign_name%>",
      approver_role_title: "",
      // Kept as tags so the signing step can fill the signer's name and role
      signature_role: "<%signature_role%>",
      sign_name: "<%sign_name%>",
      // NOTE: general_manager_sign and approver_sign are preserved as image tags via generateDocxWithSignature
    };
  }
}