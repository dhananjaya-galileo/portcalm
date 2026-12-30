import redis from "../../../lib/redis";
import { logAudit } from "../../audit/hooks/manualAuditHook";

export interface LockedAccount {
  email: string;
  ttlSeconds: number;
}

export interface ForgotPasswordCooldown {
  email: string;
  ttlSeconds: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface SecurityConfigQuery {
  search?: string;
  page?: number;
  limit?: number;
}

export const securityConfigService = {
  async getLockedAccounts(query: SecurityConfigQuery = {}): Promise<PaginatedResult<LockedAccount>> {
    const { search = "", page = 1, limit = 10 } = query;
    const keys = await redis.keys("login_block:*");

    const results: LockedAccount[] = [];
    for (const key of keys) {
      const ttl = await redis.ttl(key);
      if (ttl > 0) {
        const email = key.replace("login_block:", "");
        results.push({ email, ttlSeconds: ttl });
      }
    }

    results.sort((a, b) => b.ttlSeconds - a.ttlSeconds);

    const filtered = search.trim()
      ? results.filter((r) => r.email.includes(search.trim().toLowerCase()))
      : results;

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;

    return {
      data: filtered.slice(offset, offset + limit),
      pagination: { total, page: safePage, limit, totalPages },
    };
  },

  async unlockAccount(email: string): Promise<void> {
    const normalizedEmail = email.toLowerCase();
    await redis.del(`login_block:${normalizedEmail}`, `login_attempts:${normalizedEmail}`);
    await logAudit({
      action: "UNLOCK_ACCOUNT",
      entity: "User",
      entityId: normalizedEmail,
      after: { email: normalizedEmail, unlockedAt: new Date() },
    });
  },

  async getForgotPasswordCooldowns(query: SecurityConfigQuery = {}): Promise<PaginatedResult<ForgotPasswordCooldown>> {
    const { search = "", page = 1, limit = 10 } = query;
    const keys = await redis.keys("forgot_password_cooldown:*");

    const results: ForgotPasswordCooldown[] = [];
    for (const key of keys) {
      const ttl = await redis.ttl(key);
      if (ttl > 0) {
        const email = key.replace("forgot_password_cooldown:", "");
        results.push({ email, ttlSeconds: ttl });
      }
    }

    results.sort((a, b) => b.ttlSeconds - a.ttlSeconds);

    const filtered = search.trim()
      ? results.filter((r) => r.email.includes(search.trim().toLowerCase()))
      : results;

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;

    return {
      data: filtered.slice(offset, offset + limit),
      pagination: { total, page: safePage, limit, totalPages },
    };
  },

  async resetForgotPasswordCooldown(email: string): Promise<void> {
    const normalizedEmail = email.toLowerCase();
    await redis.del(`forgot_password_cooldown:${normalizedEmail}`);
    await logAudit({
      action: "RESET_FORGOT_PASSWORD_COOLDOWN",
      entity: "User",
      entityId: normalizedEmail,
      after: { email: normalizedEmail, resetAt: new Date() },
    });
  },
};
