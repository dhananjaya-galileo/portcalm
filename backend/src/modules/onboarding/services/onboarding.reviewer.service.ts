import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import { CandidateRepository } from "../repositories/candidate.repository";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";



import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { AppNotificationService, PENDING_REDIRECT_BY_ROLE } from "./onboarding.notification.service";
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
import { LocalContractService } from "../../templateEngine/services/localContract.service";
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
  formatShift,
  periodLabel,
  probationLabel,
  salaryInWords,
} from "../../../utils/date";
import { CandidateService } from "./candidate.service";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { DivisionHeadApprovalService } from "../../hris/services/division-head-approval.service";

import { DepartmentRepository } from "../repositories/department.repository";
import { EmployeeMasterDataService } from "../../employeeMasterData/services/employeeMasterData.service";
import { mapCandidateToEmployeeInput } from "../../employeeMasterData/dtos/employeeMasterData.mapper";
import { capitalizeWords, splitAddress } from "../../../utils/stringFormat.util";
import { assertCandidateWorkflowActive } from "../utils/workflowGuards";

export class OnboardingReviewerService extends BaseService {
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
  private hrisApprovalService = new DivisionHeadApprovalService();

  async getSidebarStats() {
    let offerAccepted = 0;
    try {
      const acceptedOfferTxs = await prisma.approvalTransaction.findMany({
        where: {
          role: Role.CANDIDATE,
          action: "APPROVED",
        },
        select: { formId: true },
        distinct: ["formId"],
      });

      const acceptedFormIds = acceptedOfferTxs.map((tx) => tx.formId);

      if (acceptedFormIds.length > 0) {
        offerAccepted = await prisma.candidate.count({
          where: {
            id: { in: acceptedFormIds },
            isDeleted: false,
            divisionErMarkJoined: true,
            onBoardingReviewerConfirmed: false,
          },
        });
      }
    } catch (err) {
      console.error("OnboardingReviewer sidebar stats error:", err);
      offerAccepted = 0;
    }

    return { offerAccepted };
  }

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

      if (!form) throw new ErrorHandler("Form not found", 404);

