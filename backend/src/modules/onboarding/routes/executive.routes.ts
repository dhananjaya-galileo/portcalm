import { Router } from "express";
import { CandidateController } from "../controllers/candidate.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import {
  validate,
  validateBulkSign,
  validateMultipartData,
  validateQuery,
} from "../../../middlewares/validate.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { DivisionController } from "../controllers/division.controller";
import { ExecutiveController } from "../controllers/executive.controller";
import {
  DivisionDashboardStatsQuerySchema,
  ExecutiveStatsCardQuerySchema,
} from "../validators/divisionDashboardStats.schema";
import { SubDivisionBulkUpdateSchema } from "../validators/subDivisionBulkUpdate.schema";
import { BulkRequestCorrectionSchema } from "../validators/bulkRequestCorrection.schema";
import { SeniorManagerHrController } from "../controllers/seniorManagerHr.controller";
import { GmController } from "../controllers/gm.controller";
import { GmBulkApproveSchema } from "../validators/gmBulkApprove.schema";

const router = Router({ mergeParams: true });
new CandidateController();
new DivisionController();
const executiveController = new ExecutiveController();
const seniorManagerHrController = new SeniorManagerHrController();
const gmController = new GmController();

const EXECUTIVE_ROLES = [
  // Role.SUPER_ADMIN,
  Role.SENIOR_MANAGER_HR,
  Role.GM,
  Role.CEO,
  Role.COO,
  Role.GENERAL_HR_MANAGER,
];

// HR_MANAGER is not an executive role and has no access to the rest of this
// route file — it is only a valid signatory per the Document Signatory Rules,
// so it's added just for the two signatory-document routes below.
const SIGNATORY_DOCUMENT_ROLES = [...EXECUTIVE_ROLES, Role.HR_MANAGER];

/* -------------------------------------------------------------------------- */
/*                               EXECUTIVE                                    */
/* -------------------------------------------------------------------------- */

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.GENERAL_HR_MANAGER, Role.COO, Role.SENIOR_MANAGER_HR]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await executiveController.getDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/dashboard-summary",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await executiveController.getDashboardSummary(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  validateQuery(ExecutiveStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await executiveController.getAllCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-divisions",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await executiveController.getAllDivisions(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-subdivisions-by-division",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await executiveController.getSubDivisionsByDivision(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/subdivisions/bulk-update",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  validate(SubDivisionBulkUpdateSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await executiveController.bulkUpdateSubDivisions(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-division/:id",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await executiveController.getDivisionById(req);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-users-by-role/:role",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await executiveController.getUsersByRole(req);
    res.status(200).json(data);
  }),
);

router.get(
  "/sidebar-stats",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await executiveController.getSidebarStats(req, res);
    res.status(200).json(data);
  })
);


router.post(
  "/approve",
  authenticate,
  //   validate(CreateCandidateSchema),
  uploadLocalStorage.fields([{ name: "signedImg", maxCount: 1 }]),
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await seniorManagerHrController.approve(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/request-correction",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  validate(BulkRequestCorrectionSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await seniorManagerHrController.bulkRequestCorrection(req, res);
    res.status(200).json(data);
  }),
);

// GM: bulk approve multiple candidates at the GM workflow step
router.post(
  "/gm/bulk-approve",
  authenticate,
  uploadLocalStorage.fields([{ name: "signedImg", maxCount: 1 }]),
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
  validate(GmBulkApproveSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await gmController.bulkApprove(req, res);
    res.status(200).json(data);
  }),
);

// Candidates pending at this step whose Document Signatory Rule resolves to the
// acting user's role (dynamic — re-checked against DocumentSignatoryRule on every call)
router.get(
  "/pending-signatory-documents",
  authenticate,
  requireRole(SIGNATORY_DOCUMENT_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await seniorManagerHrController.getPendingSignatoryDocuments(req, res);
    res.status(200).json(data);
  }),
);

// Documents this role has already signed off on — ground-truthed against the actual
// approver's current role (CandidateDocument.approvedBy), not the resolved rule.
router.get(
  "/approved-signatory-documents",
  authenticate,
  requireRole(SIGNATORY_DOCUMENT_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await seniorManagerHrController.getApprovedSignatoryDocuments(req, res);
    res.status(200).json(data);
  }),
);

// Bulk signs and approves multiple pending signatory documents
router.post(
  "/pending-signatory-documents/bulk-sign",
  authenticate,
  uploadLocalStorage.fields([{ name: "signedImg", maxCount: 1 }]),
  requireRole(SIGNATORY_DOCUMENT_ROLES),
  validateBulkSign,
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await seniorManagerHrController.bulkSignAndApproveSignatoryDocuments(req, res);
    res.status(200).json(data);
  }),
);

export default router;
