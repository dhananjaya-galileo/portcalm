import { Request, Response } from "express";
import { ContractAllowanceService } from "../services/contract-allowance.service";
import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const service = new ContractAllowanceService();

export class ContractAllowanceController {
  /** GET /hris/contract-allowances – list approved contract renewals for HR Ops */
  async getPendingList(req: Request, res: Response) {
    const { page, limit, search, hasAllowanceLetter } = req.query;
    const result = await service.getPendingAllowanceLetters({
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
      search: search as string,
      hasAllowanceLetter: hasAllowanceLetter === "true" ? true : hasAllowanceLetter === "false" ? false : undefined,
    });

    if ("pagination" in result) {
      return res.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
      });
    }

    res.status(200).json({ success: true, data: result });
  }

  /** POST /hris/contract-allowances/:reviewId/generate – HR Ops fills in fields, generates DOCX */
  async generate(req: Request, res: Response) {
    const { reviewId } = req.params;
    const data = req.body;
    const result = await service.generateAllowanceLetter(reviewId, data);
    res.status(201).json({ success: true, data: result });
  }

  async getDocument(req: Request, res: Response) {
    const { reviewId } = req.params;
    const user = (req as any).user;

    // Security check for Employees
    if (user.role === Role.EMPLOYEE) {
      const allowanceLetter = await prisma.contractAllowanceLetter.findUnique({
        where: { reviewId },
        select: { employeeId: true },
      });

      if (!allowanceLetter) throw new ErrorHandler("Document not found", 404);

      // Find employee record associated with the user
      const employee = await prisma.employee.findFirst({
        where: {
          OR: [{ employeeId: user.id }, { email: user.email }],
          isDeleted: false,
        },
        select: { id: true },
      });

      if (!employee || employee.id !== allowanceLetter.employeeId) {
        return res.status(403).json({ success: false, message: "Access denied: This document does not belong to you" });
      }
    }

    const { stream, contentType, contentLength } = await service.getAllowanceDocumentPdf(reviewId);
    res.setHeader("Content-Type", contentType || "application/pdf");
    res.setHeader("Content-Disposition", "inline; filename=allowance_letter.pdf");
    if (contentLength) res.setHeader("Content-Length", contentLength);
    stream.pipe(res);
  }

  /** GET /hris/contract-allowances/:reviewId/document-url – signed URL for GM */
  async getDocumentUrl(req: Request, res: Response) {
    const { reviewId } = req.params;
    const url = await service.getAllowanceDocumentUrl(reviewId);
    res.status(200).json({ success: true, data: { url } });
  }

  /** POST /hris/contract-allowances/:reviewId/approve – GM approves doc */
  async approve(req: Request, res: Response) {
    const { reviewId } = req.params;
    const user = (req as any).user;
    const signatureFile = (req as any).file ?? undefined;

    // JWT token only carries id/role/email — fetch real name from DB
    const gmUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, email: true },
    });
    const gmName = gmUser?.name || gmUser?.email || user.email || "General Manager";

    const result = await service.approveAllowanceLetter(
      reviewId,
      { id: user.id, name: gmName },
      signatureFile,
      user.role,
    );
    res.status(200).json({ success: true, data: result });
  }
}