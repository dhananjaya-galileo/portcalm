import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/hcu-work-order-batches",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getHcuWorkOrderBatches(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/hcu-batch-info",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getHcuBatchInfo(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/hcu-batch",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getHcuWorkOrderBatches(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/hcu-batch/:batchId/candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getHcuBatchCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/hcu-batch/:batchId/employees",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN, Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getHcuBatchEmployees(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/hcu-batch/:batchId/dependants",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getHcuBatchDependants(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/hcu-batch/:batchId/close/:batchType",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.closeHcuBatch(req, res);
    res.status(200).json(data);
  }),
);

export default router;
