// client/src/components/modules/super-admin/admin-reports/AnalyticsReportsTab.tsx

"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  UserMinus,
  Building2,
  Contact,
  Trash2,
  Download,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  getAdminReportCatalog,
  getAdminReportData,
  getAdminReportFilterOptions,
  getAdminReportSummary,
  exportAdminReport,
  AdminReportDefinition,
  AdminReportFilters,
  AdminReportKey,
  AdminReportSummary,
  FilterOptions,
} from "@/api/super-admin/adminReports";

const STAT_CARDS = [
  {
    key: "totalUsers",
    label: "Total Users",
    icon: Users,
    color: "blue",
    description: "System user accounts (status and date filters apply; division does not)",
  },
  {
    key: "activeUsers",
    label: "Active Users",
    icon: UserCheck,
    color: "green",
    description: "Active accounts within the applied filters",
  },
  {
    key: "inactiveUsers",
    label: "Inactive Users",
    icon: UserX,
    color: "red",
    description: "Inactive or deleted accounts within the applied filters",
  },
  {
    key: "newUsers",
    label: "New Users",
    icon: UserPlus,
    color: "purple",
    description: "Users created in the selected date range (requires From/To dates)",
    needsDateRange: true,
  },
  {
    key: "uniqueUsers",
    label: "Unique Users",
    icon: UserCheck,
    color: "indigo",
    description: "Users who logged in during the selected date range",
    needsDateRange: true,
  },
  {
    key: "deletedUsers",
    label: "Deleted Users",
    icon: Trash2,
    color: "red",
    description: "Soft-deleted user accounts (date filter applies; status does not)",
  },
  {
    key: "unlinkedUsers",
    label: "Users Without HR Record",
    icon: UserMinus,
    color: "purple",
    description: "Users with no matching Employee or Candidate record (e.g. admin/ops/finance/visa staff)",
  },
  {
    key: "testUsers",
    label: "Test Users",
    icon: UserX,
    color: "purple",
    description: "Accounts tagged as Test — excluded from every other user stat above",
  },
  {
    key: "totalEmployees",
    label: "Total Employees",
    icon: Building2,
    color: "blue",
    description: "Employees with active system access, matching division, department, type, and status filters",
  },
  {
    key: "newEmployees",
    label: "New Employees",
    icon: UserPlus,
    color: "purple",
    description: "Employees added in the selected date range (requires From/To dates)",
    needsDateRange: true,
  },
  {
    key: "activeEmployees",
    label: "Active Employees",
    icon: UserCheck,
    color: "green",
    description: "Employees with an active system account, within the applied filters",
  },
  {
    key: "inactiveEmployees",
    label: "Inactive Employees",
    icon: UserX,
    color: "red",
    description: "Employees without active system access (no account or deactivated), within the applied filters",
  },
  {
    key: "totalCandidates",
    label: "Total Candidates",
    icon: Contact,
    color: "indigo",
    description: "Candidates with active system access, not yet converted to an employee",
  },
] as const;

const EMPTY_FILTERS: AdminReportFilters = {};

const STAT_CARD_REPORT_MAP: Record<
  string,
  { reportKey: AdminReportKey; filterOverrides?: Partial<AdminReportFilters> }
> = {
  totalUsers: { reportKey: "TOTAL_USERS" },
  activeUsers: { reportKey: "ACTIVE_USERS" },
  inactiveUsers: { reportKey: "INACTIVE_USERS" },
  newUsers: { reportKey: "NEW_USERS" },
  uniqueUsers: { reportKey: "UNIQUE_USERS" },
  deletedUsers: { reportKey: "DELETED_USERS" },
  unlinkedUsers: { reportKey: "UNLINKED_USERS" },
  totalEmployees: { reportKey: "TOTAL_EMPLOYEES" },
  newEmployees: { reportKey: "NEW_EMPLOYEES" },
  activeEmployees: { reportKey: "TOTAL_EMPLOYEES", filterOverrides: { status: "ACTIVE" } },
  inactiveEmployees: { reportKey: "TOTAL_EMPLOYEES", filterOverrides: { status: "INACTIVE" } },
  totalCandidates: { reportKey: "TOTAL_CANDIDATES" },
};

function isInternalReportColumn(key: string): boolean {
  return key === "id" || key.endsWith("Id");
}

function getVisibleReportColumns(rows: Record<string, unknown>[]): string[] {
  if (rows.length === 0) return [];
  return Object.keys(rows[0]).filter((key) => !isInternalReportColumn(key));
}

