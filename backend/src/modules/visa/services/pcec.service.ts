import { PcecRepository } from "../repository/pcec.repository";
import { LeWorkOrderRepository } from "../repository/leWorkorder.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { ConfigRepository } from "../../config/repository/config.repository";
import { prisma } from "../../../lib/prisma";
import * as path from "path";
import { DocumentService } from "../../templateEngine/services/document.service";
import { S3Service } from "../../../services/s3.service";
import { UserSignService } from "../../user/services/userSign.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import archiver from "archiver";
import { format } from "date-fns";
import {
  buildDateParts,
  formatSalary,
  formatShift,
  periodLabel,
  probationLabel,
  salaryInWords,
} from "../../../utils/date";
import { PettyCashService } from "../../pettyCash/services/pettyCash.service";
import { ForexRateService } from "../../forexRate/forexRate.service";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { Role } from "../../../config/roles";
import pLimit from "p-limit";
import { promises as fs } from "fs";
import { fileExists } from "../../../utils/file";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ENV } from "../../../config/env";
import { capitalizeWords, splitAddress, toTitleCase } from "../../../utils/stringFormat.util";
import { Readable, PassThrough } from "stream";
import { Logger } from "../../../utils/logger";
import { RestampDocumentService, SUBMISSION_LABELS } from "./restampDocument.service";
import { RvWorkOrderService } from "./rvWorkorder.service";

const logger = Logger.getInstance();

export class PcecService {
  private repository = new PcecRepository();
  private leWorkOrderRepository = new LeWorkOrderRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private configRepository = new ConfigRepository();
  private s3Service = new S3Service();
  private restampDocumentService = new RestampDocumentService();
  private rvWorkOrderService = new RvWorkOrderService();
  private documentService = new DocumentService();
  private pettyCashService = new PettyCashService();
  private forexRateService = new ForexRateService();
  private userSignService = new UserSignService();
  private appNotificationService = new AppNotificationService();

  public async generatePcecRequestNo() {
    return this.configRepository.getNextPcecRequestNo();
  }

  public async generateDependantPcecRequestNo() {
    return this.configRepository.getNextDependantPcecRequestNo();
  }

  incrementRequestNo(reqNo: string): string {
    const parts = reqNo.split("/");

    const lastIndex = parts.length - 1;

    const lastPart = parts[lastIndex];

    const num = parseInt(lastPart, 10);

    if (isNaN(num)) {
      throw new ErrorHandler(
        "Invalid request number format – last segment is not numeric",
       400);
    }

    const nextNum = (num + 1).toString().padStart(lastPart.length, "0");

    parts[lastIndex] = nextNum;

    return parts.join("/");
  }

