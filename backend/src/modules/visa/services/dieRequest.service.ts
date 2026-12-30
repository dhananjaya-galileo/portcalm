import { readFile, unlink } from "fs/promises";
import * as path from "path";
import { writeFileSync, existsSync, unlinkSync } from "fs";
import { Readable } from "stream";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { S3Service } from "../../../services/s3.service";
import { DieRequestRepository } from "../repository/dieRequest.repository";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { DocumentService } from "../../templateEngine/services/document.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { prisma } from "../../../lib/prisma";
import { EMBASSY_DATA } from "../../../constants/embassy.data";
import { resolveEmbassyAddress } from "../../embassy/embassy.util";
import { buildDateParts } from "../../../utils/date";
import { Role } from "../../../config/roles";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { UserSignService } from "../../user/services/userSign.service";
import pLimit from "p-limit";
import { fileExists } from "../../../utils/file";
import { promises as fs } from "fs";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { formatAddress } from "../../../utils/address.util";
import { RestampDocumentService } from "./restampDocument.service";
import { randomUUID } from "crypto";
import { PcecCoverLetterApprovalRepository } from "../../onboarding/repositories/pcecCoverLetterApproval.repository";
import { PcecApprovalStatus } from "../../../../prisma/generated/prisma/client";
import { ConfigRepository } from "../../config/repository/config.repository";

export class DieRequestService {
  private static readonly DIE_GENERATION_BATCH_SIZE = 10;
  private repository = new DieRequestRepository();
  private restampDocumentService = new RestampDocumentService();
  private s3Service = new S3Service();
  private candidateRepository = new CandidateRepository();
  private documentService = new DocumentService();
  private userSignService = new UserSignService();
  private appNotificationService = new AppNotificationService();
  private userRepository = new UserRepository();
  private pcecApprovalRepository = new PcecCoverLetterApprovalRepository();
  private configRepository = new ConfigRepository();

  private async runTaskFactoriesInBatches(
    taskFactories: Array<() => Promise<void>>,
    batchSize = DieRequestService.DIE_GENERATION_BATCH_SIZE,
  ) {
    for (let i = 0; i < taskFactories.length; i += batchSize) {
      const batch = taskFactories.slice(i, i + batchSize);
      await Promise.all(batch.map((factory) => factory()));
    }
  }

  async createDieRequestBatch(
    pcecRefNo: string,
    coverLetterIssueDate: string | undefined,
    file: Express.Multer.File,
    batchType: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
  ) {
    // 1. Read file from disk
    const fileBuffer = await readFile(file.path);

    // 2. Upload cover letter to S3 under PCEC
    const s3Key = this.s3Service.generateEntityKey(
      "PCEC",
      encodeURIComponent(pcecRefNo),
      DOCUMENT_TYPES.PCEC_COVER_LETTER,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    // 3. Cleanup temp file
    await unlink(file.path);

    // 4. Create batch record
    const batch = await this.repository.createDieRequestBatch({
      pcecRefNo,
      coverLetterIssueDate: coverLetterIssueDate
        ? new Date(coverLetterIssueDate)
        : undefined,
      coverLetterKey: s3Key,
      batchType,
    });

    // ✅ 5. Notify Senior Manager HR
    await this.appNotificationService.notifyRole(
      Role.SENIOR_MANAGER_HR,
      {
        title: "DIE Request Batch Created",
        message: `A DIE request batch has been created for PCEC Reference No: ${pcecRefNo}. Please review and proceed.`,
        candidateId: batch.id, // You can change this if you want specific candidateId instead
        event: "DIE_REQUEST_BATCH_CREATED",
        redirectUrl: `/executive/die`,
      },
    );

    return batch;
  }




  async generateRequestLetterToDie(batchId: string, isRegenerate = false) {
    const batchType = await this.repository.getBatchType(batchId);
    if (!batchType) {
      throw new ErrorHandler("DIE request batch not found", 404);
    }
    if (batchType === "EMPLOYEE") {
      return this.generateRequestLetterToDieForEmployees(batchId, isRegenerate);
    }
    if (batchType === "DEPENDANT") {
      return this.generateRequestLetterToDieForDependants(batchId, isRegenerate);
    }
    return this.generateRequestLetterToDieForCandidates(batchId, isRegenerate);
  }

  private async generateRequestLetterToDieForCandidates(batchId: string, isRegenerate = false) {
    const batch = await this.repository.findBatchWithCandidates(batchId);

    if (!batch) {
      throw new ErrorHandler("DIE request batch not found", 404);
    }

    const hasGenerated =
      (batch.documentKeys && batch.documentKeys.length > 0) ||
      !!batch.requestLetterKey;

    if (hasGenerated && !isRegenerate) {
      throw new ErrorHandler(
        "Request letter has already been generated for this DIE batch. It cannot be generated again.",
        400,
      );
    }

    if (!batch.candidates || batch.candidates.length === 0) {
      throw new ErrorHandler(
        "No candidates found in this DIE batch. Add candidates first.",
        400,
      );
    }

    // The Visa Team can still generate the DIE batch and the DIE request letter
    // even if some candidates, employees or Divisions are not yet approved or are delayed.
    // Unapproved or held candidates are excluded from this letter generation.
    const eligibleCandidates = batch.candidates.filter((item) => {
      const c = item.candidate as any;
      if (!c) return false;
      const isApproved =
        c.pcecCoverLetterApproval?.status === "APPROVED" ||
        c.documents?.some((d: any) => d.isApproved && !d.isHold);
      const isHeldOrRejected =
        !!c.pcecCoverLetterApproval?.heldAt ||
        c.pcecCoverLetterApproval?.status === "REJECTED" ||
        c.documents?.some((d: any) => d.isHold || d.isRejected);
      return isApproved && !isHeldOrRejected;
    });

    if (eligibleCandidates.length === 0) {
      throw new ErrorHandler(
        "Cannot generate request letter. No approved candidates found in this batch. Please approve at least one candidate first.",
        400,
      );
    }

    const groups: Record<string, any[]> = {
      DIE: [],
      // DIE_DEPENDANT: [],
      ENTRY_VISA: [],
    };

    for (const item of eligibleCandidates) {
      const entryType = item?.candidate?.entryType;

      if (entryType === "ENTRY_VISA" || entryType === "POEA") {
        groups.ENTRY_VISA.push(item);
      }
      // else if (visaCount > 1) {
      //   groups.DIE_DEPENDANT.push(item);
      // } 
      else {
        groups.DIE.push(item);
      }
    }

    const documentKeys: string[] = [];
    const taskFactories: Array<() => Promise<void>> = [];

    const issueDate = buildDateParts(
      batch.coverLetterIssueDate || batch.issueDate || new Date(),
    );

    // =============================
    // DIE (Single Document)
    // =============================
    if (groups.DIE.length > 0) {
      const trData = groups.DIE.map((item, index) => {
        const c = item.candidate;
        const cedRaw = new Date(c.contractEndDate);
        cedRaw.setDate(cedRaw.getDate() - 1);
        const ced = buildDateParts(cedRaw);

        return {
          sl_no: index + 1,
          full_name: c.fullName,
          designation: c.designation?.title || "",
          passport_no: c.nicOrPassport,
          nationality: c.nationality,
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        };
      });

      taskFactories.push(async () => {
        const templatePath = path.resolve(
          __dirname,
          "../templates/Request_Letter_to_DIE.docx",
        );

        const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
          id: issueDate.day,
          id_suffix: issueDate.suffix,
          id_my: issueDate.monthyear,
          pcec_ref_no: batch.pcecRefNo,
          no_of_employees: eligibleCandidates.length,
          tr: trData,
          sign: "<%%sign%>",
          sign_name: "<%sign_name%>",
          sign_deg: "<%sign_deg%>",
        });

        const s3Key = this.s3Service.generateEntityKey(
          "DIE",
          batch.id,
          DOCUMENT_TYPES.REQUEST_DIE_LE,
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: docxBuffer,
          contentType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        documentKeys.push(s3Key);
      });
    }

    // =============================
    // DIE_DEPENDANT (Parallel per candidate)
    // =============================
    // for (const item of groups.DIE_DEPENDANT) {
    //   taskFactories.push(async () => {
    //     const candidate = item.candidate;
    //     const cedRaw = new Date(candidate.contractEndDate);
    //     cedRaw.setDate(cedRaw.getDate() - 1);
    //     const ced = buildDateParts(cedRaw);

    //     const tr = [
    //       {
    //         sl_no: 1,
    //         full_name: candidate.fullName,
    //         designation: candidate.designation?.title || "",
    //         passport_no: candidate.nicOrPassport,
    //         ced: ced.day,
    //         ced_suffix: ced.suffix,
    //         ced_my: ced.monthyear,
    //       },
    //     ];

    //     const trData: any[] = [];
    //     let counter = 1;

    //     for (const vi of candidate.visaImmigration) {
    //       if (vi.relationWithCandidate !== "SELF") {
    //         trData.push({
    //           sl_no: counter++,
    //           full_name: vi.passportFullName,
    //           relation: vi.relationWithCandidate,
    //           passport_no: vi.passportNumber,
    //           ced: ced.day,
    //           ced_suffix: ced.suffix,
    //           ced_my: ced.monthyear,
    //         });
    //       }
    //     }

    //     const templatePath = path.resolve(
    //       __dirname,
    //       "../templates/Request_Letter_to_DIE_Dependant_Visa.docx",
    //     );

    //     const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
    //       id: issueDate.day,
    //       id_suffix: issueDate.suffix,
    //       id_my: issueDate.monthyear,
    //       pcec_ref_no: batch.pcecRefNo,
    //       full_name: candidate.fullName,
    //       tr,
    //       trd: trData,
    //       sign: "<%%sign%>",
    //       sign_name: "<%sign_name%>",
    //       sign_deg: "<%sign_deg%>",
    //     });

    //     const s3Key = this.s3Service.generateEntityKey(
    //       "DIE_DEPENDANT",
    //       candidate.id,
    //       DOCUMENT_TYPES.REQUEST_DIE_LE_DEPENDANT,
    //     );

    //     await this.s3Service.uploadFile({
    //       key: s3Key,
    //       body: docxBuffer,
    //       contentType:
    //         "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    //     });

    //     documentKeys.push(s3Key);
    //   });
    // }

    // =============================
    // ENTRY_VISA (Parallel including dependants)
    // =============================
    for (const item of groups.ENTRY_VISA) {
      taskFactories.push(async () => {
        const candidate = item.candidate;
        const cedRaw = new Date(candidate.contractEndDate);
        cedRaw.setDate(cedRaw.getDate() - 1);
        const ced = buildDateParts(cedRaw);

        const templatePath = path.resolve(
          __dirname,
          "../templates/Entry_Visa_DIE.docx",
        );

        const selfVisa = candidate.visaImmigration.find(
          (vi: { relationWithCandidate: string }) =>
            vi.relationWithCandidate === "SELF",
        );
        // The embassy chosen on the application (PP-1373); the old per-country address
        // is used when none was chosen so existing applications print as before.
        const embassy = resolveEmbassyAddress(
          selfVisa?.embassy,
          selfVisa?.departureCountry,
          EMBASSY_DATA,
        );

        const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
          id: issueDate.day,
          id_suffix: issueDate.suffix,
          id_my: issueDate.monthyear,
          pcec_ref_no: batch.pcecRefNo,
          full_name: candidate.fullName,
          designation: candidate.designation?.title || "",
          passport_no: candidate.nicOrPassport,
          nationality: candidate.nationality,
          visa_type: "EMPLOYMENT",
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
          address_line_1: embassy?.addressLine1 || "",
          address_line_2: embassy?.addressLine2 || "",
          sign: "<%%sign%>",
          sign_name: "<%sign_name%>",
          sign_deg: "<%sign_deg%>",
        });

        const s3Key = this.s3Service.generateEntityKey(
          "DIE",
          candidate.id,
          DOCUMENT_TYPES.REQUEST_DIE_EV,
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: docxBuffer,
          contentType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        documentKeys.push(s3Key);

        // Dependants
        // const depTemplatePath = path.resolve(
        //   __dirname,
        //   "../templates/Request_Letter_to_DIE_Dependant_Visa.docx",
        // );
        // const allDependants = candidate.visaImmigration.filter(
        //   (vi: any) => vi.relationWithCandidate !== "SELF",
        // );
        // const trdData = allDependants.map((dep: any, idx: number) => ({
        //   sl_no: idx + 1,
        //   full_name: dep.passportFullName,
        //   relation: dep.relationWithCandidate,
        //   passport_no: dep.passportNumber,
        //   ced: ced.day,
        //   ced_suffix: ced.suffix,
        //   ced_my: ced.monthyear,
        // }));
        // for (const vi of candidate.visaImmigration) {
        //   if (vi.relationWithCandidate === "SELF") continue;

        //   const depBuffer = DocumentService.generateDocxBuffer(depTemplatePath, {
        //     id: issueDate.day,
        //     id_suffix: issueDate.suffix,
        //     id_my: issueDate.monthyear,
        //     pcec_ref_no: batch.pcecRefNo,
        //     full_name: candidate.fullName,
        //     tr: [
        //       {
        //         sl_no: 1,
        //         full_name: candidate.fullName,
        //         designation: candidate.designation?.title || "",
        //         passport_no: candidate.nicOrPassport,
        //         ced: ced.day,
        //         ced_suffix: ced.suffix,
        //         ced_my: ced.monthyear,
        //       },
        //     ],
        //     trd: trdData,
        //     sign: "<%%sign%>",
        //     sign_name: "<%sign_name%>",
        //     sign_deg: "<%sign_deg%>",
        //   });

        //   const depKey = this.s3Service.generateEntityKey(
        //     "DIE",
        //     vi.id,
        //     DOCUMENT_TYPES.REQUEST_DIE_EV,
        //   );

        //   await this.s3Service.uploadFile({
        //     key: depKey,
        //     body: depBuffer,
        //     contentType:
        //       "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        //   });

        //   documentKeys.push(depKey);
        // }
      });
    }

