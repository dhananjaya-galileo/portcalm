import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../../../config/roles";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    subDivisions: { findMany: vi.fn() },
  },
}));

vi.mock("../../../../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("../../../../socket/socket", () => ({ getIO: () => ({ to: () => ({ emit: vi.fn() }) }) }));
vi.mock("../../../../utils/logger", () => ({
  Logger: {
    getInstance: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  },
}));

vi.mock("../inductionSetup.service", () => ({
  inductionSetupService: {
    getSettings: vi.fn().mockResolvedValue({}),
    getHolidayKeySet: vi.fn().mockResolvedValue(new Set()),
  },
}));

import { InductionDashboardService } from "../inductionDashboard.service";
import { InductionWorkflowService } from "../inductionWorkflow.service";

const subDivisionRows = [
  { lobCode: "601", division: { productCode: "DIV60" } },
  { lobCode: "602", division: { productCode: "DIV60" } },
];

describe("Client Service induction scope (PP-955)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.subDivisions.findMany.mockResolvedValue(subDivisionRows);
  });

  it.each([Role.CLIENT_SERVICE_TEAM, Role.CLIENT_SERVICE_HEAD])(
    "%s is scoped to own sub-divisions, read only, and not restricted to one induction type",
    async (role) => {
      const scope = await new InductionWorkflowService().resolveUserScope({
        id: "u1",
        role,
      } as any);

      expect(scope.isOrgWide).toBe(false);
      expect(scope.divisionCodes).toEqual(["DIV60"]);
      expect(scope.subdivisionCodes).toEqual(["601", "602"]);
      expect(scope.isReadOnly).toBe(true);
      expect(scope.isRefresherOnly).toBe(false);
    },
  );

  it("dashboard query does not force REFRESHER for Client Service", async () => {
    const scope = await new InductionWorkflowService().resolveUserScope({
      id: "u1",
      role: Role.CLIENT_SERVICE_TEAM,
    } as any);

    const all = (new InductionDashboardService() as any).buildRequestBaseWhere(scope, {});
    expect(all.empty).toBe(false);
    expect(all.where.inductionType).toBeUndefined();
    expect(all.where.subdivisionCode).toEqual({ in: ["601", "602"] });

    const newJoiner = (new InductionDashboardService() as any).buildRequestBaseWhere(scope, {
      inductionType: "NEW_JOINER",
    });
    expect(newJoiner.where.inductionType).toBe("NEW_JOINER");
  });

  it("list query does not force REFRESHER for Client Service", async () => {
    const svc = new InductionWorkflowService();
    const scope = await svc.resolveUserScope({ id: "u1", role: Role.CLIENT_SERVICE_HEAD } as any);

    const { where } = (svc as any).buildRequestWhere(scope, { inductionType: "NEW_JOINER" });
    expect(where.inductionType).toBe("NEW_JOINER");
    const none = (svc as any).buildRequestWhere(scope, {});
    expect(none.where.inductionType).toBeUndefined();
  });

  it("booking is refused for Client Service (view only)", async () => {
    const svc = new InductionWorkflowService();
    await expect(
      svc.submitBooking(
        { requestIds: ["r1"], slotId: "s1" } as any,
        { id: "u1", role: Role.CLIENT_SERVICE_TEAM } as any,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
  it("a Client Service user with no sub-division assigned gets an empty list, not an error", async () => {
    mockPrisma.subDivisions.findMany.mockResolvedValue([]);
    const svc = new InductionWorkflowService();
    const scope = await svc.resolveUserScope({ id: "u1", role: Role.CLIENT_SERVICE_TEAM } as any);

    const { where, empty } = (svc as any).buildRequestWhere(scope, {});
    expect(empty).toBe(true);
    // The old fake id "__NO_MATCH__" is not a UUID and made the database fail (500).
    expect(JSON.stringify(where)).not.toContain("__NO_MATCH__");
    expect((svc as any).buildScopeWhere(scope)).toEqual({ id: { in: [] } });
  });
});
