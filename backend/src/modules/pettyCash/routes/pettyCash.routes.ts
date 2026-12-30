import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { PettyCashController } from "../controller/pettyCash.controller";

const router = Router();
const controller = new PettyCashController();

/** GET all petty cash - status filter (optional), pagination, search */
router.get(
  "/",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getList(req, res);
    res.status(200).json(data);
  })
);

/** GET petty cash stats summary */
router.get(
  "/stats",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getStats(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/pending",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingList(req, res);
    res.status(200).json(data);
  })
);

// Ledger routes (must be before /:id to avoid wildcard match)
router.post(
  "/ledger/add-balance",
  authenticate,
  requireRole([Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.addBalance(req, res);
    res.status(201).json(data);
  })
);

router.get(
  "/ledger/balance",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getBalance(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/ledger/entries",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getLedgerEntries(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/ledger/summary",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getLedgerSummary(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/:id/receipts",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getReceipts(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/:id/batch-candidates",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getBatchCandidates(req, res);
    res.status(200).json(data);
  })
);

/** GET VP Work Order Landing Endorsement data (for display) */
router.get(
  "/:id/landing-endorsement-data",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getLandingEndorsementData(req, res);
    res.status(200).json(data);
  })
);

/** GET VP Work Order Landing Endorsement Excel export */
router.get(
  "/:id/landing-endorsement-export",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getLandingEndorsementExport(req, res);
  })
);

/** GET VP Work Order Landing Endorsement PDF export */
router.get(
  "/:id/landing-endorsement-pdf",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getLandingEndorsementPdf(req, res);
  })
);

/** GET VP Work Order Health Check up data (HCU only) */
router.get(
  "/:id/hcu-work-order-data",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getHcuWorkOrderData(req, res);
    res.status(200).json(data);
  })
);

/** GET VP Work Order Health Check up Excel export (HCU only) */
router.get(
  "/:id/hcu-work-order-export",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getHcuWorkOrderExport(req, res);
  })
);

/** GET VP Work Order Health Check up PDF export (HCU only) */
router.get(
  "/:id/hcu-work-order-pdf",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getHcuWorkOrderPdf(req, res);
  })
);

/** GET VP Work Order Residence Visa data (RV only) */
router.get(
  "/:id/rv-work-order-data",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getRvWorkOrderData(req, res);
    res.status(200).json(data);
  })
);

/** GET VP Work Order Residence Visa Excel export (RV only) */
router.get(
  "/:id/rv-work-order-export",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getRvWorkOrderExport(req, res);
  })
);

/** GET VP Work Order Residence Visa PDF export (RV only) */
router.get(
  "/:id/rv-work-order-pdf",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getRvWorkOrderPdf(req, res);
  })
);

/** GET returned amount for a petty cash — sum of ADJUSTMENT credits from ledger */
router.get(
  "/:id/returned-amount",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getReturnedAmount(req, res);
    res.status(200).json(data);
  })
);

/** GET trust receipt for a petty cash; generates and uploads to S3 on first call */
router.get(
  "/:id/trust-receipt",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getTrustReceipt(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/:id",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:id/approve-visa",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:id/approve-hr",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:id/approve-finance",
  authenticate,
  requireRole([Role.FINANCE_TEAM, Role.FINANCE_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  })
);

router.patch(
  "/:id/collect-cash",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.collectCash(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:id/reject-visa",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reject(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:id/reject-hr",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reject(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:id/reject-finance",
  authenticate,
  requireRole([Role.FINANCE_TEAM, Role.FINANCE_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reject(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/:id/adjustment",
  authenticate,
  requireRole([Role.FINANCE_TEAM, Role.FINANCE_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.addAdjustment(req, res);
    res.status(201).json(data);
  })
);

router.patch(
  "/:id/update-status",
  authenticate,
  requireRole([Role.FINANCE_TEAM, Role.FINANCE_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateStatus(req, res);
    res.status(200).json(data);
  })
);

export default router;
