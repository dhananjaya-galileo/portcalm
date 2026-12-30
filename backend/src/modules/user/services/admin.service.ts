// backend/src/modules/user/services/admin.service.ts

// admin.service.ts (Updated with UserRole Management)

import { Role } from "../../../config/roles";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";

import {
  CreateInitialSuperAdminDto,
  CreateUserDto,
  UserResponseDto,
} from "../dtos/user.dto";
import HashService from "../../../security/encryption/hash";

import { AuthService } from "./auth.service";

import { ModuleRegistryBaseDTO } from "../dtos/moduleRegistry.dto";
import { CreateRoleDto } from "../dtos/roles.dto";
import { getRoleDescription } from "../../../utils/roleUtils";

import {
  Prisma,
  RolePermission,
  Permission,
  OnboardingStatus,
} from "../../../../prisma/generated/prisma/client";
import { UserTag } from "../../../../prisma/generated/prisma/enums";



import { prisma } from "../../../lib/prisma";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import {
  CreateBankInput,
  UpdateBankInput,
  CreateApprovalTemplateInput,
  CreateApprovalTemplateStepInput,
  CreateCandidateApprovalTemplateInput,
  CreateCandidateApprovalTemplateStepInput,
} from "../validators/admin.schema";
import { bankRepository } from "../repositories/bank.repository";
import { userGroupRepository } from "../repositories/userGroup.repository";
import {
  approvalTemplateRepository,
  approvalTemplateStepRepository,
} from "../repositories/approvalTemplate.repository";
import {
  candidateApprovalTemplateRepository,
  candidateApprovalTemplateStepRepository,
} from "../repositories/candidateApprovalTemplate.repository";
import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { DivisionsRepository } from "../repositories/divisions.repository";
import {
  adminRepository,
  UserRepository,
} from "../repositories/user.repository";
import { RolesRepository } from "../repositories/roles.repository";
import { UserRolesRepository } from "../repositories/userRoles.repository";
import { RolePermissionRepository } from "../repositories/rolePermission.repository";
import { AccessControl } from "../../../security/rbac/access-control";
import { ModuleRegistryRepository } from "../repositories/moduleRegistry.repository";
import { PermissionRepository } from "../repositories/permission.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { S3Service } from "../../../services/s3.service";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import refreshTokenRepository from "../repositories/refreshToken.repository";
import { logAudit } from "../../audit/hooks/manualAuditHook";
import { requestContext } from "../../../context/requestContext";
import { ENV } from "../../../config/env";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { UpdateCandidateByAdminInput } from "../validators/updateCandidateAdmin.schema";
import { syncWordPressUser, updateWordPressEmail, syncUserStatusToCALM, getToken, getUserByEmail } from "../../../services/wordpress.service";

export class AdminService extends BaseService {
  private accessControl: AccessControl;
  private rolesRepository: RolesRepository;
  private userRolesRepository: UserRolesRepository;
  private moduleRegistryRepository: ModuleRegistryRepository;
  private permissionRepository: PermissionRepository;
  private rolePermissionsRepository: RolePermissionRepository;
  private workflowRepository = new WorkflowRepository();
  private userRepository = new UserRepository();
  private candidateRepository = new CandidateRepository();
  private divisionsRepository = new DivisionsRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();

  constructor() {
    super();
    this.accessControl = new AccessControl();
    this.rolesRepository = new RolesRepository();
    this.userRolesRepository = new UserRolesRepository();
    this.moduleRegistryRepository = new ModuleRegistryRepository();
    this.permissionRepository = new PermissionRepository();
    this.rolePermissionsRepository = new RolePermissionRepository();
    this.userRepository = new UserRepository();
  }

  // Check if super admin exists
  async checkSuperAdminExists(): Promise<boolean> {
    const count = await adminRepository.countSuperAdmins();
    return count > 0;
  }

  async getSuperAdmin() {
    return await adminRepository.findFirstSuperAdmin();
  }

  // Method to create initial super admin (no creator, no validation)
  async createInitialSuperAdmin(
    dto: CreateInitialSuperAdminDto,
    modules: { moduleCode: string; canRead: boolean; canWrite: boolean }[],
  ) {
    // Double-check that no super admin exists (for safety)
    const existingSuperAdmin = await adminRepository.findFirstSuperAdmin();

    // console.log("modules", modules);

    if (existingSuperAdmin) {
      throw new ErrorHandler(
        "Super admin already exists. Initial setup is already complete.",
        400,
      );
    }

    // Check if email already exists
    const emailExists = await adminRepository.emailExists(dto.email);

    if (emailExists) {
      throw new ErrorHandler("Email already registered", 400);
    }

    // Hash password
    const passwordHash = await HashService.hashPassword(dto.password);

    // Create in User table
    const user = await adminRepository.create({
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      passwordHash: passwordHash,
      role: dto.role,
      team: dto.team,
      createdBy: null,
      isActive: true,
      isAccepted: dto.isAccepted,
      // isInvited: dto.isInvited,
    });

    // const role = await this.rolesRepository.findByName(dto.role);

    const description = getRoleDescription(dto.role);

    const role = await this.rolesRepository.create({
      name: dto.role,
      displayName: "Super Admin",
      description: description,
      isSystemRole: true,
    });

    if (role) {
      await this.userRolesRepository.create({
        userId: user.id,
        roleId: role.id,
      });
    }

    await Promise.all(
      modules.map(async (module) => {
        const permission = await this.permissionRepository.create({
          moduleCode: module.moduleCode,
          action: "",
          canRead: module.canRead,
          canWrite: module.canWrite,
        });

        await this.rolePermissionsRepository.create({
          roleId: role.id,
          permissionId: permission.id,
        });
      }),
    );

    return new UserResponseDto(user);
  }

  // Method to create user (including super admin)
  async createUser(
    dto: CreateUserDto,
    creator: any,
    _permissions?: { moduleCode: string; canRead: boolean; canWrite: boolean }[],
  ) {
    const role = await this.rolesRepository.findByName(dto.role);

    if (!role) {
      throw new ErrorHandler(`Role ${dto.role} does not exist`, 400);
    }

    // Check if email already exists
    const emailExists = await adminRepository.emailExists(dto.email);

    if (emailExists) {
      throw new ErrorHandler("Email already registered", 400);
    }

    // For super admin creation
    if (dto.role === Role.SUPER_ADMIN) {
      // Only allow if creator is super admin
      if (creator.role !== Role.SUPER_ADMIN) {
        throw new ErrorHandler(
          "Only super admin can create other super admins",
          400,
        );
      }
    }

    // Handle password
    let passwordHash: string;
    if (dto.password) {
      passwordHash = await HashService.hashPassword(dto.password);
    } else {
      // Generate a strong random password
      const randomPassword = HashService.generateRandomPassword();
      passwordHash = await HashService.hashPassword(randomPassword);

      // Note: You might want to send this password via email
      // console.log(`Generated password for ${dto.email}: ${randomPassword}`);
    }

    // Create in User table
    const user = await adminRepository.create({
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      passwordHash: passwordHash,
      role: dto.role,
      // divisionId: dto.divisionId,
      createdBy: creator.id,
      team: dto.team,
      isActive: true,
      isAccepted: dto.isAccepted,
      // isInvited: dto.isInvited,
      tags: dto.tags ?? [],
    });

    if (role) {
      await this.userRolesRepository.create({
        userId: user.id,
        roleId: role.id,
      });
    }

    await AuthService.forgotPassword(user.email);

    return new UserResponseDto(user);
  }

  async createRole(
    role: string,
    modules: { moduleCode: string; canRead: boolean; canWrite: boolean }[],
    isSystemRole: boolean,
    description?: string,
    displayName?: string,
  ) {
    if (!role) {
      throw new ErrorHandler("Role is required", 400);
    }

    const isRoleExisted = await this.rolesRepository.findByName(role);
    if (isRoleExisted) {
      throw new ErrorHandler("Role already exists", 400);
    }

    const newDescription = description ?? getRoleDescription(role);

    const newRole = await this.rolesRepository.create({
      name: role,
      displayName: displayName,
      description: newDescription,
      isSystemRole,
    });

    // Batch create permissions
    const permissions = await this.permissionRepository.createManyAndReturn(
      modules.map((module) => ({
        moduleCode: module.moduleCode,
        action: "",
        canRead: module.canRead,
        canWrite: module.canWrite,
      })),
    );

    // Batch create role-permission associations
    await this.rolePermissionsRepository.createManyAndReturn(
      permissions.map((permission) => ({
        roleId: newRole.id,
        permissionId: permission.id,
      })),
    );

    return newRole;
  }

