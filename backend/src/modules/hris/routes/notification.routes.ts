import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { NotificationController } from "../controller/notification.controller";

const router = Router({ mergeParams: true });

const notificationController = new NotificationController();

const NOTIFICATION_ALLOWED_ROLES = Object.values(Role) as Role[];
router.get(
  "/",
  authenticate,
  requireRole(NOTIFICATION_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await notificationController.getUserNotifications(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/stats",
  authenticate,
  requireRole(NOTIFICATION_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await notificationController.getStats(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:notificationId/read",
  authenticate,
  requireRole(NOTIFICATION_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await notificationController.markAsRead(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/mark-all-read",
  authenticate,
  requireRole(NOTIFICATION_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await notificationController.markAllAsRead(req, res);
    res.status(200).json(data);
  }),
);

export default router;