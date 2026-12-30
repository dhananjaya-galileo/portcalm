import { CandidateRepository } from "../repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";



import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { UserRepository } from "../../user/repositories/user.repository";

import { S3Service } from "../../../services/s3.service";
// import { OfferLetterService } from "../../visa-reports/services/offerLetter.service";
// import { GenerateOfferLetterDto } from "../../visa-reports/dtos/offerLetter.dto";
// Temporarily unused while the contract email is disabled (PP-1334) — restore with it.
// import { emailQueueService } from "../../../services/queues/emailQueue.service";
// import { ContractData } from "../../contractsReports/dtos/create-contract.dto";
// import { LocalContractService } from "../../contractsReports/services/localContract.service";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { OfferLetterService } from "../../templateEngine/services/offerLetter.service";
import { LocalContractService } from "../../templateEngine/services/localContract.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { AppNotificationService } from "./onboarding.notification.service";
import { UserSignService } from "../../user/services/userSign.service";

export class GmService extends BaseService {
  private candidateRepository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private userRepository = new UserRepository();
  private candidateRepo = new CandidateRepository();
  private offerLetterService = new OfferLetterService();
  private s3Service = new S3Service();
  private localContractService = new LocalContractService();
  private divisionRepository = new DivisionsRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private appNotificationService = new AppNotificationService();
  private userRepo = new UserRepository();
  private userSignService = new UserSignService();

  async getReview(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    return candidate;
  }

  async GmApprove(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
    _signedFile?: Express.Multer.File,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (!candidate.divisionErMarkJoined) {
      throw new ErrorHandler("Pending Division ER to mark joined", 401);
    }

    if (!candidate.onBoardingReviewerConfirmed) {
      throw new ErrorHandler("Pending Onboarding Reviewer to confirm", 401);
    }

    const generalContractDoc = await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
      DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      candidateId, // Employee.id === Candidate.id
    );

    if (!generalContractDoc?.isApproved) {
      throw new ErrorHandler("General Employment Contract is not approved yet", 401);
    }

    const approver = await this.userRepository.findById(approvedBy.id);
    if (!approver) {
      throw new ErrorHandler("Approver not found", 404);
    }
    await this.userRepository.findUserRoleDisplayName(approvedBy.id);

    const isApproved =
      await this.workflowRepository.isOnboardingFormApproved(candidateId);

    if (isApproved) {
      throw new ErrorHandler("Candidate is already approved", 400);
    }

