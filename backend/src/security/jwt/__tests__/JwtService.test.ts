import { describe, it, expect } from "vitest";
import jwt from "jsonwebtoken";
import { generateToken, generateTokenWithExpiry, verifyToken } from "../JwtService";
import { ENV } from "../../../config/env";

describe("JwtService", () => {
  it("round-trips a payload through generateToken/verifyToken", () => {
    const token = generateToken({ id: "u1", role: "ADMIN", email: "a@b.com" });
    const decoded = verifyToken(token);
    expect(decoded.id).toBe("u1");
    expect(decoded.role).toBe("ADMIN");
  });

  it("honors a custom expiry via generateTokenWithExpiry", () => {
    const token = generateTokenWithExpiry({ id: "u2", role: "HR", email: "b@c.com" }, "1h");
    const decoded = verifyToken(token);
    expect(decoded.id).toBe("u2");
  });

  it("rejects a token signed with a different algorithm (alg-confusion guard)", () => {
    // A token forged with HS384 using the same secret must not verify as HS256.
    const forged = jwt.sign({ id: "attacker", role: "SUPER_ADMIN" }, ENV.JWT_SECRET, {
      algorithm: "HS384",
    });
    expect(() => verifyToken(forged)).toThrow();
  });

  it("rejects a token signed with a different secret", () => {
    const forged = jwt.sign({ id: "attacker", role: "SUPER_ADMIN" }, "wrong-secret");
    expect(() => verifyToken(forged)).toThrow();
  });

  it("rejects an expired token", () => {
    const expired = jwt.sign({ id: "u3", role: "HR" }, ENV.JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: -1,
    });
    expect(() => verifyToken(expired)).toThrow();
  });
});
