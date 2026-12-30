// src/modules/visa/controllers/dieRequest.controller.ts
import { Request, Response } from "express";
import { dieRequestService } from "../services/dieRequest.service";
import { BaseController } from "../../../core/BaseController";

export class DIERequestController extends BaseController {
  constructor(private service = dieRequestService) {
    super();
  }

  /**
   * Generate DIE Request PDF and Download
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/die-request/generate
   */
  generateDIERequest = async (req: Request, res: Response) => {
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

      // Generate DIE request PDF
      const result = await this.service.generateDIERequest(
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
      console.error("Error generating DIE request:", error);

      // Return JSON error if headers not sent yet
      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to generate DIE request",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Generate sample DIE request for testing
   * GET /api/v1/visa/die-request/sample
   */
  generateSampleDIERequest = async (req: Request, res: Response) => {
    try {
      const result = await this.service.generateSampleDIERequest();

      // Set response headers for PDF download
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="sample-die-request.pdf"`,
      );
      res.setHeader("Content-Length", result.buffer.length);

      // Send the PDF buffer directly
      res.send(result.buffer);
    } catch (error: any) {
      console.error("Error generating sample DIE request:", error);
      return this.sendError(
        res,
        error.message || "Failed to generate sample DIE request",
        error.statusCode || 500,
      );
    }
  };
}

export const dieRequestController = new DIERequestController();
