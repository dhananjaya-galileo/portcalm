import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { DependantOnboardingController } from "../controllers/dependantOnboarding.controller";
import { AddDependantSchema, CommentSchema, RequiredCommentSchema, UpdateDependantSchema } from "../validators/dependant.schema";
import { DEPENDANT_WORKFLOW_ROLES } from "../services/dependantOnboarding.service";

const router = Router();
const controller = new DependantOnboardingController();

const CAN_MANAGE_DEPENDANTS = [Role.DIVISION_ER, Role.DIVISION_HEAD];

router.post(
  "/employees/:employeeId/dependants",
  authenticate,
  requireRole(CAN_MANAGE_DEPENDANTS),
  validate(AddDependantSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.addDependant(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/employees/:employeeId/dependants",
  authenticate,
  requireRole(CAN_MANAGE_DEPENDANTS),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDependants(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/dependants/:id",
  authenticate,
  requireRole(CAN_MANAGE_DEPENDANTS),
  validate(UpdateDependantSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateDependant(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/dependants/:id/documents",
  authenticate,
  requireRole(CAN_MANAGE_DEPENDANTS),
  uploadLocalStorage.any(),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.uploadDocuments(req, res);
    res.status(201).json(data);
  }),
);

router.post(
  "/employees/:employeeId/dependants/initiate-onboarding",
  authenticate,
  requireRole(CAN_MANAGE_DEPENDANTS),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.initiateOnboarding(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/dependant-onboarding",
  authenticate,
  requireRole(DEPENDANT_WORKFLOW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/dependant-onboarding/:formId",
  authenticate,
  requireRole(DEPENDANT_WORKFLOW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDetail(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/dependant-onboarding/:formId/approve",
  authenticate,
  requireRole(DEPENDANT_WORKFLOW_ROLES),
  validate(CommentSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/dependant-onboarding/:formId/reject",
  authenticate,
  requireRole(DEPENDANT_WORKFLOW_ROLES),
  validate(RequiredCommentSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reject(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/dependant-onboarding/:formId/request-correction",
  authenticate,
  requireRole(DEPENDANT_WORKFLOW_ROLES),
  validate(RequiredCommentSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.requestCorrection(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/dependant-onboarding/:formId/resolve-correction",
  authenticate,
  requireRole(DEPENDANT_WORKFLOW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.resolveCorrection(req, res);
    res.status(200).json(data);
  }),
);

export default router;
