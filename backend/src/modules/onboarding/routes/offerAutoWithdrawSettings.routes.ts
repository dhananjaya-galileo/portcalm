import { Router } from "express";
import { Role } from "../../../config/roles";
import { authenticate } from "../../../middlewares/auth.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { OfferAutoWithdrawSettingsController } from "../controllers/offerAutoWithdrawSettings.controller";
import { UpdateOfferAutoWithdrawSettingsSchema } from "../validators/offerAutoWithdrawSettings.schema";

const router = Router();
const controller = new OfferAutoWithdrawSettingsController();

router.use(authenticate);
router.use(requireRole([Role.ONBOARDING_HEAD]));

router.get("/", AsyncErrorHandler.wrap(controller.getSettings));

router.put(
  "/",
  validate(UpdateOfferAutoWithdrawSettingsSchema),
  AsyncErrorHandler.wrap(controller.updateSettings),
);

export default router;
