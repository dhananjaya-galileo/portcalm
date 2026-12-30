import { Request, Response } from "express";
import { CandidateService } from "../services/candidate.service";
import { BaseController } from "../../../core/BaseController";
// import { ApprovalWorkflowService } from "../services/approvalWorkflow.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import {
  SeniorManagerHrService,
  SignatoryDocumentQuery,
} from "../services/seniorManagerHr.service";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { Role } from "../../../config/roles";

const MAX_SIGNATORY_DOCUMENT_PAGE_LIMIT = 100;

/** Sanitizes the raw ?search/?documentType/?page/?limit query string into bounded values. */
function parseSignatoryDocumentQuery(query: Request["query"]): SignatoryDocumentQuery {
  const search = typeof query.search === "string" ? query.search.slice(0, 200) : undefined;
  const documentType =
    typeof query.documentType === "string" ? query.documentType.slice(0, 100) : undefined;

  const rawPage = Number(query.page);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;

  const rawLimit = Number(query.limit);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), MAX_SIGNATORY_DOCUMENT_PAGE_LIMIT)
      : 10;

  return { search, documentType, page, limit };
}

export class SeniorManagerHrController extends BaseController {
  private candidateService = new CandidateService();
  private workflowService = new SeniorManagerHrService();

  getOfferLetter = async (req: Request, res: Response) => {
    const { candidateId } = req.params;

    const { stream, contentType, contentLength } =
      await this.candidateService.getOfferLetter(candidateId);

    res.setHeader("Content-Type", contentType ?? "application/pdf");

    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }

    res.setHeader("Content-Disposition", "inline; filename=offer-letter.pdf");

    stream.pipe(res);
  };

  getPendingSignatoryDocuments = async (req: Request, _res: Response) => {
    const role = (req as UserRequest).user?.role as string;
    const { data, pagination, documentTypes } =
      await this.workflowService.getPendingSignatoryDocuments(
        role,
        parseSignatoryDocumentQuery(req.query),
      );
    return { success: true, data, pagination, documentTypes };
  };

  getApprovedSignatoryDocuments = async (req: Request, _res: Response) => {
    const role = (req as UserRequest).user?.role as string;
    const { data, pagination, documentTypes } =
      await this.workflowService.getApprovedSignatoryDocuments(
        role,
        parseSignatoryDocumentQuery(req.query),
      );
    return { success: true, data, pagination, documentTypes };
  };

  bulkSignAndApproveSignatoryDocuments = async (req: Request, res: Response) => {
    const signer = { ...(req as UserRequest).user };
    if (!signer) throw new ErrorHandler("User not found", 400);

    const items = req.body.items; // already validated and deduplicated by validateBulkSign

    let signedFile: Express.Multer.File | undefined;
    if (req.files) {
      const files = req.files as { signedImg?: Express.Multer.File[] };
      signedFile = files.signedImg?.[0];
    }

    const data = await this.workflowService.bulkSignAndApproveSignatoryDocuments(
      items,
      signer as { id: string; role: string; email: string; name: string },
      signedFile,
    );

    return {
      success: data.failed === 0,
      message:
        data.failed === 0
          ? `${data.succeeded} document(s) signed and approved successfully`
          : `${data.succeeded} succeeded, ${data.failed} failed`,
      data,
    };
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateIds, comment } = req.body;
    const approvedBy = { ...(req as UserRequest).user };

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    if (approvedBy.role === Role.GENERAL_HR_MANAGER) {
      approvedBy.role = Role.SENIOR_MANAGER_HR;
    }

    // signedImg is optional: when omitted, service uses signature from approver's profile
    let signedFile: Express.Multer.File | undefined;
    if (req.files) {
      const files = req.files as { signedImg?: Express.Multer.File[] };
      signedFile = files.signedImg?.[0];
    }

    const summary = await this.workflowService.seniorManagerApprove(
      Array.isArray(candidateIds) ? candidateIds : [candidateIds],
      approvedBy,
      comment,
      signedFile,
      req.user?.name
    );

    return {
      success: true,
      message: "Bulk approval processed",
      data: summary,
    };
  };

  // contract approval

  contractApprove = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = { ...(req as UserRequest).user };

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    if (approvedBy.role === Role.GENERAL_HR_MANAGER) {
      approvedBy.role = Role.SENIOR_MANAGER_HR;
    }

    let signedFile: Express.Multer.File | undefined;
    if (req.files) {
      const files = req.files as { signedImg?: Express.Multer.File[] };
      signedFile = files.signedImg?.[0];
    }

    await this.workflowService.seniorManagerContractApprove(
      candidateId,
      approvedBy,
      comment,
      signedFile,
    );

    return {
      success: true,
      message: "Candidate contract approved by division head",
      // data: result,
    };
  };

  reject = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = { ...(req as UserRequest).user };

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    if (rejectedBy.role === Role.GENERAL_HR_MANAGER) {
      rejectedBy.role = Role.SENIOR_MANAGER_HR;
    }

    const result = await this.workflowService.reject(
      candidateId,
      rejectedBy,
      comment,
    );

    return {
      success: true,
      message: "Candidate rejected by division head",
      data: result,
    };
  };

  requestCorrection = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = { ...(req as UserRequest).user };

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    if (rejectedBy.role === Role.GENERAL_HR_MANAGER) {
      rejectedBy.role = Role.SENIOR_MANAGER_HR;
    }

    const result = await this.workflowService.requestCorrection(
      candidateId,
      rejectedBy,
      comment,
    );

    return {
      success: true,
      message: "Candidate rejected by division head",
      data: result,
    };
  };

  bulkRequestCorrection = async (req: Request, _res: Response) => {
    const { candidateIds, targetRole, comment } = req.body;
    const rejectedBy = { ...(req as UserRequest).user };

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    if (rejectedBy.role === Role.GENERAL_HR_MANAGER) {
      rejectedBy.role = Role.SENIOR_MANAGER_HR;
    }

    const result = await this.workflowService.bulkRequestCorrection(
      candidateIds,
      rejectedBy,
      targetRole,
      comment,
    );

    return {
      success: true,
      message: "Correction requested for selected candidates",
      data: result,
    };
  };

  getSidebarStats = async (_req: Request, _res: Response) => {
    const data = await this.workflowService.getSidebarStats();

    // 📊 Broadcast live updates to all executives (GM, CEO, COO, SM HR)
    emitSidebarStatsUpdate([Role.GM, Role.CEO, Role.COO, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER], data);

    return {
      success: true,
      data,
    };
  };
}
