import { randomUUID } from "crypto";
import fs from "fs/promises";
import * as path from "path";
import {
  ApplicantType,
  Prisma,
  RelationWithCandidate,
} from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { DOCUMENT_TYPES, FIELD_TO_DOCUMENT_TYPE } from "../../../config/documentTypes.config";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { prisma } from "../../../lib/prisma";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { buildDateParts } from "../../../utils/date";
import { UserRepository } from "../../user/repositories/user.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import {
  ADDABLE_DEPENDANT_RELATIONS,
  DependantRepository,
} from "../repositories/dependant.repository";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";
import { AppNotificationService, getUserIdsByRole } from "../../onboarding/services/onboarding.notification.service";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

export const DEPENDANT_ONBOARDING_WORKFLOW_CODE = "VISA_PROCESSING_LE_ENTRY_VISA";
const MAX_DEPENDANTS = 4;
const MIN_PASSPORT_VALIDITY_MONTHS = 15;

function hasMinPassportValidity(issuedDate: Date, expiryDate: Date): boolean {
  const minExpiry = new Date(issuedDate);
  minExpiry.setMonth(minExpiry.getMonth() + MIN_PASSPORT_VALIDITY_MONTHS);
  minExpiry.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  return expiry >= minExpiry;
}

/** Roles this module implements actions for. */
export const DEPENDANT_WORKFLOW_ROLES = [
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.VISA_REVIEWER,
  Role.VISA_APPROVER,
  Role.VISA_TEAM_HEAD,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.VISA_TEAM,
];

/** Roles that can act on behalf of SENIOR_MANAGER_HR in this workflow. */
const SENIOR_MANAGER_HR_DELEGATES = new Set<Role>([Role.GENERAL_HR_MANAGER]);

/** Returns the workflow step role this user maps to. GM HR delegates to Sr. Manager HR. */
function effectiveWorkflowRole(role: Role): Role {
  return SENIOR_MANAGER_HR_DELEGATES.has(role) ? Role.SENIOR_MANAGER_HR : role;
}

/** Where each role lands when it clicks a dependant onboarding notification. */
const NOTIFICATION_URL_BY_ROLE: Record<string, (formId: string) => string> = {
  [Role.DIVISION_ER]: (id) => `/division-er/dependant-onboarding/pending/${id}`,
  [Role.DIVISION_HEAD]: (id) => `/division-head/dependant-onboarding/pending/${id}`,
  [Role.VISA_REVIEWER]: (id) => `/visa/reviewer/dependant-onboarding/pending/${id}`,
  [Role.VISA_APPROVER]: (id) => `/visa/approver/dependant-onboarding/pending/${id}`,
  [Role.VISA_TEAM_HEAD]: (id) => `/visa/team-head/dependant-onboarding/pending/${id}`,
  [Role.SENIOR_MANAGER_HR]: (id) => `/executive/dependant-onboarding/pending/${id}`,
  // Visa Team has no dependant onboarding page; it works from the LE batch.
  [Role.VISA_TEAM]: () => `/visa/team/le-workorder`,
};

interface NotifiableForm {
  id: string;
  candidateName: string;
  createdBy: string;
  linkedEmployeeId: string | null;
}

interface ActingUser {
  id: string;
  role: Role;
  email?: string;
}

interface AddDependantInput {
  relationWithCandidate: "SPOUSE" | "CHILDREN";
  passportNumber: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportNationality: string;
  passportFullName: string;
  gender?: "MALE" | "FEMALE" | "OTHER";
  dateOfBirth?: string;
  departureCountry?: string;
  applicantHeight?: number;
  identificationMarks?: string;
  naturalizationDate?: string;
  naturalizationPlace?: string;
  formerNationality?: string;
}

export class DependantOnboardingService {
  private dependantRepository = new DependantRepository();
  private workflowRepository = new WorkflowRepository();
  private userRepository = new UserRepository();
  private s3Service = new S3Service();
  private leWorkOrderService = new LeWorkOrderService();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private appNotificationService = new AppNotificationService();

