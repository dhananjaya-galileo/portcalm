import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import { CandidateRepository } from "../repositories/candidate.repository";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";



import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { UserRepository } from "../../user/repositories/user.repository";
import { RolesRepository } from "../../user/repositories/roles.repository";
import { UserRolesRepository } from "../../user/repositories/userRoles.repository";

import { S3Service } from "../../../services/s3.service";
// import { OfferLetterService } from "../../visa-reports/services/offerLetter.service";
// import { GenerateOfferLetterDto } from "../../visa-reports/dtos/offerLetter.dto";
// import { LocalContractService } from "../../contractsReports/services/localContract.service";
// import { ContractData } from "../../contractsReports/dtos/create-contract.dto";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { OfferLetterService } from "../../templateEngine/services/offerLetter.service";
import * as path from "path";
import { DepartmentService } from "./department.service";
import { DivisionService } from "./division.service";
import { OfferLetterChangeRequestService } from "./offerLetterChangeRequest.service";
import {
  CandidateEventType,
  EventStatus,
} from "../../../../prisma/generated/prisma/enums";
import { DocumentService } from "../../templateEngine/services/document.service";
import {
  buildDateParts,
  formatSalary,
  getContractPeriodInWords,
  salaryInWords,
} from "../../../utils/date";
import { CandidateService } from "./candidate.service";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";

import { DepartmentRepository } from "../repositories/department.repository";
import { EmployeeMasterDataService } from "../../employeeMasterData/services/employeeMasterData.service";
import { AppNotificationService } from "./onboarding.notification.service";
import { splitAddress } from "../../../utils/stringFormat.util";
import { prisma } from "../../../lib/prisma";

export class OnboardingApproverService extends BaseService {
  // private repository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private userRepository = new UserRepository();
  private candidateRepo = new CandidateRepository();
  private offerLetterService = new OfferLetterService();
  private s3Service = new S3Service();
  private candidateService = new CandidateService();
  private departmentService = new DepartmentService();
  private divisionService = new DivisionService();
  private leWorkOrderService = new LeWorkOrderService();
  private departmentRepository = new DepartmentRepository();
  private rolesRepository = new RolesRepository();
  private userRolesRepository = new UserRolesRepository();
  private employeeMasterDataService = new EmployeeMasterDataService();
  private appNotificationService = new AppNotificationService();

  async getReview(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    return candidate;
  }

  async approve(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    return this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );

      if (!form) throw new ErrorHandler("Candidate not found", 400);

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      // console.log(form?.workflowId);
      // console.log(currentStep?.currentStepOrder);

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form?.workflowId as string,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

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

      if (!form) {
        throw new ErrorHandler("Form not found", 404);
      }

