// admin.routes.ts
import express from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { userController } from "../controllers/admin.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";

import {
  setupSuperAdminSchema,
  createSuperAdminSchema,
  createUserSchema,
  updateUserSchema,
  createRoleSchema,
  createUserGroupSchema,
  addUsersToGroupSchema,
  markDivisionTestSchema,
  rolesArraySchema,
  createModulesSchema,
  createWorkflowSchema,
  editPermissionSchema,
  createApprovalTemplateSchema,
  createApprovalTemplateStepSchema,
  createCandidateApprovalTemplateSchema,
  createCandidateApprovalTemplateStepSchema,
  emailManagementSearchSchema,
  updateEmailManagementSchema,
  adminResetPasswordSchema,
} from "../validators/admin.schema";
import { createDivisionSchema, updateEmployeeIdRangeSchema, updateSubDivisionShiftTimeSchema } from "../validators/finance.schema";
import { UpdateCandidateByAdminSchema } from "../validators/updateCandidateAdmin.schema";
import { FinanceController } from "../controllers/finance.controller";
import { createBankSchema, updateBankSchema } from "../validators/admin.schema";

const router = express.Router();

/**
 * ==============================================
 * PUBLIC ROUTES
 * ==============================================
 */

// Check if super admin exists
router.get(
  "/check-super-admin",
  AsyncErrorHandler.wrap(async (_req, res) => {
    const result = await userController.checkSuperAdminExists();
    return res.status(200).json(result);
  })
);

// Initial super admin setup
router.post(
  "/setup/super-admin",
  validate(setupSuperAdminSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const result = await userController.createInitialSuperAdmin(req, res, next);
    if (result) return res.status(201).json(result);
  })
);

/**
 * ==============================================
 * PROTECTED ROUTES
 * ==============================================
 */

// Create super admin (only by super admin)
router.post(
  "/super-admin",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createSuperAdminSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const result = await userController.createSuperAdmin(req, res, next);
    if (result) return res.status(201).json(result);
  })
);

// Create regular user
router.post(
  "/",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createUserSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const result = await userController.createUser(req, res, next);
    if (result) return res.status(201).json(result);
  })
);

router.post(
  "/create-role",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createRoleSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.createRole(req);
    return res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  "/create-roles",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(rolesArraySchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.createRoles(req);
    return res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.get(
  "/get-roles-with-modules",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.getRoles(req);
    return res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  "/edit-permissions",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(editPermissionSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.editPermissions(req);
    return res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  "/create-modules",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createModulesSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.createModules(req);
    return res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.get(
  "/get-modules",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.getModules(req);
    return res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  "/create-workflow",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createWorkflowSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.createWorkflow(req);
    return res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.get(
  "/get-role/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.getRole(req);
    return res.status(200).json({
      success: true,
      data: result,
    });
  })
);

router.get(
  "/get-roles",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await userController.getAllRoles(req);
    return res.status(200).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  "/create-division",
  authenticate,
  validate(createDivisionSchema),
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await FinanceController.createDivision(req);
    res.status(200).json(data);
  })
);

router.get(
  "/get-divisions",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await userController.getAllDivisionOnlyNameAndId(req);
    res.status(200).json(data);
  })
);

router.get(
  "/dashboard-summary",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (_req, res) => {
    const result = await userController.getDashboardSummary();
    res.status(200).json(result);
  })
);

router.get(
  "/candidates",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.HR_DATA_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await userController.getAllCandidatesForSuperAdmin(req);
    res.status(200).json(result);
  })
);

router.delete(
  "/candidates/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await userController.deleteCandidate(req);
    res.status(200).json(result);
  })
);

router.put(
  "/candidates/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateCandidateByAdminSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await userController.updateCandidateByAdmin(req);
    res.status(200).json(result);
  })
);

router.get(
  "/deleted-candidates",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await userController.getDeletedCandidates(req);
    res.status(200).json(result);
  })
);

router.post(
  "/candidates/:id/restore",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await userController.restoreCandidate(req);
    res.status(200).json(result);
  })
);

router.get(
  "/divisions-for-filter",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD, Role.PAYROLL_HEAD, Role.PAYROLL_TEAM, Role.DIVISION_HEAD, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.GM, Role.PAYROLL_ANALYST, Role.DIVISION_ER, Role.FINANCE_HEAD, Role.FINANCE_TEAM, Role.HR_DATA_ANALYST,
  Role.ONBOARDING_HEAD, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(async (_req, res) => {
    const result = await userController.getDivisionsForFilter();
    res.status(200).json(result);
  })
);

router.get(
  "/candidates/filter-options",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.HR_DATA_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await userController.getCandidateFilterOptionsForSuperAdmin(req);
    res.status(200).json(result);
  })
);

router.get(
  "/get-users",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getAllUsers(req);
    res.status(200).json(data);
  })
);

router.post(
  "/user-groups",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createUserGroupSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.createUserGroup(req);
    res.status(201).json({ success: true, message: "User group created successfully", data });
  })
);

router.get(
  "/user-groups",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getUserGroups(req);
    res.status(200).json({ success: true, data });
  })
);

router.post(
  "/user-groups/:id/users",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(addUsersToGroupSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.addUsersToGroup(req);
    res.status(200).json({ success: true, message: "Users added to group successfully", data });
  })
);

router.delete(
  "/user-groups/:id/users/:userId",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.removeUserFromGroup(req);
    res.status(200).json({ success: true, message: "User removed from group successfully", data });
  })
);

