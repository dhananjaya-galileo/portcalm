// Regression for audit finding 41 (login must not reveal whether an account
// exists or is deactivated before the password is proven) and a behaviour
// check for logout revocation (finding 9, service side).
import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcrypt";

const m = vi.hoisted(() => ({
  findByEmail: vi.fn(),
  recordFailure: vi.fn(),
  assertNotBlocked: vi.fn(),
  findByToken: vi.fn(),
  revokeByToken: vi.fn(),
}));

vi.mock("../../../../lib/prisma", () => ({
  prisma: { $transaction: (cb: (tx: unknown) => unknown) => cb({}) },
}));
vi.mock("../../repositories/user.repository", () => ({
  adminRepository: { findByEmail: m.findByEmail },
  UserRepository: class {},
}));
vi.mock("../../repositories/roles.repository", () => ({ RolesRepository: class {} }));
vi.mock("../../repositories/userRoles.repository", () => ({ UserRolesRepository: class {} }));
vi.mock("../../repositories/permission.repository", () => ({ PermissionRepository: class {} }));
vi.mock("../../repositories/rolePermission.repository", () => ({ RolePermissionRepository: class {} }));
vi.mock("../../repositories/divisions.repository", () => ({ DivisionsRepository: class {} }));
vi.mock("../../repositories/passwordResetToken.repository", () => ({ PasswordResetTokenRepository: {} }));
vi.mock("../../repositories/refreshToken.repository", () => ({
  default: { findByToken: m.findByToken, revokeByToken: m.revokeByToken },
}));
vi.mock("../../../../services/queues/emailQueue.service", () => ({ emailQueueService: {} }));
vi.mock("../../../../security/loginAttempts", () => ({
  loginAttemptsGuard: {
    assertNotBlocked: m.assertNotBlocked,
    recordFailure: m.recordFailure,
    clearOnSuccess: vi.fn(),
  },
}));
vi.mock("../../../../security/forgotPasswordRateLimit", () => ({ forgotPasswordRateLimiter: {} }));
vi.mock("../../../../security/sessionTimeout", () => ({
  clearSessionActivity: vi.fn(),
  clearSessionPresence: vi.fn(),
  purgeStaleSessionsForUser: vi.fn(),
  touchSessionPresence: vi.fn(),
  touchSessionPresenceOnLogin: vi.fn(),
}));

import { AuthService } from "../auth.service";

const GOOD_PASSWORD = "Correct-Horse-1";
const goodHash = bcrypt.hashSync(GOOD_PASSWORD, 4);

const login = (email: string, password: string) =>
  AuthService.login({ email, password } as any);

describe("AuthService.login does not reveal account state (audit finding 41)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.assertNotBlocked.mockResolvedValue(undefined);
    m.recordFailure.mockResolvedValue(4);
  });

  const failureMessage = async (user: unknown, password: string) => {
    m.findByEmail.mockResolvedValue(user);
    try {
      await login("a@example.invalid", password);
    } catch (e: any) {
      return e.message as string;
    }
    return "NO_ERROR";
  };

  it("gives the same message for an unknown email and a wrong password", async () => {
    const unknown = await failureMessage(null, "whatever");
    const wrong = await failureMessage(
      { id: "u", role: "HR", passwordHash: goodHash, isActive: true, isDeleted: false },
      "wrong-password",
    );
    expect(unknown).toMatch(/^Invalid email or password/);
    expect(unknown).toBe(wrong);
  });

  it("does not say 'deactivated' when the password is wrong", async () => {
    const msg = await failureMessage(
      { id: "u", role: "HR", passwordHash: goodHash, isActive: false, isDeleted: false },
      "wrong-password",
    );
    expect(msg).toMatch(/^Invalid email or password/);
    expect(msg).not.toMatch(/deactivated|deleted/i);
  });

  it("does not say 'deleted' when the password is wrong", async () => {
    const msg = await failureMessage(
      { id: "u", role: "HR", passwordHash: goodHash, isActive: true, isDeleted: true },
      "wrong-password",
    );
    expect(msg).not.toMatch(/deactivated|deleted/i);
  });

  it("only mentions deactivation after the correct password is given", async () => {
    const msg = await failureMessage(
      { id: "u", role: "HR", passwordHash: goodHash, isActive: false, isDeleted: false },
      GOOD_PASSWORD,
    );
    expect(msg).toMatch(/deactivated/i);
  });
});

describe("AuthService.logout revokes the session for any role (audit finding 9, service side)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("revokes an active session without looking at the user's role", async () => {
    m.findByToken.mockResolvedValue({ userId: "u1", revokedAt: null });
    await AuthService.logout("tok");
    expect(m.revokeByToken).toHaveBeenCalledWith("tok");
  });

  it("does nothing for an already revoked session", async () => {
    m.findByToken.mockResolvedValue({ userId: "u1", revokedAt: new Date() });
    await AuthService.logout("tok");
    expect(m.revokeByToken).not.toHaveBeenCalled();
  });
});
