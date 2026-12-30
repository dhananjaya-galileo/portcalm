import { Router } from "express";
import { DiscontinuationController } from "../controller/discontinuation.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { memoryUploadSingle } from "../../../middlewares/upload.middleware";

const router = Router();
const controller = new DiscontinuationController();

router.use(authenticate);

// Roles that work on, approve or oversee an offboarding. Sub-division roles also only see their own sub-divisions (checked in the controller).
const OFFBOARDING_VIEW_ROLES = [
  Role.SUPER_ADMIN, Role.HR_OPS, Role.HR_MANAGER, Role.SENIOR_MANAGER_HR, Role.GM, Role.GENERAL_HR_MANAGER, Role.CEO, Role.COO,
  Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD,
  Role.PAYROLL_HEAD, Role.PAYROLL_TEAM, Role.PAYROLL_ANALYST, Role.VISA_TEAM, Role.VISA_TEAM_HEAD,
];
// Letter generation and finalizing (deactivates the employee and their login) stay with HR Ops and the executives who sign.
const OFFBOARDING_FINALIZE_ROLES = [Role.SUPER_ADMIN, Role.HR_OPS, Role.HR_MANAGER, Role.GM, Role.GENERAL_HR_MANAGER];

router.get("/", requireRole(OFFBOARDING_VIEW_ROLES), controller.getAll);
router.get("/division-er/pending", requireRole([Role.DIVISION_ER, Role.SUPER_ADMIN]), controller.getDivisionErPending);
router.get("/division-er/history", requireRole([Role.DIVISION_ER, Role.SUPER_ADMIN]), controller.getDivisionErHistory);
router.get("/:id", requireRole(OFFBOARDING_VIEW_ROLES), controller.getById);
router.patch("/:id/checklist", requireRole(OFFBOARDING_VIEW_ROLES), controller.updateChecklist);
router.post("/:id/generate-letter", requireRole(OFFBOARDING_FINALIZE_ROLES), controller.generateLetter);

router.post("/:id/approve", requireRole([Role.GM, Role.GENERAL_HR_MANAGER]), memoryUploadSingle("signature"), controller.approveLetter);
router.post("/:id/finalize", requireRole(OFFBOARDING_FINALIZE_ROLES), controller.finalize);
router.get("/:id/service-letter", controller.downloadServiceLetter);

export default router;