const COLOR_MAP: Record<string, { icon: string; ring: string; selected: string }> = {
  blue: { icon: "bg-blue-100 text-blue-600", ring: "hover:ring-blue-200", selected: "ring-blue-500 bg-blue-50/80" },
  green: { icon: "bg-emerald-100 text-emerald-600", ring: "hover:ring-emerald-200", selected: "ring-emerald-500 bg-emerald-50/80" },
  red: { icon: "bg-red-100 text-red-600", ring: "hover:ring-red-200", selected: "ring-red-500 bg-red-50/80" },
  purple: { icon: "bg-purple-100 text-purple-600", ring: "hover:ring-purple-200", selected: "ring-purple-500 bg-purple-50/80" },
  indigo: { icon: "bg-indigo-100 text-indigo-600", ring: "hover:ring-indigo-200", selected: "ring-indigo-500 bg-indigo-50/80" },
};

const INPUT_CLASS =
  "w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400";

function getStatValue(summary: AdminReportSummary | null, key: string): number {
  if (!summary) return 0;
  const map: Record<string, number> = {
    totalUsers: summary.users.total,
    activeUsers: summary.users.active,
    inactiveUsers: summary.users.inactive,
    newUsers: summary.users.new,
    uniqueUsers: summary.users.unique,
    deletedUsers: summary.users.deleted,
    unlinkedUsers: summary.users.unlinked,
    testUsers: summary.users.test,
    totalEmployees: summary.employees.total,
    newEmployees: summary.employees.new,
    activeEmployees: summary.employees.active,
    inactiveEmployees: summary.employees.inactive,
    totalCandidates: summary.candidates.total,
  };
  return map[key] ?? 0;
}

function hasDateRange(filters: AdminReportFilters): boolean {
  return Boolean(filters.fromDate || filters.toDate);
}

function formatGeneratedAt(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return format(d, "dd-MMM-yyyy HH:mm");
}

