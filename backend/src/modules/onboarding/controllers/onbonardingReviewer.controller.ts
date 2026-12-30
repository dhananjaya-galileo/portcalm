import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
// import { ApprovalWorkflowService } from "../services/approvalWorkflow.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { OnboardingReviewerService } from "../services/onboarding.reviewer.service";

export class OnboardingReviewerController extends BaseController {
  private onboardingReviewerService = new OnboardingReviewerService();

  getSidebarStats = async (_req: Request, _res: Response) => {
    const data = await this.onboardingReviewerService.getSidebarStats();
    return {
      success: true,
      data,
    };
  };

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    const candidate = await this.onboardingReviewerService.getReview(candidateId);
    // console.log(candidateId);

    return candidate;
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user; // if you use auth middleware

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.onboardingReviewerService.approve(candidateId, approvedBy, comment);

    return {
      success: true,
      message: "Candidate approved by division head",
      data: result,
    };
  };

  reject = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = (req as UserRequest).user; // if you use auth middleware

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.onboardingReviewerService.reject(candidateId, rejectedBy, comment);

    return {
      success: true,
      message: "Candidate rejected by division head",
      data: result,
    };
  };

  requestCorrection = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = (req as UserRequest).user; // if you use auth middleware

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.onboardingReviewerService.requestCorrection(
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

  confirmOnboardingReviewer = async (req: Request, res: Response) => {
    const { candidateId } = req.params;

    const result = await this.onboardingReviewerService.confirmOnboardingReviewer(candidateId, req.user?.name);

    res.status(200).json({
      message: "Onboarding reviewer confirmed candidate",
      data: result,
    });
  };

  updateJoiningDate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { joiningDate } = req.body;

    const result = await this.onboardingReviewerService.updateJoiningDate(
      candidateId,
      joiningDate,
    );

    return {
      success: true,
      message: "Joining date updated",
      data: result,
    };
  };
}
