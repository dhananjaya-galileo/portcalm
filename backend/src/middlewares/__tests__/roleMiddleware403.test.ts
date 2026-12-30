import { describe, it, expect, vi } from "vitest";

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock("../../utils/logger", () => ({
  Logger: { getInstance: () => ({ info: vi.fn(), warn, error: vi.fn() }) },
}));

import { requireRole } from "../role.middleware";
import { Role } from "../../config/roles";

function run(user: unknown, allowed: Role[]) {
  const req: any = { user, method: "POST", originalUrl: "/api/v1/hris/discontinuations/1/finalize" };
  const res: any = {
    statusCode: 0,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  const next = vi.fn();
  requireRole(allowed)(req, res, next);
  return { res, next };
}

describe("requireRole refusal", () => {
  it("answers 403 with the message only: no caller role and no list of allowed roles", () => {
    const { res, next } = run({ role: Role.EMPLOYEE, email: "e@x.y" }, [Role.HR_OPS, Role.SUPER_ADMIN]);

    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({
      success: false,
      message: "You don't have permission to access this resource",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("keeps the allowed roles and the caller in the server log", () => {
    warn.mockClear();
    run({ role: Role.EMPLOYEE, email: "e@x.y" }, [Role.HR_OPS, Role.SUPER_ADMIN]);

    const line = String(warn.mock.calls[0][0]);
    expect(line).toContain("e@x.y");
    expect(line).toContain("EMPLOYEE");
    expect(line).toContain(Role.HR_OPS);
    expect(line).toContain("/hris/discontinuations/1/finalize");
  });

  it("still lets an allowed role through", () => {
    const { res, next } = run({ role: Role.HR_OPS, email: "h@x.y" }, [Role.HR_OPS]);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(0);
  });

  it("still answers 401 when there is no user", () => {
    const { res } = run(undefined, [Role.HR_OPS]);
    expect(res.statusCode).toBe(401);
  });
});
