import * as path from "path";
import * as os from "os";
import { writeFileSync, existsSync, unlinkSync, readFileSync } from "fs";
import { randomUUID } from "crypto";
import { EmploymentStatus } from "../../../../prisma/generated/prisma/enums";
import {
  DOCUMENT_TYPES,
  DocumentType,
} from "../../../config/documentTypes.config";
import { S3Service } from "../../../services/s3.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { UserRepository } from "../../user/repositories/user.repository";
import { DocumentService } from "../../templateEngine/services/document.service";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { ConfirmationRepository } from "../repository/confirmation.repository";
import { UserSignService } from "../../user/services/userSign.service";
import {
  salaryInWords,
  formatSalary,
  buildDateParts,
  computePayrollDates,
} from "../../../utils/date";
import { prisma } from "../../../lib/prisma";
import { splitAddress, splitAddressWithFullStop, formatDepartmentName } from "../../../utils/stringFormat.util";
import { toWords } from "number-to-words";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const APPROVER_ROLE_LABELS: Record<string, string> = {
  GM: "General Manager",
  GENERAL_HR_MANAGER: "General HR Manager",
  SENIOR_MANAGER_HR: "Senior Manager Human Resources",
  CEO: "Chief Executive Officer",
  COO: "Chief Operating Officer",
};

export class ConfirmationService {
  private repo = new ConfirmationRepository();
  private appNotificationService = new AppNotificationService();
  private userRepo = new UserRepository();
  private s3Service = new S3Service();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private userSignService = new UserSignService();

  /**
   * Aligns an effective date to the startDate of the employee's subdivision payroll cycle.
   */
  private async resolvePayrollCycleEffectiveDate(
    targetDate: Date,
    subdivisionCode?: string | null,
  ): Promise<Date> {
    const subDivision = subdivisionCode
      ? await prisma.subDivisions.findFirst({
          where: { lobCode: subdivisionCode },
          select: { cycleStartDay: true, cycleEndDay: true },
        })
      : null;

    const month = targetDate.getMonth() + 1;
    const year = targetDate.getFullYear();
    const { startDate, endDate } = computePayrollDates(
      month,
      year,
      subDivision?.cycleStartDay,
      subDivision?.cycleEndDay,
    );

    const targetUtc = Date.UTC(year, month - 1, targetDate.getDate());
    if (targetUtc > endDate.getTime()) {
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      return computePayrollDates(
        nextMonth,
        nextYear,
        subDivision?.cycleStartDay,
        subDivision?.cycleEndDay,
      ).startDate;
    }

    return startDate;
  }

