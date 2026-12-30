import { DivisionDashboardStatsService } from "../services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../validators/divisionDashboardStats.schema";
import { Request, Response } from "express";
import { CandidateService } from "../services/candidate.service";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { DivisionService } from "../services/division.service";
import { MarkInductionCompleteInput } from "../validators/markInductionComplete.schema";
import { BulkInductionBookingInput } from "../validators/bulkInductionBooking.schema";
import { Role } from "../../../config/roles";

export class CandidateController extends BaseController {
  private candidateService = new CandidateService();
  private dashboardStatsService = new DivisionDashboardStatsService();
  private divisionService = new DivisionService();

  getById = async (req: Request, _res: Response) => {
    const candidate = await this.candidateService.getCandidateById(
      req.params.id,
      (req as UserRequest).user,
    );
    return {
      success: true,
      data: candidate,
    };
  };

  markInductionComplete = async (req: Request, _res: Response) => {
    const { id: candidateId } = req.params;
    const payload = req.body as MarkInductionCompleteInput;
    const user = (req as UserRequest).user;

    const candidate = await this.candidateService.markInductionComplete(
      candidateId,
      payload,
      user ? { id: user.id, role: user.role } : undefined,
    );

    return {
      success: true,
      message: payload.inductionCompleted
        ? "Induction marked as completed"
        : "Induction completion cleared",
      data: candidate,
    };
  };

  bulkInductionBooking = async (req: Request, _res: Response) => {
    const payload = req.body as BulkInductionBookingInput;
    const user = (req as UserRequest).user;

    const result = await this.candidateService.bulkInductionBooking(
      payload,
      user ? { id: user.id, role: user.role } : undefined,
    );

    return {
      success: true,
      message: "Induction booking successfully completed",
      data: result,
    };
  };

  getInductionCandidates = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const candidates =
      await this.candidateService.getInductionCandidatesForOnboarding(
        user ? { id: user.id, role: user.role } : undefined,
      );

