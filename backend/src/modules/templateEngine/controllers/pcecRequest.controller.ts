// src/modules/visa/controllers/pcecRequest.controller.ts
import { Request, Response } from "express";
import { pcecRequestService } from "../services/pcecRequest.service";
import { BaseController } from "../../../core/BaseController";

export class PCECRequestController extends BaseController {
  constructor(private service = pcecRequestService) {
    super();
  }

  /**
   * Generate PCEC Request PDF and Download
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/pcec-request/generate
   */
  generatePCECRequest = async (req: Request, res: Response) => {
    try {
      const { visaApplicationId } = req.params;

      // Extract user info from auth (if available)
      const userId = (req as any).user?.id;
      const userName = (req as any).user?.name;

      // Add visaApplicationId to request body
      const requestData = {
        ...req.body,
        visaApplicationId,
      };

      // Generate PCEC request PDF
      const result = await this.service.generatePCECRequest(
        visaApplicationId,
        requestData,
        userId,
        userName,
      );

      // Set response headers for PDF download
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.fileName}"`,
      );
      res.setHeader("Content-Length", result.buffer.length);

      // Send the PDF buffer directly
      res.send(result.buffer);
    } catch (error: any) {
      console.error("Error generating PCEC request:", error);

      // Return JSON error if headers not sent yet
      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to generate PCEC request",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Preview PCEC request (returns PDF for inline viewing)
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/pcec-request/preview
   */
  previewPCECRequest = async (req: Request, res: Response) => {
    try {
      const { visaApplicationId } = req.params;

      // Extract user info from auth (if available)
      const userId = (req as any).user?.id;
      const userName = (req as any).user?.name;

      // Add visaApplicationId to request body
      const requestData = {
        ...req.body,
        visaApplicationId,
      };

      // Generate PCEC request PDF
      const result = await this.service.generatePCECRequest(
        visaApplicationId,
        requestData,
        userId,
        userName,
      );

      // Set response headers for inline viewing
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${result.fileName}"`,
      );
      res.setHeader("Content-Length", result.buffer.length);

      // Send the PDF buffer
      res.send(result.buffer);
    } catch (error: any) {
      console.error("Error previewing PCEC request:", error);

      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to preview PCEC request",
          error.statusCode || 500,
        );
      }
    }
  };
}

export const pcecRequestController = new PCECRequestController();
