import redis from "../lib/redis";
import { ENV } from "../config/env";
import ErrorHandler from "../middlewares/errorHandler.middleware";

const COOLDOWN_KEY = (email: string) =>
  `forgot_password_cooldown:${email.toLowerCase()}`;

function formatTimeRemaining(ttl: number): string {
  const hours = Math.floor(ttl / 3600);
  const minutes = Math.floor((ttl % 3600) / 60);
  const seconds = ttl % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} hour${hours !== 1 ? "s" : ""}`);
  if (minutes > 0) parts.push(`${minutes} minute${minutes !== 1 ? "s" : ""}`);
  if (seconds > 0 && hours === 0) parts.push(`${seconds} second${seconds !== 1 ? "s" : ""}`);
  return parts.join(" ");
}

export const forgotPasswordRateLimiter = {
  /**
   * Throws 429 if the email has an active cooldown.
   * Skipped in development mode.
   */
  async assertCanRequest(email: string, skip?: boolean): Promise<void> {
    if (skip) return;
    if (ENV.isDevelopment) return;
    const ttl = await redis.ttl(COOLDOWN_KEY(email));
    if (ttl > 0) {
      const timeMsg = formatTimeRemaining(ttl);
      throw new ErrorHandler(
        `A password reset email was already sent. Please wait ${timeMsg} before requesting again.`,
        429,
      );
    }
  },

  /**
   * Sets the cooldown for the email after a successful request.
   * Skipped in development mode.
   */
  async recordRequest(email: string, skip?: boolean): Promise<void> {
    if (skip) return;
    if (ENV.isDevelopment) return;
    console.log(`Setting forgot password cooldown for ${email}`);
    const cooldownSeconds = ENV.FORGOT_PASSWORD_COOLDOWN_MINUTES * 60;
    await redis.set(COOLDOWN_KEY(email), "1", "EX", cooldownSeconds);
  },
};