  async generatePcecBatchFromDependantLeBatch(leBatchId: string) {
    const leBatch = await prisma.leBatch.findUnique({
      where: { id: leBatchId },
      include: {
        items: {
          where: { employeeId: { not: null }, employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                nicOrPassport: true,
                contractEndDate: true,
                designation: { select: { title: true } },
                visaImmigration: {
                  select: {
                    passportFullName: true,
                    passportNumber: true,
                    passportNationality: true,
                    relationWithCandidate: true,
                    gender: true,
                    dateOfBirth: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!leBatch) throw new ErrorHandler("LE Batch not found", 404);
    if (!leBatch.subDivisionId) throw new ErrorHandler("LE Batch must have a subdivision to generate PCEC batches", 400);

    const items = leBatch.items.filter((i) => i.employee && (i.employee.visaImmigration?.length ?? 0) > 0);
    if (items.length === 0) throw new ErrorHandler("No employees with dependants found in this batch", 400);

    const requestNo = await this.generateDependantPcecRequestNo();
    const issueDate = buildDateParts(new Date());

    const pcecBatch = await this.repository.createDependantPcecBatch({
      leBatchId,
      requestNo,
      divisionId: leBatch.divisionId,
      subDivisionId: leBatch.subDivisionId,
    });

    const documentKeys: string[] = [];
    const pcecItemsData: { pcecBatchId: string; leBatchItemId: string; employeeId: string }[] = [];
    let currentReqNo = requestNo;

    const limiter = pLimit(5);
    await Promise.all(
      items.map((item) =>
        limiter(async () => {
          const e = item.employee!;
          const selfVisa = e.visaImmigration.find((v) => v.relationWithCandidate === "SELF");
          const dependants = e.visaImmigration.filter((v) => v.relationWithCandidate !== "SELF");
          if (dependants.length === 0) return;

          const ced = buildDateParts(e.contractEndDate);

          const tr = [
            {
              sl_no: 1,
              full_name: selfVisa?.passportFullName || e.fullName,
              designation: e.designation?.title || "",
              passport_no: selfVisa?.passportNumber || e.nicOrPassport || "",
              nationality: selfVisa?.passportNationality || "",
              ced: ced.day,
              ced_suffix: ced.suffix,
              ced_my: ced.monthyear,
            },
          ];

          const trd = dependants.map((dep, index) => ({
            sl_no: index + 1,
            full_name: dep.passportFullName,
            passport_no: dep.passportNumber,
            relationship: dep.relationWithCandidate,
            ced: ced.day,
            ced_suffix: ced.suffix,
            ced_my: ced.monthyear,
          }));

          const templatePath = path.resolve(__dirname, "../templates/PCEC_LE_DEPENDANT.docx");

          const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
            id: issueDate.day,
            id_suffix: issueDate.suffix,
            id_my: issueDate.monthyear,
            req_no: currentReqNo,
            tr,
            trd,
            ceo_sign: "<%%ceo_sign%>",
            ceo_name: "<%ceo_name%>",
          });

          const key = this.s3Service.generateEntityKey(
            "PCEC",
            encodeURIComponent(`${currentReqNo}-${e.id}`),
            DOCUMENT_TYPES.REQUEST_PCEC_LE_DEPENDANT,
          );

          await this.s3Service.uploadFile({
            key,
            body: docxBuffer,
            contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          });

          documentKeys.push(key);
          pcecItemsData.push({ pcecBatchId: pcecBatch.id, leBatchItemId: item.id, employeeId: e.id });
          currentReqNo = this.incrementRequestNo(currentReqNo);
        }),
      ),
    );

    await prisma.$transaction(async (tx) => {
      if (pcecItemsData.length > 0) {
        await tx.pcecRequestItem.createMany({ data: pcecItemsData });
      }
      await tx.pcecRequestBatch.update({ where: { id: pcecBatch.id }, data: { documentKeys } });
    });

    // Total = fee per dependant × actual dependant count per employee
    const totalAmount = items.reduce((sum, item) => {
      const depCount = (item.employee!.visaImmigration ?? []).filter(
        (v) => v.relationWithCandidate !== "SELF",
      ).length;
      return sum + item.amount * depCount;
    }, 0);

    await prisma.leBatch.update({ where: { id: leBatchId }, data: { status: "CLOSED", totalAmount } });

    await this.appNotificationService.notifyRole(Role.CEO, {
      title: "PCEC Dependant Batch Ready for Signature",
      message: `PCEC Dependant Request ${requestNo} has been generated and is ready for CEO signature.`,
      candidateId: leBatchId,
      event: "PCEC_READY_FOR_CEO_SIGNATURE",
      redirectUrl: `/ceo/pcec-sign/${pcecBatch.id}`,
    });

    return [{ type: "DEPENDANT", total: items.length }];
  }

  async generatePcecBatchesFromLeBatch(leBatchId: string) {
    const leBatchMeta = await prisma.leBatch.findUnique({
      where: { id: leBatchId },
      select: { batchType: true },
    });

    if (!leBatchMeta) throw new ErrorHandler("LE Batch not found", 404);
    if (leBatchMeta.batchType === "DEPENDANT") {
      return this.generatePcecBatchFromDependantLeBatch(leBatchId);
    }

    const leBatch = await prisma.leBatch.findUnique({
      where: { id: leBatchId },
      include: {
        items: {
          where: { candidate: { isDeleted: false } },
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                nicOrPassport: true,
                nationality: true,
                contractEndDate: true,
                pcecReferenceNumber: true,
                designation: { select: { title: true } },
                employeeId: true,
                employeeNo: true,
                entryType: true,
                email: true,
                calledName: true,
                isExpat: true,
                divisionCode: true,
                subdivisionCode: true,
                dateOfBirth: true,
                gender: true,
                contactNumber: true,
                residentialAddress: true,
                permanentAddress: true,
                workLocation: true,
                commencementDate: true,
                emergencyContacts: {
                  take: 1,
                  select: {
                    emergencyEmail: true,
                    emergencyMobileNo: true,
                    emergencyRelationship: true,
                  },
                },
                visaImmigration: {
                  where: { relationWithCandidate: { not: "SELF" } },
                  select: {
                    passportFullName: true,
                    passportNumber: true,
                    relationWithCandidate: true,
                    gender: true,
                    dateOfBirth: true,
                    passportNationality: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!leBatch) throw new ErrorHandler("LE Batch not found", 404);

    const groups: Record<string, any[]> = { LE: [], LE_DEPENDANT: [] };

    for (const item of leBatch.items) {
      if (!item.candidate?.entryType) continue;
      // if (item.candidate.visaImmigration.length > 0) {
      //   groups.LE_DEPENDANT.push(item);
      // } else {
      // }
      groups.LE.push(item);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let pcecBatch = await this.repository.findTodayPcecBatchByLeBatchId(leBatchId, today, tomorrow);

    if (!pcecBatch || pcecBatch._count.items >= ENV.PCEC_BATCH_MAX_SIZE) {
      if (!leBatch.subDivisionId) throw new ErrorHandler("LE Batch must have a subdivision to generate PCEC batches", 400);
      const nextRequestNo = await this.generatePcecRequestNo();
      pcecBatch = await this.repository.createCandidatePcecBatch({ leBatchId, requestNo: nextRequestNo, divisionId: leBatch.divisionId, subDivisionId: leBatch.subDivisionId });
    }

    const requestNo = pcecBatch.requestNo;

    const limit = pLimit(5); // control concurrency
    const documentKeys: string[] = [];
    const candidateUpdates: { id: string; ref: string }[] = [];
    const pcecItemsData: any[] = [];

    const issueDate = buildDateParts(pcecBatch.createdAt);

    console.log("groups", JSON.stringify(groups, null, 2));

    // =============================
    // LE GROUP (Single Document)
    // =============================
    if (groups.LE.length > 0) {
      const trData = groups.LE.map((item, index) => {
        const c = item.candidate;
        const cedRaw = new Date(c.contractEndDate);
        cedRaw.setDate(cedRaw.getDate() - 1);
        const ced = buildDateParts(cedRaw);
        return {
          sl_no: index + 1,
          full_name: c.fullName,
          designation: c.designation.title,
          passport_no: c.nicOrPassport,
          nationality: c.nationality,
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        };
      });

      const templatePath = path.resolve(__dirname, "../templates/PCEC_LE.docx");

      const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
        id: issueDate.day,
        id_suffix: issueDate.suffix,
        id_my: issueDate.monthyear,
        req_no: requestNo,
        tr: trData,
        ceo_sign: "<%%ceo_sign%>",
        ceo_name: "<%ceo_name%>",
      });

      const key = this.s3Service.generateEntityKey(
        "PCEC",
        encodeURIComponent(requestNo),
        DOCUMENT_TYPES.REQUEST_PCEC_LE,
      );

      await this.s3Service.uploadFile({
        key,
        body: docxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      documentKeys.push(key);

      groups.LE.forEach((item) => {
        pcecItemsData.push({
          pcecBatchId: pcecBatch.id,
          leBatchItemId: item.id,
          candidateId: item.candidateId,
        });

        candidateUpdates.push({
          id: item.candidateId,
          ref: requestNo,
        });
      });
    }

    // =============================
    // LE_DEPENDANT GROUP (Parallel)
    // =============================
    let currentReqNo = requestNo;

    await Promise.all(
      groups.LE_DEPENDANT.map((item) =>
        limit(async () => {
          const candidate = item.candidate;
          const cedRaw = new Date(candidate.contractEndDate);
          cedRaw.setDate(cedRaw.getDate() - 1);
          const ced = buildDateParts(cedRaw);

          const trDependant = candidate.visaImmigration.map(
            (
              dep: {
                relationWithCandidate: string;
                passportFullName: any;
                passportNumber: any;
              },
              index: number,
            ) => ({
              sl_no: index + 1,
              full_name: dep.passportFullName,
              passport_no: dep.passportNumber,
              relationship: dep.relationWithCandidate,
              ced: ced.day,
              ced_suffix: ced.suffix,
              ced_my: ced.monthyear,
            }),
          );

          const tr = [
            {
              sl_no: 1,
              full_name: candidate.fullName,
              designation: candidate.designation.title,
              passport_no: candidate.nicOrPassport,
              nationality: candidate.nationality,
              ced: ced.day,
              ced_suffix: ced.suffix,
              ced_my: ced.monthyear,
            },
          ];

          const templatePath = path.resolve(
            __dirname,
            "../templates/PCEC_LE_DEPENDANT.docx",
          );

          const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
            id: issueDate.day,
            id_suffix: issueDate.suffix,
            id_my: issueDate.monthyear,
            req_no: currentReqNo,
            tr,
            trd: trDependant,
            ceo_sign: "<%%ceo_sign%>",
            ceo_name: "<%ceo_name%>",
          });

          const key = this.s3Service.generateEntityKey(
            "PCEC",
            encodeURIComponent(currentReqNo),
            DOCUMENT_TYPES.REQUEST_PCEC_LE_DEPENDANT,
          );

          await this.s3Service.uploadFile({
            key,
            body: docxBuffer,
            contentType:
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          });

          documentKeys.push(key);

          pcecItemsData.push({
            pcecBatchId: pcecBatch.id,
            leBatchItemId: item.id,
            candidateId: item.candidateId,
          });
          console.log("pcecItemsData ;;;;;;; ", pcecItemsData);
          candidateUpdates.push({
            id: candidate.id,
            ref: currentReqNo,
          });

          currentReqNo = this.incrementRequestNo(currentReqNo);
        }),
      ),
    );

    // =============================
    // FINAL SHORT TRANSACTION
    // =============================
    await prisma.$transaction(async (tx) => {
      if (pcecItemsData.length > 0) {
        await tx.pcecRequestItem.createMany({ data: pcecItemsData });
      }
      await tx.pcecRequestBatch.update({ where: { id: pcecBatch.id }, data: { documentKeys } });
      for (const update of candidateUpdates) {
        await tx.candidate.update({ where: { id: update.id }, data: { pcecReferenceNumber: update.ref } });
      }
    });

    // =============================
    // STATUS
    // =============================
    const totalAmount = leBatch.items.reduce((sum, item) => sum + item.amount, 0);

    await prisma.leBatch.update({
      where: { id: leBatchId },
      data: { status: "CLOSED", totalAmount },
    });

    await this.appNotificationService.notifyRole(Role.CEO, {
      title: "PCEC Batch Ready for Signature",
      message: `PCEC Request ${requestNo} has been generated and is ready for CEO signature.`,
      candidateId: leBatchId,
      event: "PCEC_READY_FOR_CEO_SIGNATURE",
      redirectUrl: `/executive/pcec-batches`,
    });

    // CALM / WordPress LMS sync for expats is triggered later when Division
    // approves the PCEC cover letter (DivisionService.approvePcecCoverLetter).

    return [
      { type: "LE", total: groups.LE.length },
      { type: "LE_DEPENDANT", total: groups.LE_DEPENDANT.length },
    ];
  }

  async generateLePettyCash(leBatchId: string) {
    const leBatch = await prisma.leBatch.findUnique({
      where: { id: leBatchId },
      select: { id: true, status: true, totalAmount: true, pettyCashId: true },
    });

    if (!leBatch) throw new ErrorHandler("LE Batch not found", 404);
    if (leBatch.status !== "CLOSED") {
      throw new ErrorHandler("Petty cash can only be generated for a closed LE batch", 400);
    }
    if (leBatch.pettyCashId) {
      throw new ErrorHandler("Petty cash has already been generated for this LE batch", 400);
    }

    const latestFxRate = await this.forexRateService.findLatest();
    // if (!latestFxRate) {
    //   throw new ErrorHandler(
    //     "Cannot generate petty cash: no forex rate has been configured to convert the amount to LKR",
    //     400,
    //   );
    // }

    // const requiredLkr = new Prisma.Decimal(leBatch.totalAmount).mul(new Prisma.Decimal(latestFxRate.rate));
    // const currentBalance = await this.pettyCashService.getRunningBalance();

    // if (currentBalance.lt(requiredLkr)) {
    //   throw new ErrorHandler(
    //     `Insufficient ledger balance to generate petty cash. Required LKR ${requiredLkr.toFixed(2)}, available LKR ${currentBalance.toFixed(2)}.`,
    //     400,
    //   );
    // }

    const pettyCash = await this.pettyCashService.create({
      workOrderType: "LE",
      amountUsd: leBatch.totalAmount,
      fxRateId: latestFxRate ? latestFxRate.id : undefined,
    });

    await prisma.leBatch.update({
      where: { id: leBatchId },
      data: { pettyCashId: pettyCash.id },
    });

    return pettyCash;
  }

  private categorizeCandidatesByNationality(candidates: any[]) {
    const allowedNationalities = ["Nepal", "Pakistan", "Bangladesh", "Turky"];

    const categorized: Record<string, any[]> = {
      Nepal: [],
      Pakistan: [],
      Bangladesh: [],
      Turky: [],
    };

    for (const candidate of candidates) {
      const nationality = candidate.nationality;

      if (allowedNationalities.includes(nationality)) {
        categorized[nationality].push(candidate);
      }
    }

    return categorized;
  }

  async getPcecBatchWithItems(pcecBatchId: string) {
    return this.repository.getPcecBatchWithItems(pcecBatchId);
  }

  async getFlattenedPcecBatch(pcecBatchId: string) {
    const batch = await this.repository.getPcecBatchWithItems(pcecBatchId);

    if (!batch) {
      throw new ErrorHandler("PCEC batch not found", 404);
    }

    const flattenedCandidates = batch.items.map((item) => {
      const candidate = item.leBatchItem?.candidate;

      return {
        pcecItemId: item.id,
        candidateId: candidate?.id,
        ...candidate, // spread all candidate fields directly
        amount: item.leBatchItem?.amount,
        glCode: item.leBatchItem?.glCode,
      };
    });

    return {
      id: batch.id,
      requestNo: batch.requestNo,
      status: batch.status,
      createdAt: batch.createdAt,

      candidates: flattenedCandidates,
    };
  }

  async getAllPcecBatches() {
    return this.repository.getAllPcecBatches();
  }

  async getOpenPcecBatches() {
    return this.repository.getOpenPcecBatches();
  }

  async getPcecBatchesPaginated(
    page: number,
    limit: number,
    search?: string,
    status?: "OPEN" | "APPROVED" | "all",
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
    purpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING",
    divisionCode?: string,
    subDivisionCode?: string,
    excludePurpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING",
  ) {
    const [result, filterOptions] = await Promise.all([
      this.repository.getPcecBatchesPaginated(
        page,
        limit,
        search,
        status,
        batchType,
        purpose,
        divisionCode,
        subDivisionCode,
        excludePurpose,
      ),
      this.repository.getPcecBatchFilterOptions(),
    ]);

    const enrichedBatches = await Promise.all(
      result.batches.map(async (batch) => {
        if (batch.batchType !== "EMPLOYEE") return batch;

        const { total, contractCount, contractApprovedCount, recommendationCount, firstItemDivisionCode } =
          await this.repository.getBatchDocumentStats(batch.id);

        firstItemDivisionCode
          ? await prisma.divisions.findUnique({
            where: { productCode: firstItemDivisionCode },
            select: { id: true, companyName: true, productCode: true },
          })
          : null;

        return {
          ...batch,
          hasVisaProcessContracts: total > 0 && contractCount >= total,
          hasVisaProcessContractsApproved:
            total > 0 && contractApprovedCount >= total,
          hasRecommendationLetters: total > 0 && recommendationCount >= total,
          ...(batch.purpose === "RESTAMPING" && {
            hasRvApplications: await this.hasRestampRvApplications(batch.id),
          }),
        };
      }),
    );

    return { ...result, batches: enrichedBatches, filterOptions };
  }

  async getPcecBatchById(pcecBatchId: string) {
    return this.repository.getPcecBatchById(pcecBatchId);
  }

  /** Lightweight batch header for details page - candidates loaded separately via getPcecBatchCandidates */
  async getPcecBatchSummary(pcecBatchId: string) {
    return this.repository.getPcecBatchSummary(pcecBatchId);
  }

  async getPcecBatchCandidates(
    pcecBatchId: string,
    page: number,
    limit: number,
    search?: string,
    coverLetterFilter?: "all" | "uploaded" | "pending",
  ) {
    const [batch, { items, totalCount }] = await Promise.all([
      prisma.pcecRequestBatch.findUnique({
        where: { id: pcecBatchId },
        select: {
          id: true,
          batchType: true,
          purpose: true,
          leBatch: {
            select: {
              batchType: true,
              purpose: true,
            },
          },
        },
      }),
      this.repository.getPcecBatchCandidates(
        pcecBatchId,
        page,
        limit,
        search,
        coverLetterFilter,
      ),
    ]);

    const batchType = (
      batch?.batchType ||
      (batch as any)?.leBatch?.batchType ||
      ""
    ).toUpperCase();
    const purpose = (batch?.purpose || "").toUpperCase();
    const leBatchPurpose = (
      (batch as any)?.leBatch?.purpose || ""
    ).toUpperCase();
    const validPurposes = ["ONBOARDING", "REAPPLY", "LE_REAPPLY"];
    const isCandidateOnboardingOrReapply =
      batchType === "CANDIDATE" &&
      (validPurposes.includes(purpose) ||
        validPurposes.includes(leBatchPurpose));

    let formStatusMap = new Map<string, string>();
    if (isCandidateOnboardingOrReapply) {
      const candidateIds = items
        .map((item) => item.candidateId || item.candidate?.id)
        .filter((id): id is string => Boolean(id));

      if (candidateIds.length > 0) {
        const onboardingForms = await prisma.onboardingForm.findMany({
          where: { id: { in: candidateIds } },
          select: { id: true, status: true },
        });
        formStatusMap = new Map(onboardingForms.map((f) => [f.id, f.status]));
      }
    }

    const candidates = items.map((item) => {
      const c = item.candidate as typeof item.candidate & {
        leReapplyDate?: Date | null;
        documents?: { id: string; uploadedAt?: Date | null }[];
      };
      const docs = c?.documents ?? [];
      let hasCoverLetter: boolean;
      if (docs.length === 0) {
        hasCoverLetter = false;
      } else if (c?.leReapplyDate) {
        const latest = docs.reduce((a, b) =>
          (a.uploadedAt?.getTime() ?? 0) >= (b.uploadedAt?.getTime() ?? 0)
            ? a
            : b,
        );
        hasCoverLetter =
          latest.uploadedAt != null && latest.uploadedAt >= c.leReapplyDate;
      } else {
        hasCoverLetter = true;
      }
      const { documents: _, ...rest } = c ?? {};
      const candidateId = item.candidateId || (c as any)?.id;
      const onboardingFormStatus =
        isCandidateOnboardingOrReapply && candidateId
          ? formStatusMap.get(candidateId) ?? null
          : null;

      return {
        pcecRequestItemId: item.id,
        amount: item.leBatchItem?.amount,
        glCode: item.leBatchItem?.glCode,
        hasCoverLetter,
        onboardingFormStatus,
        ...rest,
      };
    });

    return {
      candidates,
      batchType: batch?.batchType || (batch as any)?.leBatch?.batchType,
      purpose: batch?.purpose || (batch as any)?.leBatch?.purpose,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async downloadPcecBatchDocuments(pcecBatchId: string) {
    const batch = await this.repository.getPcecBatchById(pcecBatchId);

    if (!batch) {
      throw new ErrorHandler("PCEC batch not found", 404);
    }

    if (!batch.documentKeys?.length) {
      throw new ErrorHandler("No documents found for this batch", 404);
    }

    const downloadName = `${batch.requestNo.split("/")[1].slice(1)}`;
    const isCandidateBatch = batch.batchType === "CANDIDATE";

    const DOC_LABEL: Record<string, string> = {
      [DOCUMENT_TYPES.PASSPORT]: "PP",
      [DOCUMENT_TYPES.POLICE_CLEARANCE]: "PC",
      [DOCUMENT_TYPES.VISA_PROCESS_CONTRACT]: "Contract",
      [DOCUMENT_TYPES.RECOMMENDATION_LETTER]: "PCEC Recommendation",
      [DOCUMENT_TYPES.RV_STAMP]: "RV Stamp",
    };

    type DepEntry = { name: string; fileKeys: Array<{ label: string; key: string }> };
    type PersonEntry = { name: string; fileKeys: Array<{ label: string; key: string }>; dependants: DepEntry[] };
    type RawPerson = { baseName: string; passportNo: string; rawFileKeys: Array<{ docType: string; key: string }> };

    const persons: PersonEntry[] = [];

    const resolvePersons = (rawPersons: RawPerson[]) => {
      const nameCount = new Map<string, number>();
      for (const p of rawPersons) nameCount.set(p.baseName, (nameCount.get(p.baseName) ?? 0) + 1);
      for (const p of rawPersons) {
        const folderName = (nameCount.get(p.baseName) ?? 1) > 1 ? `${p.baseName} ${p.passportNo}` : p.baseName;
        const fileKeys = p.rawFileKeys.map(({ docType, key }) => ({
          label: `${folderName} ${DOC_LABEL[docType] ?? docType}`,
          key,
        }));
        persons.push({ name: folderName, fileKeys, dependants: [] });
      }
    };

    if (isCandidateBatch) {
      const rawPersons: RawPerson[] = [];

      for (const item of batch.items) {
        const c = item.candidate;
        if (!c || c.isDeleted) continue;

        const docs = await prisma.candidateDocument.findMany({
          where: {
            candidateId: c.id,
            documentType: {
              in: [
                DOCUMENT_TYPES.PASSPORT,
                DOCUMENT_TYPES.POLICE_CLEARANCE,
                DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
                DOCUMENT_TYPES.RECOMMENDATION_LETTER,
              ],
            },
          },
          orderBy: { uploadedAt: "desc" },
          select: { documentType: true, fileKey: true, visaImmigrationId: true },
        });

        const mainDocs = docs.filter((d) => !d.visaImmigrationId);
        const rawFileKeys: Array<{ docType: string; key: string }> = [];

        const passport = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.PASSPORT);
        if (passport) rawFileKeys.push({ docType: DOCUMENT_TYPES.PASSPORT, key: passport.fileKey });

        const police = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE);
        if (police) rawFileKeys.push({ docType: DOCUMENT_TYPES.POLICE_CLEARANCE, key: police.fileKey });

        const contract = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.VISA_PROCESS_CONTRACT);
        if (contract) rawFileKeys.push({ docType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT, key: contract.fileKey });

        const recommendation = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.RECOMMENDATION_LETTER);
        if (recommendation) rawFileKeys.push({ docType: DOCUMENT_TYPES.RECOMMENDATION_LETTER, key: recommendation.fileKey });

        rawPersons.push({ baseName: c.fullName, passportNo: c.nicOrPassport ?? "", rawFileKeys });
      }

      resolvePersons(rawPersons);
    } else if (batch.batchType === "DEPENDANT") {
      // DEPENDANT batch — employee's own latest recommendation letter goes in their
      // folder; each dependant's passport/police clearance go in their own sub-folder.
      const batchWithEmployees = await prisma.pcecRequestBatch.findUnique({
        where: { id: pcecBatchId },
        include: {
          items: {
            where: { employeeId: { not: null }, employee: { isDeleted: false } },
            include: {
              employee: {
                select: {
                  id: true,
                  fullName: true,
                  nicOrPassport: true,
                  visaImmigration: {
                    where: { relationWithCandidate: { not: "SELF" } },
                    select: { id: true, passportFullName: true, passportNumber: true },
                  },
                },
              },
            },
          },
        },
      });

      for (const item of (batchWithEmployees?.items ?? [])) {
        const e = item.employee;
        if (!e || !e.visaImmigration.length) continue;

        const folderName = e.fullName || e.nicOrPassport || e.id;
        const fileKeys: Array<{ label: string; key: string }> = [];

        const recommendation = await prisma.employeeDocument.findFirst({
          where: {
            employeeId: e.id,
            visaImmigrationId: null,
            documentType: DOCUMENT_TYPES.RECOMMENDATION_LETTER,
          },
          orderBy: { uploadedAt: "desc" },
          select: { fileKey: true },
        });
        if (recommendation) {
          fileKeys.push({
            label: `${folderName} ${DOC_LABEL[DOCUMENT_TYPES.RECOMMENDATION_LETTER]}`,
            key: recommendation.fileKey,
          });
        }

        for (const file of await this.restampDocumentService.getSponsorFiles(e.id)) {
          fileKeys.push({ label: `${folderName} ${file.label}`, key: file.key });
        }

        const visaIds = e.visaImmigration.map((v) => v.id);
        const depDocs = await prisma.employeeDocument.findMany({
          where: {
            employeeId: e.id,
            visaImmigrationId: { in: visaIds },
            documentType: { in: [DOCUMENT_TYPES.PASSPORT, DOCUMENT_TYPES.POLICE_CLEARANCE] },
          },
          select: { documentType: true, fileKey: true, visaImmigrationId: true },
        });

        const dependants: DepEntry[] = [];
        for (const dep of e.visaImmigration) {
          const docs = depDocs.filter((d) => d.visaImmigrationId === dep.id);
          if (!docs.length) continue;
          const depName = dep.passportFullName || dep.passportNumber || dep.id;
          dependants.push({
            name: depName,
            fileKeys: docs.map((d) => ({
              label: `${depName} ${DOC_LABEL[d.documentType] ?? d.documentType}`,
              key: d.fileKey,
            })),
          });
        }

        persons.push({ name: folderName, fileKeys, dependants });
      }
    } else {
      // EMPLOYEE batch — need to fetch employee data with visaImmigration and documents
      const batchWithEmployees = await prisma.pcecRequestBatch.findUnique({
        where: { id: pcecBatchId },
        include: {
          items: {
            where: { employeeId: { not: null }, employee: { isDeleted: false } },
            include: {
              employee: {
                select: {
                  id: true,
                  fullName: true,
                  nicOrPassport: true,
                  contractEndDate: true,
                },
              },
            },
          },
        },
      });

      const rawPersons: RawPerson[] = [];

      // Re-stamp batch: new/old passport, employment contract, previous RV
      // stamp etc. replace the single (ambiguous) passport file.
      const restampFiles =
        batch.purpose === "RESTAMPING"
          ? await this.restampDocumentService.getEmployeeSubmissionFiles(
            (batchWithEmployees?.items ?? [])
              .map((i) => i.employee?.id)
              .filter((id): id is string => Boolean(id)),
          )
          : null;

      for (const item of (batchWithEmployees?.items ?? [])) {
        const e = item.employee;
        if (!e) continue;

        const docs = await prisma.employeeDocument.findMany({
          where: {
            employeeId: e.id,
            documentType: {
              in: [
                DOCUMENT_TYPES.PASSPORT,
                DOCUMENT_TYPES.POLICE_CLEARANCE,
                DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
                DOCUMENT_TYPES.RECOMMENDATION_LETTER,
                DOCUMENT_TYPES.RV_STAMP,
              ],
            },
          },
          orderBy: { uploadedAt: "desc" },
          select: { documentType: true, fileKey: true, visaImmigrationId: true, contractEndDate: true },
        });

        const mainDocs = docs.filter((d) => !d.visaImmigrationId);
        const rawFileKeys: Array<{ docType: string; key: string }> = [];

        if (restampFiles) {
          for (const f of restampFiles.get(e.id)?.files ?? []) {
            rawFileKeys.push({ docType: f.label, key: f.key });
          }
        } else {
          const passport = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.PASSPORT);
          if (passport) rawFileKeys.push({ docType: DOCUMENT_TYPES.PASSPORT, key: passport.fileKey });

          const rvStamp = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.RV_STAMP);
          if (rvStamp) rawFileKeys.push({ docType: DOCUMENT_TYPES.RV_STAMP, key: rvStamp.fileKey });
        }

        const police = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE);
        if (police) rawFileKeys.push({ docType: DOCUMENT_TYPES.POLICE_CLEARANCE, key: police.fileKey });

        // Match VISA_PROCESS_CONTRACT by contractEndDate; fall back to any if date mismatch
        const empContractEnd = e.contractEndDate ? new Date(e.contractEndDate).getTime() : null;
        const contract =
          mainDocs.find(
            (d) =>
              d.documentType === DOCUMENT_TYPES.VISA_PROCESS_CONTRACT &&
              empContractEnd !== null &&
              d.contractEndDate !== null &&
              new Date(d.contractEndDate!).getTime() === empContractEnd,
          ) ?? mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.VISA_PROCESS_CONTRACT);
        if (contract) rawFileKeys.push({ docType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT, key: contract.fileKey });

        const recommendation =
          mainDocs.find(
            (d) =>
              d.documentType === DOCUMENT_TYPES.RECOMMENDATION_LETTER &&
              empContractEnd !== null &&
              d.contractEndDate !== null &&
              new Date(d.contractEndDate!).getTime() === empContractEnd,
          ) ?? mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.RECOMMENDATION_LETTER);
        if (recommendation) rawFileKeys.push({ docType: DOCUMENT_TYPES.RECOMMENDATION_LETTER, key: recommendation.fileKey });

        rawPersons.push({ baseName: e.fullName, passportNo: e.nicOrPassport ?? "", rawFileKeys });
      }

      resolvePersons(rawPersons);
    }

    const zipStream = this.buildPcecZipStream(batch.documentKeys, persons, downloadName);
    return { zipStream, downloadName } as { zipStream: Readable; downloadName: string };
  }

  private buildPcecZipStream(
    batchDocumentKeys: string[],
    persons: Array<{
      name: string;
      fileKeys: Array<{ label: string; key: string }>;
      dependants: Array<{ name: string; fileKeys: Array<{ label: string; key: string }> }>;
    }>,
    downloadName: string,
  ): Readable {
    const output = new PassThrough();
    const archive = archiver("zip", { zlib: { level: 0 } });

    archive.on("error", (err: Error) => output.destroy(err));
    archive.pipe(output);

    const sanitize = (name: string) => name.replace(/[/\\?%*:|"<>]/g, "_");

    const getFileExt = (key: string, contentType?: string): string => {
      if (contentType?.includes("pdf")) return ".pdf";
      if (contentType?.includes("wordprocessingml")) return ".docx";
      return path.extname(key) || ".pdf";
    };

    (async () => {
      try {
        // Batch-level PCEC request letter(s) placed at the root of the archive
        for (const key of batchDocumentKeys) {
          const { stream, contentType } = await this.s3Service.getFileStreamByPath(key, {
            convertDocxToPdf: false,
          });
          const ext = getFileExt(key, contentType);
          const baseName = path.basename(key, path.extname(key));
          archive.append(stream, { name: `${downloadName}/${baseName}${ext}` });
        }

        // Per-person folders: <downloadName>/<person-name>/
        for (const person of persons) {
          const personFolder = sanitize(person.name);

          for (const { label, key } of person.fileKeys) {
            const { stream, contentType } = await this.s3Service.getFileStreamByPath(key, {
              convertDocxToPdf: false,
            });
            const ext = getFileExt(key, contentType);
            archive.append(stream, {
              name: `${downloadName}/${personFolder}/${label}${ext}`,
            });
          }

          // Dependant sub-folders: <downloadName>/<person-name>/<dependant-name>/
          for (const dep of person.dependants) {
            const depFolder = sanitize(dep.name);
            for (const { label, key } of dep.fileKeys) {
              const { stream, contentType } = await this.s3Service.getFileStreamByPath(key, {
                convertDocxToPdf: false,
              });
              const ext = getFileExt(key, contentType);
              archive.append(stream, {
                name: `${downloadName}/${personFolder}/${depFolder}/${label}${ext}`,
              });
            }
          }
        }

        await archive.finalize();
      } catch (err) {
        output.destroy(err as Error);
      }
    })();

    return output;
  }

  async getPcecBatchInfo() {
    return this.repository.getPcecBatchInfo();
  }

  async generatePcecBatchDocuments(batchId: string) {
    const batch = await this.repository.getBatchWithEmployeesOnboarding(batchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);

    if (batch.documentKeys?.length > 0) {
      throw new ErrorHandler("Documents have already been generated for this batch", 409);
    }

    if (batch.batchType !== "EMPLOYEE") {
      throw new ErrorHandler(
        "This endpoint only supports document generation for EMPLOYEE batches",
       400);
    }

    if (!batch.items?.length) {
      throw new ErrorHandler("No employees found in this batch", 404);
    }

    const issueDate = buildDateParts(batch.createdAt);
    const documentKeys: string[] = [];

    const selfItems = batch.items.filter(
      (item) => (item.employee?.visaImmigration?.length ?? 0) <= 1,
    );
    const dependantItems = batch.items.filter(
      (item) => (item.employee?.visaImmigration?.length ?? 0) > 1,
    );

    // =============================
    // LE GROUP (Single Document)
    // =============================
    if (selfItems.length > 0) {
      const trData = selfItems.map((item, index) => {
        const e = item.employee!;
        const ced = buildDateParts(e.contractEndDate);
        return {
          sl_no: index + 1,
          full_name: e.visaImmigration[0].passportFullName || "",
          designation: e.designation?.title || "",
          passport_no: e.visaImmigration[0].passportNumber || "",
          nationality: e.visaImmigration[0].passportNationality || "",
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        };
      });

      const templatePath = path.resolve(__dirname, "../templates/PCEC_LE.docx");

      const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
        id: issueDate.day,
        id_suffix: issueDate.suffix,
        id_my: issueDate.monthyear,
        req_no: batch.requestNo,
        tr: trData,
        ceo_sign: "<%%ceo_sign%>",
        ceo_name: "<%ceo_name%>",
      });

      const key = this.s3Service.generateEntityKey(
        "PCEC",
        encodeURIComponent(batch.requestNo),
        DOCUMENT_TYPES.REQUEST_PCEC_LE,
      );

      await this.s3Service.uploadFile({
        key,
        body: docxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      documentKeys.push(key);
    }

    // =============================
    // LE_DEPENDANT GROUP (Per Employee)
    // =============================
    for (const item of dependantItems) {
      const e = item.employee!;
      const ced = buildDateParts(e.contractEndDate);

      const tr = [
        {
          sl_no: 1,
          full_name: e.visaImmigration[0].passportFullName || "",
          designation: e.designation?.title || "",
          passport_no: e.visaImmigration[0].passportNumber || "",
          nationality: e.visaImmigration[0].passportNationality || "",
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        },
      ];

      const trd = e.visaImmigration
        .filter((v) => v.relationWithCandidate !== "SELF")
        .map((dep, index) => ({
          sl_no: index + 1,
          full_name: dep.passportFullName,
          passport_no: dep.passportNumber,
          relationship: dep.relationWithCandidate,
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        }));

      const templatePath = path.resolve(
        __dirname,
        "../templates/PCEC_LE_DEPENDANT.docx",
      );

      const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
        id: issueDate.day,
        id_suffix: issueDate.suffix,
        id_my: issueDate.monthyear,
        req_no: batch.requestNo,
        tr,
        trd,
        ceo_sign: "<%%ceo_sign%>",
        ceo_name: "<%ceo_name%>",
      });

      const key = this.s3Service.generateEntityKey(
        "PCEC",
        encodeURIComponent(`${batch.requestNo}-${e.id}`),
        DOCUMENT_TYPES.REQUEST_PCEC_LE_DEPENDANT,
      );

      await this.s3Service.uploadFile({
        key,
        body: docxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      documentKeys.push(key);
    }

    await this.repository.updateBatchDocumentKeys(batchId, documentKeys);

    await this.appNotificationService.notifyRole(Role.CEO, {
      title: "PCEC Batch Ready for Signature",
      message: `PCEC Request ${batch.requestNo} has been generated and is ready for CEO signature.`,
      candidateId: batch.id,
      event: "PCEC_READY_FOR_CEO_SIGNATURE",
      redirectUrl: `/executive/pcec-batches`,
    });

    return { batchId, documentKeys };
  }

  async generatePcecBatchDocumentsRenewal(batchId: string) {
    const batch = await this.repository.getBatchWithEmployeesRenewal(batchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);

    if (batch.documentKeys?.length > 0) {
      throw new ErrorHandler("Documents have already been generated for this batch", 409);
    }

    if (batch.batchType !== "EMPLOYEE") {
      throw new ErrorHandler(
        "This endpoint only supports document generation for EMPLOYEE batches",
       400);
    }

    if (!batch.items?.length) {
      throw new ErrorHandler("No employees found in this batch", 404);
    }

    const issueDate = buildDateParts(batch.createdAt);
    const documentKeys: string[] = [];

    const selfItems = batch.items.filter(
      (item) => (item.employee?.visaImmigration?.length ?? 0) <= 1,
    );
    const dependantItems = batch.items.filter(
      (item) => (item.employee?.visaImmigration?.length ?? 0) > 1,
    );

    // =============================
    // RENEWAL LE GROUP (Single Document for all non-dependant employees)
    // =============================
    if (selfItems.length > 0) {
      const trData = selfItems.map((item, index) => {
        const e = item.employee!;
        const cedRaw = new Date(e.contractEndDate);
        cedRaw.setDate(cedRaw.getDate() - 1);
        const ced = buildDateParts(cedRaw);
        return {
          sl_no: index + 1,
          full_name: e.visaImmigration[0].passportFullName || "",
          designation: e.designation?.title || "",
          passport_no: e.visaImmigration[0].passportNumber || "",
          nationality: e.visaImmigration[0].passportNationality || "",
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        };
      });

      const templatePath = path.resolve(
        __dirname,
        "../templates/PCEC_LE_RENEWAL.docx",
      );

      const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
        id: issueDate.day,
        id_suffix: issueDate.suffix,
        id_my: issueDate.monthyear,
        req_no: batch.requestNo,
        tr: trData,
        ceo_sign: "<%%ceo_sign%>",
        ceo_name: "<%ceo_name%>",
      });

      const key = this.s3Service.generateEntityKey(
        "PCEC",
        encodeURIComponent(batch.requestNo),
        DOCUMENT_TYPES.RENEWAL_REQUEST_PCEC,
      );

      await this.s3Service.uploadFile({
        key,
        body: docxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      documentKeys.push(key);
    }

    // =============================
    // RENEWAL LE_DEPENDANT GROUP (One document per employee with dependants)
    // =============================
    for (const item of dependantItems) {
      const e = item.employee!;
      const cedRaw = new Date(e.contractEndDate);
      cedRaw.setDate(cedRaw.getDate() - 1);
      const ced = buildDateParts(cedRaw);

      const tr = [
        {
          sl_no: 1,
          full_name: e.visaImmigration[0].passportFullName || "",
          designation: e.designation?.title || "",
          passport_no: e.visaImmigration[0].passportNumber || "",
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        },
      ];

      const trd = e.visaImmigration
        .filter((v) => v.relationWithCandidate !== "SELF")
        .map((dep, index) => ({
          sl_no: index + 1,
          full_name: dep.passportFullName,
          passport_no: dep.passportNumber,
          relationship: dep.relationWithCandidate,
          ced: ced.day,
          ced_suffix: ced.suffix,
          ced_my: ced.monthyear,
        }));

      const templatePath = path.resolve(
        __dirname,
        "../templates/PCEC_LE_RENEWAL_DEPENDANT.docx",
      );

      const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
        id: issueDate.day,
        id_suffix: issueDate.suffix,
        id_my: issueDate.monthyear,
        req_no: batch.requestNo,
        tr,
        trd,
        ceo_sign: "<%%ceo_sign%>",
        ceo_name: "<%ceo_name%>",
      });

      const key = this.s3Service.generateEntityKey(
        "PCEC",
        encodeURIComponent(`${batch.requestNo}-${e.id}`),
        DOCUMENT_TYPES.RENEWAL_REQUEST_PCEC_DEPENDANT,
      );

      await this.s3Service.uploadFile({
        key,
        body: docxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      documentKeys.push(key);
    }

    await this.repository.updateBatchDocumentKeys(batchId, documentKeys);

    await this.appNotificationService.notifyRole(Role.CEO, {
      title: "PCEC Batch Ready for Signature",
      message: `PCEC Request ${batch.requestNo} has been generated and is ready for CEO signature.`,
      candidateId: batch.id,
      event: "PCEC_READY_FOR_CEO_SIGNATURE",
      redirectUrl: `/executive/pcec-batches`,
    });

    return { batchId, documentKeys };
  }

  async generatePcecBatchDocumentsRestamping(batchId: string) {
    const batch = await this.repository.getBatchWithEmployeesRestamping(batchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);

    if (batch.documentKeys?.length > 0) {
      throw new ErrorHandler("Documents have already been generated for this batch", 409);
    }

    if (batch.batchType !== "EMPLOYEE") {
      throw new ErrorHandler(
        "This endpoint only supports document generation for EMPLOYEE batches",
       400);
    }

    if (!batch.items?.length) {
      throw new ErrorHandler("No employees found in this batch", 404);
    }

    const trData = batch.items.map((item, _index) => {
      const e = item.employee!;
      const self = e.visaImmigration[0];
      const cedRaw = new Date(e.contractEndDate);
      cedRaw.setDate(cedRaw.getDate() - 1);
      const ced = buildDateParts(cedRaw);
      return {
        full_name: e.fullName,
        designation: e.designation?.title || "",
        new_passport_no: self?.passportNumber || "",
        old_passport_no: self?.previousPassports[0]?.passportNumber || "",
        // Break opportunity after each "/" so long RV numbers (CPC/00/00005/1299)
        // wrap after the last slash, as in the client's letter.
        rv_no: (self?.residenceVisaNumber || "").replace(/\//g, "/\u200B"),
        rv_issue_date: self?.residenceVisaIssuedDate
          ? `(${format(new Date(self.residenceVisaIssuedDate), "dd/MM/yyyy")})`
          : "",
        ced: ced.day,
        // Leading zero-width space keeps the global value capitalisation from
        // turning the superscript "th" into "Th" (client letter: 09th).
        ced_suffix: `\u200B${ced.suffix}`,
        ced_my: ced.monthyear,
      };
    });

    const templatePath = path.resolve(
      __dirname,
      "../templates/PCEC_LE_RESTAMPING.docx",
    );

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      letter_date: format(batch.createdAt, "dd.MM.yyyy"),
      tr: trData,
      ceo_sign: "<%%ceo_sign%>",
      ceo_name: "<%ceo_name%>",
    });

    const key = this.s3Service.generateEntityKey(
      "PCEC",
      encodeURIComponent(batch.requestNo),
      DOCUMENT_TYPES.RESTAMP_REQUEST_PCEC,
    );

    await this.s3Service.uploadFile({
      key,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await this.repository.updateBatchDocumentKeys(batchId, [key]);

    await this.appNotificationService.notifyRole(Role.CEO, {
      title: "PCEC Batch Ready for Signature",
      message: `PCEC Request ${batch.requestNo} has been generated and is ready for CEO signature.`,
      candidateId: batch.id,
      event: "PCEC_READY_FOR_CEO_SIGNATURE",
      redirectUrl: `/executive/pcec-batches`,
    });

    return { batchId, documentKeys: [key] };
  }

  /** Re-stamping batch: generate the new RV application for each employee. */
  async generateRestampRvApplications(batchId: string) {
    const batch = await this.repository.getPcecBatchById(batchId);
    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);
    if (batch.purpose !== "RESTAMPING" || batch.batchType !== "EMPLOYEE") {
      throw new ErrorHandler("RV applications can only be generated here for re-stamping batches", 400);
    }
    const results = await this.rvWorkOrderService.generateRestampRvApplications(
      await this.repository.findEmployeeIdsInBatch(batchId),
    );
    const failed = results.filter((r) => r.status === "failed");
    if (failed.length) {
      throw new ErrorHandler(
        `RV application could not be generated for ${failed.length} employee(s): ${failed.map((f) => f.error).join("; ")}`,
        500,
      );
    }
    return results;
  }

  /** True when every employee of a re-stamping batch has their new RV application. */
  private async hasRestampRvApplications(batchId: string): Promise<boolean> {
    const ids = await this.repository.findEmployeeIdsInBatch(batchId);
    if (ids.length === 0) return false;
    const files = await this.restampDocumentService.getEmployeeSubmissionFiles(ids);
    return ids.every((id) =>
      files.get(id)?.files.some((f) => f.label === SUBMISSION_LABELS.RV_APPLICATION),
    );
  }

  async generateVisaProcessContracts(batchId: string) {
    const batch = await this.repository.getBatchWithEmployeesContracts(batchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);
    if (batch.batchType !== "EMPLOYEE") {
      throw new ErrorHandler("This endpoint only supports EMPLOYEE batches", 400);
    }
    if (!batch.items?.length)
      throw new ErrorHandler("No employees found in this batch", 404);

    const templatePath = path.resolve(
      __dirname,
      "../templates/Contract_Letter.docx",
    );
    const limit = pLimit(5);

    await Promise.all(
      batch.items.map((item) =>
        limit(async () => {
          const e = item.employee!;

          const division = await prisma.divisions.findUnique({
            where: { productCode: e.divisionCode },
            select: { companyName: true },
          });

          const subDivision = e.subdivisionCode
            ? await prisma.subDivisions.findUnique({
              where: { lobCode: e.subdivisionCode },
              select: { shiftTime: true },
            })
            : null;

          let salutation = "Sir / Madam";
          if ((e.gender as string) === "MALE") salutation = "Sir";
          else if ((e.gender as string) === "FEMALE") salutation = "Madam";
          const issueDate = buildDateParts(new Date());
          const doc = buildDateParts(new Date(e.commencementDate));
          const cedRaw = new Date(e.contractEndDate);
          cedRaw.setDate(cedRaw.getDate() - 1);
          const doe = buildDateParts(cedRaw);

          const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
            id: issueDate.day,
            id_suffix: issueDate.suffix,
            id_my: issueDate.monthyear,
            name: capitalizeWords(e.fullName),
            residential_address_line_1: splitAddress(e.permanentAddress || ""),
            prefix: salutation,
            designation: e.designation?.title || "",
            position: e.designation?.title || "",
            main_division: division?.companyName || "",
            work_location: e.workLocation || "",
            contract_period_year: periodLabel(
              e.visaImmigration?.[0]?.previousResidenceVisas[0]?.expiryDate ??
              new Date(),
              e.contractEndDate ?? new Date(),
            ),
            doc: doc.day,
            doc_suffix: doc.suffix,
            doc_my: doc.monthyear,
            doe: doe.day,
            doe_suffix: doe.suffix,
            doe_my: doe.monthyear,
            salary: e.basicSalary ? formatSalary(e.basicSalary) : "",
            salary_in_words: e.basicSalary ? salaryInWords(e.basicSalary) : "",
            probation_period: probationLabel(Number(e.probationPeriod) || 0),
            working_hr: subDivision?.shiftTime?.length
              ? formatShift(subDivision.shiftTime)
              : [],
            sign: "<%%sign%>",
            sign_name: "<%sign_name%>",
            sign_deg: "<%sign_deg%>",
          });

          const key = this.s3Service.generateEntityKey(
            "employees",
            e.id,
            DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
          );

          await this.s3Service.uploadFile({
            key,
            body: docxBuffer,
            contentType:
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          });

          await this.employeeMasterDataRepository.addEmployeeDocument(e.id, {
            documentType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
            fileName: `${DOCUMENT_TYPES.VISA_PROCESS_CONTRACT}-${e.fullName}.pdf`,
            fileKey: key,
            mimeType:
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            contractEndDate: e.contractEndDate,
          });
        }),
      ),
    );

    return { batchId };
  }

  async approvePcecVisaProcessContracts(
    batchId: string,
    signatureBase64: string | null,
    approvedBy: { id: string; name: string },
    useProfileSignature = false,
  ) {
    let signatureBuffer: Buffer;

    if (useProfileSignature) {
      const profileBuffer = await this.userSignService.getUserSignBuffer(
        approvedBy.id,
      );
      if (!profileBuffer) {
        throw new ErrorHandler(
          "Please upload your signature in the Profile section first.",
         400);
      }
      signatureBuffer = profileBuffer;
    } else if (signatureBase64) {
      signatureBuffer = Buffer.from(signatureBase64, "base64");
      if (signatureBuffer.length === 0)
        throw new ErrorHandler("Invalid signature image (base64)", 400);
    } else {
      throw new ErrorHandler(
        "Signature is required (upload file or use profile signature)",
       400);
    }

    const batch = await this.repository.getBatchWithEmployeesForSigning(batchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);
    if (batch.batchType !== "EMPLOYEE")
      throw new ErrorHandler("Only EMPLOYEE batches are supported", 400);

    const uniqueId = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const signaturePath = path.resolve(
      __dirname,
      `temp_sr_vpc_sign_${uniqueId}.png`,
    );
    await fs.writeFile(signaturePath, signatureBuffer);

    const limiter = pLimit(1); // serialize signing on low-CPU servers
    let aborted = false;

    try {
      await Promise.all(
        batch.items.map((item) =>
          limiter(async () => {
            const employeeContractEnd = item.employee?.contractEndDate;
            const doc = item.employee?.documents?.find(
              (d) =>
                d.contractEndDate != null &&
                employeeContractEnd != null &&
                new Date(d.contractEndDate).getTime() ===
                new Date(employeeContractEnd).getTime(),
            );
            if (!doc?.fileKey) return;

            const { buffer: docxBuffer } = await this.s3Service.getFileByKey(
              doc.fileKey,
            );

            const isPdf =
              docxBuffer[0] === 0x25 &&
              docxBuffer[1] === 0x50 &&
              docxBuffer[2] === 0x44 &&
              docxBuffer[3] === 0x46;
            if (isPdf) return;

            if (aborted) return;

            const tempDocxPath = path.resolve(
              __dirname,
              `temp_vpc_${uniqueId}_${item.id}.docx`,
            );
            await fs.writeFile(tempDocxPath, docxBuffer);

            try {
              const pdfBuffer = await DocumentService.generatePdfWithSignature(
                tempDocxPath,
                { sign_name: approvedBy.name },
                { sign: signaturePath },
              );

              if (!pdfBuffer || pdfBuffer.length === 0) {
                throw new ErrorHandler("Error while signing visa process contract", 400);
              }

              if (aborted) return;

              await this.s3Service.uploadFile({
                key: doc.fileKey,
                body: pdfBuffer,
                contentType: "application/pdf",
              });

              await prisma.employeeDocument.updateMany({
                where: { id: doc.id },
                data: { isApproved: true, approvedBy: approvedBy.id },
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
    } finally {
      if (await fileExists(signaturePath)) {
        await fs.unlink(signaturePath);
      }
    }

    return { batchId };
  }

  async generateRecommendationLetters(batchId: string) {
    const batch = await this.repository.getBatchWithEmployeesForRecommendation(batchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);
    if (batch.batchType !== "EMPLOYEE") {
      throw new ErrorHandler("This endpoint only supports EMPLOYEE batches", 400);
    }
    if (!batch.items?.length)
      throw new ErrorHandler("No employees found in this batch", 404);

    const isRestamping = batch.purpose === "RESTAMPING";
    const templatePath = path.resolve(
      __dirname,
      isRestamping
        ? "../templates/Recommendation_Letter_LE.docx"
        : "../templates/Recommendation_Letter_ERV.docx",
    );
    const limit = pLimit(5);

    const formatDateLocal = (date: Date | null | undefined) => {
      if (!date) return "";
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      return `${day}/${month}/${d.getFullYear()}`;
    };

    await Promise.all(
      batch.items.map((item) =>
        limit(async () => {
          const e = item.employee!;

          const contractEndDateRaw = new Date(e.contractEndDate);
          contractEndDateRaw.setDate(contractEndDateRaw.getDate() - 1);
          const ced = buildDateParts(contractEndDateRaw);

          const allPeople = [
            { name: e.fullName, passport: e.nicOrPassport },
            ...e.visaImmigration
              .filter((d) => d.relationWithCandidate !== "SELF")
              .map((d) => ({ name: d.passportFullName ?? "", passport: d.passportNumber ?? "" })),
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

          const selfVi = e.visaImmigration.find((v) => v.relationWithCandidate === "SELF");
          const employmentVisaReferences = Array.isArray(selfVi?.employmentVisaReferences)
            ? (selfVi.employmentVisaReferences as Array<{
              countryOfEmployment?: string;
              visaReferenceNumber?: string;
            }>)
            : [];
          const visaRefFields: Record<string, string> = {};
          for (let i = 1; i <= 3; i++) {
            const ref = employmentVisaReferences[i - 1];
            visaRefFields[`country_${i}`] = ref?.countryOfEmployment ?? "";
            visaRefFields[`v_ref_no_${i}`] = ref?.visaReferenceNumber ?? "";
          }

          const employeeWithNextRequestNo =
            await this.employeeMasterDataRepository.updateEmployeeRequestNo(e.id);

          const pdfBuffer = await DocumentService.generatePdf(templatePath, {
            request_number: employeeWithNextRequestNo.requestNumber ?? "12000",
            ced: ced.day,
            ced_suffix: ced.suffix,
            ced_my: ced.monthyear,
            applicant_name: e.fullName,
            passport_no: e.nicOrPassport,
            dob: formatDateLocal(e.dateOfBirth),
            nationality: e.nationality,
            gender: toTitleCase(e.gender ?? ""),
            mobile: e.contactNumber || "",
            email: e.email || "",
            ...leTableData,
            ...visaRefFields,
          });

          const key = this.s3Service.generateEntityKey(
            "employees",
            e.id,
            DOCUMENT_TYPES.RECOMMENDATION_LETTER,
          );

          await this.s3Service.uploadFile({
            key,
            body: pdfBuffer,
            contentType: "application/pdf",
          });

          await this.employeeMasterDataRepository.addEmployeeDocument(e.id, {
            documentType: DOCUMENT_TYPES.RECOMMENDATION_LETTER,
            fileName: `${DOCUMENT_TYPES.RECOMMENDATION_LETTER}-${e.fullName}.pdf`,
            fileKey: key,
            mimeType: "application/pdf",
            contractEndDate: e.contractEndDate,
          });
        }),
      ),
    );

    return { batchId, success: true };
  }

  async getPcecBatchEmployees(
    pcecBatchId: string,
    page: number,
    limit: number,
    search?: string,
    filterNoCoverLetter = false,
  ) {
    const { items, totalCount } = await this.repository.getPcecBatchEmployees(
      pcecBatchId,
      page,
      limit,
      search,
      filterNoCoverLetter,
    );

    const employees = items.map((item) => {
      const batchCreatedAt = (item as any).pcecBatch?.createdAt as Date | undefined;
      const { documents, ...employeeRest } = item.employee as any;
      const docs: Array<{ documentType: string; fileKey: string; contractEndDate?: string | null; uploadedAt?: Date | string | null }> = documents ?? [];
      const coverLetterDocs = docs.filter(
        d =>
          d.documentType === DOCUMENT_TYPES.PCEC_COVER_LETTER &&
          d.uploadedAt &&
          batchCreatedAt &&
          new Date(d.uploadedAt).getTime() >= new Date(batchCreatedAt).getTime(),
      );
      const visaContractDoc = docs.find(
        d =>
          d.documentType === DOCUMENT_TYPES.VISA_PROCESS_CONTRACT &&
          d.contractEndDate &&
          employeeRest.contractEndDate &&
          new Date(d.contractEndDate).getTime() === new Date(employeeRest.contractEndDate).getTime(),
      ) ?? null;
      return {
        pcecRequestItemId: item.id,
        ...employeeRest,
        hasCoverLetter: filterNoCoverLetter ? false : coverLetterDocs.length > 0,
        visaProcessContractFileKey: visaContractDoc?.fileKey ?? null,
        hasVisaProcessContract: !!visaContractDoc,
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

  async uploadCoverLetterForEmployee(
    employeeId: string,
    file: Express.Multer.File,
  ) {
    const fileBuffer = await fs.readFile(file.path);

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: { contractEndDate: true },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      employeeId,
      DOCUMENT_TYPES.PCEC_COVER_LETTER,
    );
    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    await fs.unlink(file.path);

    await prisma.employeeDocument.create({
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

    return { success: true };
  }

  async approvePcecBatch(
    pcecBatchId: string,
    ceoSignatureBase64: string | null,
    approvedBy: { id: string; name: string },
    useProfileSignature = false,
  ) {
    const batch = await this.repository.getPcecBatchById(pcecBatchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);
    if (batch.status !== "OPEN")
      throw new ErrorHandler("Only OPEN batches can be approved", 400);

    // =============================
    // Resolve Signature
    // =============================
    let signatureBuffer: Buffer;

    if (useProfileSignature) {
      const profileBuffer = await this.userSignService.getUserSignBuffer(
        approvedBy.id,
      );
      if (!profileBuffer) {
        throw new ErrorHandler(
          "Please upload your signature in the Profile section first.",
         400);
      }
      signatureBuffer = profileBuffer;
    } else if (ceoSignatureBase64) {
      signatureBuffer = Buffer.from(ceoSignatureBase64, "base64");
    } else {
      throw new ErrorHandler("CEO signature is required", 400);
    }

    const uniqueId = `${Date.now()}_${Math.random().toString(36).substring(2)}`;

    const signaturePath = path.resolve(
      __dirname,
      `temp_ceo_sign_${uniqueId}.png`,
    );

    await fs.writeFile(signaturePath, signatureBuffer);

    const limit = pLimit(1); // serialize CEO signing on low-CPU servers
    const tempFiles: string[] = [];
    let aborted = false;

    try {
      await Promise.all(
        batch.documentKeys.map((key, index) =>
          limit(async () => {
            // 1. Download docx from S3
            const { buffer } = await this.s3Service.getFileByKey(key);

            // If the file is already a signed PDF (ghost upload from a previous partial run), skip it
            const isPdf =
              buffer[0] === 0x25 &&
              buffer[1] === 0x50 &&
              buffer[2] === 0x44 &&
              buffer[3] === 0x46; // %PDF
            if (isPdf) {
              console.log(
                `Document already a PDF, skipping | Key: ${key} | Index: ${index}`,
              );
              return;
            }

            const tempDocxPath = path.resolve(
              __dirname,
              `temp_pcec_${uniqueId}_${index}.docx`,
            );

            await fs.writeFile(tempDocxPath, buffer);
            tempFiles.push(tempDocxPath);

            try {
              // 2. Generate signed PDF
              let pdfBuffer = await DocumentService.generatePdfWithSignature(
                tempDocxPath,
                { ceo_name: approvedBy.name },
                { ceo_sign: signaturePath },
              );
              if (!pdfBuffer || pdfBuffer.length === 0) {
                throw new ErrorHandler("Error while signing document", 400);
              }

              // Re-stamp request letter: attach each employee's new and old
              // passport bio pages, as in the client's letter format.
              if (batch.purpose === "RESTAMPING") {
                pdfBuffer = await this.restampDocumentService.appendPassportPages(
                  pdfBuffer,
                  batch.items
                    .map((i) => i.employeeId)
                    .filter((id): id is string => Boolean(id)),
                );
              }

              // Abort flag: if another document failed, skip upload to prevent ghost writes
              if (aborted) return;

              // 3. Upload back as PDF (same key)
              await this.s3Service.uploadFile({
                key,
                body: pdfBuffer,
                contentType: "application/pdf",
              });
            } catch (err) {
              aborted = true;
              throw err;
            }
          }),
        ),
      );

      // =============================
      // Final DB Update
      // =============================
      await this.repository.approvePcecBatch(pcecBatchId);

      await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "PCEC Batches Generated Successfully",
        message: `PCEC batches have been generated and are ready for Visa Team Head processing.Request Number: ${batch.requestNo || "N/A"
          }. Please review and proceed with visa processing.`,
        candidateId: pcecBatchId,
        event: "PCEC_BATCHES_GENERATED",
        redirectUrl: `/visa/team-head/pcec/${pcecBatchId}`,
      });

      return {
        success: true,
        message: "PCEC batch approved successfully",
        batchId: pcecBatchId,
      };
    } finally {
      // =============================
      // Cleanup (Always Runs)
      // =============================
      if (await fileExists(signaturePath)) {
        await fs.unlink(signaturePath);
      }

      await Promise.all(
        tempFiles.map(async (file) => {
          if (await fileExists(file)) {
            await fs.unlink(file);
          }
        }),
      );
    }
  }

  // Approves batches one at a time (signing is CPU-heavy); a failure on one
  // batch does not stop the rest.
  async bulkApprovePcecBatches(
    pcecBatchIds: string[],
    ceoSignatureBase64: string | null,
    approvedBy: { id: string; name: string },
    useProfileSignature = false,
  ) {
    const approved: string[] = [];
    const failed: { batchId: string; message: string }[] = [];

    for (const batchId of pcecBatchIds) {
      try {
        await this.approvePcecBatch(
          batchId,
          ceoSignatureBase64,
          approvedBy,
          useProfileSignature,
        );
        approved.push(batchId);
      } catch (err) {
        failed.push({
          batchId,
          message: err instanceof Error ? err.message : "Approval failed",
        });
      }
    }

    return { approved, failed };
  }

  async findOrCreateEmployeePcecBatch(
    tx: any,
    params: { purpose: "RENEWAL" | "RESTAMPING"; divisionId: string; subDivisionId?: string | null },
  ) {
    return this.repository.findOrCreateEmployeePcecBatch(tx, params);
  }

  async addEmployeeToPcecBatch(tx: any, pcecBatchId: string, employeeId: string) {
    return this.repository.addEmployeeToPcecBatch(tx, pcecBatchId, employeeId);
  }
}