  async pushToConfirmation(
    reviewId: string,
    supervisorId: string,
    body: {
      comment?: string;
      salaryIncrement?: boolean;
      promotion?: boolean;
      autoApprove?: boolean;
    },
  ) {
    const review = await this.repo.findPerformanceReviewById(reviewId);

    if (!review) throw new ErrorHandler("Review not found", 404);

    if (!review.isDivisionApproved)
      throw new ErrorHandler("Review not approved by division", 400);

    const employee = await this.repo.findEmployeeById(review.employeeId);

    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const existingConfirmation = await this.repo.findExistingConfirmation(employee.id, review.id);

    if (existingConfirmation) {
      throw new ErrorHandler(
        `Employee already has a ${existingConfirmation.recommendedStatus.toLowerCase()} confirmation request for this review`,
       409);
    }

    // 🔒 PIP BLOCK: Prevent increments and promotions if in ACTIVE/EXTENDED PIP
    const activePip = await this.repo.findActivePipByEmployeeId(employee.id);
    if (activePip && (body.salaryIncrement || body.promotion || review.isSalaryAdjustmentRecommended || review.isPromotionRecommended)) {
      throw new ErrorHandler(
        "This employee is currently on an active Performance Improvement Plan (PIP). Promotions and salary increments are blocked until the PIP is successfully closed."
      , 400);
    }

    if (review.type !== "ADHOC") {
      if (!employee.commencementDate || !employee.probationPeriod) {
        throw new ErrorHandler("Employee probation data is incomplete", 400);
      }

      const probationEndDate = new Date(employee.commencementDate);
      probationEndDate.setDate(
        probationEndDate.getDate() + Number(employee.probationPeriod),
      );

      if (new Date() < probationEndDate) {
        throw new ErrorHandler(
          `Probation not completed. Ends on ${probationEndDate.toDateString()}`,
         400);
      }
    }

    const outcomeProbationStatus = (review.evaluationData as any)?.outcome?.probationStatus;

    if (outcomeProbationStatus === "NOT_CONFIRMED" || outcomeProbationStatus === "DISCONTINUED") {
      await this.repo.updateEmployeeStatus(employee.id, EmploymentStatus.DISCONTINUED);

      const jsonEffectiveDate = (review.evaluationData as any)?.outcome?.effectiveDate;
      const lwdStr = review.effectiveDate || jsonEffectiveDate;
      const lwd = lwdStr ? new Date(lwdStr) : new Date();

      const discontinuationService = new (require("./discontinuation.service").DiscontinuationService)();
      const discontinuation = await discontinuationService.initiateDiscontinuation(
        review.id,
        lwd,
        body.comment || "Probation not confirmed by Supervisor"
      );

      const empData = await this.repo.findEmployeeById(employee.id);

      await this.appNotificationService.notifyRole("HR_OPS", {
        title: "New Employee Discontinuation",
        message: `Probation for ${empData?.fullName || "Employee"} was not confirmed. Please process exit checklist.`,
        candidateId: employee.id,
        event: "DISCONTINUATION_INITIATED",
        redirectUrl: `/hr-ops/discontinuations`,
        divisionCode: employee.divisionCode,
      });

      await this.appNotificationService.notifyRole("HRBP", {
        title: "Discontinuation Initiated",
        message: `Probation for ${empData?.fullName || "Employee"} was not confirmed. Exit formalities have begun.`,
        candidateId: employee.id,
        event: "DISCONTINUATION_INITIATED",
        divisionCode: employee.divisionCode,
      });

      await this.appNotificationService.notifyRole("PAYROLL_TEAM", {
        title: "Discontinuation Initiated",
        message: `Probation for ${empData?.fullName || "Employee"} was not confirmed. Please prepare for final salary settlement.`,
        candidateId: employee.id,
        event: "DISCONTINUATION_INITIATED",
        divisionCode: employee.divisionCode,
      });

      return discontinuation;
    }

    let confirmationRecord;

    if (review.rating >= 3 || body.autoApprove) {
      const jsonEffectiveDate = (review.evaluationData as any)?.outcome?.effectiveDate;
      const rawEffectiveDate = review.effectiveDate
        ? new Date(review.effectiveDate)
        : jsonEffectiveDate
          ? new Date(jsonEffectiveDate)
          : new Date();
      const resolvedEffectiveDate = await this.resolvePayrollCycleEffectiveDate(
        rawEffectiveDate,
        employee.subdivisionCode,
      );

      const data = {
        employeeId: employee.id,
        reviewId,
        supervisorId,
        ratingSnapshot: review.rating,
        comment: body.comment,
        isSalaryIncrement: review.isSalaryAdjustmentRecommended || (body.salaryIncrement ?? false),
        salaryIncrementAmount: review.salaryIncrementAmount,
        isPromotion: review.isPromotionRecommended || (body.promotion ?? false),
        recommendedDesignationId: review.recommendedDesignationId,
        effectiveDate: resolvedEffectiveDate,
        recommendedStatus: EmploymentStatus.CONFIRMED,
        ...(body.autoApprove ? {
          isEmployeeAcknowledged: true,
          employeeAcknowledgedAt: new Date(),
          employeeComment: "Automatically acknowledged via Performance Review approval",
          isDivisionApproved: true,
          divisionApprovedAt: new Date(),
          divisionComment: "Automatically approved via Performance Review approval",
        } : {}),
      };

      confirmationRecord = await this.repo.upsertConfirmation(reviewId, data);
    } else {
      const successfulPip = await this.repo.findSuccessfulPip(review.id, employee.id);

      if (!successfulPip) {
        throw new ErrorHandler(
          "Employee has low rating and no successful PIP review found. Please ensure the PIP outcome is marked as improved.",
         404);
      }

      const data = {
        employeeId: employee.id,
        reviewId,
        supervisorId,
        ratingSnapshot: review.rating,
        comment: body.comment ?? "Confirmed after successful PIP",
        isSalaryIncrement:
          review.isSalaryAdjustmentRecommended ||
          (body.salaryIncrement ?? false),
        salaryIncrementAmount: review.salaryIncrementAmount,
        isPromotion: review.isPromotionRecommended || (body.promotion ?? false),
        recommendedDesignationId: review.recommendedDesignationId,
        effectiveDate: review.effectiveDate,
        recommendedStatus: EmploymentStatus.CONFIRMED,
        ...(body.autoApprove ? {
          isEmployeeAcknowledged: true,
          employeeAcknowledgedAt: new Date(),
          employeeComment: "Automatically acknowledged via Performance Review approval (PIP Success)",
          isDivisionApproved: true,
          divisionApprovedAt: new Date(),
          divisionComment: "Automatically approved via Performance Review approval (PIP Success)",
        } : {}),
      };

      confirmationRecord = await this.repo.upsertConfirmation(reviewId, data);
    }

    if (body.autoApprove) {
      // Only update status to CONFIRMED and type to PERMANENT if it was a probation-related confirmation
      if (review.type === "PROBATION") {
        await this.repo.updateEmployeeStatus(employee.id, EmploymentStatus.CONFIRMED, {
          employmentType: "PERMANENT",
        });
      }

      await this.appNotificationService.notifyRole("HR_OPS", {
        title: "Confirmation Changes Ready to Apply",
        message: `Division Head has approved the confirmation for ${employee.fullName}. Please apply the necessary changes.`,
        candidateId: confirmationRecord.employeeId,
        event: "CONFIRMATION_CHANGES_READY",
        redirectUrl: `/hr-ops/confirmations`,
        divisionCode: employee.divisionCode,
      });

      await this.appNotificationService.notifyRole("HRBP", {
        title: "Performance/Confirmation Approved",
        message: `Division Head has approved the review for ${employee.fullName}. Changes are now with HR Ops for application.`,
        candidateId: confirmationRecord.employeeId,
        event: "CONFIRMATION_CHANGES_READY",
        divisionCode: employee.divisionCode,
      });

      return confirmationRecord;
    }

    if (employee?.email) {
      const user = await this.userRepo.findUserByEmail(employee.email);

      if (user?.id) {
        await this.appNotificationService.notifyUserById(user.id, {
          title: "Confirmation Review Submitted",
          message:
            "Your supervisor has submitted your confirmation review. Please acknowledge it.",
          candidateId: employee.id,
          event: "CONFIRMATION_ACK_REQUIRED",
          redirectUrl: `/employee/profile`,
        });
      }
    }

    return confirmationRecord;
  }

  async divisionApproveConfirmation(
    confirmationId: string,
    divisionComment?: string,
  ) {
    const confirmation = await this.repo.findConfirmationById(confirmationId);

    if (!confirmation) throw new ErrorHandler("Confirmation not found", 404);

    if (confirmation.isDivisionApproved) throw new ErrorHandler("Already approved", 409);

    if (!confirmation.isEmployeeAcknowledged) {
      throw new ErrorHandler(
        "Employee must acknowledge confirmation before division approval",
       400);
    }

    if (confirmation.recommendedStatus !== EmploymentStatus.DISCONTINUED) {
      await this.repo.updateEmployeeStatus(confirmation.employeeId, EmploymentStatus.CONFIRMED, {
        employmentType: "PERMANENT",
      });
    } else {
      const discontinuationService = new (require("./discontinuation.service").DiscontinuationService)();
      await discontinuationService.initiateDiscontinuation(confirmation.reviewId, new Date(), "Probation not confirmed by supervisor");
    }

    const approvedConfirmation = await this.repo.approveConfirmation(
      confirmationId,
      divisionComment,
    );

    const employee = await this.repo.findEmployeeById(confirmation.employeeId);

    if (employee?.email) {
      const user = await this.userRepo.findUserByEmail(employee.email);

      if (user?.id) {
        await this.appNotificationService.notifyUserById(user.id, {
          title: "Employment Confirmed 🎉",
          message:
            "Congratulations! Your employment has been officially confirmed.",
          candidateId: employee.id,
          event: "EMPLOYMENT_CONFIRMED",
          redirectUrl: `/employee/profile`,
        });
      }
    }

    await this.appNotificationService.notifyRole("HR_OPS", {
      title: "Confirmation Changes Ready to Apply",
      message: `Division Head has approved the confirmation for ${employee?.fullName}. Please apply the necessary changes.`,
      candidateId: confirmation.employeeId,
      event: "CONFIRMATION_CHANGES_READY",
      redirectUrl: `/hr-ops/confirmations`,
      divisionCode: employee?.divisionCode,
    });

    return approvedConfirmation;
  }

