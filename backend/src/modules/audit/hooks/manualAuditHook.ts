import { ENV } from "../../../config/env";
import { requestContext, DeviceInfo, LocationInfo } from "../../../context/requestContext";
import { Logger } from "../../../utils/logger";
import AuditLogRepository from "../repositories/audit.repository";
import AuditLogPrismaRepository from "../repositories/audit.prisma.repository";

const logger = Logger.getInstance();

const auditRepo =
  ENV.AUDIT_LOG_STORAGE === "mongo" ? AuditLogRepository : AuditLogPrismaRepository;

export interface ManualAuditOptions {
  /** The action performed, e.g. "LOGIN", "EXPORT", "DOWNLOAD", "EMAIL_SENT" */
  action: string;
  /** The logical entity/resource this action relates to, e.g. "User", "Report", "Document" */
  entity: string;
  /** Optional ID of the entity being acted upon */
  entityId?: string | null;
  /** Optional state before the action */
  before?: unknown;
  /** Optional state after the action / result payload */
  after?: unknown;
  /**
   * Override request-context fields when calling outside an HTTP request
   * (e.g. from a scheduled job or background worker).
   */
  context?: {
    userId?: string | null;
    userEmail?: string | null;
    role?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    requestPath?: string | null;
    method?: string | null;
    deviceInfo?: DeviceInfo | null;
    location?: LocationInfo | null;
  };
}

/**
 * Logs a manual audit entry for non-DB operations such as logins, exports,
 * file downloads, email sends, or any custom business event.
 *
 * Pulls user/request context automatically from AsyncLocalStorage when
 * called inside an HTTP request. Pass `options.context` to override or
 * supply context when called from background jobs or workers.
 *
 * @example
 * // Inside a controller / service (HTTP context available)
 * await logAudit({ action: "LOGIN", entity: "User", entityId: user.id });
 *
 * @example
 * // Inside a cron job (no HTTP context)
 * await logAudit({
 *   action: "AUTO_REJECT",
 *   entity: "VisaApplication",
 *   entityId: application.id,
 *   context: { userId: "system", role: "SYSTEM" },
 * });
 */
export async function logAudit(options: ManualAuditOptions): Promise<void> {
  const { action, entity, entityId = null, before = null, after = null, context } = options;

  const store = requestContext.getStore();

  try {
    await auditRepo.create({
      userId: context?.userId ?? store?.user?.id ?? null,
      userEmail: context?.userEmail ?? store?.user?.email ?? null,
      role: context?.role ?? store?.user?.role ?? null,

      action: action.toUpperCase(),
      entity,
      entityId,

      before,
      after,

      ipAddress: context?.ipAddress ?? store?.ip ?? null,
      userAgent: context?.userAgent ?? store?.userAgent ?? null,
      requestPath: context?.requestPath ?? store?.path ?? null,
      method: context?.method ?? store?.method ?? null,
      deviceInfo: context?.deviceInfo ?? store?.deviceInfo ?? null,
      // Cast to satisfy Mongoose's inferred type — ll is [Number] in schema but optional in LocationInfo
      location: (context?.location ?? store?.location ?? null) as any,

      createdAt: new Date(),
    });
  } catch (err) {
    logger.warn("Audit log write failed (non-blocking)", {
      action,
      entity,
      entityId,
      err,
    });
  }
}
