import { Request, Response } from "express";
import { ContractRenewalService } from "../services/contract-renewal.service";

const service = new ContractRenewalService();

export class ContractRenewalController {
  async getPendingList(req: Request, res: Response) {
    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = (req.query.search as string) || undefined;

    const result = await service.getPendingRenewals({
      page,
      limit,
      search,
    });

    res.status(200).json({
      success: true,
      data: result.data,
      ...(result.pagination && { pagination: result.pagination }),
    });
  }

  async generate(req: Request, res: Response) {
    const { reviewId } = req.params;
    const data = req.body;
    const result = await service.generateRenewalDocument(reviewId, data);
    res.status(201).json({ success: true, data: result });
  }

  async getDocument(req: Request, res: Response) {
    const { reviewId } = req.params;
    const { stream, contentType, contentLength } = await service.getRenewalDocumentPdf(reviewId);
    res.setHeader("Content-Type", contentType || "application/pdf");
    res.setHeader("Content-Disposition", "inline; filename=contract_renewal.pdf");
    if (contentLength) res.setHeader("Content-Length", contentLength);
    stream.pipe(res);
  }

  async approve(req: Request, res: Response) {
    const { reviewId } = req.params;
    const gmUserId = (req as any).user?.id;
    const gmFullName = (req as any).user?.name;
    const gmRole = (req as any).user?.role;
    const result = await service.approveRenewalDocument(
      reviewId,
      { id: gmUserId, name: gmFullName },
      req.file,
      gmRole,
    );
    res.status(200).json({ success: true, data: result });
  }
}