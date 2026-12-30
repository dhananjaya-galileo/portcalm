import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { mailSuppressionService } from "../services/mailSuppression.service";

export class MailResilienceController extends BaseController {
  listSuppressions = async (req: Request, _res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const email = req.query.email as string | undefined;
    const active =
      req.query.active !== undefined ? req.query.active === "true" : undefined;

    const result = await mailSuppressionService.listSuppressions(page, limit, {
      email,
      active,
    });
    return { success: true, data: result };
  };

  reactivate = async (req: Request, _res: Response) => {
    const { email } = req.params;
    if (!email) throw new ErrorHandler("Email is required", 400);

    const record = await mailSuppressionService.reactivate(email, req.user?.id);
    return { success: true, message: "Suppression reactivated", data: record };
  };

  promote = async (req: Request, _res: Response) => {
    const { email } = req.params;
    if (!email) throw new ErrorHandler("Email is required", 400);

    const record = await mailSuppressionService.promoteToBlocking(email, req.user?.id);
    return { success: true, message: "Suppression promoted to blocking", data: record };
  };

  backfillBrevo = async (_req: Request, _res: Response) => {
    const result = await mailSuppressionService.backfillFromBrevo();
    return { success: true, message: "Brevo suppression backfill complete", data: result };
  };
}
