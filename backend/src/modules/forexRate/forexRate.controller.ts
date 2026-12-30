import { Request, Response } from "express";
import { BaseController } from "../../core/BaseController";
import ErrorHandler from "../../middlewares/errorHandler.middleware";
import { ForexRateService } from "./forexRate.service";

export class ForexRateController extends BaseController {
  private service = new ForexRateService();

  create = async (req: Request, _res: Response) => {
    const { date, rate, fromCurrency, toCurrency, type } = req.body;

    if (!date || rate === undefined) {
      throw new ErrorHandler("Date and rate are required", 400);
    }

    const uploadedBy = req.user?.email || req.user?.id;
    if (!uploadedBy) {
      throw new ErrorHandler("User identification required", 401);
    }

    const file = req.file;

    if (!file) {
      throw new ErrorHandler("Fx email image required", 400);
    }

    const fxRate = await this.service.createFxRate({
      date,
      rate: Number(rate),
      type: type === "HCU" ? "HCU" : "GENERAL",
      fromCurrency,
      toCurrency,
      uploadedBy,
      file,
    });

    return { success: true, message: "FX rate created successfully", data: fxRate };
  };

  getById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("FX rate ID is required", 400);

    const fxRate = await this.service.getFxRateById(id);
    return { success: true, data: fxRate };
  };

  getByDate = async (req: Request, _res: Response) => {
    const { date } = req.params;
    if (!date) throw new ErrorHandler("Date is required", 400);

    const fxRate = await this.service.getFxRateByDate(date);
    return { success: true, data: fxRate };
  };

  getLatest = async (req: Request, _res: Response) => {
    const type = req.query.type === "HCU" ? "HCU" : "GENERAL";
    const fxRate = await this.service.getLatestFxRate(type);
    return { success: true, data: fxRate };
  };

  list = async (req: Request, _res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const filters = {
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      fromCurrency: req.query.fromCurrency as string | undefined,
      toCurrency: req.query.toCurrency as string | undefined,
      type: req.query.type === "HCU" ? "HCU" as const : req.query.type === "GENERAL" ? "GENERAL" as const : undefined,
    };

    const result = await this.service.listFxRates(page, limit, filters);
    return { success: true, data: result };
  };

  update = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("FX rate ID is required", 400);

    const { rate, locked } = req.body;
    const updatedBy = req.user?.email || req.user?.id;

    const fxRate = await this.service.updateFxRate(id, { rate, locked }, updatedBy);
    return { success: true, message: "FX rate updated successfully", data: fxRate };
  };

  delete = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("FX rate ID is required", 400);

    await this.service.deleteFxRate(id);
    return { success: true, message: "FX rate deleted successfully" };
  };

  getDateRange = async (req: Request, _res: Response) => {
    const { startDate, endDate } = req.query;
    if (!startDate || !endDate) {
      throw new ErrorHandler("Start date and end date are required", 400);
    }

    const rates = await this.service.getDateRangeRates(
      startDate as string,
      endDate as string,
    );
    return { success: true, data: rates };
  };
}
