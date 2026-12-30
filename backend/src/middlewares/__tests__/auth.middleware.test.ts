// Regression for audit findings 9 (session revocation checked for every role),
// 14 (HS256 pinned in the middleware) and 44 (cleanup failures are logged).
import { describe, it, expect, vi, beforeEach } from "vitest";
import jwt from "jsonwebtoken";

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  isValid: vi.fn(),
  revokeByToken: vi.fn(),
  checkAndTouch: vi.fn(),
  clearActivity: vi.fn(),
  clearPresence: vi.fn(),
  shouldRevoke: vi.fn(),
  auditCreate: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({ prisma: { user: { findUnique: m.findUnique } } }));
vi.mock("../../modules/user/repositories/refreshToken.repository", () => ({
  default: { isValid: m.isValid, revokeByToken: m.revokeByToken },
}));
vi.mock("../../security/sessionTimeout", () => ({
  checkAndTouchSessionActivity: m.checkAndTouch,
  clearSessionActivity: m.clearActivity,
  clearSessionPresence: m.clearPresence,
  shouldRevokeForPresenceLoss: m.shouldRevoke,
}));
vi.mock("../../modules/audit/repositories/audit.prisma.repository", () => ({
  default: { create: m.auditCreate },
}));
vi.mock("../../utils/logger", () => ({
  Logger: { getInstance: () => ({ error: m.loggerError, info: vi.fn(), warn: vi.fn() }) },
}));

import { authenticate } from "../auth.middleware";
import { ENV } from "../../config/env";

const makeRes = () => {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};
const makeReq = (token: string) =>
  ({ headers: { "auth-token": token }, query: {}, ip: "127.0.0.1", originalUrl: "/x", method: "GET" }) as any;
const signed = (role: string) =>
  jwt.sign({ id: "u1", role }, ENV.JWT_SECRET, { algorithm: "HS256", expiresIn: 60 });

describe("authenticate middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.checkAndTouch.mockResolvedValue({ expired: false });
    m.shouldRevoke.mockResolvedValue(false);
    m.revokeByToken.mockResolvedValue(undefined);
    m.clearActivity.mockResolvedValue(undefined);
    m.clearPresence.mockResolvedValue(undefined);
    m.auditCreate.mockResolvedValue(undefined);
  });

  // Finding 9: roles that are NOT single-session must still be rejected after logout.
  it.each(["SUPER_ADMIN", "HRBP", "FINANCE_TEAM", "DIVISION_ER"])(
    "rejects a revoked session for role %s (audit finding 9)",
    async (role) => {
      m.findUnique.mockResolvedValue({ id: "u1", email: "u@example.invalid", role, name: "U" });
      m.isValid.mockResolvedValue(false);
      const res = makeRes();
      const next = vi.fn();
      await authenticate(makeReq(signed(role)), res, next);
      expect(m.isValid).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    },
  );

  it("accepts a live session for a non-single-session role", async () => {
    m.findUnique.mockResolvedValue({ id: "u1", email: "u@example.invalid", role: "HRBP", name: "U" });
    m.isValid.mockResolvedValue(true);
    const next = vi.fn();
    await authenticate(makeReq(signed("HRBP")), makeRes(), next);
    expect(next).toHaveBeenCalled();
  });

  // Finding 14: a correctly-signed but non-HS256 token is refused.
  it("rejects an HS384 token signed with the right secret (audit finding 14)", async () => {
    const forged = jwt.sign({ id: "u1", role: "SUPER_ADMIN" }, ENV.JWT_SECRET, { algorithm: "HS384" });
    const res = makeRes();
    const next = vi.fn();
    await authenticate(makeReq(forged), res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
    expect(m.findUnique).not.toHaveBeenCalled();
  });

  it("rejects an unsigned (alg none) token (audit finding 14)", async () => {
    const none =
      Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url") +
      "." +
      Buffer.from('{"id":"u1","role":"SUPER_ADMIN"}').toString("base64url") +
      ".";
    const res = makeRes();
    await authenticate(makeReq(none), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(m.findUnique).not.toHaveBeenCalled();
  });

  // Finding 44: failures during timeout cleanup must be logged, not swallowed.
  it("logs, and still answers 401, when session cleanup and audit write fail (audit finding 44)", async () => {
    m.findUnique.mockResolvedValue({ id: "u1", email: "u@example.invalid", role: "DIVISION_ER", name: "U" });
    m.isValid.mockResolvedValue(true);
    m.checkAndTouch.mockResolvedValue({ expired: true, reason: "SESSION_IDLE_TIMEOUT" });
    m.revokeByToken.mockRejectedValue(new Error("db down"));
    m.clearActivity.mockRejectedValue(new Error("redis down"));
    m.clearPresence.mockRejectedValue(new Error("redis down"));
    m.auditCreate.mockRejectedValue(new Error("audit db down"));
    const res = makeRes();
    await authenticate(makeReq(signed("DIVISION_ER")), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(m.loggerError).toHaveBeenCalledTimes(4);
    const logged = m.loggerError.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toMatch(/revoke token/);
    expect(logged).toMatch(/clear session activity/);
    expect(logged).toMatch(/clear session presence/);
    expect(logged).toMatch(/audit log/);
  });

  it("logs a failure when presence-loss cleanup fails (audit finding 44)", async () => {
    m.findUnique.mockResolvedValue({ id: "u1", email: "u@example.invalid", role: "DIVISION_HEAD", name: "U" });
    m.isValid.mockResolvedValue(true);
    m.shouldRevoke.mockResolvedValue(true);
    m.revokeByToken.mockRejectedValue(new Error("db down"));
    const res = makeRes();
    await authenticate(makeReq(signed("DIVISION_HEAD")), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(m.loggerError).toHaveBeenCalled();
  });
});
