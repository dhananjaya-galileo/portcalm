import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { Role } from "../../../config/roles";
import { LeBatchPurpose, LeBatchType } from "../../../../prisma/generated/prisma/client";
import { LeWorkOrderService } from "../services/leWorkorder.service";
import { HcuWorkOrderService } from "../services/hcuWorkorder.service";
import { PcecService } from "../services/pcec.service";
import { DieRequestService } from "../services/dieRequest.service";
import { RvWorkOrderService } from "../services/rvWorkorder.service";
import { VisaDocumentService } from "../services/visaDocument.service";
import { ExtendRvService } from "../services/extendRv.service";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import {
  BulkApproveRenewalInput,
  BulkSubmitExtendRvInput,
  RenewalTrackerQuery,
} from "../validators/rvRenewal.schema";
import { RenewalTrackerService } from "../services/renewalTracker.service";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";

export class VisaCommonController extends BaseController {
  private leWorkOrderService = new LeWorkOrderService();
  private hcuWorkOrderService = new HcuWorkOrderService();
  private rvWorkOrderService = new RvWorkOrderService();
  private pcecService = new PcecService();
  private dieRequestService = new DieRequestService();
  private visaDocumentService = new VisaDocumentService();
  private extendRvService = new ExtendRvService();
  private renewalTrackerService = new RenewalTrackerService();

  getLeBatchCandidates = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const search = (req.query.search as string)?.trim() || undefined;
    const entryType = (req.query.entryType as string)?.trim() || undefined;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.leWorkOrderService.getLeBatchCandidates(
      batchId,
      page,
      limit,
      search,
      entryType,
    );

