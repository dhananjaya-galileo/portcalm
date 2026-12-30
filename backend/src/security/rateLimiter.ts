import rateLimit, { ipKeyGenerator, Options, Store } from "express-rate-limit";
import type { Request, Response } from "express";
import redis from "../lib/redis";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

const windowMs = ENV.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000;
const scaled = (n: number) => Math.ceil(n * ENV.RATE_LIMIT_MULTIPLIER);

/**
 * Counters in Redis: shared between backend instances and kept across restarts.
 * Redis is already required by the job queues. If Redis fails, the limiter lets the
 * request through (passOnStoreError) instead of locking everyone out.
 */
export class RedisRateLimitStore implements Store {
  localKeys = false;
  private windowMs = windowMs;

  constructor(
    readonly prefix: string,
    private readonly client: Pick<typeof redis, "multi" | "pexpire" | "decr" | "del"> = redis,
  ) {}

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private k(key: string) {
    return `${this.prefix}${key}`;
  }

  async increment(key: string) {
    const k = this.k(key);
    const res = await this.client.multi().incr(k).pttl(k).exec();
    const totalHits = Number(res?.[0]?.[1] ?? 1);
    let ttl = Number(res?.[1]?.[1] ?? -1);
    if (ttl < 0) {
      // first hit in this window (or a key that lost its expiry): start the window
      await this.client.pexpire(k, this.windowMs);
      ttl = this.windowMs;
    }
    return { totalHits, resetTime: new Date(Date.now() + ttl) };
  }

  async decrement(key: string) {
    await this.client.decr(this.k(key));
  }

  async resetKey(key: string) {
    await this.client.del(this.k(key));
  }
}

// Under test (vitest) always count in memory so unit tests need no Redis.
const useRedis = ENV.RATE_LIMIT_STORE === "redis" && !process.env.VITEST;

type LimiterOptions = {
  name: string;
  max: number;
  message: string;
  keyGenerator?: Options["keyGenerator"];
  // count only requests that fail (status 400 or more); a success gives the hit back
  failuresOnly?: boolean;
};

const createRateLimiter = ({ name, max, message, keyGenerator, failuresOnly }: LimiterOptions) =>
  rateLimit({
    windowMs,
    limit: scaled(max),
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: !!failuresOnly,
    // 409 (a second login in the same second, or a role that allows one session) is not a wrong
    // password: do not count it as a failed sign-in.
    requestWasSuccessful: (_req: Request, res: Response) => res.statusCode < 400 || res.statusCode === 409,
    passOnStoreError: true,
    ...(useRedis ? { store: new RedisRateLimitStore(`rl:${name}:`) } : {}),
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (req: Request, res: Response) => {
      logger.warn(`[RateLimit] ${name} limit reached`, { ip: req.ip, path: req.path });
      res.status(429).json({ success: false, message });
    },
  });

const ipKey = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

/** One bucket per IP address AND email: one person cannot lock out the others behind the same address. */
const ipEmailKey = (req: Request) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  return `${ipKey(req)}|${email}`;
};

const TRY_LATER = "Too many requests. Please try again later.";

// ---------------------------------------------------------------------------
// Login: only FAILED attempts are counted. A high ceiling per IP (an office can share one
// address) plus a strict limit per IP + email (guessing one account's password).
// ---------------------------------------------------------------------------
export const loginIpLimiter = createRateLimiter({
  name: "login-ip",
  max: ENV.RATE_LIMIT_IP_MAX,
  message: "Too many failed sign-in attempts from this network. Please try again later.",
  keyGenerator: ipKey,
  failuresOnly: true,
});

export const loginIdentityLimiter = createRateLimiter({
  name: "login-id",
  max: ENV.RATE_LIMIT_LOGIN_ATTEMPTS,
  message: "Too many failed sign-in attempts for this account. Please try again later.",
  keyGenerator: ipEmailKey,
  failuresOnly: true,
});

// Forgot password: sends an email, so every request counts.
export const forgotPasswordIpLimiter = createRateLimiter({
  name: "forgot-ip",
  max: ENV.RATE_LIMIT_IP_MAX,
  message: "Too many password reset requests. Please try again later.",
  keyGenerator: ipKey,
});

export const forgotPasswordIdentityLimiter = createRateLimiter({
  name: "forgot-id",
  max: ENV.RATE_LIMIT_FORGOT_REQUESTS,
  message: "Too many password reset requests for this account. Please try again later.",
  keyGenerator: ipEmailKey,
});

// Reset password: takes a long random token, so guessing is not realistic; the IP ceiling is enough.
export const resetPasswordLimiter = createRateLimiter({
  name: "reset-ip",
  max: ENV.RATE_LIMIT_IP_MAX,
  message: TRY_LATER,
  keyGenerator: ipKey,
});

// Unauthenticated lookups (Zoho login hint, invite email lookup): IP ceiling only.
export const loginHintLimiter = createRateLimiter({
  name: "hint-ip",
  max: ENV.RATE_LIMIT_IP_MAX,
  message: TRY_LATER,
  keyGenerator: ipKey,
});

export const fetchEmailLimiter = createRateLimiter({
  name: "fetch-email-ip",
  max: ENV.RATE_LIMIT_IP_MAX,
  message: TRY_LATER,
  keyGenerator: ipKey,
});
