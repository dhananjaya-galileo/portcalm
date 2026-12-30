import { Router } from "express";
import { CentralEmployeeController } from "../controllers/centralEmployee.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import {
  validate,
  validateMultipartData,
} from "../../../middlewares/validate.middleware";
import {
  CreateCentralEmployeeSchema,
  UpdateCentralEmployeeSchema,
  UpdateCentralEmployeeStatusSchema,
} from "../dtos/centralEmployee.dto";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import {
  handleMulterError,
  uploadLocalStorage,
  validateRequiredFiles,
} from "../../../middlewares/upload.middleware";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

const router = Router({ mergeParams: true });
const controller = new CentralEmployeeController();

/* -------------------------------- REGISTER ------------------------------- */

router.post(
  "/registration",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorage.fields([
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_SPOUSE, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_CHILD, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_DEPENDENT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_SPOUSE, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_CHILD, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_DEPENDENT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_SPOUSE_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_CHILD_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_DEPENDENT_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.NIC, maxCount: 1 },
    { name: DOCUMENT_TYPES.BIO_DATA, maxCount: 1 },
    { name: DOCUMENT_TYPES.CV, maxCount: 1 },
    { name: DOCUMENT_TYPES.BIRTH_CERTIFICATE, maxCount: 1 },
    { name: DOCUMENT_TYPES.AFFIDAVIT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PROFILE_PHOTO, maxCount: 1 },
    { name: DOCUMENT_TYPES.MARRIAGE_CERTIFICATE, maxCount: 1 },
    { name: DOCUMENT_TYPES.CENTRAL_EMPLOYEE_SIGN, maxCount: 1 },
  ]),
  handleMulterError,
  validateRequiredFiles,
  validateMultipartData(CreateCentralEmployeeSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.register(req, res);
    res.status(201).json(data);
  })
);

/* ---------------------------------- LIST --------------------------------- */

const EXECUTIVE_ROLES = [
  Role.SUPER_ADMIN,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.CEO,
  Role.COO,
  Role.GENERAL_HR_MANAGER,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
];

router.get(
  "/list",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  })
);

/* ------------------------------- DASHBOARD ------------------------------- */

router.get(
  "/dashboard",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getDashboardSummary(req, res);
    res.status(200).json(data);
  })
);

/* ------------------------------ DOCUMENTS -------------------------------- */

router.get(
  "/:employeeId/documents",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.ONBOARDING_APPROVER,
    Role.ONBOARDING_REVIEWER,
    Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
    Role.GM,
    Role.GENERAL_HR_MANAGER,
    Role.VISA_REVIEWER,
    Role.VISA_TEAM_HEAD,
    Role.POEA_VISA_PROCESSOR,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getAllDocuments(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:employeeId/documents",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorage.single("file"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.addDocument(req, res);
    res.status(201).json(data);
  })
);

router.put(
  "/:employeeId/documents/:documentId",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorage.single("file"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.updateDocument(req, res);
    res.status(200).json(data);
  })
);

/* ------------------------------- GET BY ID ------------------------------- */

router.get(
  "/:id",
  authenticate,
  requireRole(EXECUTIVE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  })
);

/* --------------------------------- UPDATE -------------------------------- */

router.put(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.DIVISION_ER, Role.DIVISION_HEAD]),
  validate(UpdateCentralEmployeeSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.update(req, res);
    res.status(200).json(data);
  })
);

/* ----------------------------- UPDATE STATUS ----------------------------- */

router.patch(
  "/:id/status",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateCentralEmployeeStatusSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.updateStatus(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------- DELETE --------------------------------- */

router.delete(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.delete(req, res);
    res.status(200).json(data);
  })
);

export default router;