    return {
      success: true,
      data,
    };
  };

  getLeBatchDependants = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const search = (req.query.search as string)?.trim() || undefined;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.leWorkOrderService.getLeBatchDependants(batchId, page, limit, search);

    return { success: true, data };
  };

  getHcuBatchDependants = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const search = (req.query.search as string)?.trim() || undefined;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.hcuWorkOrderService.getHcuBatchDependants(batchId, page, limit, search);

    return { success: true, data };
  };

  downloadLeBatchDocuments = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    return await this.leWorkOrderService.downloadLeBatchDocuments(batchId);
  };

  getLeBatchInfo = async (_req: Request, _res: Response) => {
    const data = await this.leWorkOrderService.getLeBatchInfo();

    return {
      success: true,
      data,
    };
  };

  getPcecBatchById = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const batch = await this.pcecService.getPcecBatchSummary(batchId);

    if (!batch) throw new ErrorHandler("PCEC batch not found", 404);

    const effectiveBatchType =
      batch.batchType || (batch as any).leBatch?.batchType || null;
    const effectivePurpose =
      batch.purpose || (batch as any).leBatch?.purpose || null;

    return {
      success: true,
      data: {
        id: batch.id,
        requestNo: batch.requestNo,
        status: batch.status,
        batchType: effectiveBatchType,
        purpose: effectivePurpose,
        leBatchPurpose: (batch as any).leBatch?.purpose || null,
        leBatchId: batch.leBatchId,
        createdAt: batch.createdAt,
        itemCount: batch._count?.items ?? 0,
      },
    };
  };

  getPcecBatchCandidates = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const search = (req.query.search as string)?.trim() || undefined;
    const coverLetterFilter =
      (req.query.coverLetterFilter as "all" | "uploaded" | "pending") || "all";
    const validFilter = ["all", "uploaded", "pending"].includes(
      coverLetterFilter,
    )
      ? coverLetterFilter
      : "all";

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.pcecService.getPcecBatchCandidates(
      batchId,
      page,
      limit,
      search,
      validFilter,
    );

    return {
      success: true,
      data,
    };
  };

  downloadPcecBatchDocuments = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    return await this.pcecService.downloadPcecBatchDocuments(batchId);
  };

  getPcecBatchInfo = async (_req: Request, _res: Response) => {
    const data = await this.pcecService.getPcecBatchInfo();

    return {
      success: true,
      data,
    };
  };

  getDieBatchCandidates = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const nationality =
      typeof req.query.nationality === "string" ? req.query.nationality.trim() : "";

    const data = await this.dieRequestService.getDieBatchCandidates(batchId, page, limit, {
      search: search || undefined,
      nationality: nationality && nationality !== "all" ? nationality : undefined,
    });

    return {
      success: true,
      data,
    };
  };

  getDieBatchEmployees = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.dieRequestService.getDieBatchEmployees(
      batchId,
      page,
      limit,
    );

    return {
      success: true,
      data,
    };
  };

  getAllDieRequestBatches = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 50),
    );
    const search = (req.query.search as string)?.trim() || undefined;
    const statusParam = (req.query.status as string)?.toUpperCase();
    const status =
      statusParam === "OPEN" || statusParam === "CLOSED" ? statusParam : "all";
    const batchTypeParam = (req.query.batchType as string)?.toUpperCase();
    const batchType =
      batchTypeParam === "CANDIDATE" ||
        batchTypeParam === "EMPLOYEE" ||
        batchTypeParam === "DEPENDANT"
        ? batchTypeParam
        : undefined;

    const result = await this.dieRequestService.getDieRequestBatchesPaginated(
      page,
      limit,
      search,
      status,
      batchType,
    );

    return {
      success: true,
      data: result.batches,
      pagination: {
        page: result.page,
        limit: result.limit,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
    };
  };

  downloadDieRequestBatch = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    return await this.dieRequestService.downloadDieRequestBatch(batchId);
  };

  generateRequestLetterToDie = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data =
      await this.dieRequestService.generateRequestLetterToDie(batchId);

    return {
      success: true,
      data,
    };
  };

  approveDieRequestBatch = async (req: Request, _res: Response) => {
    const approvedBy = (req as UserRequest).user;
    const { batchId } = req.params;
    const body = req.body ?? {};

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    // Support signatureBase64, signedImg (multipart), or useProfileSignature
    let signatureBuffer: Buffer;
    const signatureBase64 = body.signatureBase64;
    const useProfileSignature = body.useProfileSignature === true;
    const files = req.files as
      | { signedImg?: Express.Multer.File[] }
      | undefined;
    const signatureFile = files?.signedImg?.[0];

    if (useProfileSignature) {
      const profileBuffer = await this.dieRequestService.getUserSignBuffer(
        approvedBy.id,
      );
      if (!profileBuffer) {
        throw new ErrorHandler(
          "Please upload your signature in the Profile section first.",
          400,
        );
      }
      signatureBuffer = profileBuffer;
    } else if (signatureBase64 && typeof signatureBase64 === "string") {
      signatureBuffer = Buffer.from(signatureBase64, "base64");
      if (signatureBuffer.length === 0)
        throw new ErrorHandler("Invalid signature image (base64)", 400);
    } else if (signatureFile?.buffer) {
      signatureBuffer = signatureFile.buffer;
    } else {
      throw new ErrorHandler(
        "Signature image is required (upload file or use profile signature)",
        400,
      );
    }

    const data = await this.dieRequestService.approveDieRequestBatch(
      batchId,
      signatureBuffer,
      approvedBy,
    );

    return {
      success: true,
      data,
    };
  };

  getHcuBatchCandidates = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 25),
    );
    const search = req.query.search as string;
    const statusFilter = req.query.statusFilter as
      | "all"
      | "pending"
      | "booked"
      | "hcu-cleared";

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    // Check batch type first — employee batches use a different fetch path
    const batch = await this.hcuWorkOrderService.getBatchById(batchId);
    if (batch?.batchType === "EMPLOYEE") {
      const data = await this.hcuWorkOrderService.getHcuBatchEmployeesFiltered(
        batchId,
        {
          page,
          limit,
          search: search?.trim(),
          statusFilter: statusFilter || "all",
        },
      );
      return {
        success: true,
        data: {
          candidates: data.candidates,
          batchType: batch?.batchType,
          purpose: batch?.purpose,
          totalCount: data.totalCount,
          totalPages: data.totalPages,
          statusCounts: data.statusCounts,
          pagination: data.pagination,
        },
      };
    }

    const divisionErOnly = req.query.divisionErOnly === "true";
    const passportAcknowledgement =
      req.query.passportAcknowledgement === "true";
    const passportStatusFilter = req.query.statusFilter as
      | "all"
      | "pending"
      | "ready"
      | "collected";

    if (passportAcknowledgement) {
      const data =
        await this.hcuWorkOrderService.getPassportAcknowledgementCandidatesFiltered(
          batchId,
          {
            page,
            limit,
            search: search?.trim(),
            statusFilter: passportStatusFilter || "all",
          },
        );
      return {
        success: true,
        data: {
          candidates: data.candidates,
          batchType: batch?.batchType ?? (data as any).batchType,
          purpose: batch?.purpose ?? (data as any).purpose,
          totalCount: data.totalCount,
          totalPages: data.totalPages,
          pagination: data.pagination,
        },
      };
    }

    const useFiltered =
      divisionErOnly ||
      search?.trim() ||
      (statusFilter && statusFilter !== "all");

    if (useFiltered) {
      const data = await this.hcuWorkOrderService.getHcuBatchCandidatesFiltered(
        batchId,
        {
          page,
          limit,
          search: search?.trim(),
          statusFilter: statusFilter || "all",
          divisionErOnly,
        },
      );
      return {
        success: true,
        data: {
          candidates: data.candidates,
          batchType: batch?.batchType ?? (data as any).batchType,
          purpose: batch?.purpose ?? (data as any).purpose,
          totalCount: data.totalCount,
          totalPages: data.totalPages,
          statusCounts: data.statusCounts,
          pagination: data.pagination,
        },
      };
    }

    const data = await this.hcuWorkOrderService.getHcuBatchCandidates(
      batchId,
      page,
      limit,
    );

    return {
      success: true,
      data,
    };
  };

  getHcuBatchEmployees = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 25),
    );
    const search = req.query.search as string | undefined;
    const passportAcknowledgement = req.query.passportAcknowledgement === "true";

    if (passportAcknowledgement) {
      const passportStatusFilter = req.query.statusFilter as
        | "all"
        | "pending"
        | "ready"
        | "collected"
        | undefined;
      const data = await this.hcuWorkOrderService.getPassportAcknowledgementEmployeesFiltered(
        batchId,
        {
          page,
          limit,
          search: search?.trim(),
          statusFilter: passportStatusFilter || "all",
        },
      );
      return {
        success: true,
        data: {
          candidates: data.employees,
          totalCount: data.totalCount,
          totalPages: data.totalPages,
          pagination: data.pagination,
        },
      };
    }

    const statusFilter = req.query.statusFilter as string | undefined as
      | "all"
      | "pending"
      | "booked"
      | "hcu-cleared"
      | undefined;

    const data = await this.hcuWorkOrderService.getHcuBatchEmployees(batchId, {
      page,
      limit,
      search: search?.trim(),
      statusFilter: statusFilter || "all",
    });

    return {
      success: true,
      data: {
        employees: data.employees,
        totalCount: data.totalCount,
        totalPages: data.totalPages,
        statusCounts: data.statusCounts,
        pagination: data.pagination,
      },
    };
  };

  getHcuBatchInfo = async (_req: Request, _res: Response) => {
    const data = await this.hcuWorkOrderService.getHcuBatchInfo();

    return {
      success: true,
      data,
    };
  };

  createDieRequestBatch = async (req: Request, _res: Response) => {
    const body = req.body ?? {};
    const { pcecRefNo, coverLetterIssueDate, batchType } = body;

    if (!pcecRefNo) throw new ErrorHandler("pcecRefNo is required", 400);
    if (!req.file) throw new ErrorHandler("coverLetter file is required", 400);

    const validBatchType =
      batchType === "EMPLOYEE" ? "EMPLOYEE" :
        batchType === "DEPENDANT" ? "DEPENDANT" : "CANDIDATE";

    const data = await this.dieRequestService.createDieRequestBatch(
      pcecRefNo,
      coverLetterIssueDate,
      req.file,
      validBatchType,
    );

    return {
      success: true,
      data,
    };
  };

  generateInvitationLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const data =
      await this.leWorkOrderService.generateInvitationLetter(candidateId);

    return {
      success: true,
      data,
    };
  };

  generatePassportAcknowledgement = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    const batchType = (req.body.batchType as string)?.toUpperCase();
    const onlyEmployee = req.query.onlyEmployee === "true";
    console.log("batchType ###################################", batchType);

    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);

    let data;
    if (batchType === "CANDIDATE") {
      data = await this.hcuWorkOrderService.generatePassportAcknowledgement(employeeId);
    } else {
      data = await this.visaDocumentService.generatePassportAcknowledgement(employeeId, onlyEmployee);
    }

    return {
      success: true,
      data,
    };
  };

  generateDependantPassportAcknowledgement = async (req: Request, _res: Response) => {
    const { visaImmigrationId } = req.params;

    if (!visaImmigrationId) throw new ErrorHandler("visaImmigrationId is required", 400);

    const data = await this.visaDocumentService.generateDependantPassportAcknowledgement(visaImmigrationId);

    return {
      success: true,
      data,
    };
  };

  markEmployeePassportHandedOver = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);

    await this.visaDocumentService.markEmployeePassportHandedOver(employeeId);

    return { success: true, message: "Passport marked as handed over" };
  };

  markDependantPassportHandedOver = async (req: Request, _res: Response) => {
    const { visaImmigrationId } = req.params;
    if (!visaImmigrationId) throw new ErrorHandler("visaImmigrationId is required", 400);

    await this.visaDocumentService.markDependantPassportHandedOver(visaImmigrationId);

    return { success: true, message: "Passport marked as handed over" };
  };

  getRvBatchInfo = async (_req: Request, _res: Response) => {
    const data = await this.rvWorkOrderService.getRvBatchInfo();

    return {
      success: true,
      data,
    };
  };

  getRvBatches = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string)?.trim() || undefined;
    const status = (req.query.status as string)?.trim() || undefined;

    const data = await this.rvWorkOrderService.getBatches({ page, limit, search, status });

    return {
      success: true,
      data,
    };
  };

  getRvBatchEmployees = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const batchType = (req.query.batchType as string) || undefined;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.rvWorkOrderService.getRvBatchEmployees(
      batchId,
      page,
      limit,
      batchType,
    );

    return {
      success: true,
      data,
    };
  };

  generateRvRequestBatches = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data =
      await this.rvWorkOrderService.generateRvRequestBatchesFromRvBatch(
        batchId,
      );

    return {
      success: true,
      data,
    };
  };

  generateRvApplicationForms = async (req: Request, res: Response) => {
    const { batchId, employeeId } = req.params;
    const { dependantId } = req.query as { dependantId?: string };

    const data = await this.rvWorkOrderService.generateRvApplicationForms(
      batchId,
      employeeId,
      dependantId,
    );

    const failed = data.filter((r) => r.status === "failed");

    return {
      success: failed.length === 0,
      data,
      message:
        failed.length > 0
          ? `${failed.length} of ${data.length} RV application(s) failed to generate: ${failed
            .map((f) => f.error)
            .filter(Boolean)
            .join("; ")}`
          : undefined,
    };
  };

  downloadRvApplicationForms = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    return await this.rvWorkOrderService.downloadRvApplicationForms(batchId);
  };

  getAllRvRequestBatches = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 10),
    );
    const search = (req.query.search as string)?.trim() || undefined;
    const statusParam = (req.query.status as string)?.toUpperCase();
    const status =
      statusParam === "OPEN" || statusParam === "CLOSED" ? statusParam : "all";
    const batchTypeParam = (req.query.batchType as string)?.toUpperCase();
    const batchType =
      batchTypeParam === "EMPLOYEE" || batchTypeParam === "DEPENDANT"
        ? batchTypeParam
        : undefined;

    const result = await this.rvWorkOrderService.getAllRvRequestBatchesPaginated(
      page,
      limit,
      search,
      status,
      batchType,
    );

    return {
      success: true,
      data: result.batches,
      pagination: {
        page: result.page,
        limit: result.limit,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
    };
  };

  getRvRequestBatchEmployees = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const batchType = (req.query.batchType as string) || undefined;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.rvWorkOrderService.getRvRequestBatchEmployees(
      batchId,
      page,
      limit,
      batchType,
    );

    return {
      success: true,
      data,
    };
  };

  downloadRvRequestBatchDocuments = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    return await this.rvWorkOrderService.downloadRvRequestBatchDocuments(
      batchId,
    );
  };

  closeRvRequestBatch = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    const data = await this.rvWorkOrderService.closeRvRequestBatch(batchId);
    return { success: true, data };
  };

  getRvRequestBatchInfo = async (_req: Request, _res: Response) => {
    const data = await this.rvWorkOrderService.getRvRequestBatchInfo();

    return {
      success: true,
      data,
    };
  };

  addCandidatesToDieBatch = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const { candidateIds } = req.body;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    if (!Array.isArray(candidateIds)) {
      throw new ErrorHandler("candidateIds must be an array", 400);
    }

    const data = await this.dieRequestService.addCandidatesToDieBatch(
      batchId,
      candidateIds,
    );

    return {
      success: true,
      data,
    };
  };

  uploadRestampingCoverLetter = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);
    if (!req.file) throw new ErrorHandler("Cover letter file is required", 400);

    const data = await this.pcecService.uploadCoverLetterForEmployee(employeeId, req.file);
    return { success: true, data };
  };

  uploadEmployeePcecCoverLetter = async (req: Request, _res: Response) => {
    const { batchId, employeeId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);
    if (!req.file) throw new ErrorHandler("Cover letter file is required", 400);

    const dependantOnly = req.query.dependantOnly === "true";
    const data = await this.dieRequestService.uploadPcecCoverLetterForEmployee(
      batchId,
      employeeId,
      req.file,
      dependantOnly,
    );

    return { success: true, data };
  };

  generateInvitationLetterForEmployeeDependant = async (req: Request, _res: Response) => {
    const { visaImmigrationId } = req.params;
    if (!visaImmigrationId) throw new ErrorHandler("visaImmigrationId is required", 400);
    const data = await this.dieRequestService.generateInvitationLetterForEmployeeDependant(visaImmigrationId);
    return { success: true, data };
  };

  uploadEmployeeDependantLePayment = async (req: Request, _res: Response) => {
    const { visaImmigrationId } = req.params;
    const { landingEndorsementIssuedDate } = req.body;
    if (!visaImmigrationId) throw new ErrorHandler("visaImmigrationId is required", 400);
    if (!landingEndorsementIssuedDate) throw new ErrorHandler("landingEndorsementIssuedDate is required", 400);
    if (!req.file) throw new ErrorHandler("Payment slip file is required", 400);
    const data = await this.dieRequestService.uploadEmployeeDependantLePayment(
      visaImmigrationId,
      landingEndorsementIssuedDate,
      req.file,
    );
    return { success: true, data };
  };

  uploadEmployeeDependantLeCoverLetter = async (req: Request, _res: Response) => {
    const { employeeId, visaImmigrationId } = req.params;
    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);
    if (!visaImmigrationId) throw new ErrorHandler("visaImmigrationId is required", 400);
    if (!req.file) throw new ErrorHandler("Cover letter file is required", 400);

    const data = await this.dieRequestService.uploadEmployeeDependantLeCoverLetter(
      employeeId,
      visaImmigrationId,
      req.file,
    );
    return { success: true, data };
  };

  addEmployeesToDieBatch = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const { employeeIds } = req.body;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    if (!Array.isArray(employeeIds)) {
      throw new ErrorHandler("employeeIds must be an array", 400);
    }

    const data = await this.dieRequestService.addEmployeesToDieBatch(
      batchId,
      employeeIds,
    );

    return {
      success: true,
      data,
    };
  };

  approveInvitationLetters = async (req: Request, _res: Response) => {
    let { candidateIds } = req.body;

    // When sent via FormData, candidateIds arrives as a JSON string (multipart sends all fields as strings)
    if (typeof candidateIds === "string") {
      try {
        candidateIds = JSON.parse(candidateIds);
      } catch {
        throw new ErrorHandler("candidateIds must be a valid JSON array", 400);
      }
    }

    if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
      throw new ErrorHandler("candidateIds must be a non-empty array", 400);
    }

    const approvedBy = (req as UserRequest).user;
    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const file = req.file;
    if (!file) {
      // Signature file optional – service will auto-fetch from profile when missing
    }

    const data = await this.leWorkOrderService.approveInvitationLetters(
      candidateIds,
      file ?? undefined,
      approvedBy,
    );

    return {
      success: true,
      data,
    };
  };

  getDependantsWithPendingInviteLetter = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = (req.query.search as string)?.trim() || undefined;

    const data = await this.dieRequestService.getDependantsWithPendingInviteLetter({
      page,
      limit,
      search,
    });

    return {
      success: true,
      data,
    };
  };

  getDependantsWithApprovedInviteLetter = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = (req.query.search as string)?.trim() || undefined;

    const data = await this.dieRequestService.getDependantsWithApprovedInviteLetter({
      page,
      limit,
      search,
    });

    return {
      success: true,
      data,
    };
  };

  approveDependantInvitationLetters = async (req: Request, _res: Response) => {
    let { visaImmigrationIds } = req.body;

    if (typeof visaImmigrationIds === "string") {
      try {
        visaImmigrationIds = JSON.parse(visaImmigrationIds);
      } catch {
        throw new ErrorHandler("visaImmigrationIds must be a valid JSON array", 400);
      }
    }

    if (!Array.isArray(visaImmigrationIds) || visaImmigrationIds.length === 0) {
      throw new ErrorHandler("visaImmigrationIds must be a non-empty array", 400);
    }

    const approvedBy = (req as UserRequest).user;
    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const file = req.file;

    const data = await this.dieRequestService.approveDependantInvitationLetters(
      visaImmigrationIds,
      file ?? undefined,
      approvedBy,
    );

    return {
      success: true,
      data,
    };
  };

  approveRvRequests = async (req: Request, _res: Response) => {
    let { candidateIds } = req.body;

    if (typeof candidateIds === "string") {
      try {
        candidateIds = JSON.parse(candidateIds);
      } catch {
        throw new ErrorHandler("candidateIds must be a valid JSON array", 400);
      }
    }

    if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
      throw new ErrorHandler("candidateIds must be a non-empty array", 400);
    }

    const approvedBy = (req as UserRequest).user;
    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const file = req.file;
    const data = await this.rvWorkOrderService.approveRvRequests(
      candidateIds,
      file ?? undefined,
      approvedBy,
    );

    // 📊 Broadcast to all connected users who track RV pending counts
    const rolesToNotify = [
      Role.SENIOR_MANAGER_HR,
    ];
    emitSidebarStatsUpdate(rolesToNotify, { rvPending: -1 }); // Trigger a refetch or simple decrement

    return {
      success: true,
      data,
    };
  };

  generateGeneralContract = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;

    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);

    const data =
      await this.visaDocumentService.generateGeneralContract(employeeId);

    return {
      success: true,
      data,
    };
  };

  getLeWorkOrderBatches = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 10),
    );
    const status = (req.query.status as string)?.toUpperCase();
    const validStatus =
      status === "OPEN" || status === "CLOSED" ? status : "all";
    const scopeParam = (req.query.candidateScope as string)?.toUpperCase();
    const candidateScope =
      scopeParam === "POEA_ONLY" || scopeParam === "ALL_NON_POEA"
        ? (scopeParam as "POEA_ONLY" | "ALL_NON_POEA")
        : undefined;
    const purposeParam = (req.query.purpose as string)?.toUpperCase();
    const purpose = Object.values(LeBatchPurpose).includes(purposeParam as LeBatchPurpose)
      ? (purposeParam as LeBatchPurpose)
      : undefined;
    const batchTypeParam = (req.query.batchType as string)?.toUpperCase();
    const batchType = Object.values(LeBatchType).includes(batchTypeParam as LeBatchType)
      ? (batchTypeParam as LeBatchType)
      : undefined;
    const search = (req.query.search as string)?.trim() || undefined;

    // Clicked the Visa Team / Team Head "LE Workorder" card: only the batches behind it.
    const { role } = (req as UserRequest).user;
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    const ids =
      statsCard && statsDate
        ? await new DivisionDashboardStatsService().getVisaRoleCardIds(
          role,
          statsCard,
          statsDate,
        )
        : undefined;

    const data = await this.leWorkOrderService.getBatches({
      ids,
      page,
      limit,
      status: validStatus,
      candidateScope,
      purpose,
      batchType,
      search,
    });

    return {
      success: true,
      data: data.batches,
      pagination: {
        page: data.page,
        limit: data.limit,
        totalCount: data.totalCount,
        totalPages: data.totalPages,
      },
    };
  };

  generateVisaGuaranteeLetter = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.leWorkOrderService.generateVisaGuaranteeLetter(batchId);

    return {
      success: true,
      data,
    };
  };

  generateJobOrderLetter = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.leWorkOrderService.generateJobOrderLetter(batchId);

    return {
      success: true,
      data,
    };
  };

  generateLeReapplyVisaProcessContracts = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    const data = await this.leWorkOrderService.generateLeReapplyVisaProcessContracts(batchId);
    return { success: true, data };
  };

  generateLeReapplyRecommendationLetters = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    const data = await this.leWorkOrderService.generateLeReapplyRecommendationLetters(batchId);
    return { success: true, data };
  };

  signLeReapplyVisaProcessContracts = async (req: UserRequest, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    const data = await this.leWorkOrderService.signVisaProcessContracts(
      batchId,
      req.file,
      { id: req.user!.id, name: req.user!.name, role: req.user!.role },
    );
    return { success: true, data };
  };

  signVisaGuaranteeLetter = async (req: UserRequest, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.leWorkOrderService.signVisaGuaranteeLetter(
      batchId,
      req.file,
      { id: req.user!.id, name: req.user!.name },
    );
    return { success: true, data };
  };

  signJobOrderLetter = async (req: UserRequest, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.leWorkOrderService.signJobOrderLetter(
      batchId,
      req.file,
      { id: req.user!.id, name: req.user!.name },
    );
    return { success: true, data };
  };

  getLeBatchDocumentUrls = async (req: Request, _res: Response) => {
    const { batchId } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.leWorkOrderService.getLeBatchDocumentUrls(batchId);

    return {
      success: true,
      data,
    };
  };

  uploadPoeaApprovedDoc = async (req: UserRequest, _res: Response) => {
    const { batchId, candidateId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const file = (req as unknown as { file?: Express.Multer.File }).file;
    if (!file) throw new ErrorHandler("POEA approved document file is required", 400);

    const clearanceDate = (req.body?.clearanceDate as string) || undefined;

    const data = await this.leWorkOrderService.uploadPoeaApprovedDoc(
      batchId,
      candidateId,
      file,
      clearanceDate,
    );

    return { success: true, data };
  };

  getLeOpenBatchesCandidates = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 10),
    );
    const search = (req.query.search as string)?.trim() || undefined;
    const entryType = (req.query.entryType as string)?.trim() || undefined;

    const data = await this.leWorkOrderService.getCandidatesFromAllOpenBatches(
      page,
      limit,
      search,
      entryType,
    );

    return {
      success: true,
      data,
    };
  };

  getOpenPcecBatches = async (_req: Request, _res: Response) => {
    const data = await this.pcecService.getOpenPcecBatches();

    return {
      success: true,
      data,
    };
  };

  generatePcecBatches = async (req: Request, _res: Response) => {
    const { leBatchId, batchId } = req.body;
    const { purpose } = req.query as { purpose?: string };

    let data;
    if (batchId) {
      if (purpose === "RENEWAL") {
        data = await this.pcecService.generatePcecBatchDocumentsRenewal(batchId);
      } else if (purpose === "RESTAMPING") {
        data = await this.pcecService.generatePcecBatchDocumentsRestamping(batchId);
      } else {
        data = await this.pcecService.generatePcecBatchDocuments(batchId);
      }
    } else {
      data = await this.pcecService.generatePcecBatchesFromLeBatch(leBatchId);
    }

    return {
      success: true,
      data,
    };
  };

  generateLePettyCash = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.pcecService.generateLePettyCash(batchId);

    return {
      success: true,
      data,
    };
  };

  generatePcecBatchDocuments = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.pcecService.generatePcecBatchDocuments(batchId);

    return {
      success: true,
      data,
    };
  };

  generatePcecVisaProcessContract = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.pcecService.generateVisaProcessContracts(batchId);

    return {
      success: true,
      data,
    };
  };

  approvePcecVisaProcessContracts = async (req: Request, _res: Response) => {
    const approvedBy = (req as UserRequest).user;
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const body = req.body ?? {};
    const signatureBase64 = body.signatureBase64 ?? null;
    const useProfileSignature = body.useProfileSignature === true;

    const data = await this.pcecService.approvePcecVisaProcessContracts(
      batchId,
      signatureBase64,
      approvedBy,
      useProfileSignature,
    );

    return { success: true, data };
  };

  generatePcecRestampRvApplications = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const data = await this.pcecService.generateRestampRvApplications(batchId);
    return { success: true, data };
  };

  generatePcecRecommendationLetter = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.pcecService.generateRecommendationLetters(batchId);

    return {
      success: true,
      data,
    };
  };

  getPcecBatches = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 10),
    );
    const search = (req.query.search as string)?.trim() || undefined;
    const statusParam = (req.query.status as string)?.toUpperCase();
    const status =
      statusParam === "OPEN" || statusParam === "APPROVED"
        ? statusParam
        : "all";
    const batchTypeParam = (req.query.batchType as string)?.toUpperCase();
    const batchType =
      batchTypeParam === "CANDIDATE" || batchTypeParam === "EMPLOYEE" || batchTypeParam === "DEPENDANT"
        ? batchTypeParam
        : undefined;
    const purposeParam = (req.query.purpose as string)?.toUpperCase();
    const purpose =
      purposeParam === "ONBOARDING" || purposeParam === "RENEWAL" || purposeParam === "RESTAMPING"
        ? purposeParam
        : undefined;
    const excludePurposeParam = (req.query.excludePurpose as string)?.toUpperCase();
    const excludePurpose =
      excludePurposeParam === "ONBOARDING" || excludePurposeParam === "RENEWAL" || excludePurposeParam === "RESTAMPING"
        ? excludePurposeParam
        : undefined;
    const divisionCode = (req.query.divisionCode as string)?.trim() || undefined;
    const subDivisionCode =
      (req.query.subDivisionCode as string)?.trim() || undefined;

    const result = await this.pcecService.getPcecBatchesPaginated(
      page,
      limit,
      search,
      status,
      batchType,
      purpose,
      divisionCode,
      subDivisionCode,
      excludePurpose,
    );

    return {
      success: true,
      data: result.batches,
      pagination: {
        page: result.page,
        limit: result.limit,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
      filterOptions: result.filterOptions,
    };
  };

  closeHcuBatch = async (req: Request, _res: Response) => {
    const { batchId, batchType } = req.params;

    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    if (
      !batchType ||
      (batchType !== "CANDIDATE" && batchType !== "EMPLOYEE" && batchType !== "DEPENDANT")
    ) {
      throw new ErrorHandler("batchType must be CANDIDATE, EMPLOYEE or DEPENDANT", 400);
    }

    const data = await this.hcuWorkOrderService.closeHcuBatch(batchId, batchType as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT");

    return {
      success: true,
      data,
    };
  };

  getHcuWorkOrderBatches = async (req: Request, _res: Response) => {
    const page = parseInt(req.query.page as string);
    const limit = parseInt(req.query.limit as string);
    const search = req.query.search as string;
    const status = req.query.status as "all" | "OPEN" | "CLOSED";

    const usePaginated =
      !isNaN(page) || !isNaN(limit) || search?.trim() || status;

    if (usePaginated) {
      const p = Math.max(1, !isNaN(page) ? page : 1);
      const l = Math.max(1, Math.min(100, !isNaN(limit) ? limit : 25));
      const result = await this.hcuWorkOrderService.getBatchesPaginated({
        page: p,
        limit: l,
        search: search?.trim() || undefined,
        status: status || undefined,
      });
      return {
        success: true,
        data: result.batches,
        pagination: {
          page: p,
          limit: l,
          totalCount: result.totalCount,
          totalPages: result.totalPages,
        },
      };
    }

    const data = await this.hcuWorkOrderService.getBatches();
    return {
      success: true,
      data,
    };
  };

  approveGeneralContracts = async (req: Request, _res: Response) => {
    let { employeeIds } = req.body;

    if (typeof employeeIds === "string") {
      try {
        employeeIds = JSON.parse(employeeIds);
      } catch {
        throw new ErrorHandler("employeeIds must be a valid JSON array", 400);
      }
    }

    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      throw new ErrorHandler("employeeIds must be a non-empty array", 400);
    }

    const file = req.file;
    const user = (req as UserRequest).user;

    const data = await this.visaDocumentService.approveGeneralContracts(
      employeeIds,
      file,
      { id: user.id, name: user.name },
    );

    return {
      success: true,
      data,
    };
  };

  getGeneralContractEmployees = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const status = req.query.status as "pending" | "approved" | undefined;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;

    const { employees, totalCount, totalPages } =
      await this.visaDocumentService.getGeneralContractEmployes(
        role as Role,
        status,
        { page, limit, search },
      );

    return {
      success: true,
      data: {
        items: employees,
        totalCount,
        page,
        limit,
        totalPages,
      },
    };
  };

  getGeneralContractPdfUrl = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;

    if (!employeeId) throw new ErrorHandler("candidateId is required", 400);

    const url =
      await this.visaDocumentService.getGeneralContractPdfUrl(employeeId);

    return {
      success: true,
      data: { url },
    };
  };

  checkExtendRvEligibility = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;

    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);

    const data = await this.extendRvService.checkEligibility(employeeId);

    return { success: true, data };
  };

  getPcecBatchEmployees = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const search = (req.query.search as string)?.trim() || undefined;
    const filterNoCoverLetter = req.query.filterNoCoverLetter === "true";

    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const data = await this.pcecService.getPcecBatchEmployees(
      batchId,
      page,
      limit,
      search,
      filterNoCoverLetter,
    );

    return {
      success: true,
      data,
    };
  };

  submitExtendRvRequest = async (req: Request, _res: Response) => {
    const {
      employeeId,
      contractEndDate,
      contractYears,
      residenceVisaApplicationType,
      residenceVisaValidityPeriod,
      residenceVisaExpiryDate,
    } = req.body as {
      employeeId: string;
      contractEndDate: string;
      contractYears: 1 | 2 | 3 | 4;
      residenceVisaApplicationType?: string | null;
      residenceVisaValidityPeriod?: string | null;
      residenceVisaExpiryDate?: string | null;
    };

    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);
    if (!contractEndDate)
      throw new ErrorHandler("contractEndDate is required", 400);

    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const data = await this.extendRvService.submitExtendRvRequest(
      employeeId,
      contractEndDate,
      user.id,
      { residenceVisaApplicationType, residenceVisaValidityPeriod, residenceVisaExpiryDate },
      contractYears,
    );

    return { success: true, data };
  };

  getRenewalEventsForApproval = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = req.query.search as string | undefined;

    const result = await this.extendRvService.getEventsForApproval(user.id, user.role as string, {
      page,
      limit,
      search,
    });

    return { success: true, ...result };
  };

  getRenewalEventsByDivision = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = req.query.search as string | undefined;

    const result = await this.extendRvService.getRenewalEventsByDivision(user.id, user.role as string, {
      page,
      limit,
      search,
    });

    return { success: true, ...result };
  };

  actOnRenewalApproval = async (req: Request, _res: Response) => {
    const { eventId } = req.params;
    const { action, comment } = req.body as {
      action: "APPROVE" | "REJECT";
      comment?: string;
    };

    if (!eventId) throw new ErrorHandler("eventId is required", 400);
    if (action !== "APPROVE" && action !== "REJECT")
      throw new ErrorHandler("action must be APPROVE or REJECT", 400);

    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const data = await this.extendRvService.actOnRenewalApproval(
      eventId,
      action,
      user.id,
      user.role as string,
      comment,
    );

    if (data.fullyApproved) {
      emitSidebarStatsUpdate([Role.VISA_TEAM_HEAD, Role.VISA_TEAM], { pcecOpenBatches: 1 });
    }

    return { success: true, message: data.message, data };
  };

  bulkSubmitExtendRvRequests = async (req: Request, res: Response) => {
    const { items } = req.body as BulkSubmitExtendRvInput;

    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const data = await this.extendRvService.bulkSubmitExtendRvRequests(items, user.id);

    return { success: true, data };
  };

  getRenewalTracker = async (req: Request, res: Response) => {
    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const data = await this.renewalTrackerService.getTracker(
      user.id,
      user.role as string,
      req.query as unknown as RenewalTrackerQuery,
    );

    return { success: true, data };
  };

  bulkApproveRenewals = async (req: Request, res: Response) => {
    const { eventIds, comment } = req.body as BulkApproveRenewalInput;

    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const data = await this.extendRvService.bulkApproveRenewals(
      eventIds,
      user.id,
      user.role as string,
      comment,
    );

    if (data.fullyApprovedCount > 0) {
      emitSidebarStatsUpdate([Role.VISA_TEAM_HEAD, Role.VISA_TEAM], {
        pcecOpenBatches: data.fullyApprovedCount,
      });
    }

    return { success: true, data };
  };

  reapplyRenewalEvent = async (req: Request, res: Response) => {
    const { eventId } = req.params;

    if (!eventId) throw new ErrorHandler("eventId is required", 400);

    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const data = await this.extendRvService.reapplyRenewalEvent(eventId, user.id, user.role);

    return { success: true, data };
  };

  closeDieRequestBatch = async (req: Request, res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);
    const data = await this.dieRequestService.closeEmployeeBatch(batchId);
    return { success: true, data };
  };

  uploadPcecCoverLetterBulk = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    let candidateIds: string[] = [];
    let employeeIds: string[] = [];
    if (req.body.candidateIds) {
      candidateIds = typeof req.body.candidateIds === "string"
        ? JSON.parse(req.body.candidateIds)
        : req.body.candidateIds;
    }
    if (req.body.employeeIds) {
      employeeIds = typeof req.body.employeeIds === "string"
        ? JSON.parse(req.body.employeeIds)
        : req.body.employeeIds;
    }

    const dependantOnly = req.query.dependantOnly === "true" || req.body.dependantOnly === "true";
    const user = (req as UserRequest).user;

    const data = await this.dieRequestService.uploadPcecCoverLetterBulk(
      batchId,
      req.file,
      { candidateIds, employeeIds, dependantOnly },
      user?.id,
    );

    return { success: true, data };
  };

  removeDieBatchEntry = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const { candidateId, employeeId, reason } = req.body;
    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 401);

    const data = await this.dieRequestService.removeDieBatchEntry(
      batchId,
      { candidateId, employeeId, reason },
      { id: user.id, role: user.role as string },
    );

    return { success: true, data };
  };

  moveDieBatchEntry = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    const { targetBatchId, candidateId, employeeId, keepCoverLetter, reason } = req.body;
    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 401);

    const data = await this.dieRequestService.moveDieBatchEntry(
      batchId,
      { targetBatchId, candidateId, employeeId, keepCoverLetter, reason },
      { id: user.id, role: user.role as string },
    );

    return { success: true, data };
  };

  getOpenDieBatches = async (req: Request, _res: Response) => {
    const batchType = req.query.batchType as string | undefined;
    const data = await this.dieRequestService.getOpenDieBatches(batchType);
    return { success: true, data };
  };
}
