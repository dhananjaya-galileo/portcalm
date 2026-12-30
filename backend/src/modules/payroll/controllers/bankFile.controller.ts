import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BankFileService } from "../services/bankFile.service";
import { GenerateBankFileSchema } from "../dtos/payroll.dto";

export class BankFileController extends BaseController {
  private service = new BankFileService();

  /* -------------------------- GENERATE BANK FILE --------------------------- */

  generate = async (req: Request, res: Response) => {
    const parsed = GenerateBankFileSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const { bankFile, fileContent, fileName, mimeType } = await this.service.generateBankFile(
      parsed.data.cycleId,
      user.id,
      parsed.data.bankName,
      parsed.data.format as any,
    );

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("X-Bank-File-Id", bankFile.id);
    res.send(fileContent);
  };

  /* ----------------------- GET BANK FILES BY CYCLE ------------------------- */

  getByCycle = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("Cycle ID is required", 400);

    const files = await this.service.getBankFilesByCycle(cycleId);
    return { success: true, data: files };
  };
}
