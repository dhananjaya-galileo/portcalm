import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate, validateParams } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { ConfigController } from "../controller/config.controller";
import { ConfigKeyParamSchema, UpdateConfigSchema } from "../validators/config.schema";

// Per-key access (Super Admin vs other roles) is enforced in ConfigService.
const router = Router();
const controller = new ConfigController();

router.get(
  "/:key",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD]),
  validateParams(ConfigKeyParamSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getConfig(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/:key",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD]),
  validateParams(ConfigKeyParamSchema),
  validate(UpdateConfigSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateConfig(req, res);
    res.status(200).json(data);
  }),
);

export default router;
