import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
// import { ApprovalWorkflowService } from "../services/approvalWorkflow.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { GmService } from "../services/gm.service";
import { Role } from "../../../config/roles";

export class GmController extends BaseController {
  private service = new GmService();

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    const candidate = await this.service.getReview(candidateId);
    // console.log(candidateId);

    return candidate;
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    // console.log("candidateid", candidateId);
    const approvedBy = { ...(req as UserRequest).user };

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    if (approvedBy.role === Role.GENERAL_HR_MANAGER) {
      approvedBy.role = Role.GM;
    }

    let signedFile;
    if (req.files) {
      const files = req.files as {
        signedImg?: Express.Multer.File[];
      };

      // console.log("files", files);

      signedFile = files.signedImg?.[0];

      // console.log("singleImage:", signedFile);
    }

    await this.service.GmApprove(
      candidateId,
      approvedBy,
      comment,
      signedFile,
    );

    return {
      success: true,
      message: "Contract approved successfully",
      // data: result,
    };
  };

  reject = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = { ...(req as UserRequest).user };

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    if (rejectedBy.role === Role.GENERAL_HR_MANAGER) {
      rejectedBy.role = Role.GM;
    }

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
    const rejectedBy = { ...(req as UserRequest).user };

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    if (rejectedBy.role === Role.GENERAL_HR_MANAGER) {
      rejectedBy.role = Role.GM;
    }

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

  bulkApprove = async (req: Request, _res: Response) => {
    // Body is validated by GmBulkApproveSchema on the route.
    const { candidateIds, comment } = req.body as {
      candidateIds: string[];
      comment?: string;
    };
    const approvedBy = { ...(req as UserRequest).user };

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    if (approvedBy.role === Role.GENERAL_HR_MANAGER) {
      approvedBy.role = Role.GM;
    }

    let signedFile: Express.Multer.File | undefined;
    if (req.files) {
      const files = req.files as {
        signedImg?: Express.Multer.File[];
      };
      signedFile = files.signedImg?.[0];
    }

    const summary = await this.service.bulkGmApprove(
      candidateIds,
      approvedBy as { id: string; role: Role; email: string; name: string },
      comment,
      signedFile,
    );

    return {
      success: true,
      message: "Bulk approval processed",
      data: summary,
    };
  };

  getEmployeeContract = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    // console.log("candidateId", candidateId);
    // const { comment } = req.body;
     // if you use auth middleware

    const { stream, contentType, contentLength } =
      await this.service.getEmployeeContract(candidateId);

    res.setHeader("Content-Type", contentType ?? "application/pdf");

    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }

    res.setHeader("Content-Disposition", "inline; filename=CONTRACT-GEN.pdf");

    stream.pipe(res);
  };
}
