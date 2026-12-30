import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { DeclinedCandidateArchiveController } from "../controllers/declinedCandidateArchive.controller";

const router = Router({ mergeParams: true });
const controller = new DeclinedCandidateArchiveController();

router.get(
  "/",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  }),
);

export default router;
