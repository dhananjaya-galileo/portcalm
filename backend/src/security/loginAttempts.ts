import redis from "../lib/redis";
import { ENV } from "../config/env";
import ErrorHandler from "../middlewares/errorHandler.middleware";

const ATTEMPTS_KEY = (email: string) =>
  `login_attempts:${email.toLowerCase()}`;
const BLOCK_KEY = (email: string) => `login_block:${email.toLowerCase()}`;

export const loginAttemptsGuard = {
  /**
   * Check if the email is currently blocked.
   * Throws 429 with remaining block time if blocked.
   */
  async assertNotBlocked(email: string): Promise<void> {
    const ttl = await redis.ttl(BLOCK_KEY(email));
    if (ttl > 0) {
      const hours = Math.floor(ttl / 3600);
      const minutes = Math.floor((ttl % 3600) / 60);
      const seconds = ttl % 60;
      const parts: string[] = [];
      if (hours > 0) parts.push(`${hours} hour${hours !== 1 ? "s" : ""}`);
      if (minutes > 0) parts.push(`${minutes} minute${minutes !== 1 ? "s" : ""}`);
      if (seconds > 0 && hours === 0) parts.push(`${seconds} second${seconds !== 1 ? "s" : ""}`);
      throw new ErrorHandler(
        `Account temporarily locked due to too many failed login attempts. Try again in ${parts.join(" ")}.`,
        429,
      );
    }
  },

  /**
   * Record a failed attempt. Blocks the email if threshold is reached.
   * Returns remaining attempts before lockout.
   */
  async recordFailure(email: string): Promise<number> {
    const maxAttempts = ENV.LOGIN_MAX_ATTEMPTS;
    const blockSeconds = ENV.LOGIN_BLOCK_DURATION_HOURS * 3600;
    const attemptsKey = ATTEMPTS_KEY(email);

    const count = await redis.incr(attemptsKey);

    // Set TTL on first attempt so the counter auto-expires
    if (count === 1) {
      await redis.expire(attemptsKey, blockSeconds);
    }

    const remaining = maxAttempts - count;

    if (count >= maxAttempts) {
      await redis.set(BLOCK_KEY(email), "1", "EX", blockSeconds);
      await redis.del(attemptsKey);
      throw new ErrorHandler(
        `Too many failed login attempts. Your account is locked for ${ENV.LOGIN_BLOCK_DURATION_HOURS} hour${ENV.LOGIN_BLOCK_DURATION_HOURS !== 1 ? "s" : ""}.`,
        429,
      );
    }

    return remaining;
  },

  /**
   * Clear attempts and block on successful login.
   */
  async clearOnSuccess(email: string): Promise<void> {
    await redis.del(ATTEMPTS_KEY(email), BLOCK_KEY(email));
  },
};
