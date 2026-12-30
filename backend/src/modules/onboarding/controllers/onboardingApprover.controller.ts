import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
// import { ApprovalWorkflowService } from "../services/approvalWorkflow.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { OnboardingApproverService } from "../services/onboarding.approver.service";

export class OnboardingApproverController extends BaseController {
  private service = new OnboardingApproverService();

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    const candidate = await this.service.getReview(candidateId);
    // console.log(candidateId);

    return candidate;
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user; // if you use auth middleware

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.service.approve(candidateId, approvedBy, comment);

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

    const result = await this.service.reject(candidateId, rejectedBy, comment);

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

    const result = await this.service.requestCorrection(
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
}
