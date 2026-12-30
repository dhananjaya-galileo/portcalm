import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollService } from "../services/payroll.service";
import { CreateAdjustmentSchema } from "../dtos/payroll.dto";

export class AdjustmentController extends BaseController {
  private service = new PayrollService();

  /* --------------------------- CREATE ADJUSTMENT --------------------------- */

  create = async (req: Request, _res: Response) => {
    const parsed = CreateAdjustmentSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const result = await this.service.createAdjustment(
      parsed.data.payrollId,
      parsed.data.field,
      parsed.data.newValue,
      parsed.data.reason,
      user.id,
    );
    return { success: true, data: result };
  };

  /* ---------------------- GET ADJUSTMENTS BY PAYROLL ----------------------- */

  getByPayroll = async (req: Request, _res: Response) => {
    const { payrollId } = req.params;
    if (!payrollId) throw new ErrorHandler("Payroll ID is required", 400);

    const adjustments = await this.service.getAdjustmentsByPayroll(payrollId);
    return { success: true, data: adjustments };
  };
}
