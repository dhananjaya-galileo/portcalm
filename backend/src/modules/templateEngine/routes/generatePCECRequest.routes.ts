import express from "express";
// import { RecommendationLetterController } from "../controllers/recommendationLetter.controller";
import { PCECRequestController } from "../controllers/pcecRequest.controller";

const router = express.Router();
const pcecRequestController = new PCECRequestController();

/**
 * @swagger
 * /api/v1/visa/applications/{visaApplicationId}/documents/pcec-request/generate:
 *   post:
 *     tags: [Visa Documents]
 *     summary: Generate PCEC Request Letter PDF
 *     description: Generates PCEC Request Letter in PDF format for dependent visa applications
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
 *               date:
 *                 type: string
 *                 example: "2025-12-28"
 *               mainApplicant:
 *                 type: object
 *                 properties:
 *                   name:
 *                     type: string
 *                     example: "Phornprapa Thongchaiyaphum"
 *                   designation:
 *                     type: string
 *                     example: "Marketing Officer"
 *                   passportNumber:
 *                     type: string
 *                     example: "AD1793523"
 *                   duration:
 *                     type: string
 *                     example: "Till 19th November 2026"
 *               dependents:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     name:
 *                       type: string
 *                       example: "Passakorn Treepayak"
 *                     relationship:
 *                       type: string
 *                       example: "Husband"
 *                     passportNumber:
 *                       type: string
 *                       example: "AD1793520"
 *                     visaType:
 *                       type: string
 *                       example: "Dependent"
 *                     duration:
 *                       type: string
 *                       example: "Till 19th November 2026"
 *               companyName:
 *                 type: string
 *                 example: "Port City BPO (Private) Limited"
 *               ceoName:
 *                 type: string
 *                 example: "Gary Lee Seaton"
 *               ceoDesignation:
 *                 type: string
 *                 example: "Chief Executive Officer"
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
  "/pcec-request/generate",
  pcecRequestController.generatePCECRequest,
);

export default router;