export default function AnalyticsReportsTab() {
  const [draftFilters, setDraftFilters] = useState<AdminReportFilters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<AdminReportFilters>(EMPTY_FILTERS);
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(null);
  const [catalog, setCatalog] = useState<AdminReportDefinition[]>([]);
  const [summary, setSummary] = useState<AdminReportSummary | null>(null);
  const [selectedReport, setSelectedReport] = useState<AdminReportKey | null>(null);
  const [selectedCardKey, setSelectedCardKey] = useState<string | null>(null);
  const [reportFilters, setReportFilters] = useState<AdminReportFilters>({});
  const [reportRows, setReportRows] = useState<Record<string, unknown>[]>([]);
  const [reportColumns, setReportColumns] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState(50);
  const [pageSizeOptions, setPageSizeOptions] = useState<number[]>([10, 25, 50, 100, 200]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
    limit: 50,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);

  const loadInitial = useCallback(async () => {
    const [cat, opts] = await Promise.all([
      getAdminReportCatalog(),
      getAdminReportFilterOptions(),
    ]);
    setCatalog(cat);
    setFilterOptions(opts);
    const defaultSize = opts.pagination?.defaultPageSize ?? 50;
    const sizes = opts.pagination?.pageSizeOptions ?? [10, 25, 50, 100, 200];
    setPageSize(defaultSize);
    setPageSizeOptions(sizes);
  }, []);

  const loadSummary = useCallback(async (activeFilters: AdminReportFilters) => {
    setSummaryLoading(true);
    try {
      const data = await getAdminReportSummary(activeFilters);
      setSummary(data);
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadReport = useCallback(
    async (
      reportKey: AdminReportKey,
      effectiveFilters: AdminReportFilters,
      page = 1,
      limit = pageSize,
    ) => {
      setReportLoading(true);
      try {
        const result = await getAdminReportData(reportKey, {
          ...effectiveFilters,
          page,
          limit,
        });
        setReportRows(result.data);
        setReportColumns(getVisibleReportColumns(result.data));
        setPagination({
          page: result.pagination.page,
          total: result.pagination.total,
          totalPages: result.pagination.totalPages,
          limit: result.pagination.limit,
          hasNextPage: result.pagination.hasNextPage,
          hasPrevPage: result.pagination.hasPrevPage,
        });
      } finally {
        setReportLoading(false);
      }
    },
    [pageSize],
  );

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    loadSummary(appliedFilters);
  }, [appliedFilters, loadSummary]);

  const handleApplyFilters = () => {
    const nextFilters = { ...draftFilters };
    setAppliedFilters(nextFilters);
    if (selectedReport) {
      const effectiveFilters = selectedCardKey
        ? { ...nextFilters, ...STAT_CARD_REPORT_MAP[selectedCardKey]?.filterOverrides }
        : nextFilters;
      setReportFilters(effectiveFilters);
      loadReport(selectedReport, effectiveFilters, 1, pageSize);
    }
  };

  const handleClearFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    if (selectedReport) {
      const effectiveFilters = selectedCardKey
        ? { ...EMPTY_FILTERS, ...STAT_CARD_REPORT_MAP[selectedCardKey]?.filterOverrides }
        : EMPTY_FILTERS;
      setReportFilters(effectiveFilters);
      loadReport(selectedReport, effectiveFilters, 1, pageSize);
    }
  };

  const handleSelectReport = (
    key: AdminReportKey,
    effectiveFilters: AdminReportFilters = appliedFilters,
    cardKey?: string | null,
  ) => {
    setSelectedReport(key);
    setSelectedCardKey(cardKey ?? null);
    setReportFilters(effectiveFilters);
    loadReport(key, effectiveFilters, 1, pageSize);
    detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handlePageChange = (nextPage: number) => {
    if (!selectedReport) return;
    loadReport(selectedReport, reportFilters, nextPage, pageSize);
  };

  const handlePageSizeChange = (nextLimit: number) => {
    setPageSize(nextLimit);
    if (!selectedReport) return;
    loadReport(selectedReport, reportFilters, 1, nextLimit);
  };

  const handleCardClick = (cardKey: string) => {
    const mapping = STAT_CARD_REPORT_MAP[cardKey];
    if (!mapping) return;
    const effectiveFilters = { ...appliedFilters, ...mapping.filterOverrides };
    handleSelectReport(mapping.reportKey, effectiveFilters, cardKey);
  };

  const handleExport = async () => {
    if (!selectedReport) return;
    setExporting(true);
    try {
      const filename = await exportAdminReport(selectedReport, reportFilters);
      toast.success(`Exported ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const subdivisions =
    filterOptions?.divisions.find((d) => d.code === draftFilters.divisionCode)
      ?.subdivisions ?? [];

  const dateRangeApplied = hasDateRange(appliedFilters);

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <h3 className="text-sm font-semibold text-slate-800 mb-4">Report Filters</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div>
            <label className="text-xs font-medium text-slate-500">From Date</label>
            <input
              type="date"
              className={INPUT_CLASS}
              value={draftFilters.fromDate ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({ ...f, fromDate: e.target.value || undefined }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">To Date</label>
            <input
              type="date"
              className={INPUT_CLASS}
              value={draftFilters.toDate ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({ ...f, toDate: e.target.value || undefined }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Division</label>
            <select
              className={INPUT_CLASS}
              value={draftFilters.divisionCode ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  divisionCode: e.target.value || undefined,
                  subdivisionCode: undefined,
                }))
              }
            >
              <option value="">All Divisions</option>
              {filterOptions?.divisions.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Subdivision</label>
            <select
              className={INPUT_CLASS}
              value={draftFilters.subdivisionCode ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  subdivisionCode: e.target.value || undefined,
                }))
              }
              disabled={!draftFilters.divisionCode}
            >
              <option value="">All Subdivisions</option>
              {subdivisions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Department</label>
            <select
              className={INPUT_CLASS}
              value={draftFilters.departmentId ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  departmentId: e.target.value || undefined,
                }))
              }
            >
              <option value="">All Departments</option>
              {filterOptions?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Filter Type</label>
            <select
              className={INPUT_CLASS}
              value={draftFilters.employeeType ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  employeeType: (e.target.value as "LOCAL" | "EXPAT") || undefined,
                }))
              }
            >
              <option value="">All (Local & Expat)</option>
              <option value="LOCAL">Local</option>
              <option value="EXPAT">Expat</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Status</label>
            <select
              className={INPUT_CLASS}
              value={draftFilters.status ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  status: (e.target.value as "ACTIVE" | "INACTIVE") || undefined,
                }))
              }
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-4 py-2.5 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Clear Filters
            </button>
            <button
              type="button"
              onClick={handleApplyFilters}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm"
            >
              {summaryLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <RefreshCw size={16} />
              )}
              Apply Filters
            </button>
          </div>
        </div>
      </div>

      {/* Summary Stats — click a card to view full detail */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-slate-800">Overview</h3>
          <p className="text-xs text-slate-500 sm:max-w-md sm:text-right leading-relaxed">
            User cards reflect account status and dates only. Employee cards
            reflect active system access by default, further narrowed by
            division, subdivision, department, and type (not dates). Detail
            tables and exports match the same rules.
          </p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {STAT_CARDS.map((card) => {
            const Icon = card.icon;
            const isSelected = selectedCardKey === card.key;
            const colors = COLOR_MAP[card.color];
            const showDateHint =
              "needsDateRange" in card && card.needsDateRange && !dateRangeApplied;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => handleCardClick(card.key)}
                title={`View ${card.label.toLowerCase()} details`}
                className={`bg-white rounded-2xl border border-slate-200 p-4 text-left transition-all hover:shadow-md hover:ring-2 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${isSelected ? `ring-2 ${colors.selected}` : colors.ring
                  }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500 truncate">{card.label}</p>
                    <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                      {summaryLoading ? "—" : getStatValue(summary, card.key)}
                    </p>
                  </div>
                  <div className={`p-2 rounded-xl shrink-0 ${colors.icon}`}>
                    <Icon size={18} />
                  </div>
                </div>
                <p
                  className={`text-[11px] mt-2 leading-snug ${showDateHint ? "text-amber-600 font-medium" : "text-slate-500"
                    }`}
                >
                  {card.description}
                </p>
                <p className="text-[11px] text-blue-600 mt-1.5 font-medium">
                  {isSelected ? "Viewing details ↓" : "Click for details"}
                </p>
              </button>
            );
          })}
        </div>
        {summary?.generatedAt && (
          <p className="text-xs text-slate-400 mt-3">
            Generated at {formatGeneratedAt(summary.generatedAt)}
          </p>
        )}
      </div>

      {/* Report Catalog + Detail */}
      <div ref={detailRef} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm lg:col-span-1 overflow-hidden flex flex-col max-h-[600px]">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/80">
            <h3 className="text-sm font-semibold text-slate-700">All Reports</h3>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {catalog.map((report) => (
              <button
                key={report.key}
                onClick={() => handleSelectReport(report.key, appliedFilters, null)}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${selectedReport === report.key && !selectedCardKey
                    ? "border-blue-400 bg-blue-50"
                    : "border-transparent hover:bg-slate-50"
                  }`}
              >
                <p className="text-sm font-medium text-slate-900">{report.label}</p>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{report.description}</p>
                <span className="inline-block mt-1.5 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                  {report.category}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm lg:col-span-2 flex flex-col min-h-[400px]">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                {selectedCardKey
                  ? STAT_CARDS.find((c) => c.key === selectedCardKey)?.label ?? "Report"
                  : selectedReport
                    ? catalog.find((r) => r.key === selectedReport)?.label ?? "Report Detail"
                    : "Report Details"}
              </h3>
              {selectedReport && pagination.total > 0 && (
                <p className="text-xs text-slate-400 mt-0.5">{pagination.total} records</p>
              )}
            </div>
            {selectedReport && (
              <button
                onClick={handleExport}
                disabled={exporting}
                className="flex items-center gap-2 px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 shadow-sm"
              >
                {exporting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Export
              </button>
            )}
          </div>

          <div className="flex-1 p-5 overflow-auto">
            {reportLoading && !reportRows.length ? (
              <div className="flex justify-center py-12">
                <Loader2 className="animate-spin text-gray-400" size={32} />
              </div>
            ) : selectedReport && reportRows.length > 0 ? (
              <>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        {reportColumns.map((col) => (
                          <th
                            key={col}
                            className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap"
                          >
                            {col.replace(/([A-Z])/g, " $1").trim()}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                          {reportColumns.map((col) => (
                            <td key={col} className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                              {String(row[col] ?? "-")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {pagination.total > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-4">
                    <p className="text-xs text-gray-500">
                      Showing{" "}
                      {(pagination.page - 1) * pagination.limit + 1}–
                      {Math.min(pagination.page * pagination.limit, pagination.total)} of{" "}
                      {pagination.total.toLocaleString()} rows
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="text-xs uppercase tracking-wide text-slate-400">
                          Rows per page
                        </span>
                        <select
                          value={pageSize}
                          onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                          className="border border-slate-200 rounded-lg px-2 py-1 text-sm bg-white"
                        >
                          {pageSizeOptions.map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={!pagination.hasPrevPage || reportLoading}
                          onClick={() => handlePageChange(pagination.page - 1)}
                          className="px-3 py-1 border border-slate-200 rounded-lg text-sm disabled:opacity-50 hover:bg-slate-50"
                        >
                          Previous
                        </button>
                        <span className="px-2 text-sm text-slate-600">
                          Page {pagination.page} of {pagination.totalPages}
                        </span>
                        <button
                          disabled={!pagination.hasNextPage || reportLoading}
                          onClick={() => handlePageChange(pagination.page + 1)}
                          className="px-3 py-1 border border-slate-200 rounded-lg text-sm disabled:opacity-50 hover:bg-slate-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : selectedReport ? (
              <p className="text-center text-slate-400 py-16">No data found for this report.</p>
            ) : (
              <p className="text-center text-slate-400 py-16">
                Click an overview card or select a report to view detailed data.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