  /**
   * Legacy method - kept for backward compatibility
   */
  async createRoles(roles: CreateRoleDto[]) {
    if (!Array.isArray(roles) || roles.length === 0) {
      throw new ErrorHandler("Roles array is required", 400);
    }

    return this.executeInTransaction(async (tx) => {
      // 1️⃣ Bulk insert all roles at once
      const createdRoles = await this.rolesRepository.createMany(
        roles.map((dto) => ({
          name: dto.name,
          description: dto.description,
          displayName: dto.displayName,
          isSystemRole: dto.isSystemRole,
        })),
        tx,
      );

      // 2️⃣ Prepare all permissions with role mapping info
      const allPermissions: any = [];
      const roleIndexMap: any = []; // Track which permissions belong to which role

      roles.forEach((dto, roleIndex) => {
        dto.modules.forEach((module) => {
          allPermissions.push({
            moduleCode: module.moduleCode,
            action: "",
            canRead: module.canRead,
            canWrite: module.canWrite,
          });
          roleIndexMap.push(roleIndex);
        });
      });

      // 3️⃣ Bulk insert all permissions
      const createdPermissions =
        await this.permissionRepository.createManyAndReturn(allPermissions, tx);

      // 4️⃣ Bulk insert all role-permission mappings
      const rolePermissionMappings = createdPermissions.map(
        (permission, idx) => ({
          roleId: createdRoles[roleIndexMap[idx]].id,
          permissionId: permission.id,
        }),
      );

      await this.rolePermissionsRepository.createManyAndReturn(
        rolePermissionMappings,
        tx,
      );

      // 5️⃣ Return metadata
      return createdRoles.map((role: any) => ({
        roleId: role.id,
        roleName: role.name,
      }));
    });
  }

  async getRoles() {
    const roles = await this.rolesRepository.getRoles();

    return roles;
  }

  async editPermissions(
    modules: {
      moduleCode: string;
      canRead: boolean;
      canWrite: boolean;
    }[],
    roleId: string,
  ) {
    if (!Array.isArray(modules)) {
      throw new ErrorHandler("Permissions array is required", 400);
    }

    if (!roleId) {
      throw new ErrorHandler("Role ID is required", 400);
    }

    return this.executeInTransaction(async (tx) => {
      const role = await this.rolesRepository.findById(roleId);
      if (!role) {
        throw new ErrorHandler("Role not found", 404);
      }

      // Get all current permissions for this role WITH permission details using direct Prisma
      const currentRolePermissions = await tx.rolePermission.findMany({
        where: { roleId: roleId },
        include: {
          permission: true,
        },
      });

      // Extract current module codes that have permissions
      const currentModuleCodes = currentRolePermissions
        .map((rp: RolePermission & { permission: Permission }) => {
          return rp.permission?.moduleCode;
        })
        .filter((code: string | undefined) => code !== undefined) as string[];

      // Extract incoming module codes
      const incomingModuleCodes = modules.map((module) => module.moduleCode);

      // Find modules to remove (present in current but not in incoming)
      const modulesToRemove = currentModuleCodes.filter(
        (moduleCode: string) => !incomingModuleCodes.includes(moduleCode),
      );

      // Find role-permission IDs to delete
      const rolePermissionsToDelete = currentRolePermissions
        .filter((rp: RolePermission & { permission: Permission }) =>
          modulesToRemove.includes(rp.permission?.moduleCode || ""),
        )
        .map((rp: RolePermission) => rp.id);

      // Delete role-permissions that are no longer needed
      if (rolePermissionsToDelete.length > 0) {
        await tx.rolePermission.deleteMany({
          where: {
            id: { in: rolePermissionsToDelete },
          },
        });

        // Also delete the associated permissions
        const permissionIdsToDelete = currentRolePermissions
          .filter((rp: RolePermission & { permission: Permission }) =>
            modulesToRemove.includes(rp.permission?.moduleCode || ""),
          )
          .map((rp: RolePermission) => rp.permissionId);

        if (permissionIdsToDelete.length > 0) {
          await tx.permission.deleteMany({
            where: {
              id: { in: permissionIdsToDelete },
            },
          });
        }
      }

      // Process each module from the request
      const results = await Promise.all(
        modules.map(async (module) => {
          if (!module.moduleCode) {
            throw new ErrorHandler("Module code is required", 400);
          }

          // Find existing role permission for this module
          const existingRolePermission = currentRolePermissions.find(
            (rp: RolePermission & { permission: Permission }) =>
              rp.permission?.moduleCode === module.moduleCode,
          );

          if (existingRolePermission) {
            // Update existing permission
            return await tx.permission.update({
              where: { id: existingRolePermission.permissionId },
              data: {
                canRead: module.canRead,
                canWrite: module.canWrite,
              },
            });
          } else {
            // Create new permission
            const newPermission = await tx.permission.create({
              data: {
                moduleCode: module.moduleCode,
                action: "default",
                canRead: module.canRead,
                canWrite: module.canWrite,
              },
            });

            // Associate with role
            await tx.rolePermission.create({
              data: {
                roleId: roleId,
                permissionId: newPermission.id,
              },
            });

            return newPermission;
          }
        }),
      );

      return {
        success: true,
        data: {
          updated: results.length,
          removed: rolePermissionsToDelete.length,
        },
      };
    });
  }

  async createModules(modules: ModuleRegistryBaseDTO[]) {
    if (!Array.isArray(modules) || modules.length === 0) {
      throw new ErrorHandler("Permissions array is required", 403);
    }

    const moduleRegistryWithMeta = modules.map((module) => ({
      ...module,
    }));

    return await this.moduleRegistryRepository.createBulk(
      moduleRegistryWithMeta,
    );
  }

  async getModules() {
    return await this.moduleRegistryRepository.findAll();
  }

  async createWorkflow(
    data: Prisma.WorkflowCreateInput,
    workflowSteps: {
      stepOrder: number;
      role: string;
      conditionField?: string;
      conditionValue?: string;
    }[],
  ) {
    const workflow = await this.workflowRepository.createWorkflow(data);

    await Promise.all(
      workflowSteps.map((step) =>
        this.workflowRepository.createWorkflowStep({
          ...step,
          workflowId: workflow.id,
        }),
      ),
    );

    return workflow;
  }

  async upsertWorkflow(
    data: { code: string; name: string; isActive?: boolean },
    workflowSteps: {
      stepOrder: number;
      role: string;
      conditionField?: string;
      conditionValue?: string;
    }[],
  ) {
    return this.workflowRepository.upsertWorkflow(data, workflowSteps);
  }

  async getRole(id: string) {
    return this.executeInTransaction(async (_tx) => {
      const result = await this.rolesRepository.findByIdWithRelation(id);

      if (!result) {
        throw new ErrorHandler("Role not found", 400);
      }

      // Extract permissions from rolePermissions
      const permissions = result.rolePermissions.map((rp) => rp.permission);

      // Extract and sanitize users
      const safeUsers = result.userRoles.map((ur) => {
        const { passwordHash: _passwordHash, deletedBy: _deletedBy, ...safeUser } = ur.user;
        return safeUser;
      });

      // Clean up the role object (remove junction tables)
      const { rolePermissions: _rolePermissions, userRoles: _userRoles, ...cleanRole } = result;

      return {
        role: cleanRole,
        permissions,
        users: safeUsers,
      };
    });
  }

  async getAllRoles() {
    return this.rolesRepository.getAllRoles();
  }

  async getAllUsers(params?: {
    search?: string;
    role?: string;
    isActive?: boolean;
    status?: "active" | "inactive" | "pending";
    page?: number;
    limit?: number;
  }) {
    return this.userRepository.getAllUsers(params);
  }

  async getUserById(id: string) {
    return this.userRepository.findById(id);
  }

