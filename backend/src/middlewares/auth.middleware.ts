// middlewares/auth.middleware.ts
import jwt from "jsonwebtoken";
import { ENV } from "../config/env";
import { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma";
import { requiresSingleSession } from "../config/roles";
import { requestContext } from "../context/requestContext";
import { Logger } from "../utils/logger";
import {
  checkAndTouchSessionActivity,
  clearSessionActivity,
  clearSessionPresence,
  shouldRevokeForPresenceLoss,
} from "../security/sessionTimeout";
import AuditLogPrismaRepository from "../modules/audit/repositories/audit.prisma.repository";
import refreshTokenRepository from "../modules/user/repositories/refreshToken.repository";
import { getCookieValue } from "../utils/cookie";

const logger = Logger.getInstance();

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token =
      getCookieValue(req, "auth_token") ||
      (req.headers["auth-token"] as string);

    if (!token) {
      return res.status(401).json({ 
        success: false,
        message: "No token provided" 
      });
    }

    const decoded = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ["HS256"] }) as any;
    
    // Optional: Check if user still exists and is active
    const user = await prisma.user.findUnique({
      where: { 
        id: decoded.id,
        isActive: true,
        isDeleted: false 
      },
      select: {
        id: true,
        email: true,
        role: true,
        name: true,
        lastLoginAt: true
      }
    });

    if (!user) {
      return res.status(401).json({ 
        success: false,
        message: "User not found or account is deactivated" 
      });
    }

    const singleSessionOnly = requiresSingleSession(user.role);

    const isSessionValid = await refreshTokenRepository.isValid(token);
    if (!isSessionValid) {
      // errorCode lets the client sign out and go to the login page (for example after
      // the password was reset and every session of the user was revoked).
      return res.status(401).json({
        success: false,
        errorCode: "SESSION_REVOKED",
        message: "Session expired. Please login again.",
      });
    }

    const nowMs = Date.now();
    const idleTimeoutMs = ENV.SESSION_IDLE_TIMEOUT_MINUTES * 60 * 1000;
    const absoluteTimeoutHours = decoded?.rememberMe
      ? ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME
      : ENV.SESSION_ABSOLUTE_TIMEOUT_HOURS;
    const absoluteTimeoutMs = absoluteTimeoutHours * 60 * 60 * 1000;
    const issuedAtMs =
      typeof decoded?.iat === "number" ? decoded.iat * 1000 : undefined;

    const timeoutResult = await checkAndTouchSessionActivity({
      userId: user.id,
      token,
      nowMs,
      idleTimeoutMs,
      absoluteTimeoutMs,
      issuedAtMs,
    });

    if (timeoutResult.expired) {
      if (singleSessionOnly) {
        await refreshTokenRepository.revokeByToken(token).catch((err) =>
          logger.error(`[AUTH] Failed to revoke token for user ${user.id}: ${err}`),
        );
        await clearSessionActivity(user.id, token).catch((err) =>
          logger.error(`[AUTH] Failed to clear session activity for user ${user.id}: ${err}`),
        );
        await clearSessionPresence(user.id, token).catch((err) =>
          logger.error(`[AUTH] Failed to clear session presence for user ${user.id}: ${err}`),
        );
      }

      await AuditLogPrismaRepository.create({
        userId: user.id,
        userEmail: user.email,
        role: user.role,
        action: timeoutResult.reason,
        entity: "Session",
        entityId: user.id,
        after: {
          reason: timeoutResult.reason,
          idleTimeoutMinutes: ENV.SESSION_IDLE_TIMEOUT_MINUTES,
          absoluteTimeoutHours,
        },
        ipAddress: req.ip || null,
        userAgent: req.headers["user-agent"] || null,
        requestPath: req.originalUrl || req.url || null,
        method: req.method,
      }).catch((err) =>
        logger.error(`[AUTH] Failed to write session-timeout audit log for user ${user.id}: ${err}`),
      );

      return res.status(401).json({
        success: false,
        message:
          timeoutResult.reason === "SESSION_IDLE_TIMEOUT"
            ? "Session timed out due to inactivity"
            : "Session expired. Please login again.",
        errorCode: timeoutResult.reason,
      });
    }

    if (singleSessionOnly) {
      const presenceLost = await shouldRevokeForPresenceLoss(user.id, token);
      if (presenceLost) {
        await refreshTokenRepository.revokeByToken(token).catch((err) =>
          logger.error(`[AUTH] Failed to revoke token for user ${user.id}: ${err}`),
        );
        await clearSessionActivity(user.id, token).catch((err) =>
          logger.error(`[AUTH] Failed to clear session activity for user ${user.id}: ${err}`),
        );
        await clearSessionPresence(user.id, token).catch((err) =>
          logger.error(`[AUTH] Failed to clear session presence for user ${user.id}: ${err}`),
        );

        return res.status(401).json({
          success: false,
          message: "Session expired. Please login again.",
          errorCode: "SESSION_PRESENCE_TIMEOUT",
        });
      }
    }

    // Attach user to request
    (req as any).user = {
      id: user.id,
      role: user.role, // Use the raw role from DB
      email: user.email,
      name: user.name
    };

    // Log the authenticated user role for debugging
    logger.info(`[AUTH] User authenticated: ${user.email} with role: ${user.role}`);

    // Update the audit context store
    const store = requestContext.getStore();
    if (store) {
      store.user = { id: user.id, email: user.email, role: user.role };
    }

    next();
  } catch (_error) {
    return res.status(401).json({ 
      success: false,
      message: "Invalid or expired token" 
    });
  }
};