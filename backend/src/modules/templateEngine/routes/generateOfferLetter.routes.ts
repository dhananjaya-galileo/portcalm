import express from "express";
import { OfferLetterController } from "../controllers/offerLetter.controller";

const router = express.Router();
const offerLetterController = new OfferLetterController();

/**
 * @swagger
 * /api/v1/visa/applications/{visaApplicationId}/documents/offer-letter/generate:
 *   post:
 *     tags: [Visa Documents]
 *     summary: Generate and download offer letter PDF
 *     description: Generates offer letter in PDF format and forces browser download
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
 *             required:
 *               - employeeName
 *               - position
 *               - startDate
 *               - monthlySalary
 *               - addressLine1
 *               - city
 *               - country
 *             properties:
 *               employeeName:
 *                 type: string
 *                 example: "S. P. M. Kumara"
 *               position:
 *                 type: string
 *                 example: "Associate - Risk and Compliance"
 *               startDate:
 *                 type: string
 *                 format: date
 *                 example: "2025-12-01"
 *               monthlySalary:
 *                 type: number
 *                 example: 200
 *               currency:
 *                 type: string
 *                 example: "USD"
 *               addressLine1:
 *                 type: string
 *                 example: "No. 63/3B"
 *               addressLine2:
 *                 type: string
 *                 example: "Dharmarama Road"
 *               city:
 *                 type: string
 *                 example: "Rathmalana"
 *               country:
 *                 type: string
 *                 example: "Sri Lanka"
 *               contractType:
 *                 type: string
 *                 example: "One Year Fixed Term Contract"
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
  "/offer-letter/generate",
  offerLetterController.generateOfferLetter,
);

export default router;
