import { Router } from "express";
import { ForexRateController } from "./forexRate.controller";
import { AsyncErrorHandler } from "../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { Role } from "../../config/roles";
import { uploadLocalStorage } from "../../middlewares/upload.middleware";
import { DOCUMENT_TYPES } from "../../config/documentTypes.config";

const router = Router({ mergeParams: true });
const controller = new ForexRateController();

// CREATE - Finance uploads daily rate (optional FX email image)
router.post(
  "/",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.FINANCE_TEAM, Role.FINANCE_HEAD]),
  uploadLocalStorage.single(DOCUMENT_TYPES.FX_EMAIL),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.create(req, res);
    res.status(201).json(data);
  }),
);

// LIST - paginated with filters
router.get(
  "/list",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    Role.VISA_TEAM_HEAD,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  }),
);

// GET LATEST rate
router.get(
  "/latest",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getLatest(req, res);
    res.status(200).json(data);
  }),
);

// GET by date range
router.get(
  "/date-range",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    Role.VISA_TEAM_HEAD,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDateRange(req, res);
    res.status(200).json(data);
  }),
);

// GET by date
router.get(
  "/by-date/:date",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getByDate(req, res);
    res.status(200).json(data);
  }),
);

// UPDATE
router.patch(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.FINANCE_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.update(req, res);
    res.status(200).json(data);
  }),
);

// DELETE
router.delete(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.FINANCE_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.delete(req, res);
    res.status(200).json(data);
  }),
);

// GET by ID
router.get(
  "/:id",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    Role.VISA_TEAM_HEAD,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  }),
);

export default router;
