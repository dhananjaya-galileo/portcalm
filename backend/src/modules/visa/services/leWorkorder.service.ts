import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import archiver from "archiver";
import { PassThrough, Readable } from "stream";
import { LeWorkOrderRepository } from "../repository/leWorkorder.repository";
import type { LeBatchesFilter } from "../repository/leWorkorder.repository";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { S3Service } from "../../../services/s3.service";
import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { DocumentService } from "../../templateEngine/services/document.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HcuWorkOrderService } from "./hcuWorkorder.service";
import { DivisionService } from "../../onboarding/services/division.service";
import { DepartmentService } from "../../onboarding/services/department.service";
import { Role } from "../../../config/roles";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import {
  buildDateParts,
  formatSalary,
  formatShift,
  periodLabel,
  probationLabel,
  salaryInWords,
} from "../../../utils/date";
import { UserSignService } from "../../user/services/userSign.service";
import { toWords } from "number-to-words";
import {
  CandidateScope,
  LeBatchType,
  LeBatchPurpose,
  PettyCashRemarkType,
  PettyCashStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { ENV } from "../../../config/env";
import { capitalizeWords, splitAddress } from "../../../utils/stringFormat.util";
import { formatAddress } from "../../../utils/address.util";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { ConfigRepository } from "../../config/repository/config.repository";
import pLimit from "p-limit";
import { RestampDocumentService } from "./restampDocument.service";
import { randomUUID } from "crypto";

export class LeWorkOrderService {
  private repository = new LeWorkOrderRepository();
  private restampDocumentService = new RestampDocumentService();
  private s3Service = new S3Service();
  private candidateRepository = new CandidateRepository();
  private hcuWorkOrderService = new HcuWorkOrderService();
  private divisionService = new DivisionService();
  private departmentService = new DepartmentService();
  private appNotificationService = new AppNotificationService();
  private userSignService = new UserSignService();
  private divisionsRepository = new DivisionsRepository();
  private userRepository = new UserRepository();
  private configRepository = new ConfigRepository();

  private async generateBatchNo(tx: any = prisma) {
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

    return `PCBPO/VP/${monthName}/${seqStr}`;
  }

  async addCandidateToDailyWorkOrder(input: {
    divisionId: string;
    subDivisionId: string;
    candidateId: string;
    entryType?: string | null;
    purpose?: LeBatchPurpose;
    createdBy?: string;
    description?: string;
  }) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const maxBatchSize = await this.configRepository.getBatchEntryLimit();

    let entryType = input.entryType;
    let nationality: string | null = null;
    const candidate = await this.candidateRepository.findById(input.candidateId);
    if (!entryType && candidate) {
      entryType = candidate.entryType;
    }
    if (candidate?.nationality) {
      nationality = candidate.nationality;
    }

    // Determine scope: POEA candidates get their own batch
    const candidateScope =
      entryType === "POEA"
        ? CandidateScope.POEA_ONLY
        : CandidateScope.ALL_NON_POEA;

    // STEP 1: Find or create OPEN work order for this division + subdivision
    let workOrder = await this.repository.findOpenWorkOrder(input.divisionId, input.subDivisionId);

    if (!workOrder) {
      workOrder = await this.repository.createWorkOrder({
        divisionId: input.divisionId,
        subDivisionId: input.subDivisionId,
        date: today,
      });
    }

    const purpose = input.purpose ?? LeBatchPurpose.ONBOARDING;

    // STEP 2 & 3: Find-or-create the OPEN batch and add the candidate to it, all under
    // a lock keyed to this division+subdivision+scope+purpose+day (+nationality for entry visas)
    // so concurrent callers (bulk approvals, reapply, restamping) can't race and each mint their own batch.
    const nationalityKey = entryType === "ENTRY_VISA" && nationality ? `:${nationality.toUpperCase()}` : "";
    const lockKey = `le-batch:${input.divisionId}:${input.subDivisionId}:${candidateScope}:${LeBatchType.CANDIDATE}:${purpose}:${today.toISOString().slice(0, 10)}${nationalityKey}`;

    const { batchId, batchItemId } = await this.repository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.repository.findOpenBatchForSubDivision(
        input.divisionId,
        candidateScope,
        LeBatchType.CANDIDATE,
        purpose,
        input.subDivisionId,
        tx,
        maxBatchSize,
        entryType === "ENTRY_VISA" ? nationality : null,
      );

      if (!batch || batch._count.items >= maxBatchSize) {
        const batchNo = await this.generateBatchNo(tx);
        batch = {
          ...(await this.repository.createBatch(
            {
              divisionId: input.divisionId,
              subDivisionId: input.subDivisionId,
              leWorkOrderId: workOrder!.id,
              batchNo,
              batchDate: today,
              createdBy: input.createdBy || "system",
              candidateScope,
              purpose,
            },
            tx,
          )),
          _count: { items: 0 },
        };
      }

      const batchItem = await this.repository.addCandidateToBatch(
        {
          batchId: batch.id,
          candidateId: input.candidateId,
          amount: 56,
          glCode: "5250610027044",
        },
        tx,
      );

      return { batchId: batch.id, batchItemId: batchItem.id };
    });

    return {
      workOrderId: workOrder.id,
      batchId,
      batchItemId,
    };
  }

  async addEmployeeToDependantBatch(input: {
    employeeId: string;
    divisionCode: string;
    subdivisionCode?: string | null;
    createdBy: string;
  }) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const division = await prisma.divisions.findUnique({ where: { productCode: input.divisionCode } });
    if (!division) throw new ErrorHandler(`Division not found: ${input.divisionCode}`, 500);

    const subDivision = input.subdivisionCode
      ? await prisma.subDivisions.findUnique({ where: { lobCode: input.subdivisionCode } })
      : null;

    const divisionId = division.id;
    const subDivisionId = subDivision?.id;

    let workOrder = await this.repository.findOpenWorkOrder(divisionId, subDivisionId ?? null);
    if (!workOrder) {
      workOrder = await this.repository.createWorkOrder({
        divisionId,
        subDivisionId: subDivisionId ?? null,
        date: today,
      });
    }

    const maxBatchSize = await this.configRepository.getBatchEntryLimit();
    const lockKey = `le-batch:${divisionId}:${subDivisionId}:${CandidateScope.ALL_NON_POEA}:${LeBatchType.DEPENDANT}:${LeBatchPurpose.ONBOARDING}:${today.toISOString().slice(0, 10)}`;

    return this.repository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.repository.findOpenBatchForSubDivision(
        divisionId,
        CandidateScope.ALL_NON_POEA,
        LeBatchType.DEPENDANT,
        LeBatchPurpose.ONBOARDING,
        subDivisionId,
        tx,
        maxBatchSize,
      );

      if (!batch || batch._count.items >= maxBatchSize) {
        const batchNo = await this.generateBatchNo(tx);
        batch = {
          ...(await this.repository.createBatch(
            {
              divisionId,
              subDivisionId: subDivisionId ?? undefined,
              leWorkOrderId: workOrder!.id,
              batchNo,
              batchDate: today,
              createdBy: input.createdBy,
              candidateScope: CandidateScope.ALL_NON_POEA,
              batchType: LeBatchType.DEPENDANT,
              purpose: LeBatchPurpose.ONBOARDING,
            },
            tx,
          )),
          _count: { items: 0 },
        };
      }

      return this.repository.addEmployeeToBatch(
        {
          batchId: batch.id,
          employeeId: input.employeeId,
          amount: 56,
          glCode: "5250610027044",
        },
        tx,
      );
    });
  }

  async closeDailyWorkOrder(divisionId: string, subDivisionId: string) {
    const workOrder = await this.repository.findOpenWorkOrder(divisionId, subDivisionId);

    if (!workOrder) {
      throw new ErrorHandler("No open workorder found for today", 404);
    }

    return this.repository.closeWorkOrder(workOrder.id);
  }

  async getBatches(params?: LeBatchesFilter) {
    return this.repository.getBatches(params);
  }

  async getLeBatchDocumentUrls(batchId: string) {
    const batch = await prisma.leBatch.findUnique({
      where: { id: batchId },
      select: { id: true, jobOrderKey: true, isJobOrderSigned: true, visaGuaranteeLetterKey: true, isVisaGuaranteeSigned: true },
    });

    if (!batch) throw new ErrorHandler("LE Batch not found", 404);

    const [jobOrderUrl, visaGuaranteeUrl] = await Promise.all([
      batch.jobOrderKey
        ? this.s3Service.getSignedDownloadUrl(batch.jobOrderKey)
        : null,
      batch.visaGuaranteeLetterKey
        ? this.s3Service.getSignedDownloadUrl(batch.visaGuaranteeLetterKey)
        : null,
    ]);

    return {
      jobOrderUrl,
      visaGuaranteeUrl,
      isJobOrderSigned: batch.isJobOrderSigned,
      isVisaGuaranteeSigned: batch.isVisaGuaranteeSigned,
    };
  }

  async getCandidatesFromAllOpenBatches(
    page: number,
    limit: number,
    search?: string,
    entryTypeFilter?: string,
  ) {
    const { items, totalCount } =
      await this.repository.getCandidatesFromAllOpenBatches(
        page,
        limit,
        search,
        entryTypeFilter,
      );

    const candidates = items.map((item) => ({
      leBatchItemId: item.id,
      amount: item.amount,
      glCode: item.glCode,
      ...item.candidate,
    }));

    return {
      candidates,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getLeBatchCandidates(
    batchId: string,
    page: number,
    limit: number,
    search?: string,
    entryTypeFilter?: string,
  ) {
    const [batch, { items, totalCount }] = await Promise.all([
      prisma.leBatch.findUnique({
        where: { id: batchId },
        select: { id: true, batchType: true, purpose: true },
      }),
      this.repository.getLeBatchCandidates(
        batchId,
        page,
        limit,
        search,
        entryTypeFilter,
      ),
    ]);

    const isCandidateOnboarding =
      batch?.batchType === LeBatchType.CANDIDATE &&
      (batch?.purpose === LeBatchPurpose.ONBOARDING || batch?.purpose === LeBatchPurpose.LE_REAPPLY);

    let formStatusMap = new Map<string, string>();

    if (isCandidateOnboarding) {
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
      const { documents, ...candidateFields } = (item.candidate as any) || {};
      const candidateId = item.candidateId || item.candidate?.id;
      const onboardingFormStatus =
        isCandidateOnboarding && candidateId
          ? formStatusMap.get(candidateId) ?? null
          : null;
      const pettyCashRemarkType = isCandidateOnboarding
        ? item.pettyCashRemarkType ?? null
        : null;

      return {
        leBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        pettyCashRemarkType,
        pettycashRemark: pettyCashRemarkType,
        onboardingFormStatus,
        ...candidateFields,
        poeaApprovedDocUploaded: Array.isArray(documents) && documents.length > 0,
      };
    });

    return {
      candidates,
      batchType: batch?.batchType,
      purpose: batch?.purpose,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getLeBatchDependants(batchId: string, page: number, limit: number, search?: string) {
    const { items, totalCount } = await this.repository.getLeBatchDependants(batchId, page, limit, search);
    const dependants = items.map((item) => ({
      id: item.id,
      passportFullName: item.passportFullName,
      passportNumber: item.passportNumber,
      passportNationality: item.passportNationality,
      relationWithCandidate: item.relationWithCandidate,
      gender: item.gender,
      dateOfBirth: item.dateOfBirth,
      departureCountry: item.departureCountry,
      employee: item.employee,
    }));
    return { dependants, totalCount, page, limit, totalPages: Math.ceil(totalCount / limit) };
  }

  async getLeBatchInfo() {
    return this.repository.getLeBatchInfo();
  }

  async generateJobOrderLetter(batchId: string) {
    const batch = await this.repository.getLeBatchWithItems(batchId);

    if (!batch) {
      throw new ErrorHandler("LE Batch not found", 404);
    }

    if (batch.candidateScope !== CandidateScope.POEA_ONLY) {
      throw new ErrorHandler("Job Order letter is only for POEA batches", 400);
    }

    const templatePath = path.resolve(
      __dirname,
      "../templates/Job_Order.docx",
    );

    const issueDate = buildDateParts(new Date());

    const trData = batch.items.map((item, index) => ({
      sl_no: index + 1,
      position: item.candidate!.designation?.title ?? "",
      gender: item.candidate!.gender ?? "",
      salary: item.candidate!.basicSalary ?? "",
    }));

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      tr: trData,
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
    });

    const s3Key = this.s3Service.generateEntityKey(
      "le-batch",
      batchId,
      DOCUMENT_TYPES.JOB_ORDER_POEA,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await this.repository.updateJobOrderKey(batchId, s3Key);

    return { batchId, fileKey: s3Key };
  }

  async generateVisaGuaranteeLetter(batchId: string) {
    const batch = await this.repository.getLeBatchWithItems(batchId);

    if (!batch) {
      throw new ErrorHandler("LE Batch not found", 404);
    }

    if (batch.candidateScope !== CandidateScope.POEA_ONLY) {
      throw new ErrorHandler("Visa Guarantee letter is only for POEA batches", 400);
    }

    const templatePath = path.resolve(
      __dirname,
      "../templates/Visa_Gurantee_Letter.docx",
    );

    const issueDate = buildDateParts(new Date());

    const trData = batch.items.map((item, index) => ({
      sl_no: index + 1,
      full_name: item.candidate!.fullName ?? "",
      passport_no: item.candidate!.nicOrPassport ?? "",
    }));

    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      tr: trData,
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
    });

    const s3Key = this.s3Service.generateEntityKey(
      "le-batch",
      batchId,
      DOCUMENT_TYPES.VISA_GUARANTEE_POEA,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await this.repository.updateVisaGuaranteeLetterKey(batchId, s3Key);

    return { batchId, fileKey: s3Key };
  }

  private async resolveSignaturePath(
    signatureFile: Express.Multer.File | undefined,
    userId: string,
  ): Promise<string> {
    if (signatureFile) {
      return signatureFile.path;
    }
    const profileSignBuffer = await this.userSignService.getUserSignBuffer(userId);
    if (!profileSignBuffer) {
      throw new ErrorHandler(
        "Please upload your signature in the Profile section first.",
        400,
      );
    }
    const tempPath = path.resolve(__dirname, `temp_sm_sign_${randomUUID()}.png`);
    fs.writeFileSync(tempPath, profileSignBuffer);
    return tempPath;
  }

  async signVisaProcessContracts(
    batchId: string,
    signatureFile: Express.Multer.File | undefined,
    approvedBy: { id: string; name: string; role?: string },
  ) {
    const batch = await prisma.leBatch.findUnique({
      where: { id: batchId },
      select: { id: true, purpose: true },
    });
    if (!batch) throw new ErrorHandler("LE Batch not found", 404);
    if (batch.purpose !== LeBatchPurpose.LE_REAPPLY) {
      throw new ErrorHandler("This action is only available for LE Reapply batches", 400);
    }

    const docs = await this.repository.getVisaProcessContractDocsForSigning(batchId);
    if (docs.length === 0) {
      throw new ErrorHandler("No generated visa process contracts found to sign (must be generated within 30 days)", 400);
    }

    const batchData = await this.repository.getLeBatchForDocGeneration(batchId);
    if (!batchData) throw new ErrorHandler("LE Batch not found", 404);

    const signatureTempPath = await this.resolveSignaturePath(signatureFile, approvedBy.id);
    const ownedPath = !signatureFile;

    const templatePath = path.resolve(__dirname, "../templates/Contract_Letter.docx");
    const docMap = new Map(docs.filter((d) => d.candidate).map((d) => [d.candidate!.id, d]));
    const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approvedBy.id);

    try {
      const limit = pLimit(3);
      let signed = 0;

      await Promise.all(
        batchData.items
          .filter((item) => item.candidate && docMap.has(item.candidate.id))
          .map((item) =>
            limit(async () => {
              const c = item.candidate!;
              const doc = docMap.get(c.id)!;

              const division = await prisma.divisions.findUnique({
                where: { productCode: c.divisionCode },
                select: { companyName: true },
              });
              const subDivision = c.subdivisionCode
                ? await prisma.subDivisions.findUnique({
                  where: { lobCode: c.subdivisionCode },
                  select: { shiftTime: true },
                })
                : null;

              let prefix = "Sir / Madam";
              if ((c.gender as string) === "MALE") prefix = "Sir";
              else if ((c.gender as string) === "FEMALE") prefix = "Madam";

              const issueDate = buildDateParts(new Date());
              const docDate = buildDateParts(new Date(c.commencementDate));
              const doeRaw = new Date(c.contractEndDate);
              doeRaw.setDate(doeRaw.getDate() - 1);
              const doe = buildDateParts(doeRaw);

              const signedPdfBuffer = await DocumentService.generatePdfWithSignature(
                templatePath,
                {
                  id: issueDate.day,
                  id_suffix: issueDate.suffix,
                  id_my: issueDate.monthyear,
                  name: capitalizeWords(c.fullName),
                  residential_address_line_1: splitAddress(c.permanentAddress || ""),
                  residential_address_line_2: "",
                  prefix,
                  position: c.designation?.title || "",
                  main_division: division?.companyName || "",
                  work_location: c.workLocation || "",
                  doc: docDate.day,
                  doc_suffix: docDate.suffix,
                  doc_my: docDate.monthyear,
                  doe: doe.day,
                  doe_suffix: doe.suffix,
                  doe_my: doe.monthyear,
                  contract_period_year: periodLabel(c.commencementDate, c.contractEndDate),
                  probation_period: probationLabel(Number(c.probationPeriod) || 0),
                  salary: c.basicSalary ? formatSalary(c.basicSalary) : "",
                  salary_in_words: c.basicSalary ? salaryInWords(c.basicSalary) : "",
                  working_hr: subDivision?.shiftTime?.length ? formatShift(subDivision.shiftTime) : [],
                  sign: signatureTempPath,
                  sign_name: approvedBy.name,
                  sign_deg: approverRoleDisplayName || approvedBy.role || "",
                },
                { sign: signatureTempPath },
              );

              const deptName = c.designation?.department?.name;
              const jdPath = deptName
                ? path.resolve(__dirname, `../templates/jds/${deptName}.docx`)
                : null;
              const finalBuffer =
                jdPath && fs.existsSync(jdPath)
                  ? await DocumentService.generatePdfWithJD(signedPdfBuffer, jdPath)
                  : signedPdfBuffer;

              await this.s3Service.uploadFile({
                key: doc.fileKey,
                body: finalBuffer,
                contentType: "application/pdf",
              });

              await this.repository.markVisaProcessContractSigned(doc.id, approvedBy.id);
              signed++;
            }),
          ),
      );

      return { signed };
    } finally {
      if (ownedPath && fs.existsSync(signatureTempPath)) fs.unlinkSync(signatureTempPath);
    }
  }

  async signVisaGuaranteeLetter(
    batchId: string,
    signatureFile: Express.Multer.File | undefined,
    approvedBy: { id: string; name: string },
  ) {
    const batch = await prisma.leBatch.findUnique({
      where: { id: batchId },
      select: { id: true, visaGuaranteeLetterKey: true, isVisaGuaranteeSigned: true },
    });

    if (!batch) throw new ErrorHandler("LE Batch not found", 404);
    if (!batch.visaGuaranteeLetterKey) throw new ErrorHandler("Visa Guarantee letter has not been generated yet", 400);
    if (batch.isVisaGuaranteeSigned) throw new ErrorHandler("Visa Guarantee letter is already signed", 400);

    const signatureTempPath = await this.resolveSignaturePath(signatureFile, approvedBy.id);
    const ownedPath = !signatureFile; // we created it, so we must clean it up

    try {
      const { buffer: docxBuffer } = await this.s3Service.getFileByKey(batch.visaGuaranteeLetterKey);

      const tempDocxPath = path.resolve(__dirname, `temp_vg_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, docxBuffer);

      try {
        const signedPdfBuffer = await DocumentService.generatePdfWithSignature(
          tempDocxPath,
          { sm_name: approvedBy.name },
          { sm_sign: signatureTempPath },
        );

        await this.s3Service.uploadFile({
          key: batch.visaGuaranteeLetterKey,
          body: signedPdfBuffer,
          contentType: "application/pdf",
        });
      } finally {
        if (fs.existsSync(tempDocxPath)) fs.unlinkSync(tempDocxPath);
      }

      await this.repository.markVisaGuaranteeSigned(batchId);
      return { batchId, signed: true };
    } finally {
      if (ownedPath && fs.existsSync(signatureTempPath)) fs.unlinkSync(signatureTempPath);
    }
  }

  async signJobOrderLetter(
    batchId: string,
    signatureFile: Express.Multer.File | undefined,
    approvedBy: { id: string; name: string },
  ) {
    const batch = await prisma.leBatch.findUnique({
      where: { id: batchId },
      select: { id: true, jobOrderKey: true, isJobOrderSigned: true },
    });

    if (!batch) throw new ErrorHandler("LE Batch not found", 404);
    if (!batch.jobOrderKey) throw new ErrorHandler("Job Order letter has not been generated yet", 400);
    if (batch.isJobOrderSigned) throw new ErrorHandler("Job Order letter is already signed", 400);

    const signatureTempPath = await this.resolveSignaturePath(signatureFile, approvedBy.id);
    const ownedPath = !signatureFile;

    try {
      const { buffer: docxBuffer } = await this.s3Service.getFileByKey(batch.jobOrderKey);

      const tempDocxPath = path.resolve(__dirname, `temp_jo_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, docxBuffer);

      try {
        const signedPdfBuffer = await DocumentService.generatePdfWithSignature(
          tempDocxPath,
          { sm_name: approvedBy.name },
          { sm_sign: signatureTempPath },
        );

        await this.s3Service.uploadFile({
          key: batch.jobOrderKey,
          body: signedPdfBuffer,
          contentType: "application/pdf",
        });
      } finally {
        if (fs.existsSync(tempDocxPath)) fs.unlinkSync(tempDocxPath);
      }

      await this.repository.markJobOrderSigned(batchId);
      return { batchId, signed: true };
    } finally {
      if (ownedPath && fs.existsSync(signatureTempPath)) fs.unlinkSync(signatureTempPath);
    }
  }

  async uploadPoeaApprovedDoc(
    batchId: string,
    candidateId: string,
    file: Express.Multer.File,
    clearanceDate?: string,
  ) {
    const batch = await prisma.leBatch.findUnique({
      where: { id: batchId },
      select: { id: true, candidateScope: true, isVisaGuaranteeSigned: true, isJobOrderSigned: true },
    });
    if (!batch) throw new ErrorHandler("LE Batch not found", 404);
    if (batch.candidateScope !== "POEA_ONLY")
      throw new ErrorHandler("This action is only allowed for POEA batches", 400);
    if (!batch.isVisaGuaranteeSigned || !batch.isJobOrderSigned)
      throw new ErrorHandler("Both visa guarantee and job order must be signed before uploading POEA approved document", 400);

    const candidate = await prisma.candidate.findUnique({ where: { id: candidateId, isDeleted: false }, select: { id: true } });
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const s3Key = this.s3Service.generateEntityKey(
      "candidate",
      candidateId,
      DOCUMENT_TYPES.POEA_APPROVED_DOC,
    );

    const fileBuffer = fs.readFileSync(file.path);
    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);

    await prisma.candidateDocument.upsert({
      where: { fileKey: s3Key },
      update: {
        fileName: file.originalname,
        fileSize: file.size,
        mimeType: file.mimetype,
        isApproved: true,
        approvedAt: new Date(),
      },
      create: {
        candidateId,
        documentType: DOCUMENT_TYPES.POEA_APPROVED_DOC,
        fileName: file.originalname,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
        isApproved: true,
        approvedAt: new Date(),
      },
    });

    if (clearanceDate) {
      await prisma.candidate.update({
        where: { id: candidateId },
        data: { poeaClearanceDate: new Date(clearanceDate) },
      });
    }

    return { candidateId, uploaded: true, s3Key };
  }

  async generateInvitationLetter(candidateId: string) {
    

    const templatePath = path.resolve(
      __dirname,
      "../templates/Invitation_Letter.docx",
    );

    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      include: {
        designation: true,
        documents: {
          where: {
            documentType: { in: [DOCUMENT_TYPES.LE_COVER_LETTER, DOCUMENT_TYPES.POEA_APPROVED_DOC] },
            visaImmigrationId: null,
          },
          select: { documentType: true, uploadedAt: true },
        },
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          include: {
            documents: {
              where: { documentType: DOCUMENT_TYPES.LE_COVER_LETTER },
              select: { documentType: true, uploadedAt: true },
            },
          },
        },
      },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    // ── Validate LE cover letter for candidate and all dependants ──────────
    const leReapplyDate = candidate.leReapplyDate;

    const hasDocAfterReapply = (
      docs: { documentType: string; uploadedAt: Date | null }[],
      docType: string,
      reapplyDate: Date | null | undefined,
    ): boolean => {
      const typed = docs.filter((d) => d.documentType === docType);
      if (typed.length === 0) return false;
      if (!reapplyDate) return true;
      const latest = typed.reduce((a, b) =>
        (a.uploadedAt?.getTime() ?? 0) >= (b.uploadedAt?.getTime() ?? 0) ? a : b,
      );
      return latest.uploadedAt != null && latest.uploadedAt >= reapplyDate;
    };

    const candidateHasCoverLetter = hasDocAfterReapply(
      candidate.documents ?? [],
      DOCUMENT_TYPES.LE_COVER_LETTER,
      leReapplyDate,
    );
    if (!candidateHasCoverLetter) {
      throw new ErrorHandler(
        "LE cover letter must be uploaded for the candidate before generating the invitation letter.",
        400,
      );
    }

    // ────────────────────────────────────────────────────────────────────────

    // ── POEA-specific validation ─────────────────────────────────────────────
    if (candidate.entryType === "POEA") {
      if (!candidate.poeaClearanceDate) {
        throw new ErrorHandler(
          "POEA clearance date must be set before generating the invitation letter for a POEA candidate.",
          400,
        );
      }
      const hasPoeaApprovedDoc = (candidate.documents ?? []).some(
        (d) => d.documentType === DOCUMENT_TYPES.POEA_APPROVED_DOC,
      );
      if (!hasPoeaApprovedDoc) {
        throw new ErrorHandler(
          "POEA approved document must be uploaded before generating the invitation letter for a POEA candidate.",
          400,
        );
      }
    }
    // ────────────────────────────────────────────────────────────────────────

    const entryTypeLabel =
      candidate.entryType === "ENTRY_VISA" || candidate.entryType === "POEA"
        ? "an Entry Visa"
        : "a Landing Endorsement";

    const issueDate = buildDateParts(new Date());
    console.log("candidate in invitation letter", candidate);
    // Generate LE letter for the candidate
    const docxBuffer = DocumentService.generateDocxBuffer(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      full_name: candidate.fullName,
      designation: candidate.designation?.title || "",
      passport_no: candidate.nicOrPassport || "",
      entry_type: entryTypeLabel,
      address: formatAddress(candidate.residentialAddress),
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>"
    });

    const s3Key = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      DOCUMENT_TYPES.INVITATION_LETTER,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await this.candidateRepository.addCandidateDocument(candidateId, {
      documentType: DOCUMENT_TYPES.INVITATION_LETTER,
      fileName: `${DOCUMENT_TYPES.INVITATION_LETTER}`,
      fileKey: s3Key,
      fileSize: docxBuffer.length,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      isApproved: false,
    });

    // Mark candidate as visa issued based on entry type
    await prisma.candidate.update({
      where: { id: candidateId },
      data:
        candidate.entryType === "ENTRY_VISA" || candidate.entryType === "POEA"
          ? { isEntryVisaIssued: true }
          : { isLeVisaIssued: true },
    });

    // =======================================================
    // 🔔 NOTIFY SENIOR MANAGER HR
    // =======================================================

    await this.appNotificationService.notifyRole(
      Role.SENIOR_MANAGER_HR,
      {
        title: "Invitation Letter Generated",
        message: `Invitation letter has been generated for ${candidate.fullName}. Please review and approve the document.`,
        candidateId: candidateId,
        event: "INVITATION_LETTER_GENERATED",
        redirectUrl: `/executive/invitation-letters`,
      },
    );

    return {
      candidateId,
      fileKey: s3Key
    };
  }

  async generateGeneralContract(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const designation = await this.departmentService.getDesignationById(
      candidate.designationId,
    );

    const division = await this.divisionService.getDivisionByDivisionCode(
      candidate.divisionCode,
    );

    const subDivision = candidate.subdivisionCode
      ? await this.divisionService.getSubDivisionByLobCode(
        candidate.subdivisionCode,
      )
      : null;

    const joinDate = buildDateParts(new Date());
    buildDateParts(candidate?.joiningDate || new Date());
    const contractEndDateRaw = new Date(candidate.contractEndDate);
    contractEndDateRaw.setDate(contractEndDateRaw.getDate() - 1);
    const ced = buildDateParts(contractEndDateRaw);

    const templatePath = path.resolve(
      __dirname,
      "../templates/General_Contract.docx",
    );

    const pdfBuffer = await DocumentService.generateDocxBuffer(
      templatePath,
      {
        jd: joinDate.day,
        jd_suffix: joinDate.suffix,
        jd_my: joinDate.monthyear,
        full_name: candidate.fullName,
        address: splitAddress(candidate.permanentAddress || ""),
        salutation: "Sir / Madam",
        designation: designation?.title || "",
        main_division: division?.companyName || "",
        work_location: candidate?.workLocation,
        ced: ced.day,
        ced_suffix: ced.suffix,
        ced_my: ced.monthyear,
        period: periodLabel(
          candidate.joiningDate || new Date(),
          candidate.contractEndDate,
        ),
        probation_period: probationLabel(Number(candidate.probationPeriod)),
        salary: candidate.basicSalary
          ? formatSalary(candidate.basicSalary)
          : "",
        salary_in_words: candidate.basicSalary
          ? salaryInWords(candidate.basicSalary)
          : "",
        sign: "<%%sign%>",
        sign_name: "<%sign_name%>",
        sign_deg: "<%sign_deg%>",
        working_hr: subDivision?.shiftTime?.length
          ? formatShift(subDivision.shiftTime)
          : [],
      }

    );

    const s3Key = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: pdfBuffer,
      contentType: "application/pdf",
    });

    await this.candidateRepository.addCandidateDocument(candidateId, {
      documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      fileName: `${DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT}`,
      fileKey: s3Key,
      fileSize: pdfBuffer.length,
      mimeType: "application/pdf",
    });

    return {
      candidateId,
      fileKey: s3Key,
    };
  }

  async approveInvitationLetters(
    candidateIds: string[],
    signatureFile: Express.Multer.File | undefined,
    approvedBy: { id: string; role: string; email: string; name: string },
  ) {
    let signatureTempPath: string | undefined;
    if (signatureFile) {
      signatureTempPath = path.resolve(
        __dirname,
        `temp_sm_sign_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, fs.readFileSync(signatureFile.path));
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
        `temp_sm_sign_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, profileSignBuffer);
    }

    const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approvedBy.id);

    try {
      // Fetch all candidates with their own + dependant invitation letters in one query
      const candidates = await prisma.candidate.findMany({
        where: { id: { in: candidateIds }, isDeleted: false },
        select: {
          id: true,
          fullName: true,
          email: true,
          subdivisionCode: true,
          isLeVisaIssued: true,
          documents: {
            where: {
              documentType: DOCUMENT_TYPES.INVITATION_LETTER,
              visaImmigrationId: null,
            },
            select: { id: true, fileKey: true },
          },
        },
      });

      const candidateMap = new Map(candidates.map((c) => [c.id, c]));

      type Result = {
        candidateId: string;
        status: string;
        fileKey?: string;
        error?: string;
      };
      const results: Result[] = [];
      const toSign: Array<{ docId: string; fileKey: string; result: Result }> = [];

      for (const candidateId of candidateIds) {
        const candidate = candidateMap.get(candidateId);

        if (!candidate) {
          results.push({
            candidateId,
            status: "failed",
            error: "Candidate not found",
          });
          continue;
        }
        if (!candidate.isLeVisaIssued) {
          results.push({
            candidateId,
            status: "failed",
            error: "LE visa not issued for this candidate",
          });
          continue;
        }

        const doc = candidate.documents[0];
        if (!doc) {
          results.push({
            candidateId,
            status: "failed",
            error: "Invitation letter document not found",
          });
          continue;
        }

        // Queue dependent invitation letters
        // for (const vi of candidate.visaImmigration) {
        //   for (const viDoc of vi.documents) {
        //     toSign.push({ docId: viDoc.id, fileKey: viDoc.fileKey });
        //   }
        // }

        const result: Result = { candidateId, status: "approved", fileKey: doc.fileKey };
        results.push(result);
        toSign.push({ docId: doc.id, fileKey: doc.fileKey, result });
      }

      // Sign all documents (candidate + dependants) in parallel
      for (const { docId, fileKey, result } of toSign) {
        const { buffer: docxBuffer } =
          await this.s3Service.getFileByKey(fileKey);

        // If already a signed PDF from a previous partial run, skip
        const isPdf = docxBuffer[0] === 0x25 && docxBuffer[1] === 0x50 && docxBuffer[2] === 0x44 && docxBuffer[3] === 0x46; // %PDF
        if (isPdf) {
          console.log(`Document already a PDF, skipping | fileKey: ${fileKey}`);
          // Already signed (e.g. by an earlier request that timed out in the browser) —
          // report it as skipped so the approval emails are not sent again.
          result.status = "skipped";
          result.error = "Invitation letter has already been signed";
          continue;
        }

        const tempDocxPath = path.join(
          os.tmpdir(),
          `temp_invite_${randomUUID()}.docx`,
        );
        console.log(
          `Signing document ${fileKey} for candidate document ID ${docId}`,
        );

        fs.writeFileSync(tempDocxPath, docxBuffer);
        try {
          const signedPdfBuffer =
            await DocumentService.generatePdfWithSignature(
              tempDocxPath,
              { sign_name: approvedBy.name, sign_deg: approverRoleDisplayName || "" },
              signatureTempPath ? { sign: signatureTempPath } : undefined,
            );
          if (!signedPdfBuffer || signedPdfBuffer.length === 0) {
            throw new ErrorHandler("Error while signing document", 400);
          }
          await this.s3Service.uploadFile({
            key: fileKey,
            body: signedPdfBuffer,
            contentType: "application/pdf",
          });
          await prisma.candidateDocument.update({
            where: { id: docId },
            data: { isApproved: true },
          });
        } catch (err) {
          console.error(`Error signing document ${fileKey}:`, err);
          // Not signed — report it as failed so the candidate is not emailed as approved.
          result.status = "failed";
          result.error = "Failed to sign invitation letter";
          delete result.fileKey;
        } finally {
          if (fs.existsSync(tempDocxPath)) fs.unlinkSync(tempDocxPath);
        }
      }

      // =======================================================
      // 📧 SEND LANDING ENDORSEMENT APPROVED EMAIL
      // =======================================================
      const calmLink = process.env.WP_URL ?? "";
      for (const result of results.filter((r) => r.status === "approved")) {
        const candidate = candidateMap.get(result.candidateId)!;
        const recipients: string[] = [];

        if (candidate.email) recipients.push(candidate.email);

        if (candidate.subdivisionCode) {
          const subdivisionEmails =
            await this.divisionsRepository.getAllSubdivisionEmailsByLobCode(
              candidate.subdivisionCode,
            );
          if (subdivisionEmails) {
            const sdEmails = [
              subdivisionEmails.divisionErEmail,
              subdivisionEmails.divisionHeadEmail,
              subdivisionEmails.hrbpEmail,
              subdivisionEmails.hrbpHeadEmail,
            ].filter((e): e is string => Boolean(e));
            recipients.push(...sdEmails);
          }
        }

        const uniqueRecipients = [...new Set(recipients)];
        for (const email of uniqueRecipients) {
          await emailQueueService.queueLandingEndorsementApproved({
            email,
            employeeName: candidate.fullName,
            calmLink,
          });
        }
      }

      // =======================================================
      // 🔔 NOTIFY VISA TEAM HEAD TO UPLOAD LE PAYMENT IMAGE
      // =======================================================

      // Only notify when this request actually approved something — a retry of letters
      // that were already signed should not notify the Visa Team Head again.
      if (results.some((r) => r.status === "approved")) {
        await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
          title: "Invitation Letters Approved",
          message: `Invitation letters have been approved. Please upload the LE payment image to proceed with visa processing.`,
          candidateId: candidateIds[0], // You can change logic if needed
          event: "UPLOAD_LE_PAYMENT_IMAGE_REQUIRED",
          redirectUrl: `/visa/team-head/le-workorder`,
        });
      }

      return results;
    } finally {
      if (fs.existsSync(signatureTempPath)) fs.unlinkSync(signatureTempPath);
    }
  }

  async generateCandidateVisaProcessContract(candidateId: string) {
    const c = await prisma.candidate.findUnique({
      where: { id: candidateId },
      include: {
        designation: { include: { department: true } },
      },
    });
    if (!c) throw new ErrorHandler("Candidate not found", 404);

    const templatePath = path.resolve(__dirname, "../templates/Contract_Letter.docx");
    const division = await prisma.divisions.findUnique({
      where: { productCode: c.divisionCode },
      select: { companyName: true },
    });
    const subDivision = c.subdivisionCode
      ? await prisma.subDivisions.findUnique({
          where: { lobCode: c.subdivisionCode },
          select: { shiftTime: true },
        })
      : null;

    let prefix = "Sir / Madam";
    if ((c.gender as string) === "MALE") prefix = "Sir";
    else if ((c.gender as string) === "FEMALE") prefix = "Madam";

    const issueDate = buildDateParts(new Date());
    const doc = buildDateParts(new Date(c.commencementDate));
    const doeRaw = new Date(c.contractEndDate);
    doeRaw.setDate(doeRaw.getDate() - 1);
    const doe = buildDateParts(doeRaw);

    const pdfBuffer = await DocumentService.generatePdf(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      name: capitalizeWords(c.fullName),
      residential_address_line_1: splitAddress(c.permanentAddress || ""),
      residential_address_line_2: "",
      prefix,
      position: c.designation?.title || "",
      main_division: division?.companyName || "",
      work_location: c.workLocation || "",
      doc: doc.day,
      doc_suffix: doc.suffix,
      doc_my: doc.monthyear,
      doe: doe.day,
      doe_suffix: doe.suffix,
      doe_my: doe.monthyear,
      contract_period_year: periodLabel(c.commencementDate, c.contractEndDate),
      probation_period: probationLabel(Number(c.probationPeriod) || 0),
      salary: c.basicSalary ? formatSalary(c.basicSalary) : "",
      salary_in_words: c.basicSalary ? salaryInWords(c.basicSalary) : "",
      working_hr: subDivision?.shiftTime?.length ? formatShift(subDivision.shiftTime) : [],
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
    });

    const deptName = c.designation?.department?.name;
    const jdPath = deptName
      ? path.resolve(__dirname, `../templates/jds/${deptName}.docx`)
      : null;
    const finalBuffer =
      jdPath && fs.existsSync(jdPath)
        ? await DocumentService.generatePdfWithJD(pdfBuffer, jdPath)
        : pdfBuffer;

    const key = this.s3Service.generateEntityKey(
      "candidates",
      c.id,
      DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
    );
    await this.s3Service.uploadFile({
      key,
      body: finalBuffer,
      contentType: "application/pdf",
    });
    await this.candidateRepository.addCandidateDocument(c.id, {
      documentType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
      fileName: `${DOCUMENT_TYPES.VISA_PROCESS_CONTRACT}-${c.fullName}.pdf`,
      fileKey: key,
      fileSize: finalBuffer.length,
      mimeType: "application/pdf",
    });

    return { fileKey: key, fileName: `${DOCUMENT_TYPES.VISA_PROCESS_CONTRACT}-${c.fullName}.pdf` };
  }

  async generateCandidateRecommendationLetter(candidateId: string) {
    const c = await prisma.candidate.findUnique({
      where: { id: candidateId },
      include: { visaImmigration: true },
    });
    if (!c) throw new ErrorHandler("Candidate not found", 404);

    const templatePath = path.resolve(__dirname, "../templates/Recommendation_Letter_LE.docx");
    const cedRaw = new Date(c.contractEndDate);
    cedRaw.setDate(cedRaw.getDate() - 1);
    const ced = buildDateParts(cedRaw);

    const formatDateLocal = (date: Date | null | undefined) => {
      if (!date) return "";
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      return `${day}/${month}/${d.getFullYear()}`;
    };
    const toTitleCase = (str: string) =>
      str ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase() : "";

    const allPeople = [
      { name: c.fullName, passport: c.nicOrPassport },
      ...c.visaImmigration
        .filter((v) => v.relationWithCandidate !== "SELF")
        .map((d) => ({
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

    const selfVi = c.visaImmigration.find((v) => v.relationWithCandidate === "SELF");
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

    const candidateWithNextRequestNo =
      await this.candidateRepository.updateCandidateRequestNo(c.id);

    const docBuffer = await DocumentService.generatePdf(templatePath, {
      request_number: candidateWithNextRequestNo.requestNumber ?? "",
      ced: ced.day,
      ced_suffix: ced.suffix,
      ced_my: ced.monthyear,
      applicant_name: c.fullName,
      passport_no: c.nicOrPassport,
      dob: formatDateLocal(c.dateOfBirth),
      nationality: c.nationality,
      gender: toTitleCase(c.gender ?? ""),
      mobile: c.contactNumber,
      email: c.email,
      ...leTableData,
      ...visaRefFields,
    });

    const key = this.s3Service.generateEntityKey(
      "candidates",
      c.id,
      DOCUMENT_TYPES.RECOMMENDATION_LETTER,
    );
    await this.s3Service.uploadFile({
      key,
      body: docBuffer,
      contentType: "application/pdf",
    });
    await this.candidateRepository.addCandidateDocument(c.id, {
      documentType: DOCUMENT_TYPES.RECOMMENDATION_LETTER,
      fileName: `${DOCUMENT_TYPES.RECOMMENDATION_LETTER}-${c.fullName}.pdf`,
      fileKey: key,
      fileSize: docBuffer.length,
      mimeType: "application/pdf",
      isApproved: true,
    });

    return { fileKey: key, fileName: `${DOCUMENT_TYPES.RECOMMENDATION_LETTER}-${c.fullName}.pdf` };
  }

  async generateLeReapplyVisaProcessContracts(batchId: string, allowOnboarding = false) {
    const batch = await this.repository.getLeBatchForDocGeneration(batchId);
    if (!batch) throw new ErrorHandler("LE Batch not found", 404);
    if (batch.purpose !== LeBatchPurpose.LE_REAPPLY && !(allowOnboarding && batch.purpose === LeBatchPurpose.ONBOARDING)) {
      throw new ErrorHandler("This action is only available for LE Reapply batches", 400);
    }
    if (!batch.items?.length) throw new ErrorHandler("No candidates found in this batch", 400);

    const templatePath = path.resolve(__dirname, "../templates/Contract_Letter.docx");
    const limit = pLimit(5);

    await Promise.all(
      batch.items.map((item) =>
        limit(async () => {
          const c = item.candidate!;
          const division = await prisma.divisions.findUnique({
            where: { productCode: c.divisionCode },
            select: { companyName: true },
          });
          const subDivision = c.subdivisionCode
            ? await prisma.subDivisions.findUnique({
              where: { lobCode: c.subdivisionCode },
              select: { shiftTime: true },
            })
            : null;

          let prefix = "Sir / Madam";
          if ((c.gender as string) === "MALE") prefix = "Sir";
          else if ((c.gender as string) === "FEMALE") prefix = "Madam";

          const issueDate = buildDateParts(new Date());
          const doc = buildDateParts(new Date(c.commencementDate));
          const doeRaw = new Date(c.contractEndDate);
          doeRaw.setDate(doeRaw.getDate() - 1);
          const doe = buildDateParts(doeRaw);

          const pdfBuffer = await DocumentService.generatePdf(templatePath, {
            id: issueDate.day,
            id_suffix: issueDate.suffix,
            id_my: issueDate.monthyear,
            name: capitalizeWords(c.fullName),
            residential_address_line_1: splitAddress(c.permanentAddress || ""),
            residential_address_line_2: "",
            prefix,
            position: c.designation?.title || "",
            main_division: division?.companyName || "",
            work_location: c.workLocation || "",
            doc: doc.day,
            doc_suffix: doc.suffix,
            doc_my: doc.monthyear,
            doe: doe.day,
            doe_suffix: doe.suffix,
            doe_my: doe.monthyear,
            contract_period_year: periodLabel(c.commencementDate, c.contractEndDate),
            probation_period: probationLabel(Number(c.probationPeriod) || 0),
            salary: c.basicSalary ? formatSalary(c.basicSalary) : "",
            salary_in_words: c.basicSalary ? salaryInWords(c.basicSalary) : "",
            working_hr: subDivision?.shiftTime?.length ? formatShift(subDivision.shiftTime) : [],
            sign: "<%%sign%>",
            sign_name: "<%sign_name%>",
            sign_deg: "<%sign_deg%>",
          });

          const deptName = c.designation?.department?.name;
          const jdPath = deptName
            ? path.resolve(__dirname, `../templates/jds/${deptName}.docx`)
            : null;
          const finalBuffer =
            jdPath && fs.existsSync(jdPath)
              ? await DocumentService.generatePdfWithJD(pdfBuffer, jdPath)
              : pdfBuffer;

          const key = this.s3Service.generateEntityKey(
            "candidates",
            c.id,
            DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
          );
          await this.s3Service.uploadFile({
            key,
            body: finalBuffer,
            contentType: "application/pdf",
          });
          await this.candidateRepository.addCandidateDocument(c.id, {
            documentType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
            fileName: `${DOCUMENT_TYPES.VISA_PROCESS_CONTRACT}-${c.fullName}.pdf`,
            fileKey: key,
            fileSize: finalBuffer.length,
            mimeType: "application/pdf",
          });
        }),
      ),
    );

    return { batchId };
  }

  async generateLeReapplyRecommendationLetters(batchId: string, allowOnboarding = false) {
    const batch = await this.repository.getLeBatchForDocGeneration(batchId);
    if (!batch) throw new ErrorHandler("LE Batch not found", 404);
    if (batch.purpose !== LeBatchPurpose.LE_REAPPLY && !(allowOnboarding && batch.purpose === LeBatchPurpose.ONBOARDING)) {
      throw new ErrorHandler("This action is only available for LE Reapply batches", 400);
    }
    if (!batch.items?.length) throw new ErrorHandler("No candidates found in this batch", 400);

    const templatePath = path.resolve(__dirname, "../templates/Recommendation_Letter_LE.docx");
    const limit = pLimit(5);

    const formatDateLocal = (date: Date | null | undefined) => {
      if (!date) return "";
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      return `${day}/${month}/${d.getFullYear()}`;
    };

    const toTitleCase = (str: string) =>
      str ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase() : "";

    await Promise.all(
      batch.items.map((item) =>
        limit(async () => {
          const c = item.candidate!;
          const cedRaw = new Date(c.contractEndDate);
          cedRaw.setDate(cedRaw.getDate() - 1);
          const ced = buildDateParts(cedRaw);

          // const dependants = (c.visaImmigration ?? [])
          //   .filter((v) => v.relationWithCandidate !== "SELF")
          //   .slice(0, 4);
          // const depFields: Record<string, string> = {};
          // for (let i = 1; i <= 4; i++) {
          //   const dep = dependants[i - 1];
          //   depFields[`sl_no_${i}`] = dep ? String(i) : "";
          //   depFields[`full_name_${i}`] = dep?.passportFullName ?? "";
          //   depFields[`dob_${i}`] = dep ? formatDateLocal(dep.dateOfBirth) : "";
          //   depFields[`nationality_${i}`] = dep?.passportNationality ?? "";
          //   depFields[`gender_${i}`] = dep ? toTitleCase(dep.gender ?? "") : "";
          //   depFields[`relation_${i}`] = dep ? toTitleCase(dep.relationWithCandidate ?? "") : "";
          //   depFields[`passport_no_${i}`] = dep?.passportNumber ?? "";
          //   depFields[`ced_${i}`] = dep ? `Till ${ced.day}` : "";
          //   depFields[`ced_suffix_${i}`] = dep ? ced.suffix : "";
          //   depFields[`ced_my_${i}`] = dep ? ced.monthyear : "";
          // }

          const allPeople = [
            { name: c.fullName, passport: c.nicOrPassport },
            ...c.visaImmigration.filter((v) => v.relationWithCandidate !== "SELF").map((d) => ({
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

          const selfVi = c.visaImmigration.find((v) => v.relationWithCandidate === "SELF");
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

          const candidateWithNextRequestNo =
            await this.candidateRepository.updateCandidateRequestNo(c.id);

          const docBuffer = await DocumentService.generatePdf(templatePath, {
            request_number: candidateWithNextRequestNo.requestNumber ?? "",
            ced: ced.day,
            ced_suffix: ced.suffix,
            ced_my: ced.monthyear,
            applicant_name: c.fullName,
            passport_no: c.nicOrPassport,
            dob: formatDateLocal(c.dateOfBirth),
            nationality: c.nationality,
            gender: toTitleCase(c.gender ?? ""),
            mobile: c.contactNumber,
            email: c.email,
            // ...depFields,
            ...leTableData,
            ...visaRefFields,
          });

          const key = this.s3Service.generateEntityKey(
            "candidates",
            c.id,
            DOCUMENT_TYPES.RECOMMENDATION_LETTER,
          );
          await this.s3Service.uploadFile({
            key,
            body: docBuffer,
            contentType: "application/pdf",
          });
          await this.candidateRepository.addCandidateDocument(c.id, {
            documentType: DOCUMENT_TYPES.RECOMMENDATION_LETTER,
            fileName: `${DOCUMENT_TYPES.RECOMMENDATION_LETTER}-${c.fullName}.pdf`,
            fileKey: key,
            fileSize: docBuffer.length,
            mimeType: "application/pdf",
            isApproved: true,
          });
        }),
      ),
    );

    return { batchId };
  }

  async downloadLeBatchDocuments(leBatchId: string) {
    const batch = await prisma.leBatch.findUnique({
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
              },
            },
          },
        },
      },
    });

    if (!batch) throw new ErrorHandler("LE batch not found", 404);

    const downloadName = `le-batch-${batch.batchNo.replace(/\//g, "_")}`;
    const sanitize = (name: string) => name.replace(/[/\\?%*:|"<>]/g, "_");
    const getFileExt = (key: string, contentType?: string): string => {
      if (contentType?.includes("pdf")) return ".pdf";
      if (contentType?.includes("wordprocessingml")) return ".docx";
      return path.extname(key) || ".pdf";
    };

    const output = new PassThrough();
    const archive = archiver("zip", { zlib: { level: 0 } });
    archive.on("error", (err: Error) => output.destroy(err));
    archive.pipe(output);

    if (batch.batchType === "DEPENDANT") {
      // For DEPENDANT batches: load employees with their dependants from EmployeeVisaImmigration
      const dependantBatch = await prisma.leBatch.findUnique({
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

      (async () => {
        try {
          for (const item of dependantBatch?.items ?? []) {
            const e = item.employee;
            if (!e || !e.visaImmigration.length) continue;

            const employeeFolder = sanitize(e.fullName || e.nicOrPassport || e.id);

            // Employee's own latest recommendation letter, filed directly under their folder.
            const recommendationDoc = await prisma.employeeDocument.findFirst({
              where: {
                employeeId: e.id,
                visaImmigrationId: null,
                documentType: DOCUMENT_TYPES.RECOMMENDATION_LETTER,
              },
              orderBy: { uploadedAt: "desc" },
              select: { fileKey: true },
            });
            if (recommendationDoc) {
              const { stream, contentType } = await this.s3Service.getFileStreamByPath(
                recommendationDoc.fileKey,
                { convertDocxToPdf: false },
              );
              const ext = getFileExt(recommendationDoc.fileKey, contentType);
              archive.append(stream, {
                name: `${downloadName}/${employeeFolder}/${employeeFolder} Recommendation${ext}`,
              });
            }

            for (const file of await this.restampDocumentService.getSponsorFiles(e.id)) {
              const { stream, contentType } = await this.s3Service.getFileStreamByPath(file.key, { convertDocxToPdf: false });
              const ext = getFileExt(file.key, contentType);
              archive.append(stream, { name: `${downloadName}/${employeeFolder}/${employeeFolder} ${file.label}${ext}` });
            }

            // Fetch all dependant docs for this employee keyed by visaImmigrationId
            const visaIds = e.visaImmigration.map((v) => v.id);
            const docs = await prisma.employeeDocument.findMany({
              where: {
                employeeId: e.id,
                visaImmigrationId: { in: visaIds },
                documentType: { in: [DOCUMENT_TYPES.PASSPORT, DOCUMENT_TYPES.POLICE_CLEARANCE] },
              },
              select: { documentType: true, fileKey: true, visaImmigrationId: true },
            });

            for (const dep of e.visaImmigration) {
              const depDocs = docs.filter((d) => d.visaImmigrationId === dep.id);
              if (!depDocs.length) continue;

              const depFolder = sanitize(dep.passportFullName || dep.passportNumber || dep.id);

              for (const doc of depDocs) {
                const label = doc.documentType === DOCUMENT_TYPES.PASSPORT ? "PP" : "PC";
                const { stream, contentType } = await this.s3Service.getFileStreamByPath(doc.fileKey, { convertDocxToPdf: false });
                const ext = getFileExt(doc.fileKey, contentType);
                archive.append(stream, { name: `${downloadName}/${employeeFolder}/${depFolder}/${depFolder} ${label}${ext}` });
              }
            }
          }
          await archive.finalize();
        } catch (err) {
          output.destroy(err as Error);
        }
      })();

      return { zipStream: output as unknown as Readable, downloadName };
    }

    // CANDIDATE / EMPLOYEE batches — existing logic
    const DOC_LABEL: Record<string, string> = {
      [DOCUMENT_TYPES.PASSPORT]: "PP",
      [DOCUMENT_TYPES.POLICE_CLEARANCE]: "PC",
      [DOCUMENT_TYPES.VISA_PROCESS_CONTRACT]: "Contract",
      [DOCUMENT_TYPES.RECOMMENDATION_LETTER]: "Recommendation",
    };

    type DepEntry = { name: string; fileKeys: Array<{ label: string; key: string }> };
    type PersonEntry = { name: string; fileKeys: Array<{ label: string; key: string }>; dependants: DepEntry[] };

    const rawPersons: Array<{
      baseName: string;
      passportNo: string;
      rawFileKeys: Array<{ docType: string; key: string }>;
      dependants: DepEntry[];
    }> = [];

    // Re-stamp LE batch: new and old passport replace the single passport file.
    const restampPassports =
      batch.purpose === "RESTAMPING"
        ? await this.restampDocumentService.getCandidatePassportFiles(
            batch.items
              .map((i) => i.candidate?.id)
              .filter((id): id is string => Boolean(id)),
          )
        : null;

    for (const item of batch.items) {
      const c = item.candidate;
      if (!c) continue;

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
        select: { documentType: true, fileKey: true, visaImmigrationId: true },
      });

      const mainDocs = docs.filter((d) => !d.visaImmigrationId);
      const rawFileKeys: Array<{ docType: string; key: string }> = [];

      if (restampPassports) {
        for (const f of restampPassports.get(c.id) ?? []) {
          rawFileKeys.push({ docType: f.label, key: f.key });
        }
      } else {
        const passport = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.PASSPORT);
        if (passport) rawFileKeys.push({ docType: DOCUMENT_TYPES.PASSPORT, key: passport.fileKey });
      }

      const police = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE);
      if (police) rawFileKeys.push({ docType: DOCUMENT_TYPES.POLICE_CLEARANCE, key: police.fileKey });

      const contract = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.VISA_PROCESS_CONTRACT);
      if (contract) rawFileKeys.push({ docType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT, key: contract.fileKey });

      const recommendation = mainDocs.find((d) => d.documentType === DOCUMENT_TYPES.RECOMMENDATION_LETTER);
      if (recommendation) rawFileKeys.push({ docType: DOCUMENT_TYPES.RECOMMENDATION_LETTER, key: recommendation.fileKey });

      rawPersons.push({ baseName: c.fullName, passportNo: c.nicOrPassport ?? "", rawFileKeys, dependants: [] });
    }

    const nameCount = new Map<string, number>();
    for (const p of rawPersons) nameCount.set(p.baseName, (nameCount.get(p.baseName) ?? 0) + 1);

    const persons: PersonEntry[] = rawPersons.map((p) => {
      const folderName = (nameCount.get(p.baseName) ?? 1) > 1 ? `${p.baseName} ${p.passportNo}` : p.baseName;
      const fileKeys = p.rawFileKeys.map(({ docType, key }) => ({
        label: `${folderName} ${DOC_LABEL[docType] ?? docType}`,
        key,
      }));
      return { name: folderName, fileKeys, dependants: p.dependants };
    });

    (async () => {
      try {
        for (const person of persons) {
          const personFolder = sanitize(person.name);
          for (const { label, key } of person.fileKeys) {
            const { stream, contentType } = await this.s3Service.getFileStreamByPath(key, { convertDocxToPdf: false });
            const ext = getFileExt(key, contentType);
            archive.append(stream, { name: `${downloadName}/${personFolder}/${label}${ext}` });
          }
        }
        await archive.finalize();
      } catch (err) {
        output.destroy(err as Error);
      }
    })();

    return { zipStream: output as unknown as Readable, downloadName };
  }

  /**
   * Handle candidate LE batch item checks and updates when candidate onboarding is cancelled or withdrawn.
   * Checks the latest candidate LE batch item where batchType is CANDIDATE and purpose is ONBOARDING or LE_REAPPLY.
   * - If petty cash is not yet generated for the LE batch, sets pettyCashRemarkType to EXCLUDED_BEFORE_GENERATION.
   * - If petty cash is generated and the status is not ISSUED, sets pettyCashRemarkType to EXCLUDED_BEFORE_ISSUANCE
   *   and recalculates the petty cash amount by deducting this LE batch item's amount.
   * - If petty cash has been issued and not settled, sets pettyCashRemarkType to PENDING_SETTLEMENT_RETURN.
   * - If petty cash has been issued and settled, leaves pettyCashRemarkType as null.
   */
  async handleCandidateCancelOrWithdraw(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const latestLeBatchItem = await client.leBatchItem.findFirst({
      where: {
        candidateId,
        batch: {
          batchType: LeBatchType.CANDIDATE,
          purpose: {
            in: [LeBatchPurpose.ONBOARDING, LeBatchPurpose.LE_REAPPLY],
          },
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

    if (!latestLeBatchItem) {
      return null;
    }

    const batch = latestLeBatchItem.batch;

    // 1. If petty cash has not been generated for the LE batch
    if (!batch?.pettyCashId) {
      return await client.leBatchItem.update({
        where: { id: latestLeBatchItem.id },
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
      if (latestLeBatchItem.pettyCashRemarkType === PettyCashRemarkType.EXCLUDED_BEFORE_ISSUANCE) {
        return latestLeBatchItem;
      }

      // Add petty cash remark as EXCLUDED_BEFORE_ISSUANCE
      const updatedItem = await client.leBatchItem.update({
        where: { id: latestLeBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.EXCLUDED_BEFORE_ISSUANCE,
        },
      });

      // Recalculate petty cash amount by deducting this LE batch item's amount
      const itemAmount = latestLeBatchItem.amount || 0;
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

      // Keep leBatch.totalAmount in sync
      const newBatchTotal = Math.max(0, (batch.totalAmount ?? 0) - itemAmount);
      await client.leBatch.update({
        where: { id: batch.id },
        data: {
          totalAmount: newBatchTotal,
        },
      });

      return updatedItem;
    }

    // 3. If petty cash has been issued and not settled
    if (isIssued && !isSettled) {
      return await client.leBatchItem.update({
        where: { id: latestLeBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.PENDING_SETTLEMENT_RETURN,
        },
      });
    }

    // 4. If petty cash has been issued and settled -> leave remark null
    return null;
  }
}
