import * as path from "path";
import * as fs from "fs";
import { Readable } from "stream";
import { RvWorkOrderRepository } from "../repository/rvWorkorder.repository";
import { RvRequestRepository } from "../repository/rvRequest.repository";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { S3Service } from "../../../services/s3.service";
import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { DocumentService } from "../../templateEngine/services/document.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { PettyCashService } from "../../pettyCash/services/pettyCash.service";
import { buildDateParts, periodLabel } from "../../../utils/date";
import { UserSignService } from "../../user/services/userSign.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { Role } from "../../../config/roles";
import { ForexRateService } from "../../forexRate/forexRate.service";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import emailQueueService from "../../../services/queues/emailQueue.service";
import { UserRepository } from "../../user/repositories/user.repository";
import { Logger } from "../../../utils/logger";
import { formatAddress } from "../../../utils/address.util";
import {
  PettyCashRemarkType,
  PettyCashStatus,
  Prisma,
  RvBatchPurpose,
  RvBatchType,
} from "../../../../prisma/generated/prisma/client";
import {
  getPassportChangedAt,
  getRestampCycleStart,
  pickCurrentRvApplication,
  yearsAndMonthsBetween,
} from "../utils/rvApplicationCycle";
import { RestampDocumentService } from "./restampDocument.service";
import {
  RV_APPLICATION_EMPLOYEE_SELECT,
  type RvApplicationEmployee,
} from "../repository/rvWorkorder.repository";

import { randomUUID } from "crypto";

Logger.getInstance();

export class RvWorkOrderService {
  private restampDocumentService = new RestampDocumentService();
  private repository = new RvWorkOrderRepository();
  private rvRequestRepository = new RvRequestRepository();
  private s3Service = new S3Service();
  private userSignService = new UserSignService();
  private candidateRepository = new CandidateRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private documentService = new DocumentService();
  private divisionRepo = new DivisionsRepository();
  private pettyCashService = new PettyCashService();
  private appNotificationService = new AppNotificationService();
  private forexRateService = new ForexRateService();
  private userRepository = new UserRepository();

  private async generateBatchNo(tx?: any) {
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    const now = new Date();
    const monthName = months[now.getMonth()];

    const lastBatch = await this.repository.getLastBatch(tx);

    let nextSequence = 1;

    if (lastBatch) {
      const parts = lastBatch.batchNo.split("/");
      const lastSeq = parseInt(parts[3]);
      nextSequence = lastSeq + 1;
    }

    const seqStr = String(nextSequence).padStart(5, "0");

    return `PCBPO/RV/${monthName}/${seqStr}`;
  }

  async addEmployeeWithBatch(
    divisionCode: string,
    subdivisionCode: string,
    employeeId: string,
    purpose: "ONBOARDING" | "RENEWAL" = "ONBOARDING",
  ) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const division = await this.divisionRepo.getDivisionByCode(divisionCode);

    if (!division) {
      throw new ErrorHandler(`Division not found for code: ${divisionCode}`, 404);
    }

    const divisionId = division.id;

    const subdivision = await this.divisionRepo.getSubDivisionByLobCode(subdivisionCode);
    if (!subdivision) {
      throw new ErrorHandler(`Subdivision not found for code: ${subdivisionCode}`, 404);
    }
    const subdivisionId = subdivision.id;

    // STEP 1: Find or create OPEN work order for this division
    let workOrder = await this.repository.findOpenWorkOrder(divisionId, subdivisionId);

    if (!workOrder) {
      workOrder = await this.repository.createWorkOrder({
        divisionId,
        subdivisionId,
        date: today,
      });
    }

    const employee =
      await this.employeeMasterDataRepository.findById(employeeId);
    let rvAmount = 200;
    if (employee?.commencementDate && employee?.contractEndDate) {
      const diffMs =
        employee.contractEndDate.getTime() -
        employee.commencementDate.getTime();
      const diffYears = Math.round(diffMs / (1000 * 60 * 60 * 24 * 365.25));
      if (diffYears >= 3) {
        rvAmount = 600;
      } else if (diffYears >= 2) {
        rvAmount = 400;
      } else {
        rvAmount = 200;
      }
    }

    // STEP 2 & 3: Find-or-create the OPEN batch and add the employee to it, all under a
    // lock keyed to this division+subdivision+scope+purpose+day so concurrent callers can't
    // race and each mint their own single-item batch.
    const lockKey = `rv-batch:${divisionId}:${subdivisionId}:EMPLOYEE:${purpose}:${today.toISOString().slice(0, 10)}`;
    const { batch, batchItem } = await this.repository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.repository.findOpenBatchForSubdivision(
        divisionId,
        subdivisionId,
        today,
        "EMPLOYEE",
        purpose,
        tx,
      );

      if (!batch) {
        const batchNo = await this.generateBatchNo(tx);
        batch = await this.repository.createBatch(
          {
            divisionId,
            subdivisionId,
            rvWorkOrderId: workOrder!.id,
            batchNo,
            batchDate: today,
            createdBy: "system",
            batchType: "EMPLOYEE",
            purpose,
          },
          tx,
        );
      }

      const batchItem = await this.repository.addEmployeeToBatch(
        {
          batchId: batch.id,
          employeeId,
          amount: rvAmount,
          glCode: "5250610017044",
        },
        tx,
      );

