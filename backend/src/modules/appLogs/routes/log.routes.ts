import express from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validateQuery } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { logController } from "../controllers/log.controller";
import { logStreamSchema } from "../validators/log.schema";

const router = express.Router();

// All log endpoints require a valid session and SUPER_ADMIN role
router.use(authenticate, requireRole([Role.SUPER_ADMIN]));

/**
 * GET /api/v1/logs/available
 * Returns dates and hours present in local log storage.
 */
router.get(
  "/available",
  AsyncErrorHandler.wrap((req, res, next) => logController.listAvailableLogs(req, res, next))
);

/**
 * GET /api/v1/logs/stream?date=YYYY-MM-DD&hour=HH&type=combined|error&files=N
 * Streams decompressed log content. Serves from local when within the 3-day
 * retention window, otherwise fetches and decompresses from S3 server-side.
 */
router.get(
  "/stream",
  validateQuery(logStreamSchema),
  AsyncErrorHandler.wrap((req, res, next) => logController.streamLogs(req, res, next))
);

export default router;