  async getApprovedConfirmations(opts?: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
    role?: string;
  }) {
    if (opts && (opts.page != null || opts.limit != null || opts.search || opts.userId || opts.role)) {
      return this.repo.findApprovedConfirmationsPaginated({
        page: opts.page ?? 1,
        limit: opts.limit ?? 10,
        search: opts.search,
        userId: opts.userId,
        role: opts.role,
      });
    }
    const data = await this.repo.findApprovedConfirmations();
    return { data, pagination: null };
  }

  async getConfirmedEmployees(params?: {
    page?: number;
    limit?: number;
    search?: string;
    division?: string;
    level?: string;
    type?: string;
    userId?: string;
    role?: string;
  }) {
    const page = params?.page || 1;
    const limit = params?.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {
      OR: [
        { employmentStatus: EmploymentStatus.CONFIRMED },
        {
          employeeConfirmations: {
            some: {
              isDivisionApproved: true,
            },
          },
        },
      ],
    };

    if (params?.search) {
      where.OR = [
        { fullName: { contains: params.search, mode: "insensitive" } },
        { employeeId: { contains: params.search, mode: "insensitive" } },
        { email: { contains: params.search, mode: "insensitive" } },
        { nicOrPassport: { contains: params.search, mode: "insensitive" } },
      ];
    }

    if (params?.division && params.division !== "all") {
      where.department = { name: params.division };
    }

    if (params?.level && params.level !== "all") {
      where.designation = { level: params.level };
    }

    if (params?.type && params.type !== "all") {
      if (params.type === "salaryIncrement") {
        where.employeeConfirmations = {
          some: {
            isSalaryIncrement: true,
            isDivisionApproved: true,
          },
        };
      } else if (params.type === "promotion") {
        where.employeeConfirmations = {
          some: {
            isPromotion: true,
            isDivisionApproved: true,
          },
        };
      }
    }

    const [items, totalCount] = await Promise.all([
      this.repo.findConfirmedEmployees(where, skip, limit, params?.userId, params?.role),
      this.repo.countConfirmedEmployees(where),
    ]);

    return { items, totalCount };
  }

  async applyConfirmationChanges(
    confirmationId: string,
    body: {
      salaryIncrementAmount?: number;
      newLevel?: "JUNIOR" | "ENTRY_MID" | "SENIOR";
      documentType?: string;
      effectiveDate?: string;
      terminationDate?: string;
      lastWorkingDate?: string;
      contractClause?: string;
      requestorName?: string;
      requestorAddress?: string;
    },
  ) {
    const confirmation = await this.repo.findConfirmationWithEmployee(confirmationId);

    if (!confirmation) throw new ErrorHandler("Confirmation not found", 404);

    if (!confirmation.isDivisionApproved)
      throw new ErrorHandler("Confirmation not approved by Division", 400);

    if (confirmation.recommendedStatus !== EmploymentStatus.CONFIRMED)
      throw new ErrorHandler("Employee is not confirmed", 400);

    const employee = confirmation.employee;

    if (!employee) throw new ErrorHandler("Employee not found", 404);

    if (
      body.salaryIncrementAmount == null &&
      !confirmation.recommendedDesignationId &&
      !body.documentType
    ) {
      throw new ErrorHandler(
        "At least one of salaryIncrementAmount, recommendedDesignationId, or documentType must be provided",
       400);
    }

    const updateData: any = {};
    const currentSalary = employee.basicSalary;
    const currentLevel = (employee as any).designation?.level ?? null;
    const currentDesignationTitle = (employee as any).designation?.title ?? null;

    let newSalary = currentSalary;
    let newLevel: string | null = null;
    let newDesignationTitle: string | null = null;
    let salaryIncrementAmount: number | null = null;

    if (
      body.salaryIncrementAmount != null &&
      body.salaryIncrementAmount > 0
    ) {
      const currentSalaryNum = Number(employee.basicSalary);

      if (isNaN(currentSalaryNum))
        throw new ErrorHandler("Invalid current salary format", 400);

      if (body.salaryIncrementAmount <= 0)
        throw new ErrorHandler("Salary increment must be greater than 0", 400);

      const newSalaryNum = currentSalaryNum + body.salaryIncrementAmount;
      newSalary = newSalaryNum.toString();
      salaryIncrementAmount = body.salaryIncrementAmount;
      updateData.basicSalary = newSalary;
    }

    let targetDesignationId = confirmation.recommendedDesignationId;

    if (body.newLevel) {
      let targetTitle = currentDesignationTitle;

      if (confirmation.recommendedDesignationId) {
        const recommended = await this.repo.findDesignationById(confirmation.recommendedDesignationId);
        if (recommended) targetTitle = recommended.title;
      }

      if (targetTitle) {
        const matchingDesignation = await this.repo.findDesignationByTitleAndLevel(targetTitle, body.newLevel);
        if (matchingDesignation) {
          targetDesignationId = matchingDesignation.id;
        } else {
          throw new ErrorHandler(`Designation with title '${targetTitle}' and level '${body.newLevel}' does not exist.`, 404);
        }
      }
    }

    if (
      targetDesignationId &&
      targetDesignationId !== employee.designationId
    ) {
      const newDesignation = await this.repo.findDesignationById(targetDesignationId as string);

      if (!newDesignation)
        throw new ErrorHandler("Target designation not found", 404);

      newLevel = newDesignation.level;
      newDesignationTitle = newDesignation.title;
      updateData.designationId = newDesignation.id;
    }

    const updatedEmployee = await this.repo.updateEmployeeStatus(employee.id, employee.employmentStatus as any, updateData);

    const rawEffectiveDate = body.effectiveDate
      ? new Date(body.effectiveDate)
      : confirmation.effectiveDate
        ? new Date(confirmation.effectiveDate)
        : new Date();
    const alignedEffectiveDate = await this.resolvePayrollCycleEffectiveDate(
      rawEffectiveDate,
      employee.subdivisionCode,
    );

    const changeLog = await this.repo.createChangeLog({
      confirmationId,
      employeeId: employee.id,
      previousSalary: currentSalary,
      newSalary,
      salaryIncrementAmount,
      previousLevel: currentLevel,
      previousDesignationTitle: currentDesignationTitle,
      newLevel,
      newDesignationTitle,
      effectiveDate: alignedEffectiveDate,
      documentType: body.documentType,
      terminationDate: body.terminationDate
        ? new Date(body.terminationDate)
        : null,
      lastWorkingDate: body.lastWorkingDate
        ? new Date(body.lastWorkingDate)
        : null,
      contractClause: body.contractClause,
      requestorName: body.requestorName,
      requestorAddress: body.requestorAddress,
    });

    const docType = body.documentType;
    if (docType) {
      let templateFile = "Confirmation_Of_Salary_Increment.docx";
      let docTypeCode: DocumentType = DOCUMENT_TYPES.CONFIRM_SALARY_INCREMENT;

      if (docType === DOCUMENT_TYPES.CONFIRM_PROBATION) {
        templateFile = "Confirmation_Of_Probation.docx";
        docTypeCode = DOCUMENT_TYPES.CONFIRM_PROBATION;
      } else if (docType === DOCUMENT_TYPES.CONFIRM_PROBATION_SALARY) {
        templateFile = "Confirmation_Of_Probation_And_Salary_Increment.docx";
        docTypeCode = DOCUMENT_TYPES.CONFIRM_PROBATION_SALARY;
      } else if (docType === DOCUMENT_TYPES.PROMOTION_WITH_SALARY) {
        templateFile = "Promotion_With_Salary_Increment1.docx";
        docTypeCode = DOCUMENT_TYPES.PROMOTION_WITH_SALARY;
      } else if (docType === DOCUMENT_TYPES.SERVICE_LETTER) {
        templateFile = "Service_Letter.docx";
        docTypeCode = DOCUMENT_TYPES.SERVICE_LETTER;
      } else if (docType === DOCUMENT_TYPES.TERMINATION_LETTER) {
        templateFile = "Termination_Letter.docx";
        docTypeCode = DOCUMENT_TYPES.TERMINATION_LETTER;
      } else if (docType === DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED) {
        templateFile = "Termination_Letter_Detailed.docx";
        docTypeCode = DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED;
      }

      const templatePath = path.resolve(
        __dirname,
        `../templates/${templateFile}`,
      );

      const emp = await this.repo.findEmployeeDetailForLetter(updatedEmployee.id);

      if (emp) {
        const latestPayroll =
          docType === DOCUMENT_TYPES.CONFIRM_SALARY_INCREMENT ||
            docType === DOCUMENT_TYPES.PROMOTION_WITH_SALARY
            ? await this.repo.findLatestPayrollForLetter(emp.id)
            : null;

        const fields = this.buildSalaryIncrementLetterFields(
          {
            ...changeLog,
            appliedAt: new Date(),
            previousSalary: String(changeLog.previousSalary),
            newSalary: String(changeLog.newSalary),
            salaryIncrementAmount: changeLog.salaryIncrementAmount,
          },
          emp,
          latestPayroll,
        );

        const docxBuffer = DocumentService.generateDocxBuffer(
          templatePath,
          fields,
        );
        const s3Key = this.s3Service.generateEntityKey(
          "employees",
          emp.id,
          docTypeCode,
          undefined,
          "docx",
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: docxBuffer,
          contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        await this.employeeMasterDataRepository.addEmployeeDocument(emp.id, {
          documentType: docTypeCode,
          fileName: `${templateFile.replace(".docx", "")}_${changeLog.id}.docx`,
          fileKey: s3Key,
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        await this.repo.updateChangeLog(changeLog.id, { documentFileKey: s3Key });

        await this.appNotificationService.notifyRole("GM", {
          title: "Confirmation Letter Signature Required",
          message: `The confirmation letter for ${emp.fullName} is ready for your signature.`,
          candidateId: emp.id,
          event: "CONFIRMATION_LETTER_READY",
          redirectUrl: `/executive/performance`,
        });
      }
    }

    return updatedEmployee;
  }

  async getConfirmationChangeLog(params?: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
    role?: string;
  }) {
    const page = params?.page || 1;
    const limit = params?.limit || 50;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params?.search) {
      where.employee = {
        OR: [
          { fullName: { contains: params.search, mode: "insensitive" } },
          { email: { contains: params.search, mode: "insensitive" } },
          { employeeId: { contains: params.search, mode: "insensitive" } },
          { nicOrPassport: { contains: params.search, mode: "insensitive" } },
        ],
      };
    }

    const [items, totalCount] = await Promise.all([
      this.repo.findChangeLogsPaginated(where, skip, limit, params?.userId, params?.role),
      this.repo.countChangeLogs(where),
    ]);

    return { items, totalCount };
  }

  async getChangeLogDocumentUrl(
    changeLogId: string,
    expiresIn = 300,
  ): Promise<string | null> {
    const log = await this.repo.findChangeLogWithSignKeys(changeLogId);
    const fileKey = log?.signedDocumentFileKey ?? log?.documentFileKey;
    if (!fileKey) return null;
    return this.s3Service.getSignedDownloadUrl(fileKey, expiresIn);
  }

  private resolveFormalSalutation(gender?: string | null): string {
    const g = String(gender ?? "").toUpperCase();
    if (g === "MALE") return "Sir";
    if (g === "FEMALE") return "Madam";
    return "Sir/Madam";
  }

  private buildSalaryIncrementLetterFields(
    changeLog: {
      previousSalary: string;
      newSalary: string;
      salaryIncrementAmount: number | null;
      previousLevel: string | null;
      newLevel: string | null;
      previousDesignationTitle: string | null;
      newDesignationTitle: string | null;
      appliedAt: Date;
      effectiveDate?: Date | string | null;
      documentType?: string | null;
      terminationDate?: Date | string | null;
      lastWorkingDate?: Date | string | null;
      contractClause?: string | null;
      requestorName?: string | null;
      requestorAddress?: string | null;
    },
    emp: {
      fullName: string | null;
      nameWithInitials: string | null;
      employeeId: string | null;
      employeeNo: string | null;
      email: string | null;
      grade: string | null;
      currencyType: string | null;
      commencementDate: Date | null;
      workLocation: string | null;
      positionAppliedFor: string | null;
      permanentAddress?: string | null;
      residentialAddress?: string | null;
      gender?: string | null;
      probationPeriod?: string | number | null;
      nicOrPassport?: string | null;
      designation: { title: string; level: string } | null;
      department: { name: string } | null;
      allowances?: { amount: string; allowanceType?: string; currencyType?: string }[];
    },
    latestPayroll?: { grossSalary: string; basicSalary: string } | null,
  ): Record<string, string> {
    const formatLevel = (l: string | null) => {
      if (!l) return "";
      const val = String(l).toUpperCase();
      if (val === "ENTRY_MID" || val === "MIDLEVEL") return "Entry Mid";
      if (val === "JUNIOR") return "Junior";
      if (val === "SENIOR") return "Senior";
      return val.charAt(0) + val.slice(1).toLowerCase();
    };

    const now = new Date();
    const datePartsNow = buildDateParts(now);
    const todayFullDate = `${datePartsNow.day}${datePartsNow.suffix} ${datePartsNow.monthyear}`;

    const datePartsLog = buildDateParts(new Date(changeLog.appliedAt));
    const appliedFullDate = `${datePartsLog.day}${datePartsLog.suffix} ${datePartsLog.monthyear}`;

    const effectiveDateParts = changeLog.effectiveDate
      ? buildDateParts(new Date(changeLog.effectiveDate))
      : null;
    const effectiveFullDate = effectiveDateParts
      ? `${effectiveDateParts.day}${effectiveDateParts.suffix} ${effectiveDateParts.monthyear}`
      : null;

    const startParts = emp.commencementDate
      ? buildDateParts(new Date(emp.commencementDate))
      : null;
    const joiningFullDate = startParts
      ? `${startParts.day}${startParts.suffix} ${startParts.monthyear}`
      : "";
    const lastWorkingDateParts = changeLog.lastWorkingDate
      ? buildDateParts(new Date(changeLog.lastWorkingDate))
      : null;

    const probDays = Number(emp.probationPeriod || 0);
    let probationEndDateStr = "";
    if (emp.commencementDate && probDays > 0) {
      const pEndDate = new Date(emp.commencementDate);
      pEndDate.setDate(pEndDate.getDate() + probDays);
      const pParts = buildDateParts(pEndDate);
      probationEndDateStr = `${pParts.day}${pParts.suffix} ${pParts.monthyear}`;
    }

    // Split day/suffix/month-year form of the probation end date, for templates that render
    // effective_date as separate tags instead of one combined string.
    let probationEndDateParts: { day: string; suffix: string; monthyear: string } | null = null;
    if (emp.commencementDate && probDays > 0) {
      const pEndDate = new Date(emp.commencementDate);
      pEndDate.setDate(pEndDate.getDate() + probDays);
      probationEndDateParts = buildDateParts(pEndDate);
    }

    const currency = emp.currencyType ?? "USD";
    const fullName = emp.fullName ?? "";
    const newSalary = changeLog.newSalary ?? "";
    const previousSalary = changeLog.previousSalary ?? "";

    let salutationPrefix = "Mr.";
    if (emp.gender === "FEMALE") salutationPrefix = "Ms.";

    const nameParts = fullName.split(" ");
    let lastName = nameParts[nameParts.length - 1] || "";
    let firstName = nameParts[0] || "";

    const gender = emp.gender || "MALE";
    const gender_pronoun = gender === "FEMALE" ? "she" : "he";
    const gender_pronoun_cap = gender === "FEMALE" ? "She" : "He";
    const gender_pronoun_possessive = gender === "FEMALE" ? "her" : "his";

    const probMonths = Math.floor(probDays / 30);

    const totalAllowances = (emp.allowances ?? []).reduce(
      (sum, a) => sum + (parseFloat(a.amount ?? "0") || 0),
      0,
    );
    const prevBasic = parseFloat(previousSalary) || 0;
    const newBasic = parseFloat(newSalary) || 0;
    const incrementAmount = changeLog.salaryIncrementAmount ?? newBasic - prevBasic;

    // Single gross: latest Payroll.grossSalary from DB + increment (fallback: new basic + allowances)
    const payrollGross = latestPayroll ? parseFloat(latestPayroll.grossSalary) : NaN;
    const grossSalary = !isNaN(payrollGross)
      ? payrollGross + incrementAmount
      : newBasic + totalAllowances;

    const confirmationDateStr =
      effectiveFullDate ||
      (changeLog.documentType === DOCUMENT_TYPES.CONFIRM_PROBATION ||
        changeLog.documentType === DOCUMENT_TYPES.CONFIRM_PROBATION_SALARY
        ? probationEndDateStr || appliedFullDate
        : appliedFullDate);

    // Promotion_With_Salary_Increment1.docx, Confirmation_Of_Salary_Increment.docx and
    // Confirmation_Of_Probation.docx render dates as split day/suffix/month-year tags
    // instead of one combined string, unlike the other confirmation templates.
    const isPromotionWithSalary = changeLog.documentType === DOCUMENT_TYPES.PROMOTION_WITH_SALARY;
    const isConfirmProbationSalary = changeLog.documentType === DOCUMENT_TYPES.CONFIRM_PROBATION_SALARY;
    const isConfirmProbation =
      changeLog.documentType === DOCUMENT_TYPES.CONFIRM_PROBATION || isConfirmProbationSalary;
    const usesSplitDateFormat =
      isPromotionWithSalary ||
      isConfirmProbation ||
      changeLog.documentType === DOCUMENT_TYPES.CONFIRM_SALARY_INCREMENT;
    const splitEffectiveDateParts =
      effectiveDateParts ||
      (isConfirmProbation ? probationEndDateParts || datePartsLog : datePartsLog);

    const fields: Record<string, any> = {
      date: usesSplitDateFormat ? datePartsNow.day : todayFullDate,
      date_suffix: usesSplitDateFormat ? datePartsNow.suffix : "",
      date_end: usesSplitDateFormat ? datePartsNow.monthyear : "",
      today_date: todayFullDate,
      effective_date: usesSplitDateFormat ? splitEffectiveDateParts.day : confirmationDateStr,
      effective_date_suffix: usesSplitDateFormat ? splitEffectiveDateParts.suffix : "",
      effective_date_end: usesSplitDateFormat ? splitEffectiveDateParts.monthyear : "",
      // Only Confirmation_Of_Probation_And_Salary_Increment.docx has
      // date_of_confirmation_suffix/_end tags; other templates use a flat tag.
      date_of_confirmation: isConfirmProbationSalary ? splitEffectiveDateParts.day : confirmationDateStr,
      date_of_confirmation_suffix: isConfirmProbationSalary ? splitEffectiveDateParts.suffix : "",
      date_of_confirmation_end: isConfirmProbationSalary ? splitEffectiveDateParts.monthyear : "",
      date_of_contract: (isPromotionWithSalary || isConfirmProbationSalary) ? (startParts?.day ?? "") : joiningFullDate,
      date_of_contract_suffix: (isPromotionWithSalary || isConfirmProbationSalary) ? (startParts?.suffix ?? "") : "",
      date_of_contract_end: (isPromotionWithSalary || isConfirmProbationSalary) ? (startParts?.monthyear ?? "") : "",
      salary_effective_date: confirmationDateStr,
      effective_date_of_action: effectiveFullDate || appliedFullDate,
      promotion_effective_date: effectiveFullDate || appliedFullDate,
      increment_effective_date: effectiveFullDate || appliedFullDate,
      applied_date: appliedFullDate,
      commencement_date: joiningFullDate,
      joining_date: joiningFullDate,
      appointment_date: joiningFullDate,
      contract_date: joiningFullDate,
      probation_end_date: probationEndDateStr,
      employee_name: fullName,
      full_name: fullName,
      first_name: firstName,
      last_name: lastName,
      short_name: firstName,
      employee_short_name:
        changeLog.documentType === DOCUMENT_TYPES.TERMINATION_LETTER ||
          changeLog.documentType === DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED
          ? (lastName ? `${salutationPrefix} ${lastName}`.trim() : "Employee")
          : firstName,
      name_with_initials: emp.nameWithInitials ?? "",
      employee_id: emp.employeeNo ?? "",
      employee_no: emp.employeeNo ?? "",
      epf_no: emp.employeeNo ?? "",
      email: emp.email ?? "",
      gender: gender,
      permanent_address: emp.permanentAddress ?? "",
      residential_address: emp.residentialAddress ?? "",
      address_line_1: emp.permanentAddress ?? emp.residentialAddress ?? "",
      address_line_2:
        emp.permanentAddress && emp.residentialAddress
          ? emp.residentialAddress
          : "",
      salutation:
        changeLog.documentType === DOCUMENT_TYPES.TERMINATION_LETTER ||
          changeLog.documentType === DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED ||
          changeLog.documentType === DOCUMENT_TYPES.CESSATION_OF_EMPLOYMENT
          ? gender === "FEMALE"
            ? "Madam"
            : "Sir"
          : salutationPrefix,
      salutation_name:
        changeLog.documentType === DOCUMENT_TYPES.TERMINATION_LETTER ||
          changeLog.documentType === DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED ||
          changeLog.documentType === DOCUMENT_TYPES.CESSATION_OF_EMPLOYMENT ||
          changeLog.documentType === DOCUMENT_TYPES.SERVICE_LETTER
          ? gender === "FEMALE"
            ? "Madam"
            : "Sir"
          : `${salutationPrefix} ${lastName || fullName}`,
      gender_pronoun,
      gender_pronoun_cap,
      gender_pronoun_possessive,
      designation:
        changeLog.documentType === DOCUMENT_TYPES.SERVICE_LETTER
          ? (emp.designation?.title ?? "")
          : emp.designation?.title
            ? `${formatLevel(emp.designation.level)} ${emp.designation.title}`.trim()
            : "",
      designation_title: emp.designation?.title ?? "",
      designation_level: emp.designation?.level
        ? formatLevel(emp.designation.level)
        : "",
      department: formatDepartmentName(emp.department?.name),
      department_name: formatDepartmentName(emp.department?.name),
      grade: emp.grade ?? "",
      work_location: emp.workLocation ?? "",
      position_applied_for: emp.positionAppliedFor ?? "",
      currency,
      previous_salary: previousSalary,
      previousSalary,
      previous_basic_salary: formatSalary(prevBasic),
      revised_basic_salary: formatSalary(newBasic),
      new_basic_salary: formatSalary(newBasic),
      other_allowances: formatSalary(totalAllowances),
      gross_salary: formatSalary(grossSalary),
      new_salary: newSalary,
      newSalary,
      salary_in_words: salaryInWords(newSalary),
      new_salary_in_words: salaryInWords(newSalary),
      increment_amount: String(changeLog.salaryIncrementAmount ?? 0),
      increment_amount_formatted: formatSalary(
        changeLog.salaryIncrementAmount ?? 0,
      ),
      probation_period: String(probMonths),
      probation_period_label: `${probMonths} Months`,
      previous_level: formatLevel(changeLog.previousLevel),
      new_level: formatLevel(
        changeLog.newLevel ?? emp.designation?.level ?? "",
      ),
      previous_designation_title: changeLog.previousDesignationTitle ?? "",
      new_designation_title:
        changeLog.newDesignationTitle ?? emp.designation?.title ?? "",
      new_designation: isPromotionWithSalary
        ? (changeLog.newDesignationTitle ?? emp.designation?.title ?? "")
        : `${formatLevel(changeLog.newLevel ?? emp.designation?.level ?? null)} ${changeLog.newDesignationTitle ?? emp.designation?.title ?? ""}`.trim(),
      promotion_designation:
        `${formatLevel(changeLog.newLevel ?? emp.designation?.level ?? null)} ${changeLog.newDesignationTitle ?? emp.designation?.title ?? ""}`.trim(),
      previous_designation:
        `${formatLevel(changeLog.previousLevel)} ${changeLog.previousDesignationTitle ?? ""}`.trim(),
      last_working_date: changeLog.lastWorkingDate
        ? (() => {
          const p = buildDateParts(new Date(changeLog.lastWorkingDate));
          return `${p.day}${p.suffix} ${p.monthyear}`;
        })()
        : "",
      termination_date: changeLog.terminationDate
        ? (() => {
          const p = buildDateParts(new Date(changeLog.terminationDate));
          return `${p.day}${p.suffix} ${p.monthyear}`;
        })()
        : "",
      reason_for_termination:
        (changeLog as any).reasonForTermination ??
        (changeLog as any).notes ??
        (emp as any).reasonForInactive ??
        (emp as any).currentReasonOfLeaving ??
        "N/A",
      contract_clause: changeLog.contractClause ??
        (changeLog.documentType === DOCUMENT_TYPES.CONFIRM_PROBATION ||
          changeLog.documentType === DOCUMENT_TYPES.CONFIRM_PROBATION_SALARY
          ? "07"
          : ""),
      requestor_name:
        changeLog.documentType === DOCUMENT_TYPES.SERVICE_LETTER
          ? (changeLog.requestorName || fullName)
          : (changeLog.requestorName ?? ""),
      requestor_address:
        changeLog.documentType === DOCUMENT_TYPES.SERVICE_LETTER
          ? splitAddress(
              changeLog.requestorAddress ||
                emp.permanentAddress ||
                emp.residentialAddress ||
                "",
            )
          : (changeLog.requestorAddress ?? ""),
      "-full_name": fullName,
      "-address_line_1": emp.permanentAddress ?? emp.residentialAddress ?? "",
      "-address_line_2":
        emp.permanentAddress && emp.residentialAddress
          ? emp.residentialAddress
          : "",
      "full-name": fullName,
      "contract-date": joiningFullDate,
      "appointment-date": joiningFullDate,
      // ── Confirmation_Of_Probation template fields ──────────────────────
      employee_full_name: fullName,
      // All split-date templates loop over employee_address as an array (<%#employee_address%>).
      employee_address: usesSplitDateFormat
        ? splitAddressWithFullStop(emp.permanentAddress ?? emp.residentialAddress ?? "")
        : emp.permanentAddress ?? emp.residentialAddress ?? "",
      employee_designation: emp.designation?.title ?? "",
      employee_department: formatDepartmentName(emp.department?.name),
      nic_or_passport: emp.nicOrPassport ?? "",
      employee_nic_or_passport: emp.nicOrPassport ?? "",
      employee_joining_date: startParts ? startParts.day : "",
      employee_joining_suffix: startParts ? startParts.suffix : "",
      employee_joining_date_end: startParts ? startParts.monthyear : "",
      employee_last_working_date: lastWorkingDateParts ? lastWorkingDateParts.day : "",
      employee_last_working_date_suffix: lastWorkingDateParts ? lastWorkingDateParts.suffix : "",
      employee_last_working_date_end: lastWorkingDateParts ? lastWorkingDateParts.monthyear : "",
      separation_reason:
        (changeLog as any).reasonForTermination ??
        (changeLog as any).notes ??
        (emp as any).reasonForInactive ??
        (emp as any).currentReasonOfLeaving ??
        "termination by mutual consent",
      conduct_rating: (changeLog as any).conductRating ?? "satisfactory",
      employee_commencement_date: usesSplitDateFormat ? (startParts?.day ?? "") : joiningFullDate,
      employee_commencement_date_suffix: usesSplitDateFormat ? (startParts?.suffix ?? "") : "",
      employee_commencement_date_end: usesSplitDateFormat ? (startParts?.monthyear ?? "") : "",
      // Template has a literal space: <%effective _date%>
      "effective _date": confirmationDateStr,
      probation_duration: `${toWords(probMonths)} (${String(probMonths).padStart(2, "0")}) months`,
      // Approver fields — blank in the unsigned draft; populated at signing time
      general_manager_name: "",
      "-general_manager_name": "",
      sr_manager_name: "",
      "-sr_manager_name": "",
      hr_manager_name: "",
      ceo_name: "",
      "-ceo_name": "",
      hr_manager_sign_name: "",
      sign_name: "<%sign_name%>",
      "%sign_name": "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
      "%sign_deg": "<%sign_deg%>",
      "%sign": "<%%sign%>",
      approver_role: "",
      approver_role_title: "",
      signature_role: "",
      // Image-module tag <%% approver_sign %> resolves to the field "%approver_sign".
      // Without this entry the draft shows the literal string "undefined" because
      // Docxtemplater's default nullGetter returns "undefined" for missing fields.
      "%approver_sign": "",
    };

    Object.keys(fields).forEach((key) => {
      if ((fields as any)[key] === undefined || (fields as any)[key] === null) {
        (fields as any)[key] = "";
      }
    });

    return fields;
  }

  async getChangeLogDocumentPdfBuffer(changeLogId: string) {
    const log = await this.repo.findChangeLogForPdf(changeLogId);
    if (!log) throw new ErrorHandler("Change log not found", 404);

    const fileKey = log.signedDocumentFileKey ?? log.documentFileKey;
    if (!fileKey) throw new ErrorHandler("Document not generated yet", 400);

    return this.s3Service.getFileStreamByPath(fileKey);
  }

  async approveSalaryIncrementLetter(
    changeLogId: string,
    approvedBy: { id: string; name: string },
    signatureFile?: Express.Multer.File,
    approverRole?: string,
  ): Promise<{ success: boolean; signedDocumentFileKey?: string }> {
    const log = await this.repo.findChangeLogDetailForApproval(changeLogId);

    if (!log) throw new ErrorHandler("Change log not found", 404);
    if (log.approvedBySeniorManagerId)
      throw new ErrorHandler("This letter has already been approved by Senior Manager", 409);
    if (!log.documentFileKey)
      throw new ErrorHandler("Document not yet generated for this change log", 400);

    let signatureTempPath = "";

    try {
      if (signatureFile?.path && existsSync(signatureFile.path)) {
        signatureTempPath = path.join(os.tmpdir(), `salary_inc_sign_${randomUUID()}.png`);
        writeFileSync(signatureTempPath, readFileSync(signatureFile.path));
      } else {
        const profileSignBuffer = await this.userSignService.getUserSignBuffer(approvedBy.id);
        if (!profileSignBuffer)
          throw new ErrorHandler("Please upload your signature in Profile first, or upload a signature file", 400);
        signatureTempPath = path.join(os.tmpdir(), `salary_inc_sign_${randomUUID()}.png`);
        writeFileSync(signatureTempPath, profileSignBuffer);
      }

      // Re-render from the original template so the unsigned draft stays clean
      const templateFile = this.resolveTemplateFile(log.documentType);
      const templatePath = path.resolve(__dirname, `../templates/${templateFile}`);

      const emp = await this.repo.findEmployeeDetailForLetter(log.employeeId);
      if (!emp) throw new ErrorHandler("Employee not found", 404);

      const latestPayroll =
        log.documentType === DOCUMENT_TYPES.CONFIRM_SALARY_INCREMENT ||
          log.documentType === DOCUMENT_TYPES.PROMOTION_WITH_SALARY
          ? await this.repo.findLatestPayrollForLetter(log.employeeId)
          : null;

      const fields = this.buildSalaryIncrementLetterFields(
        {
          previousSalary: String(log.previousSalary),
          newSalary: String(log.newSalary),
          salaryIncrementAmount: log.salaryIncrementAmount,
          previousLevel: log.previousLevel,
          newLevel: log.newLevel,
          previousDesignationTitle: log.previousDesignationTitle,
          newDesignationTitle: log.newDesignationTitle,
          appliedAt: log.appliedAt,
          effectiveDate: log.effectiveDate,
          documentType: log.documentType,
          terminationDate: log.terminationDate,
          lastWorkingDate: log.lastWorkingDate,
          contractClause: log.contractClause,
          requestorName: log.requestorName,
          requestorAddress: log.requestorAddress,
        },
        emp,
        latestPayroll,
      );

      const approverName = approvedBy.name || "";
      const approverRoleDisplayName = await this.userRepo.findUserRoleDisplayName(
        approvedBy.id,
      );
      const roleLabel =
        approverRoleDisplayName ??
        APPROVER_ROLE_LABELS[approverRole ?? "GM"] ??
        "General Manager";
      fields.general_manager_name = approverName;
      fields["-general_manager_name"] = approverName;
      fields.sr_manager_name = approverName;
      fields["-sr_manager_name"] = approverName;
      fields.hr_manager_name = approverName;
      fields.ceo_name = approverName;
      fields["-ceo_name"] = approverName;
      fields.hr_manager_sign_name = approverName;
      fields.approver_role = roleLabel;
      fields.approver_role_title = roleLabel;
      fields.signature_role = roleLabel;
      fields.sign_name = approverName;
      fields.sign_deg = roleLabel;

      // Generate signed DOCX (not PDF) — LibreOffice converts to PDF at view time.
      // Uploading a PDF buffer under the original .docx key (as this used to do) corrupts
      // the file: the key/content-type say docx but the bytes are PDF, so the view route's
      // docx branch feeds real PDF bytes to LibreOffice as if it were a docx, which fails
      // ("PDF not generated") — and Word reports "invalid document" if downloaded directly.
      const signedDocxBuffer = DocumentService.generateDocxWithSignature(
        templatePath,
        fields,
        {
          general_manager_sign: signatureTempPath,
          sr_manager_sign: signatureTempPath,
          hr_manager_sign: signatureTempPath,
          ceo_sign: signatureTempPath,
          sign: signatureTempPath,
          ceo_signature: signatureTempPath,
          gm_sign: signatureTempPath,
          approver_sign: signatureTempPath,
        },
      );

      // Overwrite the SAME S3 key — same as contract-allowance service pattern
      const signedKey = log.documentFileKey;
      await this.s3Service.uploadFile({
        key: signedKey,
        body: signedDocxBuffer,
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      await this.repo.updateChangeLog(changeLogId, {
        signedDocumentFileKey: signedKey,
        approvedBySeniorManagerId: approvedBy.id,
        approvedBySeniorManagerAt: new Date(),
      });

      // Update the EmployeeDocument record as well so it shows as signed in the Document Center
      await this.employeeMasterDataRepository.addEmployeeDocument(log.employeeId, {
        documentType: log.documentType || "SAL-INC-CONF",
        fileName: `${(log as any).documentType?.replace(/-/g, " ") || "Salary Increment"} Letter (Signed).docx`,
        fileKey: signedKey,
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        isApproved: true,
        notes: "Final signed and approved salary increment/confirmation letter.",
      });

      return { success: true, signedDocumentFileKey: signedKey };
    } finally {
      if (signatureTempPath && existsSync(signatureTempPath)) unlinkSync(signatureTempPath);
    }
  }

  private resolveTemplateFile(documentType: string | null | undefined): string {
    switch (documentType) {
      case DOCUMENT_TYPES.CONFIRM_PROBATION: return "Confirmation_Of_Probation.docx";
      case DOCUMENT_TYPES.CONFIRM_PROBATION_SALARY: return "Confirmation_Of_Probation_And_Salary_Increment.docx";
      case DOCUMENT_TYPES.PROMOTION_WITH_SALARY: return "Promotion_With_Salary_Increment1.docx";
      case DOCUMENT_TYPES.SERVICE_LETTER: return "Service_Letter.docx";
      case DOCUMENT_TYPES.TERMINATION_LETTER: return "Termination_Letter.docx";
      case DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED: return "Termination_Letter_Detailed.docx";
      case DOCUMENT_TYPES.CONFIRM_SALARY_INCREMENT:
      default: return "Confirmation_Of_Salary_Increment.docx";
    }
  }

  async getPendingAcknowledgements(user: any) {
    const employee = await this.repo.findEmployeeByEmailMinimal(user.email);

    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    return this.repo.findPendingAcknowledgements(employee.id);
  }

  async acknowledgeConfirmation(
    confirmationId: string,
    user: any,
    body: { comment?: string; isOneOnOneDiscussion?: boolean },
  ) {
    const employee = await this.repo.findEmployeeByEmailMinimal(user.email);

    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    return this.repo.acknowledgeConfirmation(
      confirmationId,
      employee.id,
      body?.comment,
      body?.isOneOnOneDiscussion ?? false,
    );
  }

  async requestConfirmationCorrections(
    confirmationId: string,
    divisionComment?: string,
  ) {
    const updated = await this.repo.requestCorrections(
      confirmationId,
      divisionComment,
    );

    const confirmation = await this.repo.findConfirmationById(confirmationId);
    if (confirmation) {
      const supervisorEmail = await this.repo.findSupervisorEmail(confirmation.supervisorId);
      if (supervisorEmail?.email) {
        const user = await this.userRepo.findUserByEmail(supervisorEmail.email);
        if (user?.id) {
          await this.appNotificationService.notifyUserById(user.id, {
            title: "Confirmation requires corrections",
            message:
              "Division head has requested corrections to your confirmation. Please review and resubmit.",
            candidateId: confirmation.employeeId,
            event: "CONFIRMATION_CORRECTIONS_REQUESTED",
            redirectUrl: `/employee/supervisor/confirmations`,
          });
        }
      }
    }

    return updated;
  }

  async resubmitConfirmation(confirmationId: string) {
    const updated = await this.repo.resubmit(confirmationId);

    const confirmation = await this.repo.findConfirmationById(confirmationId);
    if (confirmation) {
      const employee = await this.repo.findEmployeeById(confirmation.employeeId);
      if (employee?.email) {
        const user = await this.userRepo.findUserByEmail(employee.email);
        if (user?.id) {
          await this.appNotificationService.notifyUserById(user.id, {
            title: "Confirmation updated",
            message:
              "Your supervisor has updated your confirmation. Please review and acknowledge.",
            candidateId: employee.id,
            event: "CONFIRMATION_UPDATED",
            redirectUrl: `/employee/profile`,
          });
        }
      }
    }

    return updated;
  }
}