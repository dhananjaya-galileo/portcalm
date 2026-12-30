import { Router } from "express";
import { MailResilienceController } from "../controllers/mailResilience.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new MailResilienceController();

router.get(
  "/suppressions",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.listSuppressions(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/suppressions/:email/reactivate",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reactivate(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/suppressions/:email/promote",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.promote(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/suppressions/backfill/brevo",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.backfillBrevo(req, res);
    res.status(200).json(data);
  }),
);

export default router;
