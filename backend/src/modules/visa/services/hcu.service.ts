import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import { S3Service } from "../../../services/s3.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import fs from "fs/promises";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { UserRepository } from "../../user/repositories/user.repository";
import { mapCandidateToEmployeeInput } from "../../employeeMasterData/dtos/employeeMasterData.mapper";
import { RolesRepository } from "../../user/repositories/roles.repository";
import { UserRolesRepository } from "../../user/repositories/userRoles.repository";
import { EmployeeMasterDataService } from "../../employeeMasterData/services/employeeMasterData.service";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { PettyCashService } from "../../pettyCash/services/pettyCash.service";
import { HcuWorkOrderRepository } from "../repository/hcuWorkorder.repository";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { prisma } from "../../../lib/prisma";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { assertCandidateWorkflowActive } from "../../onboarding/utils/workflowGuards";
import { recalculateContractEndDate } from "../../../utils/date";
import { inductionSyncService } from "../../induction/services/inductionSync.service";

export class HcuService extends BaseService {
  private candidateRepo = new CandidateRepository();
  private s3Service = new S3Service();
  private userRepository = new UserRepository();
  private rolesRepository = new RolesRepository();
  private userRolesRepository = new UserRolesRepository();
  private employeeMasterDataService = new EmployeeMasterDataService();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private pettyCashService = new PettyCashService();
  private hcuWorkorderRepo = new HcuWorkOrderRepository();
  private workflowRepository = new WorkflowRepository();
  private divisionsRepository = new DivisionsRepository();

  async updateHcuStatus(
    candidateId: string,
    data: {
      healthCheckResultStatus?: string;
      healthCheckPassedDate?: Date;
    },
    files: {
      passedReport?: Express.Multer.File[];
      healthCheckReceipt?: Express.Multer.File[];
    },
    userId: string,
  ) {
    // Validate files: at least one file should be provided when updating
    if (
      !files.passedReport?.length &&
      !files.healthCheckReceipt?.length &&
      !data.healthCheckResultStatus
    ) {
      throw new ErrorHandler(
        "At least one file (passedReport or healthCheckReceipt) or status update is required",
        400,
      );
    }

    // Pre-transaction validations and file uploads
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    await assertCandidateWorkflowActive(this.workflowRepository, candidateId);

    // ── Petty Cash pre-upload validation (only when uploading receipt) ──
    let hcuBatch: any = null;
    if (files.healthCheckReceipt?.length) {
      hcuBatch = await this.hcuWorkorderRepo.findBatchByCandidateId(candidateId);
      if (!hcuBatch) {
        throw new ErrorHandler(
          "Candidate is not assigned to any HCU batch. Cannot upload health check receipt.",
          400,
        );
      }

      const pettyCash = (hcuBatch as any).pettyCash;
      if (!pettyCash) {
        throw new ErrorHandler(
          "No petty cash record found for this HCU batch. Please create and approve a petty cash request before uploading receipts.",
          400,
        );
      }

      if (pettyCash.status === "PENDING") {
        throw new ErrorHandler(
          "Petty cash for this HCU batch is still pending approval. It must be approved and issued before uploading health check receipts.",
          400,
        );
      }
      if (pettyCash.status === "APPROVED") {
        throw new ErrorHandler(
          "Petty cash for this HCU batch has been approved but not yet issued. It must be issued before uploading health check receipts.",
          400,
        );
      }
      if (!["ISSUED", "SETTLED"].includes(pettyCash.status)) {
        throw new ErrorHandler(
          `Petty cash for this HCU batch has status "${pettyCash.status}". It must be approved and issued before uploading health check receipts.`,
          400,
        );
      }
    }

    const allVisaImmigrations =
      await this.candidateRepo.findAllVisaImmigrationsByCandidateId(
        candidateId,
      );
    if (!allVisaImmigrations?.length) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    // Use main applicant's record (SELF or null) – Division ER updates this one
    const visaImmigration =
      allVisaImmigrations.find(
        (vi) =>
          vi.relationWithCandidate === "SELF" ||
          vi.relationWithCandidate === null,
      ) ?? allVisaImmigrations[0];

    // Validate health check appointment date (Division ER must update before HCU report upload)
    if (!visaImmigration.healthCheckAppointment) {
      throw new ErrorHandler(
        "Health check appointment date must be set by Division ER before uploading HCU report. Please ask Division ER to update arrival date and health check date. This can occur if HCU booking was uploaded before Division ER completed their update.",
        400,
      );
    }

    // HCU booking must be confirmed before report upload
    if (!candidate.hcuAppointmentConfirm) {
      throw new ErrorHandler(
        "HCU booking must be uploaded and confirmed before uploading HCU report.",
        400,
      );
    }

    const user = await this.userRepository.findByEmail(candidate.email);
    if (!user) {
      throw new ErrorHandler("No user account found for candidate email", 404);
    }

    const employeeRole = await this.rolesRepository.findByName(Role.EMPLOYEE);
    if (!employeeRole) {
      throw new ErrorHandler("Employee role not found in system", 500);
    }

    // Upload files to S3 before transaction (S3 operations are not transactional)
    const uploadedFiles: Array<{
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize: number;
      mimeType: string;
      filePath: string;
    }> = [];

    try {
      // Upload passed report file to S3
      if (files.passedReport && files.passedReport[0]) {
        const reportFile = files.passedReport[0];
        const fileBuffer = await fs.readFile(reportFile.path);
        const reportDocType =
          data.healthCheckResultStatus === "APPROVED"
            ? DOCUMENT_TYPES.HCU_PASSED_REPORT
            : DOCUMENT_TYPES.HCU_FAILED_REPORT;
        const s3Key = this.s3Service.generateEntityKey(
          "candidates",
          candidateId,
          reportDocType,
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: fileBuffer,
          contentType: reportFile.mimetype,
        });

        uploadedFiles.push({
          documentType: reportDocType,
          fileName: reportDocType,
          fileKey: s3Key,
          fileSize: reportFile.size,
          mimeType: reportFile.mimetype,
          filePath: reportFile.path,
        });
      }

      // Upload health check receipt file to S3
      if (files.healthCheckReceipt && files.healthCheckReceipt[0]) {
        const receiptFile = files.healthCheckReceipt[0];
        const fileBuffer = await fs.readFile(receiptFile.path);
        const s3Key = this.s3Service.generateEntityKey(
          "candidates",
          candidateId,
          DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: fileBuffer,
          contentType: receiptFile.mimetype,
        });

        uploadedFiles.push({
          documentType: DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
          fileName: DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
          fileKey: s3Key,
          fileSize: receiptFile.size,
          mimeType: receiptFile.mimetype,
          filePath: receiptFile.path,
        });
      }

