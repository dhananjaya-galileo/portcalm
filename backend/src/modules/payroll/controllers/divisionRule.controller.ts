import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DivisionRuleService } from "../services/divisionRule.service";
import { CreateDivisionRuleSchema } from "../dtos/payroll.dto";

export class DivisionRuleController extends BaseController {
  private service = new DivisionRuleService();

  create = async (req: Request, _res: Response) => {
    const parsed = CreateDivisionRuleSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const rule = await this.service.createRule(parsed.data, user.id);
    return { success: true, data: rule };
  };

  getAll = async (req: Request, _res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const result = await this.service.getAllRules({ page, limit });
    return { success: true, data: result };
  };

  getActive = async (_req: Request, _res: Response) => {
    const rule = await this.service.getActiveRule();
    return { success: true, data: rule };
  };

  getById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Rule ID is required", 400);
    const rule = await this.service.getRuleById(id);
    return { success: true, data: rule };
  };
}
