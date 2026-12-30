import { Router, Request, Response, NextFunction } from "express"; // NEW: for the letter middleware types
import { EmployeeMDController } from "../controllers/employeeMD.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import ErrorHandler from "../../../middlewares/errorHandler.middleware"; // NEW
import { Role } from "../../../config/roles";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";
import { EmployeeListStatsCardQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";
import { EmployeeFormUpdateSchema } from "../validators/employeeFormUpdate.schema";
import { UpsertEmployeeByNicOrPassportSchema } from "../validators/upsertEmployeeByNicOrPassport.schema";
import { EmployeeBillingUpdateSchema } from "../validators/employeeBillingUpdate.schema";
import {
  CreateEmployeeInternalTransferSchema,
  CreateEmployeeRejoinSchema,
  HealthCheckHistorySchema,
} from "../validators/employeeMovement.schema";
import {
  handleMulterError,
  uploadLocalStorage,
} from "../../../middlewares/upload.middleware";

const router = Router({ mergeParams: true });
const controller = new EmployeeMDController();

/* ------------- NEW: BANK CONFIRMATION LETTER MANDATORY CHECK ------------- */

// NEW: a bank details upload must come with the bank confirmation letter.
const requireBankConfirmationLetter = (req: Request, _res: Response, next: NextFunction) => {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
  if (files.bankDetails?.length && !files.bankConfirmationLetter?.length) {
    return next(
      new ErrorHandler(
        "Bank confirmation letter is mandatory when updating bank details",
        400,
      ),
    );
  }
  next();
};

/* ---------------------------------- LIST --------------------------------- */

const LIST_ROLES = [
  Role.SUPER_ADMIN,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.VISA_TEAM_HEAD,
  Role.VISA_TEAM,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.CEO,
  Role.COO,
  Role.HR_OPS,
  Role.HR_MANAGER,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_HEAD,
  Role.HR_DATA_ANALYST,
];


/* ---------------- DIVISION & SUBDIVISION FILTER OPTIONS ---------------- */

router.get(
  "/division-subdivision-filter-options",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER, Role.VISA_REVIEWER, Role.VISA_APPROVER, Role.SUPER_ADMIN, Role.POEA_VISA_PROCESSOR, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.HRBP, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDivisionSubdivisionFilterOptions(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/list",
  authenticate,
  requireRole(LIST_ROLES),
  validateQuery(EmployeeListStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  }),
);

/* --------------------------- FILTER OPTIONS ------------------------------- */

router.get(
  "/filter-options",
  authenticate,
  requireRole(LIST_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getFilterOptions(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------------------- DASHBOARD ------------------------------- */

router.get(
  "/dashboard",
  authenticate,
  requireRole([...LIST_ROLES, Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getDashboardSummary(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------------------- BY EMAIL -------------------------------- */

router.get(
  "/by-email",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getByEmail(req, res);
    res.status(200).json(data);
  }),
);

/* ---------------------- UPLOADS (Employee self-service) ------------------- */

router.post(
  "/uploads",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  uploadLocalStorage.fields([
    { name: "bankDetails", maxCount: 1 },
    { name: "bankConfirmationLetter", maxCount: 1 }, // NEW
    { name: "addressProof", maxCount: 1 },
    { name: "bankStatement", maxCount: 1 },
    { name: "bankPassbook", maxCount: 1 },
    { name: "otherDocuments", maxCount: 1 },
    { name: "birthCertificate", maxCount: 1 },
    { name: "educationCertificate", maxCount: 1 },
    { name: "gramasevaka", maxCount: 1 },
  ]),
  handleMulterError,
  requireBankConfirmationLetter, // NEW
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.uploadFiles(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------- UPDATE FORM (Employee self-service) ----------------- */

router.put(
  "/update-form",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  validate(EmployeeFormUpdateSchema), // bank field rules live in this schema
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.updateEmployeeForm(req, res);
    res.status(200).json(data);
  }),
);

/* ---------------- SELF-SERVICE REQUEST STATUS (Employee) ------------------ */

router.get(
  "/my-self-service-requests",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getMySelfServiceRequests(req, res);
    res.status(200).json(data);
  }),
);

/* --------- SELF-SERVICE EVENTS FOR APPROVAL (Division ER / HRBP) -------- */

router.get(
  "/self-service-events-for-approval",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.HRBP]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getSelfServiceEventsForApproval(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------ ACT ON SELF-SERVICE APPROVAL ------------------------- */

router.post(
  "/self-service-approval/:eventId",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.HRBP]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.actOnSelfServiceApproval(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/self-service-document/:eventId",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.HRBP, Role.EMPLOYEE, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    await controller.viewSelfServiceDocument(req, res);
  }),
);

/* ---------------------------- MY DOCUMENTS (Employee self-service) --------- */

router.get(
  "/my-documents",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getMyDocuments(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- BY CANDIDATE ------------------------------ */

router.get(
  "/by-candidate/:candidateId",
  authenticate,
  requireRole(LIST_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getByCandidateId(req, res);
    res.status(200).json(data);
  }),
);

/* --------------------------- BY EMPLOYEE ID ------------------------------ */

router.get(
  "/by-employee-id/:employeeId",
  authenticate,
  requireRole(LIST_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getByEmployeeId(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- BY DIVISION ------------------------------- */

router.get(
  "/by-division/:divisionCode",
  authenticate,
  requireRole(LIST_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getByDivision(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- DIVISION STATS ---------------------------------- */

router.get(
  "/division-stats/:divisionCode",
  authenticate,
  requireRole(LIST_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getDivisionStats(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------------------ DOCUMENTS -------------------------------- */

router.get(
  "/:employeeId/documents",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.DIVISION_ER, Role.DIVISION_HEAD, Role.PAYROLL_ANALYST, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getDocuments(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/:employeeId/documents/:documentId",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  uploadLocalStorage.single("file"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.replaceDocument(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- C-1 REPORT -------------------------------- */

router.get(
  "/c1-report",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    await controller.generateC1Report(req, res);
  }),
);

/* -------------------- RV VISA ISSUED APPROVED RV REQUEST ---------------- */

router.get(
  "/rv-visa-issued-approved",
  authenticate,
  requireRole([
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getRvVisaIssuedWithApprovedRvRequest(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

/* -------------------- RV VISA ISSUED PENDING APPROVAL ------------------- */

router.get(
  "/rv-visa-issued-pending-approval",
  authenticate,
  requireRole([
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getRvVisaIssuedWithPendingApproval(req, res);
    res.status(200).json(data);
  }),
);

/* --------------------------------- DELETE -------------------------------- */

router.delete(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.softDelete(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------- DELETED LIST --------------------------- */

router.get(
  "/deleted",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getDeleted(req, res);
    res.status(200).json(data);
  }),
);

/* --------------------------------- RESTORE ------------------------------- */

router.post(
  "/:id/restore",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.restore(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------------------- GET BY ID ------------------------------- */

router.get(
  "/:id",
  authenticate,
  requireRole(LIST_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------- ALLOWANCES (Payroll Analyst) ----------------------- */

router.put(
  "/:employeeId/allowances/conveyance",
  authenticate,
  requireRole([Role.PAYROLL_ANALYST, Role.SUPER_ADMIN, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.upsertConveyanceAllowance(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/:employeeId/allowances/:allowanceType",
  authenticate,
  requireRole([Role.PAYROLL_ANALYST, Role.SUPER_ADMIN, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.upsertAllowance(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------- DELETE ALLOWANCE (Payroll Analyst) ----------------- */

router.delete(
  "/:employeeId/allowances/:allowanceType",
  authenticate,
  requireRole([Role.PAYROLL_ANALYST, Role.SUPER_ADMIN, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.deleteAllowance(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------- DELETE VARIABLE PAY (Payroll Analyst) -------------- */

router.delete(
  "/:employeeId/variable-pays/:variableType",
  authenticate,
  requireRole([Role.PAYROLL_ANALYST, Role.SUPER_ADMIN, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.deleteVariablePay(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------- VARIABLE PAYS (Payroll Analyst) -------------------- */

router.put(
  "/:employeeId/variable-pays/:variableType",
  authenticate,
  requireRole([Role.PAYROLL_ANALYST, Role.SUPER_ADMIN, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.upsertVariablePay(req, res);
    res.status(200).json(data);
  }),
);


/* ------------------------------- UPDATE BY ID (Super Admin) -------------- */

router.put(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.updateById(req, res);
    res.status(200).json(data);
  }),
);

/* -------- SUBMIT BILLING DATA EDIT FOR APPROVAL (Payroll / HR Analyst) ---- */

router.put(
  "/:id/billing-data",
  authenticate,
  requireRole([Role.PAYROLL_ANALYST, Role.HR_DATA_ANALYST]),
  validate(EmployeeBillingUpdateSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.updateBillingData(req, res);
    res.status(200).json(data);
  }),
);

/* -------- REJOIN / INTERNAL TRANSFER (Super Admin / Payroll / HR Analyst) - */

// Super Admin changes apply at once; an analyst's wait for Payroll Head approval.
const MOVEMENT_RECORD_ROLES = [Role.SUPER_ADMIN, Role.PAYROLL_ANALYST, Role.HR_DATA_ANALYST];

router.post(
  "/:id/rejoins",
  authenticate,
  requireRole(MOVEMENT_RECORD_ROLES),
  validate(CreateEmployeeRejoinSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.addRejoin(req, res);
    res.status(201).json(data);
  }),
);

router.post(
  "/:id/internal-transfers",
  authenticate,
  requireRole(MOVEMENT_RECORD_ROLES),
  validate(CreateEmployeeInternalTransferSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.addInternalTransfer(req, res);
    res.status(201).json(data);
  }),
);

router.put(
  "/:id/rejoins/:rejoinId",
  authenticate,
  requireRole(MOVEMENT_RECORD_ROLES),
  validate(CreateEmployeeRejoinSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.updateRejoin(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/:id/internal-transfers/:transferId",
  authenticate,
  requireRole(MOVEMENT_RECORD_ROLES),
  validate(CreateEmployeeInternalTransferSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.updateInternalTransfer(req, res);
    res.status(200).json(data);
  }),
);

/* ------------- HEALTH CHECK HISTORY (Super Admin / Payroll) -------------- */

router.get(
  "/:employeeId/health-check-histories",
  authenticate,
  requireRole([...MOVEMENT_RECORD_ROLES, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.getHealthCheckHistories(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:employeeId/health-check-histories",
  authenticate,
  requireRole(MOVEMENT_RECORD_ROLES),
  validate(HealthCheckHistorySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.addHealthCheckHistory(req, res);
    res.status(201).json(data);
  }),
);

router.put(
  "/:employeeId/health-check-histories/:historyId",
  authenticate,
  requireRole(MOVEMENT_RECORD_ROLES),
  validate(HealthCheckHistorySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.updateHealthCheckHistory(req, res);
    res.status(200).json(data);
  }),
);

/* --------------------- UPSERT EMPLOYEE BY NIC/PASSPORT ------------------- */

router.post(
  "/upsert-by-nic-or-passport",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD]),
  validate(UpsertEmployeeByNicOrPassportSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.upsertByNicOrPassport(req, res);
    res.status(200).json(data);
  }),
);

export default router;