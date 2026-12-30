// Regression for audit finding 2: createUser must always run the creator/role
// permission check, so no "internal caller" shortcut can skip it.
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  findByName: vi.fn(),
  emailExists: vi.fn(),
  create: vi.fn(),
}));

vi.mock("../../../../lib/prisma", () => ({ prisma: {} }));
vi.mock("../../repositories/user.repository", () => ({
  adminRepository: { emailExists: m.emailExists, create: m.create, findByEmail: vi.fn() },
  UserRepository: class {},
}));
vi.mock("../../repositories/roles.repository", () => ({
  RolesRepository: class {
    findByName = m.findByName;
  },
}));
vi.mock("../../repositories/userRoles.repository", () => ({
  UserRolesRepository: class {
    create = vi.fn();
  },
}));
vi.mock("../../repositories/permission.repository", () => ({ PermissionRepository: class {} }));
vi.mock("../../repositories/rolePermission.repository", () => ({ RolePermissionRepository: class {} }));
vi.mock("../../repositories/divisions.repository", () => ({ DivisionsRepository: class {} }));
vi.mock("../../repositories/passwordResetToken.repository", () => ({ PasswordResetTokenRepository: {} }));
vi.mock("../../repositories/refreshToken.repository", () => ({ default: {} }));
vi.mock("../../../../services/queues/emailQueue.service", () => ({ emailQueueService: {} }));
vi.mock("../../../../security/loginAttempts", () => ({ loginAttemptsGuard: {} }));
vi.mock("../../../../security/forgotPasswordRateLimit", () => ({ forgotPasswordRateLimiter: {} }));
vi.mock("../../../../security/sessionTimeout", () => ({
  clearSessionActivity: vi.fn(),
  clearSessionPresence: vi.fn(),
  purgeStaleSessionsForUser: vi.fn(),
  touchSessionPresence: vi.fn(),
  touchSessionPresenceOnLogin: vi.fn(),
}));

import { AuthService } from "../auth.service";
import { Role } from "../../../../config/roles";

describe("AuthService.createUser permission check (audit finding 2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.findByName.mockResolvedValue({ id: "role-1", name: Role.SUPER_ADMIN });
    m.emailExists.mockResolvedValue(false);
    m.create.mockResolvedValue({ id: "new-user" });
  });

  it("rejects a FINANCE_TEAM creator creating a SUPER_ADMIN and writes nothing", async () => {
    await expect(
      AuthService.createUser({
        dto: { name: "X", email: "x@example.invalid", phone: "1", role: Role.SUPER_ADMIN } as any,
        creator: { id: "c1", role: Role.FINANCE_TEAM },
      }),
    ).rejects.toThrow(/not allowed to create users with role/i);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("does not let a creator with a system-style role skip the check", async () => {
    await expect(
      AuthService.createUser({
        dto: { name: "X", email: "x@example.invalid", phone: "1", role: Role.SUPER_ADMIN } as any,
        creator: { id: "system", role: Role.CANDIDATE },
      }),
    ).rejects.toThrow(/not allowed/i);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("allows a SUPER_ADMIN creator (sanity: the check is not simply always failing)", async () => {
    await AuthService.createUser({
      dto: { name: "X", email: "x@example.invalid", phone: "1", role: Role.SUPER_ADMIN } as any,
      creator: { id: "c1", role: Role.SUPER_ADMIN },
    });
    expect(m.create).toHaveBeenCalledTimes(1);
  });
});
