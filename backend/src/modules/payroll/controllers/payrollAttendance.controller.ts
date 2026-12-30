import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollService } from "../services/payroll.service";
import { SubmitAttendanceSchema } from "../dtos/payroll.dto";
import multer from "multer";

export const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "text/csv",
      "application/csv",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];
    if (allowed.includes(file.mimetype) || file.originalname.endsWith(".csv") || file.originalname.endsWith(".xlsx")) {
      cb(null, true);
    } else {
      cb(new Error("Only CSV or XLSX files are allowed"));
    }
  },
});

export class PayrollAttendanceController extends BaseController {
  private service = new PayrollService();

  /* --------------------------- SUBMIT ATTENDANCE --------------------------- */

  submit = async (req: Request, _res: Response) => {
    const parsed = SubmitAttendanceSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ErrorHandler(parsed.error.issues[0].message, 400);
    }
    const { cycleId, attendances } = parsed.data;
    const result = await this.service.submitAttendance(cycleId, attendances);
    return { success: true, data: result };
  };

  /* ------------------------- GET ATTENDANCE BY CYCLE ----------------------- */

  getByCycle = async (req: Request, _res: Response) => {
    const cycleId = req.query.cycleId as string;
    if (!cycleId) throw new ErrorHandler("cycleId query param is required", 400);
    const result = await this.service.getAttendancesByCycle(cycleId);
    return { success: true, data: result };
  };

  /* ------------------- EMPLOYEES ELIGIBLE FOR A CYCLE --------------------- */

  getEmployeesForCycle = async (req: Request, _res: Response) => {
    const cycleId = req.query.cycleId as string;
    if (!cycleId) throw new ErrorHandler("cycleId query param is required", 400);
    const result = await this.service.getEmployeesForCycle(cycleId);
    return { success: true, data: result };
  };

  /* ---------------------- PRE-RUN ATTENDANCE VALIDATION -------------------- */

  validate = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);
    const result = await this.service.validateAttendance(cycleId);
    return { success: true, data: result };
  };

  /* ---------------------- UPLOAD ATTENDANCE (CSV / XLSX) ------------------- */

  uploadCsv = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);

    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) throw new ErrorHandler("No file uploaded", 400);

    const result = await this.service.uploadAttendanceCsv(cycleId, Buffer.from(file.buffer), file.mimetype);
    return { success: true, data: result };
  };
}
