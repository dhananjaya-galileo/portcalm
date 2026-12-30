// Regression for audit finding 26: token payloads must never be logged.
import { describe, it, expect, vi, afterEach } from "vitest";
import { generateToken, generateTokenWithExpiry, verifyToken } from "../JwtService";

describe("JwtService does not log the payload (audit finding 26)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("writes nothing to console while signing and verifying", () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((k) =>
      vi.spyOn(console, k).mockImplementation(() => undefined),
    );
    const payload = { id: "u1", role: "HR", email: "secret-marker@example.invalid" };
    verifyToken(generateToken(payload));
    verifyToken(generateTokenWithExpiry(payload, "1h"));
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});
