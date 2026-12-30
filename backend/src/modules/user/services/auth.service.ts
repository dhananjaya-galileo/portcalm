import { BaseService } from "../../../core/BaseService";
import HashService from "../../../security/encryption/hash";
import { CryptoService } from "../../../config/crypto";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PasswordResetTokenRepository } from "../repositories/passwordResetToken.repository";
import {
  adminRepository,
  UserRepository,
} from "../repositories/user.repository";
import {
  LoginDto,
  LoginResponseDto,
  CreateUserDto,
  UserResponseDto,
} from "../dtos/user.dto";
import { generateTokenWithExpiry } from "../../../security/jwt/JwtService";
import refreshTokenRepository from "../repositories/refreshToken.repository";
import { extractModulePermissions } from "../../../utils/loginPermissionFormater";
import { UserRolesRepository } from "../repositories/userRoles.repository";
import { RolePermissionRepository } from "../repositories/rolePermission.repository";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { ENV } from "../../../config/env";
import { AccessControl } from "../../../security/rbac/access-control";
import { RolesRepository } from "../repositories/roles.repository";
import { PermissionRepository } from "../repositories/permission.repository";
import { Role, requiresSingleSession } from "../../../config/roles";
import { DivisionsRepository } from "../repositories/divisions.repository";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import jwt from "jsonwebtoken";
import { loginAttemptsGuard } from "../../../security/loginAttempts";
import { forgotPasswordRateLimiter } from "../../../security/forgotPasswordRateLimit";
import {
  clearSessionActivity,
  clearSessionPresence,
  purgeStaleSessionsForUser,
  touchSessionPresence,
  touchSessionPresenceOnLogin,
} from "../../../security/sessionTimeout";

// Precomputed bcrypt hash (cost 10, matching HashService.SALT_ROUNDS) of an
// arbitrary string — compared against on a nonexistent-email login so the
// response takes the same time as a real wrong-password check and never
// confirms whether the email exists.
const DUMMY_PASSWORD_HASH =
  "$2b$10$6jjk4F/w2yyr482moGpXSOKLNcvoR3yLNiBgAMOpi8qXUW8Nl5p0m";

export class AuthService extends BaseService {
  // Existing methods (forgotPassword, resetPassword, login) remain the same...

  static async checkZohoLoginHint(email: string) {
    try {
      const user = await adminRepository.findByEmail(email.trim());
      const isDivisionRole =
        !!user &&
        (user.role === Role.DIVISION_ER || user.role === Role.DIVISION_HEAD);
      const hasLoggedInBefore = !!user?.lastLoginAt;
      const requiresZohoHint = isDivisionRole && !hasLoggedInBefore;
      return { requiresZohoHint };
    } catch (error) {
      console.warn("Failed to resolve Zoho login hint; defaulting to false", {
        error: error instanceof Error ? error.message : error,
        timestamp: new Date().toISOString(),
      });
      return { requiresZohoHint: false };
    }
  }

  static async forgotPassword(email: string, tx?: Prisma.TransactionClient, skipRateLimit?: boolean) {
    const userRepository = new UserRepository();


    const user = await userRepository.findUniqueByEmail(email, tx);

    // Prevent email enumeration
    if (!user) throw new ErrorHandler("User not found", 400);
    await forgotPasswordRateLimiter.assertCanRequest(email, skipRateLimit ? skipRateLimit : false);

    // Generate token
    const token = CryptoService.generateToken();
    const tokenHash = CryptoService.hashToken(token);
    const expiresAt = CryptoService.generateExpiry(
      ENV.RESET_PASSWORD_EXPIRES_IN,
    ); // 1 hour

    await PasswordResetTokenRepository.create({
      userId: user.id,
      tokenHash,
      expiresAt,
    }, tx);

    const resetLink = `${ENV.FRONTEND_URL}/${token}`;

    await emailQueueService.queuePasswordReset({
      email: user.email,
      userName: user.name || "User",
      resetLink,
    });

    await forgotPasswordRateLimiter.recordRequest(email, skipRateLimit ? skipRateLimit : false);

    return ENV.isDevelopment ? resetLink : "forgot password successfully";
  }

  /**
   * Public "forgot password" entry point. Unlike forgotPassword (also used internally), it never
   * reveals whether the email has an account: an unknown email, and a known email that is still in
   * its cooldown, both end quietly so the caller can show one and the same message.
   */
  static async requestPasswordReset(email: string) {
    const user = await new UserRepository().findUniqueByEmail(email);
    if (!user) return null;
    try {
      return await AuthService.forgotPassword(email);
    } catch (error) {
      if (error instanceof ErrorHandler && error.statusCode === 429) return null;
      throw error;
    }
  }

