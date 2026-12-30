import { prepareEmbassySelections } from "../../embassy/embassy.selection";
import { Request, Response } from "express";
import { UserRequest } from "../../../types/express";
import { OfferLetterChangeRequestService } from "../services/offerLetterChangeRequest.service";
import { CandidateMapper } from "../dtos/candidate.mapper";

export class OfferLetterChangeRequestController {
  private service = new OfferLetterChangeRequestService();

  submit = async (req: Request, _res: Response) => {
    const actor = (req as UserRequest).user;
    const { changeType, requestedDetails } = req.body;
    return this.service.submitByCandidate(actor, { changeType, requestedDetails });
  };

  getMyActiveRequest = async (req: Request, _res: Response) => {
    const actor = (req as UserRequest).user;
    const data = await this.service.getMyActiveRequest(actor.email);
    return { success: true, data };
  };

  getActiveRequestForCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const data = await this.service.getActiveRequestForCandidate(candidateId);
    return { success: true, data };
  };

  editAndAdvance = async (req: Request, _res: Response) => {
    const actor = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { comment, ...candidateData } = req.body;
    // Same embassy rules as the Division ER update (PP-1373)
    candidateData.visaImmigration = await prepareEmbassySelections(
      candidateData.visaImmigration,
      actor.role,
    );
    const candidateUpdateData = CandidateMapper.toUpdateInput(candidateData);
    return this.service.editAndAdvanceByCreator(
      candidateId,
      actor,
      candidateUpdateData,
      comment,
    );
  };

  reject = async (req: Request, res: Response) => {
    const actor = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { comment } = req.body;
    return this.service.rejectChangeRequest(candidateId, actor, comment);
  };
}
