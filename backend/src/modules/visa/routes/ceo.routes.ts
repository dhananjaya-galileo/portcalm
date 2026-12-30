import { Router } from "express";

import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { validate } from "../../../middlewares/validate.middleware";
import { CEOController } from "../controller/ceoApproval.controller";
import { BulkApprovePcecBatchesSchema } from "../validators/ceoApproval.schema";

const router = Router({ mergeParams: true });
const controller = new CEOController();

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/review",
  authenticate,
  requireRole([Role.CEO]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCandidate(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.CEO]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAllCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pcec-batches",
  authenticate,
  requireRole([Role.CEO]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getOpenPcecBatches(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batches/bulk-approve",
  authenticate,
  requireRole([Role.CEO]),
  validate(BulkApprovePcecBatchesSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.bulkApprovePcecBatches(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batches/:pcecBatchId/approve",
  authenticate,
  requireRole([Role.CEO]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approvePcecBatch(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/sidebar-stats",
  authenticate,
  requireRole([Role.CEO]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getSidebarStats(req, res);
    res.status(200).json(data);
  }),
);

export default router;