  async createUserGroup(name: string, userIds: string[]) {
    const uniqueIds = [...new Set(userIds)];
    const foundUsers = await this.userRepository.findByIds(uniqueIds);
    if (foundUsers.length !== uniqueIds.length) {
      throw new ErrorHandler("One or more selected users could not be found", 400);
    }
    return userGroupRepository.create(name, uniqueIds);
  }

  async getUserGroups() {
    return userGroupRepository.findAll();
  }

  async addUsersToGroup(groupId: string, userIds: string[]) {
    const group = await userGroupRepository.findById(groupId);
    if (!group) {
      throw new ErrorHandler("User group not found", 404);
    }
    const uniqueIds = [...new Set(userIds)];
    const foundUsers = await this.userRepository.findByIds(uniqueIds);
    if (foundUsers.length !== uniqueIds.length) {
      throw new ErrorHandler("One or more selected users could not be found", 400);
    }
    return userGroupRepository.addUsers(groupId, uniqueIds);
  }

  async removeUserFromGroup(groupId: string, userId: string) {
    const group = await userGroupRepository.findById(groupId);
    if (!group) {
      throw new ErrorHandler("User group not found", 404);
    }
    if (!group.users.some((u) => u.id === userId)) {
      throw new ErrorHandler("User is not a member of this group", 400);
    }
    return userGroupRepository.removeUser(groupId, userId);
  }

  // Resolves the Employee/Candidate portal-login User accounts under a
  // division, split by role — used both to preview and to apply the
  // "mark division as test" cascade.
  private async getDivisionTestTargets(divisionCode: string) {
    const [employeeEmails, candidateEmails] = await Promise.all([
      this.employeeMasterDataRepository.getEmailsByDivisionCode(divisionCode),
      this.candidateRepository.getEmailsByDivisionCode(divisionCode),
    ]);
    const emails = [...new Set([...employeeEmails, ...candidateEmails])];
    const users = await this.userRepository.findByEmailsAndRoles(emails, [
      Role.EMPLOYEE,
      Role.CANDIDATE,
    ]);
    return {
      employeeUserIds: users.filter((u) => u.role === Role.EMPLOYEE).map((u) => u.id),
      candidateUserIds: users.filter((u) => u.role === Role.CANDIDATE).map((u) => u.id),
    };
  }

  async getDivisionTestImpact(id: string) {
    const division = await this.divisionsRepository.getDivisionById(id);
    if (!division) {
      throw new ErrorHandler("Division not found", 404);
    }
    const { employeeUserIds, candidateUserIds } = await this.getDivisionTestTargets(
      division.productCode,
    );
    return {
      employeeCount: employeeUserIds.length,
      candidateCount: candidateUserIds.length,
    };
  }

  async markDivisionAsTest(id: string, isTest: boolean) {
    const division = await this.divisionsRepository.getDivisionById(id);
    if (!division) {
      throw new ErrorHandler("Division not found", 404);
    }

    const updatedDivision = await this.divisionsRepository.updateDivision(id, {
      tags: isTest ? ["TEST"] : [],
    });

    const { employeeUserIds, candidateUserIds } = await this.getDivisionTestTargets(
      division.productCode,
    );
    const tags: UserTag[] = isTest ? ["TEST"] : [];
    await this.userRepository.updateTagsByIds(
      [...employeeUserIds, ...candidateUserIds],
      tags,
    );

    return {
      division: updatedDivision,
      employeeCount: employeeUserIds.length,
      candidateCount: candidateUserIds.length,
    };
  }

  async updateUser(
    id: string,
    data: {
      name?: string;
      email?: string;
      role?: string;
      phone?: string | null;
      team?: string;
      isActive?: boolean;
      tags?: UserTag[];
    },
  ) {
    // Check if user exists
    const existingUser = await this.userRepository.findById(id);
    if (!existingUser) {
      throw new ErrorHandler("User not found", 404);
    }

    const isCandidateOrEmployee =
      existingUser.role === "CANDIDATE" || existingUser.role === "EMPLOYEE";

    // Block role changes for CANDIDATE and EMPLOYEE — managed via their own modules
    if (isCandidateOrEmployee && data.role && data.role !== existingUser.role) {
      throw new ErrorHandler(
        "Role cannot be changed for Candidate and Employee users from this interface.",
        403,
      );
    }

    const emailChanged = !!(data.email && data.email !== existingUser.email);

    // If email is being changed, check if it's already taken
    if (emailChanged) {
      const emailExists = await adminRepository.emailExists(data.email!);
      if (emailExists) {
        throw new ErrorHandler("Email already registered", 400);
      }
    }

    // If role is being changed (non-candidate/employee), verify it exists and update user roles
    if (!isCandidateOrEmployee && data.role && data.role !== existingUser.role) {
      const role = await this.rolesRepository.findByName(data.role);
      if (!role) {
        throw new ErrorHandler(`Role ${data.role} does not exist`, 400);
      }
      await this.userRolesRepository.removeAllRolesFromUser(id);
      await this.userRolesRepository.create({ userId: id, roleId: role.id });
    }

    const updateData: any = { ...data };
    let updatedUser: any;

    if (isCandidateOrEmployee) {
      // ── Fetch the linked candidate/employee record (for history + rollback) ──
      let linkedId: string | null = null;
      let linkedName = "";
      let linkedCandidateId: string | null = null; // EMPLOYEE only: the linked candidate record

      if (existingUser.role === "CANDIDATE") {
        const candidate = await prisma.candidate.findFirst({
          where: { email: existingUser.email },
          select: { id: true, fullName: true, contactNumber: true },
        });
        if (candidate) {
          linkedId = candidate.id;
          linkedName = candidate.fullName;
        }
      } else {
        // EMPLOYEE — also capture candidateId for cascade sync
        const employee = await prisma.employee.findFirst({
          where: { email: existingUser.email },
          select: { id: true, fullName: true, contactNumber: true, candidateId: true },
        });
        if (employee) {
          linkedId = employee.id;
          linkedName = employee.fullName;
          linkedCandidateId = employee.candidateId ?? null;
        }
      }

      // Build the fields to push into the candidate/employee table
      const linkedUpdate: Record<string, any> = {};
      if (data.name !== undefined) linkedUpdate.fullName = data.name;
      if (data.email !== undefined) linkedUpdate.email = data.email;
      if (data.phone !== undefined) linkedUpdate.contactNumber = data.phone ?? null;

      // ── Atomic DB transaction: user + employee + candidate (all three for EMPLOYEE) ──
      try {
        updatedUser = await prisma.$transaction(async (tx) => {
          const user = await tx.user.update({ where: { id }, data: updateData });

          if (Object.keys(linkedUpdate).length > 0) {
            if (existingUser.role === "CANDIDATE") {
              await tx.candidate.updateMany({
                where: { email: existingUser.email },
                data: linkedUpdate,
              });
            } else {
              // Update employee table
              await tx.employee.updateMany({
                where: { email: existingUser.email },
                data: linkedUpdate,
              });

              // Also cascade to the linked candidate record
              if (linkedCandidateId) {
                await tx.candidate.update({
                  where: { id: linkedCandidateId },
                  data: linkedUpdate,
                });
              }
            }
          }

          return user;
        });
      } catch (dbErr: any) {
        throw new ErrorHandler(
          dbErr?.message || "Failed to update user. Please try again.",
          500,
        );
      }

      // ── Save email change history ──
      if (emailChanged && linkedId) {
        await this.saveEmailUpdateHistory({
          entityType: existingUser.role.toLowerCase(),
          entityId: linkedId,
          entityName: linkedName,
          oldEmail: existingUser.email,
          newEmail: data.email!,
        });
      }

      // ── CALM sync — non-blocking, never creates a CALM user ──
      // Runs only if something CALM cares about changed, and only if the person
      // already exists in CALM (candidates not yet onboarded are skipped).
      // One ordered chain: profile first (finds the CALM user by the OLD email),
      // then status, only when it changed.
      const nameChanged = data.name !== undefined && data.name !== existingUser.name;
      const phoneChanged = data.phone !== undefined && (data.phone ?? null) !== (existingUser.phone ?? null);
      const statusChanged = data.isActive !== undefined && data.isActive !== existingUser.isActive;

      if (nameChanged || phoneChanged || emailChanged || statusChanged) {
        const calmStatus: "active" | "inactive" = updatedUser.isActive ? "active" : "inactive";
        const wpPayload = {
          ...updatedUser,
          first_name: updatedUser.name || "User",
          last_name: "",
          full_name: updatedUser.name || "",
          display_name: updatedUser.name || "",
          mobile_no: updatedUser.phone || "",
        };

        void (async () => {
          try {
            const token = await getToken();
            const calmUser = await getUserByEmail(token, existingUser.email);
            // Not in CALM yet: skip, EXCEPT an inactive employee (e.g. resigned and
            // never synced), who must exist in CALM as Inactive.
            const createInactiveEmployee = !calmUser && existingUser.role === "EMPLOYEE" && calmStatus === "inactive";
            if (!calmUser && !createInactiveEmployee) {
              console.log(`CALM sync skipped for ${existingUser.email}: not in CALM yet`);
              return;
            }

            let profileSynced = false;
            let createdInactive = false;
            try {
              // Profile only: no groups, no courses (those belong to onboarding / status changes)
              const synced = await syncWordPressUser(wpPayload, existingUser.email, { skipGroupsAndCourses: true });
              profileSynced = true;
              createdInactive = createInactiveEmployee && !!synced?.isNewUser;
            } catch (err: any) {
              console.error(`CALM profile sync failed for ${existingUser.email}:`, err?.message || err);
            }

            if (!statusChanged && !createdInactive) return;
            const statusEmail = profileSynced ? updatedUser.email : existingUser.email;
            try {
              const res = await syncUserStatusToCALM(statusEmail, calmStatus);
              console.log(`syncUserStatusToCALM result for ${statusEmail}:`, res);
            } catch (err: any) {
              console.error(`syncUserStatusToCALM failed for ${statusEmail}:`, err?.message || err);
            }
          } catch (err: any) {
            console.error(`CALM sync (user update) threw for ${existingUser.email}:`, err?.message || err);
          }
        })();
      }
    } else {
      // ── Standard update for all other roles ──
      updatedUser = await this.userRepository.update(id, updateData);

      // Sync active/inactive status to CALM — non-blocking
      // void syncUserStatusToCALM(updatedUser.email, updatedUser.isActive ? "active" : "inactive")
      //   .then((res) => console.log(`syncUserStatusToCALM result for ${updatedUser.email}:`, res))
      //   .catch((err) => console.error(`syncUserStatusToCALM failed for ${updatedUser.email}:`, err?.message || err));

      // // Sync profile to WordPress — fire-and-forget
      // try {
      //   const wpPayload = {
      //     ...updatedUser,
      //     first_name: updatedUser.name || "User",
      //     last_name: "",
      //     full_name: updatedUser.name || "",
      //     display_name: updatedUser.name || "",
      //   };
      //   void syncWordPressUser(wpPayload, existingUser.email).catch((err: any) => {
      //     console.error("Failed to sync user update to WordPress", err?.message || err);
      //   });
      // } catch (err: any) {
      //   console.error("WordPress sync (fire-and-forget) threw:", err?.message || err);
      // }
    }

    return new UserResponseDto(updatedUser);
  }

