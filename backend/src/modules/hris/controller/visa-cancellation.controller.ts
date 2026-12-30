import { Request, Response } from "express";
import { VisaCancellationService } from "../services/visa-cancellation.service";
import { z } from "zod";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class VisaCancellationController {
    private service = new VisaCancellationService();

    getEligibleEmployees = async (_req: Request, _res: Response) => {
        const data = await this.service.getEligibleExpatEmployees();
        return { success: true, data };
    };

    createBatch = async (req: Request, _res: Response) => {
        const schema = z.object({
            discontinuationIds: z.array(z.string()).min(1, "Please select at least one employee")
        });

        const { discontinuationIds } = schema.parse(req.body);
        const data = await this.service.createBatch(discontinuationIds);

        return { success: true, data };
    };

    getBatches = async (req: Request, _res: Response) => {
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);

        const page = req.query.page ? parseInt(req.query.page as string) : undefined;
        const limit = req.query.limit ? parseInt(req.query.limit as string) : undefined;

        // Check if user is GM or HR Ops
        const role = user.role;
        const data = await this.service.getBatches(role, { page, limit });

        return { success: true, ...data };
    };

    gmApproveBatch = async (req: Request, _res: Response) => {
        const { batchId } = req.params;
        const user = (req as UserRequest).user;
        if (!user?.id) throw new ErrorHandler("Unauthorized", 403);

        // gmApproveBatch now expects { id, name } and optional signatureFile
        const data = await this.service.gmApproveBatch(
            batchId,
            { id: user.id, name: user.name || "GM" },
            req.file,
            user.role,
        );

        return { success: true, data };
    };

    getBatchRequestPdf = async (req: Request, res: Response) => {
        const { batchId } = req.params;
        const { buffer, contentType, filename } = await this.service.getBatchRequestPdf(batchId);

        res.setHeader("Content-Type", contentType || "application/pdf");
        res.setHeader(
            "Content-Disposition",
            `inline; filename="${filename}"`
        );
        res.send(buffer);
    };
}