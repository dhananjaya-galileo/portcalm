import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate, validateParams, validateQuery } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { VisaPenaltyController } from "../controller/visaPenalty.controller";
import {
  ListVisaPenaltiesQuerySchema,
  ManualVisaPenaltySchema,
  PenaltyPeopleQuerySchema,
  SetBalancePeriodDieSubmissionDateSchema,
  SetDieSubmissionDateSchema,
  UpdateVisaPenaltySchema,
  VisaImmigrationIdParamsSchema,
  VisaPenaltyIdParamsSchema,
  WaiveVisaPenaltySchema,
} from "../validators/visaPenalty.schema";

const router = express.Router();
const controller = new VisaPenaltyController();

// Visa Team can view; the Visa Team Head and Super Admin can change a penalty;
// only Super Admin can add one by hand
const VIEW_ROLES = [Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN];
const MANAGE_ROLES = [Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN];
const ADD_ROLES = [Role.SUPER_ADMIN];
// Same roles that upload RV payment slips and stamps
const DIE_DATE_ROLES = [Role.VISA_TEAM, Role.VISA_TEAM_HEAD];

router.put(
  "/rv-penalty/die-submission/:visaImmigrationId",
  authenticate,
  requireRole(DIE_DATE_ROLES),
  validateParams(VisaImmigrationIdParamsSchema),
  validate(SetDieSubmissionDateSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.setDieSubmissionDate(req, res);
    res.status(200).json(data);
  }),
);

// Entered from the Balance Period page
router.put(
  "/rv-penalty/balance-period/die-submission/:visaImmigrationId",
  authenticate,
  requireRole(DIE_DATE_ROLES),
  validateParams(VisaImmigrationIdParamsSchema),
  validate(SetBalancePeriodDieSubmissionDateSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.setBalancePeriodDieSubmissionDate(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-penalty",
  authenticate,
  requireRole(VIEW_ROLES),
  validateQuery(ListVisaPenaltiesQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPenalties(req, res);
    res.status(200).json(data);
  }),
);

// Registered before "/rv-penalty/:penaltyId" so "people" isn't read as an id
router.get(
  "/rv-penalty/people",
  authenticate,
  requireRole(ADD_ROLES),
  validateQuery(PenaltyPeopleQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.searchPeopleForPenalty(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-penalty/preview",
  authenticate,
  requireRole(ADD_ROLES),
  validate(ManualVisaPenaltySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.previewManualPenalty(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-penalty",
  authenticate,
  requireRole(ADD_ROLES),
  validate(ManualVisaPenaltySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.createManualPenalty(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/rv-penalty/:penaltyId",
  authenticate,
  requireRole(VIEW_ROLES),
  validateParams(VisaPenaltyIdParamsSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPenaltyDetails(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/rv-penalty/:penaltyId",
  authenticate,
  requireRole(MANAGE_ROLES),
  validateParams(VisaPenaltyIdParamsSchema),
  validate(UpdateVisaPenaltySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updatePenalty(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-penalty/:penaltyId/waive",
  authenticate,
  requireRole(MANAGE_ROLES),
  validateParams(VisaPenaltyIdParamsSchema),
  validate(WaiveVisaPenaltySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.waivePenalty(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-penalty/:penaltyId/reactivate",
  authenticate,
  requireRole(MANAGE_ROLES),
  validateParams(VisaPenaltyIdParamsSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reactivatePenalty(req, res);
    res.status(200).json(data);
  }),
);

export default router;
