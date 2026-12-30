import { Router } from "express";
import { EmbassyController } from "./embassy.controller";
import { AsyncErrorHandler } from "../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { validate, validateQuery } from "../../middlewares/validate.middleware";
import { EMBASSY_MANAGE_ROLES, EMBASSY_SELECT_ROLES } from "./embassy.roles";
import {
  CreateEmbassySchema,
  UpdateEmbassySchema,
  ListEmbassyQuerySchema,
} from "./embassy.validator";

const router = Router({ mergeParams: true });
const controller = new EmbassyController();

// Dropdown: active embassies of the chosen country
router.get(
  "/active",
  authenticate,
  requireRole(EMBASSY_SELECT_ROLES),
  validateQuery(ListEmbassyQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    res.status(200).json(await controller.listActive(req));
  }),
);

// Maintenance list
router.get(
  "/",
  authenticate,
  requireRole(EMBASSY_MANAGE_ROLES),
  validateQuery(ListEmbassyQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    res.status(200).json(await controller.list(req));
  }),
);

router.post(
  "/",
  authenticate,
  requireRole(EMBASSY_MANAGE_ROLES),
  validate(CreateEmbassySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    res.status(201).json(await controller.create(req));
  }),
);

// Edit, activate or deactivate (no delete: old applications keep their reference)
router.patch(
  "/:id",
  authenticate,
  requireRole(EMBASSY_MANAGE_ROLES),
  validate(UpdateEmbassySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    res.status(200).json(await controller.update(req));
  }),
);

export default router;
