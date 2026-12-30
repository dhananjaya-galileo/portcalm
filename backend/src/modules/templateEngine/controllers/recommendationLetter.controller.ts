// src/modules/visa/controllers/recommendationLetter.controller.ts
import { Request, Response } from "express";

import { BaseController } from "../../../core/BaseController";
import { recommendationLetterService } from "../services/recommendationLetter.service";

export class RecommendationLetterController extends BaseController {
  constructor(private service = recommendationLetterService) {
    super();
  }

  /**
   * Generate Recommendation Letter PDF and Download
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/recommendation-letter/generate
   */
  generateRecommendationLetter = async (req: Request, res: Response) => {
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

      // Generate recommendation letter PDF
      const result = await this.service.generateRecommendationLetter(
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
      console.error("Error generating recommendation letter:", error);

      // Return JSON error if headers not sent yet
      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to generate recommendation letter",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Preview recommendation letter (returns PDF for inline viewing)
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/recommendation-letter/preview
   */
  previewRecommendationLetter = async (req: Request, res: Response) => {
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

      // Generate recommendation letter PDF
      const result = await this.service.generateRecommendationLetter(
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
      console.error("Error previewing recommendation letter:", error);

      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to preview recommendation letter",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Generate sample recommendation letter for testing
   * GET /api/v1/visa/recommendation-letter/sample
   */
  generateSampleLetter = async (req: Request, res: Response) => {
    try {
      const result = await this.service.generateSampleRecommendationLetter();

      // Set response headers for PDF download
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="sample-recommendation-letter.pdf"`,
      );
      res.setHeader("Content-Length", result.buffer.length);

      // Send the PDF buffer directly
      res.send(result.buffer);
    } catch (error: any) {
      console.error("Error generating sample recommendation letter:", error);
      return this.sendError(
        res,
        error.message || "Failed to generate sample recommendation letter",
        error.statusCode || 500,
      );
    }
  };
}

export const recommendationLetterController =
  new RecommendationLetterController();
