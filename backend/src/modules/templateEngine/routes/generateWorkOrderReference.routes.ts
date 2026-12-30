import express from "express";
import { WorkOrderReferenceController } from "../controllers/workOrderReference.controller";

const router = express.Router();
const workOrderReference = new WorkOrderReferenceController();

//Generate LE Work Order Reference
/**
 * @swagger
 * /api/v1/visa/applications/{visaApplicationId}/documents/work-order-reference/generate:
 *   post:
 *     tags: [Visa Documents]
 *     summary: Generate and download Work Order Landing Endorsement Excel
 *     description: Generates Work Order Landing Endorsement document in Excel format for visa processing
 *     parameters:
 *       - name: visaApplicationId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *           example: "APP-2024-001"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - refNumber
 *               - contactPerson
 *               - clientCode
 *               - email
 *               - clientDivision
 *               - currency
 *               - description
 *               - customerName
 *               - customerLocation
 *               - items
 *             properties:
 *               refNumber:
 *                 type: string
 *                 description: Reference number for the work order
 *                 example: "LE-2024-001"
 *               contactPerson:
 *                 type: string
 *                 description: ER Division user name
 *                 example: "John Smith"
 *               clientCode:
 *                 type: string
 *                 description: Company code
 *                 example: "CC-001"
 *               email:
 *                 type: string
 *                 format: email
 *                 description: ER Division user email id
 *                 example: "john.smith@client.com"
 *               clientDivision:
 *                 type: string
 *                 description: Client division/code
 *                 example: "Operations"
 *               phoneNumber:
 *                 type: string
 *                 description: Contact phone number
 *                 example: "+94 77 123 4567"
 *               currency:
 *                 type: string
 *                 description: Currency for transactions
 *                 example: "USD"
 *               bank:
 *                 type: string
 *                 description: Bank information
 *                 example: "Commercial Bank"
 *               description:
 *                 type: string
 *                 description: Description of the work order
 *                 example: "Landing Endorsement"
 *               customerName:
 *                 type: string
 *                 description: Client name
 *                 example: "Global Solutions Ltd"
 *               customerLocation:
 *                 type: string
 *                 description: Client division location
 *                 example: "Colombo, Sri Lanka"
 *               items:
 *                 type: array
 *                 description: List of work order items/employees
 *                 items:
 *                   type: object
 *                   required:
 *                     - requestNumber
 *                     - name
 *                     - passportNumber
 *                     - amount
 *                     - glCode
 *                   properties:
 *                     requestNumber:
 *                       type: string
 *                       description: PECC Reference Number
 *                       example: "PECC-2024-001"
 *                     name:
 *                       type: string
 *                       description: Name of the employee
 *                       example: "David Johnson"
 *                     passportNumber:
 *                       type: string
 *                       description: Passport number of the employee
 *                       example: "N12345678"
 *                     amount:
 *                       type: number
 *                       description: Amount in USD
 *                       example: 56
 *                     glCode:
 *                       type: string
 *                       description: General Ledger code
 *                       example: "5250610027044"
 *               requestedBy:
 *                 type: object
 *                 description: Person who generated the request
 *                 properties:
 *                   name:
 *                     type: string
 *                     example: "[Person who generating request]"
 *                   date:
 *                     type: string
 *                     format: date
 *                     example: "2024-01-15"
 *                   signature:
 *                     type: string
 *                     example: "Signature of the person who generate the request"
 *               reviewedBy:
 *                 type: object
 *                 description: First reviewer information
 *                 properties:
 *                   name:
 *                     type: string
 *                     example: "GEHAN WUESINGHE"
 *                   date:
 *                     type: string
 *                     format: date
 *                     example: "2024-01-16"
 *                   signature:
 *                     type: string
 *                     example: "Reviewed person signature"
 *               clientApprovedBy:
 *                 type: object
 *                 description: Client approval information
 *                 properties:
 *                   name:
 *                     type: string
 *                     example: "[Contact Person Name]"
 *                   date:
 *                     type: string
 *                     format: date
 *                     example: "2024-01-17"
 *                   signature:
 *                     type: string
 *                     example: "As per the Google form request"
 *               visaTeamApprovedBy:
 *                 type: object
 *                 description: Visa team approver information
 *                 properties:
 *                   name:
 *                     type: string
 *                     example: "YUDESH GUNARATNE"
 *                   date:
 *                     type: string
 *                     format: date
 *                     example: "2024-01-18"
 *                   signature:
 *                     type: string
 *                     example: "Approved person signature"
 *               ceoApprovedBy:
 *                 type: object
 *                 description: CEO approval information
 *                 properties:
 *                   name:
 *                     type: string
 *                     example: "GARY LEE SEATON"
 *                   date:
 *                     type: string
 *                     format: date
 *                     example: "2024-01-19"
 *                   signature:
 *                     type: string
 *                     example: "CEO Signature"
 *               templateVersion:
 *                 type: string
 *                 description: Template version to use
 *                 example: "v1.0"
 *               includeApprovals:
 *                 type: boolean
 *                 description: Whether to include approval sections
 *                 default: true
 *               companyDetails:
 *                 type: boolean
 *                 description: Whether to include company details at bottom
 *                 default: true
 *     responses:
 *       200:
 *         description: Excel file download
 *         content:
 *           application/vnd.openxmlformats-officedocument.spreadsheetml.sheet:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Bad request - invalid input data
 *       404:
 *         description: Visa application not found
 *       500:
 *         description: Internal server error
 */
router.post(
  "/work-order-reference/generate",
  workOrderReference.generateWorkOrderReference,
);

export default router;
