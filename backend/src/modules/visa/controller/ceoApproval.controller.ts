import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { CeoService } from "../services/ceoApproval.service";
import { PcecService } from "../services/pcec.service";

export class CEOController extends BaseController {
  private service = new CeoService();
  private pcecService = new PcecService();

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    const candidate = await this.service.getReview(candidateId);

    return candidate;
  };

  getAllCandidates = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined;

    if (
      status &&
      ![
        ApprovalAction.PENDING,
        ApprovalAction.APPROVED,
        ApprovalAction.REJECTED,
        ApprovalAction.RETURNED,
        ApprovalAction.CANCELLED,
        ApprovalAction.RESUBMITTED
      ].includes(status)
    ) {
      throw new ErrorHandler("Invalid status value", 400);
    }

    const candidates = await this.service.getAllCandidateForOnboarding(
      userId,
      role,
      status,
    );

    return {
      success: true,
      data: candidates,
    };
  };

  async getOpenPcecBatches(req: Request, _res: Response) {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string)?.trim() || undefined;
    const statusParam = (req.query.status as string)?.toUpperCase();
    const status =
      statusParam === "OPEN" || statusParam === "APPROVED" ? statusParam : "all";

    const result = await this.pcecService.getPcecBatchesPaginated(
      page,
      limit,
      search,
      status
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
  }

  async approvePcecBatch(req: Request, _res: Response) {
    const { pcecBatchId } = req.params;
    const { signatureBase64, useProfileSignature } = req.body;
    const approvedBy = (req as UserRequest).user;

    if (!signatureBase64 && !useProfileSignature) {
      throw new ErrorHandler("CEO signature is required (upload file or use profile signature)", 400);
    }

    const result = await this.pcecService.approvePcecBatch(
      pcecBatchId,
      signatureBase64,
      approvedBy,
      useProfileSignature === true
    );

    return {
      success: true,
      message: "PCEC batch approved successfully",
      data: result,
    };
  }

  async bulkApprovePcecBatches(req: Request, res: Response) {
    const { pcecBatchIds, signatureBase64, useProfileSignature } = req.body;
    const approvedBy = (req as UserRequest).user;

    const result = await this.pcecService.bulkApprovePcecBatches(
      pcecBatchIds,
      signatureBase64 ?? null,
      approvedBy,
      useProfileSignature === true
    );

    return {
      success: result.approved.length > 0,
      message: `${result.approved.length} of ${pcecBatchIds.length} PCEC batch(es) approved`,
      data: result,
    };
  }

  async getSidebarStats(req: Request, res: Response) {
    const data = await this.service.getSidebarStats();

    return {
      success: true,
      data,
    };
  }
}
