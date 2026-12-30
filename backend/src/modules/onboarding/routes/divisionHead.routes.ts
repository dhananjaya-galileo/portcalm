import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
// import { DivisionHeadController } from "../controllers/workflowApproval.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { DivisionController } from "../controllers/division.controller";

const router = Router({ mergeParams: true });
// const divisionHeadController = new DivisionHeadController();
const divisionController = new DivisionController();

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/review",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.getCandidate(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.approve(req, res);
    res.status(200).json(data);
  })
);


router.post(
  "/reject",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.reject(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/request-correction",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.requestCorrection(req, res);
    res.status(200).json(data);
  })
);

export default router;
