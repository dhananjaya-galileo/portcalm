import { Role } from "../config/roles";
import { Request, Response, NextFunction } from "express";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

export const requireRole = (allowedRoles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const userRole = (req as any).user?.role;
    const userEmail = (req as any).user?.email;

    logger.info(`[AUTH] Checking role for ${userEmail || 'unknown'}. User Role: ${userRole}`);

    if (!(req as any).user) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    if (!userRole) {
      return res.status(401).json({ success: false, message: "User role not found" });
    }

    // Convert both to uppercase and trim for maximum compatibility
    const normalizedUserRole = String(userRole).trim().toUpperCase();
    const isAllowed = allowedRoles.some(role => String(role).trim().toUpperCase() === normalizedUserRole);

    if (!isAllowed) {
      // The roles a route accepts stay in the server log only: sending them back would let any
      // logged-in user map which roles can use which route.
      logger.warn(
        `[AUTH] Access denied for ${userEmail}. ${normalizedUserRole} on ${req.method} ${req.originalUrl}. Required: ${allowedRoles.join(", ")}`,
      );
      return res.status(403).json({
        success: false,
        message: "You don't have permission to access this resource",
      });
    }

    next();
  };
};
