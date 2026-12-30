// src/modules/visa/controllers/offerLetter.controller.ts
import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { offerLetterService } from "../services/offerLetter.service";

export class OfferLetterController extends BaseController {
  constructor(private service = offerLetterService) {
    super();
  }

  /**
   * 5.1 Generate Offer Letter PDF and Download
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/offer-letter/generate
   */
  generateOfferLetter = async (req: Request, res: Response) => {
    try {
      const { visaApplicationId } = req.params;

      // Extract user info from auth (if available)
      const userId = (req as any).user?.id;
      const userName = (req as any).user?.name;

      // Generate offer letter PDF
      const result = await this.service.generateOfferLetter(
        visaApplicationId,
        req.body,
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
      console.error("Error generating offer letter:", error);

      // Return JSON error if headers not sent yet
      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to generate offer letter",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Get application details for offer letter form
   * GET /api/v1/visa/applications/{visaApplicationId}/offer-letter-details
   */
  // getApplicationDetails = async (req: Request, res: Response) => {
  //   try {
  //     const { visaApplicationId } = req.params;

  //     const details =
  //       await this.service.getApplicationDetails(visaApplicationId);

  //     return this.sendSuccess(
  //       res,
  //       details,
  //       "Application details retrieved successfully",
  //     );
  //   } catch (error: any) {
  //     return this.sendError(
  //       res,
  //       error.message || "Failed to get application details",
  //       error.statusCode || 404,
  //     );
  //   }
  // };

  /**
   * Get offer letter generation history
   * GET /api/v1/visa/applications/{visaApplicationId}/offer-letter-history
   */
  // getOfferLetterHistory = async (req: Request, res: Response) => {
  //   try {
  //     const { visaApplicationId } = req.params;

  //     const history =
  //       await this.service.getOfferLetterHistory(visaApplicationId);

  //     return this.sendSuccess(
  //       res,
  //       history,
  //       "Offer letter history retrieved successfully",
  //     );
  //   } catch (error: any) {
  //     return this.sendError(
  //       res,
  //       error.message || "Failed to get offer letter history",
  //       error.statusCode || 500,
  //     );
  //   }
  // };

  /**
   * Preview offer letter (returns PDF for inline viewing)
   * POST /api/v1/visa/applications/{visaApplicationId}/documents/offer-letter/preview
   */
  previewOfferLetter = async (req: Request, res: Response) => {
    try {
      const { visaApplicationId } = req.params;

      // Extract user info from auth (if available)
      const userId = (req as any).user?.id;
      const userName = (req as any).user?.name;

      // Generate offer letter PDF
      const result = await this.service.generateOfferLetter(
        visaApplicationId,
        req.body,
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
      console.error("Error previewing offer letter:", error);

      if (!res.headersSent) {
        return this.sendError(
          res,
          error.message || "Failed to preview offer letter",
          error.statusCode || 500,
        );
      }
    }
  };

  /**
   * Test offer letter generation with sample data
   * GET /api/v1/visa/offer-letter/test
   */
  testOfferLetterGeneration = async (req: Request, res: Response) => {
    try {
      const sampleData = {
        employeeName: "S. P. M. Kumara",
        position: "Associate - Risk and Compliance",
        startDate: "2025-12-01",
        monthlySalary: 200,
        currency: "USD",
        addressLine1: "No. 63/3B",
        addressLine2: "Dharmarama Road",
        city: "Rathmalana",
        country: "",
        contractType: "One Year Fixed Term Contract",
      };

      const result = await this.service.generateOfferLetter(
        "test-application-id",
        sampleData,
      );

      // Set response headers for PDF download
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="sample-offer-letter.pdf"`,
      );
      res.setHeader("Content-Length", result.buffer.length);

      // Send the PDF buffer directly
      res.send(result.buffer);
    } catch (error: any) {
      console.error("Error testing offer letter generation:", error);
      return this.sendError(
        res,
        error.message || "Failed to generate test offer letter",
        error.statusCode || 500,
      );
    }
  };
}

export const offerLetterController = new OfferLetterController();
