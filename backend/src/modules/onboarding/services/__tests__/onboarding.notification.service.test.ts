import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../../../config/roles";

const { mockPrisma, mockEmit, mockTo } = vi.hoisted(() => {
  const mockEmit = vi.fn();
  const mockTo = vi.fn(() => ({ emit: mockEmit }));
  return {
    mockEmit,
    mockTo,
    mockPrisma: {
      roles: { findUnique: vi.fn() },
      user: { findMany: vi.fn() },
      employee: { findUnique: vi.fn() },
      candidate: { findUnique: vi.fn() },
      notification: { create: vi.fn() },
    },
  };
});

vi.mock("../../../../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("../../../../socket/socket", () => ({ getIO: () => ({ to: mockTo }) }));
vi.mock("../../../../utils/logger", () => ({
  Logger: {
    getInstance: () => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
  },
}));

import {
  AppNotificationService,
  getUserIdsByRole,
} from "../onboarding.notification.service";

describe("getUserIdsByRole subdivision scoping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.roles.findUnique.mockResolvedValue({ id: "role-1", name: Role.DIVISION_HEAD });
    mockPrisma.notification.create.mockImplementation(async ({ data }) => ({ id: `notif-${data.userId}`, ...data }));
  });

  it("notifies only the specific subdivision Division Head when assigned", async () => {
    mockPrisma.user.findMany.mockResolvedValueOnce([
      { id: "head-sub-601", email: "head601@example.com" },
    ]);

    const ids = await getUserIdsByRole(Role.DIVISION_HEAD, "DIV60", "601");

    expect(ids).toEqual(["head-sub-601"]);
    expect(mockPrisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            { divisionHeadSubDivisions: { some: { lobCode: "601" } } },
          ]),
        }),
      }),
    );
  });

  it("falls back to division-level Division Heads when no user is assigned to the subdivision", async () => {
    mockPrisma.user.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "head-div-60", email: "headdiv60@example.com" }]);

    const ids = await getUserIdsByRole(Role.DIVISION_HEAD, "DIV60", "602");

    expect(ids).toEqual(["head-div-60"]);
    expect(mockPrisma.user.findMany).toHaveBeenCalledTimes(2);
    expect(mockPrisma.user.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            {
              OR: [
                { divisionHeadSubDivisions: { some: { division: { productCode: "DIV60" } } } },
                { userDivisionScopes: { some: { division: { productCode: "DIV60" } } } },
                { ownedDivisions: { some: { productCode: "DIV60" } } },
              ],
            },
          ]),
        }),
      }),
    );
  });

  it("resolves subdivisionCode from employee when notifyDivisionHead is called without codes", async () => {
    mockPrisma.employee.findUnique.mockResolvedValueOnce({
      divisionCode: "DIV60",
      subdivisionCode: "601",
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([
      { id: "head-sub-601", email: "head601@example.com" },
    ]);

    const service = new AppNotificationService();
    await service.notifyDivisionHead("Jane Doe", "emp-1");

    expect(mockPrisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            { divisionHeadSubDivisions: { some: { lobCode: "601" } } },
          ]),
        }),
      }),
    );
    expect(mockTo).toHaveBeenCalledWith("head-sub-601");
  });
});
