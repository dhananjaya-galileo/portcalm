import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { BalancePeriodService } from "../services/balancePeriod.service";
import { ListBalancePeriodQuery } from "../validators/balancePeriod.schema";

export class BalancePeriodController extends BaseController {
  private service = new BalancePeriodService();

  getPending = async (req: Request, res: Response) => {
    const data = await this.service.getPending(req.query as unknown as ListBalancePeriodQuery);
    return {
      success: true,
      data: data.items,
      pagination: data.pagination,
      holderCounts: data.holderCounts,
      viewCounts: data.viewCounts,
      filterOptions: data.filterOptions,
    };
  };

  setPassportSubmissionDate = async (req: Request, res: Response) => {
    const data = await this.service.setPassportSubmissionDate(req.params.visaImmigrationId, req.body);
    return { success: true, message: "Passport submission date saved and acknowledgement generated.", data };
  };

  uploadStamp = async (req: Request, res: Response) => {
    const data = await this.service.uploadStamp(req.params.visaImmigrationId, req.file, req.body);
    return { success: true, message: "Balance period stamped.", data };
  };
}
