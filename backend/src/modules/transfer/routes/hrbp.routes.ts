import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { HrbpTransferController } from "../controllers/hrbp.controller";

const router = Router();
const controller = new HrbpTransferController();

router.use(authenticate);
router.use(requireRole([Role.HRBP, Role.SUPER_ADMIN]));

// Form data: my subdivision + employees + all other subdivisions
router.get("/form-data", AsyncErrorHandler.wrap(controller.getFormData));

// Initiate a new transfer request
router.post("/", AsyncErrorHandler.wrap(controller.initiateTransfer));

// Get all transfers initiated from my subdivision
router.get("/", AsyncErrorHandler.wrap(controller.getMyInitiatedTransfers));

// Get single transfer by ID
router.get("/:id", AsyncErrorHandler.wrap(controller.getTransferById));

export default router;
