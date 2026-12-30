import { describe, it, expect, vi, beforeEach } from "vitest";

const { findUniqueByEmail } = vi.hoisted(() => ({ findUniqueByEmail: vi.fn() }));

vi.mock("../../repositories/user.repository", async (orig) => {
  const actual: any = await orig();
  return { ...actual, UserRepository: vi.fn(function () { return { findUniqueByEmail }; }) };
});

import { AuthService } from "../auth.service";
import ErrorHandler from "../../../../middlewares/errorHandler.middleware";

describe("AuthService.requestPasswordReset", () => {
  beforeEach(() => { vi.restoreAllMocks(); findUniqueByEmail.mockReset(); });

  it("unknown email: resolves null and sends nothing", async () => {
    findUniqueByEmail.mockResolvedValue(null);
    const send = vi.spyOn(AuthService, "forgotPassword");
    expect(await AuthService.requestPasswordReset("nobody@example.com")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("known email: sends the reset and returns its result", async () => {
    findUniqueByEmail.mockResolvedValue({ id: "u1" });
    vi.spyOn(AuthService, "forgotPassword").mockResolvedValue("forgot password successfully");
    expect(await AuthService.requestPasswordReset("a@b.com")).toBe("forgot password successfully");
  });

  it("known email in its cooldown: quietly resolves null, same as unknown", async () => {
    findUniqueByEmail.mockResolvedValue({ id: "u1" });
    vi.spyOn(AuthService, "forgotPassword").mockRejectedValue(new ErrorHandler("wait", 429));
    expect(await AuthService.requestPasswordReset("a@b.com")).toBeNull();
  });

  it("other errors still surface", async () => {
    findUniqueByEmail.mockResolvedValue({ id: "u1" });
    vi.spyOn(AuthService, "forgotPassword").mockRejectedValue(new Error("db down"));
    await expect(AuthService.requestPasswordReset("a@b.com")).rejects.toThrow("db down");
  });
});
