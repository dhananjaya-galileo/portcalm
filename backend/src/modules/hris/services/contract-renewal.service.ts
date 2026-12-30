import * as path from "path";
import * as os from "os";
import { writeFileSync, existsSync, unlinkSync } from "fs";
import { randomUUID } from "crypto";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { UserSignService } from "../../user/services/userSign.service";
import { buildDateParts, formatSalary, salaryInWords, probationLabel, formatShift, periodLabel } from "../../../utils/date";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { ContractRenewalRepository } from "../repository/contract-renewal.repository";
import { splitAddress, formatDepartmentName, capitalizeWords } from "../../../utils/stringFormat.util";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const APPROVER_ROLE_LABELS: Record<string, string> = {
  GM: "General Manager",
  GENERAL_HR_MANAGER: "General HR Manager",
  SENIOR_MANAGER_HR: "Senior Manager Human Resources",
  CEO: "Chief Executive Officer",
  COO: "Chief Operating Officer",
};

export class ContractRenewalService {
  private s3Service = new S3Service();
  private appNotificationService = new AppNotificationService();
  private userSignService = new UserSignService();
  private repo = new ContractRenewalRepository();

  async getPendingRenewals(opts?: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    if (opts && (opts.page != null || opts.limit != null || opts.search)) {
      return this.repo.getPendingPaginated({
        page: opts.page ?? 1,
        limit: opts.limit ?? 10,
        search: opts.search,
      });
    }
    const data = await this.repo.getPending();
    return { data, pagination: null };
  }

