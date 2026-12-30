import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Prisma } from "../../prisma/generated/prisma/client";
import { ENV } from "../config/env";
import redis from "../lib/redis";
import refreshTokenRepository from "../modules/user/repositories/refreshToken.repository";

const SESSION_ACTIVITY_PREFIX = "session:last-activity:";
const SESSION_PRESENCE_PREFIX = "session:presence:";
const SESSION_PRESENCE_TRACKED_PREFIX = "session:presence-tracked:";

const tokenHash = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const sessionActivityKey = (userId: string, token: string) =>
  `${SESSION_ACTIVITY_PREFIX}${userId}:${tokenHash(token)}`;

const sessionPresenceKey = (userId: string, token: string) =>
  `${SESSION_PRESENCE_PREFIX}${userId}:${tokenHash(token)}`;

const sessionPresenceTrackedKey = (userId: string, token: string) =>
  `${SESSION_PRESENCE_TRACKED_PREFIX}${userId}:${tokenHash(token)}`;

export type SessionTimeoutCheckInput = {
  userId: string;
  token: string;
  nowMs: number;
  idleTimeoutMs: number;
  absoluteTimeoutMs: number;
  issuedAtMs?: number;
};

export type SessionTimeoutResult =
  | { expired: false }
  | { expired: true; reason: "SESSION_IDLE_TIMEOUT" | "SESSION_ABSOLUTE_TIMEOUT" };

export type SessionExpiryCheckInput = SessionTimeoutCheckInput & {
  /** Used when Redis has no activity record (e.g. token createdAt from DB). */
  fallbackLastActivityMs?: number;
};

export async function evaluateSessionExpiry(
  input: SessionExpiryCheckInput,
): Promise<SessionTimeoutResult> {
  const {
    userId,
    token,
    nowMs,
    idleTimeoutMs,
    absoluteTimeoutMs,
    issuedAtMs,
    fallbackLastActivityMs,
  } = input;

  if (issuedAtMs && nowMs - issuedAtMs > absoluteTimeoutMs) {
    return { expired: true, reason: "SESSION_ABSOLUTE_TIMEOUT" };
  }

  const key = sessionActivityKey(userId, token);
  const previous = await redis.get(key);

  let lastActivityMs: number | undefined;
  if (previous) {
    const previousMs = Number(previous);
    if (Number.isFinite(previousMs)) {
      lastActivityMs = previousMs;
    }
  }
  if (lastActivityMs === undefined && fallbackLastActivityMs !== undefined) {
    lastActivityMs = fallbackLastActivityMs;
  }
  if (lastActivityMs === undefined && issuedAtMs !== undefined) {
    lastActivityMs = issuedAtMs;
  }

  if (
    lastActivityMs !== undefined &&
    nowMs - lastActivityMs > idleTimeoutMs
  ) {
    return { expired: true, reason: "SESSION_IDLE_TIMEOUT" };
  }

  return { expired: false };
}

export async function checkAndTouchSessionActivity(
  input: SessionTimeoutCheckInput,
): Promise<SessionTimeoutResult> {
  const result = await evaluateSessionExpiry(input);
  if (result.expired) {
    return result;
  }

  const ttlSeconds = Math.max(1, Math.ceil(input.absoluteTimeoutMs / 1000));
  const key = sessionActivityKey(input.userId, input.token);
  await redis.set(key, String(input.nowMs), "EX", ttlSeconds);
  return { expired: false };
}

export async function clearSessionActivity(
  userId: string,
  token: string,
): Promise<void> {
  const key = sessionActivityKey(userId, token);
  await redis.del(key);
}

/** Short-lived presence set on login so the first heartbeat can attach. */
export async function touchSessionPresenceOnLogin(
  userId: string,
  token: string,
): Promise<void> {
  const ttlSeconds = Math.max(1, ENV.SESSION_PRESENCE_TIMEOUT_SECONDS);
  const key = sessionPresenceKey(userId, token);
  await redis.set(key, String(Date.now()), "EX", ttlSeconds);
}

/** Refreshed by the client heartbeat while a dashboard tab is open. */
export async function touchSessionPresence(
  userId: string,
  token: string,
  absoluteTimeoutMs: number,
): Promise<void> {
  const presenceTtlSeconds = Math.max(1, ENV.SESSION_PRESENCE_TIMEOUT_SECONDS);
  const trackedTtlSeconds = Math.max(
    presenceTtlSeconds,
    Math.ceil(absoluteTimeoutMs / 1000),
  );
  const now = String(Date.now());

  await redis.set(sessionPresenceKey(userId, token), now, "EX", presenceTtlSeconds);
  await redis.set(
    sessionPresenceTrackedKey(userId, token),
    "1",
    "EX",
    trackedTtlSeconds,
  );
}

export async function clearSessionPresence(
  userId: string,
  token: string,
): Promise<void> {
  await redis.del(sessionPresenceKey(userId, token));
  await redis.del(sessionPresenceTrackedKey(userId, token));
}

/**
 * True when a heartbeat-tracked session lost its presence key (browser/tab closed).
 * Sessions that never heartbeated fall back to idle/absolute checks only.
 */
export async function shouldRevokeForPresenceLoss(
  userId: string,
  token: string,
): Promise<boolean> {
  const tracked = await redis.get(sessionPresenceTrackedKey(userId, token));
  if (!tracked) {
    return false;
  }

  const presence = await redis.get(sessionPresenceKey(userId, token));
  return presence === null;
}

export async function purgeStaleSessionsForUser(
  userId: string,
  sessions: Array<{ token: string; createdAt: Date }>,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const nowMs = Date.now();
  const idleTimeoutMs = ENV.SESSION_IDLE_TIMEOUT_MINUTES * 60 * 1000;

  for (const session of sessions) {
    let issuedAtMs: number | undefined;
    let rememberMe = false;

    try {
      const decoded = jwt.verify(session.token, ENV.JWT_SECRET, { algorithms: ["HS256"] }) as {
        iat?: number;
        rememberMe?: boolean;
      };
      rememberMe = !!decoded?.rememberMe;
      if (typeof decoded?.iat === "number") {
        issuedAtMs = decoded.iat * 1000;
      }
    } catch {
      await refreshTokenRepository.revokeByToken(session.token, tx);
      await clearSessionActivity(userId, session.token);
      await clearSessionPresence(userId, session.token);
      continue;
    }

    const absoluteHours = rememberMe
      ? ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME
      : ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS;
    const absoluteTimeoutMs = absoluteHours * 60 * 60 * 1000;

    const result = await evaluateSessionExpiry({
      userId,
      token: session.token,
      nowMs,
      idleTimeoutMs,
      absoluteTimeoutMs,
      issuedAtMs,
      fallbackLastActivityMs: session.createdAt.getTime(),
    });

    const presenceLost = await shouldRevokeForPresenceLoss(
      userId,
      session.token,
    );

    if (result.expired || presenceLost) {
      await refreshTokenRepository.revokeByToken(session.token, tx);
      await clearSessionActivity(userId, session.token);
      await clearSessionPresence(userId, session.token);
    }
  }
}

