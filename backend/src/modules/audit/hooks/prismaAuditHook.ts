import { PrismaClient } from "../../../../prisma/generated/prisma/client";
import { ENV } from "../../../config/env";
import { requestContext } from "../../../context/requestContext";
import { auditLogQueueService } from "../../../services/queues/auditLogQueue.service";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

export class PrismaAuditExtension {
  private trackedOperations = [
    "create",
    "createMany",
    "createManyAndReturn",
    "update",
    "updateMany",
    "updateManyAndReturn",
    "upsert",
    "delete",
    "deleteMany",
  ];

  constructor(private prisma: PrismaClient) {}

  /**
   * Extends Prisma client with audit logging middleware
   */
  extend() {
    return this.prisma.$extends({
      query: {
        $allModels: {
          $allOperations: async ({ model, operation, args, query }) => {
            return this.handleOperation({ model, operation, args, query });
          },
        },
      },
    });
  }

  /**
   * Handles individual Prisma operations with audit logging
   */
  private async handleOperation({
    model,
    operation,
    args,
    query,
  }: {
    model: string;
    operation: string;
    args: any;
    query: (args: any) => Promise<any>;
  }) {
    // Skip non-tracked operations or invalid models
    if (!model || !this.isTrackedOperation(operation)) {
      return query(args);
    }

    const store = requestContext.getStore();
    const entity = model;
    const action = operation.toUpperCase();

    // Capture BEFORE state for updates and deletes
    const before = await this.captureBeforeState(model, operation, args);

    // Execute actual Prisma query
    const result = await query(args);

    // Capture AFTER state (bulk ops return { count: N }, so fetch actual records)
    const after = await this.captureAfterState(model, operation, args, result);

    // Store audit log (non-blocking)
    this.saveAuditLog({
      store,
      action,
      entity,
      entityId: (result as any)?.id ?? null,
      before,
      after,
    }).catch((error) => {
      logger.error("[Audit] Failed to enqueue audit log entry — entry lost", { entity, action, error });
    });

    return result;
  }

  /**
   * Checks if operation should be tracked
   */
  private isTrackedOperation(operation: string): boolean {
    return this.trackedOperations.includes(operation);
  }

  /**
   * Captures the state before update/delete operations
   */
  private async captureBeforeState(
    model: string,
    operation: string,
    args: any,
  ): Promise<unknown> {
    try {
      if (operation === "update" || operation === "delete" || operation === "upsert") {
        return await (this.prisma as any)[model].findUnique({
          where: args?.where,
        });
      }

      if (
        operation === "updateMany" ||
        operation === "updateManyAndReturn" ||
        operation === "deleteMany"
      ) {
        return await (this.prisma as any)[model].findMany({
          where: args?.where,
        });
      }

      return null;
    } catch (error) {
      console.error(`Failed to capture before state for ${model}:`, error);
      return null;
    }
  }

  /**
   * Captures the state after bulk operations (updateMany returns { count: N }, not records)
   */
  private async captureAfterState(
    model: string,
    operation: string,
    args: any,
    result: any,
  ): Promise<unknown> {
    if (operation === "updateMany" || operation === "updateManyAndReturn") {
      try {
        return await (this.prisma as any)[model].findMany({
          where: args?.where,
        });
      } catch (error) {
        console.error(`Failed to capture after state for ${model}:`, error);
        return result;
      }
    }
    return result;
  }

  /**
   * Saves audit log entry to MongoDB using repository
   */
  private async saveAuditLog({
    store,
    action,
    entity,
    entityId,
    before,
    after,
  }: {
    store: any;
    action: string;
    entity: string;
    entityId: string | null;
    before: unknown;
    after: unknown;
  }): Promise<void> {
    const payload = {
      userId: store?.user?.id ?? null,
      userEmail: store?.user?.email ?? null, // Changed from 'email'
      role: store?.user?.role ?? null,

      action,
      entity,
      entityId,

      before,
      after,

      ipAddress: store?.ip ?? null,
      userAgent: store?.userAgent ?? null,
      requestPath: store?.path ?? null,
      method: store?.method ?? null,
      deviceInfo: store?.deviceInfo ?? null,
      location: store?.location ?? null,

      // Captured now (the real event time) — the write itself happens later,
      // on the queue worker, and must not be stamped with whenever that runs.
      createdAt: new Date(),
    };

    await auditLogQueueService.enqueue({ storage: ENV.AUDIT_LOG_STORAGE, payload });
  }
}
