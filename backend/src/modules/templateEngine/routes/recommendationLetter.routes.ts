import express from "express";
import { RecommendationLetterController } from "../controllers/recommendationLetter.controller";

const router = express.Router();
const recommendationLetterController = new RecommendationLetterController();

/**
 * @swagger
 * /api/v1/visa/applications/{visaApplicationId}/documents/recommendation-letter/generate:
 *   post:
 *     tags: [Visa Documents]
 *     summary: Generate and download recommendation letter PDF
 *     description: Generates recommendation letter in PDF format for visa application
 *     parameters:
 *       - name: visaApplicationId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               mainApplicant:
 *                 type: object
 *                 properties:
 *                   fullName:
 *                     type: string
 *                     example: "John Michael Smith"
 *                   passportNo:
 *                     type: string
 *                     example: "A12345678"
 *                   dateOfBirth:
 *                     type: string
 *                     format: date
 *                     example: "1985-06-15"
 *                   nationality:
 *                     type: string
 *                     example: "British"
 *                   gender:
 *                     type: string
 *                     example: "Male"
 *                   mobile:
 *                     type: string
 *                     example: "+44 7911 123456"
 *                   email:
 *                     type: string
 *                     example: "john.smith@example.com"
 *               dependents:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     fullName:
 *                       type: string
 *                     passportNo:
 *                       type: string
 *                     relationship:
 *                       type: string
 *                     dateOfBirth:
 *                       type: string
 *                       format: date
 *               visaCategory:
 *                 type: string
 *                 example: "Investor"
 *               requestedDuration:
 *                 type: string
 *                 example: "3 Years"
 *               companyName:
 *                 type: string
 *                 example: "Global Tech Solutions Ltd"
 *               investmentAmount:
 *                 type: number
 *                 example: 500000
 *               purposeOfStay:
 *                 type: string
 *                 example: "To establish investment operations in Colombo Port City"
 *               templateVersion:
 *                 type: string
 *                 example: "v2.0"
 *               includeDependents:
 *                 type: boolean
 *                 default: true
 *               language:
 *                 type: string
 *                 enum: [en, si, ta]
 *                 default: "en"
 *               customMessage:
 *                 type: string
 *                 description: Additional custom message
 *     responses:
 *       200:
 *         description: PDF file download
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 */
router.post(
  "/recommendation-letter/generate",
  recommendationLetterController.generateRecommendationLetter,
);

export default router;