    // Execute generation in batches of 10 to protect server CPU.
    await this.runTaskFactoriesInBatches(taskFactories);

    // Single DB update
    await prisma.dieRequestBatch.update({
      where: { id: batch.id },
      data: { documentKeys },
    });


    // =======================================================
    // 🔔 NOTIFY SENIOR MANAGER HR FOR APPROVAL
    // =======================================================

    await this.appNotificationService.notifyRole(
      Role.SENIOR_MANAGER_HR,
      {
        title: "DIE Request Letter Generated",
        message: `DIE request letters for batch ${batch.pcecRefNo} have been generated and are pending your approval.`,
        candidateId: batch.id, // using batchId as reference
        event: "DIE_REQUEST_PENDING_APPROVAL",
        redirectUrl: `/executive/die`,
      },
    );
    return {
      batchId: batch.id,
      documentKeys,
      candidateCount: batch.candidates.length,
    };
  }

  private async generateRequestLetterToDieForDependants(batchId: string, isRegenerate = false) {
    const batch = await this.repository.findBatchWithEmployees(batchId);

    if (!batch) throw new ErrorHandler("DIE request batch not found", 404);

    const hasGenerated =
      (batch.documentKeys && batch.documentKeys.length > 0) ||
      !!batch.requestLetterKey;
    if (hasGenerated && !isRegenerate) {
      throw new ErrorHandler(
        "Request letter has already been generated for this DIE batch. It cannot be generated again.",
        400,
      );
    }

    if (!batch.employees || batch.employees.length === 0) {
      throw new ErrorHandler(
        "No employees found in this DIE batch. Add employees first.",
        400,
      );
    }

    const issueDate = buildDateParts(
      batch.coverLetterIssueDate || batch.issueDate || new Date(),
    );
    const documentKeys: string[] = [];
    const employeeDocRecords: {
      employeeId: string;
      documentType: string;
      fileKey: string;
    }[] = [];
    const taskFactories: Array<() => Promise<void>> = [];

    for (const item of batch.employees) {
      taskFactories.push(async () => {
        const employee = item.employee;
        if (!employee) return;

        const cedRaw = new Date(employee.contractEndDate);
        cedRaw.setDate(cedRaw.getDate() - 1);
        const ced = buildDateParts(cedRaw);

        const tr = [
          {
            sl_no: 1,
            full_name: employee.fullName,
            designation: employee.designation?.title || "",
            passport_no: employee.nicOrPassport,
            ced: ced.day,
            ced_suffix: ced.suffix,
            ced_my: ced.monthyear,
          },
        ];

        const trd = employee.visaImmigration
          .filter((vi) => vi.relationWithCandidate !== "SELF")
          .map((vi, idx) => ({
            sl_no: idx + 1,
            full_name: vi.passportFullName,
            relation: vi.relationWithCandidate ?? "",
            passport_no: vi.passportNumber,
            ced: ced.day,
            ced_suffix: ced.suffix,
            ced_my: ced.monthyear,
          }));

        const templatePath = path.resolve(
          __dirname,
          "../templates/Request_Letter_to_DIE_Dependant_Visa.docx",
        );

        const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
          id: issueDate.day,
          id_suffix: issueDate.suffix,
          id_my: issueDate.monthyear,
          pcec_ref_no: batch.pcecRefNo,
          full_name: employee.fullName,
          tr,
          trd,
          sign: "<%%sign%>",
          sign_name: "<%sign_name%>",
          sign_deg: "<%sign_deg%>",
        });

        const s3Key = this.s3Service.generateEntityKey(
          "DIE_DEPENDANT",
          item.employeeId,
          DOCUMENT_TYPES.REQUEST_DIE_LE_DEPENDANT,
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: docxBuffer,
          contentType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        documentKeys.push(s3Key);
        employeeDocRecords.push({
          employeeId: item.employeeId,
          documentType: DOCUMENT_TYPES.REQUEST_DIE_LE_DEPENDANT,
          fileKey: s3Key,
        });
      });
    }

    await this.runTaskFactoriesInBatches(taskFactories);

    await prisma.$transaction(async (tx) => {
      if (employeeDocRecords.length > 0) {
        await tx.employeeDocument.createMany({
          data: employeeDocRecords.map((r) => ({
            employeeId: r.employeeId,
            documentType: r.documentType,
            fileKey: r.fileKey,
            fileName: r.fileKey.split("/").pop() || r.fileKey,
          })),
          skipDuplicates: true,
        });
      }
      await tx.dieRequestBatch.update({
        where: { id: batch.id },
        data: { documentKeys },
      });
    });

    return {
      batchId: batch.id,
      documentKeys,
      employeeCount: batch.employees.length,
    };
  }

  private async generateRequestLetterToDieForEmployees(batchId: string, isRegenerate = false) {
    const batch = await this.repository.findBatchWithEmployees(batchId);

    if (!batch) {
      throw new ErrorHandler("DIE request batch not found", 404);
    }

    const hasGenerated =
      (batch.documentKeys && batch.documentKeys.length > 0) ||
      !!batch.requestLetterKey;

    if (hasGenerated && !isRegenerate) {
      throw new ErrorHandler(
        "Request letter has already been generated for this DIE batch. It cannot be generated again.",
        400,
      );
    }

    if (!batch.employees || batch.employees.length === 0) {
      throw new ErrorHandler(
        "No employees found in this DIE batch. Add employees first.",
        400,
      );
    }

    const groups: Record<string, any[]> = {
      DIE: [],
      // DIE_DEPENDANT: [],
      ENTRY_VISA: [],
    };

    for (const item of batch.employees) {
      const entryType = item?.employee?.entryType;


      if (entryType === "ENTRY_VISA" || entryType === "POEA") {
        groups.ENTRY_VISA.push(item);
      }
      // else if (visaCount > 1) {
      //   groups.DIE_DEPENDANT.push(item);
      // } 
      else {
        groups.DIE.push(item);
      }
    }

    const documentKeys: string[] = [];
    const employeeDocRecords: {
      employeeId: string;
      documentType: string;
      fileKey: string;
    }[] = [];
    const taskFactories: Array<() => Promise<void>> = [];

    const issueDate = buildDateParts(
      batch.coverLetterIssueDate || batch.issueDate || new Date(),
    );

    // =============================
    // DIE (Single batch-level document)
    // =============================
    if (groups.DIE.length > 0) {
      const trData = groups.DIE.map((item, index) => {
        const e = item.employee;
        const cedRaw = new Date(e.contractEndDate);
        cedRaw.setDate(cedRaw.getDate() - 1);
        const ced = buildDateParts(cedRaw);
        return {
          sl_no: index + 1,
          full_name: e.fullName,
          designation: e.designation?.title || "",
          passport_no: e.nicOrPassport,
          nationality: e.nationality,
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        };
      });

      taskFactories.push(async () => {
        const templatePath = path.resolve(
          __dirname,
          "../templates/Request_Letter_to_DIE.docx",
        );

        const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
          id: issueDate.day,
          id_suffix: issueDate.suffix,
          id_my: issueDate.monthyear,
          pcec_ref_no: batch.pcecRefNo,
          no_of_employees: batch.employees.length,
          tr: trData,
          sign: "<%%sign%>",
          sign_name: "<%sign_name%>",
          sign_deg: "<%sign_deg%>",
        });

        const s3Key = this.s3Service.generateEntityKey(
          "DIE",
          batch.id,
          DOCUMENT_TYPES.REQUEST_DIE_LE,
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: docxBuffer,
          contentType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        documentKeys.push(s3Key);

        // Save EmployeeDocument for each employee in the DIE group
        for (const item of groups.DIE) {
          employeeDocRecords.push({
            employeeId: item.employeeId,
            documentType: DOCUMENT_TYPES.REQUEST_DIE_LE,
            fileKey: s3Key,
          });
        }
      });
    }

    // =============================
    // DIE_DEPENDANT (Parallel per employee)
    // =============================
    // for (const item of groups.DIE_DEPENDANT) {
    //   taskFactories.push(async () => {
    //     const employee = item.employee;
    //     const cedRaw = new Date(employee.contractEndDate);
    //     cedRaw.setDate(cedRaw.getDate() - 1);
    //     const ced = buildDateParts(cedRaw);

    //     const tr = [
    //       {
    //         sl_no: 1,
    //         full_name: employee.fullName,
    //         designation: employee.designation?.title || "",
    //         passport_no: employee.nicOrPassport,
    //         ced: ced.day,
    //         ced_suffix: ced.suffix,
    //         ced_my: ced.monthyear,
    //       },
    //     ];

    //     const trData: any[] = [];
    //     let counter = 1;

    //     for (const vi of employee.visaImmigration) {
    //       if (vi.relationWithCandidate !== "SELF") {
    //         trData.push({
    //           sl_no: counter++,
    //           full_name: vi.passportFullName,
    //           relation: vi.relationWithCandidate,
    //           passport_no: vi.passportNumber,
    //           ced: ced.day,
    //           ced_suffix: ced.suffix,
    //           ced_my: ced.monthyear,
    //         });
    //       }
    //     }

    //     const templatePath = path.resolve(
    //       __dirname,
    //       "../templates/Request_Letter_to_DIE_Dependant_Visa.docx",
    //     );

    //     const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
    //       id: issueDate.day,
    //       id_suffix: issueDate.suffix,
    //       id_my: issueDate.monthyear,
    //       pcec_ref_no: batch.pcecRefNo,
    //       full_name: employee.fullName,
    //       tr,
    //       trd: trData,
    //       sign: "<%%sign%>",
    //       sign_name: "<%sign_name%>",
    //       sign_deg: "<%sign_deg%>",
    //     });

    //     const s3Key = this.s3Service.generateEntityKey(
    //       "DIE_DEPENDANT",
    //       item.employeeId,
    //       DOCUMENT_TYPES.REQUEST_DIE_LE_DEPENDANT,
    //     );

    //     await this.s3Service.uploadFile({
    //       key: s3Key,
    //       body: docxBuffer,
    //       contentType:
    //         "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    //     });

    //     documentKeys.push(s3Key);
    //     employeeDocRecords.push({
    //       employeeId: item.employeeId,
    //       documentType: DOCUMENT_TYPES.REQUEST_DIE_LE_DEPENDANT,
    //       fileKey: s3Key,
    //     });
    //   });
    // }

    // =============================
    // ENTRY_VISA (Parallel including dependants)
    // =============================
    for (const item of groups.ENTRY_VISA) {
      taskFactories.push(async () => {
        const employee = item.employee;
        const cedRaw = new Date(employee.contractEndDate);
        cedRaw.setDate(cedRaw.getDate() - 1);
        const ced = buildDateParts(cedRaw);

        const templatePath = path.resolve(
          __dirname,
          "../templates/Entry_Visa_DIE.docx",
        );

        const selfVisa = employee.visaImmigration.find(
          (vi: { relationWithCandidate: string }) =>
            vi.relationWithCandidate === "SELF",
        );
        // The embassy chosen on the application (PP-1373); the old per-country address
        // is used when none was chosen so existing applications print as before.
        const embassy = resolveEmbassyAddress(
          selfVisa?.embassy,
          selfVisa?.departureCountry,
          EMBASSY_DATA,
        );

        const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
          id: issueDate.day,
          id_suffix: issueDate.suffix,
          id_my: issueDate.monthyear,
          pcec_ref_no: batch.pcecRefNo,
          full_name: employee.fullName,
          designation: employee.designation?.title || "",
          passport_no: employee.nicOrPassport,
          nationality: employee.nationality,
          visa_type: "EMPLOYMENT",
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
          address_line_1: embassy?.addressLine1 || "",
          address_line_2: embassy?.addressLine2 || "",
          sign: "<%%sign%>",
          sign_name: "<%sign_name%>",
          sign_deg: "<%sign_deg%>",
        });

        const s3Key = this.s3Service.generateEntityKey(
          "DIE",
          item.employeeId,
          DOCUMENT_TYPES.REQUEST_DIE_EV,
        );

        await this.s3Service.uploadFile({
          key: s3Key,
          body: docxBuffer,
          contentType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        documentKeys.push(s3Key);
        employeeDocRecords.push({
          employeeId: item.employeeId,
          documentType: DOCUMENT_TYPES.REQUEST_DIE_EV,
          fileKey: s3Key,
        });

        // Dependants (stored under the main employee in EmployeeDocument)
        // for (const vi of employee.visaImmigration) {
        //   if (vi.relationWithCandidate === "SELF") continue;

        //   const depEmbassy = EMBASSY_DATA[vi.departureCountry];

        //   const depBuffer = DocumentService.generateDocxBuffer(templatePath, {
        //     id: issueDate.day,
        //     id_suffix: issueDate.suffix,
        //     id_my: issueDate.monthyear,
        //     pcec_ref_no: batch.pcecRefNo,
        //     full_name: vi.passportFullName,
        //     designation: "-",
        //     visa_type: "DEPENDANT",
        //     passport_no: vi.passportNumber,
        //     nationality: vi.passportNationality,
        //     ced: ced.day,
        //     ced_suffix: ced.suffix,
        //     ced_my: ced.monthyear,
        //     address_line_1: depEmbassy?.addressLine1 || "",
        //     address_line_2: depEmbassy?.addressLine2 || "",
        //     sign: "<%%sign%>",
        //     sign_name: "<%sign_name%>",
        //     sign_deg: "<%sign_deg%>",
        //   });

        //   const depKey = this.s3Service.generateEntityKey(
        //     "DIE",
        //     vi.id,
        //     DOCUMENT_TYPES.REQUEST_DIE_EV,
        //   );

        //   await this.s3Service.uploadFile({
        //     key: depKey,
        //     body: depBuffer,
        //     contentType:
        //       "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        //   });

        //   documentKeys.push(depKey);
        //   employeeDocRecords.push({
        //     employeeId: item.employeeId,
        //     documentType: DOCUMENT_TYPES.REQUEST_DIE_EV,
        //     fileKey: depKey,
        //   });
        // }
      });
    }

    // Execute generation in batches of 10 to protect server CPU.
    await this.runTaskFactoriesInBatches(taskFactories);

    // Save EmployeeDocument records + update batch documentKeys atomically
    await prisma.$transaction(async (tx) => {
      if (employeeDocRecords.length > 0) {
        await tx.employeeDocument.createMany({
          data: employeeDocRecords.map((r) => ({
            employeeId: r.employeeId,
            documentType: r.documentType,
            fileKey: r.fileKey,
            fileName: r.fileKey.split("/").pop() || r.fileKey,
          })),
          skipDuplicates: true,
        });
      }

      await tx.dieRequestBatch.update({
        where: { id: batch.id },
        data: { documentKeys },
      });
    });

    return {
      batchId: batch.id,
      documentKeys,
      employeeCount: batch.employees.length,
    };
  }

  async getDieBatchCandidates(
    batchId: string,
    page: number,
    limit: number,
    filters?: { search?: string; nationality?: string },
  ) {
    const [batch, { items, totalCount }, nationalities] = await Promise.all([
      this.repository.findBatchById(batchId),
      this.repository.getDieBatchCandidates(batchId, page, limit, filters),
      this.repository.getDieBatchCandidateNationalities(batchId),
    ]);

    const isCandidateBatch =
      (batch?.batchType ?? "CANDIDATE").toUpperCase() === "CANDIDATE";

    let formStatusMap = new Map<string, string>();
    if (isCandidateBatch && items.length > 0) {
      const candidateIds = items
        .map((item) => item.candidateId || item.candidate?.id)
        .filter((id): id is string => Boolean(id));

      if (candidateIds.length > 0) {
        const forms = await prisma.onboardingForm.findMany({
          where: { id: { in: candidateIds } },
          select: { id: true, status: true },
        });
        forms.forEach((f) => formStatusMap.set(f.id, f.status));
      }
    }

    const candidates = items.map((item) => {
      type ViDoc = {
        id: string;
        documentType?: string;
        isApproved?: boolean;
        uploadedAt?: Date | null;
      };
      type ViRecord = {
        id: string;
        candidateId: string;
        relationWithCandidate: string;
        healthCheckAppointment: Date | null;
        healthCheckAppointmentTime: string | null;
        healthCheckResultStatus: string | null;
        arrivalDateToSriLanka: Date | null;
      };
      const c = item.candidate as typeof item.candidate & {
        documents?: ViDoc[];
        visaImmigration?: ViRecord[];
        leReapplyDate?: Date | null;
      };

      // Returns true if the latest doc of docType was uploaded after leReapplyDate,
      // or if leReapplyDate is null falls back to simple existence check.
      const hasDocAfterReapply = (
        docList: ViDoc[],
        docType: string,
        leReapplyDate: Date | null | undefined,
      ): boolean => {
        const typed = docList.filter((d) => d.documentType === docType);
        if (typed.length === 0) return false;
        if (!leReapplyDate) return true;
        const latest = typed.reduce((a, b) =>
          (a.uploadedAt?.getTime() ?? 0) >= (b.uploadedAt?.getTime() ?? 0)
            ? a
            : b,
        );
        return (
          latest.uploadedAt != null && latest.uploadedAt >= leReapplyDate
        );
      };

      const { documents, visaImmigration, ...rest } = c;
      const docs = documents ?? [];
      const leReapplyDate = c.leReapplyDate;

      const hasPaymentSlip = hasDocAfterReapply(
        docs,
        DOCUMENT_TYPES.LE_PAYMENT_SLIP,
        leReapplyDate,
      );
      const hasLeConfirmationLetter = hasDocAfterReapply(
        docs,
        DOCUMENT_TYPES.INVITATION_LETTER,
        leReapplyDate,
      );
      const hasLeCoverLetter = hasDocAfterReapply(
        docs,
        DOCUMENT_TYPES.LE_COVER_LETTER,
        leReapplyDate,
      );
      const hasInvitationLetterApproved = docs.some(
        (d) =>
          d.documentType === DOCUMENT_TYPES.INVITATION_LETTER && d.isApproved,
      );
      const hasRvStamp = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.RV_STAMP,
      );
      const hasRvPaymentSlip = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP,
      );
      const hasDocumentsUploaded = hasRvStamp && hasRvPaymentSlip;

      // SELF record only (dependants are not fetched for candidate batches)
      const selfVi = (visaImmigration ?? []).find(
        (vi) => vi.relationWithCandidate === "SELF",
      );

      const cId = item.candidateId || item.candidate?.id;
      const onboardingFormStatus =
        isCandidateBatch && cId ? formStatusMap.get(cId) ?? null : null;

      return {
        dieRequestCandidateId: item.id,
        ...rest,
        onboardingFormStatus,
        pcecApprovalStatus: (c as any)?.pcecCoverLetterApproval?.status ?? "PENDING",
        pcecApprovalHeldAt: (c as any)?.pcecCoverLetterApproval?.heldAt ?? null,
        pcecApprovalNotes: (c as any)?.pcecCoverLetterApproval?.notes ?? null,
        pcecApprovalReviewedBy: (c as any)?.pcecCoverLetterApproval?.reviewedBy ?? null,
        pcecApprovalReviewedAt: (c as any)?.pcecCoverLetterApproval?.reviewedAt ?? null,
        isPcecApproved: (c as any)?.pcecCoverLetterApproval?.status === "APPROVED",
        isPcecHold: !!(c as any)?.pcecCoverLetterApproval?.heldAt,
        isPcecRejected: (c as any)?.pcecCoverLetterApproval?.status === "REJECTED",
        pcecResubmissionStatus: (c as any)?.pcecCoverLetterApproval?.resubmissionStatus ?? null,
        pcecResubmissionReason: (c as any)?.pcecCoverLetterApproval?.resubmissionReason ?? null,
        // SELF visa immigration health check fields merged at candidate level
        healthCheckAppointment: selfVi?.healthCheckAppointment ?? null,
        healthCheckAppointmentTime: selfVi?.healthCheckAppointmentTime ?? null,
        healthCheckResultStatus: selfVi?.healthCheckResultStatus ?? null,
        arrivalDateToSriLanka: selfVi?.arrivalDateToSriLanka ?? null,
        isLeVisaIssued: c.isLeVisaIssued ?? false,
        hasLePaymentSlip: hasPaymentSlip,
        hasInvitationLetterApproved: hasInvitationLetterApproved,
        hasLeConfirmationLetter,
        hasLeCoverLetter,
        hasDocumentsUploaded,
        visaImmigration: [],
      };
    });

    return {
      candidates,
      nationalities,
      batchType: batch?.batchType,
      batchStatus: batch?.status ?? null,
      isRequestLetterGenerated:
        !!batch?.requestLetterKey || (batch?.documentKeys?.length ?? 0) > 0,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getDieBatchEmployees(batchId: string, page: number, limit: number) {
    // EMPLOYEE batches list the employees only; dependants are only needed
    // for DEPENDANT batches.
    const batch = await this.repository.findBatchById(batchId);
    const includeDependants = batch?.batchType !== "EMPLOYEE";

    const { items, totalCount } = await this.repository.getDieBatchEmployees(
      batchId,
      page,
      limit,
      includeDependants,
    );

    const employees = items.map((item) => {
      type ViDoc = { id: string; documentType?: string; isApproved?: boolean };
      type ViRecord = {
        id: string;
        employeeId: string;
        relationWithCandidate: string;
        passportNumber: string;
        passportFullName: string;
        passportNationality: string;
        passportPlaceIssued: string;
        passportDateIssued: Date | null;
        passportDateExpiry: Date | null;
        landingEndorsementType: string;
        landingEndorsementIssuedDate: Date | null;
        residenceVisaNumber: string | null;
        residenceVisaExpiryDate: Date | null;
        isLeVisaIssued: boolean;
        isEntryVisaIssued: boolean;
        isRvIssued: boolean;
        isPcecCleared: boolean;
        pcecReferenceNumber: string | null;
        healthCheckAppointment: Date | null;
        healthCheckAppointmentTime: string | null;
        healthCheckResultStatus: string | null;
        arrivalDateToSriLanka: Date | null;
        documents?: ViDoc[];
      };

      const e = item.employee as typeof item.employee & {
        documents?: ViDoc[];
        visaImmigration?: ViRecord[];
      };

      if (!e) {
        return {
          dieRequestId: item.id,
          id: item.employee?.id ?? null,
          employeeId: item.employee?.employeeId ?? null,
          fullName: null,
          nameWithInitials: null,
          nicOrPassport: null,
          nationality: null,
          isPassport: null,
          contactNumber: null,
          email: null,
          entryType: null,
          contractEndDate: null,
          isLeVisaIssued: false,
          hcuAppointmentConfirm: null,
          isHcuCleared: null,
          isPassportHandOvered: null,
          isPassportCollected: null,
          divisionCode: null,
          arrivalDateTime: null,
          designation: null,
          healthCheckAppointment: null,
          healthCheckAppointmentTime: null,
          healthCheckResultStatus: null,
          arrivalDateToSriLanka: null,
          hasLePaymentSlip: false,
          hasInvitationLetterApproved: false,
          hasLeConfirmationLetter: false,
          hasLeCoverLetter: false,
          hasDocumentsUploaded: false,
          visaImmigration: [],
        };
      }

      const { documents, visaImmigration, ...rest } = e;
      const docs = documents ?? [];
      const hasPaymentSlip = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.LE_PAYMENT_SLIP,
      );
      const hasInvitationLetterApproved = docs.some(
        (d) =>
          d.documentType === DOCUMENT_TYPES.INVITATION_LETTER && d.isApproved,
      );
      const hasLeCoverLetterEmployee = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.LE_COVER_LETTER,
      );
      const pcecDoc = docs.find(
        (d) => d.documentType === DOCUMENT_TYPES.PCEC_COVER_LETTER,
      );
      const hasPcecCoverLetter = !!pcecDoc;
      const isPcecApproved = pcecDoc?.isApproved ?? false;
      const isPcecHold = (pcecDoc as any)?.isHold ?? false;
      const isPcecRejected = (pcecDoc as any)?.isRejected ?? false;
      const hasRvStamp = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.RV_STAMP,
      );
      const hasRvPaymentSlip = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP,
      );
      const hasDocumentsUploaded = hasRvStamp && hasRvPaymentSlip;

      const selfVi = (visaImmigration ?? []).find(
        (vi) => vi.relationWithCandidate === "SELF",
      );
      const dependents = (visaImmigration ?? []).filter(
        (vi) => vi.relationWithCandidate !== "SELF",
      );

      const mappedVisaImmigration = dependents.map((vi) => {
        const viDocs = vi.documents ?? [];
        const { documents: _viDocs, ...viRest } = vi;
        return {
          ...viRest,
          isLeVisaIssued: vi.isLeVisaIssued ?? false,
          hasLePaymentSlip: viDocs.some(
            (d) => d.documentType === DOCUMENT_TYPES.LE_PAYMENT_SLIP,
          ),
          hasInvitationLetterApproved: viDocs.some(
            (d) =>
              d.documentType === DOCUMENT_TYPES.INVITATION_LETTER &&
              d.isApproved,
          ),
          hasLeConfirmationLetter: viDocs.some(
            (d) => d.documentType === DOCUMENT_TYPES.INVITATION_LETTER,
          ),
          hasLeCoverLetter: viDocs.some(
            (d) => d.documentType === DOCUMENT_TYPES.LE_COVER_LETTER,
          ),
          hasPcecCoverLetter: viDocs.some(
            (d) => d.documentType === DOCUMENT_TYPES.PCEC_COVER_LETTER,
          ),
          hasDocumentsUploaded:
            viDocs.some((d) => d.documentType === DOCUMENT_TYPES.RV_STAMP) &&
            viDocs.some(
              (d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP,
            ),
        };
      });

      return {
        dieRequestId: item.id,
        ...rest,
        healthCheckAppointment: selfVi?.healthCheckAppointment ?? null,
        healthCheckAppointmentTime: selfVi?.healthCheckAppointmentTime ?? null,
        healthCheckResultStatus: selfVi?.healthCheckResultStatus ?? null,
        arrivalDateToSriLanka: selfVi?.arrivalDateToSriLanka ?? null,
        isLeVisaIssued: e.isLeVisaIssued ?? false,
        hasLePaymentSlip: hasPaymentSlip,
        hasInvitationLetterApproved: hasInvitationLetterApproved,
        hasLeConfirmationLetter: hasInvitationLetterApproved,
        hasLeCoverLetter: hasLeCoverLetterEmployee,
        hasPcecCoverLetter,
        isPcecApproved,
        isPcecHold,
        isPcecRejected,
        hasDocumentsUploaded,
        ...(includeDependants && { visaImmigration: mappedVisaImmigration }),
      };
    });

    return {
      employees,
      batchStatus: batch?.status ?? null,
      isRequestLetterGenerated:
        !!batch?.requestLetterKey || (batch?.documentKeys?.length ?? 0) > 0,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getAllDieRequestBatches() {
    return this.repository.getAllBatches();
  }

  async downloadDieRequestBatch(batchId: string) {
    const batch = await this.repository.findBatchBybatchId(batchId);

    if (!batch) {
      throw new ErrorHandler("DIE request batch not found", 404);
    }

    if (!batch.documentKeys?.length) {
      throw new ErrorHandler("No request letter available for this batch", 404);
    }
    const downloadName = `die-request-batch-${batch.pcecRefNo.replace(/\//g, "_")}`;

    // Employees re-stamping their RV: add their submission files per person.
    const namedFiles = await this.restampDocumentService.getPendingRestampZipEntries(
      await this.repository.findEmployeeIdsInBatch(batchId),
    );

    const zipStream = this.documentService.buildZipStream(
      batch.documentKeys,
      (key) =>
        this.s3Service.getFileStreamByPath(key, { convertDocxToPdf: false }),
      downloadName,
      { convertDocxToPdf: false, namedFiles },
    );

    return { zipStream, downloadName } as {
      zipStream: Readable;
      downloadName: string;
    };
  }

  async getDieRequestBatchesPaginated(
    page: number,
    limit: number,
    search?: string,
    status?: "all" | "OPEN" | "CLOSED",
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
  ) {
    return this.repository.getAllBatchesPaginated(page, limit, search, status, batchType);
  }

  async getUserSignBuffer(userId: string): Promise<Buffer | null> {
    return this.userSignService.getUserSignBuffer(userId);
  }

  async approveDieRequestBatch(
    batchId: string,
    signatureBuffer: Buffer,
    approvedBy: { id: string; role: Role; email: string; name: string },
  ) {
    const batch = await this.repository.findBatchBybatchId(batchId);

    const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approvedBy.id);

    if (!batch) {
      throw new ErrorHandler("DIE request batch not found", 404);
    }

    if (!batch.documentKeys?.length) {
      throw new ErrorHandler(
        "Request letter not yet generated. Generate it first.",
        400,
      );
    }

    if (batch.status !== "OPEN") {
      throw new ErrorHandler("Only OPEN batches can be approved", 400);
    }

    const uniqueId = `${Date.now()}_${Math.random().toString(36).slice(2)}`;

    const signaturePath = path.resolve(
      __dirname,
      `temp_sr_sign_${uniqueId}.png`,
    );

    await fs.writeFile(signaturePath, signatureBuffer);

    const limit = pLimit(1); // serialize signing on low-CPU servers
    let aborted = false;

    try {
      await Promise.all(
        batch.documentKeys.map((docKey, index) =>
          limit(async () => {
            const { buffer: docxBuffer } =
              await this.s3Service.getFileByKey(docKey);

            // If the file is already a signed PDF (ghost upload from a previous partial run), skip it
            const isPdf =
              docxBuffer[0] === 0x25 &&
              docxBuffer[1] === 0x50 &&
              docxBuffer[2] === 0x44 &&
              docxBuffer[3] === 0x46; // %PDF
            if (isPdf) {
              console.log(
                `Document already a PDF, skipping | DocKey: ${docKey} | Index: ${index}`,
              );
              return;
            }

            const tempDocxPath = path.resolve(
              __dirname,
              `temp_die_doc_${uniqueId}_${index}.docx`,
            );

            await fs.writeFile(tempDocxPath, docxBuffer);

            try {
              const pdfBuffer = await DocumentService.generatePdfWithSignature(
                tempDocxPath,
                { sign_name: approvedBy.name, sign_deg: approverRoleDisplayName },
                { sign: signaturePath },
              );

              if (!pdfBuffer || pdfBuffer.length === 0) {
                throw new ErrorHandler("Error while signing document", 400);
              }

              // Abort flag: if another document failed, skip upload to prevent ghost writes
              if (aborted) return;

              await this.s3Service.uploadFile({
                key: docKey,
                body: pdfBuffer,
                contentType: "application/pdf",
              });

              await prisma.candidateDocument.updateMany({
                where: { fileKey: docKey },
                data: {
                  isApproved: true,
                  approvedBy: approvedBy.id,
                },
              });
            } catch (err) {
              aborted = true;
              throw err;
            } finally {
              if (await fileExists(tempDocxPath)) {
                await fs.unlink(tempDocxPath);
              }
            }
          }),
        ),
      );

      await this.repository.approveDieBatch(batchId, approvedBy.id);

      await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "DIE Batch Approved",
        message: `DIE batch ${batch.pcecRefNo} has been approved by Senior Manager HR. Please generate the LE letter to proceed.`,
        candidateId: batchId,
        event: "GENERATE_LE_LETTER_REQUIRED",
        redirectUrl: `/visa/team-head/le-workorder`,
      });

      return {
        success: true,
        message: "DIE batch approved successfully",
        batchId,
      };
    } finally {
      if (await fileExists(signaturePath)) {
        await fs.unlink(signaturePath);
      }
    }
  }

  async uploadPcecCoverLetterForEmployee(
    dieRequestBatchId: string,
    employeeId: string,
    file: Express.Multer.File,
    dependantOnly = false,
  ) {
    const batch = await this.repository.findBatchById(dieRequestBatchId);
    if (!batch) throw new ErrorHandler("DIE batch not found", 404);
    if (batch.status !== "OPEN")
      throw new ErrorHandler("DIE batch is not open", 400);

    const fileBuffer = await readFile(file.path);

    // Fetch employee contractEndDate and non-SELF dependants
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: {
        fullName: true,
        subdivisionCode: true,
        contractEndDate: true,
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          select: { id: true },
        },
      },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    // Upload main employee cover letter (skipped for dependant-only batches)
    let s3Key: string | null = null;
    if (!dependantOnly) {
      s3Key = this.s3Service.generateEntityKey(
        "employees",
        employeeId,
        DOCUMENT_TYPES.PCEC_COVER_LETTER,
      );
      await this.s3Service.uploadFile({
        key: s3Key,
        body: fileBuffer,
        contentType: file.mimetype,
      });
    }

    // Upload cover letter for each non-SELF visaImmigration (use vi.id as entityId for unique keys)
    const viUploads: { viId: string; key: string }[] = [];
    for (const vi of employee.visaImmigration) {
      const viKey = this.s3Service.generateEntityKey(
        "visa-immigration",
        vi.id,
        DOCUMENT_TYPES.PCEC_COVER_LETTER,
      );
      await this.s3Service.uploadFile({
        key: viKey,
        body: fileBuffer,
        contentType: file.mimetype,
      });
      viUploads.push({ viId: vi.id, key: viKey });
    }

    await unlink(file.path);

    await prisma.$transaction(async (tx) => {
      // Create employee cover letter document (skipped for dependant-only batches)
      if (!dependantOnly && s3Key) {
        await tx.employeeDocument.create({
          data: {
            employeeId,
            documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
            fileName: file.originalname,
            fileKey: s3Key,
            fileSize: file.size,
            mimeType: file.mimetype,
            contractEndDate: employee.contractEndDate,
          },
        });
      }

      // Create cover letter document for each non-SELF visaImmigration
      for (const { viId, key } of viUploads) {
        await tx.employeeDocument.create({
          data: {
            employeeId,
            documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
            fileName: file.originalname,
            fileKey: key,
            fileSize: file.size,
            mimeType: file.mimetype,
            contractEndDate: employee.contractEndDate,
            visaImmigrationId: viId,
          },
        });
      }

      await tx.employee.update({
        where: { id: employeeId },
        data: { isPcecCleared: true },
      });

      // Add to this DIE batch if not already there (an employee can be in
      // several DIE batches, e.g. onboarding/dependant and later RV renewal)
      const existingEntry = await tx.dieRequestCandidate.findFirst({
        where: { employeeId, dieRequestBatchId },
      });
      if (!existingEntry) {
        await tx.dieRequestCandidate.create({
          data: { dieRequestBatchId, employeeId },
        });
      }
    });

    if (employee.subdivisionCode) {
      const divisionsRepository = new DivisionsRepository();
      const subdivisionEmails =
        await divisionsRepository.getAllSubdivisionEmailsByLobCode(
          employee.subdivisionCode,
        );

      const pcecEmailRecipients = [
        subdivisionEmails?.divisionErEmail,
        subdivisionEmails?.divisionHeadEmail,
        subdivisionEmails?.hrbpEmail,
        subdivisionEmails?.hrbpHeadEmail,
      ].filter((e): e is string => !!e);

      if (pcecEmailRecipients.length > 0) {
        await emailQueueService.queuePcecRecommendationReceived({
          email: pcecEmailRecipients,
          employeeName: employee.fullName,
        });
      }
    }

    return { success: true, employeeId, s3Key };
  }

  async generateInvitationLetterForEmployeeDependant(visaImmigrationId: string) {
    const vi = await prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
      select: {
        id: true,
        employeeId: true,
        passportFullName: true,
        passportNumber: true,
        relationWithCandidate: true,
        employee: {
          select: {
            entryType: true,
            designation: { select: { title: true } },
            residentialAddress: true,
          },
        },
      },
    });
    if (!vi || vi.relationWithCandidate === "SELF") {
      throw new ErrorHandler("Dependant visa record not found", 404);
    }

    const entryTypeLabel =
      vi.employee?.entryType === "ENTRY_VISA" || vi.employee?.entryType === "POEA"
        ? "Entry Visa"
        : "Landing Endorsement";

    const issueDate = buildDateParts(new Date());
    const templatePath = path.resolve(__dirname, "../templates/Invitation_Letter.docx");

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      full_name: vi.passportFullName,
      designation: vi.employee?.designation?.title ?? "",
      passport_no: vi.passportNumber,
      entry_type: entryTypeLabel,
      address: formatAddress(vi.employee?.residentialAddress),
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
    });

    const s3Key = this.s3Service.generateEntityKey(
      "visa-immigration",
      visaImmigrationId,
      DOCUMENT_TYPES.INVITATION_LETTER,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await prisma.employeeDocument.upsert({
      where: { fileKey: s3Key },
      update: { fileName: "Invitation_Letter.docx", fileSize: docxBuffer.length },
      create: {
        employeeId: vi.employeeId,
        visaImmigrationId,
        documentType: DOCUMENT_TYPES.INVITATION_LETTER,
        fileName: "Invitation_Letter.docx",
        fileKey: s3Key,
        fileSize: docxBuffer.length,
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        isApproved: false,
      },
    });

    return { success: true };
  }

  private dependantInviteLetterSelect = {
    id: true,
    passportFullName: true,
    passportNumber: true,
    passportNationality: true,
    relationWithCandidate: true,
    employee: {
      select: {
        id: true,
        employeeId: true,
        fullName: true,
        nicOrPassport: true,
        designation: { select: { title: true } },
      },
    },
  } as const;

  async getDependantsWithPendingInviteLetter(params: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(5, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const where: Prisma.EmployeeVisaImmigrationWhereInput = {
      relationWithCandidate: { not: "SELF" },
      documents: {
        some: { documentType: DOCUMENT_TYPES.INVITATION_LETTER, isApproved: false },
      },
    };

    if (params.search?.trim()) {
      const search = params.search.trim();
      where.OR = [
        { passportFullName: { contains: search, mode: "insensitive" } },
        { passportNumber: { contains: search, mode: "insensitive" } },
        { employee: { fullName: { contains: search, mode: "insensitive" } } },
        { employee: { employeeId: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [items, totalCount] = await Promise.all([
      prisma.employeeVisaImmigration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: {
          ...this.dependantInviteLetterSelect,
          documents: {
            where: { documentType: DOCUMENT_TYPES.INVITATION_LETTER },
            select: { id: true, documentType: true, fileName: true, fileKey: true, isApproved: true, uploadedAt: true },
          },
        },
      }),
      prisma.employeeVisaImmigration.count({ where }),
    ]);

    return { items, totalCount, page, limit, totalPages: Math.ceil(totalCount / limit) };
  }

  async getDependantsWithApprovedInviteLetter(params: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(5, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const where: Prisma.EmployeeVisaImmigrationWhereInput = {
      relationWithCandidate: { not: "SELF" },
      documents: {
        some: { documentType: DOCUMENT_TYPES.INVITATION_LETTER, isApproved: true },
      },
    };

    if (params.search?.trim()) {
      const search = params.search.trim();
      where.OR = [
        { passportFullName: { contains: search, mode: "insensitive" } },
        { passportNumber: { contains: search, mode: "insensitive" } },
        { employee: { fullName: { contains: search, mode: "insensitive" } } },
        { employee: { employeeId: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [items, totalCount] = await Promise.all([
      prisma.employeeVisaImmigration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: {
          ...this.dependantInviteLetterSelect,
          documents: {
            where: { documentType: DOCUMENT_TYPES.INVITATION_LETTER, isApproved: true },
            select: { id: true, documentType: true, fileName: true, fileKey: true, isApproved: true, uploadedAt: true },
          },
        },
      }),
      prisma.employeeVisaImmigration.count({ where }),
    ]);

    return { items, totalCount, page, limit, totalPages: Math.ceil(totalCount / limit) };
  }

  async approveDependantInvitationLetters(
    visaImmigrationIds: string[],
    signatureFile: Express.Multer.File | undefined,
    approvedBy: { id: string; role: string; email: string; name: string },
  ) {
    let signatureTempPath: string;
    if (signatureFile) {
      signatureTempPath = path.resolve(__dirname, `temp_dep_sign_${randomUUID()}.png`);
      writeFileSync(signatureTempPath, await readFile(signatureFile.path));
    } else {
      const profileSignBuffer = await this.userSignService.getUserSignBuffer(approvedBy.id);
      if (!profileSignBuffer) {
        throw new ErrorHandler("Please upload your signature in the Profile section first.", 400);
      }
      signatureTempPath = path.resolve(__dirname, `temp_dep_sign_${randomUUID()}.png`);
      writeFileSync(signatureTempPath, profileSignBuffer);
    }

    const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approvedBy.id);

    const dependants = await prisma.employeeVisaImmigration.findMany({
      where: { id: { in: visaImmigrationIds } },
      select: {
        id: true,
        documents: {
          where: { documentType: DOCUMENT_TYPES.INVITATION_LETTER },
          select: { id: true, fileKey: true },
        },
      },
    });

    type Result = { visaImmigrationId: string; status: string; error?: string };
    const results: Result[] = [];

    try {
      for (const visaImmigrationId of visaImmigrationIds) {
        const dependant = dependants.find((d) => d.id === visaImmigrationId);
        const doc = dependant?.documents[0];
        if (!doc) {
          results.push({ visaImmigrationId, status: "failed", error: "Invitation letter document not found" });
          continue;
        }

        const { buffer: docxBuffer } = await this.s3Service.getFileByKey(doc.fileKey);
        const isPdf = docxBuffer[0] === 0x25 && docxBuffer[1] === 0x50 && docxBuffer[2] === 0x44 && docxBuffer[3] === 0x46;
        if (isPdf) {
          results.push({ visaImmigrationId, status: "approved" });
          continue;
        }

        const tempDocxPath = path.resolve(
          __dirname,
          `temp_dep_invite_${randomUUID()}.docx`,
        );
        writeFileSync(tempDocxPath, docxBuffer);
        try {
          const signedPdfBuffer = await DocumentService.generatePdfWithSignature(
            tempDocxPath,
            { sign_name: approvedBy.name, sign_deg: approverRoleDisplayName || "" },
            { sign: signatureTempPath },
          );
          if (!signedPdfBuffer || signedPdfBuffer.length === 0) {
            throw new ErrorHandler("Error while signing document", 400);
          }
          await this.s3Service.uploadFile({
            key: doc.fileKey,
            body: signedPdfBuffer,
            contentType: "application/pdf",
          });
          await prisma.employeeDocument.update({
            where: { id: doc.id },
            data: { isApproved: true, approvedBy: approvedBy.id, approvedAt: new Date() },
          });
          results.push({ visaImmigrationId, status: "approved" });
        } catch (err) {
          console.error(`Error signing dependant invitation letter ${doc.fileKey}:`, err);
          results.push({ visaImmigrationId, status: "failed", error: "Failed to sign document" });
        } finally {
          if (existsSync(tempDocxPath)) unlinkSync(tempDocxPath);
        }
      }
    } finally {
      if (existsSync(signatureTempPath)) unlinkSync(signatureTempPath);
    }

    return { success: true, results };
  }

  async uploadEmployeeDependantLePayment(
    visaImmigrationId: string,
    landingEndorsementIssuedDate: string,
    file: Express.Multer.File,
  ) {
    const vi = await prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
      select: { id: true, employeeId: true, employee: { select: { contractEndDate: true } }, relationWithCandidate: true },
    });
    if (!vi || vi.relationWithCandidate === "SELF") {
      throw new ErrorHandler("Dependant visa record not found", 404);
    }

    // Petty cash check — employee must belong to an LE batch with issued petty cash
    const leBatchItem = await prisma.leBatchItem.findFirst({
      where: { employeeId: vi.employeeId },
      include: { batch: { include: { pettyCash: true } } },
      orderBy: { createdAt: "desc" },
    });
    const pettyCash = leBatchItem?.batch?.pettyCash;
    if (!pettyCash) {
      throw new ErrorHandler(
        "No petty cash record found for this employee's LE batch. Please create and approve a petty cash request before uploading payment slips.",
        400,
      );
    }
    if (pettyCash.status === "PENDING") {
      throw new ErrorHandler(
        "Petty cash is still pending approval. It must be approved and issued before uploading payment slips.",
        400,
      );
    }
    if (pettyCash.status === "APPROVED") {
      throw new ErrorHandler(
        "Petty cash has been approved but not yet issued. It must be issued before uploading payment slips.",
        400,
      );
    }
    if (!["ISSUED", "SETTLED"].includes(pettyCash.status)) {
      throw new ErrorHandler(
        `Petty cash status is "${pettyCash.status}". It must be issued before uploading payment slips.`,
        400,
      );
    }

    const fileBuffer = await readFile(file.path);
    const s3Key = this.s3Service.generateEntityKey(
      "visa-immigration",
      visaImmigrationId,
      DOCUMENT_TYPES.LE_PAYMENT_SLIP,
    );

    await this.s3Service.uploadFile({ key: s3Key, body: fileBuffer, contentType: file.mimetype });
    await unlink(file.path);

    await prisma.$transaction(async (tx) => {
      await tx.employeeDocument.upsert({
        where: { fileKey: s3Key },
        update: { fileName: file.originalname, fileSize: file.size, mimeType: file.mimetype },
        create: {
          employeeId: vi.employeeId,
          visaImmigrationId,
          documentType: DOCUMENT_TYPES.LE_PAYMENT_SLIP,
          fileName: file.originalname,
          fileKey: s3Key,
          fileSize: file.size,
          mimeType: file.mimetype,
          contractEndDate: vi.employee?.contractEndDate,
        },
      });
      await tx.employeeVisaImmigration.update({
        where: { id: visaImmigrationId },
        data: { landingEndorsementIssuedDate: new Date(landingEndorsementIssuedDate) },
      });
    });

    return { success: true };
  }

  async uploadEmployeeDependantLeCoverLetter(
    employeeId: string,
    visaImmigrationId: string,
    file: Express.Multer.File,
  ) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: { contractEndDate: true },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const vi = await prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
      select: { id: true, employeeId: true, passportFullName: true, relationWithCandidate: true },
    });
    if (!vi || vi.employeeId !== employeeId || vi.relationWithCandidate === "SELF") {
      throw new ErrorHandler("Dependant visa record not found", 404);
    }

    const fileBuffer = await readFile(file.path);
    const s3Key = this.s3Service.generateEntityKey(
      "visa-immigration",
      visaImmigrationId,
      DOCUMENT_TYPES.LE_COVER_LETTER,
    );

    await this.s3Service.uploadFile({ key: s3Key, body: fileBuffer, contentType: file.mimetype });
    await unlink(file.path);

    await prisma.employeeDocument.upsert({
      where: { fileKey: s3Key },
      update: {
        fileName: file.originalname,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
      create: {
        employeeId,
        visaImmigrationId,
        documentType: DOCUMENT_TYPES.LE_COVER_LETTER,
        fileName: file.originalname,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
        contractEndDate: employee.contractEndDate,
      },
    });

    return { success: true };
  }

  async addEmployeesToDieBatch(
    dieRequestBatchId: string,
    employeeIds: string[],
  ) {
    if (!employeeIds?.length) {
      throw new ErrorHandler("At least one employee is required", 400);
    }

    const batch = await this.repository.findBatchById(dieRequestBatchId);
    if (!batch) {
      throw new ErrorHandler("DIE batch not found", 404);
    }
    if (batch.status !== "OPEN") {
      throw new ErrorHandler(
        "Only OPEN DIE batches can accept new employees",
        400,
      );
    }

    const maxBatchSize = await this.configRepository.getBatchEntryLimit();
    const existing =
      await this.repository.getEmployeeIdsInBatch(dieRequestBatchId);
    const toAdd = employeeIds.filter((id) => !existing.includes(id));

    if (existing.length + toAdd.length > maxBatchSize) {
      throw new ErrorHandler(
        `Batch limit exceeded. A batch cannot have more than ${maxBatchSize} entries (currently ${existing.length}, attempting to add ${toAdd.length}).`,
        400,
      );
    }

    const added = await this.repository.addEmployeesToBatch(
      dieRequestBatchId,
      toAdd,
    );

    return {
      added: added.length,
      skipped: employeeIds.length - toAdd.length,
      totalInBatch: existing.length + added.length,
    };
  }

  async addCandidatesToDieBatch(
    dieRequestBatchId: string,
    candidateIds: string[],
  ) {
    if (!candidateIds?.length) {
      throw new ErrorHandler("At least one candidate is required", 400);
    }

    const batch = await this.repository.findBatchById(dieRequestBatchId);
    if (!batch) {
      throw new ErrorHandler("DIE batch not found", 404);
    }
    if (batch.status !== "OPEN") {
      throw new ErrorHandler(
        "Only OPEN DIE batches can accept new candidates",
        400,
      );
    }

    const maxBatchSize = await this.configRepository.getBatchEntryLimit();
    const existing =
      await this.repository.getCandidateIdsInBatch(dieRequestBatchId);
    const toAdd = candidateIds.filter((id) => !existing.includes(id));

    if (existing.length + toAdd.length > maxBatchSize) {
      throw new ErrorHandler(
        `Batch limit exceeded. A batch cannot have more than ${maxBatchSize} entries (currently ${existing.length}, attempting to add ${toAdd.length}).`,
        400,
      );
    }

    const added = await this.repository.addCandidatesToBatch(
      dieRequestBatchId,
      toAdd,
    );

    return {
      added: added.length,
      skipped: candidateIds.length - toAdd.length,
      totalInBatch: existing.length + added.length,
    };
  }

  /**
   * Close an EMPLOYEE DIE batch. Employees are not pushed into HCU here — they
   * go into an EMPLOYEE/RENEWAL HCU batch when Visa Team confirms their slot.
   */
  async closeEmployeeBatch(batchId: string) {
    const batch = await this.repository.findBatchById(batchId);
    if (!batch) throw new ErrorHandler("DIE batch not found", 404);
    if (batch.batchType !== "EMPLOYEE")
      throw new ErrorHandler("Only EMPLOYEE DIE batches can be closed here", 400);
    if (batch.status === "CLOSED")
      throw new ErrorHandler("Batch is already closed", 400);

    const employeeCount = await this.repository.countEmployeesInBatch(batchId);
    if (!employeeCount)
      throw new ErrorHandler("No employees found in this batch", 400);

    await this.repository.closeBatch(batchId);

    return { batchId, status: "CLOSED", employeeCount };
  }

  async getBatchInfo() {
    return this.repository.getBatchCounts();
  }

  async getOpenDieBatches(batchType?: string) {
    return this.repository.findOpenDieBatches(batchType);
  }

  private async copyBatchCoverLetterKey(
    sourceKey: string,
    entitySuffix: "candidates" | "employees",
    entityId: string,
    index?: number,
  ): Promise<string> {
    const destKey = this.s3Service.generateEntityKey(
      entitySuffix,
      entityId,
      DOCUMENT_TYPES.PCEC_COVER_LETTER,
      index,
    );
    await this.s3Service.copyFile(sourceKey, destKey);
    return destKey;
  }

  async uploadPcecCoverLetterBulk(
    dieRequestBatchId: string,
    file?: Express.Multer.File,
    options: {
      candidateIds?: string[];
      employeeIds?: string[];
      dependantOnly?: boolean;
    } = {},
    userId?: string,
  ) {
    const batch = await this.repository.findBatchById(dieRequestBatchId);
    if (!batch) throw new ErrorHandler("DIE batch not found", 404);
    if (batch.status !== "OPEN")
      throw new ErrorHandler("DIE batch is not open", 400);

    const fullBatch = await prisma.dieRequestBatch.findUnique({
      where: { id: dieRequestBatchId },
      select: { pcecRefNo: true, coverLetterKey: true },
    });
    const pcecRefNo = fullBatch?.pcecRefNo || dieRequestBatchId;

    let s3Key = fullBatch?.coverLetterKey;
    let fileName = `${pcecRefNo}_PCEC_Cover_Letter.pdf`;
    let fileSize = 0;
    let mimeType = "application/pdf";

    if (file) {
      const fileBuffer = await readFile(file.path);
      s3Key = this.s3Service.generateEntityKey(
        "PCEC",
        encodeURIComponent(pcecRefNo),
        DOCUMENT_TYPES.PCEC_COVER_LETTER,
      );

      await this.s3Service.uploadFile({
        key: s3Key,
        body: fileBuffer,
        contentType: file.mimetype,
      });

      await unlink(file.path);
      fileName = file.originalname;
      fileSize = file.size;
      mimeType = file.mimetype;
    } else if (!s3Key) {
      throw new ErrorHandler(
        "No cover letter found for this DIE batch. Please upload a cover letter.",
        400,
      );
    }

    const uploadedAt = new Date();
    const candidateIds = options.candidateIds || [];
    const employeeIds = options.employeeIds || [];

    // Copy the batch cover letter to a unique S3 key per candidate/employee/dependant
    // so CandidateDocument.fileKey / EmployeeDocument.fileKey (@unique) never collide.
    const candidateKeyMap = new Map<string, string>();
    const employeeKeyMap = new Map<string, string>();
    const empDepKeyMap = new Map<string, string>();
    const empDepMap = new Map<string, { contractEndDate: Date | null; viIds: string[] }>();

    for (const candidateId of candidateIds) {
      candidateKeyMap.set(
        candidateId,
        await this.copyBatchCoverLetterKey(s3Key, "candidates", candidateId),
      );
    }

    for (const employeeId of employeeIds) {
      const employee = await prisma.employee.findUnique({
        where: { id: employeeId },
        select: {
          contractEndDate: true,
          visaImmigration: { where: { relationWithCandidate: { not: "SELF" } }, select: { id: true } },
        },
      });
      if (!employee) continue;

      const viIds = employee.visaImmigration.map((v) => v.id);
      empDepMap.set(employeeId, { contractEndDate: employee.contractEndDate, viIds });

      if (!options.dependantOnly) {
        employeeKeyMap.set(
          employeeId,
          await this.copyBatchCoverLetterKey(s3Key, "employees", employeeId),
        );
      }

      for (let i = 0; i < viIds.length; i++) {
        empDepKeyMap.set(
          viIds[i],
          await this.copyBatchCoverLetterKey(s3Key, "employees", employeeId, i + 1),
        );
      }
    }

    // 2. Process in transaction
    await prisma.$transaction(async (tx) => {
      // Update batch coverLetterKey if not set
      await tx.dieRequestBatch.update({
        where: { id: dieRequestBatchId },
        data: { coverLetterKey: s3Key },
      });

      // A. Candidates
      for (const candidateId of candidateIds) {
        const candFileKey = candidateKeyMap.get(candidateId)!;
        const existingDoc = await tx.candidateDocument.findFirst({
          where: { candidateId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
        });

        if (existingDoc) {
          await tx.candidateDocument.update({
            where: { id: existingDoc.id },
            data: {
              fileKey: candFileKey,
              fileName,
              fileSize,
              mimeType,
              isApproved: false,
              isHold: false,
              isRejected: false,
              uploadedAt,
            },
          });
        } else {
          await tx.candidateDocument.create({
            data: {
              candidateId,
              documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
              fileName,
              fileKey: candFileKey,
              fileSize,
              mimeType,
              uploadedAt,
            },
          });
        }

        await tx.candidate.update({
          where: { id: candidateId },
          data: { isPcecCleared: true },
        });

        const existingBatchItem = await tx.dieRequestCandidate.findFirst({
          where: { dieRequestBatchId, candidateId },
        });
        if (!existingBatchItem) {
          await tx.dieRequestCandidate.create({
            data: { dieRequestBatchId, candidateId },
          });
        }
      }

      // B. Employees
      for (const employeeId of employeeIds) {
        const empInfo = empDepMap.get(employeeId);
        if (!empInfo) continue;

        if (!options.dependantOnly) {
          const empFileKey = employeeKeyMap.get(employeeId)!;
          const existingEmpDoc = await tx.employeeDocument.findFirst({
            where: { employeeId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER, visaImmigrationId: null },
          });

          if (existingEmpDoc) {
            await tx.employeeDocument.update({
              where: { id: existingEmpDoc.id },
              data: {
                fileKey: empFileKey,
                fileName,
                fileSize,
                mimeType,
                contractEndDate: empInfo.contractEndDate,
                uploadedAt,
              },
            });
          } else {
            await tx.employeeDocument.create({
              data: {
                employeeId,
                documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
                fileName,
                fileKey: empFileKey,
                fileSize,
                mimeType,
                contractEndDate: empInfo.contractEndDate,
                uploadedAt,
              },
            });
          }
        }

        // Non-SELF dependents
        for (const viId of empInfo.viIds) {
          const depFileKey = empDepKeyMap.get(viId)!;
          const existingViDoc = await tx.employeeDocument.findFirst({
            where: { employeeId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER, visaImmigrationId: viId },
          });

          if (existingViDoc) {
            await tx.employeeDocument.update({
              where: { id: existingViDoc.id },
              data: {
                fileKey: depFileKey,
                fileName,
                fileSize,
                mimeType,
                contractEndDate: empInfo.contractEndDate,
                uploadedAt,
              },
            });
          } else {
            await tx.employeeDocument.create({
              data: {
                employeeId,
                documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
                fileName,
                fileKey: depFileKey,
                fileSize,
                mimeType,
                contractEndDate: empInfo.contractEndDate,
                visaImmigrationId: viId,
                uploadedAt,
              },
            });
          }
        }

        await tx.employee.update({
          where: { id: employeeId },
          data: { isPcecCleared: true },
        });

        const existingEmpBatchItem = await tx.dieRequestCandidate.findFirst({
          where: { dieRequestBatchId, employeeId },
        });
        if (!existingEmpBatchItem) {
          await tx.dieRequestCandidate.create({
            data: { dieRequestBatchId, employeeId },
          });
        }
      }
    });

    // 3. Upsert PcecCoverLetterApproval for Candidates & Notify
    for (const candidateId of candidateIds) {
      const candidate = await prisma.candidate.findUnique({
        where: { id: candidateId },
        select: { fullName: true, divisionCode: true, subdivisionCode: true },
      });
      if (candidate) {
        await this.pcecApprovalRepository.upsert({
          candidateId,
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? null,
          uploadedAt,
        });

        await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
          title: "PCEC Cover Letter Uploaded",
          message: `A PCEC cover letter has been uploaded for ${candidate.fullName}. It is awaiting your approval.`,
          candidateId,
          event: "PCEC_COVER_LETTER_UPLOADED",
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
          redirectUrl: `/division-er/pcec-approval`,
        });

        await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
          title: "PCEC Cover Letter Uploaded",
          message: `A PCEC cover letter has been uploaded for ${candidate.fullName}. It is awaiting your approval.`,
          candidateId,
          event: "PCEC_COVER_LETTER_UPLOADED",
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
          redirectUrl: `/division-head/pcec-approval`,
        });
      }
    }

    return {
      success: true,
      fileKey: s3Key,
      candidatesCount: candidateIds.length,
      employeesCount: employeeIds.length,
    };
  }

  async removeDieBatchEntry(
    dieRequestBatchId: string,
    options: {
      candidateId?: string;
      employeeId?: string;
      reason: string;
    },
    actor: { id: string; role?: string },
  ) {
    const { candidateId, employeeId, reason } = options;
    if (!candidateId && !employeeId) {
      throw new ErrorHandler("candidateId or employeeId is required", 400);
    }
    if (!reason || !reason.trim()) {
      throw new ErrorHandler("Reason is mandatory for removing an entry", 400);
    }

    const batch = await this.repository.findBatchById(dieRequestBatchId);
    if (!batch) throw new ErrorHandler("DIE batch not found", 404);

    let isWoApproved = false;
    let candidateName = "";
    let candidateDivisionCode: string | undefined;

    if (candidateId) {
      const candidate = await prisma.candidate.findUnique({
        where: { id: candidateId },
        select: {
          fullName: true,
          divisionCode: true,
          pcecCoverLetterApproval: { select: { status: true } },
        },
      });
      if (!candidate) throw new ErrorHandler("Candidate not found", 404);
      candidateName = candidate.fullName;
      candidateDivisionCode = candidate.divisionCode;
      isWoApproved = candidate.pcecCoverLetterApproval?.status === PcecApprovalStatus.APPROVED;

      await prisma.$transaction(async (tx) => {
        // 1. Delete from DieRequestCandidate
        await tx.dieRequestCandidate.deleteMany({
          where: { dieRequestBatchId, candidateId },
        });

        // 2. Detach PCEC cover letter document
        await tx.candidateDocument.deleteMany({
          where: { candidateId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
        });

        // 3. Reset candidate status to "Pending PCEC"
        await tx.candidate.update({
          where: { id: candidateId },
          data: { isPcecCleared: false },
        });

        // 4. Remove / reset PcecCoverLetterApproval record
        await tx.pcecCoverLetterApproval.deleteMany({
          where: { candidateId },
        });

        // 5. Audit Log
        await tx.auditLog.create({
          data: {
            entity: "DIE_REQUEST_BATCH",
            entityId: dieRequestBatchId,
            action: "REMOVE_ENTRY",
            actor: actor.id,
            metadata: {
              candidateId,
              candidateName,
              reason,
              wasWoApproved: isWoApproved,
              date: new Date().toISOString(),
            },
          },
        });
      });

      // 6. If WO was already approved, notify Division ER
      if (isWoApproved) {
        await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
          title: "Approved Candidate Removed from DIE Batch",
          message: `${candidateName} was removed from DIE batch by Visa Team. Reason: ${reason}`,
          candidateId,
          event: "DIE_ENTRY_REMOVED_AFTER_WO_APPROVAL",
          divisionCode: candidateDivisionCode,
          redirectUrl: `/division-er/pcec-approval`,
        });
      }
    } else if (employeeId) {
      const employee = await prisma.employee.findUnique({
        where: { id: employeeId },
        select: { fullName: true, divisionCode: true },
      });
      if (!employee) throw new ErrorHandler("Employee not found", 404);

      await prisma.$transaction(async (tx) => {
        await tx.dieRequestCandidate.deleteMany({
          where: { dieRequestBatchId, employeeId },
        });

        await tx.employeeDocument.deleteMany({
          where: { employeeId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
        });

        await tx.employee.update({
          where: { id: employeeId },
          data: { isPcecCleared: false },
        });

        await tx.auditLog.create({
          data: {
            entity: "DIE_REQUEST_BATCH",
            entityId: dieRequestBatchId,
            action: "REMOVE_ENTRY",
            actor: actor.id,
            metadata: {
              employeeId,
              employeeName: employee.fullName,
              reason,
              date: new Date().toISOString(),
            },
          },
        });
      });
    }

    return {
      success: true,
      message: "Entry successfully removed from batch and cover letter detached.",
    };
  }

  async moveDieBatchEntry(
    sourceBatchId: string,
    options: {
      targetBatchId: string;
      candidateId?: string;
      employeeId?: string;
      keepCoverLetter?: "SOURCE" | "TARGET";
      reason?: string;
    },
    actor: { id: string; role?: string },
  ) {
    const { targetBatchId, candidateId, employeeId, keepCoverLetter, reason } = options;
    if (!candidateId && !employeeId) {
      throw new ErrorHandler("candidateId or employeeId is required", 400);
    }
    if (sourceBatchId === targetBatchId) {
      throw new ErrorHandler("Target batch must be different from source batch", 400);
    }

    const [sourceBatch, targetBatch] = await Promise.all([
      prisma.dieRequestBatch.findUnique({
        where: { id: sourceBatchId },
        select: { id: true, status: true, batchType: true, pcecRefNo: true, coverLetterKey: true },
      }),
      prisma.dieRequestBatch.findUnique({
        where: { id: targetBatchId },
        select: { id: true, status: true, batchType: true, pcecRefNo: true, coverLetterKey: true },
      }),
    ]);

    if (!sourceBatch) throw new ErrorHandler("Source DIE batch not found", 404);
    if (!targetBatch) throw new ErrorHandler("Target DIE batch not found", 404);
    if (targetBatch.status !== "OPEN") {
      throw new ErrorHandler("Target DIE batch is not open", 400);
    }
    if (sourceBatch.batchType !== targetBatch.batchType) {
      throw new ErrorHandler(
        `Cannot move entry between different batch types (${sourceBatch.batchType} to ${targetBatch.batchType})`,
        400,
      );
    }

    // Check conflict: does target batch have a different cover letter?
    const hasDifferentCoverLetter =
      sourceBatch.coverLetterKey &&
      targetBatch.coverLetterKey &&
      sourceBatch.coverLetterKey !== targetBatch.coverLetterKey;

    if (hasDifferentCoverLetter && !keepCoverLetter) {
      return {
        conflict: true,
        sourceCoverLetterKey: sourceBatch.coverLetterKey,
        targetCoverLetterKey: targetBatch.coverLetterKey,
        message:
          "The target batch has a different PCEC document. Please choose which one to keep.",
      };
    }

    const maxBatchSize = await this.configRepository.getBatchEntryLimit();
    const targetCandidateIds = await this.repository.getCandidateIdsInBatch(targetBatchId);
    const targetEmployeeIds = await this.repository.getEmployeeIdsInBatch(targetBatchId);
    const targetTotal = targetCandidateIds.length + targetEmployeeIds.length;
    if (targetTotal >= maxBatchSize) {
      throw new ErrorHandler(
        `Target batch has reached the maximum batch limit of ${maxBatchSize} entries`,
        400,
      );
    }

    let isWoApproved = false;
    let candidateName = "";
    let candidateDivisionCode: string | undefined;

    if (candidateId) {
      const candidate = await prisma.candidate.findUnique({
        where: { id: candidateId },
        select: {
          fullName: true,
          divisionCode: true,
          entryType: true,
          nationality: true,
          pcecCoverLetterApproval: { select: { status: true } },
        },
      });
      if (!candidate) throw new ErrorHandler("Candidate not found", 404);
      candidateName = candidate.fullName;
      candidateDivisionCode = candidate.divisionCode;
      isWoApproved = candidate.pcecCoverLetterApproval?.status === PcecApprovalStatus.APPROVED;

      if (candidate.entryType === "ENTRY_VISA" && candidate.nationality) {
        // For entry visas, batches are separated by nationality
        const targetCandidates = await prisma.dieRequestCandidate.findMany({
          where: { dieRequestBatchId: targetBatchId, candidateId: { not: null } },
          include: { candidate: { select: { nationality: true, entryType: true } } },
        });
        const hasMismatchedNationality = targetCandidates.some(
          (tc) =>
            tc.candidate?.nationality &&
            tc.candidate.nationality.toLowerCase() !==
            candidate.nationality.toLowerCase(),
        );
        if (hasMismatchedNationality) {
          throw new ErrorHandler(
            "For entry visas, batches are separated by nationality. Target batch contains entries of a different nationality.",
            400,
          );
        }
      }

      if (targetCandidateIds.includes(candidateId)) {
        throw new ErrorHandler("Candidate is already in the target DIE batch", 400);
      }

      if (isWoApproved && (!reason || !reason.trim())) {
        throw new ErrorHandler("Reason is mandatory for moving an approved Work Order entry", 400);
      }

      const copiedTargetKey =
        keepCoverLetter === "TARGET" && targetBatch.coverLetterKey
          ? await this.copyBatchCoverLetterKey(
            targetBatch.coverLetterKey,
            "candidates",
            candidateId,
          )
          : null;

      await prisma.$transaction(async (tx) => {
        // Move in DieRequestCandidate
        await tx.dieRequestCandidate.updateMany({
          where: { dieRequestBatchId: sourceBatchId, candidateId },
          data: { dieRequestBatchId: targetBatchId },
        });

        // Update cover letter document if user selected TARGET
        if (copiedTargetKey) {
          await tx.candidateDocument.updateMany({
            where: { candidateId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
            data: { fileKey: copiedTargetKey },
          });
        }

        // Audit Log
        await tx.auditLog.create({
          data: {
            entity: "DIE_REQUEST_BATCH",
            entityId: targetBatchId,
            action: "MOVE_ENTRY",
            actor: actor.id,
            metadata: {
              candidateId,
              candidateName,
              sourceBatchId,
              targetBatchId,
              keepCoverLetter: keepCoverLetter ?? "SOURCE",
              reason,
              wasWoApproved: isWoApproved,
              date: new Date().toISOString(),
            },
          },
        });
      });

      if (isWoApproved) {
        await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
          title: "Approved Candidate Moved to Different DIE Batch",
          message: `${candidateName} was moved to DIE batch ${targetBatch.pcecRefNo} by Visa Team. Reason: ${reason || "N/A"}`,
          candidateId,
          event: "DIE_ENTRY_MOVED_AFTER_WO_APPROVAL",
          divisionCode: candidateDivisionCode,
          redirectUrl: `/division-er/pcec-approval`,
        });
      }
    } else if (employeeId) {
      if (targetEmployeeIds.includes(employeeId)) {
        throw new ErrorHandler("Employee is already in the target DIE batch", 400);
      }

      const employee = await prisma.employee.findUnique({
        where: { id: employeeId },
        select: { fullName: true, divisionCode: true },
      });
      if (!employee) throw new ErrorHandler("Employee not found", 404);

      const empDocsToUpdate =
        keepCoverLetter === "TARGET" && targetBatch.coverLetterKey
          ? await prisma.employeeDocument.findMany({
            where: { employeeId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
            select: { id: true },
          })
          : [];

      const empDocKeyUpdates: Array<{ id: string; fileKey: string }> = [];
      for (let i = 0; i < empDocsToUpdate.length; i++) {
        empDocKeyUpdates.push({
          id: empDocsToUpdate[i].id,
          fileKey: await this.copyBatchCoverLetterKey(
            targetBatch.coverLetterKey!,
            "employees",
            employeeId,
            i > 0 ? i : undefined,
          ),
        });
      }

      await prisma.$transaction(async (tx) => {
        await tx.dieRequestCandidate.updateMany({
          where: { dieRequestBatchId: sourceBatchId, employeeId },
          data: { dieRequestBatchId: targetBatchId },
        });

        for (const upd of empDocKeyUpdates) {
          await tx.employeeDocument.update({
            where: { id: upd.id },
            data: { fileKey: upd.fileKey },
          });
        }

        await tx.auditLog.create({
          data: {
            entity: "DIE_REQUEST_BATCH",
            entityId: targetBatchId,
            action: "MOVE_ENTRY",
            actor: actor.id,
            metadata: {
              employeeId,
              employeeName: employee.fullName,
              sourceBatchId,
              targetBatchId,
              keepCoverLetter: keepCoverLetter ?? "SOURCE",
              reason,
              date: new Date().toISOString(),
            },
          },
        });
      });
    }

    return {
      conflict: false,
      success: true,
      message: "Entry successfully moved to the target batch.",
    };
  }
}