      // Execute all database operations in a transaction
      const result = await this.executeInTransaction(
        async (tx: Prisma.TransactionClient) => {
          const documents = [];

          // Add document records to database
          for (const fileData of uploadedFiles) {
            const { filePath: _filePath, ...docData } = fileData;
            const doc = await this.candidateRepo.addCandidateDocument(
              candidateId,
              docData,
            );
            documents.push(doc);
          }

          // Update HCU status on visa immigration record
          const updateData: Record<string, any> = {};
          if (data.healthCheckResultStatus) {
            updateData.healthCheckResultStatus = data.healthCheckResultStatus;
          }
          if (data.healthCheckPassedDate) {
            updateData.healthCheckPassedDate = data.healthCheckPassedDate;
          }

          let updatedVisaImmigration = visaImmigration;
          if (Object.keys(updateData).length > 0) {
            updatedVisaImmigration =
              await this.candidateRepo.updateVisaImmigration(
                visaImmigration.id,
                updateData,
                tx,
              );
          }

          // Update isHcuCleared on candidate and create employee if approved
          if (data.healthCheckResultStatus === "APPROVED") {
            const newContractEndDate =
              data.healthCheckPassedDate &&
              candidate.commencementDate &&
              candidate.contractEndDate
                ? recalculateContractEndDate(
                    candidate.commencementDate,
                    candidate.contractEndDate,
                    data.healthCheckPassedDate,
                  )
                : undefined;

            await this.candidateRepo.update(
              candidateId,
              {
                isHcuCleared: true,
                joiningDate: data.healthCheckPassedDate,
                ...(newContractEndDate
                  ? { contractEndDate: newContractEndDate }
                  : {}),
              },
              tx,
            );

            // Mark candidate as active carder
            await this.candidateRepo.update(
              candidateId,
              { activeCarder: true },
              tx,
            );

            await this.userRolesRepository.removeAllRolesFromUser(user.id, tx);
            await this.userRolesRepository.create(
              {
                userId: user.id,
                roleId: employeeRole.id,
              },
              tx,
            );
            await this.userRepository.update(
              user.id,
              { role: Role.EMPLOYEE },
              tx,
            );

            // Shift candidate data to Employee Master Data table
            // Only create/update if not already done (idempotency guard using pre-tx activeCarder)
            if (!candidate.activeCarder) {
              // Re-fetch inside the transaction so mapper sees fresh healthCheckResultStatus
              const freshCandidate = await this.candidateRepo.findById(
                candidateId,
                tx,
              );
              if (!freshCandidate)
                throw new ErrorHandler("Candidate not found", 404);

              const employeeInput = mapCandidateToEmployeeInput(freshCandidate);

              const onboardingForm = await this.workflowRepository.getOnboardingForm(candidateId, tx);
              const isRejoin = !!(onboardingForm as any)?.isRejoin;

              if (isRejoin) {
                // Rejoin: update existing Employee record + assign new employeeNo/employeeId
                // Employee.id === candidateId always
                await this.employeeMasterDataService.updateEmployeeForRejoin(candidateId, employeeInput, tx);
              } else {
                await this.employeeMasterDataService.createEmployee(employeeInput, tx);
              }
            }
          } else if (data.healthCheckResultStatus === "REJECTED") {
            await this.candidateRepo.update(
              candidateId,
              { isHcuCleared: false },
              tx,
            );
            await this.workflowRepository.updateFormStatus(
              candidateId,
              "REJECTED",
            );
          }

          return {
            visaImmigration: updatedVisaImmigration,
            documents,
          };
        },
        "updateHcuStatus",
      );

