import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockConfigRepo, mockLogAudit } = vi.hoisted(() => ({
  mockConfigRepo: {
    getByKey: vi.fn(),
    upsertValue: vi.fn(),
  },
  mockLogAudit: vi.fn(),
}));

vi.mock("../../../config/repository/config.repository", () => ({
  ConfigRepository: vi.fn(function () {
    return mockConfigRepo;
  }),
}));

vi.mock("../../../audit/hooks/manualAuditHook", () => ({
  logAudit: mockLogAudit,
}));

import {
  DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS,
  OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
  OfferAutoWithdrawSettingsService,
  buildAutoWithdrawReason,
  getNoResponseWindowDays,
} from "../offerAutoWithdrawSettings.service";
import { UpdateOfferAutoWithdrawSettingsSchema } from "../../validators/offerAutoWithdrawSettings.schema";

describe("OfferAutoWithdrawSettingsService (SystemConfig)", () => {
  let service: OfferAutoWithdrawSettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new OfferAutoWithdrawSettingsService();
  });

  it("returns default 15 calendar days deadline (14-day no-response window) when SystemConfig has no row", async () => {
    mockConfigRepo.getByKey.mockResolvedValueOnce(null);

    const result = await service.getSettings();

    expect(mockConfigRepo.getByKey).toHaveBeenCalledWith(
      OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
    );
    expect(result).toEqual({
      ...DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS,
      withdrawCalendarDays: 15,
      noResponseWindowDays: 14,
      source: "default",
    });
  });

  it("saves updated settings to SystemConfig and records an audit log", async () => {
    const updatedAt = new Date("2026-12-03T10:00:00.000Z");
    mockConfigRepo.getByKey.mockResolvedValueOnce(null);
    mockConfigRepo.upsertValue.mockResolvedValueOnce({
      id: "cfg-1",
      key: OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
      value: "",
      updatedAt,
    });

    const updated = await service.updateSettings(
      {
        enabled: true,
        withdrawCalendarDays: 10,
      },
      { id: "head-1", name: "Onboarding Head", email: "head@example.com" },
    );

    expect(mockConfigRepo.upsertValue).toHaveBeenCalledTimes(1);
    const [key, serialized] = mockConfigRepo.upsertValue.mock.calls[0];
    expect(key).toBe(OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY);
    const stored = JSON.parse(serialized);
    expect(stored.withdrawCalendarDays).toBe(10);
    expect(stored.updatedBy).toEqual({
      id: "head-1",
      name: "Onboarding Head",
      email: "head@example.com",
    });

    expect(updated.noResponseWindowDays).toBe(9);
    expect(updated.source).toBe("database");
    expect(updated.updatedAt).toBe(updatedAt.toISOString());
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "UPDATE_OFFER_AUTO_WITHDRAW_SETTINGS",
        entity: "SystemConfig",
        entityId: OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
      }),
    );
  });

  it("reads persisted settings from SystemConfig", async () => {
    mockConfigRepo.getByKey.mockResolvedValueOnce({
      id: "cfg-1",
      key: OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
      value: JSON.stringify({
        enabled: false,
        withdrawCalendarDays: 21,
        updatedAt: "2026-12-03T08:00:00.000Z",
        updatedBy: { id: "head-1", name: "Head", email: "head@example.com" },
      }),
      updatedAt: new Date("2026-12-03T08:00:00.000Z"),
    });

    const result = await service.getSettings();
    expect(result.enabled).toBe(false);
    expect(result.withdrawCalendarDays).toBe(21);
    expect(result.noResponseWindowDays).toBe(20);
    expect(result.source).toBe("database");
  });

  it("throws 500 on API getSettings when SystemConfig fails, but getSettingsSafe falls back to defaults", async () => {
    mockConfigRepo.getByKey.mockRejectedValueOnce(new Error("DB error"));
    await expect(service.getSettings()).rejects.toMatchObject({
      statusCode: 500,
    });

    mockConfigRepo.getByKey.mockRejectedValueOnce(new Error("DB error"));
    const safeResult = await service.getSettingsSafe();
    expect(safeResult.withdrawCalendarDays).toBe(15);
    expect(safeResult.noResponseWindowDays).toBe(14);
    expect(safeResult.source).toBe("default");
  });
});

describe("UpdateOfferAutoWithdrawSettingsSchema & helpers", () => {
  it("validates withdrawCalendarDays range (1..365)", () => {
    expect(
      UpdateOfferAutoWithdrawSettingsSchema.safeParse({
        enabled: true,
        withdrawCalendarDays: 15,
      }).success,
    ).toBe(true);

    expect(
      UpdateOfferAutoWithdrawSettingsSchema.safeParse({
        enabled: true,
        withdrawCalendarDays: 0,
      }).success,
    ).toBe(false);

    expect(
      UpdateOfferAutoWithdrawSettingsSchema.safeParse({
        enabled: true,
        withdrawCalendarDays: 400,
      }).success,
    ).toBe(false);
  });

  it("computes one-day-minus no-response window and reason string", () => {
    expect(getNoResponseWindowDays(15)).toBe(14);
    expect(buildAutoWithdrawReason(15)).toBe(
      "Auto-Withdrawn – No Response: candidate did not respond to the offer letter within 14 calendar days of issuance.",
    );
    expect(buildAutoWithdrawReason(2)).toBe(
      "Auto-Withdrawn – No Response: candidate did not respond to the offer letter within 1 calendar day of issuance.",
    );
  });
});