      await assertCandidateWorkflowActive(this.workflowRepository, candidateId, tx);

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const currentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form.workflowId as string,
          tx,
        );

      if (currentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

      // ✅ Mark current step APPROVED
      const updatedTransaction =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateId,
            stepOrder: currentWorkflowRole.stepOrder,
            role: approvedBy.role,
            action: "APPROVED",
            actedBy: approvedBy.id,
            comment,
          },
          tx,
        );

      // ✅ Get next workflow step dynamically
      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedTransaction.stepOrder,
        tx,
      );

      if (nextStep) {
        // 🔹 Create next pending step
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );

        await this.workflowRepository.updateFormStatus(
          form.id,
          "IN_PROGRESS",
          tx,
        );

        await this.workflowRepository.updateFormStep(
          form.id,
          nextStep.stepOrder,
          tx,
        );

        // 🔔 🔥 SEND NOTIFICATION TO NEXT ROLE
        await this.appNotificationService.notifyRole(nextStep.role, {
          title: "Candidate Awaiting Your Approval",
          message: `${candidate.fullName} is pending your approval after being reviewed by ${approvedBy.name}.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "NEXT_APPROVAL_STEP",
          divisionCode: candidate.divisionCode,
          redirectUrl: PENDING_REDIRECT_BY_ROLE[nextStep.role]?.(candidateId, candidate.fullName),
        });
      } else {
        // 🔹 Final approval (GM stage)
        await this.workflowRepository.updateFormStatus(form.id, "APPROVED", tx);

        // Activate the rejoin user account when isHrbpRequired is false (HRBP gate was skipped)
        // (When isHrbpRequired is true the account is activated at the HRBP approval step instead)
        const isRejoin = !!(form as any).isRejoin;
        const isHrbpRequired = !!(form as any).isHrbpRequired;
        if (isRejoin && !isHrbpRequired && candidate.email) {
          await prisma.user.updateMany({
            where: { email: candidate.email, isDeleted: false },
            data: { isActive: true },
          });
        }

        // 🔔 Notify Candidate onboarding completed
        await this.appNotificationService.notifyRole(Role.CANDIDATE, {
          title: "Onboarding Completed",
          message: `Congratulations ${candidate.fullName}, your onboarding has been fully approved by ${approvedBy.name}.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "ONBOARDING_COMPLETED",
        });
      }

      return updatedTransaction;
    });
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

    if (!form) throw new ErrorHandler("Form not found", 404);

    await assertCandidateWorkflowActive(this.workflowRepository, candidateId);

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

    if (!comment) {
      throw new ErrorHandler("Comment is required", 400);
    }

    // 🔍 Get candidate details (for name in notification)
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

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

  async confirmOnboardingReviewer(
    candidateId: string,
    _loggedInUserName?: string,
  ) {
    new LocalContractService();
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    await assertCandidateWorkflowActive(this.workflowRepository, candidateId);

    const employeeRole = await this.rolesRepository.findByName(Role.EMPLOYEE);
    if (!employeeRole) {
      throw new ErrorHandler("Employee role not found in system", 500);
    }

    if (!candidate.email) {
      throw new ErrorHandler("Candidate email is required", 400);
    }

    const user = await this.userRepository.findByEmail(candidate.email);
    if (!user) {
      throw new ErrorHandler("No user account found for candidate email", 404);
    }

    if (!candidate.divisionErMarkJoined) {
      throw new ErrorHandler("Division ER must mark joined first", 400);
    }

    const joiningConfirmation = await this.candidateRepo.getJoiningConfirmation(candidateId);

    if (!joiningConfirmation?.divisionHeadConfirmed) {
      throw new ErrorHandler("Division Head must confirm first", 400);
    }

    if (!joiningConfirmation?.hrbpConfirmed) {
      throw new ErrorHandler("HRBP must confirm first", 400);
    }

    if (candidate.onBoardingReviewerConfirmed) {
      throw new ErrorHandler("Onboarding already confirmed", 409);
    }

    const getDesignation = await this.departmentRepository.getDesignationById(
      candidate.designationId,
    );

    const division = await this.divisionService.getDivisionByDivisionCode(
      candidate.divisionCode,
    );

    

    const templatePath = path.resolve(
      __dirname,
      "../templates/Local_General_Contract.docx",
    );

    let salutationName = candidate.calledName;
    if (candidate.gender === "MALE") {
      salutationName = `Sir`;
    } else if (candidate.gender === "FEMALE") {
      salutationName = `Madam`;
    } else {
      salutationName = `Sir/Madam`;
    }

    const subDivision = candidate.subdivisionCode
      ? await this.divisionService.getSubDivisionByLobCode(
        candidate.subdivisionCode,
      )
      : null;

    if (!candidate.joiningDate) {
      throw new ErrorHandler("Candidate joining date is required", 400);
    }

    const joinDate = buildDateParts(new Date(candidate.joiningDate));
    const contractEndDateRaw = new Date(candidate.contractEndDate);
    contractEndDateRaw.setDate(contractEndDateRaw.getDate() - 1);
    const contractEndDate = buildDateParts(contractEndDateRaw);

    const docxBuffer = await DocumentService.generateDocxBuffer(templatePath, {
      jd: joinDate.day,
      jd_suffix: joinDate.suffix,
      jd_my: joinDate.monthyear,
      full_name: capitalizeWords(candidate.fullName),
      address: splitAddress(candidate.permanentAddress || ""),
      salutation: salutationName,
      designation: getDesignation?.title || "",
      position: getDesignation?.title || "",
      main_division: division?.companyName || "",
      period: periodLabel(
        candidate.joiningDate,
        candidate.contractEndDate,
      ),
      ced: contractEndDate.day,
      ced_suffix: contractEndDate.suffix,
      ced_my: contractEndDate.monthyear,
      salary: candidate.basicSalary ? formatSalary(candidate.basicSalary) : "",
      salary_in_words: candidate.basicSalary
        ? salaryInWords(candidate.basicSalary)
        : "",
      probation_period: probationLabel(Number(candidate.probationPeriod) || 0),
      work_location: candidate.workLocation || "",
      working_hr: subDivision?.shiftTime?.length
        ? formatShift(subDivision.shiftTime)
        : [],
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>"
    });

    const s3Key = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await this.candidateRepo.addCandidateDocument(candidateId, {
      documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      fileName: `${DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT}`,
      fileKey: s3Key,
      fileSize: docxBuffer.length,
      mimeType: "application/pdf",
    });

    // ===========================
    // TRANSACTION
    // ===========================

    // Check if this is a rejoin so we can update instead of create the Employee record
    // Employee.id === Candidate.id always, so candidateId is sufficient — no need for linkedEmployeeId
    const onboardingForm = await this.workflowRepository.getOnboardingForm(candidateId);
    const isRejoin = !!(onboardingForm as any)?.isRejoin;

    const result = await this.executeInTransaction(async (tx) => {
      await this.candidateRepo.confirmOnboardingReviewer(candidateId, tx);

      await this.candidateRepo.update(candidateId, { activeCarder: true }, tx);

      await this.userRolesRepository.removeAllRolesFromUser(user.id, tx);

      await this.userRolesRepository.create(
        {
          userId: user.id,
          roleId: employeeRole.id,
        },
        tx,
      );

      await this.userRepository.update(user.id, { role: Role.EMPLOYEE }, tx);

      const employeeInput = mapCandidateToEmployeeInput(candidate);

      if (isRejoin) {
        // Rejoin: update the existing Employee record + assign new employeeNo/employeeId
        // Employee.id === candidateId, so we pass candidateId directly
        await this.employeeMasterDataService.updateEmployeeForRejoin(candidateId, employeeInput, tx);
      } else {
        // New candidate: create a fresh Employee record
        await this.employeeMasterDataService.createEmployee(employeeInput, tx);
      }

      return {
        message: "Onboarding confirmed and candidate activated as employee",
      };
    });

    // ====================================================
    // 🔔 AFTER SUCCESS → Notify GM for Final Approval
    // ====================================================

    await this.appNotificationService.notifyRole(Role.GM, {
      title: "Candidate Pending Final Approval",
      message: `${candidate.nameWithInitials} is ready for your final approval.`,
      candidateId: candidateId,
      event: "PENDING_GM_APPROVAL",
      redirectUrl: `/executive/gm-approvals`,
      divisionCode: candidate.divisionCode,
    });

    // 🔥 Update sidebar stats for roles that track "Offer Accepted" / joined candidates
    try {
      const stats = await this.hrisApprovalService.getSidebarStats();
      emitSidebarStatsUpdate(
        [Role.HR_MANAGER, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER],
        stats
      );
    } catch (err) {
      console.error("[OnboardingReviewerService] Failed to emit sidebar stats update:", err);
    }

    return result;
  }

  /**
   * Onboarding Reviewer can update the joining date at any time, with no
   * day-window restriction (unlike Division ER/Head). Before onboarding is
   * confirmed the record still lives on the Candidate; afterwards it lives
   * on the Employee record (Employee.id === Candidate.id).
   */
  async updateJoiningDate(candidateId: string, joiningDate: Date) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (candidate.onBoardingReviewerConfirmed) {
      return await this.employeeMasterDataService.updateJoiningDate(
        candidateId,
        joiningDate,
      );
    }

    return await this.candidateRepo.update(candidateId, { joiningDate });
  }
}