  async generateRenewalDocument(
    reviewId: string,
    data?: {
      joiningDate?: string;
      commencementDate?: string;
      contractEndDate?: string;
      basicSalary?: number;
      probationPeriod?: number; // months
      shiftTime?: string;
      workLocation?: string;
    }
  ) {
    const review = await this.repo.findByReviewId(reviewId);
    if (!review) throw new ErrorHandler("Review not found or incomplete", 404);

    const employee = review.employee;
    const evalData = (review.evaluationData as any) || {};
    const outcome = evalData.outcome || {};

    // 1. Determine Commencement Date:
    // Priority: data.commencementDate > review.effectiveDate > (employee.contractEndDate + 1) > today
    let joiningDate: string;
    if (employee.joiningDate) {
      joiningDate = new Date(employee.joiningDate).toISOString();
    } else if (review.effectiveDate) {
      joiningDate = review.effectiveDate.toISOString();
    } else if (employee.contractEndDate) {
      const nextDay = new Date(employee.contractEndDate);
      nextDay.setDate(nextDay.getDate() + 1);
      joiningDate = nextDay.toISOString();
    } else {
      joiningDate = new Date().toISOString();
    }

    // 2. Determine Contract End Date:
    // Priority: data.contractEndDate > calculation based on contractPeriod (years)
    let contractEndDate = data?.contractEndDate;
    if (!contractEndDate) {
      if (employee.contractEndDate) {
        contractEndDate = new Date(employee.contractEndDate).toISOString();
      } else {
        const periodYears = outcome.contractPeriod || 1;
        const end = new Date(joiningDate);
        end.setFullYear(end.getFullYear() + periodYears);
        end.setDate(end.getDate() - 1);
        contractEndDate = end.toISOString();
      }
    }

    // 3. Inherit other values
    const finalSalary = data?.basicSalary || (Number(employee.basicSalary) + (Number(review.salaryIncrementAmount) || 0));
    const finalShiftTime = data?.shiftTime || (employee as any).shiftTime || "—";
    const finalWorkLocation = data?.workLocation || (employee as any).workLocation || "—";
    const finalProbationPeriod = data?.probationPeriod || 0;

    const resolvedData = {
      joiningDate,
      contractEndDate,
      basicSalary: finalSalary,
      probationPeriod: finalProbationPeriod,
      shiftTime: finalShiftTime,
      workLocation: finalWorkLocation,
    };

    const templatePath = path.resolve(
      __dirname,
      "../templates/Local_General_Contract.docx"
    );

    const jdParts = buildDateParts(new Date(resolvedData.joiningDate));
    const cedParts = buildDateParts(new Date(resolvedData.contractEndDate));

    let salutationName = "Sir/Madam";
    if (employee.gender === "MALE") salutationName = "Sir";
    else if (employee.gender === "FEMALE") salutationName = "Madam";

    const division = await this.repo.findDivisionByProductCode(employee.divisionCode as string);
    const divisionName = division?.companyName || formatDepartmentName(employee.department?.name) || "—";

    const designation = review.recommendedDesignation || employee.designation;

    const fields = {
      jd: jdParts.day,
      jd_suffix: jdParts.suffix,
      jd_my: jdParts.monthyear,
      full_name: capitalizeWords(employee.fullName),
      address: splitAddress(employee.permanentAddress || ""),
      salutation: salutationName,
      designation: designation?.title || "—",
      position: designation?.title || "—",
      main_division: divisionName,
      period: periodLabel(resolvedData.joiningDate, resolvedData.contractEndDate),
      ced: cedParts.day,
      ced_suffix: cedParts.suffix,
      ced_my: cedParts.monthyear,
      salary: formatSalary(finalSalary),
      salary_in_words: salaryInWords(finalSalary.toString()),
      probation_period: probationLabel(resolvedData.probationPeriod),
      working_hr: resolvedData.shiftTime ? [formatShift(resolvedData.shiftTime)] : [],
      work_location: resolvedData.workLocation,
      "%sign": "<%%sign%>",
      sign_name: "<%sign_name%>",
      approver_role_title: "<%approver_role_title%>",
    };

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, fields);

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      employee.id,
      DOCUMENT_TYPES.PERFORMANCE_RENEWAL,
      undefined,
      "docx"
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });



    await this.repo.updateEvaluationData(reviewId, {
      contractRenewalDocKey: s3Key,
      contractRenewalData: resolvedData,
      contractRenewalStatus: "PENDING_GM_APPROVAL",
    });

    const gms = await this.repo.findActiveGMs();

    for (const gm of gms) {
      await this.appNotificationService.notifyUserById(gm.id, {
        title: "Contract Renewal Pending Approval",
        message: `Contract renewal document for ${employee.fullName} is pending your approval.`,
        event: "CONTRACT_RENEWAL_APPROVAL",
        redirectUrl: `/executive/`,
      });
    }

    return { success: true, s3Key };
  }

  async getRenewalDocumentPdf(reviewId: string) {
    const review = await this.repo.findByReviewId(reviewId);
    const evalData = (review?.evaluationData as any) || {};
    const fileKey = evalData.contractRenewalDocKey;
    if (!fileKey) throw new ErrorHandler("Document not generated yet", 400);

    return this.s3Service.getFileStreamByPath(fileKey);
  }

  async approveRenewalDocument(
    reviewId: string,
    approvedBy: { id: string; name: string },
    signatureFile?: Express.Multer.File,
    approverRole?: string,
  ) {
    const review = await this.repo.findByReviewId(reviewId);
    if (!review) throw new ErrorHandler("Review not found", 404);

    const evalData = (review.evaluationData as any) || {};
    const docFileKey = evalData.contractRenewalDocKey;
    if (!docFileKey) throw new ErrorHandler("Renewal document not generated yet", 400);

    const employee = review.employee;
    const approverName = approvedBy.name || "";

    path.resolve(
      __dirname,
      "../templates/Local_General_Contract.docx"
    );

    const jdParts = buildDateParts(new Date(evalData.contractRenewalData?.commencementDate || employee.commencementDate));
    const cedRaw = new Date(evalData.contractRenewalData?.contractEndDate || employee.contractEndDate);
    const cedParts = buildDateParts(cedRaw);

    let salutationName = "Sir/Madam";
    if (employee.gender === "MALE") salutationName = "Sir";
    else if (employee.gender === "FEMALE") salutationName = "Madam";

    const division = await this.repo.findDivisionByProductCode(employee.divisionCode as string);
    const divisionName = division?.companyName || formatDepartmentName(employee.department?.name) || "—";

    const finalSalary = evalData.contractRenewalData?.basicSalary || Number(employee.basicSalary);

    const fields = {
      jd: jdParts.day,
      jd_suffix: jdParts.suffix,
      jd_my: jdParts.monthyear,
      full_name: capitalizeWords(employee.fullName),
      address: splitAddress(employee.permanentAddress || ""),
      salutation: salutationName,
      designation: review.recommendedDesignation?.title || employee.designation?.title || "—",
      position: review.recommendedDesignation?.title || employee.designation?.title || "—",
      main_division: divisionName,
      period: periodLabel(evalData.contractRenewalData?.commencementDate || employee.commencementDate, evalData.contractRenewalData?.contractEndDate || employee.contractEndDate),
      ced: cedParts.day,
      ced_suffix: cedParts.suffix,
      ced_my: cedParts.monthyear,
      salary: formatSalary(finalSalary),
      salary_in_words: salaryInWords(finalSalary.toString()),
      probation_period: probationLabel(evalData.contractRenewalData?.probationPeriod || 0),
      working_hr: (evalData.contractRenewalData?.shiftTime || (employee as any).shiftTime) ? [formatShift(evalData.contractRenewalData?.shiftTime || (employee as any).shiftTime)] : [],
      work_location: evalData.contractRenewalData?.workLocation || (employee as any).workLocation || "—",
      sign_name: approverName,
      "-sign_name": approverName,
      gm_name: approverName,
      "-gm_name": approverName,
      general_manager_name: approverName,
      "-general_manager_name": approverName,
      approver_role_title: APPROVER_ROLE_LABELS[approverRole ?? "GM"] ?? "General Manager",
    };

    let signatureTempPath: string = "";
    let tempDocxPath: string = "";
    if (signatureFile) {
      await this.userSignService.uploadSign(approvedBy.id, signatureFile);
    }

    const signBuffer = await this.userSignService.getUserSignBuffer(approvedBy.id);
    if (!signBuffer) {
      throw new ErrorHandler(
        "No signature found for GM. Please upload your signature in Profile first, or upload a signature file."
      , 400);
    }

    signatureTempPath = path.join(
      os.tmpdir(),
      `renewal_sign_${approvedBy.id}_${randomUUID()}.png`,
    );
    writeFileSync(signatureTempPath, signBuffer);

    try {
      // Fetch the generated DOCX from S3
      const { buffer: docxFileBuffer } = await this.s3Service.getFileByKey(docFileKey);
      tempDocxPath = path.join(os.tmpdir(), `renewal_doc_${randomUUID()}.docx`);
      writeFileSync(tempDocxPath, docxFileBuffer);

      const docxBuffer = DocumentService.generateDocxWithSignature(
        tempDocxPath,
        fields as Record<string, any>,
        {
          sign: signatureTempPath,
          gm_sign: signatureTempPath,
          general_manager_sign: signatureTempPath,
        }
      );

      // Overwrite the existing DOCX with the signed one
      await this.s3Service.uploadFile({
        key: docFileKey,
        body: docxBuffer,
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      // Update the record in EmployeeDocument
      await this.repo.upsertEmployeeDocument(docFileKey, {
        employeeId: employee.id,
        documentType: DOCUMENT_TYPES.PERFORMANCE_RENEWAL,
        fileName: `RENEWAL_${employee.fullName}_SIGNED.docx`,
        fileSize: docxBuffer.length,
        isApproved: true,
      });

      await this.repo.updateEvaluationData(reviewId, {
        contractRenewalStatus: "APPROVED",
        isApprovedByGm: true,
        approvedByGmId: approvedBy.id,
        approvedByGmAt: new Date(),
      });

      // Re-fetch review to get the most up-to-date evaluationData
      const latestReview = await this.repo.findByReviewId(reviewId);
      if (!latestReview) throw new ErrorHandler("Latest review data not found", 404);

      const latestEvalData = (latestReview?.evaluationData as any) || {};
      const renewalData = latestEvalData.contractRenewalData || {};

      const renewalAction = latestEvalData.outcome?.contractAction;
      if (renewalAction === "TERMINATE" || renewalAction === "DISCONTINUE") {
        const discontinuationService = new (require("./discontinuation.service").DiscontinuationService)();
        await discontinuationService.initiateDiscontinuation(reviewId, new Date(), "Contract termination recommended by supervisor");
      } else if (renewalData.contractEndDate) {
        console.log(`Updating employee ${latestReview.employeeId} with new contract end date: ${renewalData.contractEndDate}`);
        await this.repo.updateEmployee(latestReview.employeeId, {
          contractEndDate: new Date(renewalData.contractEndDate),
          commencementDate: renewalData.commencementDate ? new Date(renewalData.commencementDate) : undefined,
          basicSalary: renewalData.basicSalary ? String(renewalData.basicSalary) : undefined,
          probationPeriod: renewalData.probationPeriod ? String(renewalData.probationPeriod) : (latestReview.employee.probationPeriod || undefined),
          shiftTime: renewalData.shiftTime || undefined,
          workLocation: renewalData.workLocation || undefined,
        });
      }

      return { success: true, s3Key: docFileKey };
    } finally {
      if (existsSync(signatureTempPath)) unlinkSync(signatureTempPath);
      if (tempDocxPath && existsSync(tempDocxPath)) unlinkSync(tempDocxPath);
    }
  }
}