      // await this.workflowRepository.updateFormStatus(
      //   updatedCandidate.formId,
      //   "IN_PROGRESS",
      // );
      // await this.workflowRepository.updateFormStep(updatedCandidate.formId, getStep.stepOrder);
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
            // comment,
          },
          tx,
        );
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "IN_PROGRESS",
          tx,
        );
        await this.workflowRepository.updateFormStep(
          updatedCandidate.formId,
          nextStep.stepOrder,
          tx,
        );
      } else {
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "APPROVED",
          tx,
        );
      }

      await this.regenerateOfferLetterDocument(candidateId, tx);

      await this.appNotificationService.notifyRole(
        Role.SENIOR_MANAGER_HR,
        {
          title: "Candidate Awaiting Your Approval",
          message: `${candidate.fullName} is pending your approval after being approved by ${approvedBy.name}.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "NEXT_APPROVAL_STEP",
          redirectUrl: `/executive/sm-hr-approvals`,
        },
      );
      // Example: pretend DB update succeeded
      return updatedCandidate;
    });
  }

  /**
   * Regenerates the LOCAL offer letter DOCX for a candidate from their
   * current field values and re-uploads it, reusing the existing
   * CandidateDocument's S3 key when one exists so it overwrites in place.
   * Shared by the initial onboarding approval step and by the offer letter
   * change-request flow, which needs to regenerate the letter after Division
   * ER applies an approved change.
   */
  async regenerateOfferLetterDocument(
    candidateId: string,
    tx: Prisma.TransactionClient,
  ): Promise<{ fileKey: string; fileSize: number }> {
    const candidate = await this.candidateRepo.findById(candidateId, tx);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const getDesignation = await this.departmentRepository.getDesignationById(
      candidate.designationId,
    );

    // Determine salutation based on gender and marital status
    let salutationName = candidate.calledName;
    if (candidate.gender === "MALE") {
      salutationName = `Sir`;
    } else if (candidate.gender === "FEMALE") {
      salutationName = `Madam`;
    } else {
      salutationName = `Sir/Madam`;
    }

    const monthlySalary = Number(candidate.basicSalary ?? 0);
    const contractPeriod = getContractPeriodInWords(
      candidate.commencementDate,
      candidate.contractEndDate,
    );

    const templatePath = path.resolve(
      __dirname,
      "../templates/Local_Offer_Letter.docx",
    );
    const issueDate = buildDateParts(new Date());
    const startDate = buildDateParts(new Date(candidate.commencementDate));

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      full_name: candidate.nameWithInitials,
      address_line_1: splitAddress(candidate.permanentAddress || ""),
      address_line_2: "",
      salutation_name: salutationName,
      designation: getDesignation?.title ?? candidate.positionAppliedFor,
      sd: startDate.day,
      sd_suffix: startDate.suffix,
      sd_my: startDate.monthyear,
      monthly_salary: formatSalary(monthlySalary),
      monthly_salary_in_words: salaryInWords(monthlySalary),
      contract_period: contractPeriod,
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
      candidate_name: "<%candidate_name%>",
      commencement_date: "<%commencement_date%>",
      acceptance_date: "<%acceptance_date%>",
      candidate_signature: "<%candidate_signature%>",
    });

    // Reuse the existing offer letter's S3 key if this candidate already has
    // one, so regenerating (e.g. after a correction, or an approved change
    // request) overwrites the same object in place instead of uploading to a
    // new key and leaving the old one orphaned.
    const existingOfferLetter =
      await this.candidateRepo.findCandidateDocumentByType(
        candidateId,
        DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
        undefined,
        tx,
      );

    // If an offer letter change request is currently PENDING, preserve the old
    // offer letter in S3 and record its key in previousFormState so the
    // candidate keeps seeing the original offer letter until Senior Manager HR
    // signs & reissues the revised one (or until rejection restores it).
    const activeChangeReq = await tx.candidateOfferLetterChangeRequest.findFirst({
      where: {
        event: {
          candidateId,
          eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
          status: EventStatus.PENDING,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    let generatedOfferLetterKey: string;
    if (activeChangeReq && existingOfferLetter?.fileKey) {
      const prevState =
        (activeChangeReq.previousFormState as Record<string, unknown> | null) ?? {};
      if (!prevState.previousOfferLetterKey) {
        await tx.candidateOfferLetterChangeRequest.update({
          where: { id: activeChangeReq.id },
          data: {
            previousFormState: {
              ...prevState,
              previousOfferLetterKey: existingOfferLetter.fileKey,
            } as unknown as Prisma.InputJsonValue,
          },
        });
      }
      generatedOfferLetterKey = this.s3Service.generateEntityKey(
        "candidates",
        candidateId,
        DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
      );
    } else {
      generatedOfferLetterKey =
        existingOfferLetter?.fileKey ??
        this.s3Service.generateEntityKey(
          "candidates",
          candidateId,
          DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
        );
    }

    await this.s3Service.uploadFile({
      key: generatedOfferLetterKey,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    // fileKey matches the existing row when there is one, so this upsert
    // updates it in place instead of adding another one.
    await this.candidateRepo.addCandidateDocument(
      candidateId,
      {
        documentType: DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
        fileName: `${DOCUMENT_TYPES.OFFER_LETTER_LOCAL}`,
        fileKey: generatedOfferLetterKey,
        fileSize: docxBuffer.length,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
      undefined,
      tx,
    );

    return { fileKey: generatedOfferLetterKey, fileSize: docxBuffer.length };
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

    const activeChangeRequest = await prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
        status: EventStatus.PENDING,
      },
    });
    if (activeChangeRequest) {
      const changeRequestService = new OfferLetterChangeRequestService();
      return changeRequestService.rejectChangeRequest(
        candidateId,
        rejectedBy,
        comment,
      );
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
    rejectedBy: { id: string; role: Role; email: string; name: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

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

    const activeChangeRequest = await prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
        status: EventStatus.PENDING,
      },
    });
    if (activeChangeRequest) {
      const changeRequestService = new OfferLetterChangeRequestService();
      return changeRequestService.rejectChangeRequest(
        candidateId,
        rejectedBy,
        comment,
      );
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

    const getOnboardingForm =
      await this.workflowRepository.getOnboardingForm(candidateId);

    const getUser = await this.userRepository.findById(
      getOnboardingForm?.createdBy as string,
    );

    const getStep = await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: getOnboardingForm?.workflow.code as string,
      role: getUser?.role as string,
    });

    await this.workflowRepository.createApprovalTransaction({
      formId: candidateId,
      stepOrder: getStep.stepOrder,
      role: getStep.role,
      action: "PENDING",
      actedBy: rejectedBy.id,
      comment,
    });

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    // await this.workflowRepository.updateFormStatus(
    //   updatedCandidate.formId,
    //   "IN_PROGRESS",
    // );
    await this.workflowRepository.updateFormStep(
      updatedCandidate.formId,
      getStep.stepOrder,
    );

    await this.appNotificationService.notifyCorrectionRequested(
      getOnboardingForm?.createdBy as string,
      {
        id: candidateId,
        fullName: candidate.fullName,
        nameWithInitials: candidate.nameWithInitials,
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode,
      },
      { name: rejectedBy.name },
    );

    return updatedCandidate;
  }
}
