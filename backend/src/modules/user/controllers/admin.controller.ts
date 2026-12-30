// backend/src/modules/user/controllers/admin.controller.ts

// admin.controller.ts
import { Request, Response, NextFunction } from "express";
import { adminService } from "../services/admin.service";
import { Role } from "../../../config/roles";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { FinanceService } from "../services/finance.service";
import {
  getBanksQuerySchema,
  bankIdParamSchema,
  createApprovalTemplateSchema,
  createApprovalTemplateStepSchema,
  approvalTemplateIdParamSchema,
  createCandidateApprovalTemplateSchema,
  createCandidateApprovalTemplateStepSchema,
  candidateApprovalTemplateIdParamSchema,
} from "../validators/admin.schema";
import { securityConfigService } from "../services/securityConfig.service";

export class AdminController extends BaseController {
  // Check if super admin exists (public)
  checkSuperAdminExists = async (): Promise<any> => {
    const exists = await adminService.checkSuperAdminExists();
    return {
      success: true,
      data: {
        superAdminExists: exists,
        canSetup: !exists,
      },
      message: exists
        ? "Super admin already exists. System is already set up."
        : "No super admin found. System setup required.",
    };
  };

  // Create initial super admin (public)
  createInitialSuperAdmin = async (
    req: Request,
    _res: Response,
    _next: NextFunction
  ): Promise<any> => {
    const { name, email, password, phone, team, modules } = req.body;

    // Check if super admin already exists
    const superAdminExists = await adminService.checkSuperAdminExists();
    if (superAdminExists) {
      throw new ErrorHandler(
        "Super admin already exists. Initial setup is already complete.",
        400
      );
    }

    const user = await adminService.createInitialSuperAdmin(
      {
        name,
        email,
        password,
        phone,
        role: Role.SUPER_ADMIN,
        team,
      },
      modules
    );

    return {
      success: true,
      data: {
        id: user.id,
        publicId: user.publicId,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
      message:
        "Initial super admin created successfully! Please login with your credentials.",
    };
  };

  // Create super admin (authenticated)
  createSuperAdmin = async (
    req: Request,
    _res: Response,
    _next: NextFunction
  ): Promise<any> => {
    const creator = (req as any).user;
    // const { name, email, password, phone, team, permissions } = req.body;
    const { name, email, password, phone, team, modules } = req.body;

    const user = await adminService.createUser(
      {
        name,
        email,
        password,
        phone,
        role: Role.SUPER_ADMIN,
        team,
      },
      creator,
      modules
    );

    return {
      success: true,
      data: {
        id: user.id,
        publicId: user.publicId,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
      message: "Super admin created successfully",
    };
  };

  // Create regular user
  createUser = async (req: Request, _res: Response, _next: NextFunction) => {
    // console.log("req.body from controller", req.body);
    const creator = (req as UserRequest).user;
    const { name: _name, email: _email, password: _password, phone: _phone, team: _team, modules } = req.body;
    const user = await adminService.createUser(req.body, creator, modules);

    return {
      success: true,
      data: {
        id: user.id,
        publicId: user.publicId,
        name: user.name,
        email: user.email,
        role: user.role,
        divisionId: user.divisionId,
        createdAt: user.createdAt,
      },
    };
  };

  createRole = async (req: Request) => {
    const { role, modules, isSystemRole, description, displayName } = req.body; // <-- roles array from API body
    return await adminService.createRole(
      role,
      modules,
      isSystemRole,
      description,
      displayName
    );
  };

  createRoles = async (req: Request) => {
    const roles = req.body; // <-- roles array from API body
    return await adminService.createRoles(roles);
  };

  getRoles = async (_req: Request) => {
    return await adminService.getRoles();
  };

  editPermissions = async (req: Request) => {
    const { modules, roleId } = req.body; // <-- roles array from API body
    return await adminService.editPermissions(modules, roleId);
  };

  createModules = async (req: Request) => {
    const modules = req.body.modules; // <-- permissions array from API body
    return await adminService.createModules(modules);
  };

  getModules = async (_req: Request) => {
    return await adminService.getModules();
  };

  createWorkflow = async (req: Request) => {
    const { workflow, workflowSteps } = req.body; // <-- workflow from API body
    return await adminService.createWorkflow(workflow, workflowSteps);
  };

  getRole = async (req: Request) => {
    const { id } = req.params;
    return await adminService.getRole(id);
  };

  getAllRoles = async (_req: Request) => {
    return await adminService.getAllRoles();
  };

  getAllDivisionOnlyNameAndId = async (_req: Request) => {
    const financeService = new FinanceService();
    return await financeService.getAllDivisionOnlyNameAndId();
  };

  getAllUsers = async (req: Request) => {
    const search = req.query.search as string | undefined;
    const role = req.query.role as string | undefined;
    const isActiveRaw = req.query.isActive as string | undefined;
    const status = req.query.status as string | undefined;
    const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

    const isActive =
      isActiveRaw === "true" ? true : isActiveRaw === "false" ? false : undefined;

    return await adminService.getAllUsers({
      search: search || undefined,
      role: role || undefined,
      isActive,
      status:
        status && ["active", "inactive", "pending"].includes(status)
          ? (status as "active" | "inactive" | "pending")
          : undefined,
      page: isNaN(page) ? 1 : page,
      limit: isNaN(limit) ? 20 : limit,
    });
  };

  getUserById = async (req: Request) => {
    const { id } = req.params;
    return await adminService.getUserById(id);
  };

  createUserGroup = async (req: Request) => {
    const { name, userIds } = req.body;
    return await adminService.createUserGroup(name, userIds);
  };

  getUserGroups = async (_req: Request) => {
    return await adminService.getUserGroups();
  };

  addUsersToGroup = async (req: Request) => {
    const { id } = req.params;
    const { userIds } = req.body;
    return await adminService.addUsersToGroup(id, userIds);
  };

  removeUserFromGroup = async (req: Request) => {
    const { id, userId } = req.params;
    return await adminService.removeUserFromGroup(id, userId);
  };

  markDivisionTest = async (req: Request) => {
    const { id } = req.params;
    const { isTest } = req.body;
    return await adminService.markDivisionAsTest(id, isTest);
  };

  getDivisionTestImpact = async (req: Request) => {
    const { id } = req.params;
    return await adminService.getDivisionTestImpact(id);
  };

  updateUser = async (req: Request) => {
    const { id } = req.params;
    const { name, email, role, phone, password: _password, team, isActive, tags } = req.body;

    return await adminService.updateUser(id, {
      name,
      email,
      role,
      phone,
      // password,
      team,
      isActive,
      tags,
    });
  };

  createBank = async (req: Request) => {
    const { name, code, branches } = req.body;
    return await adminService.createBank({ name, code, branches });
  };

  updateBank = async (req: Request) => {
    // const id = parseInt(req.params.id);
    const { id } = bankIdParamSchema.parse(req.params);
    const { name, code, branches } = req.body;
    return await adminService.updateBank(id, { name, code, branches });
  };

  getAllBanks = async (req: Request) => {
    const { includeBranches } = getBanksQuerySchema.parse(req.query);
    return await adminService.getAllBanks(includeBranches);
  };

  getBankById = async (req: Request) => {
    const { id } = bankIdParamSchema.parse(req.params);
    return await adminService.getBankById(id);
  };

  resendInvitation = async (req: Request) => {
    const { id } = req.params;
    return await adminService.resendInvitation(id);
  };

  updateSubDivisionEmployeeIdRange = async (req: Request) => {
    const { id } = req.params;
    const { employeeNoStart, employeeNoEnd } = req.body;
    const financeService = new FinanceService();
    const subDivision = await financeService.updateSubDivisionEmployeeIdRange(
      id,
      employeeNoStart,
      employeeNoEnd
    );
    return {
      success: true,
      message: "Employee ID range updated successfully",
      data: subDivision,
    };
  };

  updateSubDivisionShiftTime = async (req: Request) => {
    const { id } = req.params;
    const { shiftTime } = req.body;
    const financeService = new FinanceService();
    const subDivision = await financeService.updateSubDivisionShiftTime(id, shiftTime);
    return {
      success: true,
      message: "Shift time updated successfully",
      data: subDivision,
    };
  };

  getDashboardSummary = async () => {
    const data = await adminService.getDashboardSummary();
    return {
      success: true,
      data,
    };
  };

  getAllCandidatesForSuperAdmin = async (req: Request) => {
    const divisionCode = req.query.divisionCode as string | undefined;
    const subdivisionCode = req.query.subdivisionCode as string | undefined;
    const nationality = req.query.nationality as string | undefined;
    const employeeType = req.query.employeeType as
      | "LOCAL"
      | "EXPAT"
      | undefined;
    const status = req.query.status as string | undefined;
    const search = req.query.search as string | undefined;
    const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
    const sortBy = req.query.sortBy as string | undefined;
    const sortOrder = req.query.sortOrder as "asc" | "desc" | undefined;

    // Created date range (day / month filter) — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    if (employeeType && employeeType !== "LOCAL" && employeeType !== "EXPAT") {
      throw new ErrorHandler("Invalid employeeType: use LOCAL or EXPAT", 400);
    }

    const result = await adminService.getAllCandidatesForSuperAdmin({
      divisionCode: divisionCode || undefined,
      subdivisionCode: subdivisionCode || undefined,
      nationality: nationality || undefined,
      employeeType,
      status: status || undefined,
      search: search?.trim() || undefined,
      page: isNaN(page) ? 1 : page,
      limit: isNaN(limit) ? 20 : limit,
      sortBy: sortBy || undefined,
      sortOrder:
        sortOrder === "asc" || sortOrder === "desc" ? sortOrder : undefined,
      createdFrom,
      createdTo,
    });

    return {
      success: true,
      ...result,
    };
  };

  getAllApprovalTemplates = async (_req: Request) => {
    const data = await adminService.getAllApprovalTemplates();
    return { success: true, data };
  };

  createApprovalTemplate = async (req: Request) => {
    const input = createApprovalTemplateSchema.parse(req.body);
    return await adminService.createApprovalTemplate(input);
  };

  createApprovalTemplateStep = async (req: Request) => {
    const input = createApprovalTemplateStepSchema.parse(req.body);
    return await adminService.createApprovalTemplateStep(input);
  };

  getApprovalTemplateById = async (req: Request) => {
    const { id } = approvalTemplateIdParamSchema.parse(req.params);
    const data = await adminService.getApprovalTemplateById(id);
    return { success: true, data };
  };

  // ── Candidate Approval Templates ──────────────────────────────────────────

  getAllCandidateApprovalTemplates = async (_req: Request) => {
    const data = await adminService.getAllCandidateApprovalTemplates();
    return { success: true, data };
  };

  createCandidateApprovalTemplate = async (req: Request) => {
    const input = createCandidateApprovalTemplateSchema.parse(req.body);
    return await adminService.createCandidateApprovalTemplate(input);
  };

  createCandidateApprovalTemplateStep = async (req: Request) => {
    const input = createCandidateApprovalTemplateStepSchema.parse(req.body);
    return await adminService.createCandidateApprovalTemplateStep(input);
  };

  getCandidateApprovalTemplateById = async (req: Request) => {
    const { id } = candidateApprovalTemplateIdParamSchema.parse(req.params);
    const data = await adminService.getCandidateApprovalTemplateById(id);
    return { success: true, data };
  };

  deleteCandidate = async (req: Request) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Candidate ID is required", 400);
    await adminService.deleteCandidate(id);
    return { success: true, message: "Candidate deleted successfully" };
  };

