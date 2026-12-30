// src/modules/visa/controllers/workOrderReference.controller.ts
import { Request, Response } from "express";
import { workOrderReferenceService } from "../services/workOrderReference.service";
import { BaseController } from "../../../core/BaseController";

export class WorkOrderReferenceController extends BaseController {
  constructor(private service = workOrderReferenceService) {
    super();
  }

  /**
   * Generate Work Order Reference Excel and Download
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/work-order-reference/generate
   */
  generateWorkOrderReference = async (req: Request, res: Response) => {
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

      // Generate work order reference Excel
      const result = await this.service.generateWorkOrderReference(
        visaApplicationId,
        requestData,
        userId,
        userName,
      );

      // Set response headers for Excel download
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.fileName}"`,
      );
      res.setHeader("Content-Length", result.buffer.length);

      // Send the Excel buffer directly
      res.send(result.buffer);
    } catch (error: any) {
      console.error("Error generating work order reference:", error);

      // Return JSON error if headers not sent yet
      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to generate work order reference",
          error.statusCode || 500,
        );
      }
    }
  };
}

export const workOrderReferenceController = new WorkOrderReferenceController();