    const approvedTransaction = await this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );

      if (!form) throw new ErrorHandler("Form not found", 404);

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const currentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form.workflowId,
          tx,
        );

      if (currentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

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

      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedTransaction.stepOrder,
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
          },
          tx,
        );

        await this.workflowRepository.updateFormStatus(
          updatedTransaction.formId,
          "IN_PROGRESS",
          tx,
        );

        await this.workflowRepository.updateFormStep(
          updatedTransaction.formId,
          nextStep.stepOrder,
          tx,
        );
      } else {
        await this.workflowRepository.updateFormStatus(
          updatedTransaction.formId,
          "APPROVED",
          tx,
        );
      }

      // ==========================================
      // 🔥 Generate & Sign General Contract
      // ==========================================
      /*
      const offerLetterDoc = candidate.documents
        ?.filter((doc) => doc.documentType === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT)
        .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())[0];

      const key = offerLetterDoc?.fileKey ?? "";

      const { buffer: docxBuffer } = await this.s3Service.getFileByKey(key);

      const isPdf =
        docxBuffer[0] === 0x25 &&
        docxBuffer[1] === 0x50 &&
        docxBuffer[2] === 0x44 &&
        docxBuffer[3] === 0x46;
      if (isPdf) return;

      const tempDocxPath = path.resolve(
        __dirname,
        `temp_contract_${randomUUID()}.docx`,
      );

      fs.writeFileSync(tempDocxPath, docxBuffer);

      let signatureTempPath: string | undefined;

      if (signedFile) {
        const fileBuffer = await fs.promises.readFile(signedFile.path);
        signatureTempPath = path.resolve(
          __dirname,
          `temp_gm_sign_${randomUUID()}.png`,
        );
        fs.writeFileSync(signatureTempPath, fileBuffer);
      } else {
        // Auto-fetch sign from profile (same as Senior Manager HR)
        const profileSignBuffer = await this.userSignService.getUserSignBuffer(
          approvedBy.id,
        );
        if (profileSignBuffer) {
          signatureTempPath = path.resolve(
            __dirname,
            `temp_gm_sign_${randomUUID()}.png`,
          );
          fs.writeFileSync(signatureTempPath, profileSignBuffer);
        } else {
          throw new ErrorHandler(
            "Please upload your signature in the Profile section first.",
            400,
          );
        }
      }

      const signedPdfBuffer = await DocumentService.generatePdfWithSignature(
        tempDocxPath,
        { sign_name: approver.name || "", sign_deg: approverRoleDisplayName || "" }, // Pass the approver's name and designation for placeholder replacement
        signatureTempPath ? { sign: signatureTempPath } : undefined,
      );

      if (!signedPdfBuffer || signedPdfBuffer.length === 0) {
        throw new ErrorHandler("Error while signing general process contract", 400);
      }

      // Clean up temp files
      try { fs.unlinkSync(tempDocxPath); } catch { }
      if (signatureTempPath) { try { fs.unlinkSync(signatureTempPath); } catch { } }
      if (signedFile?.path) { try { fs.unlinkSync(signedFile.path); } catch { } }

      await this.s3Service.uploadFile({
        key,
        body: signedPdfBuffer,
        contentType: "application/pdf",
      });

      await this.employeeMasterDataRepository.addEmployeeDocument(
        candidateId,
        {
          documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
          fileName: "General Employment Contract.pdf",
          fileKey: key,
          mimeType: "application/pdf",
          isApproved: true,
          contractEndDate: candidate.contractEndDate ?? undefined,
        },
        undefined,
        tx,
      );
      */

      // ==========================================
      // 🧹 Cleanup
      // ==========================================
      /*
      if (fs.existsSync(tempDocxPath)) {
        fs.unlinkSync(tempDocxPath);
      }

      if (signatureTempPath && fs.existsSync(signatureTempPath)) {
        fs.unlinkSync(signatureTempPath);
      }
      */

      return updatedTransaction;
    });

    // The approval is committed. Slow or failing side effects (S3 download, e-mail queue,
    // candidate notification) run after the transaction and must not turn a committed
    // approval into a reported failure (PP-1337).
    // TEMPORARILY DISABLED (PP-1334 / PP-1184): contracts for the pending
    // GM HR candidates were printed and signed manually, so the
    // system-generated contract must not be emailed while they are approved.
    // Re-enable once the client confirms the approvals are done.
    /*
    try {
      const { buffer: approvedContractBuffer } = await this.s3Service.getFileByKey(
        generalContractDoc.fileKey,
      );

      await emailQueueService.queueContractSend({
        email: candidate.email,
        recipientName: candidate.fullName,
        companyName: "Port City BPO",
        contractType: candidate.employmentType ?? "",
        startDate: candidate.commencementDate
          ? candidate.commencementDate.toISOString().split("T")[0]
          : "",
        endDate: candidate.contractEndDate
          ? candidate.contractEndDate.toISOString().split("T")[0]
          : "",
        attachmentBuffer: approvedContractBuffer.toString("base64"),
        attachmentFilename: "General Employment Contract.pdf",
        attachmentMimeType: "application/pdf",
      });
    } catch (error) {
      console.error(`GM approval: contract e-mail not queued for candidate ${candidateId}:`, error);
    }
    */

    try {
      // ==========================================
      // 🔔 Notify Candidate - Onboarding Completed
      // ==========================================

      if (candidate.email) {
        const user = await this.userRepo.findUserByEmail(candidate.email);

        if (user?.id) {
          await this.appNotificationService.notifyUserById(user.id, {
            title: "Onboarding Completed 🎉",
            message:
              `Congratulations! Your onboarding process has been successfully completed and approved by ${approvedBy.name}.`,
            candidateId: candidateId,
            candidateName: candidate.fullName,
            approverName: approvedBy.name,
            event: "ONBOARDING_COMPLETED",
            redirectUrl: `/candidate/dashboard`,
          });
        }
      }
    } catch (error) {
      console.error(`GM approval: candidate notification failed for candidate ${candidateId}:`, error);
    }

    return approvedTransaction;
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

    if (rejectedBy.role === Role.SENIOR_MANAGER_HR) {
      const updatedCandidate =
        await this.workflowRepository.createApprovalTransaction({
          formId: candidateId,
          stepOrder: getCurrentWorkflowRole.stepOrder,
          role: rejectedBy.role,
          action: "RETURNED",
          actedBy: rejectedBy.id,
          comment,
        });

      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: 2,
        role: "ONBOARDING_REVIEWER",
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
      await this.workflowRepository.updateFormStep(updatedCandidate.formId, 2);

      // Example: pretend DB update succeeded
      return updatedCandidate;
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

    const candidate = await this.candidateRepository.findById(candidateId);
    if (candidate) {
      const actor = await this.userRepository.findById(rejectedBy.id);
      await this.appNotificationService.notifyCorrectionRequested(
        getOnboardingForm?.createdBy as string,
        {
          id: candidateId,
          fullName: candidate.fullName,
          nameWithInitials: candidate.nameWithInitials,
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode,
        },
        { name: actor?.name ?? rejectedBy.role },
      );
    }

    return updatedCandidate;
  }

  async getEmployeeContract(candidateId: string) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }
    const offerLetterDoc = candidate.documents
      ?.filter((doc) => doc.documentType === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT)
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())[0];

    const key = offerLetterDoc?.fileKey ?? "";
    try {
      return await this.s3Service.getFileStreamByPath(key);
    } catch (err: unknown) {
      const raw = err as { name?: string; Code?: string; message?: string };
      const message =
        (err instanceof Error ? err.message : raw?.message) ?? String(err);
      const msg = (message ?? "").toLowerCase();
      const isNoSuchKey =
        raw?.name === "NoSuchKey" ||
        raw?.Code === "NoSuchKey" ||
        msg.includes("does not exist") ||
        msg.includes("nosuchkey") ||
        (msg.includes("key") && msg.includes("not exist"));
      if (isNoSuchKey) {
        throw new ErrorHandler(
          "Contract has not been generated yet for this candidate.",
          404,
        );
      }
      throw err;
    }
  }

  async getAllCandidateForGm(
    userId: string,
    role: string,
    status?: ApprovalAction,
  ) {
    const getCurrentStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "LOCAL_ONBOARDING_PROCESSING",
        role,
      });

    // Get form IDs that are at, have passed, or been returned at the current step
    const relevantFormIds =
      await this.workflowRepository.getFormsAtOrPassedOrReturnedStep(
        role,
        getCurrentStep.stepOrder,
        "LOCAL",
      );

    if (relevantFormIds.length === 0) {
      return [];
    }

    // Get candidate details
    const candidates =
      await this.candidateRepository.getAllCandidatesByIds(relevantFormIds);

    if (status) {
      let filteredCandidates;
      if (status === "PENDING") {
        const formsAtStep =
          await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: relevantFormIds,
            currentStepOrder: getCurrentStep.stepOrder,
          });
        const lastTxs =
          await this.workflowRepository.getLastApprovalTransactionPerFormByRole(
            relevantFormIds,
            role,
          );
        const approvedFormIds = new Set(
          lastTxs
            .filter((tx) => tx.action === ApprovalAction.APPROVED)
            .map((tx) => tx.formId),
        );
        filteredCandidates = formsAtStep.filter(
          (f) => !approvedFormIds.has(f.formId),
        );
      } else {
        filteredCandidates =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            relevantFormIds,
            role,
            status,
          );
      }

      const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

      const matchedCandidates = candidates.filter((candidate) =>
        formIdSet.has(candidate.id),
      );

      return matchedCandidates;
    }

    // Get onboarding forms for status mapping
    const onboardingForms =
      await this.workflowRepository.getFormsByCandidateType("LOCAL");

    // Merge the data with approval flow information
    return candidates.map((candidate) => {
      const form = onboardingForms.find((f) => f.id === candidate.id);

      if (!form) {
        return {
          ...candidate,
          timeline: [],
          currentStep: null,
        };
      }

      return {
        ...candidate,
        status: form.status,
      };
    });
  }

  /**
   * Bulk GM approval. Same result shape as the Senior Manager HR bulk approval:
   * already-approved candidates are skipped, only operational errors are echoed (PP-1338).
   */
  async bulkGmApprove(
    candidateIds: string[],
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
    signedFile?: Express.Multer.File,
  ) {
    const summary = {
      approved: [] as string[],
      skipped: [] as { candidateId: string; reason: string }[],
      failed: [] as { candidateId: string; reason: string }[],
    };

    for (const candidateId of candidateIds) {
      try {
        if (await this.workflowRepository.isOnboardingFormApproved(candidateId)) {
          summary.skipped.push({ candidateId, reason: "Already approved" });
          continue;
        }
        await this.GmApprove(candidateId, approvedBy, comment, signedFile);
        summary.approved.push(candidateId);
      } catch (error) {
        console.error(`GM bulk approval failed for candidate ${candidateId}:`, error);
        summary.failed.push({
          candidateId,
          reason:
            error instanceof ErrorHandler
              ? error.message
              : "Unexpected error while approving this candidate",
        });
      }
    }

    return summary;
  }
}
