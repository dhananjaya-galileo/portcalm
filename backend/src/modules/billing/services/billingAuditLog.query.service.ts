import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ENV } from "../../../config/env";
import billingAuditLogMongoRepository from "../repository/billingAuditLog.repository";
import billingAuditLogPrismaRepository from "../repository/billingAuditLog.prisma.repository";

const billingAuditLogRepository =
  ENV.AUDIT_LOG_STORAGE === "mongo" ? billingAuditLogMongoRepository : billingAuditLogPrismaRepository;

export class BillingAuditLogQueryService {
  async getReportSnapshotRows(id: string, tab: "employee" | "dependents", page: number, limit: number) {
    const snapshot = await billingAuditLogRepository.findSnapshotRowsById(id);
    if (!snapshot) throw new ErrorHandler("Billing audit log not found", 404);

    const rows = tab === "employee" ? snapshot.employeeRows : snapshot.dependentRows;
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const skip = (page - 1) * limit;

    return {
      data: rows.slice(skip, skip + limit),
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async countReportSnapshots(billingReportId: string): Promise<number> {
    return billingAuditLogRepository.countReportSnapshots(billingReportId);
  }
}
