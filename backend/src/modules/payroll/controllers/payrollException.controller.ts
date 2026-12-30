import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollService } from "../services/payroll.service";
import { RaiseExceptionSchema, ResolveExceptionSchema } from "../dtos/payroll.dto";

export class PayrollExceptionController extends BaseController {
  private service = new PayrollService();

  /* ----------------------- CONFIRM PAYROLL (ESS) --------------------------- */

  confirm = async (req: Request, _res: Response) => {
    const { payrollId } = req.params;
    if (!payrollId) throw new ErrorHandler("payrollId is required", 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const result = await this.service.confirmPayroll(payrollId, user.id);
    return { success: true, data: result };
  };

  /* ----------------------- CONFIRMATION STATUS ----------------------------- */

  confirmationStatus = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);
    const result = await this.service.getConfirmationStatus(cycleId);
    return { success: true, data: result };
  };

  /* ----------------------- RAISE EXCEPTION --------------------------------- */

  raise = async (req: Request, _res: Response) => {
    const parsed = RaiseExceptionSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const result = await this.service.raiseException(
      parsed.data.cycleId,
      parsed.data.employeeId,
      parsed.data.type,
      parsed.data.description,
      user.id,
    );
    return { success: true, data: result };
  };

  /* ----------------------- LIST EXCEPTIONS BY CYCLE ------------------------ */

  listByCycle = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);
    const result = await this.service.getExceptionsByCycle(cycleId);
    return { success: true, data: result };
  };

  /* ----------------------- RESOLVE EXCEPTION ------------------------------- */

  resolve = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Exception ID is required", 400);

    const parsed = ResolveExceptionSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const result = await this.service.resolveException(id, user.id, parsed.data.resolutionNote);
    return { success: true, data: result };
  };
}
