import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { TransferSettingsController } from "../controllers/transferSettings.controller";
import { updateLetterSettingsSchema } from "../validators/transfer.schema";

const router = Router();
const controller = new TransferSettingsController();

router.use(authenticate);
router.use(requireRole([Role.SUPER_ADMIN]));

router.get("/", AsyncErrorHandler.wrap(controller.get));
router.put("/", validate(updateLetterSettingsSchema), AsyncErrorHandler.wrap(controller.update));

export default router;