      // Clean up uploaded files after successful transaction
      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(
            `Failed to delete temp file ${fileData.filePath}:`,
            err,
          );
        });
      }

      // =======================================================
      // AUTO-SETTLE PETTY CASH WHEN ALL BATCH RECEIPTS UPLOADED
      // =======================================================
      if (hcuBatch) {
        const pettyCash = (hcuBatch as any).pettyCash;
        if (pettyCash?.status === "ISSUED") {
          const { total, withReceipt } =
            await this.hcuWorkorderRepo.countBatchCandidatesWithReceiptSlip(hcuBatch.id);

          if (total > 0 && withReceipt === total) {
            await this.pettyCashService.settle(pettyCash.id, userId);
          }
        }
      }

      // Auto-sync into Induction module once Expat HCU is approved
      if (data.healthCheckResultStatus === "APPROVED") {
        await inductionSyncService.syncCandidateById(candidateId).catch(() => undefined);
      }

      // Send health check assessment update email to subdivision users on APPROVED or REJECTED
      if (
        (data.healthCheckResultStatus === "APPROVED" ||
          data.healthCheckResultStatus === "REJECTED") &&
        candidate.subdivisionCode
      ) {
        const subdivisionEmails =
          await this.divisionsRepository.getAllSubdivisionEmailsByLobCode(
            candidate.subdivisionCode,
          );

        if (subdivisionEmails) {
          const recipients = [
            subdivisionEmails.divisionErEmail,
            subdivisionEmails.divisionHeadEmail,
            subdivisionEmails.hrbpEmail,
            subdivisionEmails.hrbpHeadEmail,
          ].filter((e): e is string => Boolean(e));

          if (recipients.length > 0) {
            if (data.healthCheckResultStatus === "APPROVED") {
              await emailQueueService.queueHealthCheckAssessmentUpdate({
                email: recipients,
                employeeName: candidate.fullName || candidate.calledName || "Candidate",
              });
            } else {
              await emailQueueService.queueHealthCheckAssessmentFailed({
                email: recipients,
                employeeName: candidate.fullName || candidate.calledName || "Candidate",
              });
            }
          }
        }
      }

      return result;
    } catch (error) {
      // Clean up uploaded files on error
      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(
            `Failed to delete temp file ${fileData.filePath}:`,
            err,
          );
        });
      }
      throw error;
    }
  }

  async updateHcuStatusForEmployee(
    employeeId: string,
    data: {
      healthCheckResultStatus?: string;
      healthCheckPassedDate?: Date;
    },
    files: {
      passedReport?: Express.Multer.File[];
      healthCheckReceipt?: Express.Multer.File[];
    },
    userId: string,
  ) {
    if (
      !files.passedReport?.length &&
      !files.healthCheckReceipt?.length &&
      !data.healthCheckResultStatus
    ) {
      throw new ErrorHandler(
        "At least one file (passedReport or healthCheckReceipt) or status update is required",
        400,
      );
    }

    const employee = await prisma.employee.findUnique({ where: { id: employeeId, isDeleted: false } });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    // Petty cash pre-upload validation (only when uploading receipt)
    let hcuBatch: any = null;
    if (files.healthCheckReceipt?.length) {
      hcuBatch = await this.hcuWorkorderRepo.findBatchByEmployeeId(employeeId);
      if (!hcuBatch) {
        throw new ErrorHandler(
          "Employee is not assigned to any HCU batch. Cannot upload health check receipt.",
          400,
        );
      }

      const pettyCash = (hcuBatch as any).pettyCash;
      if (!pettyCash) {
        throw new ErrorHandler(
          "No petty cash record found for this HCU batch. Please create and approve a petty cash request before uploading receipts.",
          400,
        );
      }
      if (pettyCash.status === "PENDING") {
        throw new ErrorHandler(
          "Petty cash for this HCU batch is still pending approval. It must be approved and issued before uploading health check receipts.",
          400,
        );
      }
      if (pettyCash.status === "APPROVED") {
        throw new ErrorHandler(
          "Petty cash for this HCU batch has been approved but not yet issued. It must be issued before uploading health check receipts.",
          400,
        );
      }
      if (!["ISSUED", "SETTLED"].includes(pettyCash.status)) {
        throw new ErrorHandler(
          `Petty cash for this HCU batch has status "${pettyCash.status}". It must be approved and issued before uploading health check receipts.`,
          400,
        );
      }
    }

    const allVisaImmigrations = await prisma.employeeVisaImmigration.findMany({
      where: { employeeId },
    });
    if (!allVisaImmigrations?.length) {
      throw new ErrorHandler(
        "Visa immigration record not found for this employee",
        404,
      );
    }

    const visaImmigration =
      allVisaImmigrations.find(
        (vi) => vi.relationWithCandidate === "SELF" || vi.relationWithCandidate === null,
      ) ?? allVisaImmigrations[0];

    if (!visaImmigration.healthCheckAppointment) {
      throw new ErrorHandler(
        "Health check appointment date must be set by Division ER before uploading HCU report. Please ask Division ER to update the health check date.",
        400,
      );
    }

    if (!employee.hcuAppointmentConfirm) {
      throw new ErrorHandler(
        "HCU booking must be uploaded and confirmed before uploading HCU report.",
        400,
      );
    }

    const uploadedFiles: Array<{
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize: number;
      mimeType: string;
      filePath: string;
    }> = [];

    try {
      if (files.passedReport && files.passedReport[0]) {
        const reportFile = files.passedReport[0];
        const fileBuffer = await fs.readFile(reportFile.path);
        const reportDocType =
          data.healthCheckResultStatus === "APPROVED"
            ? DOCUMENT_TYPES.HCU_PASSED_REPORT
            : DOCUMENT_TYPES.HCU_FAILED_REPORT;
        const s3Key = this.s3Service.generateEntityKey(
          "employees",
          employeeId,
          reportDocType,
        );
        await this.s3Service.uploadFile({ key: s3Key, body: fileBuffer, contentType: reportFile.mimetype });
        uploadedFiles.push({
          documentType: reportDocType,
          fileName: reportFile.originalname,
          fileKey: s3Key,
          fileSize: reportFile.size,
          mimeType: reportFile.mimetype,
          filePath: reportFile.path,
        });
      }

      if (files.healthCheckReceipt && files.healthCheckReceipt[0]) {
        const receiptFile = files.healthCheckReceipt[0];
        const fileBuffer = await fs.readFile(receiptFile.path);
        const s3Key = this.s3Service.generateEntityKey(
          "employees",
          employeeId,
          DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
        );
        await this.s3Service.uploadFile({ key: s3Key, body: fileBuffer, contentType: receiptFile.mimetype });
        uploadedFiles.push({
          documentType: DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
          fileName: receiptFile.originalname,
          fileKey: s3Key,
          fileSize: receiptFile.size,
          mimeType: receiptFile.mimetype,
          filePath: receiptFile.path,
        });
      }

      const result = await this.executeInTransaction(
        async (_tx: Prisma.TransactionClient) => {
          const documents = [];

          for (const fileData of uploadedFiles) {
            const { filePath: _, ...docData } = fileData;
            const doc = await this.employeeMasterDataRepository.addEmployeeDocument(
              employeeId,
              docData,
              visaImmigration.id,
            );
            documents.push(doc);
          }

          const updateData: Record<string, any> = {};
          if (data.healthCheckResultStatus) {
            updateData.healthCheckResultStatus = data.healthCheckResultStatus;
          }
          if (data.healthCheckPassedDate) {
            updateData.healthCheckPassedDate = data.healthCheckPassedDate;
          }

          let updatedVisaImmigration = visaImmigration;
          if (Object.keys(updateData).length > 0) {
            updatedVisaImmigration = await prisma.employeeVisaImmigration.update({
              where: { id: visaImmigration.id },
              data: updateData,
            });
          }

          if (data.healthCheckResultStatus === "APPROVED") {
            await prisma.employee.update({
              where: { id: employeeId },
              data: { isHcuCleared: true },
            });
          }

          return { visaImmigration: updatedVisaImmigration, documents };
        },
        "updateHcuStatusForEmployee",
      );

      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(`Failed to delete temp file ${fileData.filePath}:`, err);
        });
      }

      // Auto-settle petty cash when all batch receipts uploaded
      if (hcuBatch) {
        const pettyCash = (hcuBatch as any).pettyCash;
        if (pettyCash?.status === "ISSUED") {
          const { total, withReceipt } =
            await this.hcuWorkorderRepo.countBatchEmployeesWithReceiptSlip(hcuBatch.id);
          if (total > 0 && withReceipt === total) {
            await this.pettyCashService.settle(pettyCash.id, userId);
          }
        }
      }

      // Send health check assessment email to subdivision users on APPROVED or REJECTED
      if (
        (data.healthCheckResultStatus === "APPROVED" ||
          data.healthCheckResultStatus === "REJECTED") &&
        employee.subdivisionCode
      ) {
        const subdivisionEmails =
          await this.divisionsRepository.getAllSubdivisionEmailsByLobCode(
            employee.subdivisionCode,
          );

        if (subdivisionEmails) {
          const recipients = [
            subdivisionEmails.divisionErEmail,
            subdivisionEmails.divisionHeadEmail,
            subdivisionEmails.hrbpEmail,
            subdivisionEmails.hrbpHeadEmail,
          ].filter((e): e is string => Boolean(e));

          if (recipients.length > 0) {
            if (data.healthCheckResultStatus === "APPROVED") {
              await emailQueueService.queueHealthCheckAssessmentUpdate({
                email: recipients,
                employeeName: employee.fullName || "Employee",
              });
            } else {
              await emailQueueService.queueHealthCheckAssessmentFailed({
                email: recipients,
                employeeName: employee.fullName || "Employee",
              });
            }
          }
        }
      }

      return result;
    } catch (error) {
      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(`Failed to delete temp file ${fileData.filePath}:`, err);
        });
      }
      throw error;
    }
  }

  async updateDependantHcuStatus(
    visaImmigrationId: string,
    data: { healthCheckResultStatus?: string; healthCheckPassedDate?: Date },
    files: {
      passedReport?: Express.Multer.File[];
      healthCheckReceipt?: Express.Multer.File[];
    },
  ) {
    const visaImmigration =
      await this.candidateRepo.findVisaImmigrationById(visaImmigrationId);
    if (!visaImmigration) {
      throw new ErrorHandler("Visa immigration record not found", 404);
    }

    const candidateId = visaImmigration.candidateId;

    const uploadedFiles: Array<{
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize: number;
      mimeType: string;
      filePath: string;
    }> = [];

    try {
      if (files.passedReport?.[0]) {
        const reportFile = files.passedReport[0];
        const fileBuffer = await fs.readFile(reportFile.path);
        const reportDocType =
          data.healthCheckResultStatus === "APPROVED"
            ? DOCUMENT_TYPES.HCU_PASSED_REPORT
            : DOCUMENT_TYPES.HCU_FAILED_REPORT;
        const s3Key = this.s3Service.generateEntityKey(
          "visa-immigration",
          visaImmigrationId,
          reportDocType,
        );
        await this.s3Service.uploadFile({
          key: s3Key,
          body: fileBuffer,
          contentType: reportFile.mimetype,
        });
        uploadedFiles.push({
          documentType: reportDocType,
          fileName: `${visaImmigration.relationWithCandidate} ${reportDocType}`.toUpperCase(),
          fileKey: s3Key,
          fileSize: reportFile.size,
          mimeType: reportFile.mimetype,
          filePath: reportFile.path,
        });
      }

      if (files.healthCheckReceipt?.[0]) {
        const receiptFile = files.healthCheckReceipt[0];
        const fileBuffer = await fs.readFile(receiptFile.path);
        const s3Key = this.s3Service.generateEntityKey(
          "visa-immigration",
          visaImmigrationId,
          DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
        );
        await this.s3Service.uploadFile({
          key: s3Key,
          body: fileBuffer,
          contentType: receiptFile.mimetype,
        });
        uploadedFiles.push({
          documentType: DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
          fileName: `${visaImmigration.relationWithCandidate} ${DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT}`.toUpperCase(),
          fileKey: s3Key,
          fileSize: receiptFile.size,
          mimeType: receiptFile.mimetype,
          filePath: receiptFile.path,
        });
      }

      const result = await this.executeInTransaction(
        async (tx: Prisma.TransactionClient) => {
          const documents = [];

          for (const fileData of uploadedFiles) {
            const { filePath: _filePath, ...docData } = fileData;
            const doc = await this.candidateRepo.addCandidateDocument(
              candidateId,
              docData,
              visaImmigrationId,
              tx,
            );
            documents.push(doc);
          }

          const updateData: Record<string, any> = {};
          if (data.healthCheckResultStatus) {
            updateData.healthCheckResultStatus = data.healthCheckResultStatus;
            updateData.isHcuCleared = data.healthCheckResultStatus === "APPROVED";
          }
          if (data.healthCheckPassedDate) {
            updateData.healthCheckPassedDate = data.healthCheckPassedDate;
          }

          let updated = visaImmigration;
          if (Object.keys(updateData).length > 0) {
            updated = await this.candidateRepo.updateVisaImmigration(
              visaImmigrationId,
              updateData,
              tx,
            );
          }

          return { visaImmigration: updated, documents };
        },
        "updateDependantHcuStatus",
      );

      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(
            `Failed to delete temp file ${fileData.filePath}:`,
            err,
          );
        });
      }

      return result;
    } catch (error) {
      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(
            `Failed to delete temp file ${fileData.filePath}:`,
            err,
          );
        });
      }
      throw error;
    }
  }

  async updateDependantHcuStatusForEmployee(
    visaImmigrationId: string,
    data: { healthCheckResultStatus?: string; healthCheckPassedDate?: Date },
    files: {
      passedReport?: Express.Multer.File[];
      healthCheckReceipt?: Express.Multer.File[];
    },
  ) {
    const visaImmigration = await prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
    });
    if (!visaImmigration) {
      throw new ErrorHandler("Visa immigration record not found", 404);
    }

    const employeeId = visaImmigration.employeeId;

    // Petty cash pre-upload validation (only when uploading receipt)
    if (files.healthCheckReceipt?.length) {
      const hcuBatch = await this.hcuWorkorderRepo.findBatchByEmployeeId(employeeId);
      if (!hcuBatch) {
        throw new ErrorHandler(
          "Employee is not assigned to any HCU batch. Cannot upload health check receipt.",
          400,
        );
      }

      const pettyCash = (hcuBatch as any).pettyCash;
      if (!pettyCash) {
        throw new ErrorHandler(
          "No petty cash record found for this HCU batch. Please create and approve a petty cash request before uploading receipts.",
          400,
        );
      }
      if (pettyCash.status === "PENDING") {
        throw new ErrorHandler(
          "Petty cash for this HCU batch is still pending approval. It must be approved and issued before uploading health check receipts.",
          400,
        );
      }
      if (pettyCash.status === "APPROVED") {
        throw new ErrorHandler(
          "Petty cash for this HCU batch has been approved but not yet issued. It must be issued before uploading health check receipts.",
          400,
        );
      }
      if (!["ISSUED", "SETTLED"].includes(pettyCash.status)) {
        throw new ErrorHandler(
          `Petty cash for this HCU batch has status "${pettyCash.status}". It must be approved and issued before uploading health check receipts.`,
          400,
        );
      }
    }

    const uploadedFiles: Array<{
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize: number;
      mimeType: string;
      filePath: string;
    }> = [];

    try {
      if (files.passedReport?.[0]) {
        const reportFile = files.passedReport[0];
        const fileBuffer = await fs.readFile(reportFile.path);
        const reportDocType =
          data.healthCheckResultStatus === "APPROVED"
            ? DOCUMENT_TYPES.HCU_PASSED_REPORT
            : DOCUMENT_TYPES.HCU_FAILED_REPORT;
        const s3Key = this.s3Service.generateEntityKey(
          "employee-visa-immigration",
          visaImmigrationId,
          reportDocType,
        );
        await this.s3Service.uploadFile({
          key: s3Key,
          body: fileBuffer,
          contentType: reportFile.mimetype,
        });
        uploadedFiles.push({
          documentType: reportDocType,
          fileName: reportFile.originalname,
          fileKey: s3Key,
          fileSize: reportFile.size,
          mimeType: reportFile.mimetype,
          filePath: reportFile.path,
        });
      }

      if (files.healthCheckReceipt?.[0]) {
        const receiptFile = files.healthCheckReceipt[0];
        const fileBuffer = await fs.readFile(receiptFile.path);
        const s3Key = this.s3Service.generateEntityKey(
          "employee-visa-immigration",
          visaImmigrationId,
          DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
        );
        await this.s3Service.uploadFile({
          key: s3Key,
          body: fileBuffer,
          contentType: receiptFile.mimetype,
        });
        uploadedFiles.push({
          documentType: DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
          fileName: `${DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT}.pdf`,
          fileKey: s3Key,
          fileSize: receiptFile.size,
          mimeType: receiptFile.mimetype,
          filePath: receiptFile.path,
        });
      }

      const result = await this.executeInTransaction(
        async (_tx: Prisma.TransactionClient) => {
          const documents = [];

          for (const fileData of uploadedFiles) {
            const { filePath: _, ...docData } = fileData;
            const doc = await this.employeeMasterDataRepository.addEmployeeDocument(
              employeeId,
              docData,
              visaImmigrationId,
            );
            documents.push(doc);
          }

          const updateData: Record<string, any> = {};
          if (data.healthCheckResultStatus) {
            updateData.healthCheckResultStatus = data.healthCheckResultStatus;
            updateData.isHcuCleared = data.healthCheckResultStatus === "APPROVED";
          }
          if (data.healthCheckPassedDate) {
            updateData.healthCheckPassedDate = data.healthCheckPassedDate;
          }

          let updated = visaImmigration;
          if (Object.keys(updateData).length > 0) {
            updated = await prisma.employeeVisaImmigration.update({
              where: { id: visaImmigrationId },
              data: updateData,
            });
          }

          return { visaImmigration: updated, documents };
        },
        "updateDependantHcuStatusForEmployee",
      );

      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(`Failed to delete temp file ${fileData.filePath}:`, err);
        });
      }

      return result;
    } catch (error) {
      for (const fileData of uploadedFiles) {
        await fs.unlink(fileData.filePath).catch((err) => {
          console.error(`Failed to delete temp file ${fileData.filePath}:`, err);
        });
      }
      throw error;
    }
  }

  async updatePassportHandover(candidateId: string) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    return this.candidateRepo.update(candidateId, {
      isPassportHandOvered: true,
    });
  }
}