  static async resetPassword(token: string, newPassword: string) {
    const tokenHash = CryptoService.hashToken(token);
    const userRepository = new UserRepository();
    let resetUserId: string | undefined;
    const result = await new AuthService().executeInTransaction(async (tx: Prisma.TransactionClient) => {
      const resetToken =
        await PasswordResetTokenRepository.findValidByTokenHash(tokenHash, tx);

      if (!resetToken) throw new ErrorHandler("Invalid or expired token", 400);

      const passwordHash = await HashService.hashPassword(newPassword);


      await userRepository.update(resetToken.user.id, { passwordHash, isAccepted: true }, tx);
      await PasswordResetTokenRepository.markAsUsed(resetToken.id, tx);
      resetUserId = resetToken.user.id;

      return true;
    }, "password reset");

    // A reset means the old password may be compromised: sign the user out everywhere.
    if (resetUserId) await refreshTokenRepository.revokeAllByUserId(resetUserId);
    return result;
  }

  static async login(dto: LoginDto) {
    const divisionRepository = new DivisionsRepository();
    const userRolesRepository = new UserRolesRepository();
    const rolePermissionsRepository = new RolePermissionRepository();

    // Check if email is blocked before hitting the DB
    await loginAttemptsGuard.assertNotBlocked(dto.email);

    return new AuthService().executeInTransaction(async (tx: Prisma.TransactionClient) => {

      const user = await adminRepository.findByEmail(dto.email, tx);

      // Password is checked before anything about the account is disclosed —
      // for a nonexistent email, against a dummy hash of the same bcrypt cost,
      // so neither timing nor message reveals whether the email exists or
      // (for a real account) whether it's deactivated/deleted to someone who
      // doesn't actually know the password. Only once the password is proven
      // correct do we tell the user their account is deactivated/deleted.
      const isPasswordValid = await HashService.comparePassword(
        dto.password,
        user ? user.passwordHash : DUMMY_PASSWORD_HASH,
      );

      if (!user || !isPasswordValid) {
        const remaining = await loginAttemptsGuard.recordFailure(dto.email);
        throw new ErrorHandler(
          `Invalid email or password. ${remaining} attempt${remaining !== 1 ? "s" : ""} remaining before lockout.`,
          400,
        );
      }

      if (!user.isActive) {
        throw new ErrorHandler(
          "Account is deactivated. Contact administrator.",
          400,
        );
      }

      if (user.isDeleted) {
        throw new ErrorHandler("Account has been deleted.", 400);
      }

      await loginAttemptsGuard.clearOnSuccess(dto.email);

      if (requiresSingleSession(user.role)) {
        await refreshTokenRepository.cleanupForUser(user.id, tx);

        const activeSessions =
          await refreshTokenRepository.findActiveSessionsForUser(user.id, tx);
        await purgeStaleSessionsForUser(user.id, activeSessions, tx);

        const hasActiveSession = await refreshTokenRepository.hasActiveSession(
          user.id,
          tx,
        );
        if (hasActiveSession) {
          throw new ErrorHandler("You are already logged in", 409);
        }
      }

      await adminRepository.updateUserLastLogin(user.id, true, tx);

      const absoluteHours = dto.rememberMe
        ? ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME
        : ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS;

      // Generate JWT token (absolute session timeout aligned with token lifetime)
      const token = generateTokenWithExpiry({
        id: user.id,
        role: user.role,
        email: user.email,
        rememberMe: !!dto.rememberMe,
      }, `${absoluteHours}h`);

      const tokenExpiresAt = Date.now() + absoluteHours * 60 * 60 * 1000;

      await refreshTokenRepository.create({
        token: token,
        userId: user.id,
        expiresAt: new Date(tokenExpiresAt),
      }, tx);

      if (requiresSingleSession(user.role)) {
        await touchSessionPresenceOnLogin(user.id, token);
      }

      const roleId = await userRolesRepository.findRoleIdByUserId(user.id, tx);

      let permissions;
      if (roleId) {
        permissions = await rolePermissionsRepository.findPermissionsByRole(
          roleId.roleId,
          tx
        );
      }
      // console.log("permissions", permissions);

      let permissionModule;
      if (permissions) {
        permissionModule = extractModulePermissions(permissions);
      }

      if (user.role === "DIVISION_ER" || user.role === "DIVISION_HEAD") {
        const userExistInDivision = await divisionRepository.hasUserAccess(
          user.id,
          tx
        );

        const response = new LoginResponseDto(
          user,
          token,
          tokenExpiresAt,
          permissionModule,
          userExistInDivision,
        );

        return response;
      }

      // console.log("permissionModule", permissionModule);

      return new LoginResponseDto(user, token, tokenExpiresAt, permissionModule);
    }, "login");
  }