  /** Called after the workflow change is saved, so a failure here is logged and never thrown. */
  private async notifyRole(
    form: NotifiableForm,
    role: string,
    payload: { title: string; message: string; event: string },
    alsoNotifyUserId?: string,
  ) {
    try {
      const employeeId = form.linkedEmployeeId as string;
      const employee = await this.dependantRepository.findEmployeeById(employeeId);
      const roles = role === Role.SENIOR_MANAGER_HR ? [role, ...SENIOR_MANAGER_HR_DELEGATES] : [role];
      const userIds = await Promise.all(
        roles.map((r) => getUserIdsByRole(r, employee?.divisionCode, employee?.subdivisionCode ?? undefined)),
      );
      const recipients = new Set([...userIds.flat(), ...(alsoNotifyUserId ? [alsoNotifyUserId] : [])]);

      await Promise.all(
        [...recipients].map((userId) =>
          this.appNotificationService.notifyUserById(userId, {
            ...payload,
            candidateId: employeeId,
            candidateName: form.candidateName,
            redirectUrl: NOTIFICATION_URL_BY_ROLE[role]?.(form.id),
          }),
        ),
      );
    } catch (error) {
      logger.error(`[DependantOnboarding] Failed to notify ${role} for form ${form.id}:`, error);
    }
  }

  private notifyPendingApproval(form: NotifiableForm, role: string) {
    return this.notifyRole(form, role, {
      title: "Dependant Onboarding Pending",
      message: `Dependant onboarding for ${form.candidateName} is pending your action.`,
      event: "DEPENDANT_ONBOARDING_PENDING",
    });
  }

  /** Notifies the initiator's role for the employee's division, and always the initiator. */
  private async notifyInitiator(form: NotifiableForm, payload: { title: string; message: string; event: string }) {
    const creator = await this.userRepository.findById(form.createdBy).catch(() => null);
    await this.notifyRole(form, creator?.role ?? Role.DIVISION_ER, payload, form.createdBy);
  }

  async addDependant(employeeId: string, data: AddDependantInput) {
    if (!ADDABLE_DEPENDANT_RELATIONS.includes(data.relationWithCandidate as RelationWithCandidate)) {
      throw new ErrorHandler("Only spouse and children can be added as dependants", 400);
    }

    const employee = await this.dependantRepository.findEmployeeById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const existingForm = await this.dependantRepository.findFormForEmployee(employeeId);
    if (existingForm) {
      throw new ErrorHandler("Dependant onboarding has already been initiated; no more dependants can be added", 400);
    }

    const existingCount = await this.dependantRepository.countDependants(employeeId);
    if (existingCount >= MAX_DEPENDANTS) {
      throw new ErrorHandler(`A maximum of ${MAX_DEPENDANTS} dependants is allowed per employee`, 400);
    }

    if (!hasMinPassportValidity(new Date(data.passportDateIssued), new Date(data.passportDateExpiry))) {
      throw new ErrorHandler(
        `Passport must have at least ${MIN_PASSPORT_VALIDITY_MONTHS} months validity remaining to process a one-year visa`,
        400,
      );
    }

    return this.dependantRepository.createDependant(employeeId, {
      relationWithCandidate: data.relationWithCandidate as RelationWithCandidate,
      passportNumber: data.passportNumber,
      passportPlaceIssued: data.passportPlaceIssued,
      passportDateIssued: new Date(data.passportDateIssued),
      passportDateExpiry: new Date(data.passportDateExpiry),
      passportNationality: data.passportNationality,
      passportFullName: data.passportFullName,
      gender: data.gender,
      dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      departureCountry: data.departureCountry,
      applicantHeight: data.applicantHeight,
      identificationMarks: data.identificationMarks,
      naturalizationDate: data.naturalizationDate ? new Date(data.naturalizationDate) : undefined,
      naturalizationPlace: data.naturalizationPlace,
      formerNationality: data.formerNationality,
    });
  }