  updateCandidateByAdmin = async (req: Request) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Candidate ID is required", 400);
    const updated = await adminService.updateCandidateByAdmin(id, req.body);
    return {
      success: true,
      message: "Candidate updated successfully",
      data: updated,
    };
  };

  getDeletedCandidates = async (req: Request) => {
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "20", 10)));
    const search = (req.query.search as string) || undefined;
    const result = await adminService.getDeletedCandidates({ page, limit, search });
    return { success: true, ...result };
  };

  restoreCandidate = async (req: Request) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Candidate ID is required", 400);
    await adminService.restoreCandidate(id);
    return { success: true, message: "Candidate restored successfully" };
  };

  getDivisionsForFilter = async () => {
    const data = await adminService.getDivisionsForFilter();
    return {
      success: true,
      data,
    };
  };

  getCandidateFilterOptionsForSuperAdmin = async (req: Request) => {
    const divisionCode = req.query.divisionCode as string | undefined;
    const data = await adminService.getCandidateFilterOptionsForSuperAdmin(
      divisionCode || undefined,
    );
    return {
      success: true,
      data,
    };
  };

  // ── Security Config ──────────────────────────────────────────────────────

  getLockedAccounts = async (req: Request) => {
    const search = (req.query.search as string) || "";
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "10", 10)));
    const result = await securityConfigService.getLockedAccounts({ search, page, limit });
    return { success: true, ...result };
  };

  unlockAccount = async (req: Request) => {
    const { email } = req.params;
    if (!email) throw new ErrorHandler("Email is required", 400);
    await securityConfigService.unlockAccount(decodeURIComponent(email));
    return { success: true, message: "Account unlocked successfully" };
  };

  getForgotPasswordCooldowns = async (req: Request) => {
    const search = (req.query.search as string) || "";
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "10", 10)));
    const result = await securityConfigService.getForgotPasswordCooldowns({ search, page, limit });
    return { success: true, ...result };
  };

  resetForgotPasswordCooldown = async (req: Request) => {
    const { email } = req.params;
    if (!email) throw new ErrorHandler("Email is required", 400);
    await securityConfigService.resetForgotPasswordCooldown(decodeURIComponent(email));
    return { success: true, message: "Password reset cooldown cleared successfully" };
  };

  // ============ Email Management ============

  searchEmailManagement = async (req: Request) => {
    const { email, type } = req.query as { email: string; type: "candidate" | "employee" };
    return adminService.searchEmailManagement(email, type);
  };

  updateCandidateEmail = async (req: Request) => {
    const { id } = req.params;
    const { newEmail, updateEmployee } = req.body;
    return adminService.updateCandidateEmail(id, newEmail, updateEmployee ?? false);
  };

  updateEmployeeEmail = async (req: Request) => {
    const { id } = req.params;
    const { newEmail } = req.body;
    return adminService.updateEmployeeEmail(id, newEmail);
  };

  checkEmployeeExistsForCandidate = async (req: Request) => {
    const { email } = req.query as { email: string };
    return adminService.checkEmployeeExistsForCandidate(email);
  };

  resendOfferLetter = async (req: Request) => {
    const { id } = req.params;
    return adminService.resendOfferLetter(id);
  };

  resendPasswordReset = async (req: Request) => {
    const { email } = req.body;
    return adminService.resendPasswordReset(email);
  };

  getEmailUpdateHistory = async (req: Request) => {
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "20", 10)));
    const search = (req.query.search as string) || "";
    const entityType = (req.query.entityType as string) || "";
    return adminService.getEmailUpdateHistory({ page, limit, search, entityType: entityType || undefined });
  };

  resetPasswordsByAdmin = async (req: Request) => {
    const targetUserId = req.params.id === "me" ? req.user.id : req.params.id;
    const { newPassword } = req.body;
    return adminService.resetPasswordsByAdmin(targetUserId, newPassword, {
      id: req.user.id,
      role: req.user.role,
    });
  };
}

export const userController = new AdminController();
