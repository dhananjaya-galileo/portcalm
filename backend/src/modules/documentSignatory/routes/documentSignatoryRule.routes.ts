import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { DocumentSignatoryRuleController } from "../controllers/documentSignatoryRule.controller";
import {
  CreateDocumentSignatoryRuleSchema,
  UpdateDocumentSignatoryRuleSchema,
} from "../validators/documentSignatoryRule.schema";

const router = Router();
const controller = new DocumentSignatoryRuleController();

const DOCUMENT_SIGNATORY_ROLES = [
  Role.SUPER_ADMIN,
  Role.VISA_REVIEWER,
  Role.VISA_APPROVER,
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_APPROVER,
];

// GET /document-signatory-rules?documentName=Offer Letter
router.get(
  "/",
  authenticate,
  requireRole(DOCUMENT_SIGNATORY_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  }),
);

// POST /document-signatory-rules
router.post(
  "/",
  authenticate,
  requireRole(DOCUMENT_SIGNATORY_ROLES),
  validate(CreateDocumentSignatoryRuleSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.create(req, res);
    res.status(201).json(data);
  }),
);

// PATCH /document-signatory-rules/:id
router.patch(
  "/:id",
  authenticate,
  requireRole(DOCUMENT_SIGNATORY_ROLES),
  validate(UpdateDocumentSignatoryRuleSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.update(req, res);
    res.status(200).json(data);
  }),
);

// DELETE /document-signatory-rules/:id
router.delete(
  "/:id",
  authenticate,
  requireRole(DOCUMENT_SIGNATORY_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.delete(req, res);
    res.status(200).json(data);
  }),
);

export default router;
