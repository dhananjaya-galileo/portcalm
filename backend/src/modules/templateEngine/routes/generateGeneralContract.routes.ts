import express from "express";
import { GeneralContractController } from "../controllers/generalContract.controller";

const router = express.Router();
const generalContractController = new GeneralContractController();

/**
 * @swagger
 * /api/v1/visa/applications/{visaApplicationId}/documents/general-contract/generate:
 *   post:
 *     tags: [Visa Documents]
 *     summary: Generate General Contract PDF
 *     description: Generates a comprehensive 8-page Fixed Term Contract of Employment in PDF format
 *     parameters:
 *       - name: visaApplicationId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               employee:
 *                 type: object
 *                 properties:
 *                   name:
 *                     type: string
 *                     example: "John Michael Smith"
 *                   prefix:
 *                     type: string
 *                     example: "Mr."
 *                   residentialAddressLine1:
 *                     type: string
 *                     example: "No. 123, Main Street"
 *                   residentialAddressLine2:
 *                     type: string
 *                     example: "Colombo 03"
 *                   position:
 *                     type: string
 *                     example: "Associate - Outbound Marketing Sales"
 *                   department:
 *                     type: string
 *                     example: "Sales & Marketing"
 *                   level:
 *                     type: string
 *                     enum: [Junior, Mid, Senior]
 *                     example: "Junior"
 *                   designation:
 *                     type: string
 *                     example: "Associate - Outbound Marketing Sales"
 *                   dateOfCommencement:
 *                     type: string
 *                     format: date
 *                     example: "2024-01-15"
 *                   dateOfExpiry:
 *                     type: string
 *                     format: date
 *                     example: "2025-01-14"
 *                   probationPeriod:
 *                     type: number
 *                     example: 6
 *                   salary:
 *                     type: number
 *                     example: 500
 *                   salaryInWords:
 *                     type: string
 *                     example: "Five Hundred"
 *               terms:
 *                 type: object
 *                 properties:
 *                   mainDivision:
 *                     type: string
 *                     example: "Digital Marketing Division"
 *                   annualLeave:
 *                     type: string
 *                     example: "14 days per year"
 *                   casualLeave:
 *                     type: string
 *                     example: "7 days per year"
 *                   noticePeriod:
 *                     type: string
 *                     example: "one month"
 *               includeJobDescription:
 *                 type: boolean
 *                 default: true
 *               confidential:
 *                 type: boolean
 *                 default: true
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
  "/general-contract/generate",
  generalContractController.generateGeneralContract,
);

export default router;