  async getDependants(employeeId: string) {
    const employee = await this.dependantRepository.getEmployeeWithDependants(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const form = await this.dependantRepository.findFormForEmployee(employeeId);

    return {
      employeeId,
      dependants: employee.visaImmigration,
      onboarding: form,
    };
  }

  async updateDependant(id: string, data: Record<string, any>, user: ActingUser) {
    if (user.role !== Role.DIVISION_ER && user.role !== Role.DIVISION_HEAD) {
      throw new ErrorHandler("Only Division ER or Division Head can update dependant info", 403);
    }
    const dependant = await this.dependantRepository.findDependantById(id);
    if (!dependant) throw new ErrorHandler("Dependant not found", 404);

    if (data.passportDateIssued || data.passportDateExpiry) {
      const issued = data.passportDateIssued ? new Date(data.passportDateIssued) : dependant.passportDateIssued;
      const expiry = data.passportDateExpiry ? new Date(data.passportDateExpiry) : dependant.passportDateExpiry;
      if (!hasMinPassportValidity(issued, expiry)) {
        throw new ErrorHandler(
          `Passport must have at least ${MIN_PASSPORT_VALIDITY_MONTHS} months validity remaining to process a one-year visa`,
          400,
        );
      }
    }

    // Optional fields: an empty value clears the column.
    const optionalText = (value: string | undefined) => value || null;
    const optionalDate = (value: string | undefined) => (value ? new Date(value) : null);

    return this.dependantRepository.updateDependant(id, {
      ...(data.passportNumber && { passportNumber: data.passportNumber }),
      ...(data.passportPlaceIssued && { passportPlaceIssued: data.passportPlaceIssued }),
      ...(data.passportDateIssued && { passportDateIssued: new Date(data.passportDateIssued) }),
      ...(data.passportDateExpiry && { passportDateExpiry: new Date(data.passportDateExpiry) }),
      ...(data.passportNationality && { passportNationality: data.passportNationality }),
      ...(data.passportFullName && { passportFullName: data.passportFullName }),
      ...(data.gender && { gender: data.gender }),
      ...(data.dateOfBirth !== undefined && { dateOfBirth: optionalDate(data.dateOfBirth) }),
      ...(data.departureCountry !== undefined && { departureCountry: optionalText(data.departureCountry) }),
      ...(data.applicantHeight !== undefined && { applicantHeight: data.applicantHeight }),
      ...(data.identificationMarks !== undefined && { identificationMarks: optionalText(data.identificationMarks) }),
      ...(data.naturalizationDate !== undefined && { naturalizationDate: optionalDate(data.naturalizationDate) }),
      ...(data.naturalizationPlace !== undefined && { naturalizationPlace: optionalText(data.naturalizationPlace) }),
      ...(data.formerNationality !== undefined && { formerNationality: optionalText(data.formerNationality) }),
    });
  }

  async uploadDocuments(visaImmigrationId: string, files: Express.Multer.File[], user: ActingUser) {
    const dependant = await this.dependantRepository.findDependantById(visaImmigrationId);
    if (!dependant) throw new ErrorHandler("Dependant not found", 404);

    const uploaded = [];
    for (const file of files) {
      const fileBuffer = await fs.readFile(file.path);
      const s3Key = this.s3Service.generateEntityKey("visa-immigration", visaImmigrationId, file.fieldname);

      await this.s3Service.uploadFile({
        key: s3Key,
        body: fileBuffer,
        contentType: file.mimetype,
        metadata: {
          originalName: file.originalname,
          fieldName: file.fieldname,
          uploadedBy: user.id,
          uploadedAt: new Date().toISOString(),
        },
      });
      await fs.unlink(file.path);

      // Ownership is tracked via visaImmigrationId, so relation-specific field names
      // (e.g. PASSPORT-SPOUSE) normalize down to the base document type (PASSPORT),
      // same convention the main candidate onboarding upload uses.
      const documentType = FIELD_TO_DOCUMENT_TYPE[file.fieldname] ?? file.fieldname;

      const doc = await this.dependantRepository.addDependantDocument({
        employeeId: dependant.employeeId,
        visaImmigrationId,
        documentType,
        fileName: file.originalname,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      });
      uploaded.push(doc);
    }
    return uploaded;
  }

  async initiateOnboarding(employeeId: string, user: ActingUser) {
    if (user.role !== Role.DIVISION_ER && user.role !== Role.DIVISION_HEAD) {
      throw new ErrorHandler("Only Division ER or Division Head can initiate dependant onboarding", 403);
    }

    const employee = await this.dependantRepository.getEmployeeWithDependants(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    if (employee.visaImmigration.length === 0) {
      throw new ErrorHandler("No dependants found for this employee", 400);
    }

    const existingForm = await this.dependantRepository.findFormForEmployee(employeeId);
    if (existingForm) {
      throw new ErrorHandler("Dependant onboarding can only be initiated once per employee", 400);
    }

    const workflow = await this.workflowRepository.getWorkflowByCode(DEPENDANT_ONBOARDING_WORKFLOW_CODE);
    if (!workflow) {
      throw new ErrorHandler(`Workflow ${DEPENDANT_ONBOARDING_WORKFLOW_CODE} is not configured`, 500);
    }

    const creatorStep = await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: DEPENDANT_ONBOARDING_WORKFLOW_CODE,
      role: user.role,
    });

    const { form, nextStep } = await prisma.$transaction(async (txRaw) => {
      const tx = txRaw as unknown as Prisma.TransactionClient;

      const form = await this.workflowRepository.createOnboardingForm(
        {
          id: randomUUID(),
          candidateName: employee.fullName,
          candidateType: "EXPAT",
          applicantType: ApplicantType.DEPENDANT,
          workflowId: workflow.id,
          actedBy: user.id,
          linkedEmployeeId: employeeId,
        },
        tx,
      );

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder: creatorStep.stepOrder,
          role: user.role,
          action: "APPROVED",
          actedBy: user.id,
          comment: "Dependant onboarding initiated",
        },
        tx,
      );

      const nextStep = await this.workflowRepository.getNextStep(workflow.id, creatorStep.stepOrder, tx);
      if (nextStep) {
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: user.id,
          },
          tx,
        );
        await this.workflowRepository.updateFormStep(form.id, nextStep.stepOrder, tx);
      }

      return { form, nextStep };
    });

    if (nextStep) await this.notifyPendingApproval(form, nextStep.role);
    return form;
  }

  async listForRole(
    user: ActingUser,
    status: "pending" | "approved" | "reverted" | "corrections" | "total",
    search: string | undefined,
    page: number,
    limit: number,
  ) {
    const wfRole = effectiveWorkflowRole(user.role as Role);
    const step = await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: DEPENDANT_ONBOARDING_WORKFLOW_CODE,
      role: wfRole,
    });

    const { forms, total } = await this.dependantRepository.listByRoleAndStatus({
      role: wfRole,
      stepOrder: step.stepOrder,
      status,
      search,
      skip: (page - 1) * limit,
      take: limit,
    });

    return { forms, total, page, limit };
  }

  async getDetail(formId: string) {
    const form = await this.dependantRepository.getFormWithTransactions(formId);
    if (!form || form.applicantType !== ApplicantType.DEPENDANT) {
      throw new ErrorHandler("Dependant onboarding form not found", 404);
    }

    const employeeId = form.linkedEmployeeId as string;
    const employee = await this.dependantRepository.getEmployeeWithDependants(employeeId);

    return { form, employee };
  }

  /** Recommendation letter covers the employee + their dependants, but is filed
   *  under the employee's own documents — never against a specific dependant. */
  private async generateDependantRecommendationLetter(employeeId: string) {
    const employee = await this.dependantRepository.getEmployeeWithDependants(employeeId);
    if (!employee) return;

    const templatePath = path.resolve(__dirname, "../../visa/templates/Recommendation_Letter_LE.docx");

    const formatDateLocal = (date: Date | null | undefined) => {
      if (!date) return "";
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      return `${day}/${month}/${d.getFullYear()}`;
    };
    const toTitleCase = (str: string) => (str ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase() : "");

    const cedRaw = new Date(employee.contractEndDate);
    cedRaw.setDate(cedRaw.getDate() - 1);
    const ced = buildDateParts(cedRaw);

    const dependants = employee.visaImmigration.slice(0, MAX_DEPENDANTS);
    const depFields: Record<string, string> = {};
    for (let i = 1; i <= MAX_DEPENDANTS; i++) {
      const dep = dependants[i - 1];
      depFields[`sl_no_${i}`] = dep ? String(i) : "";
      depFields[`full_name_${i}`] = dep?.passportFullName ?? "";
      depFields[`dob_${i}`] = dep ? formatDateLocal(dep.dateOfBirth) : "";
      depFields[`nationality_${i}`] = dep?.passportNationality ?? "";
      depFields[`gender_${i}`] = dep ? toTitleCase(dep.gender ?? "") : "";
      depFields[`relation_${i}`] = dep ? toTitleCase(dep.relationWithCandidate ?? "") : "";
      depFields[`passport_no_${i}`] = dep?.passportNumber ?? "";
      depFields[`ced_${i}`] = dep ? `Till ${ced.day}` : "";
      depFields[`ced_suffix_${i}`] = dep ? ced.suffix : "";
      depFields[`ced_my_${i}`] = dep ? ced.monthyear : "";
    }

    const allPeople = [
      { name: employee.fullName, passport: employee.nicOrPassport },
      ...employee.visaImmigration.map((d) => ({
        name: d.passportFullName ?? "",
        passport: d.passportNumber ?? "",
      })),
    ];

    const leTableData: Record<string, string> = {};
    for (let i = 1; i <= 5; i++) {
      const person = allPeople[i - 1];
      leTableData[`f${i}_name`] = person?.name ?? "";
      leTableData[`p${i}_number`] = person?.passport ?? "";
      leTableData[`ced${i}`] = person ? `Till ${ced.day}` : "";
      leTableData[`ced_suffix${i}`] = person ? ced.suffix : "";
      leTableData[`ced_my${i}`] = person ? ced.monthyear : "";
    }

    const employeeWithNextRequestNo =
      await this.employeeMasterDataRepository.updateEmployeeRequestNo(employeeId);

    const docBuffer = await DocumentService.generatePdf(templatePath, {
      request_number: employeeWithNextRequestNo.requestNumber ?? "",
      ced: ced.day,
      ced_suffix: ced.suffix,
      ced_my: ced.monthyear,
      applicant_name: employee.fullName,
      passport_no: employee.nicOrPassport,
      dob: formatDateLocal(employee.dateOfBirth),
      nationality: employee.nationality,
      gender: toTitleCase(employee.gender ?? ""),
      mobile: employee.contactNumber,
      email: employee.email,
      ...depFields,
      ...leTableData,
    });

    const key = this.s3Service.generateEntityKey(
      "employees",
      employeeId,
      DOCUMENT_TYPES.RECOMMENDATION_LETTER,
    );
    await this.s3Service.uploadFile({
      key,
      body: docBuffer,
      contentType: "application/pdf",
    });

    await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
      documentType: DOCUMENT_TYPES.RECOMMENDATION_LETTER,
      fileName: `${DOCUMENT_TYPES.RECOMMENDATION_LETTER}-${employee.fullName}.pdf`,
      fileKey: key,
      fileSize: docBuffer.length,
      mimeType: "application/pdf",
      isApproved: true,
    });
  }

  private async assertPendingForRole(formId: string, user: ActingUser) {
    const form = await this.workflowRepository.getOnboardingForm(formId);
    if (!form || form.applicantType !== ApplicantType.DEPENDANT) {
      throw new ErrorHandler("Dependant onboarding form not found", 404);
    }

    if (["APPROVED", "REJECTED", "CANCELLED"].includes(form.status as string)) {
      throw new ErrorHandler("This form has already been finalized and cannot be acted upon", 400);
    }

    const currentStep = await this.workflowRepository.getWorkFlowStepByCurrentStep(
      form.currentStepOrder,
      form.workflowId,
    );
    if (!currentStep || currentStep.role !== effectiveWorkflowRole(user.role as Role)) {
      throw new ErrorHandler(`This form is not currently pending your review`, 400);
    }

    // Ensure the latest transaction at this step is PENDING (not already approved/returned).
    const latestStepTx = (form.transactions as Array<{ stepOrder: number; action: string; actedAt: Date }>)
      .filter((tx) => tx.stepOrder === form.currentStepOrder)
      .sort((a, b) => new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime())[0];
    if (!latestStepTx || latestStepTx.action !== "PENDING") {
      throw new ErrorHandler("This form is not currently pending your review", 400);
    }

    return { form, currentStep };
  }

  async approve(formId: string, user: ActingUser, comment?: string) {
    const { form, currentStep } = await this.assertPendingForRole(formId, user);

    await this.workflowRepository.createApprovalTransaction({
      formId,
      stepOrder: currentStep.stepOrder,
      role: user.role,
      action: "APPROVED",
      actedBy: user.id,
      comment,
    });

    // Visa Team Head approved → generate the recommendation letter for the
    // employee + dependants and file it under the employee's own documents.
    if (currentStep.role === Role.VISA_TEAM_HEAD && form.linkedEmployeeId) {
      await this.generateDependantRecommendationLetter(form.linkedEmployeeId);
    }

    const nextStep = await this.workflowRepository.getNextStep(form.workflowId, currentStep.stepOrder);

    // Final step — no more steps after this.
    if (!nextStep) {
      await this.workflowRepository.updateFormStatus(formId, "APPROVED");
      await this.notifyInitiator(form, {
        title: "Dependant Onboarding Completed",
        message: `Dependant onboarding for ${form.candidateName} has been completed.`,
        event: "DEPENDANT_ONBOARDING_COMPLETED",
      });
      return { status: "APPROVED" };
    }

    // Senior Manager HR approved → add to LE batch and advance to VISA_TEAM.
    if (nextStep.role === Role.VISA_TEAM) {
      if (form.linkedEmployeeId) {
        const employee = await prisma.employee.findUnique({
          where: { id: form.linkedEmployeeId },
          select: { id: true, divisionCode: true, subdivisionCode: true },
        });
        if (employee) {
          await this.leWorkOrderService.addEmployeeToDependantBatch({
            employeeId: employee.id,
            divisionCode: employee.divisionCode,
            subdivisionCode: employee.subdivisionCode,
            createdBy: user.id,
          });
        }
      }
    }

    await this.workflowRepository.createApprovalTransaction({
      formId,
      stepOrder: nextStep.stepOrder,
      role: nextStep.role,
      action: "PENDING",
      actedBy: user.id,
    });
    await this.workflowRepository.updateFormStep(formId, nextStep.stepOrder);
    await this.notifyPendingApproval(form, nextStep.role);
    if (nextStep.role === Role.VISA_TEAM) {
      await this.notifyInitiator(form, {
        title: "Dependant Onboarding Approved",
        message: `Dependant onboarding for ${form.candidateName} has been approved and sent to the Visa Team.`,
        event: "DEPENDANT_ONBOARDING_APPROVED",
      });
    }
    return { status: "IN_PROGRESS" };
  }

  async reject(formId: string, user: ActingUser, comment: string) {
    if (!comment) throw new ErrorHandler("Comment is required", 400);
    const { form, currentStep } = await this.assertPendingForRole(formId, user);

    await this.workflowRepository.createApprovalTransaction({
      formId,
      stepOrder: currentStep.stepOrder,
      role: user.role,
      action: "REJECTED",
      actedBy: user.id,
      comment,
    });
    await this.workflowRepository.updateFormStatus(formId, "REJECTED");
    await this.notifyInitiator(form, {
      title: "Dependant Onboarding Rejected",
      message: `Dependant onboarding for ${form.candidateName} has been rejected. Please review the comments.`,
      event: "DEPENDANT_ONBOARDING_REJECTED",
    });
    return { status: "REJECTED" };
  }

  async requestCorrection(formId: string, user: ActingUser, comment: string) {
    if (!comment) throw new ErrorHandler("Comment is required", 400);
    const { form, currentStep } = await this.assertPendingForRole(formId, user);

    await this.workflowRepository.createApprovalTransaction({
      formId,
      stepOrder: currentStep.stepOrder,
      role: user.role,
      action: "RETURNED",
      actedBy: user.id,
      comment,
    });

    const creator = await this.userRepository.findById(form.createdBy);
    const creatorStep = await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: DEPENDANT_ONBOARDING_WORKFLOW_CODE,
      role: creator?.role as string,
    });

    await this.workflowRepository.createApprovalTransaction({
      formId,
      stepOrder: creatorStep.stepOrder,
      role: creatorStep.role,
      action: "PENDING",
      actedBy: user.id,
      comment,
    });

    await this.workflowRepository.updateFormStep(formId, creatorStep.stepOrder);
    await this.notifyInitiator(form, {
      title: "Dependant Onboarding Correction Requested",
      message: `A correction has been requested on dependant onboarding for ${form.candidateName}. Please review the comments and update the details.`,
      event: "DEPENDANT_ONBOARDING_CORRECTION_REQUESTED",
    });
    return { requestedCorrection: true };
  }

  async resolveCorrection(formId: string, user: ActingUser) {
    const form = await this.workflowRepository.getOnboardingForm(formId);
    if (!form || form.applicantType !== ApplicantType.DEPENDANT) {
      throw new ErrorHandler("Dependant onboarding form not found", 404);
    }

    const returnedTx = await this.workflowRepository.getLastReturnedTransaction(formId);
    if (!returnedTx) return { alreadyAdvanced: true };

    const resolvingStep = await this.workflowRepository.getWorkFlowStepByCurrentStep(
      form.currentStepOrder,
      form.workflowId,
    );
    if (!resolvingStep || resolvingStep.role !== user.role) {
      throw new ErrorHandler(`This dependant onboarding is not awaiting your (${user.role}) correction`, 400);
    }

    const targetStepOrder = returnedTx.stepOrder;
    const targetStep = await this.workflowRepository.getWorkFlowStepByCurrentStep(targetStepOrder, form.workflowId);
    if (!targetStep) throw new ErrorHandler("Target workflow step not found", 404);

    await prisma.$transaction(async (txRaw) => {
      const tx = txRaw as unknown as Prisma.TransactionClient;

      await this.workflowRepository.createApprovalTransaction(
        {
          formId,
          stepOrder: resolvingStep.stepOrder,
          role: user.role,
          action: "APPROVED",
          actedBy: user.id,
          comment: "Correction resolved – documents updated",
        },
        tx,
      );

      await this.workflowRepository.createApprovalTransaction(
        {
          formId,
          stepOrder: targetStepOrder,
          role: targetStep.role,
          action: "PENDING",
          actedBy: user.id,
          comment: "Awaiting re-review after correction",
        },
        tx,
      );

      await this.workflowRepository.updateFormStep(formId, targetStepOrder, tx);
    });

    await this.notifyPendingApproval(form, targetStep.role);
    return { resolved: true };
  }
}