  static async fetchEmail(token: string) {
    const hashToken = CryptoService.hashToken(token);
    const resetToken =
      await PasswordResetTokenRepository.findValidByTokenHash(hashToken);
    if (!resetToken) throw new ErrorHandler("Invalid or expired token", 400);

    return resetToken.user.email;
  }

  static async createUser(options: {
    dto: CreateUserDto;
    creator: any;
    permissions?: { moduleCode: string; canRead: boolean; canWrite: boolean }[];
    tx?: Prisma.TransactionClient;
  }) {
    const { dto, creator, permissions, tx } = options;


    const accessControl = new AccessControl();
    const rolesRepository = new RolesRepository();
    const userRolesRepository = new UserRolesRepository();
    const permissionRepository = new PermissionRepository();
    const rolePermissionsRepository = new RolePermissionRepository();

    const role = await rolesRepository.findByName(dto.role, tx);

    if (!role) {
      throw new ErrorHandler(`Role ${dto.role} does not exist`, 400);
    }

    // Check if email already exists
    const emailExists = await adminRepository.emailExists(dto.email, tx);

    if (emailExists) {
      throw new ErrorHandler("Email already registered", 400);
    }

    if (!accessControl.canCreateUser(creator.role, dto.role as Role)) {
      throw new ErrorHandler(
        `You are not allowed to create users with role: ${dto.role}`,
        400,
      );
    }

    // Handle password
    let passwordHash: string;
    if (dto.password) {
      passwordHash = await HashService.hashPassword(dto.password);
    } else {
      // Generate a strong random password
      const randomPassword = HashService.generateRandomPassword();
      passwordHash = await HashService.hashPassword(randomPassword);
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
    }, tx);

    // Assign role to user
    if (role) {
      await userRolesRepository.create({
        userId: user.id,
        roleId: role.id,
      }, tx);
    }

    // Assign permissions if provided
    if (permissions && permissions.length > 0) {
      for (const module of permissions) {
        const permission = await permissionRepository.create({
          moduleCode: module.moduleCode,
          action: "",
          canRead: module.canRead,
          canWrite: module.canWrite,
        }, tx);

        await rolePermissionsRepository.create({
          roleId: role.id,
          permissionId: permission.id,
        }, tx);
      }
    }

    // Password reset email is no longer sent automatically here — callers
    // that need it (e.g. auth.controller.ts admin-create-user endpoint)
    // trigger it explicitly after createUser succeeds. The onboarding
    // candidate-creation flow (division.service.ts → createCandidate) never
    // needs a reset email at this point — one is sent later, alongside the
    // signed offer letter, once SM/GM approves (seniorManagerHr.service.ts).

    return new UserResponseDto(user);
  }

  static async logout(token: string) {
    const session = await refreshTokenRepository.findByToken(token);
    if (!session || session.revokedAt) {
      return;
    }

    await refreshTokenRepository.revokeByToken(token);
    await clearSessionActivity(session.userId, token);
    await clearSessionPresence(session.userId, token);
  }

  static async sessionHeartbeat(token: string) {
    const session = await refreshTokenRepository.findByToken(token);
    if (!session || session.revokedAt) {
      throw new ErrorHandler("Session expired. Please login again.", 401);
    }

    const user = await adminRepository.findById(session.userId);
    if (!user || !requiresSingleSession(user.role)) {
      return;
    }

    let rememberMe = false;
    try {
      const decoded = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ["HS256"] }) as {
        rememberMe?: boolean;
      };
      rememberMe = !!decoded?.rememberMe;
    } catch {
      throw new ErrorHandler("Session expired. Please login again.", 401);
    }

    const absoluteHours = rememberMe
      ? ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME
      : ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS;
    const absoluteTimeoutMs = absoluteHours * 60 * 60 * 1000;

    await touchSessionPresence(session.userId, token, absoluteTimeoutMs);
  }

  static async getMe(userId: string) {
    const divisionRepository = new DivisionsRepository();
    const user = await adminRepository.findById(userId);
    if (!user) throw new ErrorHandler("User not found", 400);
    if (
      (user && user.role === "DIVISION_ER") ||
      (user && user.role === "DIVISION_HEAD")
    ) {
      const userExistInDivision =
        await divisionRepository.hasUserAccess(userId);
      console.log("userExistInDivision", userExistInDivision);
      const getDivisionDetails =
        await divisionRepository.getUserDivisionsWithRoles(userId);
      return { ...user, getDivisionDetails };
    }
    return user;
  }
}
