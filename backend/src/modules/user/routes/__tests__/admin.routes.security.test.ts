import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { requireRole } from "../../../../middlewares/role.middleware";
import { Role } from "../../../../config/roles";
import { createModulesSchema, createWorkflowSchema } from "../../validators/admin.schema";

const source = readFileSync(join(__dirname, "../admin.routes.ts"), "utf8");

// Returns the text of one router.post(...) block, from its path to the handler.
function routeBlock(path: string): string {
  const start = source.indexOf(`"${path}"`);
  expect(start, `${path} is registered`).toBeGreaterThan(-1);
  const end = source.indexOf("AsyncErrorHandler.wrap", start);
  return source.slice(start, end);
}

const SETUP_ROUTES = ["/create-roles", "/create-modules", "/create-workflow"];

describe("admin setup routes stay protected (regression guard)", () => {
  it.each(SETUP_ROUTES)("%s has active authenticate, Super Admin check and validation", (path) => {
    const lines = routeBlock(path).split("\n").map((l) => l.trim());
    expect(lines).toContain("authenticate,");
    expect(lines).toContain("requireRole([Role.SUPER_ADMIN]),");
    expect(lines.some((l) => l.startsWith("validate("))).toBe(true);
  });
});

describe("requireRole([SUPER_ADMIN])", () => {
  const run = (user?: { role: string }) => {
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    const next = vi.fn();
    requireRole([Role.SUPER_ADMIN])({ user } as any, res, next);
    return { res, next };
  };
  it("401 without a user, 403 for another role, passes a Super Admin", () => {
    expect(run().res.status).toHaveBeenCalledWith(401);
    const other = run({ role: "HR_ADMIN" });
    expect(other.res.status).toHaveBeenCalledWith(403);
    expect(other.next).not.toHaveBeenCalled();
    expect(run({ role: "SUPER_ADMIN" }).next).toHaveBeenCalled();
  });
});

describe("request body schemas", () => {
  it("modules: accepts a valid body, rejects empty or malformed", () => {
    expect(createModulesSchema.safeParse({ modules: [{ code: "X", name: "X" }] }).success).toBe(true);
    expect(createModulesSchema.safeParse({ modules: [] }).success).toBe(false);
    expect(createModulesSchema.safeParse({ modules: [{ code: "", name: "X" }] }).success).toBe(false);
    expect(createModulesSchema.safeParse({}).success).toBe(false);
  });

  it("workflow: accepts a valid body, rejects a missing code or a bad step", () => {
    const ok = { workflow: { code: "W", name: "W" }, workflowSteps: [{ stepOrder: 1, role: "HR" }] };
    expect(createWorkflowSchema.safeParse(ok).success).toBe(true);
    expect(createWorkflowSchema.safeParse({ ...ok, workflow: { name: "W" } }).success).toBe(false);
    expect(createWorkflowSchema.safeParse({ ...ok, workflowSteps: [{ stepOrder: "1", role: "HR" }] }).success).toBe(false);
  });
});