router.get(
  "/get-user/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getUserById(req);
    res.status(200).json(data);
  })
);

router.put(
  "/update-user/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(updateUserSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.updateUser(req);
    res.status(200).json({
      success: true,
      message: "User updated successfully",
      data,
    });
  })
);

router.post(
  "/users/:id/reset-password",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.HR_OPS]),
  validate(adminResetPasswordSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.resetPasswordsByAdmin(req);
    res.status(200).json({
      success: true,
      message: "Password reset successfully",
      data,
    });
  })
);

router.post(
  "/banks",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createBankSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.createBank(req);
    res.status(201).json(data);
  })
);

router.put(
  "/banks/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(updateBankSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.updateBank(req);
    res.status(200).json(data);
  })
);

router.get(
  "/banks",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getAllBanks(req);
    res.status(200).json(data);
  })
);

router.get(
  "/banks/:id",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getBankById(req);
    res.status(200).json(data);
  })
);

// Resend invitation to user who hasn't accepted yet
router.post(
  "/user/:id/resend-invitation",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.resendInvitation(req);
    res.status(200).json(data);
  })
);

// Get a single division by ID (with subdivisions)
router.get(
  "/get-division/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_ANALYST, Role.PAYROLL_HEAD, Role.HR_DATA_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await FinanceController.getDivisionById(req);
    res.status(200).json(data);
  })
);

// Mark/unmark a division as Test — separate from the general division update
// flow. Every employee, candidate, and subdivision under a test division is
// excluded from live billing and reports.
router.patch(
  "/divisions/:id/mark-test",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(markDivisionTestSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.markDivisionTest(req);
    res.status(200).json({ success: true, message: "Division test status updated successfully", data });
  })
);

// Preview how many employee/candidate accounts will be affected before
// marking/unmarking a division as Test.
router.get(
  "/divisions/:id/test-impact",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getDivisionTestImpact(req);
    res.status(200).json({ success: true, data });
  })
);

// Update employeeIdStart and employeeIdEnd on a subdivision
router.put(
  "/subdivision/:id/employee-id-range",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(updateEmployeeIdRangeSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.updateSubDivisionEmployeeIdRange(req);
    res.status(200).json(data);
  })
);

// Update shift times on a subdivision
router.put(
  "/subdivision/:id/shift-time",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(updateSubDivisionShiftTimeSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.updateSubDivisionShiftTime(req);
    res.status(200).json(data);
  })
);

// ============ Approval Template Routes ============

router.get(
  "/approval-templates",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (_req, res) => {
    const data = await userController.getAllApprovalTemplates(_req);
    res.status(200).json(data);
  })
);

router.post(
  "/approval-templates",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createApprovalTemplateSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.createApprovalTemplate(req);
    res.status(201).json(data);
  })
);

router.post(
  "/approval-template-steps",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createApprovalTemplateStepSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.createApprovalTemplateStep(req);
    res.status(201).json(data);
  })
);

router.get(
  "/approval-templates/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getApprovalTemplateById(req);
    res.status(200).json(data);
  })
);

// ============ Candidate Approval Template Routes ============

router.get(
  "/candidate-approval-templates",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (_req, res) => {
    const data = await userController.getAllCandidateApprovalTemplates(_req);
    res.status(200).json(data);
  })
);

router.post(
  "/candidate-approval-templates",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createCandidateApprovalTemplateSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.createCandidateApprovalTemplate(req);
    res.status(201).json(data);
  })
);

router.post(
  "/candidate-approval-template-steps",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(createCandidateApprovalTemplateStepSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.createCandidateApprovalTemplateStep(req);
    res.status(201).json(data);
  })
);

router.get(
  "/candidate-approval-templates/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getCandidateApprovalTemplateById(req);
    res.status(200).json(data);
  })
);

// ============ Security Config Routes ============

router.get(
  "/config/locked-accounts",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getLockedAccounts(req);
    res.status(200).json(data);
  })
);

router.delete(
  "/config/locked-accounts/:email",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.unlockAccount(req);
    res.status(200).json(data);
  })
);

router.get(
  "/config/forgot-password-cooldowns",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getForgotPasswordCooldowns(req);
    res.status(200).json(data);
  })
);

router.delete(
  "/config/forgot-password-cooldowns/:email",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.resetForgotPasswordCooldown(req);
    res.status(200).json(data);
  })
);

// ============ Email Management Routes ============

router.get(
  "/email-management/search",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validateQuery(emailManagementSearchSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.searchEmailManagement(req);
    res.status(200).json({ success: true, data });
  })
);

router.get(
  "/email-management/check-employee",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.checkEmployeeExistsForCandidate(req);
    res.status(200).json({ success: true, data });
  })
);

router.patch(
  "/email-management/candidate/:id/email",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(updateEmailManagementSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.updateCandidateEmail(req);
    res.status(200).json(data);
  })
);

router.patch(
  "/email-management/employee/:id/email",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(updateEmailManagementSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.updateEmployeeEmail(req);
    res.status(200).json(data);
  })
);

router.post(
  "/email-management/candidate/:id/resend-offer-letter",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.resendOfferLetter(req);
    res.status(200).json(data);
  })
);

router.post(
  "/email-management/resend-password-reset",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.resendPasswordReset(req);
    res.status(200).json(data);
  })
);

router.get(
  "/email-management/history",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getEmailUpdateHistory(req);
    res.status(200).json(data);
  })
);

export default router;