    return {
      success: true,
      data: candidates,
    };
  };

  delete = async (req: Request, _res: Response) => {
    await this.candidateService.deleteCandidate(req.params.id);
    return {
      success: true,
    };
  };

  getCandidatesPaginated = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "10"), 10) || 10));
    const search = req.query.search ? String(req.query.search).trim() : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;
    const divisionCode = req.query.divisionCode ? String(req.query.divisionCode) : undefined;
    const subdivisionCode = req.query.subdivisionCode
      ? String(req.query.subdivisionCode)
      : undefined;
    const employmentType = req.query.employmentType ? String(req.query.employmentType) : undefined;

    // Created date range (day / month filter) — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Clicked a dashboard stat card: only the candidates behind that card + day.
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    const onlyIds =
      statsCard && statsDate
        ? await this.dashboardStatsService.getOnboardingRoleCardCandidateIds(
          role,
          statsCard,
          statsDate,
        )
        : undefined;

    const result = await this.candidateService.getOnboardingReviewerCandidatesPaginated(role, {
      onlyIds,
      page,
      limit,
      search,
      status,
      divisionCode,
      subdivisionCode,
      employmentType,
      createdFrom,
      createdTo,
    });

    return { success: true, ...result };
  };

  getCandidatesMetadataForReviewer = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const data = await this.candidateService.getOnboardingReviewerCandidatesMetadata(role);
    return { success: true, data };
  };

  getAllCandidates = async (req: Request, _res: Response) => {
    const { id: userId, role, email: _email } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined; // PENDING , APPROVED, REVERTED
    if (
      status &&
      ![
        ApprovalAction.PENDING,
        ApprovalAction.APPROVED,
        ApprovalAction.REJECTED,
        ApprovalAction.RETURNED,
        ApprovalAction.CANCELLED,
        ApprovalAction.RESUBMITTED,
      ].includes(status as ApprovalAction)
    ) {
      throw new ErrorHandler("Invalid status value", 400);
    }

    const candidates = await this.candidateService.getAllCandidateForOnboarding(
      userId,
      role,
      status
    );

    return {
      success: true,
      data: candidates,
    };
  };

  submitCandidateForm = async (req: Request, _res: Response) => {
    const { id: userId, role, email: _email } = (req as UserRequest).user;
    const { candidateId } = req.params;
    const candidate = await this.candidateService.submitCandidateForm(
      userId,
      role,
      candidateId
    );
    return {
      success: true,
      data: candidate,
    };
  };

  uploadFiles = async (req: Request, _res: Response) => {
    const { id: userId, role, email } = (req as UserRequest).user;
    const files = req.files as {
      bankDetails?: Express.Multer.File[];
      addressProof?: Express.Multer.File[];
      policeClearance?: Express.Multer.File[];
      otherDocuments?: Express.Multer.File[];
      [key: string]: Express.Multer.File[] | undefined;
    };

    if (!files || Object.keys(files).length === 0) {
      throw new ErrorHandler("No files were uploaded", 400);
    }

    // Extract visaImmigrationId body fields sent as `${fieldname}_visaId`
    const body = req.body as Record<string, string>;
    const visaIdMap: Record<string, string> = {};
    for (const [key, value] of Object.entries(body)) {
      if (key.endsWith("_visaId") && value) {
        visaIdMap[key.replace(/_visaId$/, "")] = value;
      }
    }

    await this.candidateService.uploadFiles(email, userId, role, files, visaIdMap);

    return {
      success: true,
      message: "Files uploaded successfully",
    };
  };

  approve = async (req: Request, _res: Response) => {
    // const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user; // if you use auth middleware

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const signatureFile = req.file;
    const result = await this.candidateService.approve(approvedBy, comment, signatureFile);

    return {
      success: true,
      message: "Candidate approved by division head",
      data: result,
    };
  };

  reject = async (req: Request, _res: Response) => {
    // const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = (req as UserRequest).user; // if you use auth middleware

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.candidateService.reject(rejectedBy, comment);

    return {
      success: true,
      message: "Candidate rejected by division head",
      data: result,
    };
  };

  getAllOfferAcceptedCandidates = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const status = (req.query.status as "all" | "confirmed" | "pending") ?? "all";
    const divisionCode = req.query.divisionCode as string | undefined;
    const subdivisionCode = req.query.subdivisionCode as string | undefined;
    const all = req.query.all === "true" || req.query.all === "1";

    const result = await this.candidateService.getAllOfferAcceptedCandidates(
      userId,
      role,
      { page, limit, search, status, divisionCode, subdivisionCode, all },
    );

    return {
      success: true,
      ...result,
    };
  };

  /** GET onboarding role dashboard stats: day / month / year counts */
  getOnboardingRoleDashboardStats = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const data =
      await this.dashboardStatsService.getOnboardingRoleDashboardStats(
        role,
        req.query as DivisionDashboardStatsQueryInput,
      );
    return { success: true, data };
  };

  getOnboardingReviewerDashboardSummary = async (
    req: Request,
    _res: Response
  ) => {
    const { id: userId, role } = (req as UserRequest).user;
    const summary =
      await this.candidateService.getOnboardingReviewerDashboardSummary(
        userId,
        role
      );
    return {
      success: true,
      data: summary,
    };
  };

  getOnboardingApproverDashboardSummary = async (
    req: Request,
    _res: Response
  ) => {
    const { id: userId, role } = (req as UserRequest).user;
    const summary =
      await this.candidateService.getOnboardingApproverDashboardSummary(
        userId,
        role
      );
    return {
      success: true,
      data: summary,
    };
  };

  getCandidate = async (req: Request, _res: Response) => {
    const { id: userId, role: _role, email } = (req as UserRequest).user;

    const candidates = await this.candidateService.getCandidateByEmail(
      userId,
      email
    );

    return {
      success: true,
      data: candidates,
    };
  };

  getApplicationStatus = async (req: Request, _res: Response) => {
    const { email } = (req as UserRequest).user;
    if (!email) throw new ErrorHandler("User not found", 400);

    const status = await this.candidateService.getApplicationStatus(email);

    return {
      success: true,
      data: status,
    };
  };

  getOfferLetter = async (req: Request, res: Response) => {
    const { email } = (req as UserRequest).user;
    if (!email) throw new ErrorHandler("User not found", 400);

    // console.log("Email:", email);

    const candidate = await this.candidateService.getCandidateByEmail(
      "",
      email
    );
    // console.log("Candidate:", candidate);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const { stream, contentType, contentLength } =
      await this.candidateService.getOfferLetterByCandidate(candidate.id);

    const candidateName =
      (candidate as { fullName?: string; name?: string }).fullName ??
      (candidate as { fullName?: string; name?: string }).name ??
      "offer-letter";
    const safeFilename = candidateName
      .replace(/[^a-zA-Z0-9\s_-]/g, "")
      .replace(/\s+/g, "_")
      .trim() || "offer-letter";
    const filename = `Offer_Letter_${safeFilename}.pdf`;

    res.setHeader("Content-Type", contentType ?? "application/pdf");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    stream.pipe(res);
  };

  updateCandidateForm = async (req: Request, _res: Response) => {
    const { email } = (req as UserRequest).user;
    if (!email) throw new ErrorHandler("User not found", 400);

    const updated = await this.candidateService.updateCandidateForm(
      email,
      req.body
    );

    return {
      success: true,
      message: "Candidate form updated successfully",
      data: updated,
    };
  };

  getAllDocuments = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const { role } = (req as UserRequest).user;
    const documents = await this.candidateService.getAllDocuments(candidateId, role);

    return {
      success: true,
      data: documents,
    };
  };

  updateDocument = async (req: Request, _res: Response) => {
    const { candidateId, documentId } = req.params;
    const { id: userId, role } = (req as UserRequest).user;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!documentId) throw new ErrorHandler("Document ID is required", 400);

    const file = req.file;
    if (!file) throw new ErrorHandler("File is required", 400);

    const { documentType } = req.body;

    const updated = await this.candidateService.updateDocument(
      candidateId,
      documentId,
      userId,
      role,
      file,
      documentType
    );

    return {
      success: true,
      message: "Document updated successfully",
      data: updated,
    };
  };

  replaceDocumentAsSuperAdmin = async (req: Request, _res: Response) => {
    const { candidateId, documentId } = req.params;
    const { id: userId, role } = (req as UserRequest).user;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!documentId) throw new ErrorHandler("Document ID is required", 400);

    const file = req.file;
    if (!file) throw new ErrorHandler("File is required", 400);

    const updated = await this.candidateService.replaceDocumentAsSuperAdmin(
      candidateId,
      documentId,
      userId,
      role,
      file,
    );

    return {
      success: true,
      message: "Document replaced successfully",
      data: updated,
    };
  };

  updateProfilePhoto = async (req: Request, _res: Response) => {
    const { documentId } = req.params;
    const { id: userId, role, email } = (req as UserRequest).user;

    if (!documentId) {
      throw new ErrorHandler("Document ID is required", 400);
    }

    const file = req.file;
    if (!file) {
      throw new ErrorHandler("File is required", 400);
    }

    const updated = await this.candidateService.updateProfilePhoto(
      documentId,
      userId,
      role,
      email,
      file,
    );

    return {
      success: true,
      message: "Profile photo updated successfully",
      data: updated,
    };
  };

  addDocument = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { id: userId, role } = (req as UserRequest).user;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const file = req.file;
    if (!file) throw new ErrorHandler("File is required", 400);

    const { documentType } = req.body;
    if (!documentType) throw new ErrorHandler("Document type is required", 400);

    const document = await this.candidateService.addDocument(
      candidateId,
      userId,
      role,
      file,
      documentType
    );

    return {
      success: true,
      message: "Document added successfully",
      data: document,
    };
  };

  /** Offer letter for onboarding reviewer: only when candidate accepted and Division ER marked joined. */
  getOfferLetterForOnboardingReviewer = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const { stream, contentType, contentLength } =
      await this.candidateService.getOfferLetterForOnboardingReviewer(
        candidateId,
        req.user?.name
      );

    res.setHeader("Content-Type", contentType ?? "application/pdf");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }
    res.setHeader("Content-Disposition", "inline; filename=offer-letter.pdf");
    stream.pipe(res);
  };

  getHcuClearedAndLeVisaIssuedCandidates = async (_req: Request, _res: Response) => {
    const data = await this.candidateService.getHcuClearedAndLeVisaIssuedCandidates();

    return {
      success: true,
      data,
    };
  };

  getLeVisaIssuedCandidatesWithPendingInviteLetter = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const designation = req.query.designation as string | undefined;

    const data =
      await this.candidateService.getLeVisaIssuedCandidatesWithPendingInviteLetter({
        page,
        limit,
        search,
        designation,
      });

    return {
      success: true,
      data,
    };
  };

  getRvVisaIssuedCandidatesWithPendingApproval = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const designation = req.query.designation as string | undefined;

    const data =
      await this.candidateService.getRvVisaIssuedCandidatesWithPendingApproval({
        page,
        limit,
        search,
        designation,
      });

    return {
      success: true,
      data,
    };
  };

  getRvVisaIssuedCandidatesWithApprovedRvRequest = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const designation = req.query.designation as string | undefined;

    const data =
      await this.candidateService.getRvVisaIssuedCandidatesWithApprovedRvRequest({
        page,
        limit,
        search,
        designation,
      });

    return {
      success: true,
      data,
    };
  };

  getLeVisaIssuedCandidatesWithApprovedInviteLetter = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const designation = req.query.designation as string | undefined;

    const data =
      await this.candidateService.getLeVisaIssuedCandidatesWithApprovedInviteLetter({
        page,
        limit,
        search,
        designation,
      });

    return {
      success: true,
      data,
    };
  };

  getInvitationLetterDownloadUrl = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const url = await this.candidateService.getInvitationLetterDownloadUrl(candidateId);
    return {
      success: true,
      data: { url },
    };
  };

  getDependents = async (req: Request, _res: Response) => {
    const { email } = (req as UserRequest).user;
    if (!email) throw new ErrorHandler("User not found", 400);

    const dependents = await this.candidateService.getDependentsByEmail(email);

    return {
      success: true,
      data: dependents,
    };
  };

  uploadEntryVisaEmbassyStamp = async (req: Request, _res: Response) => {
    const { email } = (req as UserRequest).user;
    if (!email) throw new ErrorHandler("User not found", 400);

    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const candidateFile = files?.["entryVisaEmbassyStamp"]?.[0];
    if (!candidateFile) throw new ErrorHandler("Entry visa file is required", 400);

    const candidate = await this.candidateService.getCandidateByEmail("", email);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const dependentFiles: Record<string, Express.Multer.File> = {};
    for (const relation of ["SPOUSE", "CHILD", "DEPENDENT"]) {
      const depFile = files?.[`entryVisaEmbassyStamp_${relation}`]?.[0];
      if (depFile) dependentFiles[relation] = depFile;
    }

    const result = await this.candidateService.uploadEntryVisaEmbassyStamp(
      (candidate as { id: string }).id,
      candidateFile,
      dependentFiles
    );

    return {
      success: true,
      message: "Entry visa with embassy stamp uploaded successfully",
      data: result,
    };
  };

  uploadPcecCoverLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const file = req.file;
    if (!file) throw new ErrorHandler("Cover letter file is required", 400);

    const { dieRequestBatchId } = req.body;

    const result = await this.candidateService.uploadPcecCoverLetter(
      candidateId,
      dieRequestBatchId,
      file,
    );

    return {
      success: true,
      message: "PCEC cover letter uploaded and candidate marked as PCEC cleared",
      data: result,
    };
  };

  cancelOrWithdraw = async (req: Request, _res: Response) => {
    const { id: candidateId } = req.params;
    const { reason, type } = req.body as {
      reason: string;
      type?: "CANCEL" | "WITHDRAW";
    };
    const actedBy = (req as UserRequest).user;

    if (!actedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.candidateService.cancelOrWithdrawCandidate(
      candidateId,
      actedBy,
      reason,
      type ?? "CANCEL",
    );

    return {
      success: true,
      message: result.message,
      data: result,
    };
  };

  reopenCandidate = async (req: Request, res: Response) => {
    const { id: candidateId } = req.params;
    const { reason } = req.body as { reason: string };
    const actedBy = (req as UserRequest).user;

    if (!actedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.candidateService.reopenCandidate(
      candidateId,
      reason,
      actedBy,
    );

    return {
      success: true,
      message: result.message,
      data: result,
    };
  };

  restoreCandidate = async (req: Request, res: Response) => {
    const { id: candidateId } = req.params;
    const { reason } = (req.body ?? {}) as { reason?: string };
    const actedBy = (req as UserRequest).user;

    if (!actedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.candidateService.restoreCandidate(
      candidateId,
      actedBy,
      { reason },
    );

    return {
      success: true,
      message: result.message,
      data: result,
    };
  };

  getCancelOrWithdrawApprovals = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const category = req.query.category as "REOPEN" | "CANCEL_WITHDRAW" | undefined;
    const { requests, pagination } =
      await this.candidateService.getPendingCancelOrWithdrawApprovals(userId, role as Role, { page, limit, category });
    return { success: true, data: requests, pagination };
  };

  actOnCancelOrWithdrawApproval = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const { requestId } = req.params;
    const { action, comment } = req.body as { action: "APPROVE" | "REJECT"; comment?: string };
    const result = await this.candidateService.actOnCancelOrWithdrawApproval(
      requestId,
      action,
      { id: userId, role: role as Role },
      comment,
    );
    return { success: true, ...result };
  };
}
