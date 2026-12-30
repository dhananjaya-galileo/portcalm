// src/modules/visa/controllers/generalContract.controller.ts
import { Request, Response } from "express";
import { generalContractService } from "../services/generalContract.service";
import { BaseController } from "../../../core/BaseController";

export class GeneralContractController extends BaseController {
  constructor(private service = generalContractService) {
    super();
  }

  /**
   * Generate General Contract PDF and Download
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/general-contract/generate
   */
  generateGeneralContract = async (req: Request, res: Response) => {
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

      // Generate general contract PDF
      const result = await this.service.generateGeneralContract(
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
      console.error("Error generating general contract:", error);

      // Return JSON error if headers not sent yet
      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to generate general contract",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Preview general contract (returns PDF for inline viewing)
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/general-contract/preview
   */
  previewGeneralContract = async (req: Request, res: Response) => {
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

      // Generate general contract PDF
      const result = await this.service.generateGeneralContract(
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
      console.error("Error previewing general contract:", error);

      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to preview general contract",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Generate sample general contract for testing
   * GET /api/v1/visa/general-contract/sample
   */
  generateSampleGeneralContract = async (req: Request, res: Response) => {
    try {
      const result = await this.service.generateSampleGeneralContract();

      // Set response headers for PDF download
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="sample-general-contract.pdf"`,
      );
      res.setHeader("Content-Length", result.buffer.length);

      // Send the PDF buffer directly
      res.send(result.buffer);
    } catch (error: any) {
      console.error("Error generating sample general contract:", error);
      return this.sendError(
        res,
        error.message || "Failed to generate sample general contract",
        error.statusCode || 500,
      );
    }
  };
}

export const generalContractController = new GeneralContractController();