      return { batch, batchItem };
    });

    return {
      workOrderId: workOrder.id,
      batchId: batch.id,
      batchItemId: batchItem.id,
      batchNo: batch.batchNo,
    };
  }

  /**
   * Throws if the employee cannot be added to an RV batch. Callers should run
   * this before saving anything, so a failed batch add can't leave the
   * passport handed over with no RV batch.
   */
  async assertEmployeeCanJoinBatch(
    divisionCode: string | null | undefined,
    subdivisionCode: string | null | undefined,
    employeeId: string,
    batchType: "EMPLOYEE" | "DEPENDANT",
    purpose: "ONBOARDING" | "RENEWAL",
  ) {
    if (!divisionCode) {
      throw new ErrorHandler(
        "Employee has no division assigned, so they cannot be added to an RV batch. Please set the employee's division first.",
        400,
      );
    }
    if (!subdivisionCode) {
      throw new ErrorHandler(
        "Employee has no subdivision assigned, so they cannot be added to an RV batch. Please set the employee's subdivision first.",
        400,
      );
    }

    const division = await this.divisionRepo.getDivisionByCode(divisionCode);
    if (!division) {
      throw new ErrorHandler(
        `Division not found for code "${divisionCode}", so the employee cannot be added to an RV batch.`,
        400,
      );
    }

    const subdivision = await this.divisionRepo.getSubDivisionByLobCode(subdivisionCode);
    if (!subdivision) {
      throw new ErrorHandler(
        `Subdivision not found for code "${subdivisionCode}", so the employee cannot be added to an RV batch.`,
        400,
      );
    }

    if (batchType === "DEPENDANT") {
      const existing = await this.repository.findEmployeeInOpenDependantBatch(employeeId, purpose);
      if (existing) {
        throw new ErrorHandler(
          `Employee is already in open dependant RV batch ${existing.batch.batchNo}. They cannot be added to another one until it is closed.`,
          409,
        );
      }
    }

    return { division, subdivision };
  }

  async addEmployeeToDependantBatch(
    divisionCode: string,
    subdivisionCode: string,
    employeeId: string,
    purpose: "ONBOARDING" | "RENEWAL" = "ONBOARDING",
  ) {
    const { division, subdivision } = await this.assertEmployeeCanJoinBatch(
      divisionCode,
      subdivisionCode,
      employeeId,
      "DEPENDANT",
      purpose,
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const divisionId = division.id;
    const subdivisionId = subdivision.id;

    let workOrder = await this.repository.findOpenWorkOrder(divisionId, subdivisionId);
    if (!workOrder) {
      workOrder = await this.repository.createWorkOrder({
        divisionId,
        subdivisionId,
        date: today,
      });
    }

    const employee = await this.employeeMasterDataRepository.findById(employeeId);
    let rvAmount = 200;
    if (employee?.commencementDate && employee?.contractEndDate) {
      const diffMs =
        employee.contractEndDate.getTime() - employee.commencementDate.getTime();
      const diffYears = Math.round(diffMs / (1000 * 60 * 60 * 24 * 365.25));
      if (diffYears >= 3) {
        rvAmount = 600;
      } else if (diffYears >= 2) {
        rvAmount = 400;
      } else {
        rvAmount = 200;
      }
    }

    const lockKey = `rv-batch:${divisionId}:${subdivisionId}:DEPENDANT:${purpose}:${today.toISOString().slice(0, 10)}`;
    const { batch, batchItem } = await this.repository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.repository.findOpenBatchForSubdivision(
        divisionId,
        subdivisionId,
        today,
        "DEPENDANT",
        purpose,
        tx,
      );
      if (!batch) {
        const batchNo = await this.generateBatchNo(tx);
        batch = await this.repository.createBatch(
          {
            divisionId,
            subdivisionId,
            rvWorkOrderId: workOrder!.id,
            batchNo,
            batchDate: today,
            createdBy: "system",
            batchType: "DEPENDANT",
            purpose,
          },
          tx,
        );
      }

      const batchItem = await this.repository.addEmployeeToBatch(
        {
          batchId: batch.id,
          employeeId,
          amount: rvAmount,
          glCode: "5250610017044",
        },
        tx,
      );

      return { batch, batchItem };
    });

    return {
      workOrderId: workOrder.id,
      batchId: batch.id,
      batchItemId: batchItem.id,
      batchNo: batch.batchNo,
    };
  }

  async closeDailyWorkOrder(divisionId: string, subDivisionId: string) {
    const workOrder = await this.repository.findOpenWorkOrder(divisionId, subDivisionId);

    if (!workOrder) {
      throw new ErrorHandler("No open RV workorder found for this division", 404);
    }

    return this.repository.closeWorkOrder(workOrder.id);
  }

  async getBatches(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) {
    const page = params?.page ?? 1;
    const limit = params?.limit ?? 10;
    const { batches, totalCount } = await this.repository.getBatches(params);
    const batchIds = batches.map((b) => b.id);

    const batchItemsForRvCheck = await prisma.rvBatchItem.findMany({
      where: { batchId: { in: batchIds }, employee: { isDeleted: false } },
      select: {
        batchId: true,
        createdAt: true,
        batch: { select: { status: true, batchNo: true, batchType: true } },
        employee: {
          select: {
            id: true,
            contractEndDate: true,
            documents: {
              where: {
                documentType: {
                  in: [
                    DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION,
                    DOCUMENT_TYPES.DEPENDENT_RV_APPLICATION,
                  ],
                },
              },
              select: { contractEndDate: true, uploadedAt: true },
            },
            visaImmigration: {
              where: { relationWithCandidate: { not: "SELF" } },
              select: {
                id: true,
                documents: {
                  where: { documentType: DOCUMENT_TYPES.DEPENDENT_RV_APPLICATION },
                  select: { contractEndDate: true, uploadedAt: true },
                },
              },
            },
          },
        },
      },
    });

    // Re-stamp keeps the contract end date, so the passport change decides
    // which application belongs to which batch.
    const passportChanges = await this.loadPassportChangeDates(
      batchItemsForRvCheck
        .filter((item) => item.batch.status === "OPEN")
        .map((item) => item.employee?.id)
        .filter((id): id is string => Boolean(id)),
    );

    const rvAppGeneratedSet = new Set(
      batchItemsForRvCheck
        .filter((item) => {
          // If batch is CLOSED → keep it
          if (item.batch.status !== "OPEN") {
            return true;
          }

          const employeeContractEnd = item.employee?.contractEndDate;
          if (!employeeContractEnd) return false;

          // DEPENDANT batches: every dependant of this employee needs their own
          // RV application document, not just the employee's.
          if (item.batch.batchType === "DEPENDANT") {
            const dependants = item.employee?.visaImmigration ?? [];
            return (
              dependants.length > 0 &&
              dependants.every(
                (dep) =>
                  !!pickCurrentRvApplication(dep.documents, employeeContractEnd, {
                    passportChangedAt: passportChanges.byVi.get(dep.id),
                    batchItemCreatedAt: item.createdAt,
                  }),
              )
            );
          }

          // If batch is OPEN → check document
          return !!pickCurrentRvApplication(item.employee?.documents, employeeContractEnd, {
            passportChangedAt: passportChanges.bySelf.get(item.employee!.id),
            batchItemCreatedAt: item.createdAt,
          });
        })
        .map((item) => {
          // console.log("rv ids :", item.batch.batchNo);
          return item.batchId;
        }),
    );

    const batchesWithRvRequests = await prisma.rvRequestBatch.findMany({
      where: { rvBatchId: { in: batchIds } },
      select: { rvBatchId: true },
    });
    const rvRequestGeneratedSet = new Set(
      batchesWithRvRequests.map((b) => b.rvBatchId),
    );

    const batchesWithFlags = batches.map((b) => ({
      ...b,
      rvApplicationsGenerated: rvAppGeneratedSet.has(b.id),
      rvRequestGenerated: rvRequestGeneratedSet.has(b.id),
    }));

    return {
      batches: batchesWithFlags,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
      page,
      limit,
    };
  }

  async getRvBatchEmployees(batchId: string, page: number, limit: number, batchType?: string) {
    const batch = await this.repository.getBatchById(batchId);
    const resolvedBatchType = batchType ?? batch?.batchType;
    const isEmployeeOnboarding =
      (resolvedBatchType ?? "").toUpperCase() === "EMPLOYEE" &&
      (batch?.purpose ?? "").toUpperCase() === "ONBOARDING";

    const { items, totalCount } = await this.repository.getRvBatchEmployees(
      batchId,
      page,
      limit,
      batchType,
    );

    let formStatusMap = new Map<string, string>();
    if (isEmployeeOnboarding && items.length > 0) {
      const candidateIds = new Set<string>();
      items.forEach((item) => {
        if (item.employeeId) candidateIds.add(item.employeeId);
        if (item.candidateId) candidateIds.add(item.candidateId);
        if (item.employee?.id) candidateIds.add(item.employee.id);
        if ((item.employee as any)?.candidateId) candidateIds.add((item.employee as any).candidateId);
        if (item.employee?.employeeId) candidateIds.add(item.employee.employeeId);
      });

      if (candidateIds.size > 0) {
        const forms = await prisma.onboardingForm.findMany({
          where: { id: { in: Array.from(candidateIds) } },
          select: { id: true, status: true },
        });
        forms.forEach((f) => formStatusMap.set(f.id, f.status));
      }
    }

    const passportChanges = await this.loadPassportChangeDates(
      items.map((i) => i.employee?.id).filter((id): id is string => Boolean(id)),
    );
    const currentFormKey = (
      docs: { fileKey: string; contractEndDate: Date | null; uploadedAt: Date }[] | undefined,
      contractEndDate: Date | null,
      passportChangedAt: Date | null | undefined,
      batchItemCreatedAt: Date,
    ) =>
      pickCurrentRvApplication(docs, contractEndDate, { passportChangedAt, batchItemCreatedAt })
        ?.fileKey ?? null;


    const employees = items.map((item) => {
      let onboardingFormStatus: string | null = null;
      if (isEmployeeOnboarding) {
        const possibleIds = [
          item.employeeId,
          item.employee?.id,
          (item.employee as any)?.candidateId,
          item.candidateId,
          item.employee?.employeeId,
        ].filter(Boolean) as string[];

        for (const pid of possibleIds) {
          if (formStatusMap.has(pid)) {
            onboardingFormStatus = formStatusMap.get(pid)!;
            break;
          }
        }
      }
      const pettyCashRemarkType = isEmployeeOnboarding ? item.pettyCashRemarkType ?? null : null;
      // visaImmigration is only selected for dependant batches.
      const { documents, visaImmigration, ...employee } = item.employee as typeof item.employee & {
        visaImmigration?: any[];
      };
      return {
        rvBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        pettyCashRemarkType,
        pettycashRemark: pettyCashRemarkType,
        onboardingFormStatus,
        ...employee,
        rvApplicationFileKey: currentFormKey(
          documents,
          employee.contractEndDate,
          passportChanges.bySelf.get(employee.id),
          item.createdAt,
        ),
        ...(visaImmigration && {
          visaImmigration: visaImmigration.map(({ documents: depDocs, ...dep }: any) => ({
            ...dep,
            rvApplicationFileKey: currentFormKey(
              depDocs,
              employee.contractEndDate,
              passportChanges.byVi.get(dep.id),
              item.createdAt,
            ),
          })),
        }),
      };
    });

    return {
      employees,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
      batchType: batch?.batchType,
      purpose: batch?.purpose,
    };
  }

  async getRvBatchInfo() {
    return this.repository.getRvBatchInfo();
  }

  private async generateRvRequestNo() {
    const lastBatch = await this.rvRequestRepository.getLastBatch();

    let mainSeq = 1;

    if (lastBatch && lastBatch.requestNo) {
      const parts = lastBatch.requestNo.split("/");

      if (parts.length === 3) {
        const mainPart = parts[1];
        const lastMainSeq = parseInt(mainPart.replace("RV", ""));

        if (!isNaN(lastMainSeq)) {
          mainSeq = lastMainSeq + 1;
        }
      }
    }

    const mainSeqStr = `RV${mainSeq}`;
    const subSeqStr = "001";

    return `PCBPO/${mainSeqStr}/${subSeqStr}`;
  }

  private formatDate(date: Date) {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  async generateRvRequestBatchesFromRvBatch(rvBatchId: string) {
    // 1. Fetch RV batch with candidates and their full details
    const rvBatch = await prisma.rvBatch.findUnique({
      where: { id: rvBatchId },
      include: {
        items: {
          where: { employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                gender: true,
                nicOrPassport: true,
                nationality: true,
                contractEndDate: true,
                commencementDate: true,
                entryType: true,
                visaImmigration: {
                  where: {
                    relationWithCandidate: { not: "SELF" },
                  },
                  select: {
                    id: true,
                    passportFullName: true,
                    passportNumber: true,
                    relationWithCandidate: true,
                    gender: true,
                    dateOfBirth: true,
                    passportNationality: true,
                  },
                },
                designation: {
                  select: { title: true },
                },
              },
            },
          },
        },
      },
    });

    if (!rvBatch) {
      throw new ErrorHandler("RV Batch not found", 404);
    }

    // 2. Group by RV / RV_DEPENDANT
    const groups: Record<string, any[]> = {
      RV: [],
      // RV_DEPENDANT: [],
    };

    const requestNo = await this.generateRvRequestNo();
    const rvRequestBatch = await prisma.rvRequestBatch.create({
      data: {
        rvBatchId,
        requestNo,
      },
    });

    for (const item of rvBatch.items) {
      if (!item?.employee) continue;

      // if (item.employee.visaImmigration.length > 0) {
      //   groups.RV_DEPENDANT.push(item);
      // } else {
      // }
      groups.RV.push(item);
    }

    const results: any[] = [];

    // 3. Create RV request batch per group
    for (const [type, items] of Object.entries(groups)) {
      if (items.length === 0) continue;

      // 4. Generate documents and upload to S3 BEFORE opening the transaction
      const s3Keys: string[] = [];
      const employeeDocUpdates: any[] = [];

      // DEPENDANT batches only need the RV request batch/items created — no
      // request letter document is generated for them.
      if (type === "RV" && rvBatch.batchType !== "DEPENDANT") {
        const templatePath = path.resolve(
          __dirname,
          "../templates/Request_Letter_for_RV_to_DIE.docx",
        );

        for (const item of items) {
          const employee = item.employee;
          const issueDate = buildDateParts(new Date());
          console.log("candidate", employee);

          const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
            id: issueDate.day,
            id_suffix: issueDate.suffix,
            id_my: issueDate.monthyear,
            full_name: employee.fullName,
            salutation: `${employee.gender === "FEMALE" ? "Ms." : "Mr."} ${employee.fullName}`,
            passport_no: employee.nicOrPassport || "",
            designation: employee.designation?.title || "",
            term_period: periodLabel(
              employee.commencementDate,
              employee.contractEndDate,
            ),
            sign: "<%%sign%>",
            sign_name: "<%sign_name%>",
            sign_deg: "<%sign_deg%>",
          });

          const s3Key = this.s3Service.generateEntityKey(
            "RV-REQUEST",
            employee.id,
            DOCUMENT_TYPES.REQUEST_DIE_RV,
          );

          await this.s3Service.uploadFile({
            key: s3Key,
            body: docxBuffer,
            contentType:
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          });

          s3Keys.push(s3Key);
          employeeDocUpdates.push({
            employeeId: employee.id,
            docArgs: {
              documentType: DOCUMENT_TYPES.REQUEST_DIE_RV,
              fileName: `${DOCUMENT_TYPES.REQUEST_DIE_RV}.pdf`,
              fileKey: s3Key,
              fileSize: docxBuffer.length,
              mimeType:
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              contractEndDate: employee.contractEndDate,
            },
          });
        }
      }
      //  else if (type === "RV_DEPENDANT") {
      //   const templatePath = path.resolve(
      //     __dirname,
      //     "../templates/Request_Letter_to_DIE_Dependant_Visa.docx",
      //   );

      //   for (const item of items) {
      //     const employee = item.employee;
      //     const cedRaw = new Date(employee.contractEndDate);
      //     cedRaw.setDate(cedRaw.getDate() - 1);
      //     const ced = buildDateParts(cedRaw);
      //     const issueDate = buildDateParts(new Date());

      //     const trData = [
      //       {
      //         sl_no: 1,
      //         full_name: employee.fullName,
      //         designation: employee.designation?.title || "",
      //         passport_no: employee.nicOrPassport || "",
      //         ced: ced.day,
      //         ced_suffix: ced.suffix,
      //         ced_my: ced.monthyear,
      //       },
      //     ];

      //     let seriesCounter = 1;

      //     const trdData = employee.visaImmigration.map(
      //       (dep: any, index: number) => ({
      //         sl_no: seriesCounter++,
      //         full_name: dep.passportFullName,
      //         relation: dep.relationWithCandidate || "",
      //         passport_no: dep.passportNumber || "",
      //         ced: ced.day,
      //         ced_suffix: ced.suffix,
      //         ced_my: ced.monthyear,
      //       }),
      //     );

      //     const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      //       id: issueDate.day,
      //       id_suffix: issueDate.suffix,
      //       id_my: issueDate.monthyear,
      //       tr: trData,
      //       trd: trdData,
      //       sign: "<%%sign%>",
      //       sign_name: "<%sign_name%>",
      //       sign_deg: "<%sign_deg%>",
      //     });

      //     const s3Key = this.s3Service.generateEntityKey(
      //       "RV-REQUEST",
      //       employee.id,
      //       DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT,
      //     );

      //     await this.s3Service.uploadFile({
      //       key: s3Key,
      //       body: docxBuffer,
      //       contentType:
      //         "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      //     });

      //     s3Keys.push(s3Key);
      //     employeeDocUpdates.push({
      //       employeeId: employee.id,
      //       docArgs: {
      //         documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT,
      //         fileName: `${DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT}.pdf`,
      //         fileKey: s3Key,
      //         fileSize: docxBuffer.length,
      //         mimeType:
      //           "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      //         contractEndDate: employee.contractEndDate,
      //       },
      //     });
      //   }
      // }


      // 5. Now do all DB writes in a single fast transaction (no S3 calls inside)
      await prisma.$transaction(async (tx) => {
        const rvRequestItems = items.map((i) => ({
          rvRequestBatchId: rvRequestBatch.id,
          rvBatchItemId: i.id,
          employeeId: i.employeeId,
        }));

        await tx.rvRequestItem.createMany({
          data: rvRequestItems,
        });

        for (const { employeeId } of employeeDocUpdates) {
          await tx.employee.update({
            where: { id: employeeId },
            data: { isRvIssued: true },
          });
        }

        await tx.rvRequestBatch.update({
          where: { id: rvRequestBatch.id },
          data: {
            documentKeys: {
              push: s3Keys,
            },
          },
        });
      });

      // Add employee documents outside the transaction
      for (const { employeeId, docArgs } of employeeDocUpdates) {
        await this.employeeMasterDataRepository.addEmployeeDocument(
          employeeId,
          docArgs,
        );
      }

      results.push({
        type,
        rvRequestBatchId: rvRequestBatch.id,
        requestNo: rvRequestBatch.requestNo,
        total: items.length,
      });
    }

    // const totalPersonCount = rvBatch.items.reduce((sum, item) => {
    //   const dependantCount = item.employee?.visaImmigration?.length ?? 0;
    //   return sum + 1 + dependantCount;
    // }, 0);

    // const totalAmount = rvBatch.items.reduce((sum, item) => {
    //   const dependantCount = item.employee?.visaImmigration?.length ?? 0;
    //   return sum + item.amount * (1 + dependantCount);
    // }, 0);
    // DEPENDANT batches pay one RV per dependant (the employee's own RV is in
    // an EMPLOYEE batch); EMPLOYEE batches pay one RV per employee.
    const totalAmount = rvBatch.items.reduce((sum, item) => {
      const personCount =
        rvBatch.batchType === "DEPENDANT"
          ? item.employee?.visaImmigration?.length ?? 0
          : 1;
      return sum + item.amount * personCount;
    }, 0);

    const latestFxRate = await this.forexRateService.findLatest();
    // if (!latestFxRate) {
    //   throw new ErrorHandler(
    //     "Cannot generate RV batch: no forex rate has been configured to convert the petty cash amount to LKR",
    //     400,
    //   );
    // }

    // const requiredLkr = new Prisma.Decimal(totalAmount).mul(new Prisma.Decimal(latestFxRate.rate));
    // const currentBalance = await this.pettyCashService.getRunningBalance();

    // if (currentBalance.lt(requiredLkr)) {
    //   throw new ErrorHandler(
    //     `Insufficient ledger balance to generate petty cash. Required LKR ${requiredLkr.toFixed(2)}, available LKR ${currentBalance.toFixed(2)}.`,
    //     400,
    //   );
    // }

    // Create petty cash record for the RV batch
    const pettyCash = await this.pettyCashService.create({
      workOrderType: "RV",
      amountUsd: totalAmount,
      ...(latestFxRate && { fxRateId: latestFxRate.id }),
    });

    // Close the RV batch and link petty cash
    await prisma.rvBatch.update({
      where: { id: rvBatchId },
      data: {
        status: "CLOSED",
        pettyCashId: pettyCash.id,
      },
    });

    // =======================================================
    // 🔔 NOTIFY SENIOR MANAGER HR TO APPROVE RV REQUEST BATCH
    // =======================================================

    await this.appNotificationService.notifyRole(Role.SENIOR_MANAGER_HR, {
      title: "RV Request Batch Generated",
      message: `RV request batch (${rvRequestBatch.requestNo}) has been generated. Please review and approve the RV batch application.`,
      candidateId: rvRequestBatch.id,
      event: "RV_BATCH_APPROVAL_REQUIRED",
      redirectUrl: `/executive/rv-pending-approval`,
    });

    return results;
  }

  async getAllRvRequestBatches() {
    return this.rvRequestRepository.getAllRvRequestBatches();
  }

  async getAllRvRequestBatchesPaginated(
    page: number,
    limit: number,
    search?: string,
    status?: "all" | "OPEN" | "CLOSED",
    batchType?: "EMPLOYEE" | "DEPENDANT",
  ) {
    return this.rvRequestRepository.getAllRvRequestBatchesPaginated(
      page,
      limit,
      search,
      status,
      batchType,
    );
  }

  async closeRvRequestBatch(batchId: string) {
    const batch = await this.rvRequestRepository.getRvRequestBatchById(batchId);
    if (!batch) throw new ErrorHandler("RV request batch not found", 404);
    if (batch.status === "CLOSED")
      throw new ErrorHandler("RV request batch is already closed", 400);
    return this.rvRequestRepository.closeRvRequestBatch(batchId);
  }

  async getRvRequestBatchEmployees(
    rvRequestBatchId: string,
    page: number,
    limit: number,
    batchType?: string,
  ) {
    const { items, totalCount } =
      await this.rvRequestRepository.getRvRequestBatchEmployees(
        rvRequestBatchId,
        page,
        limit,
        batchType,
      );

    // Explicit DB lookup for RV approval status (avoids nested-docs staleness)
    // Build a per-employee lookup keyed by employeeId for contractEndDate matching
    const employeeContractEndMap = new Map<string, Date | null>();
    items.forEach((i) => {
      const emp = i.employee as { id: string; contractEndDate?: Date | null };
      employeeContractEndMap.set(emp.id, emp.contractEndDate ?? null);
    });

    const employeeIds = items.map((i) => (i.employee as { id: string }).id);

    // Fetch current batch status to determine if it is closed
    const currentBatch = await this.rvRequestRepository.getRvRequestBatchStatus(rvRequestBatchId);
    const isBatchClosed = currentBatch?.status === "CLOSED";

    // Employee rows from before the employee's latest RV extension belong to a
    // finished cycle: lock them so the renewal RV isn't uploaded/handed over
    // here. Dependants have no renewal flow, so DEPENDANT batches are left as is.
    const renewalSubmittedAt =
      currentBatch?.rvBatch?.batchType === "EMPLOYEE" && employeeIds.length > 0
        ? await this.rvRequestRepository.findLatestRenewalSubmittedAt(employeeIds)
        : new Map<string, Date>();

    let approvedRvDocsByEmployee = new Map<string, Set<Date>>();
    if (employeeIds.length > 0) {
      const approved = await prisma.employeeDocument.findMany({
        where: {
          employeeId: { in: employeeIds },
          documentType: {
            in: [
              DOCUMENT_TYPES.REQUEST_DIE_RV,
              DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT,
            ],
          },
          isApproved: true,
        },
        select: { employeeId: true, contractEndDate: true },
      });
      approved.forEach((d) => {
        if (!d.employeeId) return;
        if (!approvedRvDocsByEmployee.has(d.employeeId)) {
          approvedRvDocsByEmployee.set(d.employeeId, new Set());
        }
        if (d.contractEndDate) {
          approvedRvDocsByEmployee.get(d.employeeId)!.add(d.contractEndDate);
        }
      });
    }

    const employees = items.map((item) => {
      const c = item.employee as typeof item.employee & {
        contractEndDate?: Date | null;
        documents?: Array<{
          id: string;
          documentType?: string;
          contractEndDate?: Date | null;
          isApproved?: boolean;
        }>;
      };
      const { documents, ...rest } = c;

      const renewalAt = renewalSubmittedAt.get((c as { id: string }).id);
      const isPreviousCycle = !!renewalAt && item.createdAt < renewalAt;

      // If the batch is closed or the row is from a previous cycle, mark all checks as true
      if (isBatchClosed || isPreviousCycle) {
        return {
          dieRequestEmployeeId: item.id,
          ...rest,
          isPreviousCycle,
          isRvIssued: true,
          hasRvApproved: true,
          hasDocumentsUploaded: true,
          hasPaymentUploaded: true,
          hasGeneralContract: true,
          hasGeneralContractApproved: true,
          isPassportHandOvered: true,
          isPassportCollected: true,
        };
      }

      const empContractEnd = c.contractEndDate ?? null;
      const docs = (documents ?? []).filter(
        (d) =>
          d.contractEndDate != null &&
          empContractEnd != null &&
          new Date(d.contractEndDate).getTime() ===
          new Date(empContractEnd).getTime(),
      );

      const approvedDates = approvedRvDocsByEmployee.get(
        (c as { id: string }).id,
      );
      const hasRvApproved =
        (approvedDates != null &&
          empContractEnd != null &&
          [...approvedDates].some(
            (dt) =>
              new Date(dt).getTime() === new Date(empContractEnd).getTime(),
          )) ||
        docs.some(
          (d) =>
            (d.documentType === DOCUMENT_TYPES.REQUEST_DIE_RV ||
              d.documentType === DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT) &&
            d.isApproved,
        );
      const hasDocumentsUploaded = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.RV_STAMP,
      );
      const hasPaymentUploaded = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP,
      );
      const hasGeneralContract = docs.some(
        (d) => d.documentType === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      );
      const hasGeneralContractApproved = docs.some(
        (d) =>
          d.documentType === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT &&
          d.isApproved === true,
      );
      return {
        dieRequestEmployeeId: item.id,
        ...rest,
        isRvIssued: c.isRvIssued ?? false,
        hasRvApproved,
        hasDocumentsUploaded,
        hasPaymentUploaded,
        hasGeneralContract,
        hasGeneralContractApproved,
        isPassportHandOvered: c.isPassportHandOvered ?? false,
      };
    });

    return {
      employees,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getRvRequestBatchInfo() {
    return this.rvRequestRepository.getRvRequestBatchInfo();
  }

  async downloadRvRequestBatchDocuments(batchId: string) {
    const batch = await this.rvRequestRepository.getRvRequestBatchById(batchId);

    if (!batch) {
      throw new ErrorHandler("RV request batch not found", 404);
    }

    if (!batch.documentKeys || batch.documentKeys.length === 0) {
      throw new ErrorHandler("No documents found for this batch", 404);
    }

    const downloadName = `rv-request-batch-${batch.requestNo.replace(/\//g, "_")}`;

    const zipStream = this.documentService.buildZipStream(
      batch.documentKeys,
      (key) =>
        this.s3Service.getFileStreamByPath(key, { convertDocxToPdf: false }),
      downloadName,
      { convertDocxToPdf: false },
    );

    return { zipStream, downloadName } as {
      zipStream: Readable;
      downloadName: string;
    };
  }

  async downloadRvApplicationForms(rvBatchId: string) {
    const rvBatch = await prisma.rvBatch.findUnique({
      where: { id: rvBatchId },
      include: {
        items: {
          where: { employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                contractEndDate: true,
                // Own RV application — only relevant for EMPLOYEE batches.
                documents: {
                  where: {
                    documentType: DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION,
                    visaImmigrationId: null,
                  },
                  select: { fileKey: true, contractEndDate: true, uploadedAt: true },
                },
                // Dependant RV applications — only relevant for DEPENDANT batches.
                visaImmigration: {
                  where: { relationWithCandidate: { not: "SELF" } },
                  select: {
                    id: true,
                    documents: {
                      where: { documentType: DOCUMENT_TYPES.DEPENDENT_RV_APPLICATION },
                      select: { fileKey: true, contractEndDate: true, uploadedAt: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!rvBatch) throw new ErrorHandler("RV Batch not found", 404);

    const s3Keys: string[] = [];
    const isDependantBatch = rvBatch.batchType === "DEPENDANT";
    const passportChanges = await this.loadPassportChangeDates(
      rvBatch.items
        .map((item) => item.employee?.id)
        .filter((id): id is string => Boolean(id)),
    );

    for (const item of rvBatch.items) {
      if (!item.employee) continue;
      const employeeContractEndDate = item.employee.contractEndDate;

      // Only pull documents scoped to this batch's type — an employee's own RV
      // application must never leak into a DEPENDANT batch's download, and vice versa.
      // One application per person: a re-stamp keeps the contract end date, so
      // the earlier application would otherwise be zipped next to the new one.
      const perPerson = isDependantBatch
        ? item.employee.visaImmigration.map((dep) => ({
          docs: dep.documents,
          passportChangedAt: passportChanges.byVi.get(dep.id),
        }))
        : [
          {
            docs: item.employee.documents,
            passportChangedAt: passportChanges.bySelf.get(item.employee.id),
          },
        ];

      for (const { docs, passportChangedAt } of perPerson) {
        if (!employeeContractEndDate) {
          s3Keys.push(...docs.map((doc) => doc.fileKey));
          continue;
        }
        const current = pickCurrentRvApplication(docs, employeeContractEndDate, {
          passportChangedAt,
          batchItemCreatedAt: item.createdAt,
        });
        if (current) s3Keys.push(current.fileKey);
      }
    }

    if (s3Keys.length === 0) {
      throw new ErrorHandler(
        "No RV application forms found for this batch. Generate them first.",
        404,
      );
    }

    const downloadName = `rv-applications-${rvBatch.batchNo.replace(/\//g, "_")}`;

    // Employees re-stamping their RV: add their submission files per person.
    // (the RV application itself is already in the batch-level list).
    const namedFiles = isDependantBatch
      ? []
      : (
        await this.restampDocumentService.getPendingRestampZipEntries(
          rvBatch.items
            .map((item) => item.employee?.id)
            .filter((id): id is string => Boolean(id)),
        )
      ).filter((f) => !s3Keys.includes(f.key));

    const zipStream = this.documentService.buildZipStream(
      s3Keys,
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

  private splitNameIntoLines(
    name: string,
    maxChars: number = 30,
  ): [string, string] {
    if (!name) return ["", ""];
    if (name.length <= maxChars) return [name, ""];

    const words = name.split(" ");
    let line1 = "";
    const line2Words: string[] = [];
    let overflowed = false;

    for (const word of words) {
      if (!overflowed) {
        const employee = line1 ? `${line1} ${word}` : word;
        if (employee.length <= maxChars) {
          line1 = employee;
        } else {
          overflowed = true;
          line2Words.push(word);
        }
      } else {
        line2Words.push(word);
      }
    }

    // Edge case: first word itself exceeds maxChars — hard-truncate
    if (!line1 && line2Words.length > 0) {
      line1 = line2Words.shift()!.slice(0, maxChars);
    }

    return [line1, line2Words.join(" ")];
  }

  private formatDateForForm(date: Date): string {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}${month}${year}`;
  }

  /**
   * Latest passport change per visa immigration row (byVi) and per employee's
   * own SELF row (bySelf); used to tell re-stamp RV applications apart from
   * the earlier ones with the same contract end date.
   */
  private async loadPassportChangeDates(employeeIds: string[]) {
    const rows = await this.repository.findPassportChangeDatesByEmployeeIds([
      ...new Set(employeeIds),
    ]);
    const byVi = new Map<string, Date | null>();
    const bySelf = new Map<string, Date | null>();
    for (const row of rows) {
      const changedAt = getPassportChangedAt(row);
      byVi.set(row.id, changedAt);
      if (row.relationWithCandidate === "SELF") bySelf.set(row.employeeId, changedAt);
    }
    return { byVi, bySelf };
  }

  /**
   * Section 22 ("Date of arrival for Residence Visa"). For a passport
   * re-stamp it is the person's actual arrival in Sri Lanka (existing visa
   * details); otherwise, and when no arrival date is stored, today's date.
   */
  private section22Date(
    vi: {
      arrivalDateToSriLanka: Date | null;
      arrivalDateTime: Date | null;
      residenceVisaIssuedDate: Date | null;
      previousPassports: { createdAt: Date }[];
    },
    employeeArrival: Date | null,
  ): Date {
    if (!getRestampCycleStart(vi)) return new Date();
    return vi.arrivalDateToSriLanka ?? vi.arrivalDateTime ?? employeeArrival ?? new Date();
  }

  /**
   * Section 25 ("Was a Residence visa issued previously") fields. During a
   * passport re-stamp the existing visa is the current RV, which was issued on
   * the passport that has just been archived; otherwise it is the last
   * archived RV (renewal).
   */
  private buildPreviousRvFields(
    vi: {
      residenceVisaNumber: string | null;
      residenceVisaIssuedDate: Date | null;
      residenceVisaExpiryDate: Date | null;
      previousPassports: {
        passportNumber: string;
        placeIssued: string;
        dateIssued: Date;
        dateExpiry: Date;
        createdAt: Date;
      }[];
      previousResidenceVisas: {
        visaNumber: string | null;
        issuedDate: Date | null;
        expiryDate: Date | null;
        passportNumber: string | null;
        passportDateIssued: Date | null;
        passportDateExpiry: Date | null;
        passportPlaceIssued: string | null;
      }[];
    },
    purpose: "Employment" | "Dependent",
  ): { id: string; text: string }[] {
    const restampPassport = getRestampCycleStart(vi)
      ? vi.previousPassports[0]
      : null;
    const prevRv = restampPassport
      ? {
        visaNumber: vi.residenceVisaNumber,
        issuedDate: vi.residenceVisaIssuedDate,
        expiryDate: vi.residenceVisaExpiryDate,
        passportNumber: restampPassport.passportNumber,
        passportDateIssued: restampPassport.dateIssued,
        passportDateExpiry: restampPassport.dateExpiry,
        passportPlaceIssued: restampPassport.placeIssued,
      }
      : vi.previousResidenceVisas?.[0];
    if (!prevRv) return [];

    const entries: { id: string; text: string }[] = [
      { id: "rv25_vn", text: prevRv.visaNumber || "" },
      { id: "rv25_doi", text: this.formatDateForForm(prevRv.issuedDate as Date) },
      { id: "rv25_purpose", text: purpose },
      { id: "rv25_p_poi", text: prevRv.passportPlaceIssued || "" },
    ];
    if (prevRv.issuedDate && prevRv.expiryDate) {
      const { years, months } = yearsAndMonthsBetween(prevRv.issuedDate, prevRv.expiryDate);
      entries.push({ id: "rv25_years", text: String(years).padStart(2, "0") });
      entries.push({ id: "rv25_months", text: String(months).padStart(2, "0") });
    }
    if (prevRv.passportNumber) entries.push({ id: "rv25_pn", text: prevRv.passportNumber });
    if (prevRv.passportDateIssued) entries.push({ id: "rv25_p_doi", text: this.formatDateForForm(prevRv.passportDateIssued) });
    if (prevRv.passportDateExpiry) entries.push({ id: "rv25_p_doe", text: this.formatDateForForm(prevRv.passportDateExpiry) });
    return entries;
  }

  /**
   * Generates the RV application form for one person in an RV batch: the
   * employee in an EMPLOYEE batch, or one dependant (dependantId) in a
   * DEPENDANT batch.
   */
  async generateRvApplicationForms(rvBatchId: string, employeeId: string, dependantId?: string) {
    const rvBatch = await prisma.rvBatch.findUnique({
      where: { id: rvBatchId },
      include: {
        items: {
          where: { employeeId, employee: { isDeleted: false } },
          include: {
            employee: {
              select: RV_APPLICATION_EMPLOYEE_SELECT,
            },
          },
        },
      },
    });

    if (!rvBatch) throw new ErrorHandler("RV Batch not found", 404);
    const batchEmployee = rvBatch.items[0]?.employee;
    if (!batchEmployee) throw new ErrorHandler("Employee is not in this RV batch", 404);

    const isDependantBatch = rvBatch.batchType === "DEPENDANT";
    if (isDependantBatch !== !!dependantId) {
      throw new ErrorHandler(
        isDependantBatch
          ? "Select the dependant to generate the RV application for"
          : "Dependants are not part of an employee RV batch",
        400,
      );
    }
    if (
      dependantId &&
      !batchEmployee.visaImmigration.some(
        (v: any) => v.id === dependantId && v.relationWithCandidate !== "SELF",
      )
    ) {
      throw new ErrorHandler("Dependant not found for this employee", 404);
    }

    return this.renderRvApplications(rvBatch.items, isDependantBatch, dependantId);
  }

  /**
   * Re-stamp: generate the new RV application (new passport in section 1,
   * previous passport in section 2, current visa in sections 21-25) for
   * employees of a PCEC re-stamping batch. Already generated ones are skipped.
   */
  async generateRestampRvApplications(employeeIds: string[]) {
    const employees = await this.repository.findEmployeesForRvApplication(employeeIds);
    if (employees.length === 0) {
      throw new ErrorHandler("No employees found in this batch", 400);
    }
    // Generated after the passport change, so it belongs to the re-stamp cycle.
    const now = new Date();
    return this.renderRvApplications(
      employees.map((employee) => ({ createdAt: now, employee })),
      false,
    );
  }

  private async renderRvApplications(
    items: { createdAt: Date; employee: RvApplicationEmployee | null }[],
    isDependantBatch: boolean,
    dependantId?: string,
  ) {
    const templatePath = path.resolve(
      __dirname,
      "../templates/Resident_Visa_Application.pdf",
    );
    const fontPath = path.resolve(__dirname, "../../../fonts/ocrb.ttf");

    const results: {
      employeeId: string;
      dependantId?: string;
      relation?: string | null;
      type: string;
      status: string;
      fileKey?: string;
      error?: string;
    }[] = [];

    for (const item of items) {
      const employee = item.employee;
      if (!employee) continue;

      const selfRecord = employee.visaImmigration.find(
        (v: any) => v.relationWithCandidate === "SELF",
      );
      const dependants = employee.visaImmigration.filter(
        (v: any) => v.relationWithCandidate !== "SELF",
      );
      const spouse = dependants.find(
        (d: any) => d.relationWithCandidate === "SPOUSE",
      );

      const rvPeriodMonths = (() => {
        if (!employee.commencementDate || !employee.contractEndDate) return 12;
        const start = new Date(employee.commencementDate);
        const end = new Date(employee.contractEndDate);
        end.setDate(end.getDate() + 1);
        let years = end.getFullYear() - start.getFullYear();
        let months = end.getMonth() - start.getMonth();
        if (end.getDate() < start.getDate()) months--;
        if (months < 0) { years--; months += 12; }
        return Math.max(1, years * 12 + months);
      })();
      const rvPeriodText = String(rvPeriodMonths).padStart(2, "0");

      // ── Main candidate RV application ────────────────────────────
      if (selfRecord) {
        try {
          const [fullName1, fullName2] = this.splitNameIntoLines(
            employee.fullName,
            34,
          );
          const [spFullName1, spFullName2] = spouse
            ? this.splitNameIntoLines(spouse.passportFullName, 29)
            : ["", ""];

          const isFirstIssue =
            selfRecord.residenceVisaApplicationType !== "EXTENSION";

          const prevPassport = selfRecord.previousPassports?.[0];

          const fields: { id: string; text: string }[] = [
            { id: "pn", text: selfRecord.passportNumber || "" },
            { id: "p_poi", text: selfRecord.passportPlaceIssued || "" },
            {
              id: "p_doi",
              text: this.formatDateForForm(selfRecord.passportDateIssued),
            },
            {
              id: "p_doe",
              text: this.formatDateForForm(selfRecord.passportDateExpiry),
            },
            { id: "nationality", text: employee.nationality || "" },
            { id: "full_name_1", text: fullName1 },
            ...(fullName2 ? [{ id: "full_name_2", text: fullName2 }] : []),
            ...(spFullName1
              ? [{ id: "sp_full_name_1", text: spFullName1 }]
              : []),
            ...(spFullName2
              ? [{ id: "sp_full_name_2", text: spFullName2 }]
              : []),
            ...(spouse ? [
              { id: "sp_nationality", text: spouse.passportNationality || "" },
              { id: "sp_passport", text: spouse.passportNumber || "" },
              { id: "sp_passport_doe", text: this.formatDateForForm(spouse.passportDateExpiry) },
            ] : []),
            { id: "dob", text: this.formatDateForForm(employee.dateOfBirth) },
            { id: "pob", text: employee.placeOfBirth || "" },
            { id: "poc", text: employee.countryOfResidence || "" },
            { id: "dom_add", text: formatAddress(employee.permanentAddress) },
            {
              id:
                employee.gender === "FEMALE" ? "gender_female" : "gender_male",
              text: "✔",
            },
            { id: "email", text: employee.email || "" },
            { id: "mob", text: employee.contactNumber || "" },
            { id: "salary", text: employee.basicSalary || "" },
            ...(selfRecord.applicantHeight ? [{ id: "ap_height", text: String(selfRecord.applicantHeight) }] : []),
            ...(selfRecord.identificationMarks ? [{ id: "idm", text: selfRecord.identificationMarks }] : []),
            ...(employee.maritalStatus === "SINGLE"
              ? [{ id: "cs_single", text: "✔" }]
              : employee.maritalStatus === "MARRIED"
                ? [{ id: "cs_married", text: "✔" }]
                : employee.maritalStatus === "DIVORCED"
                  ? [{ id: "cs_divorced", text: "✔" }]
                  : []),
            { id: "cat16b_expatriate", text: "✔" },
            { id: "rv_reason", text: "Employment" },
            { id: "rv_category", text: "Employment" },
            { id: "final_name", text: employee.fullName || "" },
            { id: "final_pn", text: selfRecord.passportNumber || "" },
            { id: "final_nationality", text: employee.nationality || "" },
            {
              id: "final_gender",
              text: employee.gender === "FEMALE" ? "Female" : "Male",
            },
            { id: "pa_yes", text: "✔" },
            { id: isFirstIssue ? "rv_fi" : "rv_ex", text: "✔" },
            { id: "rv_doa", text: this.formatDateForForm(this.section22Date(selfRecord, employee.arrivalDateTime)) },
            { id: "ev_poi", text: "Colombo" },
            ...((employee.entryType === "ENTRY_VISA" || employee.entryType === "POEA") && selfRecord.landingEndorsementIssuedDate ? [
              { id: "ev_doi", text: this.formatDateForForm(selfRecord.landingEndorsementIssuedDate) },
            ] : []),
            ...(employee.entryType === "LE" && selfRecord.landingEndorsementIssuedDate ? [
              { id: "le_doi", text: this.formatDateForForm(selfRecord.landingEndorsementIssuedDate) },
            ] : []),
            { id: "rv_period", text: rvPeriodText },
            ...(selfRecord.naturalizationDate ? [
              { id: "na_date", text: this.formatDateForForm(selfRecord.naturalizationDate) },
            ] : []),
            ...(selfRecord.naturalizationPlace ? [
              { id: "na_place", text: selfRecord.naturalizationPlace },
            ] : []),
            ...(selfRecord.formerNationality ? [
              { id: "na_nationality", text: selfRecord.formerNationality },
            ] : []),
            ...(prevPassport ? [
              { id: "ppn", text: prevPassport.passportNumber || "" },
              { id: "pp_poi", text: prevPassport.placeIssued || "" },
              { id: "pp_doi", text: this.formatDateForForm(prevPassport.dateIssued) },
              { id: "pp_doe", text: this.formatDateForForm(prevPassport.dateExpiry) },
            ] : []),
            ...this.buildPreviousRvFields(selfRecord, "Employment"),
          ];

          // A re-stamp keeps the contract end date, so the onboarding/renewal
          // application would otherwise count as already generated.
          const existingDoc = pickCurrentRvApplication(
            await this.employeeMasterDataRepository.findDocumentsByTypeAndContractEndDate(
              employee.id,
              DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION,
              employee.contractEndDate,
            ),
            employee.contractEndDate,
            {
              passportChangedAt: getPassportChangedAt(selfRecord),
              batchItemCreatedAt: item.createdAt,
            },
          );

          if (existingDoc) {
            results.push({
              employeeId: employee.id,
              type: "EMPLOYEE",
              status: "skipped",
              fileKey: existingDoc.fileKey,
            });
          } else {
            const tempOutputPath = path.resolve(
              __dirname,
              `temp_rv_app_${employee.id}_${randomUUID()}.pdf`,
            );

            try {
              await this.documentService.renderForm({
                inputPath: templatePath,
                outputPath: tempOutputPath,
                fields,
                fontPath,
              });

              const pdfBuffer = fs.readFileSync(tempOutputPath);

              const s3Key = this.s3Service.generateEntityKey(
                "employees",
                employee.id,
                DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION,
              );

              await this.s3Service.uploadFile({
                key: s3Key,
                body: pdfBuffer,
                contentType: "application/pdf",
              });

              await this.employeeMasterDataRepository.addEmployeeDocument(
                employee.id,
                {
                  documentType: DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION,
                  fileName: `${DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION}.pdf`,
                  fileKey: s3Key,
                  fileSize: pdfBuffer.length,
                  mimeType: "application/pdf",
                  contractEndDate: employee.contractEndDate,
                },
              );

              results.push({
                employeeId: employee.id,
                type: "EMPLOYEE",
                status: "generated",
                fileKey: s3Key,
              });
            } finally {
              if (fs.existsSync(tempOutputPath)) fs.unlinkSync(tempOutputPath);
            }
          }
        } catch (err: any) {
          results.push({
            employeeId: employee.id,
            type: "EMPLOYEE",
            status: "failed",
            error: err.message || "Unknown error",
          });
        }
      }

      // ── Dependant RV applications ─────────────────────────────────
      if (!isDependantBatch) continue;

      for (const dep of dependants.filter((d: any) => d.id === dependantId)) {
        try {
          const [depFullName1, depFullName2] = this.splitNameIntoLines(
            dep.passportFullName || "",
            34,
          );
          const isSpouse = dep.relationWithCandidate === "SPOUSE";
          const [depSpName1, depSpName2] = isSpouse
            ? this.splitNameIntoLines(employee.fullName, 29)
            : ["", ""];

          const isFirstIssue = dep.residenceVisaApplicationType !== "EXTENSION";
          const depPrevPassport = dep.previousPassports?.[0];

          const depFields: { id: string; text: string }[] = [
            { id: "pn", text: dep.passportNumber || "" },
            { id: "p_poi", text: dep.passportPlaceIssued || "" },
            {
              id: "p_doi",
              text: this.formatDateForForm(dep.passportDateIssued),
            },
            {
              id: "p_doe",
              text: this.formatDateForForm(dep.passportDateExpiry),
            },
            { id: "nationality", text: dep.passportNationality || "" },
            { id: "full_name_1", text: depFullName1 },
            ...(depFullName2
              ? [{ id: "full_name_2", text: depFullName2 }]
              : []),
            ...(depSpName1 ? [{ id: "sp_full_name_1", text: depSpName1 }] : []),
            ...(depSpName2 ? [{ id: "sp_full_name_2", text: depSpName2 }] : []),
            { id: "dom_add", text: formatAddress(employee.permanentAddress) },
            ...(dep.dateOfBirth
              ? [{ id: "dob", text: this.formatDateForForm(dep.dateOfBirth) }]
              : []),
            ...(dep.gender
              ? [
                {
                  id:
                    dep.gender === "FEMALE" ? "gender_female" : "gender_male",
                  text: "✔",
                },
              ]
              : []),
            ...(dep.applicantHeight ? [{ id: "ap_height", text: String(dep.applicantHeight) }] : []),
            ...(dep.identificationMarks ? [{ id: "idm", text: dep.identificationMarks }] : []),
            ...(isSpouse && selfRecord ? [
              { id: "sp_nationality", text: selfRecord.passportNationality || "" },
              { id: "sp_passport", text: selfRecord.passportNumber || "" },
              { id: "sp_passport_doe", text: this.formatDateForForm(selfRecord.passportDateExpiry) },
            ] : []),
            ...(isSpouse ? [{ id: "cs_married", text: "✔" }] : []),
            { id: "cat16b_dependant", text: "✔" },
            { id: "rv_reason", text: "Dependent" },
            { id: "rv_category", text: "Dependent" },
            { id: "final_name", text: dep.passportFullName || "" },
            { id: "final_pn", text: dep.passportNumber || "" },
            { id: "final_nationality", text: dep.passportNationality || "" },
            ...(dep.gender
              ? [{ id: "final_gender", text: dep.gender === "FEMALE" ? "Female" : "Male" }]
              : []),
            { id: "pa_yes", text: "✔" },
            { id: isFirstIssue ? "rv_fi" : "rv_ex", text: "✔" },
            { id: "rv_doa", text: this.formatDateForForm(this.section22Date(dep, null)) },
            { id: "ev_poi", text: "Colombo" },
            ...((employee.entryType === "ENTRY_VISA" || employee.entryType === "POEA") && dep.landingEndorsementIssuedDate ? [
              { id: "ev_doi", text: this.formatDateForForm(dep.landingEndorsementIssuedDate) },
            ] : []),
            ...(employee.entryType === "LE" && dep.landingEndorsementIssuedDate ? [
              { id: "le_doi", text: this.formatDateForForm(dep.landingEndorsementIssuedDate) },
            ] : []),
            { id: "rv_period", text: rvPeriodText },
            ...(dep.naturalizationDate ? [
              { id: "na_date", text: this.formatDateForForm(dep.naturalizationDate) },
            ] : []),
            ...(dep.naturalizationPlace ? [
              { id: "na_place", text: dep.naturalizationPlace },
            ] : []),
            ...(dep.formerNationality ? [
              { id: "na_nationality", text: dep.formerNationality },
            ] : []),
            ...(depPrevPassport ? [
              { id: "ppn", text: depPrevPassport.passportNumber || "" },
              { id: "pp_poi", text: depPrevPassport.placeIssued || "" },
              { id: "pp_doi", text: this.formatDateForForm(depPrevPassport.dateIssued) },
              { id: "pp_doe", text: this.formatDateForForm(depPrevPassport.dateExpiry) },
            ] : []),
            ...this.buildPreviousRvFields(dep, "Dependent"),
          ];

          const tempOutputPath = path.resolve(
            __dirname,
            `temp_rv_app_dep_${dep.id}_${randomUUID()}.pdf`,
          );

          try {
            await this.documentService.renderForm({
              inputPath: templatePath,
              outputPath: tempOutputPath,
              fields: depFields,
              fontPath,
            });

            const pdfBuffer = fs.readFileSync(tempOutputPath);

            const s3Key = this.s3Service.generateEntityKey(
              "visa-immigration",
              dep.id,
              DOCUMENT_TYPES.DEPENDENT_RV_APPLICATION,
            );

            await this.s3Service.uploadFile({
              key: s3Key,
              body: pdfBuffer,
              contentType: "application/pdf",
            });

            await this.employeeMasterDataRepository.addEmployeeDocument(
              employee.id,
              {
                documentType: DOCUMENT_TYPES.DEPENDENT_RV_APPLICATION,
                fileName: `${DOCUMENT_TYPES.DEPENDENT_RV_APPLICATION}.pdf`,
                fileKey: s3Key,
                fileSize: pdfBuffer.length,
                mimeType: "application/pdf",
                contractEndDate: employee.contractEndDate,
              },
              dep.id,
            );

            results.push({
              employeeId: employee.id,
              dependantId: dep.id,
              relation: dep.relationWithCandidate,
              type: "DEPENDANT",
              status: "generated",
              fileKey: s3Key,
            });
          } finally {
            if (fs.existsSync(tempOutputPath)) fs.unlinkSync(tempOutputPath);
          }
        } catch (err: any) {
          results.push({
            employeeId: employee.id,
            dependantId: dep.id,
            type: "DEPENDANT",
            status: "failed",
            error: err.message || "Unknown error",
          });
        }
      }
    }

    return results;
  }

  async approveRvRequests(
    employeeIds: string[],
    signatureFile: Express.Multer.File | undefined,
    approvedBy: { id: string; name: string },
  ) {
    let signatureTempPath: string;
    if (signatureFile) {
      const fileBuffer = fs.readFileSync(signatureFile.path);
      signatureTempPath = path.resolve(
        __dirname,
        `temp_sm_sign_rv_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, fileBuffer);
    } else {
      const profileSignBuffer = await this.userSignService.getUserSignBuffer(
        approvedBy.id,
      );
      if (!profileSignBuffer) {
        throw new ErrorHandler(
          "Please upload your signature in the Profile section first.",
          400,
        );
      }
      signatureTempPath = path.resolve(
        __dirname,
        `temp_sm_sign_rv_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, profileSignBuffer);
    }

    const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approvedBy.id);

    const results: {
      employeeId: string;
      status: string;
      fileKey?: string;
      error?: string;
    }[] = [];

    try {
      for (const employeeId of employeeIds) {
        try {
          const employee = await prisma.employee.findUnique({
            where: { id: employeeId, isDeleted: false },
            select: { isRvIssued: true, subdivisionCode: true, fullName: true },
          });

          if (!employee) {
            results.push({
              employeeId,
              status: "failed",
              error: "Employee not found",
            });
            continue;
          }

          if (!employee.isRvIssued) {
            results.push({
              employeeId,
              status: "failed",
              error: "RV not issued for this candidate",
            });
            continue;
          }

          // Fetch RV documents (both RV and RV_DEPENDANT)
          const documents = await prisma.employeeDocument.findMany({
            where: {
              employeeId,
              documentType: {
                in: [
                  DOCUMENT_TYPES.REQUEST_DIE_RV,
                  DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT,
                ],
              },
            },
          });

          if (documents.length === 0) {
            results.push({
              employeeId,
              status: "failed",
              error: "RV request document not found",
            });
            continue;
          }

          for (const document of documents) {
            // Mark approved FIRST so upload button enables even if signing fails
            await prisma.employeeDocument.update({
              where: { id: document.id },
              data: { isApproved: true },
            });

            try {
              const { buffer: docxBuffer } = await this.s3Service.getFileByKey(
                document.fileKey,
              );

              // If already a signed PDF from a previous partial run, skip
              const isPdf =
                docxBuffer[0] === 0x25 &&
                docxBuffer[1] === 0x50 &&
                docxBuffer[2] === 0x44 &&
                docxBuffer[3] === 0x46; // %PDF
              if (isPdf) {
                console.log(
                  `Document already a PDF, skipping | fileKey: ${document.fileKey}`,
                );
                continue;
              }

              const tempDocxPath = path.resolve(
                __dirname,
                `temp_rv_request_${employeeId}_${randomUUID()}.docx`,
              );
              fs.writeFileSync(tempDocxPath, docxBuffer);

              const signedPdfBuffer =
                await DocumentService.generatePdfWithSignature(
                  tempDocxPath,
                  { sign_name: approvedBy.name, sign_deg: approverRoleDisplayName },
                  { sign: signatureTempPath },
                );

              if (!signedPdfBuffer || signedPdfBuffer.length === 0) {
                throw new ErrorHandler("Error while signing document", 400);
              }

              await this.s3Service.uploadFile({
                key: document.fileKey,
                body: signedPdfBuffer,
                contentType: "application/pdf",
              });

              if (fs.existsSync(tempDocxPath)) {
                fs.unlinkSync(tempDocxPath);
              }
            } catch (signErr: any) {
              // Approval already saved; signing failed but workflow can proceed
              console.warn(
                `RV approval: signature/doc failed for doc ${document.id}:`,
                signErr?.message,
              );
            }

            results.push({
              employeeId,
              status: "approved",
              fileKey: document.fileKey,
            });
          }

          // Send residence endorsement pending email to subdivision users
          if (employee.subdivisionCode) {
            const subdivisionEmails = await this.divisionRepo.getAllSubdivisionEmailsByLobCode(employee.subdivisionCode);

            if (subdivisionEmails) {
              const divisionEmails = [
                subdivisionEmails.divisionErEmail,
                subdivisionEmails.divisionHeadEmail,
                subdivisionEmails.hrbpEmail,
                subdivisionEmails.hrbpHeadEmail,
              ].filter((e): e is string => Boolean(e));

              if (divisionEmails.length > 0) {
                await emailQueueService.queueResidenceEndorsementPending({
                  email: divisionEmails,
                  employeeName: employee.fullName,
                });
              }
            }
          }

        } catch (err: any) {
          results.push({
            employeeId,
            status: "failed",
            error: err.message || "Unknown error",
          });
        }
      }
    } finally {
      if (fs.existsSync(signatureTempPath)) {
        fs.unlinkSync(signatureTempPath);
      }
    }

    return results;
  }

  /**
   * Handle candidate RV batch item checks and updates when candidate onboarding is cancelled or withdrawn.
   * Checks the latest candidate RV batch item where batchType is EMPLOYEE and purpose is ONBOARDING.
   * - If petty cash is not yet generated for the RV batch, sets pettyCashRemarkType to EXCLUDED_BEFORE_GENERATION.
   * - If petty cash is generated and the status is not ISSUED, sets pettyCashRemarkType to EXCLUDED_BEFORE_ISSUANCE
   *   and recalculates the petty cash amount by deducting this RV batch item's amount.
   * - If petty cash has been issued and not settled, sets pettyCashRemarkType to PENDING_SETTLEMENT_RETURN.
   * - If petty cash has been issued and settled, leaves pettyCashRemarkType as null.
   */
  async handleCandidateCancelOrWithdraw(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const latestRvBatchItem = await client.rvBatchItem.findFirst({
      where: {
        OR: [
          { candidateId },
          { employeeId: candidateId },
        ],
        batch: {
          batchType: RvBatchType.EMPLOYEE,
          purpose: RvBatchPurpose.ONBOARDING,
        },
      },
      include: {
        batch: {
          include: {
            pettyCash: {
              include: {
                fxRate: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!latestRvBatchItem) {
      return null;
    }

    const batch = latestRvBatchItem.batch;

    // 1. If petty cash has not been generated for the RV batch
    if (!batch?.pettyCashId) {
      return await client.rvBatchItem.update({
        where: { id: latestRvBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.EXCLUDED_BEFORE_GENERATION,
        },
      });
    }

    const pettyCash = batch.pettyCash;
    if (!pettyCash) {
      return null;
    }

    const isIssued =
      pettyCash.status === PettyCashStatus.ISSUED ||
      pettyCash.status === PettyCashStatus.OVERDUE ||
      Boolean(pettyCash.issuedAt);
    const isSettled =
      pettyCash.status === PettyCashStatus.SETTLED ||
      Boolean(pettyCash.settledAt);

    // 2. If petty cash is generated and status is not ISSUED (not yet issued and not settled)
    if (!isIssued && !isSettled) {
      // Prevent duplicate deduction if already excluded before issuance
      if (latestRvBatchItem.pettyCashRemarkType === PettyCashRemarkType.EXCLUDED_BEFORE_ISSUANCE) {
        return latestRvBatchItem;
      }

      // Add petty cash remark as EXCLUDED_BEFORE_ISSUANCE
      const updatedItem = await client.rvBatchItem.update({
        where: { id: latestRvBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.EXCLUDED_BEFORE_ISSUANCE,
        },
      });

      // Recalculate petty cash amount by deducting this RV batch item's amount
      const itemAmount = latestRvBatchItem.amount || 0;
      const deductUsd = new Prisma.Decimal(itemAmount);
      const currentUsd = new Prisma.Decimal(pettyCash.amountUsd ?? 0);
      const newAmountUsd = Prisma.Decimal.max(0, currentUsd.sub(deductUsd));

      let newAmountLkr: Prisma.Decimal;
      if (pettyCash.fxRate?.rate) {
        newAmountLkr = newAmountUsd.mul(new Prisma.Decimal(pettyCash.fxRate.rate));
      } else if (pettyCash.fxRateId) {
        const fxRate = await client.fxRate.findUnique({ where: { id: pettyCash.fxRateId } });
        newAmountLkr = fxRate
          ? newAmountUsd.mul(new Prisma.Decimal(fxRate.rate))
          : new Prisma.Decimal(0);
      } else if (currentUsd.gt(0)) {
        newAmountLkr = new Prisma.Decimal(pettyCash.amountLkr).mul(newAmountUsd.div(currentUsd));
      } else {
        newAmountLkr = new Prisma.Decimal(0);
      }

      await client.pettyCash.update({
        where: { id: pettyCash.id },
        data: {
          amountUsd: newAmountUsd,
          amountLkr: newAmountLkr,
        },
      });

      // Keep rvBatch.totalAmount in sync
      const newBatchTotal = Math.max(0, (batch.totalAmount ?? 0) - itemAmount);
      await client.rvBatch.update({
        where: { id: batch.id },
        data: {
          totalAmount: newBatchTotal,
        },
      });

      return updatedItem;
    }

    // 3. If petty cash has been issued and not settled
    if (isIssued && !isSettled) {
      return await client.rvBatchItem.update({
        where: { id: latestRvBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.PENDING_SETTLEMENT_RETURN,
        },
      });
    }

    // 4. If petty cash has been issued and settled -> leave remark null
    return null;
  }
}
