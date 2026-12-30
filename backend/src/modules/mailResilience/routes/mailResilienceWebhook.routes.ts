import { Router } from "express";
import { MailResilienceWebhookController } from "../controllers/mailResilienceWebhook.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";

const router = Router();
const controller = new MailResilienceWebhookController();

// Deliberately no authenticate/requireRole — this is an inbound webhook from Brevo, not a
// user-facing endpoint. Auth is the ?token= query param, verified inside the controller.
router.post("/brevo", AsyncErrorHandler.wrap(controller.handleBrevoWebhook));

export default router;
