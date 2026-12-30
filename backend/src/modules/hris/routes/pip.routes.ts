import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { PIPController } from "../controller/pip.controller";

const router = Router();
const controller = new PIPController();

router.post(
  "/:reviewId",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.createPIP(req, res);
    res.status(201).json(data);
  }),
);

router.post(
  "/",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.createPIP(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/approved",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.HR_OPS, Role.HR_MANAGER, Role.HRBP, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getApprovedPIPs(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/:pipId",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.DIVISION_HEAD, Role.HR_OPS, Role.GM]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPipById(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:pipId/review",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reviewPIP(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/extend",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.extendPIP(req, res);
    res.status(200).json(data);
  }),
);


/* =====================================================
   GET PENDING PIPS TO ACKNOWLEDGE
===================================================== */

router.get(
  "/employee/pending-pip-acknowledge",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingEmployeePIPs(req, res);
    res.status(200).json(data);
  }),
);


/* ============================================
   EMPLOYEE ACKNOWLEDGE PIP
============================================ */

router.post(
  "/:pipId/employee-acknowledge",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.employeeAcknowledgePIP(req, res);
    res.status(200).json(data);
  }),
);


router.patch(
  "/:pipId/progress",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateProgress(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:pipId/mid-point-review",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.addMidPointReview(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:pipId/division-approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.divisionApprovePip(req, res);
    res.status(200).json(data);
  }),
);

export default router;