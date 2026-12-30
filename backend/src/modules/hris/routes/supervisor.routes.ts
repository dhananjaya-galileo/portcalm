import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { SupervisorController } from "../controller/supervisor.controller";

const router = Router({ mergeParams: true });
const supervisorController = new SupervisorController();

router.get(
  "/my-subordinates",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await supervisorController.getMySubordinates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/subordinates/:employeeId",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await supervisorController.getSubordinateDetails(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/my-reviews",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await supervisorController.getMyReviews(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/my-pips",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await supervisorController.getMyPIPs(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/my-confirmations",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await supervisorController.getMyConfirmations(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/dashboard",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await supervisorController.getDashboard(req, res);
    res.status(200).json(data);
  }),
);

export default router;