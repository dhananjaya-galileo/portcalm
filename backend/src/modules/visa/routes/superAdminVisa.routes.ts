import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { SuperAdminVisaController } from "../controller/superAdminVisa.controller";

const router = Router({ mergeParams: true });
const controller = new SuperAdminVisaController();

router.get(
  "/dashboard-summary",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDashboardSummary(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAllCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/cancelled-and-rejected-candidates",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAutoRejectedCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/cancelled-and-rejected-candidates/:formId/reopen",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reopenAutoRejectedCandidate(req, res);
    res.status(200).json(data);
  }),
);

export default router;
