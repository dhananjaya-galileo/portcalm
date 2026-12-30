import { Server } from "socket.io";
import { Logger } from "../utils/logger";
import { ENV } from "../config/env";
import { prisma } from "../lib/prisma";

const logger = Logger.getInstance();
let io: Server;

export const initSocket = (httpServer: any) => {
  io = new Server(httpServer, {
    cors: {
      origin: ENV.CORS_ORIGIN || "*",
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    logger.info(`Socket connected: ${socket.id}`);

    /**
     * User joins personal room
     */
    socket.on("join-room", async (userId: string) => {
      if (!userId) return;

      socket.join(userId);
      logger.info(`User ${userId} joined room`);

      // 🔥 Send unread notifications when user connects
      const unreadNotifications = await prisma.notification.findMany({
        where: {
          userId,
          isRead: false,
        },
        orderBy: { createdAt: "desc" },
      });

      if (unreadNotifications.length > 0) {
        socket.emit("pending-notifications", unreadNotifications);
      }
    });

    /**
     * Sidebar stats room join — keyed by role.
     * Frontend sends: { userId, role }
     * The user then receives "sidebar-stats-update" events whenever
     * counts change for their role.
     */
    socket.on(
      "join-sidebar",
      async ({ userId, role }: { userId: string; role: string }) => {
        if (!userId || !role) return;
        const room = `sidebar_role_${role}`;
        socket.join(room);
        logger.info(`User ${userId} joined sidebar room: ${room}`);

        // 🔥 Initial stats push for different roles
        try {
          if (
            role === "GM" ||
            role === "CEO" ||
            role === "COO" ||
            role === "SENIOR_MANAGER_HR"
          ) {
            if (role === "SENIOR_MANAGER_HR") {
              const { SeniorManagerHrService } = await import(
                "../modules/onboarding/services/seniorManagerHr.service"
              );
              const service = new SeniorManagerHrService();
              const stats = await service.getSidebarStats();
              socket.emit("sidebar-stats-update", stats);
            } else {
              const { ExecutiveService } = await import(
                "../modules/onboarding/services/executive.service"
              );
              const service = new ExecutiveService();
              const stats = await service.getSidebarStats(userId, role);
              socket.emit("sidebar-stats-update", stats);
            }
          } else if (
            role === "HR_MANAGER" ||
            role === "HR_OPS" ||
            role === "DIVISION_HEAD" ||
            role === "ONBOARDING_REVIEWER"
          ) {
            const { DivisionHeadApprovalService } = await import(
              "../modules/hris/services/division-head-approval.service"
            );
            const service = new DivisionHeadApprovalService();
            const stats = await service.getSidebarStats();
            socket.emit("sidebar-stats-update", stats);
          } else if (role === "EMPLOYEE") {
            const { PerformanceService } = await import(
              "../modules/hris/services/performance.service"
            );
            const service = new PerformanceService();
            const stats = await service.getEmployeePerformanceStats({
              id: userId,
              role,
            });
            socket.emit("sidebar-stats-update", {
              employeePerformancePending: stats.totalPending || 0,
            });
          } else if (role === "FINANCE_HEAD" || role === "FINANCE_TEAM") {
            const { FinanceHeadDashboardService } = await import(
              "../modules/user/services/financeHeadDashboard.service"
            );
            const service = new FinanceHeadDashboardService();
            const stats = await service.getSidebarStats();
            socket.emit("sidebar-stats-update", stats);
          }
        } catch (err) {
          logger.error(`Initial sidebar stats push failed for ${role}:`, err);
        }
      },
    );

    socket.on("disconnect", () => {
      logger.info(`Socket disconnected: ${socket.id}`);
    });

    /**
     * Onboarding workflow room join (isolated from join-room / probation)
     * Frontend sends: { userId, role, divisionCode? }
     */
    socket.on(
      "join-onboarding",
      ({ userId, role, divisionCode }: { userId: string; role?: string; divisionCode?: string }) => {
        if (!userId) return;

        // Personal onboarding room (prefixed to avoid collision)
        socket.join(`onboarding_${userId}`);

        // Role-based onboarding room
        if (role) {
          socket.join(`onboarding_role_${role}`);
        }

        // Division + role scoped room
        if (role && divisionCode) {
          socket.join(`onboarding_${role}_${divisionCode}`);
        }

        logger.info(`User ${userId} joined onboarding rooms (role: ${role})`);
      },
    );
  });

  logger.info("✅ Socket.io initialized");
  return io;
};

export const getIO = () => {
  if (!io) throw new Error("Socket not initialized");
  return io;
};

/**
 * Broadcast updated sidebar badge counts to every connected user of the
 * given role(s).  Call this from any service after a state change that
 * would affect badge counts (offer accepted, candidate approved, etc.).
 *
 * @param roles  One or more role strings (e.g. "DIVISION_ER", "DIVISION_HEAD")
 * @param stats  Partial badge map — only the keys that changed need to be sent.
 */
export const emitSidebarStatsUpdate = (
  roles: string | string[],
  stats: Record<string, number>,
) => {
  try {
    const io = getIO();
    const roleList = Array.isArray(roles) ? roles : [roles];
    roleList.forEach((role) => {
      const room = `sidebar_role_${role}`;
      io.to(room).emit("sidebar-stats-update", stats);
      logger.info(`[Sidebar] Emitted stats update to ${room}:`, stats);
    });
  } catch (err) {
    // socket may not be initialised in test contexts — swallow silently
    logger.error("[Sidebar] emitSidebarStatsUpdate failed:", err);
  }
};
