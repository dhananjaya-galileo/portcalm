"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Activity,
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
  X,
  Clock,
  Shield,
  Database,
  CalendarDays,
  Filter,
  Loader2,
  FileText,
  SlidersHorizontal,
  RefreshCw,
  Monitor,
  MapPin,
  LogIn,
  Users,
  CheckCircle2,
  XCircle,
  Receipt,
  Download,
} from "lucide-react";
import {
  getBillingTransactionById,
  listBillingReports,
  listBillingPeriods,
  getSuperAdminDivisionsForFilter,
  getSuperAdminCandidateFilterOptions,
  getBillingSubdivisionName,
  type BillingReport,
  type BillingPeriod,
  type SuperAdminDivision,
} from "@/api/super-admin";
import { exportExcel, exportPDF, columnsFor, type ExportRow } from "@/app/(dashboard)/super-admin/billing-periods/billingExport";
import { formatBillingMonth, formatDateShort } from "@/utils/date-format";
import BillingApprovalSection from "@/components/modules/billing/BillingApprovalSection";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  getAuditLogs,
  getAuditStats,
  getAuditLogById,
  getUserTimeline,
  getLastLogins,
  getLoginHistory,
  getBillingAuditLogs,
  getBillingAuditStats,
  getBillingReportSnapshotRows,
  type AuditLog,
  type AuditLogStats,
  type AuditLogFilters,
  type AuditLogPagination,
  type UserTimeline,
  type ApprovalTransaction,
  type PcecCoverLetterApproval,
  type TransferApproval,
  type PayrollApprovalEntry,
  type PettyCashApprovalEntry,
  type PettyCashAuditLog,
  type EmployeeApprovalTransactionEntry,
  type CandidateApprovalTransactionEntry,
  type LastLoginUser,
  type LoginHistoryEntry,
  type BillingAuditLog,
  type BillingAuditLogStats,
  type BillingAuditLogFilters,
} from "@/api/audit-logs";

// ─── Helpers ────────────────────────────────────────────────────────────────

// Audit Logs / Billing Audit date-range filter — both tabs default to the
// trailing 14-day window on load and clamp the From/To inputs to stay within
// 14 days of each other, so stats + list queries never run unbounded.
const AUDIT_LOG_MAX_RANGE_DAYS = 14;

function toLocalDateInputValue(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDefaultAuditDateRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - AUDIT_LOG_MAX_RANGE_DAYS);
  return { from: toLocalDateInputValue(from), to: toLocalDateInputValue(to) };
}

