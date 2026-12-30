import crypto from "crypto";

export class CryptoService {
  static generateToken(bytes: number = 32): string {
    return crypto.randomBytes(bytes).toString("hex");
  }

  static hashToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  static generateExpiry(hours: number = 1): Date {
    return new Date(Date.now() + hours * 60 * 60 * 1000);
  }
}
