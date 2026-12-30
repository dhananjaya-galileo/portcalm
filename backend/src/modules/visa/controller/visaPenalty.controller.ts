import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { VisaPenaltyService } from "../services/visaPenalty.service";
import { ListVisaPenaltiesQuery } from "../validators/visaPenalty.schema";

export class VisaPenaltyController extends BaseController {
  private service = new VisaPenaltyService();

  setDieSubmissionDate = async (req: Request, res: Response) => {
    const data = await this.service.setDieSubmissionDate(req.params.visaImmigrationId, req.body);
    return {
      success: true,
      message:
        data.warning ??
        (data.penalty ? "DIE submission date saved. A penalty applies." : "DIE submission date saved."),
      data,
    };
  };

  setBalancePeriodDieSubmissionDate = async (req: Request, res: Response) => {
    const data = await this.service.setBalancePeriodDieSubmissionDate(req.params.visaImmigrationId, req.body);
    return {
      success: true,
      message:
        data.warning ??
        (data.penalty ? "DIE submission date saved. A penalty applies." : "DIE submission date saved."),
      data,
    };
  };

  getPenalties = async (req: Request, res: Response) => {
    const data = await this.service.getPenalties(req.query as unknown as ListVisaPenaltiesQuery);
    return {
      success: true,
      data: data.items,
      pagination: data.pagination,
      holderCounts: data.holderCounts,
      filterOptions: data.filterOptions,
    };
  };

  searchPeopleForPenalty = async (req: Request, res: Response) => {
    const data = await this.service.searchPeopleForPenalty((req.query as { search: string }).search);
    return { success: true, data };
  };

  previewManualPenalty = async (req: Request, res: Response) => {
    const data = await this.service.previewManualPenalty(req.body);
    return { success: true, data };
  };

  createManualPenalty = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const data = await this.service.createManualPenalty(req.body, userId);
    return { success: true, message: "Penalty added", data };
  };

  getPenaltyDetails = async (req: Request, res: Response) => {
    const data = await this.service.getPenaltyDetails(req.params.penaltyId);
    return { success: true, data };
  };

  updatePenalty = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const data = await this.service.updatePenalty(req.params.penaltyId, req.body, userId);
    return { success: true, message: "Penalty updated", data };
  };

  waivePenalty = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const data = await this.service.waivePenalty(req.params.penaltyId, req.body, userId);
    return { success: true, message: "Penalty waived", data };
  };

  reactivatePenalty = async (req: Request, res: Response) => {
    const data = await this.service.reactivatePenalty(req.params.penaltyId);
    return { success: true, message: "Penalty reactivated", data };
  };
}