// Parses a "YYYY-MM-DD" <input type="date"> value into local calendar
// components — `new Date("YYYY-MM-DD")` parses as UTC midnight, which shifts
// a day for anyone behind UTC.
function parseLocalDateInputValue(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function shiftDateInputValue(value: string, days: number): string {
  const d = parseLocalDateInputValue(value);
  d.setDate(d.getDate() + days);
  return toLocalDateInputValue(d);
}

// Keeps the From/To range within AUDIT_LOG_MAX_RANGE_DAYS of each other,
// snapping whichever side wasn't just edited to stay in bounds.
function clampAuditDateRange(from: string, to: string, changed: "from" | "to"): { from: string; to: string } {
  if (!from || !to) return { from, to };

  const diffDays = Math.round(
    (parseLocalDateInputValue(to).getTime() - parseLocalDateInputValue(from).getTime()) / 86400000
  );

  if (diffDays < 0) return changed === "from" ? { from, to: from } : { from: to, to };
  if (diffDays > AUDIT_LOG_MAX_RANGE_DAYS) {
    return changed === "from"
      ? { from, to: shiftDateInputValue(from, AUDIT_LOG_MAX_RANGE_DAYS) }
      : { from: shiftDateInputValue(to, -AUDIT_LOG_MAX_RANGE_DAYS), to };
  }
  return { from, to };
}

function formatDateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

const ACTION_STYLES: Record<string, string> = {
  CREATE: "bg-green-100 text-green-700 border-green-200",
  UPDATE: "bg-blue-100 text-blue-700 border-blue-200",
  DELETE: "bg-red-100 text-red-700 border-red-200",
  UPDATE_SHIFT_TIME: "bg-blue-100 text-blue-700 border-blue-200",
  UPDATE_HR_ASSIGNMENTS: "bg-blue-100 text-blue-700 border-blue-200",
  REPORT_SCHEDULE_CREATED: "bg-green-100 text-green-700 border-green-200",
  REPORT_SCHEDULE_UPDATED: "bg-blue-100 text-blue-700 border-blue-200",
  REPORT_SCHEDULE_DELETED: "bg-red-100 text-red-700 border-red-200",
  REPORT_SCHEDULE_ENABLED: "bg-green-100 text-green-700 border-green-200",
  REPORT_SCHEDULE_DISABLED: "bg-amber-100 text-amber-700 border-amber-200",
  REPORT_SCHEDULE_RECIPIENT_ADDED: "bg-green-100 text-green-700 border-green-200",
  REPORT_SCHEDULE_RECIPIENT_REMOVED: "bg-red-100 text-red-700 border-red-200",
  REPORT_GENERATED: "bg-teal-100 text-teal-700 border-teal-200",
  REPORT_GENERATION_FAILED: "bg-red-100 text-red-700 border-red-200",
};

const METHOD_STYLES: Record<string, string> = {
  POST: "text-green-600",
  PUT: "text-blue-600",
  PATCH: "text-blue-600",
  DELETE: "text-red-600",
  GET: "text-gray-500",
};

// Plain-English description of what happened
function getActionDescription(action: string, entity: string): string {
  const readable = entity.replace(/([A-Z])/g, " $1").trim().toLowerCase();
  switch (action) {
    case "CREATE": return `Added a new ${readable}`;
    case "UPDATE": return `Updated ${readable} details`;
    case "DELETE": return `Removed a ${readable}`;
    case "UPDATE_SHIFT_TIME": return "Updated subdivision shift times";
    case "UPDATE_HR_ASSIGNMENTS": return "Updated subdivision HR assignments";
    case "REPORT_SCHEDULE_CREATED": return "Created a scheduled report";
    case "REPORT_SCHEDULE_UPDATED": return "Updated a scheduled report";
    case "REPORT_SCHEDULE_DELETED": return "Deleted a scheduled report";
    case "REPORT_SCHEDULE_ENABLED": return "Enabled a scheduled report";
    case "REPORT_SCHEDULE_DISABLED": return "Disabled a scheduled report";
    case "REPORT_SCHEDULE_RECIPIENT_ADDED": return "Added a report recipient";
    case "REPORT_SCHEDULE_RECIPIENT_REMOVED": return "Removed a report recipient";
    case "REPORT_GENERATED": return "Generated and delivered a scheduled report";
    case "REPORT_GENERATION_FAILED": return "Failed to generate a scheduled report";
    default: return `${action} on ${readable}`;
  }
}

// Extract a human-readable label from the stored before/after payload
function getSubjectInfo(log: AuditLog): { primary: string; secondary?: string } {
  const data: Record<string, any> = (log.after ?? log.before) as any;

  if (data && typeof data === "object") {
    if (log.entity === "SubDivision" && (data.lobName || data.lobCode)) {
      return {
        primary: data.lobName ?? data.lobCode,
        secondary: data.lobCode && data.lobName ? data.lobCode : undefined,
      };
    }

    if (log.entity === "ReportSchedule" && data.name) {
      return {
        primary: data.name,
        secondary: data.scheduledTime ? `Daily at ${data.scheduledTime}` : undefined,
      };
    }

    if (data.scheduleName) {
      return { primary: data.scheduleName };
    }

    const name =
      data.name ??
      data.fullName ??
      data.nameWithInitials ??
      data.candidateName ??
      data.employeeName ??
      data.title ??
      null;

    const email =
      data.email ??
      data.userEmail ??
      data.emailAddress ??
      null;

    const role = data.role ?? data.userRole ?? null;

    if (name && email) return { primary: name, secondary: email };
    if (name && role) return { primary: name, secondary: role };
    if (name) return { primary: name };
    if (email && role) return { primary: email, secondary: role };
    if (email) return { primary: email };

    // Session / token records — show which user they belong to
    if (log.entity.toLowerCase().includes("session") || log.entity.toLowerCase().includes("token")) {
      if (log.resolvedUser) {
        const name = log.resolvedUser.name ?? log.resolvedUser.email;
        return { primary: name, secondary: log.resolvedUser.email };
      }
      const uid = data.userId ?? data.user_id ?? null;
      if (uid) return { primary: "Session", secondary: `User: ${String(uid).slice(0, 8)}…` };
    }

    // Scan all visible fields for the first meaningful non-UUID string value
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const entries = getVisibleEntries(data);
    for (const [key, value] of entries) {
      if (typeof value === "string" && value.trim().length > 0 && !UUID_RE.test(value)) {
        return { primary: value, secondary: getFieldLabel(key) };
      }
    }
  }

  return { primary: "—" };
}

const ENTITY_COLORS = [
  "bg-purple-100 text-purple-700",
  "bg-teal-100 text-teal-700",
  "bg-orange-100 text-orange-700",
  "bg-indigo-100 text-indigo-700",
  "bg-pink-100 text-pink-700",
  "bg-cyan-100 text-cyan-700",
];

const entityColorMap: Record<string, string> = {};
let entityColorIndex = 0;

function getEntityColor(entity: string) {
  if (!entityColorMap[entity]) {
    entityColorMap[entity] = ENTITY_COLORS[entityColorIndex % ENTITY_COLORS.length];
    entityColorIndex++;
  }
  return entityColorMap[entity];
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  sub?: string;
  color: string;
}) {
  return (
    <div className="bg-white rounded-xl shadow p-5 flex items-center gap-4">
      <div className={`p-3 ${color} rounded-lg flex-shrink-0`}>
        <Icon size={22} className="text-white" />
      </div>
      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function ActionBadge({ action }: { action: string }) {
  const style = ACTION_STYLES[action] ?? "bg-gray-100 text-gray-600 border-gray-200";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style}`}
    >
      {action}
    </span>
  );
}

// ─── Human-readable field helpers ───────────────────────────────────────────

const HIDDEN_FIELDS = new Set([
  "id", "tokenHash", "passwordHash", "password", "token",
  "refreshToken", "accessToken", "secret", "__v",
  "createdAt", "updatedAt", "deletedAt",
  "profilePhotoUrl",
]);

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  fullName: "Full Name",
  nameWithInitials: "Name with Initials",
  email: "Email",
  role: "Role",
  isActive: "Active",
  isDeleted: "Deleted",
  isExpat: "Is Expat",
  contactNumber: "Contact Number",
  designation: "Designation",
  employmentType: "Employment Type",
  nationality: "Nationality",
  positionAppliedFor: "Position",
  divisionCode: "Division",
  subdivisionCode: "Sub Division",
  lobName: "Sub Division Name",
  lobCode: "LOB Code",
  shiftTime: "Shift Times",
  hrbp: "HRBP",
  hrbpHead: "HRBP Head",
  divisionHead: "Division Head",
  divisionEr: "Division ER",
  commencementDate: "Commencement Date",
  expiresAt: "Expires At",
  used: "Used",
  entryType: "Entry Type",
  status: "Status",
  employeeNo: "Employee No.",
  lastLoginAt: "Last Login",
  revokedAt: "Revoked At",
  priority: "Priority",
  type: "Type",
  message: "Message",
  title: "Title",
  isRead: "Read",
  remarks: "Remarks",
  rating: "Rating",
  reviewPeriod: "Review Period",
  reportKeys: "Reports",
  recipients: "Recipients",
  scheduledTime: "Scheduled Time",
  scheduledDay: "Scheduled Day",
  nextRunAt: "Next Run At",
  lastRunAt: "Last Run At",
  frequency: "Frequency",
  timezone: "Timezone",
  cronExpression: "Cron Expression",
  scheduleName: "Schedule Name",
  rowCount: "Rows Exported",
  deliveryMode: "Delivery Mode",
  filters: "Filters",
};

function getFieldLabel(key: string): string {
  return (
    FIELD_LABELS[key] ??
    key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())
  );
}

function formatShiftTimeValue(value: unknown): string {
  if (!Array.isArray(value) || value.length === 0) return "—";
  return value.map((shift) => String(shift)).join(", ");
}

function formatReportKeyLabel(key: string): string {
  return key.replace(/_/g, " ");
}

function formatDeliveryStatus(status: string): string {
  switch (status) {
    case "SUCCESS":
    case "SENT":
      return "Sent";
    case "QUEUED":
      return "Queued";
    case "FAILED":
      return "Failed";
    case "PARTIAL":
      return "Partial";
    case "PENDING":
      return "Pending";
    default:
      return status;
  }
}

function formatFieldValue(key: string, value: any): string {
  if (key === "shiftTime") return formatShiftTimeValue(value);
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "frequency" && typeof value === "string") {
    return value.charAt(0) + value.slice(1).toLowerCase();
  }
  if (key === "reportKeys" && Array.isArray(value)) {
    return value.map((item) => formatReportKeyLabel(String(item))).join(", ");
  }
  if (key === "recipients" && Array.isArray(value)) {
    return value.join(", ");
  }
  if (key === "filters" && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== null && v !== undefined && v !== "",
    );
    return entries.length > 0
      ? entries.map(([k, v]) => `${getFieldLabel(k)}: ${String(v)}`).join(", ")
      : "None";
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return new Date(value).toLocaleString("en-US", {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  }
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        typeof item === "object" && item !== null
          ? JSON.stringify(item)
          : String(item),
      )
      .join(", ");
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function shouldHide(key: string, value: any): boolean {
  if (HIDDEN_FIELDS.has(key)) return true;
  if (key === "runs") return true;
  if (key === "createdBy" || key === "updatedBy") return true;
  // Hide UUID foreign-key fields (ends with Id, value is a UUID string)
  if (key !== "id" && key.endsWith("Id") && typeof value === "string" && value.length === 36) return true;
  return false;
}

function getVisibleEntries(obj: Record<string, any> | null | undefined) {
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj).filter(([k, v]) => !shouldHide(k, v));
}

// Shows a clean list of a record's fields
function RecordFields({
  data,
  emptyMessage,
  highlight,
}: {
  data: Record<string, any> | null | undefined;
  emptyMessage: string;
  highlight?: "green" | "red";
}) {
  const entries = getVisibleEntries(data);
  if (entries.length === 0)
    return <p className="text-sm text-gray-400 italic">{emptyMessage}</p>;

  return (
    <div className="space-y-1.5">
      {entries.map(([key, value]) => (
        <div key={key} className="flex items-start gap-2 text-sm">
          <span className="text-gray-500 min-w-[130px] flex-shrink-0 text-xs pt-0.5">
            {getFieldLabel(key)}
          </span>
          <span
            className={`font-medium break-all ${highlight === "green"
                ? "text-green-700"
                : highlight === "red"
                  ? "text-red-700"
                  : "text-gray-800"
              }`}
          >
            {formatFieldValue(key, value)}
          </span>
        </div>
      ))}
    </div>
  );
}

// Shows what changed between before and after (UPDATE action)
function ChangesView({
  before,
  after,
}: {
  before: Record<string, any> | null | undefined;
  after: Record<string, any> | null | undefined;
}) {
  const allKeys = new Set([
    ...Object.keys(before ?? {}),
    ...Object.keys(after ?? {}),
  ]);

  const changes = Array.from(allKeys).filter((key) => {
    if (shouldHide(key, after?.[key])) return false;
    return JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]);
  });

  if (changes.length === 0)
    return (
      <p className="text-sm text-gray-400 italic">No visible changes detected.</p>
    );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="bg-gray-50">
            <th className="text-left px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider w-1/4">
              Field
            </th>
            <th className="text-left px-3 py-2 text-xs font-semibold text-red-500 uppercase tracking-wider w-[37.5%]">
              Before
            </th>
            <th className="text-left px-3 py-2 text-xs font-semibold text-green-600 uppercase tracking-wider w-[37.5%]">
              After
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {changes.map((key) => (
            <tr key={key} className="hover:bg-gray-50">
              <td className="px-3 py-2.5 text-gray-600 font-medium text-xs">
                {getFieldLabel(key)}
              </td>
              <td className="px-3 py-2.5 text-red-600 break-all">
                {formatFieldValue(key, before?.[key])}
              </td>
              <td className="px-3 py-2.5 text-green-700 font-medium break-all">
                {formatFieldValue(key, after?.[key])}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SUBDIVISION_DETAIL_ACTIONS = new Set([
  "UPDATE_SHIFT_TIME",
  "UPDATE_HR_ASSIGNMENTS",
]);

function ReportScheduleRunsList({
  runs,
}: {
  runs: Array<Record<string, any>> | null | undefined;
}) {
  if (!runs || runs.length === 0) {
    return <p className="text-sm text-gray-400 italic">No delivery runs recorded.</p>;
  }

  return (
    <div className="space-y-2">
      {runs.map((run) => {
        const details = Array.isArray(run.deliveryDetails) ? run.deliveryDetails : [];
        return (
          <div
            key={run.id ?? `${run.ranAt}-${run.status}`}
            className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-gray-800">
                  {run.ranAt ? formatDateTime(run.ranAt) : "—"}
                </p>
                {run.rowCount != null && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {run.rowCount.toLocaleString()} rows exported
                  </p>
                )}
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-700">
                {formatDeliveryStatus(String(run.status ?? "PENDING"))}
              </span>
            </div>
            {details.length > 0 && (
              <div className="mt-2 pt-2 border-t border-gray-200 space-y-1">
                {details.map((detail: Record<string, any>) => (
                  <div
                    key={`${run.id}-${detail.email}`}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-gray-700 truncate">{detail.email}</span>
                    <span className="text-gray-500 shrink-0">
                      {formatDeliveryStatus(String(detail.status ?? "PENDING"))}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {run.error && (
              <p className="text-xs text-red-600 mt-2">{String(run.error)}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ReportScheduleAuditDetail({ log }: { log: AuditLog }) {
  const after = log.after as Record<string, any> | null | undefined;
  const before = log.before as Record<string, any> | null | undefined;
  const data = after ?? before;

  if (log.action === "REPORT_GENERATED" || log.action === "REPORT_GENERATION_FAILED") {
    const recipients = Array.isArray(after?.recipients) ? after.recipients : [];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
            <p className="text-[10px] font-semibold text-gray-400 uppercase">Schedule</p>
            <p className="text-sm font-medium text-gray-800 mt-1">{after?.scheduleName ?? "—"}</p>
          </div>
          <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
            <p className="text-[10px] font-semibold text-gray-400 uppercase">Rows Exported</p>
            <p className="text-sm font-medium text-gray-800 mt-1">
              {after?.rowCount != null ? after.rowCount.toLocaleString() : "—"}
            </p>
          </div>
        </div>
        {Array.isArray(after?.reportKeys) && after.reportKeys.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Reports</p>
            <div className="flex flex-wrap gap-1.5">
              {after.reportKeys.map((key: string) => (
                <span
                  key={key}
                  className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100"
                >
                  {formatReportKeyLabel(key)}
                </span>
              ))}
            </div>
          </div>
        )}
        {recipients.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Recipients</p>
            <div className="space-y-1.5">
              {recipients.map((recipient: Record<string, any>) => (
                <div
                  key={recipient.email}
                  className="flex items-center justify-between gap-2 text-sm rounded-lg border border-gray-100 px-3 py-2"
                >
                  <span className="text-gray-800">{recipient.email}</span>
                  <span className="text-xs text-gray-500">
                    {formatDeliveryStatus(String(recipient.status ?? "PENDING"))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {after?.error && (
          <p className="text-sm text-red-600">{String(after.error)}</p>
        )}
      </div>
    );
  }

  if (
    log.action === "REPORT_SCHEDULE_RECIPIENT_ADDED" ||
    log.action === "REPORT_SCHEDULE_RECIPIENT_REMOVED"
  ) {
    return (
      <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm">
        <span className="text-gray-500">Email: </span>
        <span className="font-medium text-gray-800">{data?.email ?? "—"}</span>
      </div>
    );
  }

  const isUpdate =
    log.action === "UPDATE" ||
    log.action === "REPORT_SCHEDULE_UPDATED" ||
    log.action === "REPORT_SCHEDULE_ENABLED" ||
    log.action === "REPORT_SCHEDULE_DISABLED";

  const runs = (after?.runs ?? before?.runs) as Array<Record<string, any>> | undefined;

  return (
    <div className="space-y-4">
      {data?.name && (
        <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 px-4 py-3">
          <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
            Schedule
          </p>
          <p className="text-sm font-medium text-gray-900">{data.name}</p>
        </div>
      )}

      {isUpdate ? (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            What Changed
          </p>
          <ChangesView before={before} after={after} />
        </div>
      ) : (
        <RecordFields
          data={data}
          emptyMessage="No schedule details available."
          highlight={log.action.includes("DELETED") ? "red" : "green"}
        />
      )}

      {runs && runs.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            Recent Delivery Runs
          </p>
          <ReportScheduleRunsList runs={runs} />
        </div>
      )}
    </div>
  );
}

// Main action-aware data view replacing raw JsonViewer
function DataView({ log }: { log: AuditLog }) {
  if (
    log.entity === "ReportSchedule" ||
    log.action.startsWith("REPORT_SCHEDULE") ||
    log.action.startsWith("REPORT_GENERATION")
  ) {
    return <ReportScheduleAuditDetail log={log} />;
  }

  if (
    log.action === "UPDATE" ||
    log.action === "UPDATE_SHIFT_TIME" ||
    log.action === "UPDATE_HR_ASSIGNMENTS"
  ) {
    const before = log.before as Record<string, any> | null | undefined;
    const after = log.after as Record<string, any> | null | undefined;

    return (
      <div>
        {SUBDIVISION_DETAIL_ACTIONS.has(log.action) &&
          (before?.lobName || after?.lobName) && (
            <div className="mb-4 rounded-lg border border-indigo-100 bg-indigo-50/50 px-4 py-3">
              <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
                Sub Division
              </p>
              <p className="text-sm font-medium text-gray-900">
                {after?.lobName ?? before?.lobName}
              </p>
              {(after?.lobCode ?? before?.lobCode) && (
                <p className="text-xs text-gray-500 mt-0.5">
                  {after?.lobCode ?? before?.lobCode}
                </p>
              )}
            </div>
          )}
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
          What Changed
        </p>
        <ChangesView before={before} after={after} />
      </div>
    );
  }

  if (log.action === "CREATE") {
    return (
      <div>
        <p className="text-xs font-semibold text-green-600 uppercase tracking-wider mb-3">
          Record Created
        </p>
        <RecordFields
          data={log.after as any}
          emptyMessage="No details available."
          highlight="green"
        />
      </div>
    );
  }

  if (log.action === "DELETE") {
    return (
      <div>
        <p className="text-xs font-semibold text-red-500 uppercase tracking-wider mb-3">
          Record Deleted
        </p>
        <RecordFields
          data={log.before as any}
          emptyMessage="No details available."
          highlight="red"
        />
      </div>
    );
  }

  // Fallback for unknown actions
  return (
    <RecordFields
      data={(log.after ?? log.before) as any}
      emptyMessage="No details available."
    />
  );
}

// ─── Report Snapshot Panel (REPORT_SNAPSHOT) ─────────────────────────────────
// Replays the full report exactly as it looked when "Generate Reports" was
// clicked (client info, employee/dependent tables) with Export Excel/PDF. NIC/
// passport values aren't stored in the audit log — they're resolved on demand
// per row via GET /billing/transactions/:id (BillingSnapshotRow.transactionId).

interface BillingSnapshotRow {
  transactionId: string;
  no: number;
  epf: string;
  name: string;
  doj?: string;
  leIssuedDate?: string;
  expatOrLocal?: string;
  remark?: string;
  visaDuration?: string;
}

const REPORT_TITLE_LABELS: Record<string, string> = {
  LEP: "VISA FEE FOR",
  RVP: "VISA FEE FOR",
  ONB: "ONBOARDING FEE FOR",
  HRM: "HUMAN RESOURCE MANAGEMENT FEE FOR",
};

// Resolves NIC/passport for `rows`, skipping any transactionId already present
// in `known` — so paging through a snapshot doesn't re-fetch rows already resolved.
async function resolveNicPassportMap(
  rows: BillingSnapshotRow[],
  known: Record<string, string> = {},
): Promise<Record<string, string>> {
  const ids = Array.from(
    new Set(rows.map((r) => r.transactionId).filter((id) => id && !(id in known))),
  );
  if (ids.length === 0) return known;
  const results = await Promise.all(ids.map((id) => getBillingTransactionById(id)));
  const map: Record<string, string> = { ...known };
  results.forEach((tx, i) => {
    if (!tx) return;
    const id = ids[i];
    if (tx.dependentVisaImmigrationId) {
      const visas = tx.candidate?.visaImmigration ?? tx.employee?.visaImmigration ?? [];
      map[id] = visas.find((v) => v.id === tx.dependentVisaImmigrationId)?.passportNumber ?? "";
    } else {
      map[id] = tx.candidate?.nicOrPassport ?? tx.employee?.nicOrPassport ?? "";
    }
  });
  return map;
}

function ReportSnapshotDetail({ log }: { log: BillingAuditLog }) {
  const after = log.after as {
    clientInfo?: { companyName: string; productCode: string };
    period?: { billingMonth: string; startDate: string; endDate: string };
    totalAmount?: number;
    employeeRows?: BillingSnapshotRow[];
    dependentRows?: BillingSnapshotRow[];
  } | null;

  const employeeRows = after?.employeeRows ?? [];
  const dependentRows = after?.dependentRows ?? [];
  const category = log.billingCategory ?? "RVP";

  const [tab, setTab] = useState<"employee" | "dependents">("employee");
  const [nicMap, setNicMap] = useState<Record<string, string>>({});
  const [resolving, setResolving] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [liveReport, setLiveReport] = useState<BillingReport | null>(null);
  const [rowPage, setRowPage] = useState(1);
  const [pageRows, setPageRows] = useState<BillingSnapshotRow[]>([]);
  const [rowsPagination, setRowsPagination] = useState<{ page: number; totalPages: number; total: number } | null>(null);
  const [rowsLoading, setRowsLoading] = useState(false);
  const ROWS_PER_PAGE = 15;

  // Resolve NIC/passport only for the rows on the currently visible page —
  // fetching it for the whole snapshot up front would defeat the point of
  // paginating the row list. The full set is resolved lazily at export time.
  useEffect(() => {
    if (pageRows.length === 0) return;
    setResolving(true);
    resolveNicPassportMap(pageRows, nicMap)
      .then(setNicMap)
      .finally(() => setResolving(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageRows]);

  // Rows for the currently viewed tab/page are fetched from the backend rather
  // than sliced client-side, so a single snapshot's employee/dependent list can
  // grow without shipping the whole array to the browser up front.
  useEffect(() => {
    let cancelled = false;
    setRowsLoading(true);
    getBillingReportSnapshotRows(log._id, { tab, page: rowPage, limit: ROWS_PER_PAGE })
      .then((res) => {
        if (cancelled) return;
        setPageRows((res?.data as BillingSnapshotRow[]) ?? []);
        setRowsPagination(res?.pagination ?? null);
      })
      .finally(() => {
        if (!cancelled) setRowsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [log._id, tab, rowPage]);

  // Approval status/signatures aren't frozen into the snapshot — resolve the live
  // BillingReport (keyed by entityId) so approvals taken after generation still show up.
  useEffect(() => {
    if (!log.entityId) return;
    listBillingReports({
      billingPeriodId: log.billingPeriodId ?? undefined,
      divisionCode: log.divisionCode ?? undefined,
      subdivisionCode: log.subdivisionCode ?? undefined,
      billingCategory: log.billingCategory ?? undefined,
    })
      .then((res) => setLiveReport(res.data.find((r) => r.id === log.entityId) ?? null))
      .catch(() => setLiveReport(null));
  }, [log.entityId, log.billingPeriodId, log.divisionCode, log.subdivisionCode, log.billingCategory]);

  if (!after) return <p className="text-sm text-gray-400 italic">No report snapshot available.</p>;

  const toExportRows = (rows: BillingSnapshotRow[], map: Record<string, string>): ExportRow[] =>
    rows.map((r) => ({
      no: r.no,
      epf: r.epf,
      name: r.name,
      nicOrPassport: map[r.transactionId] ?? "",
      doj: r.doj,
      leIssuedDate: r.leIssuedDate,
      expatOrLocal: r.expatOrLocal,
      remark: r.remark,
      visaDuration: r.visaDuration,
    }));

  const handleExport = async (type: "excel" | "pdf") => {
    if (!after.period) return;
    const setBusy = type === "excel" ? setExportingExcel : setExportingPDF;
    setBusy(true);
    try {
      // Export needs every row's NIC/passport regardless of which page is on
      // screen — resolve whatever hasn't been fetched yet for the visible page.
      const fullNicMap = await resolveNicPassportMap([...employeeRows, ...dependentRows], nicMap);
      setNicMap(fullNicMap);
      const params = {
        category: category as "HRM" | "LEP" | "RVP" | "ONB",
        billingMonth: after.period.billingMonth,
        endDate: after.period.endDate,
        clientName: after.clientInfo?.companyName ?? log.divisionCode ?? "",
        clientCode: after.clientInfo?.productCode ?? log.divisionCode ?? "",
        clientDivision: log.subdivisionCode ?? "",
        date: formatDateShort(after.period.endDate),
        rows: toExportRows(employeeRows, fullNicMap),
        dependentRows: toExportRows(dependentRows, fullNicMap),
        lobName: await getBillingSubdivisionName(log.divisionCode ?? "", log.subdivisionCode ?? ""),
      };
      if (type === "excel") exportExcel(params); else exportPDF(params);
    } finally {
      setBusy(false);
    }
  };

  const columns = columnsFor(category);
  const totalRowPages = rowsPagination?.totalPages ?? 1;

  return (
    <div className="border border-gray-200 rounded-xl bg-white overflow-hidden text-sm">
      <div className="flex items-start justify-between gap-4 px-4 pt-4 pb-3 border-b border-gray-100">
        <div className="text-xs text-gray-600 space-y-0.5">
          <p><span className="font-semibold text-gray-700">Client Name:</span> {after.clientInfo?.companyName ?? "—"}</p>
          <p><span className="font-semibold text-gray-700">Client Code:</span> {after.clientInfo?.productCode ?? "—"}</p>
          <p><span className="font-semibold text-gray-700">Client Division:</span> {log.subdivisionCode ?? "—"}</p>
          <p><span className="font-semibold text-gray-700">Date:</span> {after.period ? formatDateShort(after.period.endDate) : "—"}</p>
          {after.period && (
            <p>
              <span className="font-semibold text-gray-700">Billing Period:</span>{" "}
              {formatBillingMonth(after.period.billingMonth)} · {formatDateShort(after.period.startDate)} – {formatDateShort(after.period.endDate)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => handleExport("excel")}
            disabled={exportingExcel || resolving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold transition-colors shadow-sm disabled:opacity-60"
          >
            <Download size={13} /> {exportingExcel ? "Exporting..." : "Export Excel"}
          </button>
          <button
            onClick={() => handleExport("pdf")}
            disabled={exportingPDF || resolving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-xs font-semibold transition-colors shadow-sm disabled:opacity-60"
          >
            <Download size={13} /> {exportingPDF ? "Exporting..." : "Export PDF"}
          </button>
        </div>
      </div>

      <div className="bg-[#1e3a5f] text-white text-center py-2.5 px-4">
        <p className="font-bold text-xs tracking-wide uppercase">
          {(REPORT_TITLE_LABELS[category] ?? `${category} FOR`)} {after.period ? formatBillingMonth(after.period.billingMonth) : ""}
        </p>
      </div>

      {category === "LEP" && (
        <div className="px-4 py-2 border-b border-gray-100 bg-blue-50">
          <p className="text-xs font-semibold text-blue-800 uppercase tracking-wide">Landing Endorsement Issued</p>
        </div>
      )}
      {category === "RVP" && (
        <div className="px-4 py-2 border-b border-gray-100 bg-blue-50">
          <p className="text-xs font-semibold text-blue-800 uppercase tracking-wide">Resident Visa Stamped</p>
        </div>
      )}

      {dependentRows.length > 0 && (
        <div className="flex items-center gap-1 px-4 pt-3 border-b border-gray-100">
          {([
            ["employee", `Employee (${employeeRows.length})`],
            ["dependents", `Dependents (${dependentRows.length})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => {
                setTab(key);
                setRowPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${tab === key ? "border-blue-600 text-blue-700 bg-blue-50/60" : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#1e3a5f] text-white">
              {columns.map((c) => (
                <th key={c.key} className="px-3 py-2.5 text-left font-semibold">{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowsLoading ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-6 text-center text-gray-400">
                  <Loader2 size={16} className="inline animate-spin" />
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-6 text-center text-gray-400 italic">
                  No rows in this snapshot.
                </td>
              </tr>
            ) : (
              pageRows.map((r) => (
                <tr key={r.transactionId} className="border-t border-gray-100">
                  {columns.map((c) => (
                    <td key={c.key} className="px-3 py-2 text-gray-700">
                      {c.key === "nicOrPassport"
                        ? (resolving ? "…" : (nicMap[r.transactionId] || "—"))
                        : String((r as any)[c.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalRowPages > 1 && (
        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between">
          <p className="text-xs text-gray-500">
            Page {rowPage} of {totalRowPages} &nbsp;·&nbsp; {rowsPagination?.total ?? 0} rows
          </p>
          <div className="flex gap-2">
            <button
              disabled={rowPage <= 1}
              onClick={() => setRowPage((p) => p - 1)}
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              disabled={rowPage >= totalRowPages}
              onClick={() => setRowPage((p) => p + 1)}
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      <BillingApprovalSection report={liveReport} currentUser={null} />
    </div>
  );
}

// ─── Billing Audit Detail Panel ──────────────────────────────────────────────

function BillingAuditDetail({ log }: { log: BillingAuditLog }) {
  if (log.action === "REPORT_SNAPSHOT") {
    return <ReportSnapshotDetail log={log} />;
  }

  const after = log.after as any;
  const before = log.before as any;

  const fmtDate = (v: string | null | undefined) =>
    v ? new Date(v).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : null;

  const categoryBadge = (cat: string, i?: number) => (
    <span key={i ?? cat} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">
      {cat}
    </span>
  );

  // ── ENGINE_ENTITY_BILLED ────────────────────────────────────────────────────
  if (log.action === "ENGINE_ENTITY_BILLED" && after) {
    const categories: string[] = Array.isArray(after.categories) ? after.categories : [];
    const bd = after.billingDates ?? {};
    return (
      <div className="space-y-4">
        {/* Entity info */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">Name</p>
            <p className="text-sm font-medium text-gray-800">{after.fullName ?? "—"}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">Email</p>
            <p className="text-sm text-gray-700 break-all">{after.email ?? "—"}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">NIC / Passport</p>
            <p className="text-sm text-gray-700">{after.nicOrPassport ?? "—"}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">Division</p>
            <p className="text-sm text-gray-700">{after.divisionCode ?? "—"}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">Sub Division</p>
            <p className="text-sm text-gray-700">{log.subdivisionCode ?? after.subdivisionCode ?? "—"}</p>
          </div>
        </div>

        {/* Categories */}
        {categories.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Billing Categories</p>
            <div className="flex flex-wrap gap-2">{categories.map((c, i) => categoryBadge(c, i))}</div>
          </div>
        )}

        {/* Billing Dates */}
        <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
          <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-3">Billing Dates</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-6 text-sm">
            {fmtDate(bd.commencementDate) && (
              <div className="flex justify-between">
                <span className="text-gray-500">Commencement Date</span>
                <span className="font-medium text-gray-800">{fmtDate(bd.commencementDate)}</span>
              </div>
            )}
            {fmtDate(bd.healthCheckAppointment) && (
              <div className="flex justify-between">
                <span className="text-gray-500">Health Check</span>
                <span className="font-medium text-gray-800">{fmtDate(bd.healthCheckAppointment)}</span>
              </div>
            )}
            {Array.isArray(bd.leIssuedDates) && bd.leIssuedDates.filter((x: any) => x.date).map((x: any, i: number) => (
              <div key={i} className="flex justify-between">
                <span className="text-gray-500">LE Issued ({x.relation})</span>
                <span className="font-medium text-gray-800">{fmtDate(x.date)}</span>
              </div>
            ))}
            {Array.isArray(bd.rvIssuedDates) && bd.rvIssuedDates.filter((x: any) => x.date).map((x: any, i: number) => (
              <div key={i} className="flex justify-between">
                <span className="text-gray-500">RV Issued ({x.relation})</span>
                <span className="font-medium text-gray-800">{fmtDate(x.date)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── TRANSACTION events ──────────────────────────────────────────────────────
  if (["TRANSACTION_CREATED", "TRANSACTION_UPDATED", "TRANSACTION_DELETED"].includes(log.action)) {
    const data = after ?? before;
    const showDiff = log.action === "TRANSACTION_UPDATED" && before && after;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Category", value: data?.billingCategory ? categoryBadge(data.billingCategory) : null },
            { label: "Amount", value: data?.amount != null ? <span className="font-semibold text-gray-800">USD {Number(data.amount).toFixed(2)}</span> : null },
            { label: "Division", value: data?.divisionCode },
            { label: "Billing Month", value: data?.billingMonth ?? data?.billingPeriodId?.slice(0, 7) },
          ].map(({ label, value }) => (
            <div key={label} className="bg-white rounded-lg border border-gray-100 px-4 py-3">
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">{label}</p>
              <div className="text-sm text-gray-700">{value ?? "—"}</div>
            </div>
          ))}
        </div>
        {showDiff && (
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Changes</p>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <span className="font-semibold text-gray-500">Field</span>
              <span className="font-semibold text-red-400">Before</span>
              <span className="font-semibold text-green-600">After</span>
              {["billingCategory", "amount", "divisionCode"].filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map(k => (
                <>
                  <span key={`${k}-label`} className="text-gray-600">{k}</span>
                  <span key={`${k}-before`} className="text-red-500 line-through">{String(before[k] ?? "—")}</span>
                  <span key={`${k}-after`} className="text-green-700 font-medium">{String(after[k] ?? "—")}</span>
                </>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── GENERATE_REPORTS ───────────────────────────────────────────────────────
  if (log.action === "GENERATE_REPORTS" && after) {
    const reports: Array<{ divisionCode: string; subdivisionCodes?: string[]; billingCategory: string; status: "created" | "updated"; totalAmount: number; employeeCount: number }> =
      Array.isArray(after.reports) ? after.reports : [];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Reports Created</span>
            <p className="text-sm font-semibold text-green-700 mt-1">{after.reportsCreated ?? 0}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Reports Updated</span>
            <p className="text-sm font-semibold text-blue-700 mt-1">{after.reportsUpdated ?? 0}</p>
          </div>
        </div>
        {reports.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide px-4 pt-3 pb-2">Reports Breakdown</p>
            <table className="w-full text-xs">
              <thead className="bg-gray-50 border-y border-gray-100">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold text-gray-500 uppercase tracking-wide">Division</th>
                  <th className="px-4 py-2 text-left font-semibold text-gray-500 uppercase tracking-wide">Sub Divisions</th>
                  <th className="px-4 py-2 text-left font-semibold text-gray-500 uppercase tracking-wide">Category</th>
                  <th className="px-4 py-2 text-left font-semibold text-gray-500 uppercase tracking-wide">Employees</th>
                  <th className="px-4 py-2 text-left font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {reports.map((r, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-4 py-2 font-medium text-gray-700">{r.divisionCode}</td>
                    <td className="px-4 py-2">
                      {(r.subdivisionCodes?.length ?? 0) > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {(r.subdivisionCodes ?? []).map((s: string) => (
                            <span key={s} className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">{s}</span>
                          ))}
                        </div>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                        {r.billingCategory}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-gray-600">{r.employeeCount}</td>
                    <td className="px-4 py-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${r.status === "created" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // ── ENGINE_RUN / ENGINE_GENERATE_BY_DATE ───────────────────────────────────
  if (after) {
    const rows: { label: string; value: any }[] = [
      { label: "Billing Month", value: after.billingMonth },
      { label: "Transactions Created", value: after.transactionsCreated },
      { label: "Transactions Skipped", value: after.transactionsSkipped },
      { label: "Error Count", value: after.errorCount },
      { label: "Start Date", value: fmtDate(after.startDate) },
      { label: "End Date", value: fmtDate(after.endDate) },
    ].filter(r => r.value != null);
    if (rows.length === 0) return null;
    return (
      <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-y-3 gap-x-6 text-sm">
          {rows.map(({ label, value }) => (
            <div key={label} className="flex flex-col gap-0.5">
              <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">{label}</span>
              <span className="font-medium text-gray-800">{String(value)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

// ─── Detail Modal ────────────────────────────────────────────────────────────

function DetailModal({
  logId,
  onClose,
}: {
  logId: string;
  onClose: () => void;
}) {
  const [log, setLog] = useState<AuditLog | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAuditLogById(logId)
      .then((data) => setLog(data))
      .finally(() => setLoading(false));
  }, [logId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <FileText size={18} className="text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Audit Log Detail</h2>
              {log ? (
                <div className="mt-0.5 space-y-0.5">
                  <p className="text-xs text-gray-500">
                    <span className="font-semibold text-gray-700">{log.action}</span>
                    {" · "}
                    <span className="font-semibold text-gray-700">{log.entity}</span>
                    {" · "}
                    <span>{formatDateTime(log.createdAt)}</span>
                  </p>
                  {log.userEmail && (
                    <p className="text-xs text-gray-400 flex items-center gap-1">
                      <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                      <span>By: <span className="font-medium text-gray-600">{log.userEmail}</span></span>
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-gray-400 font-mono">#{logId.slice(0, 8)}…</p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-5">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={28} className="animate-spin text-blue-500" />
            </div>
          ) : !log ? (
            <p className="text-center text-gray-500 py-10">Failed to load log details.</p>
          ) : (
            <div className="space-y-5">
              {/* Meta row */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Action & Entity
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <ActionBadge action={log.action} />
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getEntityColor(log.entity)}`}>
                      {log.entity}
                    </span>
                  </div>
                  {(() => {
                    const { primary, secondary } = getSubjectInfo(log);
                    return (
                      <div className="mt-1">
                        <p className="text-sm font-medium text-gray-700">{primary}</p>
                        {secondary && <p className="text-xs text-gray-400">{secondary}</p>}
                      </div>
                    );
                  })()}
                </div>

                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Performed By
                  </p>
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {log.userEmail ?? "—"}
                  </p>
                  {log.role && (
                    <span className="inline-flex text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full">
                      {log.role}
                    </span>
                  )}
                </div>
              </div>

              {/* Candidate resolved from ApprovalTransaction.formId */}
              {log.resolvedCandidate && (
                <div className="bg-blue-50 rounded-xl p-4 flex items-start gap-3">
                  <div className="mt-0.5 p-1.5 bg-blue-100 rounded-lg">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-600"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-blue-500 uppercase tracking-wider mb-1">Candidate Approved</p>
                    <p className="text-sm font-semibold text-gray-800">{log.resolvedCandidate.name}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full">{log.resolvedCandidate.type}</span>
                      <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">{log.resolvedCandidate.status}</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Request
                  </p>
                  <p className="text-xs font-mono text-gray-700">
                    <span className={`font-bold ${METHOD_STYLES[log.method ?? ""] ?? "text-gray-600"}`}>
                      {log.method}
                    </span>{" "}
                    {log.requestPath}
                  </p>
                  <p className="text-xs text-gray-400">{log.ipAddress}</p>
                </div>

                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Timestamp
                  </p>
                  <p className="text-sm text-gray-700">{formatDateTime(log.createdAt)}</p>
                  <p className="text-xs text-gray-400">{formatRelativeTime(log.createdAt)}</p>
                </div>
              </div>

              {/* Device & Location */}
              {(log.deviceInfo || log.location) && (
                <div className="grid grid-cols-2 gap-4">
                  {log.deviceInfo && (
                    <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Monitor size={13} className="text-gray-400" />
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                          Device
                        </p>
                      </div>
                      <p className="text-sm font-medium text-gray-800">
                        {[log.deviceInfo.os, log.deviceInfo.osVersion].filter(Boolean).join(" ") || "—"}
                      </p>
                      <p className="text-xs text-gray-500">
                        {[log.deviceInfo.browser, log.deviceInfo.browserVersion].filter(Boolean).join(" ") || "—"}
                      </p>
                      {log.deviceInfo.deviceType && (
                        <span className="inline-flex text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full capitalize">
                          {log.deviceInfo.deviceType}
                          {log.deviceInfo.deviceVendor ? ` · ${log.deviceInfo.deviceVendor}` : ""}
                        </span>
                      )}
                    </div>
                  )}

                  {log.location && (
                    <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-gray-400" />
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                          Location
                        </p>
                      </div>
                      <p className="text-sm font-medium text-gray-800">
                        {[log.location.city, log.location.region, log.location.country]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </p>
                      {log.location.timezone && (
                        <p className="text-xs text-gray-500">{log.location.timezone}</p>
                      )}
                      {log.location.ll?.[0] != null && log.location.ll?.[1] != null && (
                        <p className="text-xs font-mono text-gray-400">
                          {Number(log.location.ll[0]).toFixed(4)}, {Number(log.location.ll[1]).toFixed(4)}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Action-aware data view */}
              <div className="bg-gray-50 rounded-xl p-4">
                <DataView log={log} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


// ─── Approval action badge ───────────────────────────────────────────────────

const APPROVAL_ACTION_STYLES: Record<string, string> = {
  APPROVED: "bg-green-100 text-green-700 border-green-200",
  REJECTED: "bg-red-100 text-red-700 border-red-200",
  SENT_BACK: "bg-yellow-100 text-yellow-700 border-yellow-200",
};

function ApprovalActionBadge({ action }: { action: string }) {
  const style = APPROVAL_ACTION_STYLES[action] ?? "bg-gray-100 text-gray-600 border-gray-200";
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style}`}>
      {action}
    </span>
  );
}

// ─── User Timeline Panel ─────────────────────────────────────────────────────

function UserTimelinePanel({
  email,
  onViewLog,
}: {
  email: string;
  onViewLog: (id: string) => void;
}) {
  const [timeline, setTimeline] = React.useState<UserTimeline | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<"activity" | "approvals" | "emp-approvals" | "cand-approvals" | "transfers" | "payroll" | "pettycash" | "pettycash-audit" | "pcec">("activity");

  React.useEffect(() => {
    setLoading(true);
    setTimeline(null);
    getUserTimeline(email)
      .then(setTimeline)
      .finally(() => setLoading(false));
  }, [email]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow p-6 flex items-center justify-center gap-3 text-gray-400">
        <Loader2 size={18} className="animate-spin" />
        <span className="text-sm">Loading user timeline…</span>
      </div>
    );
  }

  if (!timeline) {
    return (
      <div className="bg-white rounded-xl shadow p-5 text-sm text-gray-500 italic">
        No user account found for <strong>{email}</strong> — showing audit log matches only.
      </div>
    );
  }

  const { user, candidate, auditLogs, approvalTransactions, employeeApprovalTransactions, candidateApprovalTransactions, transferApprovals, payrollApprovals, pettyCashAuditLogs, pettyCashApprovals, pcecCoverLetterApprovals } = timeline;

  return (
    <div className="bg-white rounded-xl shadow overflow-hidden">
      {/* User card */}
      <div className="flex items-start gap-4 p-5 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-white">
        <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center text-base font-bold flex-shrink-0">
          {(user.name ?? user.email)[0].toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-gray-900 truncate">{user.name ?? "—"}</p>
            <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full">{user.role}</span>
            {!user.isActive && (
              <span className="text-xs px-2 py-0.5 bg-red-100 text-red-600 rounded-full">Inactive</span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">{user.email}</p>
          {candidate && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1">
              <span className="text-xs text-gray-400">
                <span className="font-medium text-gray-500">Position:</span> {candidate.positionAppliedFor}
              </span>
              <span className="text-gray-300">·</span>
              <span className="text-xs text-gray-400">
                <span className="font-medium text-gray-500">Division:</span> {candidate.divisionCode}
              </span>
              <span className="text-gray-300">·</span>
              <span className="text-xs text-gray-400">
                <span className="font-medium text-gray-500">Start Date:</span>{" "}
                {new Date(candidate.commencementDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>
          )}
        </div>
        <div className="text-right text-xs text-gray-400 flex-shrink-0">
          <p>User Account Created</p>
          <p className="font-medium text-gray-600">
            {new Date(user.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-100">
        <button
          onClick={() => setTab("activity")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "activity"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          System Activity
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {auditLogs.length}
          </span>
        </button>
        <button
          onClick={() => setTab("approvals")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "approvals"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Approval Actions
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {approvalTransactions.length}
          </span>
        </button>
        <button
          onClick={() => setTab("emp-approvals")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "emp-approvals"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Employee Approvals
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {employeeApprovalTransactions.length}
          </span>
        </button>
        <button
          onClick={() => setTab("cand-approvals")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "cand-approvals"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Candidate Approvals
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {candidateApprovalTransactions.length}
          </span>
        </button>
        <button
          onClick={() => setTab("transfers")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "transfers"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Transfers
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {transferApprovals.length}
          </span>
        </button>
        <button
          onClick={() => setTab("payroll")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "payroll"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Payroll Approvals
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {payrollApprovals.length}
          </span>
        </button>
        <button
          onClick={() => setTab("pettycash")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "pettycash"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Petty Cash
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {pettyCashApprovals.length}
          </span>
        </button>
        <button
          onClick={() => setTab("pettycash-audit")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "pettycash-audit"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          PC Audit Log
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {pettyCashAuditLogs.length}
          </span>
        </button>
        <button
          onClick={() => setTab("pcec")}
          className={`px-5 py-3 text-sm font-medium transition-colors ${tab === "pcec"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          PCEC Cover Letters
          <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">
            {pcecCoverLetterApprovals.length}
          </span>
        </button>
      </div>

      {/* Tab content */}
      {tab === "activity" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {auditLogs.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No activity found.</p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log._id}
                className="flex items-center gap-3 px-5 py-3 hover:bg-blue-50/30 cursor-pointer transition-colors"
                onClick={() => onViewLog(log._id)}
              >
                <ActionBadge action={log.action} />
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getEntityColor(log.entity)}`}>
                  {log.entity}
                </span>
                <span className="text-sm text-gray-700 flex-1 truncate">
                  {getActionDescription(log.action, log.entity)}
                </span>
                <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1">
                  <Clock size={11} />
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "pettycash" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {pettyCashApprovals.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No petty cash approval records found.</p>
          ) : (
            pettyCashApprovals.map((item: PettyCashApprovalEntry) => (
              <div key={item.id} className="px-5 py-3 flex items-start gap-3">
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold border flex-shrink-0 mt-0.5 ${item.status === "APPROVED"
                    ? "bg-green-100 text-green-700 border-green-200"
                    : item.status === "REJECTED"
                      ? "bg-red-100 text-red-700 border-red-200"
                      : "bg-yellow-100 text-yellow-700 border-yellow-200"
                  }`}>
                  {item.status}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {item.pettyCash.pettyCashRefNo}
                  </p>
                  <p className="text-xs text-gray-500 truncate mt-0.5">
                    {item.pettyCash.workOrderType} · LKR {Number(item.pettyCash.amountLkr).toLocaleString()}
                    {Number(item.pettyCash.amountUsd) > 0 && (
                      <> · USD {Number(item.pettyCash.amountUsd).toLocaleString()}</>
                    )}
                    {" "}· <span className="font-medium">{item.pettyCash.status}</span>
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Level {item.level} · {item.role.replace(/_/g, " ")}
                  </p>
                  {item.remarks && (
                    <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{item.remarks}"</p>
                  )}
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                  <Clock size={11} />
                  {formatDateTime(item.approvedAt ?? item.rejectedAt ?? item.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "pettycash-audit" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {pettyCashAuditLogs.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No petty cash audit log entries found.</p>
          ) : (
            pettyCashAuditLogs.map((log: PettyCashAuditLog) => (
              <div key={log.id} className="px-5 py-3 flex items-start gap-3">
                <ActionBadge action={log.action} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {log.entity} · <span className="font-mono text-xs text-gray-500">{log.entityId}</span>
                  </p>
                  <p className="text-xs text-gray-500 truncate mt-0.5">
                    Actor: {log.actor}
                  </p>
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                  <Clock size={11} />
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "pcec" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {pcecCoverLetterApprovals.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No PCEC cover letter records found.</p>
          ) : (
            pcecCoverLetterApprovals.map((pcec: PcecCoverLetterApproval) => (
              <div key={pcec.id} className="px-5 py-3 flex items-start gap-3">
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold border flex-shrink-0 mt-0.5 ${pcec.status === "APPROVED"
                    ? "bg-green-100 text-green-700 border-green-200"
                    : pcec.status === "REJECTED"
                      ? "bg-red-100 text-red-700 border-red-200"
                      : "bg-yellow-100 text-yellow-700 border-yellow-200"
                  }`}>
                  {pcec.status}
                </span>
                <div className="flex-1 min-w-0">
                  {pcec.candidate && (
                    <p className="text-sm font-medium text-gray-800 truncate">{pcec.candidate.fullName}</p>
                  )}
                  <p className="text-xs text-gray-500 truncate">
                    {pcec.divisionCode}{pcec.subdivisionCode ? ` · ${pcec.subdivisionCode}` : ""}
                    {" "}· Uploaded {new Date(pcec.uploadedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </p>
                  {pcec.notes && (
                    <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{pcec.notes}"</p>
                  )}
                  {pcec.reviewedAt && (
                    <p className="text-xs text-gray-400 mt-0.5">
                      Reviewed {new Date(pcec.reviewedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  )}
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                  <Clock size={11} />
                  {formatDateTime(pcec.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "transfers" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {transferApprovals.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No transfer records found.</p>
          ) : (
            transferApprovals.map((item: TransferApproval) => {
              // candidate/employee view: item is a TransferRequest with nested transactions
              // reviewer view: item is a TransferApprovalTransaction with transferRequest + candidate
              const isRequest = Array.isArray(item.transactions);

              if (isRequest) {
                return (
                  <div key={item.id} className="px-5 py-3 flex items-start gap-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold border flex-shrink-0 mt-0.5 ${item.status === "APPROVED"
                        ? "bg-green-100 text-green-700 border-green-200"
                        : item.status === "REJECTED"
                          ? "bg-red-100 text-red-700 border-red-200"
                          : "bg-yellow-100 text-yellow-700 border-yellow-200"
                      }`}>
                      {item.status.replace(/_/g, " ")}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {item.fromSubdivisionCode} → {item.toSubdivisionCode}
                      </p>
                      {item.transferDate && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          Transfer date:{" "}
                          {new Date(item.transferDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </p>
                      )}
                      {item.remarks && (
                        <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{item.remarks}"</p>
                      )}
                      {item.transactions && item.transactions.length > 0 && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          {item.transactions.length} approval step{item.transactions.length !== 1 ? "s" : ""}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                      <Clock size={11} />
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                );
              }

              // reviewer view — item is a TransferApprovalTransaction
              const tx = item as any;
              return (
                <div key={tx.id} className="px-5 py-3 flex items-start gap-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold border flex-shrink-0 mt-0.5 ${tx.action === "APPROVED"
                      ? "bg-green-100 text-green-700 border-green-200"
                      : tx.action === "REJECTED"
                        ? "bg-red-100 text-red-700 border-red-200"
                        : "bg-blue-100 text-blue-700 border-blue-200"
                    }`}>
                    {tx.action}
                  </span>
                  <div className="flex-1 min-w-0">
                    {tx.candidate && (
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {tx.candidate.fullName ?? tx.candidate.email}
                      </p>
                    )}
                    {tx.transferRequest && (
                      <p className="text-xs text-gray-500 truncate">
                        {tx.transferRequest.fromSubdivisionCode} → {tx.transferRequest.toSubdivisionCode}
                        {" "}· {tx.transferRequest.status.replace(/_/g, " ")}
                      </p>
                    )}
                    <p className="text-xs text-gray-500 mt-0.5">
                      Step {tx.stepOrder}
                      {tx.role && <> · <span className="font-medium">{tx.role.replace(/_/g, " ")}</span></>}
                    </p>
                    {tx.comment && (
                      <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{tx.comment}"</p>
                    )}
                  </div>
                  <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                    <Clock size={11} />
                    {formatDateTime(tx.actedAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "payroll" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {payrollApprovals.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No payroll approval records found.</p>
          ) : (
            payrollApprovals.map((item: PayrollApprovalEntry) => {
              const isCycleView = Array.isArray(item.approvals);

              if (isCycleView) {
                // Employee/candidate view — item is a PayrollCycle
                const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                return (
                  <div key={item.id} className="px-5 py-3 flex items-start gap-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold border flex-shrink-0 mt-0.5 ${item.status === "APPROVED" || item.status === "PAID"
                        ? "bg-green-100 text-green-700 border-green-200"
                        : item.status === "DRAFT"
                          ? "bg-gray-100 text-gray-600 border-gray-200"
                          : "bg-yellow-100 text-yellow-700 border-yellow-200"
                      }`}>
                      {item.status?.replace(/_/g, " ")}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {MONTH_NAMES[(item.month ?? 1) - 1]} {item.year} · {item.subdivisionCode}
                      </p>
                      {item.approvals && item.approvals.length > 0 && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          {item.approvals.length} approval step{item.approvals.length !== 1 ? "s" : ""}
                          {" "}· Last: <span className="font-medium">{item.approvals[0].stage?.replace(/_/g, " ")}</span>
                          {" "}({item.approvals[0].action})
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                      <Clock size={11} />
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                );
              }

              // Approver view — item is a PayrollApproval with nested cycle
              return (
                <div key={item.id} className="px-5 py-3 flex items-start gap-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold border flex-shrink-0 mt-0.5 ${item.action === "APPROVED"
                      ? "bg-green-100 text-green-700 border-green-200"
                      : item.action === "REJECTED"
                        ? "bg-red-100 text-red-700 border-red-200"
                        : "bg-blue-100 text-blue-700 border-blue-200"
                    }`}>
                    {item.action}
                  </span>
                  <div className="flex-1 min-w-0">
                    {item.cycle && (
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][(item.cycle.month ?? 1) - 1]}{" "}
                        {item.cycle.year} · {item.cycle.subdivisionCode}
                      </p>
                    )}
                    {item.stage && (
                      <p className="text-xs text-gray-500 mt-0.5">
                        Stage: <span className="font-medium">{item.stage.replace(/_/g, " ")}</span>
                        {item.cycle?.status && <> · Cycle: {item.cycle.status.replace(/_/g, " ")}</>}
                      </p>
                    )}
                    {item.comment && (
                      <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{item.comment}"</p>
                    )}
                  </div>
                  <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                    <Clock size={11} />
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "approvals" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {approvalTransactions.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No approval actions found.</p>
          ) : (
            approvalTransactions.map((tx: ApprovalTransaction) => (
              <div key={tx.id} className="px-5 py-3 flex items-start gap-3">
                <ApprovalActionBadge action={tx.action} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {tx.form?.candidateName ?? tx.candidate?.email ?? "Unknown"}
                  </p>
                  {tx.candidate?.email && (
                    <p className="text-xs text-gray-500 truncate">{tx.candidate.email}</p>
                  )}
                  <p className="text-xs text-gray-500 truncate">
                    {tx.candidate?.positionAppliedFor ?? tx.form?.candidateType ?? "—"} · Step {tx.stepOrder}
                    {(tx.stepRole ?? tx.stepDetails?.role) && (
                      <> · <span className="font-medium">{(tx.stepRole ?? tx.stepDetails?.role)!.replace(/_/g, " ")}</span></>
                    )}
                  </p>
                  {tx.actedByUser && (
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      By: <span className="font-medium text-gray-700">{tx.actedByUser.name ?? tx.actedByUser.email}</span>
                      <span className="ml-1 text-gray-400">({tx.actedByUser.role.replace(/_/g, " ")})</span>
                    </p>
                  )}
                  {tx.comment && (
                    <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{tx.comment}"</p>
                  )}
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                  <Clock size={11} />
                  {formatDateTime(tx.actedAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "emp-approvals" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {employeeApprovalTransactions.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No employee approval transactions found.</p>
          ) : (
            employeeApprovalTransactions.map((tx: EmployeeApprovalTransactionEntry) => (
              <div key={tx.id} className="px-5 py-3 flex items-start gap-3">
                <ApprovalActionBadge action={tx.action} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {tx.candidate?.fullName ?? tx.candidate?.email ?? tx.approval.event.employeeId}
                  </p>
                  <p className="text-xs text-gray-500 truncate mt-0.5">
                    {tx.approval.event.eventType.replace(/_/g, " ")} · Step {tx.stepOrder}
                    {" "}· <span className="font-medium">{tx.approval.event.status.replace(/_/g, " ")}</span>
                  </p>
                  {tx.user && (
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      By: <span className="font-medium text-gray-700">{tx.user.name ?? tx.user.email}</span>
                      <span className="ml-1 text-gray-400">({tx.user.role.replace(/_/g, " ")})</span>
                    </p>
                  )}
                  {tx.comment && (
                    <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{tx.comment}"</p>
                  )}
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                  <Clock size={11} />
                  {formatDateTime(tx.actedAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "cand-approvals" && (
        <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
          {candidateApprovalTransactions.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">No candidate approval transactions found.</p>
          ) : (
            candidateApprovalTransactions.map((tx: CandidateApprovalTransactionEntry) => (
              <div key={tx.id} className="px-5 py-3 flex items-start gap-3">
                <ApprovalActionBadge action={tx.action} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {tx.candidate?.fullName ?? tx.candidate?.email ?? tx.approval.event.candidateId}
                  </p>
                  <p className="text-xs text-gray-500 truncate mt-0.5">
                    {tx.approval.event.eventType.replace(/_/g, " ")} · Step {tx.stepOrder}
                    {" "}· <span className="font-medium">{tx.approval.event.status.replace(/_/g, " ")}</span>
                  </p>
                  {tx.user && (
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      By: <span className="font-medium text-gray-700">{tx.user.name ?? tx.user.email}</span>
                      <span className="ml-1 text-gray-400">({tx.user.role.replace(/_/g, " ")})</span>
                    </p>
                  )}
                  {tx.comment && (
                    <p className="text-xs text-gray-400 italic mt-0.5 truncate">"{tx.comment}"</p>
                  )}
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0 flex items-center gap-1 mt-0.5">
                  <Clock size={11} />
                  {formatDateTime(tx.actedAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Login History Modal ─────────────────────────────────────────────────────

function LoginHistoryModal({
  user,
  onClose,
}: {
  user: LastLoginUser;
  onClose: () => void;
}) {
  const [entries, setEntries] = React.useState<LoginHistoryEntry[]>([]);
  const [pagination, setPagination] = React.useState<AuditLogPagination | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    setLoading(true);
    getLoginHistory(user.id, { page, limit: 10 })
      .then((res) => {
        if (res) {
          setEntries(res.data);
          setPagination(res.pagination);
        }
      })
      .finally(() => setLoading(false));
  }, [user.id, page]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <LogIn size={18} className="text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Login History</h2>
              <p className="text-xs text-gray-400">{user.name ?? user.email}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* User info strip */}
        <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold flex-shrink-0">
            {(user.name ?? user.email)[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user.email}</p>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-100">
              {user.role.replace(/_/g, " ")}
            </span>
          </div>
          {pagination && (
            <span className="text-xs text-gray-400 flex-shrink-0">{pagination.total} logins</span>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className="animate-spin text-blue-500" />
            </div>
          ) : entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-400">
              <LogIn size={32} className="mb-2 opacity-30" />
              <p className="text-sm">No login records found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {entries.map((entry, idx) => (
                <div key={entry.id} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-semibold">
                    {(page - 1) * 10 + idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800">{formatDateTime(entry.createdAt)}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{formatRelativeTime(entry.createdAt)}</p>
                  </div>
                  {entry.revokedAt ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 flex-shrink-0">
                      Logged out
                    </span>
                  ) : new Date(entry.expiresAt) > new Date() ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 flex-shrink-0">
                      Active
                    </span>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 flex-shrink-0">
                      Expired
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50/50">
            <p className="text-xs text-gray-500">
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                disabled={!pagination.hasPrevPage}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

const ACTIONS = ["CREATE", "UPDATE", "DELETE"];

const ALL_ROLES = [
  "SUPER_ADMIN",
  "HR_MANAGER",
  "HR_OPS",
  "HRBP",
  "HRBP_HEAD",
  "SENIOR_MANAGER_HR",
  "DIVISION_ER",
  "DIVISION_HEAD",
  "ONBOARDING_REVIEWER",
  "ONBOARDING_APPROVER",
  "ONBOARDING_HEAD",
  "VISA_REVIEWER",
  "VISA_APPROVER",
  "VISA_TEAM",
  "VISA_TEAM_HEAD",
  "POEA_VISA_PROCESSOR",
  "FINANCE_TEAM",
  "FINANCE_HEAD",
  "PAYROLL_HEAD",
  "PAYROLL_ADMINISTRATOR",
  "PAYROLL_COMPLIANCE_OFFICER",
  "DIVISION_PAYROLL_APPROVER",
  "GM",
  "CEO",
  "COO",
  "EMPLOYEE",
  "CANDIDATE",
];
const LIMIT = 15;

export default function AuditLogsPage() {
  // Tab
  const [activeTab, setActiveTab] = useState<"audit" | "last-login" | "billing-audit">("audit");

  // Stats
  const [stats, setStats] = useState<AuditLogStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  // Table
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [pagination, setPagination] = useState<AuditLogPagination | null>(null);
  const [tableLoading, setTableLoading] = useState(true);

  // Draft filter state (what the user is typing / selecting)
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState("");
  const [role, setRole] = useState("");
  const [startDate, setStartDate] = useState(() => getDefaultAuditDateRange().from);
  const [endDate, setEndDate] = useState(() => getDefaultAuditDateRange().to);

  // Applied filter state (only updated when Search button is clicked) — a
  // default 45-day date range is always applied so the stats + list queries
  // never run unbounded.
  const [applied, setApplied] = useState<AuditLogFilters>(() => {
    const { from, to } = getDefaultAuditDateRange();
    return { startDate: from, endDate: to };
  });
  const [page, setPage] = useState(1);

  // Last Login tab
  const [loginUsers, setLoginUsers] = useState<LastLoginUser[]>([]);
  const [loginPagination, setLoginPagination] = useState<AuditLogPagination | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginSearch, setLoginSearch] = useState("");
  const [loginRole, setLoginRole] = useState("");
  const [loginPage, setLoginPage] = useState(1);
  const [loginApplied, setLoginApplied] = useState<{ search?: string; role?: string }>({});

  // Detail modal
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  // Login history modal
  const [loginHistoryUser, setLoginHistoryUser] = useState<LastLoginUser | null>(null);

  // Billing audit tab
  const [billingLogs, setBillingLogs] = useState<BillingAuditLog[]>([]);
  const [billingPagination, setBillingPagination] = useState<AuditLogPagination | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingStats, setBillingStats] = useState<BillingAuditLogStats | null>(null);
  // A default 45-day date range is always applied so the stats + list queries
  // never run unbounded — mirrors the audit tab's `applied` initialization.
  const [billingFilters, setBillingFilters] = useState<BillingAuditLogFilters>(() => {
    const { from, to } = getDefaultAuditDateRange();
    return { startDate: from, endDate: to };
  });
  const [billingPage, setBillingPage] = useState(1);
  const [billingSearch, setBillingSearch] = useState("");
  const [billingAction, setBillingAction] = useState("");
  const [billingCategory, setBillingCategory] = useState("");
  const [billingDivisionCode, setBillingDivisionCode] = useState("");
  const [billingSubdivisionCode, setBillingSubdivisionCode] = useState("");
  const [billingStartDate, setBillingStartDate] = useState(() => getDefaultAuditDateRange().from);
  const [billingEndDate, setBillingEndDate] = useState(() => getDefaultAuditDateRange().to);
  const [billingExpandedRow, setBillingExpandedRow] = useState<string | null>(null);
  const [billingDivisionOptions, setBillingDivisionOptions] = useState<SuperAdminDivision[]>([]);
  const [billingSubdivisionOptions, setBillingSubdivisionOptions] = useState<string[]>([]);
  // Report-snapshot-only: pick a billing period to scope the snapshot list. Cascades off a
  // month picker exactly like RvBillingConfigPage's "Effective from billing period" field —
  // periods are only fetched once a month is chosen, scoped server-side via billingMonth
  // (validated as strict YYYY-MM on create/update, see CreateBillingPeriodSchema).
  const [billingPeriodOptions, setBillingPeriodOptions] = useState<BillingPeriod[]>([]);
  const [billingPeriodIdFilter, setBillingPeriodIdFilter] = useState("");
  const [billingPeriodMonthFilter, setBillingPeriodMonthFilter] = useState("");
  const [billingPeriodsLoading, setBillingPeriodsLoading] = useState(false);

  useEffect(() => {
    getSuperAdminDivisionsForFilter().then(setBillingDivisionOptions).catch(() => { });
  }, []);

  // Sub-division options cascade off the selected division (or show all if none selected).
  useEffect(() => {
    getSuperAdminCandidateFilterOptions(billingDivisionCode || undefined)
      .then((res) => setBillingSubdivisionOptions(res.subdivisions))
      .catch(() => setBillingSubdivisionOptions([]));
  }, [billingDivisionCode]);

  useEffect(() => {
    if (!billingPeriodMonthFilter) {
      setBillingPeriodOptions([]);
      return;
    }
    (async () => {
      try {
        setBillingPeriodsLoading(true);
        // Server hard-caps limit at 100/page (see BaseService.getPaginationParams) — walk
        // every page so a month with more than 100 periods doesn't lose entries silently.
        const all: BillingPeriod[] = [];
        let page = 1;
        while (true) {
          const res = await listBillingPeriods({ billingMonth: billingPeriodMonthFilter, page, limit: 100 });
          all.push(...(res.data ?? []));
          if (page >= res.pagination.totalPages || res.data.length === 0) break;
          page += 1;
        }
        setBillingPeriodOptions(all);
      } catch {
        setBillingPeriodOptions([]);
      } finally {
        setBillingPeriodsLoading(false);
      }
    })();
  }, [billingPeriodMonthFilter]);

  // User timeline — shown when a performer email filter is active
  const [timelineEmail, setTimelineEmail] = useState<string | null>(null);

  // Update timeline email whenever the applied email filter or search changes
  useEffect(() => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (applied.userEmail) {
      setTimelineEmail(applied.userEmail);
    } else if (applied.search && emailRegex.test(applied.search.trim())) {
      setTimelineEmail(applied.search.trim());
    } else {
      setTimelineEmail(null);
    }
  }, [applied.userEmail, applied.search]);

  // Fetch stats whenever the applied date range changes, so the stat cards
  // and the entity/action breakdown stay scoped to it — same as the list.
  useEffect(() => {
    setStatsLoading(true);
    getAuditStats({ startDate: applied.startDate, endDate: applied.endDate })
      .then((data) => setStats(data))
      .finally(() => setStatsLoading(false));
  }, [applied.startDate, applied.endDate]);

  // Fetch logs only when applied filters or page change
  const fetchLogs = useCallback(async () => {
    setTableLoading(true);
    try {
      const res = await getAuditLogs({ ...applied, page, limit: LIMIT });
      if (res) {
        setLogs(res.data);
        setPagination(res.pagination);
      }
    } finally {
      setTableLoading(false);
    }
  }, [page, applied]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const isDateRangeIncomplete = !startDate || !endDate;

  const handleStartDateChange = (value: string) => {
    const clamped = clampAuditDateRange(value, endDate, "from");
    setStartDate(clamped.from);
    if (clamped.to !== endDate) setEndDate(clamped.to);
  };

  const handleEndDateChange = (value: string) => {
    const clamped = clampAuditDateRange(startDate, value, "to");
    setEndDate(clamped.to);
    if (clamped.from !== startDate) setStartDate(clamped.from);
  };

  const handleSearch = () => {
    if (isDateRangeIncomplete) return;
    setApplied({
      search: search || undefined,
      entity: entity || undefined,
      action: action || undefined,
      role: role || undefined,
      startDate,
      endDate,
    });
    setPage(1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSearch();
  };

  const clearFilters = () => {
    const { from, to } = getDefaultAuditDateRange();
    setSearch("");
    setEntity("");
    setAction("");
    setRole("");
    setStartDate(from);
    setEndDate(to);
    setApplied({ startDate: from, endDate: to });
    setPage(1);
  };

  // A date range is always applied by default now, so it shouldn't make
  // "Clear all" appear permanently — only count it once the user has
  // actually moved the range off the default 45-day window.
  const defaultAuditDateRange = getDefaultAuditDateRange();
  const hasCustomDateRange = applied.startDate !== defaultAuditDateRange.from || applied.endDate !== defaultAuditDateRange.to;
  const hasActiveFilters = !!(
    applied.search || applied.entity || applied.action || applied.role || hasCustomDateRange
  );

  const fetchLoginUsers = useCallback(async () => {
    setLoginLoading(true);
    try {
      const res = await getLastLogins({ ...loginApplied, page: loginPage, limit: LIMIT });
      if (res) {
        setLoginUsers(res.data);
        setLoginPagination(res.pagination);
      }
    } finally {
      setLoginLoading(false);
    }
  }, [loginPage, loginApplied]);

  useEffect(() => {
    if (activeTab === "last-login") fetchLoginUsers();
  }, [activeTab, fetchLoginUsers]);

  const fetchBillingLogs = useCallback(async () => {
    setBillingLoading(true);
    try {
      const res = await getBillingAuditLogs({ ...billingFilters, page: billingPage, limit: LIMIT });
      if (res) {
        setBillingLogs(res.data);
        setBillingPagination(res.pagination);
      }
    } finally {
      setBillingLoading(false);
    }
  }, [billingFilters, billingPage]);

  useEffect(() => {
    if (activeTab === "billing-audit") {
      fetchBillingLogs();
    }
  }, [activeTab, fetchBillingLogs]);

  // Fetch billing stats whenever the applied date range changes, so the stat
  // cards stay scoped to it — same as the list.
  useEffect(() => {
    if (activeTab !== "billing-audit") return;
    getBillingAuditStats({ startDate: billingFilters.startDate, endDate: billingFilters.endDate }).then((s) => setBillingStats(s));
  }, [activeTab, billingFilters.startDate, billingFilters.endDate]);

  const billingIsDateRangeIncomplete = !billingStartDate || !billingEndDate;

  const handleBillingStartDateChange = (value: string) => {
    const clamped = clampAuditDateRange(value, billingEndDate, "from");
    setBillingStartDate(clamped.from);
    if (clamped.to !== billingEndDate) setBillingEndDate(clamped.to);
  };

  const handleBillingEndDateChange = (value: string) => {
    const clamped = clampAuditDateRange(billingStartDate, value, "to");
    setBillingEndDate(clamped.to);
    if (clamped.from !== billingStartDate) setBillingStartDate(clamped.from);
  };

  const applyBillingFilters = () => {
    if (billingIsDateRangeIncomplete) return;
    setBillingFilters({
      search: billingSearch || undefined,
      action: billingAction || undefined,
      billingCategory: billingCategory || undefined,
      divisionCode: billingDivisionCode || undefined,
      subdivisionCode: billingSubdivisionCode || undefined,
      billingPeriodId: billingPeriodIdFilter || undefined,
      startDate: billingStartDate,
      endDate: billingEndDate,
    });
    setBillingPage(1);
  };

  const clearBillingFilters = () => {
    const { from, to } = getDefaultAuditDateRange();
    setBillingSearch("");
    setBillingAction("");
    setBillingCategory("");
    setBillingDivisionCode("");
    setBillingSubdivisionCode("");
    setBillingPeriodMonthFilter("");
    setBillingPeriodIdFilter("");
    setBillingStartDate(from);
    setBillingEndDate(to);
    setBillingFilters({ startDate: from, endDate: to });
    setBillingPage(1);
  };

  // Same reasoning as hasCustomDateRange above — don't flag the always-on
  // default range as an "active" filter.
  const defaultBillingDateRange = getDefaultAuditDateRange();
  const hasCustomBillingDateRange = billingFilters.startDate !== defaultBillingDateRange.from || billingFilters.endDate !== defaultBillingDateRange.to;
  const hasActiveBillingFilters = !!(
    billingFilters.search || billingFilters.action || billingFilters.billingCategory ||
    billingFilters.divisionCode || billingFilters.subdivisionCode || billingFilters.billingPeriodId ||
    hasCustomBillingDateRange
  );

  const handleLoginSearch = () => {
    setLoginApplied({
      search: loginSearch || undefined,
      role: loginRole || undefined,
    });
    setLoginPage(1);
  };

  const ALLOWED_ENTITIES = new Set([
    "BillingTransaction",
    "FxRate",
    "ApprovalTransaction",
    "RefreshToken",
    "CandidateEvent",
    "CandidateApproval",
    "CandidateApprovalTransaction",
    "CandidateReOnboardingRequest",
  ]);
  const ENTITY_DISPLAY_NAMES: Record<string, string> = {
    RefreshToken: "Login",
    ApprovalTransaction: "Approval",
    CandidateEvent: "Candidate Event",
    CandidateApproval: "Candidate Approval",
    CandidateApprovalTransaction: "Candidate Approval Action",
    CandidateReOnboardingRequest: "Re-Onboarding Request",
  };
  const topEntities = stats
    ? Object.entries(stats.byEntity)
      .filter(([name]) => ALLOWED_ENTITIES.has(name))
      .sort((a, b) => b[1] - a[1])
    : [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Audit Logs</h1>
        <p className="text-gray-500 mt-1">
          Track every create, update, and delete action across the platform.
        </p>
      </div>

      {/* Tab Switcher */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        <button
          onClick={() => setActiveTab("audit")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === "audit"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          <Database size={15} />
          Audit Logs
        </button>
        <button
          onClick={() => setActiveTab("last-login")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === "last-login"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          <LogIn size={15} />
          Last Login
        </button>
        <button
          onClick={() => setActiveTab("billing-audit")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === "billing-audit"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
            }`}
        >
          <Receipt size={15} />
          Billing Audit
        </button>
      </div>

      {/* ── Last Login Tab ── */}
      {activeTab === "last-login" && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white rounded-xl shadow p-5">
            <div className="flex items-center gap-2 mb-4">
              <Filter size={16} className="text-gray-400" />
              <span className="text-sm font-semibold text-gray-700">Filters</span>
            </div>
            <div className="flex flex-wrap gap-3 items-end">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search name, email, role…"
                  value={loginSearch}
                  onChange={(e) => setLoginSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleLoginSearch()}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 transition"
                />
              </div>
              <select
                value={loginRole}
                onChange={(e) => setLoginRole(e.target.value)}
                className="flex-1 min-w-[160px] px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white transition"
              >
                <option value="">All Roles</option>
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                onClick={handleLoginSearch}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition"
              >
                Apply
              </button>
              {(loginApplied.search || loginApplied.role) && (
                <button
                  onClick={() => { setLoginSearch(""); setLoginRole(""); setLoginApplied({}); setLoginPage(1); }}
                  className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 transition"
                >
                  <X size={12} /> Clear
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl shadow overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-gray-400" />
                <span className="text-sm font-semibold text-gray-700">User Last Login History</span>
              </div>
              {loginPagination && (
                <span className="text-xs text-gray-400">{loginPagination.total.toLocaleString()} users</span>
              )}
            </div>

            {loginLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 size={28} className="animate-spin text-blue-500" />
              </div>
            ) : loginUsers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                <LogIn size={36} className="mb-3 opacity-30" />
                <p className="text-sm">No users found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-left">
                      <th className="px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">User</th>
                      <th className="px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Role</th>
                      <th className="px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Status</th>
                      <th className="px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Last Login</th>
                      <th className="px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Joined</th>
                      <th className="px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {loginUsers.map((u) => (
                      <tr
                        key={u.id}
                        className="hover:bg-blue-50/30 transition-colors cursor-pointer"
                        onClick={() => setLoginHistoryUser(u)}
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-gray-900">{u.name ?? "—"}</div>
                          <div className="text-xs text-gray-400 mt-0.5">{u.email}</div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-100">
                            {u.role.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          {u.isActive ? (
                            <span className="inline-flex items-center gap-1 text-xs text-green-600 font-medium">
                              <CheckCircle2 size={13} /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-red-500 font-medium">
                              <XCircle size={13} /> Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          {u.lastLoginAt ? (
                            <div>
                              <div className="text-gray-800">{formatDateTime(u.lastLoginAt)}</div>
                              <div className="text-xs text-gray-400 mt-0.5">{formatRelativeTime(u.lastLoginAt)}</div>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400 italic">Never logged in</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-gray-500 text-xs">
                          {formatDateTime(u.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={(e) => { e.stopPropagation(); setLoginHistoryUser(u); }}
                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium transition-colors"
                            title="View login history"
                          >
                            <Clock size={12} /> History
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {loginPagination && loginPagination.totalPages > 1 && (
              <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 bg-gray-50/50">
                <p className="text-sm text-gray-500">
                  Page {loginPagination.page} of {loginPagination.totalPages} &nbsp;·&nbsp; {loginPagination.total.toLocaleString()} total
                </p>
                <div className="flex items-center gap-2">
                  <button
                    disabled={!loginPagination.hasPrevPage}
                    onClick={() => setLoginPage((p) => p - 1)}
                    className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, loginPagination.totalPages) }, (_, i) => {
                      const start = Math.max(1, Math.min(loginPage - 2, loginPagination.totalPages - 4));
                      const p = start + i;
                      return (
                        <button
                          key={p}
                          onClick={() => setLoginPage(p)}
                          className={`w-8 h-8 rounded-lg text-sm font-medium transition ${p === loginPage
                              ? "bg-blue-600 text-white shadow-sm"
                              : "border border-gray-200 text-gray-600 hover:bg-white"
                            }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    disabled={!loginPagination.hasNextPage}
                    onClick={() => setLoginPage((p) => p + 1)}
                    className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Login History Modal */}
      {loginHistoryUser && (
        <LoginHistoryModal
          user={loginHistoryUser}
          onClose={() => setLoginHistoryUser(null)}
        />
      )}

      {/* ── Audit Logs Tab ── */}
      {activeTab === "audit" && <>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Database}
            label="Total Logs"
            value={statsLoading ? "—" : (stats?.totalCount ?? 0).toLocaleString()}
            sub="All time"
            color="bg-blue-500"
          />
          <StatCard
            icon={CalendarDays}
            label="Today"
            value={statsLoading ? "—" : (stats?.todayCount ?? 0).toLocaleString()}
            sub="Last 24 hours"
            color="bg-teal-500"
          />
          <StatCard
            icon={Activity}
            label="Creates"
            value={statsLoading ? "—" : (stats?.byAction?.CREATE ?? 0).toLocaleString()}
            sub={`Updates: ${(stats?.byAction?.UPDATE ?? 0).toLocaleString()}`}
            color="bg-green-500"
          />
          <StatCard
            icon={Shield}
            label="Deletes"
            value={statsLoading ? "—" : (stats?.byAction?.DELETE ?? 0).toLocaleString()}
            sub="Destructive actions"
            color="bg-red-500"
          />
        </div>

        {/* Entity Breakdown (only if we have data) */}
        {topEntities.length > 0 && (
          <div className="bg-white rounded-xl shadow p-5">
            <p className="text-sm font-semibold text-gray-700 mb-3">Activity by Model</p>
            <div className="flex flex-wrap gap-2">
              {topEntities.map(([name, count]) => (
                <button
                  key={name}
                  onClick={() => {
                    setEntity(name);
                    setApplied((prev) => ({ ...prev, entity: name }));
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all hover:shadow-sm border border-transparent hover:border-gray-200 ${getEntityColor(name)}`}
                >
                  {ENTITY_DISPLAY_NAMES[name] ?? name}
                  <span className="opacity-70 text-xs">({count.toLocaleString()})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-xl shadow p-5">
          <div className="flex items-center gap-2 mb-4">
            <Filter size={16} className="text-gray-400" />
            <span className="text-sm font-semibold text-gray-700">Filters</span>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="ml-auto flex items-center gap-1 text-xs text-red-500 hover:text-red-700 transition-colors"
              >
                <X size={12} /> Clear all
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {/* Search */}
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search email, entity, path…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 transition"
              />
            </div>

            {/* Action */}
            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 bg-white transition"
            >
              <option value="">All Actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>

            {/* Entity */}
            <select
              value={entity}
              onChange={(e) => setEntity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 bg-white transition"
            >
              <option value="">All Entities</option>
              {stats &&
                Object.keys(stats.byEntity)
                  .sort()
                  .map((e) => (
                    <option key={e} value={e}>
                      {e} ({stats.byEntity[e].toLocaleString()})
                    </option>
                  ))}
            </select>

            {/* Role */}
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 bg-white transition"
            >
              <option value="">All Roles</option>
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>


            {/* Start Date */}
            <div className="relative">
              <label className="absolute -top-2 left-2 bg-white px-1 text-[10px] text-gray-400 font-medium">
                From
              </label>
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 bg-white transition"
              />
            </div>

            {/* End Date */}
            <div className="relative">
              <label className="absolute -top-2 left-2 bg-white px-1 text-[10px] text-gray-400 font-medium">
                To
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => handleEndDateChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 bg-white transition"
              />
            </div>

            {/* Search Button */}
            <button
              onClick={handleSearch}
              disabled={isDateRangeIncomplete}
              title={isDateRangeIncomplete ? "Pick both a From and To date" : undefined}
              className="flex items-center justify-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <SlidersHorizontal size={15} />
              Apply Filters
            </button>
          </div>
        </div>

        {/* User Timeline — shown when a performer email is filtered */}
        {timelineEmail && (
          <UserTimelinePanel
            email={timelineEmail}
            onViewLog={(id) => setSelectedLogId(id)}
          />
        )}

        {/* Table */}
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Log Entries</h2>
              {pagination && (
                <p className="text-xs text-gray-400 mt-0.5">
                  {pagination.total.toLocaleString()} total entries
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {tableLoading && (
                <Loader2 size={18} className="animate-spin text-blue-400" />
              )}
              <button
                onClick={fetchLogs}
                disabled={tableLoading}
                title="Refresh"
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <RefreshCw size={16} className={tableLoading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  {["Timestamp", "Performed By", "Action", "Entity", "Affected Record", "Description", "IP Address", ""].map((h) => (
                    <th
                      key={h}
                      className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="bg-white divide-y divide-gray-100">
                {tableLoading ? (
                  Array.from({ length: LIMIT }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      {Array.from({ length: 8 }).map((_, j) => (
                        <td key={j} className="px-5 py-3">
                          <div className="h-4 bg-gray-100 rounded w-3/4" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-20 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center">
                          <FileText size={22} className="text-gray-400" />
                        </div>
                        <p className="text-gray-500 font-medium">No audit logs found</p>
                        {hasActiveFilters && (
                          <button
                            onClick={clearFilters}
                            className="text-sm text-blue-500 hover:underline"
                          >
                            Clear filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  logs.map((log, idx) => (
                    <tr
                      key={log._id}
                      className={`hover:bg-blue-50/30 transition-colors cursor-pointer ${idx % 2 === 0 ? "" : "bg-gray-50/40"
                        }`}
                      onClick={() => setSelectedLogId(log._id)}
                    >
                      {/* Timestamp */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-sm text-gray-700">
                          <Clock size={13} className="text-gray-400 flex-shrink-0" />
                          <span>{formatDateTime(log.createdAt)}</span>
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5 pl-5">
                          {formatRelativeTime(log.createdAt)}
                        </p>
                      </td>

                      {/* User */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        <p className="text-sm font-medium text-gray-800 truncate max-w-[180px]">
                          {log.userEmail ?? <span className="text-gray-400 italic">unknown</span>}
                        </p>
                        {log.role && (
                          <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                            {log.role}
                          </span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        <ActionBadge action={log.action} />
                      </td>

                      {/* Entity */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs px-2.5 py-1 rounded-full font-medium ${getEntityColor(log.entity)}`}
                        >
                          {log.entity}
                        </span>
                      </td>

                      {/* Affected Record */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        {(() => {
                          const { primary, secondary } = getSubjectInfo(log);
                          return (
                            <div>
                              <p className="text-sm font-medium text-gray-800 truncate max-w-[180px]">
                                {primary}
                              </p>
                              {secondary && (
                                <p className="text-xs text-gray-400 truncate max-w-[180px] mt-0.5">
                                  {secondary}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Description */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span className="text-sm text-gray-600">
                          {getActionDescription(log.action, log.entity)}
                        </span>
                      </td>

                      {/* IP Address */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span className="text-xs font-mono text-gray-500">
                          {log.ipAddress ?? <span className="text-gray-300 italic">—</span>}
                        </span>
                      </td>

                      {/* View */}
                      <td className="px-5 py-3 whitespace-nowrap text-right">
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedLogId(log._id); }}
                          className="p-1.5 rounded-lg hover:bg-blue-100 text-blue-500 transition-colors"
                          title="View details"
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 bg-gray-50/50">
              <p className="text-sm text-gray-500">
                Page {pagination.page} of {pagination.totalPages} &nbsp;·&nbsp;{" "}
                {pagination.total.toLocaleString()} total
              </p>

              <div className="flex items-center gap-2">
                <button
                  disabled={!pagination.hasPrevPage}
                  onClick={() => setPage((p) => p - 1)}
                  className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <ChevronLeft size={16} />
                </button>

                {/* Page numbers */}
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                    const start = Math.max(1, Math.min(page - 2, pagination.totalPages - 4));
                    const p = start + i;
                    return (
                      <button
                        key={p}
                        onClick={() => setPage(p)}
                        className={`w-8 h-8 rounded-lg text-sm font-medium transition ${p === page
                            ? "bg-blue-600 text-white shadow-sm"
                            : "border border-gray-200 text-gray-600 hover:bg-white"
                          }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>

                <button
                  disabled={!pagination.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Detail Modal */}
        {selectedLogId && (
          <DetailModal logId={selectedLogId} onClose={() => setSelectedLogId(null)} />
        )}

      </> /* end audit tab */}

      {/* ── Billing Audit Tab ── */}
      {activeTab === "billing-audit" && (
        <div className="space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={Database} label="Total Events" value={billingStats ? billingStats.totalCount.toLocaleString() : "—"} sub="All time" color="bg-blue-500" />
            <StatCard icon={CalendarDays} label="Today" value={billingStats ? billingStats.todayCount.toLocaleString() : "—"} sub="Last 24 hours" color="bg-teal-500" />
            <StatCard
              icon={Activity}
              label="Engine Runs"
              value={billingStats ? (billingStats.byAction.find((a) => a._id === "ENGINE_RUN")?.count ?? 0).toLocaleString() : "—"}
              sub="Billing engine executions"
              color="bg-purple-500"
            />
            <StatCard
              icon={Receipt}
              label="Entities Billed"
              value={billingStats ? (billingStats.byAction.find((a) => a._id === "ENGINE_ENTITY_BILLED")?.count ?? 0).toLocaleString() : "—"}
              sub={billingStats ? `Manual — C:${billingStats.byAction.find((a) => a._id === "TRANSACTION_CREATED")?.count ?? 0} U:${billingStats.byAction.find((a) => a._id === "TRANSACTION_UPDATED")?.count ?? 0} D:${billingStats.byAction.find((a) => a._id === "TRANSACTION_DELETED")?.count ?? 0}` : "Manual — C:0 U:0 D:0"}
              color="bg-orange-500"
            />
          </div>

          {/* Filters */}
          <div className="bg-white rounded-xl shadow p-5">
            <div className="flex items-center gap-2 mb-4">
              <Filter size={16} className="text-gray-400" />
              <span className="text-sm font-semibold text-gray-700">Filters</span>
            </div>
            <div className="flex flex-wrap gap-3 items-end">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search email, action, division…"
                  value={billingSearch}
                  onChange={(e) => setBillingSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyBillingFilters();
                  }}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <SearchableSelect
                options={[
                  { value: "", label: "All Divisions" },
                  ...billingDivisionOptions.map((d) => ({ value: d.productCode, label: `${d.companyName} (${d.productCode})` })),
                ]}
                value={billingDivisionCode}
                onValueChange={(v) => {
                  setBillingDivisionCode(v);
                  setBillingSubdivisionCode("");
                }}
                placeholder="All Divisions"
                width="240px"
                className="w-40"
              />
              <SearchableSelect
                options={[
                  { value: "", label: "All Sub Divisions" },
                  ...billingSubdivisionOptions.map((s) => ({ value: s, label: s })),
                ]}
                value={billingSubdivisionCode}
                onValueChange={setBillingSubdivisionCode}
                placeholder="All Sub Divisions"
                width="200px"
                className="w-40"
              />
              <select
                value={billingAction}
                onChange={(e) => {
                  setBillingAction(e.target.value);
                  if (e.target.value !== "REPORT_SNAPSHOT") {
                    setBillingPeriodMonthFilter("");
                    setBillingPeriodIdFilter("");
                  }
                }}
                className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">All Actions</option>
                <option value="ENGINE_RUN">Engine Run</option>
                <option value="ENGINE_GENERATE_BY_DATE">Generate by Date</option>
                <option value="ENGINE_ENTITY_BILLED">Entity Billed</option>
                <option value="TRANSACTION_CREATED">Transaction Created</option>
                <option value="TRANSACTION_UPDATED">Transaction Updated</option>
                <option value="TRANSACTION_DELETED">Transaction Deleted</option>
                <option value="GENERATE_REPORTS">Generate Reports</option>
                <option value="REPORT_SNAPSHOT">Report Snapshot</option>
                <option value="BULK_CREATE">Bulk Create</option>
              </select>
              {billingAction === "REPORT_SNAPSHOT" && (
                <div className="flex items-end gap-2 rounded-lg border border-blue-100 bg-blue-50/40 px-2 pt-1 pb-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-blue-700 uppercase tracking-wide">Billing Period Month</span>
                    <input
                      type="month"
                      value={billingPeriodMonthFilter}
                      onChange={(e) => {
                        setBillingPeriodMonthFilter(e.target.value);
                        setBillingPeriodIdFilter("");
                      }}
                      title="Find billing periods covering this month"
                      className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-blue-700 uppercase tracking-wide">Billing Period</span>
                    <SearchableSelect
                      options={[
                        { value: "", label: "All Billing Periods" },
                        ...billingPeriodOptions.map((p) => ({
                          value: p.id,
                          label: `${formatDateShort(p.startDate)} – ${formatDateShort(p.endDate)}`,
                        })),
                      ]}
                      value={billingPeriodIdFilter}
                      onValueChange={setBillingPeriodIdFilter}
                      placeholder={
                        !billingPeriodMonthFilter
                          ? "Select a month first"
                          : billingPeriodsLoading
                            ? "Loading..."
                            : "All Billing Periods"
                      }
                      disabled={billingPeriodsLoading}
                      width="240px"
                      className="w-48"
                    />
                  </div>
                </div>
              )}
              <select
                value={billingCategory}
                onChange={(e) => setBillingCategory(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">All Categories</option>
                <option value="LEP">LEP</option>
                <option value="RVP">RVP</option>
                <option value="ONB">ONB</option>
                <option value="HRM">HRM</option>
              </select>
              <input
                type="date"
                value={billingStartDate}
                max={billingEndDate || undefined}
                onChange={(e) => handleBillingStartDateChange(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="date"
                value={billingEndDate}
                min={billingStartDate || undefined}
                onChange={(e) => handleBillingEndDateChange(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={applyBillingFilters}
                disabled={billingIsDateRangeIncomplete}
                title={billingIsDateRangeIncomplete ? "Pick both a From and To date" : undefined}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Search size={14} />
                Search
              </button>
              {hasActiveBillingFilters && (
                <button
                  onClick={clearBillingFilters}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-500 hover:text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 transition"
                >
                  <X size={14} />
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl shadow overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-700">Billing Audit Trail</span>
              {billingPagination && (
                <span className="text-xs text-gray-400">{billingPagination.total.toLocaleString()} events</span>
              )}
            </div>
            {billingLoading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 size={24} className="animate-spin text-gray-400" />
              </div>
            ) : billingLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                <Receipt size={32} className="mb-2 opacity-40" />
                <p className="text-sm">No billing audit events found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Time</th>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Action</th>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Entity</th>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Division</th>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Sub Division</th>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Category</th>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Performed By</th>
                      <th className="px-5 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {billingLogs.map((log) => {
                      const isExpanded = billingExpandedRow === log._id;
                      const actionColor: Record<string, string> = {
                        ENGINE_RUN: "bg-purple-100 text-purple-700",
                        ENGINE_GENERATE_BY_DATE: "bg-indigo-100 text-indigo-700",
                        ENGINE_ENTITY_BILLED: "bg-blue-100 text-blue-700",
                        TRANSACTION_CREATED: "bg-green-100 text-green-700",
                        TRANSACTION_UPDATED: "bg-yellow-100 text-yellow-700",
                        TRANSACTION_DELETED: "bg-red-100 text-red-700",
                        GENERATE_REPORTS: "bg-teal-100 text-teal-700",
                        BULK_CREATE: "bg-orange-100 text-orange-700",
                      };
                      return (
                        <>
                          <tr key={log._id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-5 py-3 whitespace-nowrap">
                              <div className="text-gray-800 font-medium">{formatDateTime(log.createdAt)}</div>
                              <div className="text-xs text-gray-400">{formatRelativeTime(log.createdAt)}</div>
                            </td>
                            <td className="px-5 py-3 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${actionColor[log.action] ?? "bg-gray-100 text-gray-600"}`}>
                                {log.action.replace(/_/g, " ")}
                              </span>
                            </td>
                            <td className="px-5 py-3 whitespace-nowrap text-gray-700">{log.entity}</td>
                            <td className="px-5 py-3 text-gray-700">
                              {log.divisionCode ? (
                                log.divisionCode
                              ) : log.action === "GENERATE_REPORTS" && (log.after as any)?.reports?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {[...new Set<string>((log.after as any).reports.map((r: any) => r.divisionCode))].map((d) => (
                                    <span key={d} className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">{d}</span>
                                  ))}
                                </div>
                              ) : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-5 py-3 text-gray-700">
                              {log.subdivisionCode ? (
                                log.subdivisionCode
                              ) : log.action === "GENERATE_REPORTS" && (log.after as any)?.reports?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {[...new Set<string>(
                                    (log.after as any).reports.flatMap((r: any) => r.subdivisionCodes ?? [])
                                  )].sort().map((s) => (
                                    <span key={s} className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">{s}</span>
                                  ))}
                                </div>
                              ) : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-5 py-3">
                              {log.billingCategory ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                  {log.billingCategory}
                                </span>
                              ) : log.action === "GENERATE_REPORTS" && (log.after as any)?.reports?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {[...new Set<string>((log.after as any).reports.map((r: any) => r.billingCategory))].map((cat) => (
                                    <span key={cat} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">{cat}</span>
                                  ))}
                                </div>
                              ) : (log.after as any)?.categories?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {(log.after as any).categories.map((c: string | { category: string; amount: number }, i: number) => {
                                    const label = typeof c === "string" ? c : c.category;
                                    return (
                                      <span key={label ?? i} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                        {label}
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-5 py-3">
                              <div className="text-gray-800 text-xs">{log.userEmail ?? <span className="text-gray-300">System</span>}</div>
                              {log.role && <div className="text-xs text-gray-400">{log.role}</div>}
                            </td>
                            <td className="px-5 py-3">
                              {(log.before || log.after) && (
                                <button
                                  onClick={() => setBillingExpandedRow(isExpanded ? null : log._id)}
                                  className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800"
                                >
                                  <Eye size={13} />
                                  {isExpanded ? "Hide" : "View"}
                                </button>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={`${log._id}-expanded`} className="bg-blue-50/30">
                              <td colSpan={7} className="px-5 py-4">
                                <BillingAuditDetail log={log} />
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {billingPagination && billingPagination.totalPages > 1 && (
              <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  Page {billingPagination.page} of {billingPagination.totalPages}
                </p>
                <div className="flex gap-2">
                  <button
                    disabled={!billingPagination.hasPrevPage}
                    onClick={() => setBillingPage((p) => p - 1)}
                    className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    disabled={!billingPagination.hasNextPage}
                    onClick={() => setBillingPage((p) => p + 1)}
                    className="p-2 rounded-lg border border-gray-200 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