  async createBank(input: CreateBankInput) {
    const { name, code, branches } = input;

    const existingBank = await bankRepository.findByCode(code);
    if (existingBank) {
      throw new ErrorHandler(`Bank with code '${code}' already exists`, 400);
    }

    const bank = await prisma.bank.create({
      data: {
        name,
        code,
        branches: branches?.length
          ? {
            createMany: {
              data: branches.map(({ name, code, swiftCode }) => ({
                name,
                code,
                swiftCode,
              })),
            },
          }
          : undefined,
      },
      include: {
        branches: { orderBy: { name: "asc" } },
      },
    });

    return { success: true, message: "Bank created successfully", data: bank };
  }

  async updateBank(id: string, input: UpdateBankInput) {
    const { name, code, branches } = input;

    const existingBank = await bankRepository.findById(id);
    if (!existingBank) {
      throw new ErrorHandler("Bank not found", 404);
    }

    if (code && code !== existingBank.code) {
      const codeExists = await bankRepository.findByCode(code);
      if (codeExists) {
        throw new ErrorHandler(`Bank with code '${code}' already exists`, 400);
      }
    }

    const bank = await prisma.$transaction(async (tx) => {
      await tx.bank.update({
        where: { id },
        data: {
          ...(name && { name }),
          ...(code && { code }),
        },
      });

      if (branches) {
        const existingBranches = branches.filter((b) => b.id);
        const newBranches = branches.filter((b) => !b.id);

        const currentBranches = await tx.bankBranch.findMany({
          where: { bankId: id },
          select: { id: true },
        });

        const branchIdsToKeep = existingBranches.map((b) => b.id!);
        const branchIdsToDelete = currentBranches
          .map((b) => b.id)
          .filter((bid) => !branchIdsToKeep.includes(bid));

        if (branchIdsToDelete.length > 0) {
          await tx.bankBranch.deleteMany({
            where: { id: { in: branchIdsToDelete } },
          });
        }

        for (const branch of existingBranches) {
          await tx.bankBranch.update({
            where: { id: branch.id },
            data: {
              name: branch.name,
              code: branch.code,
              swiftCode: branch.swiftCode,
            },
          });
        }

        if (newBranches.length > 0) {
          await tx.bankBranch.createMany({
            data: newBranches.map((b) => ({
              name: b.name,
              code: b.code,
              swiftCode: b.swiftCode,
              bankId: id,
            })),
          });
        }
      }

      return tx.bank.findUnique({
        where: { id },
        include: { branches: { orderBy: { name: "asc" } } },
      });
    });

    return { success: true, message: "Bank updated successfully", data: bank };
  }

  async getAllBanks(includeBranches: boolean = false) {
    const banks = includeBranches
      ? await bankRepository.findAllWithBranches()
      : await bankRepository.findAll();
    return { success: true, data: banks };
  }

  async getBankById(id: string) {
    const bank = await bankRepository.findWithBranches(id);
    if (!bank) throw new ErrorHandler("Bank not found", 404);
    return { success: true, data: bank };
  }

  /**
   * Super admin: get all candidates with pagination, search, and filters.
   * employeeType: 'LOCAL' | 'EXPAT' maps to isExpat false/true.
   * status: OnboardingStatus value (PENDING | IN_PROGRESS | APPROVED | REJECTED | CANCELLED).
   */
  /** Valid sort fields for candidates */
  private static CANDIDATE_SORT_FIELDS = [
    "fullName",
    "positionAppliedFor",
    "divisionCode",
    "isExpat",
    "commencementDate",
    "createdAt",
  ] as const;

