import { Router } from "express";
import multer from "multer";
import { authenticate } from "../../../middlewares/auth.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { UserDocumentController } from "../controllers/userDocument.controller";
import { handleMulterError } from "../../../middlewares/upload.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router();

// Roles that keep a profile signature for approvals
const SIGNATURE_ROLES = [
  Role.VISA_TEAM,
  Role.VISA_TEAM_HEAD,
  Role.COO,
  Role.CEO,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.FINANCE_HEAD,
  Role.FINANCE_TEAM,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_HEAD,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.HR_DATA_ANALYST,
  Role.ONBOARDING_HEAD,
];

// Memory storage — file buffer goes directly to S3
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only PNG or JPG images are allowed."));
    }
  },
});

// POST /documents/upload — upload a new document
// Field name "userSign" must match frontend USER_SIGN_FIELD in api/user-documents
router.post(
  "/upload",
  authenticate,
  requireRole(SIGNATURE_ROLES),
  memoryUpload.single("userSign"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await UserDocumentController.upload(req);
    if (result) return res.status(201).json(result);
  }),
);

// GET /documents — list all documents for the authenticated user
router.get(
  "/",
  authenticate,
  requireRole(SIGNATURE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const result = await UserDocumentController.list(req);
    if (result) return res.status(200).json(result);
  }),
);

// GET /documents/:id/view — get signed download URL for a document
router.get(
  "/:id/view",
  authenticate,
  requireRole(SIGNATURE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const result = await UserDocumentController.view(req);
    if (result) return res.status(200).json(result);
  }),
);

// PUT /documents/:id — edit metadata or replace the file
// Field name "userSign" must match frontend USER_SIGN_FIELD in api/user-documents
router.put(
  "/:id",
  authenticate,
  requireRole(SIGNATURE_ROLES),
  memoryUpload.single("userSign"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await UserDocumentController.edit(req);
    if (result) return res.status(200).json(result);
  }),
);

export default router;
