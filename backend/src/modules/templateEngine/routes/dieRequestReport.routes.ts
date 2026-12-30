// backend/src/modules/contractsReports/routes/localContract.routes.ts

import express from "express";
import { DIERequestController } from "../controllers/dieRequest.controller";

const router = express.Router();
const dieRequestController = new DIERequestController();

/**
 * @swagger
 * /api/v1/visa/applications/{visaApplicationId}/documents/die-request/generate:
 *   post:
 *     tags: [Visa Documents]
 *     summary: Generate DIE Request Letter PDF
 *     description: Generates DIE Request Letter in PDF format for landing endorsements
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
 *               dateOfIssue:
 *                 type: string
 *                 example: "2025-09-15"
 *               referenceDate:
 *                 type: string
 *                 example: "2025-09-10"
 *               referenceNumber:
 *                 type: string
 *                 example: "CPEC/DIE/2025/1234/RK"
 *               referencePerson:
 *                 type: string
 *                 example: "Mr. Ruwan Karunarathne"
 *               referencePersonDesignation:
 *                 type: string
 *                 example: "Director Finance"
 *               companyName:
 *                 type: string
 *                 example: "Port City BPO (Pvt) Ltd"
 *               signatoryName:
 *                 type: string
 *                 example: "Yudesh Gunaratne"
 *               signatoryDesignation:
 *                 type: string
 *                 example: "Senior Manager - Human Resources"
 *               applicants:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     name:
 *                       type: string
 *                       example: "John Michael Smith"
 *                     designation:
 *                       type: string
 *                       example: "Senior Software Engineer"
 *                     passportNumber:
 *                       type: string
 *                       example: "A12345678"
 *                     nationality:
 *                       type: string
 *                       example: "British"
 *                     visaType:
 *                       type: string
 *                       example: "Employment"
 *                     duration:
 *                       type: string
 *                       example: "2 Years"
 *     responses:
 *       200:
 *         description: PDF file download
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 */
router.post("/die-request/generate", dieRequestController.generateDIERequest);

export default router;