  async getAllCandidatesForSuperAdmin(params: {
    divisionCode?: string;
    subdivisionCode?: string;
    nationality?: string;
    employeeType?: "LOCAL" | "EXPAT";
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
    createdFrom?: Date;
    createdTo?: Date;
  }) {
    const {
      divisionCode,
      subdivisionCode,
      nationality,
      employeeType,
      status,
      search,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      sortOrder = "desc",
      createdFrom,
      createdTo,
    } = params;
    const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
    const take = Math.min(100, Math.max(1, limit));

    const where: Prisma.CandidateWhereInput = { isDeleted: false };

    if (divisionCode) where.divisionCode = divisionCode;
    if (subdivisionCode) where.subdivisionCode = subdivisionCode;
    if (nationality) where.nationality = nationality;
    if (employeeType === "LOCAL") where.isExpat = false;
    if (employeeType === "EXPAT") where.isExpat = true;

    if (createdFrom || createdTo) {
      where.createdAt = {
        ...(createdFrom ? { gte: createdFrom } : {}),
        ...(createdTo ? { lte: createdTo } : {}),
      };
    }

    if (search?.trim()) {
      const s = search.trim();
      where.OR = [
        { fullName: { contains: s, mode: "insensitive" } },
        { nameWithInitials: { contains: s, mode: "insensitive" } },
        { email: { contains: s, mode: "insensitive" } },
        { employeeId: { contains: s, mode: "insensitive" } },
        { employeeNo: { contains: s, mode: "insensitive" } },
        { nicOrPassport: { contains: s, mode: "insensitive" } },
        { positionAppliedFor: { contains: s, mode: "insensitive" } },
        { designation: { title: { contains: s, mode: "insensitive" } } },
      ];
    }

    // Status filter: OnboardingForm.id === Candidate.id (by convention)
    if (status) {
      const validStatuses = Object.values(OnboardingStatus) as string[];
      if (!validStatuses.includes(status)) {
        throw new ErrorHandler(
          `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
          400,
        );
      }
      const matchingFormIds = await prisma.onboardingForm.findMany({
        where: { status: status as OnboardingStatus },
        select: { id: true },
      });
      const ids = matchingFormIds.map((f) => f.id);
      where.id = { in: ids };
    }

    const orderByField = AdminService.CANDIDATE_SORT_FIELDS.includes(
      sortBy as (typeof AdminService.CANDIDATE_SORT_FIELDS)[number],
    )
      ? sortBy
      : "createdAt";
    const orderBy: Prisma.CandidateOrderByWithRelationInput = {
      [orderByField]: sortOrder,
    };

    const [candidates, total] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take,
        orderBy,
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: { select: { title: true } },
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          nationality: true,
          isExpat: true,
          entryType: true,
          commencementDate: true,
          createdAt: true,
          updatedAt: true,
          // Latest profile photo, for the avatar in the list
          documents: {
            where: { documentType: "PROFILE-PHOTO" },
            orderBy: { uploadedAt: "desc" },
            take: 1,
            select: { fileKey: true },
          },
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    const s3Service = new S3Service();

    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        candidates.map((c) => c.divisionCode),
        candidates.map((c) => c.subdivisionCode),
      );

    // Fetch onboarding form statuses for the current page of candidates
    const candidateIds = candidates.map((c) => c.id);
    const forms = await prisma.onboardingForm.findMany({
      where: { id: { in: candidateIds } },
      select: { id: true, status: true, currentStepOrder: true },
    });
    const formMap = new Map(forms.map((f) => [f.id, f]));

    const data = await Promise.all(candidates.map(async (c) => {
      const form = formMap.get(c.id);
      const designation =
        c.designation &&
          typeof c.designation === "object" &&
          "title" in c.designation
          ? (c.designation as { title: string }).title
          : null;
      const statusVal = form?.status ?? null;
      const { designation: _d, documents, ...rest } = c;

      // Signed link to the photo; a missing or unreadable photo just leaves the initials
      let profilePhotoUrl: string | null = null;
      const photoKey = documents?.[0]?.fileKey;
      if (photoKey) {
        try {
          profilePhotoUrl = await s3Service.getCandidateDownloadUrl({
            candidateId: c.id,
            fileRecord: { candidateId: c.id, s3Key: photoKey },
            expiresIn: 3600,
          });
        } catch {
          /* keep initials */
        }
      }

      return {
        ...rest,
        profilePhotoUrl,
        designation: designation ?? "",
        divisionName: divisionMap[c.divisionCode ?? ""] ?? null,
        subDivisionName: subdivisionMap[c.subdivisionCode ?? ""] ?? null,
        status: statusVal,
        onboardingStatus: statusVal,
        currentStepOrder: form?.currentStepOrder ?? null,
      };
    }));

    return {
      data,
      pagination: {
        total,
        page: Math.max(1, page),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /** Super admin: full update of a candidate record (mirrors employee master-data update-by-id). */
  async updateCandidateByAdmin(candidateId: string, data: UpdateCandidateByAdminInput) {
    const existing = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
    });
    if (!existing) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const {
      visaImmigration,
      removedVisaImmigrationIds,
      emergencyContacts,
      languageSkills,
      computerSkills,
      previousEmployments,
      educations,
      personalReferences,
      allowances,
      variablePays,
      ...candidateFields
    } = data;

    // Compensate for the -1 day applied on read for both local and expat
    if (candidateFields.contractEndDate) {
      const d = new Date(candidateFields.contractEndDate);
      d.setDate(d.getDate() + 1);
      (candidateFields as Record<string, unknown>).contractEndDate = d;
    }

    const result = await this.executeInTransaction(async (tx) => {
      if (Object.keys(candidateFields).length > 0) {
        await tx.candidate.update({
          where: { id: candidateId },
          data: candidateFields,
        });
      }

      // Upserts previous-passport / previous-residence-visa rows by id instead of
      // delete-and-recreate, since CandidateDocument cascade-deletes off their id too.
      const upsertVisaChildren = async (
        delegate: any,
        items: any[] | undefined,
        visaImmigrationId: string,
        extraCreateData: Record<string, unknown> = {},
      ) => {
        if (!items?.length) return;
        const existingChildren = await delegate.findMany({
          where: { visaImmigrationId },
          select: { id: true },
        });
        const existingChildIds = new Set(existingChildren.map((c: { id: string }) => c.id));
        for (const item of items) {
          const { id: childId, ...fields } = item;
          if (childId && existingChildIds.has(childId)) {
            await delegate.update({ where: { id: childId }, data: fields });
          } else {
            await delegate.create({ data: { ...fields, ...extraCreateData, visaImmigrationId } });
          }
        }
      };

      // Delete only visa/immigration records the user explicitly removed in the form.
      // Ownership-scoped to this candidate so a stray/tampered id can't delete another
      // candidate's record. This is the only place a dependant's row (and, via cascade,
      // its documents) is intentionally destroyed.
      if (removedVisaImmigrationIds?.length) {
        await tx.candidateVisaImmigration.deleteMany({
          where: { id: { in: removedVisaImmigrationIds }, candidateId },
        });
      }

      // Upsert visa & immigration records by id. Records are never deleted here just
      // because they're missing from the payload — CandidateDocument, CandidatePreviousPassport
      // and CandidatePreviousResidenceVisa all cascade-delete off visaImmigrationId, so replacing
      // a dependant's row wholesale would silently destroy their uploaded documents and history.
      if (visaImmigration) {
        const existingVisas = await tx.candidateVisaImmigration.findMany({
          where: { candidateId },
          select: { id: true },
        });
        const existingVisaIds = new Set(existingVisas.map((e: { id: string }) => e.id));

        for (const v of visaImmigration) {
          const {
            id: visaId,
            previousPassports,
            previousResidenceVisas,
            leHistories,
            removedPreviousPassportIds,
            removedPreviousResidenceVisaIds,
            removedLeHistoryIds,
            ...visaFields
          } = v as Record<string, unknown> & {
            id?: string;
            previousPassports?: unknown[];
            previousResidenceVisas?: unknown[];
            leHistories?: unknown[];
            removedPreviousPassportIds?: string[];
            removedPreviousResidenceVisaIds?: string[];
            removedLeHistoryIds?: string[];
          };

          if (visaId && existingVisaIds.has(visaId)) {
            await tx.candidateVisaImmigration.update({
              where: { id: visaId },
              data: visaFields as Prisma.CandidateVisaImmigrationUpdateInput,
            });
            if (removedPreviousPassportIds?.length) {
              await tx.candidatePreviousPassport.deleteMany({
                where: { id: { in: removedPreviousPassportIds }, visaImmigrationId: visaId },
              });
            }
            await upsertVisaChildren(tx.candidatePreviousPassport, previousPassports as any[], visaId);
            if (removedPreviousResidenceVisaIds?.length) {
              await tx.candidatePreviousResidenceVisa.deleteMany({
                where: { id: { in: removedPreviousResidenceVisaIds }, visaImmigrationId: visaId },
              });
            }
            await upsertVisaChildren(tx.candidatePreviousResidenceVisa, previousResidenceVisas as any[], visaId);
            // LE history feeds LEP billing for past periods (landingEndorsement.service.ts).
            if (removedLeHistoryIds?.length) {
              await tx.candidateLeHistory.deleteMany({
                where: { id: { in: removedLeHistoryIds }, visaImmigrationId: visaId, candidateId },
              });
            }
            await upsertVisaChildren(tx.candidateLeHistory, leHistories as any[], visaId, { candidateId });
          } else {
            const stripId = ({ id: _id, ...rest }: any) => rest;
            await tx.candidateVisaImmigration.create({
              data: {
                ...(visaFields as Prisma.CandidateVisaImmigrationUncheckedCreateWithoutCandidateInput),
                candidateId,
                previousPassports: previousPassports?.length
                  ? { create: (previousPassports as any[]).map(stripId) }
                  : undefined,
                previousResidenceVisas: previousResidenceVisas?.length
                  ? { create: (previousResidenceVisas as any[]).map(stripId) }
                  : undefined,
                leHistories: leHistories?.length
                  ? { create: (leHistories as any[]).map((h) => ({ ...stripId(h), candidateId })) }
                  : undefined,
              },
            });
          }
        }
      }

      if (emergencyContacts) {
        await tx.candidateEmergencyContact.deleteMany({
          where: { candidateId },
        });
        if (emergencyContacts.length > 0) {
          await tx.candidateEmergencyContact.createMany({
            data: emergencyContacts.map((c) => ({ ...c, candidateId })),
          });
        }
      }

      if (languageSkills) {
        await tx.candidateLanguageSkill.deleteMany({ where: { candidateId } });
        if (languageSkills.length > 0) {
          await tx.candidateLanguageSkill.createMany({
            data: languageSkills.map((s) => ({ ...s, candidateId })),
          });
        }
      }

      if (computerSkills) {
        await tx.candidateComputerSkill.deleteMany({ where: { candidateId } });
        if (computerSkills.length > 0) {
          await tx.candidateComputerSkill.createMany({
            data: computerSkills.map((s) => ({ ...s, candidateId })),
          });
        }
      }

      if (previousEmployments) {
        await tx.candidatePreviousEmployment.deleteMany({
          where: { candidateId },
        });
        if (previousEmployments.length > 0) {
          await tx.candidatePreviousEmployment.createMany({
            data: previousEmployments.map((e) => ({ ...e, candidateId })),
          });
        }
      }

      if (educations) {
        await tx.candidateEducation.deleteMany({ where: { candidateId } });
        if (educations.length > 0) {
          await tx.candidateEducation.createMany({
            data: educations.map((e) => ({ ...e, candidateId })),
          });
        }
      }

      if (personalReferences) {
        await tx.candidatePersonalReference.deleteMany({
          where: { candidateId },
        });
        if (personalReferences.length > 0) {
          await tx.candidatePersonalReference.createMany({
            data: personalReferences.map((r) => ({ ...r, candidateId })),
          });
        }
      }

      if (allowances) {
        await tx.candidateAllowance.deleteMany({ where: { candidateId } });
        if (allowances.length > 0) {
          await tx.candidateAllowance.createMany({
            data: allowances.map((a) => ({ ...a, candidateId })),
          });
        }
      }

      if (variablePays) {
        await tx.candidateVariablePay.deleteMany({ where: { candidateId } });
        if (variablePays.length > 0) {
          await tx.candidateVariablePay.createMany({
            data: variablePays.map((v) => ({ ...v, candidateId })),
          });
        }
      }

      // Sync email, fullName, contactNumber to the linked User (found by old email)
      const userSyncData: Record<string, unknown> = {};
      if ("email" in candidateFields && candidateFields.email !== existing.email) {
        userSyncData.email = candidateFields.email;
      }
      if ("fullName" in candidateFields) userSyncData.name = candidateFields.fullName;
      if ("contactNumber" in candidateFields) userSyncData.phone = candidateFields.contactNumber;
      if ("activeCarder" in candidateFields) {
        userSyncData.isActive = !!candidateFields.activeCarder;
      }

      if (Object.keys(userSyncData).length > 0) {
        const linkedUser = await tx.user.findUnique({
          where: { email: existing.email },
          select: { id: true },
        });
        if (linkedUser) {
          await this.userRepository.update(linkedUser.id, userSyncData, tx);
        }
      }

      return tx.candidate.findUnique({
        where: { id: candidateId },
        include: {
          visaImmigration: {
            include: {
              previousPassports: true,
              previousResidenceVisas: true,
              leHistories: { orderBy: { leIssueDate: "desc" } },
            },
          },
          emergencyContacts: true,
          languageSkills: true,
          computerSkills: true,
          previousEmployments: true,
          educations: true,
          personalReferences: true,
          allowances: true,
          variablePays: true,
          department: true,
          designation: true,
        },
      });
    }, "updateCandidateByAdmin");
    
// Sync to CALM (WordPress) — non-critical: log the error but do not fail the request.
// existing.email is passed as previousEmail so a changed email is updated on the same CALM user.
if (result) {
  const { activeCarder: _activeCarder, ...resultWithoutCarder } = result as any;
  const wpPayload = {
    ...resultWithoutCarder,
    email: result.email,
    first_name: (result as any).calledName || result.fullName || "User",
    last_name: "",
    full_name: result.fullName || "",
    display_name: result.fullName || "",
  };
  void syncWordPressUser(wpPayload, existing.email).catch((err: any) =>
    console.error(`⚠️ CALM (WordPress) sync failed for candidate ${candidateId}:`, err?.message ?? err),
  );
}
    return result;
  }

  /** Super admin: soft-delete a candidate and deactivate their user account. */
  async deleteCandidate(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: { id: true, email: true, isDeleted: true },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (candidate.isDeleted) {
      throw new ErrorHandler("Candidate is already deleted", 400);
    }

    await prisma.$transaction(async (tx) => {
      await tx.candidate.update({
        where: { id: candidateId },
        data: { isDeleted: true },
      });

      await tx.user.updateMany({
        where: { email: candidate.email },
        data: { isActive: false },
      });
    });
  }

  /** Super admin: list soft-deleted candidates with pagination. */
  async getDeletedCandidates(params: {
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const take = Math.min(100, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * take;

    const where: Prisma.CandidateWhereInput = { isDeleted: true };

    if (params.search?.trim()) {
      const s = params.search.trim();
      where.OR = [
        { fullName: { contains: s, mode: "insensitive" } },
        { nameWithInitials: { contains: s, mode: "insensitive" } },
        { email: { contains: s, mode: "insensitive" } },
        { employeeId: { contains: s, mode: "insensitive" } },
        { nicOrPassport: { contains: s, mode: "insensitive" } },
      ];
    }

    const [candidates, total] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          divisionCode: true,
          subdivisionCode: true,
          nationality: true,
          isExpat: true,
          designation: { select: { title: true } },
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    const data = candidates.map((c) => {
      const designation =
        c.designation && typeof c.designation === "object" && "title" in c.designation
          ? (c.designation as { title: string }).title
          : null;
      const { designation: _d, ...rest } = c;
      return { ...rest, designation: designation ?? "" };
    });

    return {
      data,
      pagination: { total, page, limit: take, totalPages: Math.ceil(total / take) },
    };
  }

  /** Super admin: restore a soft-deleted candidate and re-activate their user account. */
  async restoreCandidate(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      select: { id: true, email: true, isDeleted: true },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (!candidate.isDeleted) {
      throw new ErrorHandler("Candidate is not deleted", 400);
    }

    await prisma.$transaction(async (tx) => {
      await tx.candidate.update({
        where: { id: candidateId },
        data: { isDeleted: false },
      });

      await tx.user.updateMany({
        where: { email: candidate.email },
        data: { isActive: true },
      });
    });
  }

  /** Super admin: divisions for filter dropdown (id, companyName, productCode). */
  async getDivisionsForFilter() {
    return this.divisionsRepository.getDivisionsForFilter();
  }

  /** Super admin: subdivision and nationality options for candidate filters. */
  async getCandidateFilterOptionsForSuperAdmin(divisionCode?: string) {
    const where: Prisma.CandidateWhereInput = {};
    if (divisionCode) {
      where.divisionCode = divisionCode;
    }

    const rows = await prisma.candidate.findMany({
      where,
      select: {
        subdivisionCode: true,
        nationality: true,
      },
    });

    const subdivisions = Array.from(
      new Set(rows.map((r) => r.subdivisionCode).filter(Boolean)),
    ).sort() as string[];
    const nationalities = Array.from(
      new Set(rows.map((r) => r.nationality).filter(Boolean)),
    ).sort() as string[];

    return { subdivisions, nationalities };
  }

  /**
   * Super admin dashboard summary: system-wide counts and recent activity.
   */
  async getDashboardSummary() {
    const [
      totalUsers,
      activeUsers,
      totalRoles,
      totalDivisions,
      totalBanks,
      onboardingStatusCounts,
      totalLeWorkOrders,
      totalPcecBatches,
      recentTransactions,
    ] = await Promise.all([
      prisma.user.count({ where: { isDeleted: false } }),
      prisma.user.count({
        where: { isDeleted: false, isActive: true },
      }),
      prisma.roles.count(),
      prisma.divisions.count(),
      prisma.bank.count(),
      prisma.onboardingForm.groupBy({
        by: ["status"],
        _count: { id: true },
      }),
      prisma.leWorkOrder.count(),
      prisma.pcecRequestBatch.count(),
      this.workflowRepository.getRecentApprovalTransactionsGlobal(10),
    ]);

    const statusMap: Record<string, number> = {};
    for (const g of onboardingStatusCounts) {
      statusMap[g.status] = g._count.id;
    }

    type TxWithRelations = (typeof recentTransactions)[number] & {
      form?: { candidateName: string; status: string } | null;
      user?: { id: string; name: string; email: string } | null;
    };
    const recentActivity = (recentTransactions as TxWithRelations[]).map(
      (tx) => ({
        id: tx.id,
        candidateId: tx.formId,
        candidateName: tx.form?.candidateName ?? "",
        formStatus: tx.form?.status ?? null,
        action: tx.action,
        role: tx.role,
        actedBy: tx.user
          ? { id: tx.user.id, name: tx.user.name, email: tx.user.email }
          : null,
        actedAt:
          tx.actedAt instanceof Date
            ? tx.actedAt.toISOString()
            : String(tx.actedAt),
        comment: tx.comment ?? undefined,
      }),
    );

    return {
      counts: {
        users: { total: totalUsers, active: activeUsers },
        roles: totalRoles,
        divisions: totalDivisions,
        banks: totalBanks,
        onboarding: {
          total:
            (statusMap.PENDING ?? 0) +
            (statusMap.IN_PROGRESS ?? 0) +
            (statusMap.APPROVED ?? 0) +
            (statusMap.REJECTED ?? 0) +
            (statusMap.CANCELLED ?? 0),
          pending: statusMap.PENDING ?? 0,
          inProgress: statusMap.IN_PROGRESS ?? 0,
          approved: statusMap.APPROVED ?? 0,
          rejected: statusMap.REJECTED ?? 0,
          cancelled: statusMap.CANCELLED ?? 0,
        },
        visa: {
          leWorkOrders: totalLeWorkOrders,
          pcecBatches: totalPcecBatches,
        },
      },
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }

  async getAllApprovalTemplates() {
    return approvalTemplateRepository.findAllWithSteps();
  }

  async getApprovalTemplateById(id: string) {
    const template = await approvalTemplateRepository.findByIdWithSteps(id);
    if (!template) {
      throw new ErrorHandler("Approval template not found", 404);
    }
    return template;
  }

  async createApprovalTemplate(input: CreateApprovalTemplateInput) {
    const template = await approvalTemplateRepository.create({
      name: input.name,
      eventType: input.eventType,
      isActive: input.isActive ?? true,
    });

    return { success: true, message: "Approval template created successfully", data: template };
  }

  async createApprovalTemplateStep(input: CreateApprovalTemplateStepInput) {
    const templateExists = await approvalTemplateRepository.exists(input.templateId);
    if (!templateExists) {
      throw new ErrorHandler("Approval template not found", 404);
    }

    const stepOrderTaken = await approvalTemplateStepRepository.stepOrderExists(
      input.templateId,
      input.stepOrder,
    );
    if (stepOrderTaken) {
      throw new ErrorHandler(
        `Step order ${input.stepOrder} already exists for this template`,
        400,
      );
    }

    const roleExists = await this.rolesRepository.findById(input.roleId);
    if (!roleExists) {
      throw new ErrorHandler("Role not found", 404);
    }

    const step = await approvalTemplateStepRepository.create({
      stepOrder: input.stepOrder,
      canSendBack: input.canSendBack ?? true,
      template: { connect: { id: input.templateId } },
      role: { connect: { id: input.roleId } },
    });

    return { success: true, message: "Approval template step created successfully", data: step };
  }

  // ============ Candidate Approval Templates ============

  async getAllCandidateApprovalTemplates() {
    return candidateApprovalTemplateRepository.findAllWithSteps();
  }

  async getCandidateApprovalTemplateById(id: string) {
    const template = await candidateApprovalTemplateRepository.findByIdWithSteps(id);
    if (!template) {
      throw new ErrorHandler("Candidate approval template not found", 404);
    }
    return template;
  }

  async createCandidateApprovalTemplate(input: CreateCandidateApprovalTemplateInput) {
    const existing = await candidateApprovalTemplateRepository.findByEventType(input.eventType);
    if (existing) {
      throw new ErrorHandler(
        `An approval template for event type "${input.eventType}" already exists`,
        400,
      );
    }

    const template = await candidateApprovalTemplateRepository.create({
      name: input.name,
      eventType: input.eventType,
      isActive: input.isActive ?? true,
    });
    return {
      success: true,
      message: "Candidate approval template created successfully",
      data: template,
    };
  }

  async createCandidateApprovalTemplateStep(input: CreateCandidateApprovalTemplateStepInput) {
    const templateExists = await candidateApprovalTemplateRepository.exists(input.templateId);
    if (!templateExists) {
      throw new ErrorHandler("Candidate approval template not found", 404);
    }

    const stepOrderTaken = await candidateApprovalTemplateStepRepository.stepOrderExists(
      input.templateId,
      input.stepOrder,
    );
    if (stepOrderTaken) {
      throw new ErrorHandler(
        `Step order ${input.stepOrder} already exists for this template`,
        400,
      );
    }

    const roleExists = await this.rolesRepository.findById(input.roleId);
    if (!roleExists) {
      throw new ErrorHandler("Role not found", 404);
    }

    const step = await candidateApprovalTemplateStepRepository.create({
      stepOrder: input.stepOrder,
      canSendBack: input.canSendBack ?? true,
      template: { connect: { id: input.templateId } },
      role: { connect: { id: input.roleId } },
    });

    return {
      success: true,
      message: "Candidate approval template step created successfully",
      data: step,
    };
  }

  async resendInvitation(userId: string) {
    // Check if user exists
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new ErrorHandler("User not found", 404);
    }

    // Check if user has already accepted
    if (user.isAccepted) {
      throw new ErrorHandler("User has already accepted the invitation", 400);
    }

    // Resend invitation email (password reset link)
    await AuthService.forgotPassword(user.email);

    return {
      success: true,
      message: `Invitation resent successfully to ${user.email}`,
      data: {
        userId: user.id,
        email: user.email,
        name: user.name,
      },
    };
  }

  // ============ Email Management ============

  async searchEmailManagement(email: string, type: "candidate" | "employee") {
    if (type === "candidate") {
      const candidates = await prisma.candidate.findMany({
        where: {
          email: { contains: email, mode: "insensitive" },
          isDeleted: false,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          employeeNo: true,
          positionAppliedFor: true,
        },
        take: 10,
      });
      return { type: "candidate", results: candidates };
    }

    const employees = await prisma.employee.findMany({
      where: {
        email: { contains: email, mode: "insensitive" },
        isDeleted: false,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        employeeNo: true,
        designation: true,
        candidateId: true,
      },
      take: 10,
    });
    return { type: "employee", results: employees };
  }

  private async assertEmailUpdateCooldown(entityId: string, entityType: string) {
    const cooldownHours = ENV.EMAIL_UPDATE_COOLDOWN_HOURS;
    const cooldownSince = new Date(Date.now() - cooldownHours * 60 * 60 * 1000);

    const recent = await prisma.emailUpdateHistory.findFirst({
      where: {
        entityId,
        entityType,
        createdAt: { gte: cooldownSince },
      },
      orderBy: { createdAt: "desc" },
    });

    if (recent) {
      const availableAt = new Date(recent.createdAt.getTime() + cooldownHours * 60 * 60 * 1000);
      throw new ErrorHandler(
        `Email was recently updated. Next update allowed after ${availableAt.toISOString()} (cooldown: ${cooldownHours}h).`,
        429,
      );
    }
  }

  private async saveEmailUpdateHistory(params: {
    entityType: string;
    entityId: string;
    entityName: string;
    oldEmail: string;
    newEmail: string;
  }) {
    const store = requestContext.getStore();
    await prisma.emailUpdateHistory.create({
      data: {
        ...params,
        updatedBy: store?.user?.id ?? null,
        updatedByEmail: store?.user?.email ?? null,
      },
    });
  }

  async updateCandidateEmail(
    candidateId: string,
    newEmail: string,
    updateEmployee: boolean,
  ) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: { id: true, fullName: true, email: true },
    });
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const oldEmail = candidate.email;
    if (oldEmail === newEmail) throw new ErrorHandler("New email is the same as current email", 400);

    await this.assertEmailUpdateCooldown(candidateId, "candidate");

    const emailTakenInUser = await prisma.user.findUnique({ where: { email: newEmail } });
    if (emailTakenInUser) throw new ErrorHandler("Email is already in use", 400);

    const emailTakenInCandidate = await prisma.candidate.findUnique({ where: { email: newEmail } });
    if (emailTakenInCandidate) throw new ErrorHandler("Email is already in use by another candidate", 400);

    await prisma.$transaction(async (tx) => {
      await tx.candidate.update({ where: { id: candidateId }, data: { email: newEmail } });
      await tx.user.updateMany({ where: { email: oldEmail }, data: { email: newEmail } });

      if (updateEmployee) {
        await tx.employee.updateMany({ where: { email: oldEmail, isDeleted: false }, data: { email: newEmail } });
      }
    });

    await this.saveEmailUpdateHistory({
      entityType: "candidate",
      entityId: candidateId,
      entityName: candidate.fullName,
      oldEmail,
      newEmail,
    });

    await logAudit({
      action: "EMAIL_UPDATED",
      entity: "Candidate",
      entityId: candidateId,
      before: { email: oldEmail },
      after: { email: newEmail, employeeAlsoUpdated: updateEmployee },
    });

    // Sync to WordPress (non-critical — log error but do not fail the request)
    updateWordPressEmail(oldEmail, newEmail).catch((err) =>
      console.error(`⚠️ WordPress email sync failed for candidate ${candidateId}:`, err?.message ?? err),
    );

    return {
      success: true,
      message: `Email updated successfully${updateEmployee ? " (employee record also updated)" : ""}`,
      data: { oldEmail, newEmail },
    };
  }

  async updateEmployeeEmail(employeeId: string, newEmail: string) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: { id: true, fullName: true, email: true, candidateId: true },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const oldEmail = employee.email;
    if (oldEmail === newEmail) throw new ErrorHandler("New email is the same as current email", 400);

    await this.assertEmailUpdateCooldown(employeeId, "employee");

    const emailTakenInUser = await prisma.user.findUnique({ where: { email: newEmail } });
    if (emailTakenInUser) throw new ErrorHandler("Email is already in use", 400);

    const emailTakenInEmployee = await prisma.employee.findUnique({ where: { email: newEmail } });
    if (emailTakenInEmployee) throw new ErrorHandler("Email is already in use by another employee", 400);

    await prisma.$transaction(async (tx) => {
      await tx.employee.update({ where: { id: employeeId }, data: { email: newEmail } });

      if (employee.candidateId) {
        await tx.candidate.update({ where: { id: employee.candidateId }, data: { email: newEmail } });
      }

      await tx.user.updateMany({ where: { email: oldEmail }, data: { email: newEmail } });
    });

    await this.saveEmailUpdateHistory({
      entityType: "employee",
      entityId: employeeId,
      entityName: employee.fullName,
      oldEmail,
      newEmail,
    });

    await logAudit({
      action: "EMAIL_UPDATED",
      entity: "Employee",
      entityId: employeeId,
      before: { email: oldEmail },
      after: { email: newEmail, candidateAlsoUpdated: !!employee.candidateId },
    });

    // Sync to WordPress (non-critical — log error but do not fail the request)
    updateWordPressEmail(oldEmail, newEmail).catch((err) =>
      console.error(`⚠️ WordPress email sync failed for employee ${employeeId}:`, err?.message ?? err),
    );

    return {
      success: true,
      message: "Email updated successfully (employee, candidate, and user records updated)",
      data: { oldEmail, newEmail },
    };
  }

  async getEmailUpdateHistory(params: {
    page: number;
    limit: number;
    search?: string;
    entityType?: string;
  }) {
    const { page, limit, search, entityType } = params;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (entityType) where.entityType = entityType;
    if (search?.trim()) {
      where.OR = [
        { entityName: { contains: search.trim(), mode: "insensitive" } },
        { oldEmail: { contains: search.trim(), mode: "insensitive" } },
        { newEmail: { contains: search.trim(), mode: "insensitive" } },
        { updatedByEmail: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.emailUpdateHistory.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.emailUpdateHistory.count({ where }),
    ]);

    return {
      success: true,
      data: items,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async checkEmployeeExistsForCandidate(candidateEmail: string) {
    const employee = await prisma.employee.findUnique({
      where: { email: candidateEmail, isDeleted: false },
      select: { id: true, fullName: true, email: true, employeeNo: true },
    });
    return { exists: !!employee, employee: employee ?? null };
  }

  async resendOfferLetter(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        id: true,
        fullName: true,
        email: true,
        isExpat: true,
        positionAppliedFor: true,
        commencementDate: true,
        documents: {
          where: {
            documentType: { in: [DOCUMENT_TYPES.OFFER_LETTER_EXPAT, DOCUMENT_TYPES.OFFER_LETTER_LOCAL] },
          },
          orderBy: { uploadedAt: "desc" },
          take: 1,
          select: { fileKey: true, documentType: true },
        },
      },
    });

    if (!candidate) throw new ErrorHandler("Candidate not found", 404);
    if (!candidate.documents.length) throw new ErrorHandler("No offer letter found for this candidate", 404);

    const offerLetterDoc = candidate.documents[0];
    const s3Service = new S3Service();
    const { buffer } = await s3Service.getFileByKey(offerLetterDoc.fileKey);

    await emailQueueService.queueOfferLetter({
      email: candidate.email,
      candidateName: candidate.fullName,
      position: candidate.positionAppliedFor,
      startDate: candidate.commencementDate
        ? candidate.commencementDate.toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0],
      attachmentBuffer: buffer.toString("base64"),
      attachmentFilename: `Offer_Letter_${candidate.fullName}.pdf`,
      attachmentMimeType: offerLetterDoc.documentType === DOCUMENT_TYPES.OFFER_LETTER_EXPAT ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await logAudit({
      action: "OFFER_LETTER_RESENT",
      entity: "Candidate",
      entityId: candidateId,
      after: { email: candidate.email, candidateName: candidate.fullName },
    });

    return { success: true, message: `Offer letter resent to ${candidate.email}` };
  }

  async resendPasswordReset(email: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new ErrorHandler("No user found with this email", 404);

    await AuthService.forgotPassword(email, undefined, true);

    await logAudit({
      action: "PASSWORD_RESET_RESENT",
      entity: "User",
      entityId: user.id,
      after: { email },
    });

    return { success: true, message: `Password reset email sent to ${email}` };
  }

  /**
   * Direct password reset by an administrator (PP-1314). Allowed for SUPER_ADMIN and HR_OPS
   * (route-level role check) in every environment. HR_OPS cannot reset a SUPER_ADMIN account.
   * All sessions of the target are revoked and the reset is audited (never the password).
   */
  async resetPasswordsByAdmin(
    targetUserId: string,
    newPassword: string,
    actor: { id: string; role: string },
  ) {
    const user = await this.userRepository.findById(targetUserId);
    if (!user || user.isDeleted) {
      throw new ErrorHandler("User not found", 404);
    }

    if (actor.role !== Role.SUPER_ADMIN && targetUserId !== actor.id) {
      const targetRole =
        (await this.userRepository.findUserRoleName(targetUserId)) ?? user.role;
      if (targetRole === Role.SUPER_ADMIN) {
        throw new ErrorHandler(
          "Only a Super Admin can reset a Super Admin account.",
          403,
        );
      }
    }

    const passwordHash = await HashService.hashPassword(newPassword);

    await this.userRepository.update(targetUserId, {
      passwordHash,
      isAccepted: true,
    });

    await refreshTokenRepository.revokeAllByUserId(targetUserId);

    await logAudit({
      action: "PASSWORD_RESET_BY_ADMIN",
      entity: "User",
      entityId: targetUserId,
      after: { resetBy: actor.id, resetByRole: actor.role },
    });

    return {
      userId: targetUserId,
      email: user.email,
    };
  }
}

export const adminService = new AdminService();
