import {
  InductionBookingStatus,
  InductionEmployeeStatus,
  InductionType,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { generateReportTablesExcel } from "../../onboarding/utils/reportTableExcel";
import { PdfTable } from "../../onboarding/utils/reportTablePdf";
import { INDUCTION_CUSTOM_REPORT_COLUMNS } from "../constants/induction.constants";
import { parseDateOnly, toDateKey } from "../utils/workingDays.util";
import { ActorUser } from "./inductionSetup.service";
import { inductionWorkflowService } from "./inductionWorkflow.service";

const BOOKING_STATUS_LABELS: Record<InductionBookingStatus, string> = {
  NOT_BOOKED: "Not booked",
  BOOKING_REQUESTED: "Booking requested",
  PENDING_CONFIRMATION: "Pending confirmation",
  CONFIRMED: "Confirmed",
  REASSIGNED: "Reassigned (awaiting ER acceptance)",
  PENDING_CANCELLATION_APPROVAL: "Pending cancellation approval",
};

export interface StandardReportQuery {
  reportKind?: "STANDARD" | "SUBDIVISION_WISE" | "HRBP_WISE";
  divisionCode?: string;
  subdivisionCode?: string;
  inductionType?: "ALL" | "NEW_JOINER" | "REFRESHER";
  employeeType?: "ALL" | "LOCAL" | "EXPAT";
  employeeStatus?: "ALL" | "NOT_COMPLETED" | "COMPLETED";
  bookingStatus?: string;
  overdueOnly?: boolean;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export class InductionReportService {
  getCustomReportCatalog() {
    return INDUCTION_CUSTOM_REPORT_COLUMNS;
  }

  private async buildFlatRows(actor: ActorUser, filters?: StandardReportQuery) {
    const items = await inductionWorkflowService.listRequests(actor, {
      divisionCode: filters?.divisionCode,
      subdivisionCode: filters?.subdivisionCode,
      inductionType: filters?.inductionType,
      employeeType: filters?.employeeType,
      employeeStatus: filters?.employeeStatus,
      bookingStatus: filters?.bookingStatus,
      overdueOnly: filters?.overdueOnly,
      search: filters?.search,
    });

    const fromDate = filters?.dateFrom ? parseDateOnly(filters.dateFrom) : null;
    const toDate = filters?.dateTo ? parseDateOnly(filters.dateTo) : null;

    const filtered = items.filter((item) => {
      if (!fromDate && !toDate) return true;
      const refDate = parseDateOnly(
        item.completionDate ?? item.dueDate ?? item.createdAt,
      );
      if (fromDate && refDate < fromDate) return false;
      if (toDate && refDate > toDate) return false;
      return true;
    });

    return filtered.map((item) => {
      const emp = item.employee;
      const person = item.employee ?? item.candidate;
      return {
        id: item.id,
        divisionName: item.divisionName,
        subdivisionName: item.subdivisionName,
        hrbpName: item.hrbpName,
        hrbpHeadName: item.hrbpHeadName,
        employeeName: item.employeeName,
        employeeNo: item.employeeNo ?? "—",
        employeeIdCode: item.employeeIdCode ?? "—",
        email: item.email,
        contactNumber: item.contactNumber,
        designation: item.designation,
        department: item.department,
        employmentType: emp?.employmentType ?? "—",
        employmentStatus: emp?.employmentStatus ?? "CANDIDATE",
        joiningDate: item.joiningDate ? toDateKey(new Date(item.joiningDate)) : "—",
        nicOrPassport: item.nicOrPassport || "—",
        localOrExpat: item.localOrExpat,
        nationality: item.nationality || "—",
        inductionTypeLabel:
          item.inductionType === InductionType.NEW_JOINER
            ? "Initial (New Joiner)"
            : "Refresher",
        employeeStatusLabel:
          item.employeeStatus === InductionEmployeeStatus.COMPLETED
            ? "Completed"
            : "Not completed",
        bookingStatusLabel:
          BOOKING_STATUS_LABELS[item.bookingStatus] ?? item.bookingStatus,
        dueDate: toDateKey(new Date(item.dueDate)),
        isOverdue: item.isOverdue ? "Yes" : "No",
        slotDate: item.booking?.slot?.slotDate
          ? toDateKey(new Date(item.booking.slot.slotDate))
          : "—",
        slotTime: item.booking?.slot
          ? `${item.booking.slot.startTime}–${item.booking.slot.endTime}`
          : "—",
        venueName: item.booking?.venueName ?? "—",
        completionDate: item.completionDate
          ? toDateKey(new Date(item.completionDate))
          : "—",
        acknowledgmentStatusLabel: item.acknowledgmentStatus,
        acknowledgedAt: item.acknowledgedAt
          ? toDateKey(new Date(item.acknowledgedAt))
          : "—",
        workLocation: person?.workLocation ?? "—",
      } as Record<string, string>;
    });
  }

  async exportStandardExcel(
    actor: ActorUser,
    query: StandardReportQuery,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const rows = await this.buildFlatRows(actor, query);
    const kind = query.reportKind || "STANDARD";

    const tables: PdfTable[] = [];

    // Standard employee detail sheet (with all required standard report columns)
    tables.push({
      title: "Induction Details",
      columns: [
        { header: "Division", width: 2 },
        { header: "Sub-division", width: 2 },
        { header: "HRBP Name", width: 2 },
        { header: "HRBP Head Name", width: 2 },
        { header: "Employee Name", width: 2.5 },
        { header: "Joining Date", width: 1.6 },
        { header: "NIC or Passport", width: 2 },
        { header: "Local or Expat", width: 1.5 },
        { header: "Induction Type", width: 2 },
        { header: "Status", width: 1.8 },
        { header: "Booking Status", width: 2.2 },
        { header: "Due Date", width: 1.6 },
        { header: "Completion Date", width: 1.6 },
        { header: "Acknowledgment", width: 1.8 },
      ],
      rows: rows.map((r) => [
        r.divisionName,
        r.subdivisionName,
        r.hrbpName,
        r.hrbpHeadName,
        r.employeeName,
        r.joiningDate,
        r.nicOrPassport,
        r.localOrExpat,
        r.inductionTypeLabel,
        r.employeeStatusLabel,
        r.bookingStatusLabel,
        r.dueDate,
        r.completionDate,
        r.acknowledgmentStatusLabel,
      ]),
    });

    if (kind === "SUBDIVISION_WISE" || kind === "STANDARD") {
      const subSummary = new Map<
        string,
        { division: string; subdivision: string; completed: number; notCompleted: number; overdue: number }
      >();
      for (const r of rows) {
        const key = `${r.divisionName}::${r.subdivisionName}`;
        const entry = subSummary.get(key) ?? {
          division: r.divisionName,
          subdivision: r.subdivisionName,
          completed: 0,
          notCompleted: 0,
          overdue: 0,
        };
        if (r.employeeStatusLabel === "Completed") entry.completed += 1;
        else entry.notCompleted += 1;
        if (r.isOverdue === "Yes") entry.overdue += 1;
        subSummary.set(key, entry);
      }

      tables.push({
        title: "Sub-Division Summary",
        columns: [
          { header: "Division", width: 2.2 },
          { header: "Sub-division", width: 2.2 },
          { header: "Completed", width: 1.4 },
          { header: "Not Completed", width: 1.6 },
          { header: "Overdue", width: 1.4 },
        ],
        rows: [...subSummary.values()].map((s) => [
          s.division,
          s.subdivision,
          String(s.completed),
          String(s.notCompleted),
          String(s.overdue),
        ]),
      });
    }

    if (kind === "HRBP_WISE" || kind === "STANDARD") {
      const hrbpSummary = new Map<
        string,
        { hrbp: string; hrbpHead: string; completed: number; notCompleted: number; overdue: number }
      >();
      for (const r of rows) {
        const key = `${r.hrbpName}::${r.hrbpHeadName}`;
        const entry = hrbpSummary.get(key) ?? {
          hrbp: r.hrbpName,
          hrbpHead: r.hrbpHeadName,
          completed: 0,
          notCompleted: 0,
          overdue: 0,
        };
        if (r.employeeStatusLabel === "Completed") entry.completed += 1;
        else entry.notCompleted += 1;
        if (r.isOverdue === "Yes") entry.overdue += 1;
        hrbpSummary.set(key, entry);
      }

      tables.push({
        title: "HRBP Summary",
        columns: [
          { header: "HRBP Name", width: 2.4 },
          { header: "HRBP Head Name", width: 2.4 },
          { header: "Completed", width: 1.4 },
          { header: "Not Completed", width: 1.6 },
          { header: "Overdue", width: 1.4 },
        ],
        rows: [...hrbpSummary.values()].map((h) => [
          h.hrbp,
          h.hrbpHead,
          String(h.completed),
          String(h.notCompleted),
          String(h.overdue),
        ]),
      });
    }

    const buffer = await generateReportTablesExcel(tables);
    const stamp = toDateKey(new Date());
    return {
      buffer,
      filename: `induction-report-${kind.toLowerCase()}-${stamp}.xlsx`,
    };
  }

  async runCustomReport(
    actor: ActorUser,
    payload: {
      columns: string[];
      filters?: StandardReportQuery;
      format?: "json" | "xlsx" | "csv";
      title?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const colMap = new Map(
      INDUCTION_CUSTOM_REPORT_COLUMNS.map((c) => [c.key, c]),
    );
    const selectedCols = payload.columns
      .map((k) => colMap.get(k))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    if (selectedCols.length === 0) {
      throw new ErrorHandler("Please select at least one valid column.", 400);
    }

    const flatRows = await this.buildFlatRows(actor, payload.filters);
    const projectedRows = flatRows.map((r) => {
      const obj: Record<string, string> = {};
      for (const col of selectedCols) {
        obj[col.key] = r[col.key] ?? "";
      }
      return obj;
    });

    if (payload.format === "xlsx") {
      const table: PdfTable = {
        title: (payload.title || "Custom Induction Report").slice(0, 31),
        columns: selectedCols.map((c) => ({ header: c.label, width: 2 })),
        rows: projectedRows.map((r) => selectedCols.map((c) => r[c.key] ?? "")),
      };
      const buffer = await generateReportTablesExcel([table]);
      return {
        format: "xlsx" as const,
        buffer,
        filename: `induction-custom-report-${toDateKey(new Date())}.xlsx`,
      };
    }

    if (payload.format === "csv") {
      const escape = (val: string) => {
        const s = String(val ?? "");
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const headerLine = selectedCols.map((c) => escape(c.label)).join(",");
      const dataLines = projectedRows.map((r) =>
        selectedCols.map((c) => escape(r[c.key] ?? "")).join(","),
      );
      return {
        format: "csv" as const,
        buffer: Buffer.from([headerLine, ...dataLines].join("\n"), "utf8"),
        filename: `induction-custom-report-${toDateKey(new Date())}.csv`,
      };
    }

    const limit = Math.min(100, Math.max(1, Number(payload.limit || 20)));
    const total = projectedRows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(Math.max(1, Number(payload.page || 1)), totalPages);
    const start = (page - 1) * limit;

    return {
      format: "json" as const,
      columns: selectedCols,
      total,
      pagination: { page, limit, total, totalPages },
      rows: projectedRows.slice(start, start + limit),
    };
  }

  async listSavedReports(userId: string) {
    return prisma.inductionSavedReport.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });
  }

  async saveCustomReport(
    userId: string,
    payload: { name: string; config: any },
  ) {
    return prisma.inductionSavedReport.upsert({
      where: { userId_name: { userId, name: payload.name } },
      create: { userId, name: payload.name, config: payload.config },
      update: { config: payload.config },
    });
  }

  async deleteSavedReport(userId: string, id: string) {
    const existing = await prisma.inductionSavedReport.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      throw new ErrorHandler("Saved report not found.", 404);
    }
    return prisma.inductionSavedReport.delete({ where: { id } });
  }
}

export const inductionReportService = new InductionReportService();
