// client/src/components/modules/super-admin/admin-reports/MonthlyReportTab.tsx

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import {
  Users,
  Building2,
  ShieldCheck,
  Layers,
  Download,
  RefreshCw,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import {
  getAdminMonthlyReportSummary,
  getAdminReportData,
  getAdminReportFilterOptions,
  exportAdminReport,
  AdminReportFilters,
  FilterOptions,
  MonthlyReportSummary,
} from "@/api/super-admin/adminReports";

const EMPTY_FILTERS: AdminReportFilters = {};
const REPORT_KEY = "MONTHLY_REPORT" as const;

const RULES_APPLIED: string[] = [
  "Considers only Active Employees, Active Division ER/Head coverage (per subdivision), and System User accounts",
  "Candidates are never included — neither the Candidate table nor candidate/employee portal logins count as System Users",
  "Division ER/Head is counted per subdivision, not per account — a subdivision with both an ER and a Head assigned counts once, and subdivisions under the same division are counted separately",
  "Duplicate emails collapse to a single record",
  "Duplicate NIC/Passport numbers collapse to a single Active Employee record",
  "Duplicate system user emails collapse to a single record, and plus-addressed emails (e.g. user+test@domain.com) are dropped",
  "Admin (Super Admin) accounts are excluded",
  "Test/placeholder accounts, including anything named or emailed DUMMY, are excluded",
];

const CATEGORY_STYLE: Record<string, string> = {
  "Active Employee": "bg-blue-100 text-blue-700",
  "Division ER/Head": "bg-indigo-100 text-indigo-700",
  "System User": "bg-emerald-100 text-emerald-700",
};

type MonthlyCategory = NonNullable<AdminReportFilters["monthlyCategory"]>;

const CARD_LABELS: Record<MonthlyCategory, string> = {
  ACTIVE_EMPLOYEE: "Active Employees",
  DIVISION_ER_HEAD: "Subdivisions with ER/Head Coverage",
  SYSTEM_USER: "System User Accounts",
};

const INPUT_CLASS =
  "w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400";

function formatGeneratedAt(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return format(d, "dd-MMM-yyyy HH:mm");
}

type ColumnDef = { key: string; label: string };

// Column set shown when no card is selected — rows mix all three categories.
// Category, Role/Type, and NIC or Passport are left out (same trim as the
// Active Employees view); ER/Head name+email are left out too (only
// meaningful for the Division ER/Head bucket) — switch to that card to see them.
const ALL_CATEGORIES_COLUMNS: ColumnDef[] = [
  { key: "employeeId", label: "Emp ID" },
  { key: "employeeNo", label: "Emp No" },
  { key: "name", label: "Name" },
  { key: "email", label: "Email" },
  { key: "divisionName", label: "Division" },
  { key: "subdivisionName", label: "Subdivision" },
  { key: "status", label: "Status" },
  { key: "createdAt", label: "Created At" },
];

// EmpID, Emp No, Full Name, Email, Division, Subdivision — matches the
// requested Active Employees column format.
const ACTIVE_EMPLOYEE_COLUMNS: ColumnDef[] = [
  { key: "employeeId", label: "EmpID" },
  { key: "employeeNo", label: "Emp No" },
  { key: "name", label: "Full Name" },
  { key: "email", label: "Email" },
  { key: "divisionName", label: "Division" },
  { key: "subdivisionName", label: "Subdivision" },
];

// One row per subdivision — no email/NIC column (those belong to a person,
// not a subdivision); ER and Head's name and email are shown side by side.
const DIVISION_ER_HEAD_COLUMNS: ColumnDef[] = [
  { key: "category", label: "Category" },
  { key: "name", label: "Subdivision" },
  { key: "divisionCode", label: "Division Code" },
  { key: "subdivisionCode", label: "Subdivision Code" },
  { key: "role", label: "Coverage" },
  { key: "erName", label: "ER Name" },
  { key: "erEmail", label: "ER Email" },
  { key: "headName", label: "Head Name" },
  { key: "headEmail", label: "Head Email" },
  { key: "status", label: "Status" },
  { key: "createdAt", label: "Created At" },
];

const SYSTEM_USER_COLUMNS: ColumnDef[] = [
  { key: "category", label: "Category" },
  { key: "name", label: "Name" },
  { key: "email", label: "Email" },
  { key: "role", label: "Role" },
  { key: "status", label: "Status" },
  { key: "groupName", label: "Group" },
  { key: "groupedAccounts", label: "Grouped Accounts" },
  { key: "createdAt", label: "Created At" },
];

function getColumnsForCategory(category: MonthlyCategory | null): ColumnDef[] {
  switch (category) {
    case "ACTIVE_EMPLOYEE":
      return ACTIVE_EMPLOYEE_COLUMNS;
    case "DIVISION_ER_HEAD":
      return DIVISION_ER_HEAD_COLUMNS;
    case "SYSTEM_USER":
      return SYSTEM_USER_COLUMNS;
    default:
      return ALL_CATEGORIES_COLUMNS;
  }
}

export default function MonthlyReportTab() {
  const [draftFilters, setDraftFilters] =
    useState<AdminReportFilters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] =
    useState<AdminReportFilters>(EMPTY_FILTERS);
  const [selectedCategory, setSelectedCategory] =
    useState<MonthlyCategory | null>(null);
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(
    null,
  );
  const [summary, setSummary] = useState<MonthlyReportSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [reportRows, setReportRows] = useState<Record<string, unknown>[]>([]);
  const [pageSize, setPageSize] = useState(50);
  const [pageSizeOptions, setPageSizeOptions] = useState<number[]>([
    10, 25, 50, 100, 200,
  ]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
    limit: 50,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [reportLoading, setReportLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadFilterOptions = useCallback(async () => {
    const opts = await getAdminReportFilterOptions();
    setFilterOptions(opts);
    const defaultSize = opts.pagination?.defaultPageSize ?? 50;
    const sizes = opts.pagination?.pageSizeOptions ?? [10, 25, 50, 100, 200];
    setPageSize(defaultSize);
    setPageSizeOptions(sizes);
  }, []);

  const loadSummary = useCallback(async (filters: AdminReportFilters) => {
    setSummaryLoading(true);
    try {
      const data = await getAdminMonthlyReportSummary(filters);
      setSummary(data);
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadReport = useCallback(
    async (filters: AdminReportFilters, page = 1, limit = pageSize) => {
      setReportLoading(true);
      try {
        const result = await getAdminReportData(REPORT_KEY, {
          ...filters,
          page,
          limit,
        });
        setReportRows(result.data);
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

  const effectiveFilters = useCallback(
    (base: AdminReportFilters = appliedFilters): AdminReportFilters =>
      selectedCategory ? { ...base, monthlyCategory: selectedCategory } : base,
    [appliedFilters, selectedCategory],
  );

  useEffect(() => {
    loadFilterOptions();
  }, [loadFilterOptions]);

  useEffect(() => {
    // Summary cards always show the full unfiltered breakdown, regardless of
    // which card is currently selected below.
    loadSummary(appliedFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedFilters]);

  useEffect(() => {
    loadReport(effectiveFilters(), 1, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedFilters, selectedCategory]);

  const handleApplyFilters = () => {
    setAppliedFilters({ ...draftFilters });
  };

  const handleClearFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  };

  const handleCardClick = (category: MonthlyCategory | null) => {
    setSelectedCategory((prev) =>
      category === null ? null : prev === category ? null : category,
    );
  };

  const handlePageChange = (nextPage: number) => {
    loadReport(effectiveFilters(), nextPage, pageSize);
  };

  const handlePageSizeChange = (nextLimit: number) => {
    setPageSize(nextLimit);
    loadReport(effectiveFilters(), 1, nextLimit);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const filename = await exportAdminReport(REPORT_KEY, effectiveFilters());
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

  const columns = getColumnsForCategory(selectedCategory);

  return (
    <div className="space-y-5">
      {/* Rules applied */}
      {/* <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck size={18} className="text-blue-600" />
          <h3 className="text-sm font-semibold text-slate-800">
            Monthly Report — Rules Applied
          </h3>
        </div>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
          {RULES_APPLIED.map((rule) => (
            <li
              key={rule}
              className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed"
            >
              <CheckCircle2
                size={14}
                className="text-emerald-500 mt-0.5 shrink-0"
              />
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </div> */}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <h3 className="text-sm font-semibold text-slate-800 mb-4">
          Report Filters
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div>
            <label className="text-xs font-medium text-slate-500">
              From Date
            </label>
            <input
              type="date"
              className={INPUT_CLASS}
              value={draftFilters.fromDate ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  fromDate: e.target.value || undefined,
                }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">
              To Date
            </label>
            <input
              type="date"
              className={INPUT_CLASS}
              value={draftFilters.toDate ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  toDate: e.target.value || undefined,
                }))
              }
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">
              Division
            </label>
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
            <label className="text-xs font-medium text-slate-500">
              Subdivision
            </label>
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
            <label className="text-xs font-medium text-slate-500">
              Department
            </label>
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
            <label className="text-xs font-medium text-slate-500">
              Employee Type
            </label>
            <select
              className={INPUT_CLASS}
              value={draftFilters.employeeType ?? ""}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  employeeType:
                    (e.target.value as "LOCAL" | "EXPAT") || undefined,
                }))
              }
            >
              <option value="">All (Local & Expat)</option>
              <option value="LOCAL">Local</option>
              <option value="EXPAT">Expat</option>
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
        <p className="text-xs text-slate-400 mt-3">
          Employee Type applies only to the Active Employees bucket. Status is
          always Active — this report has no Inactive view.
        </p>
      </div>

      {/* Summary cards — every bucket's data is shown, and each card is clickable
          to drill the table below into just that bucket. */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-slate-800">Overview</h3>
          <p className="text-xs text-slate-500">
            Click a card to view its records below.
          </p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => handleCardClick("ACTIVE_EMPLOYEE")}
            className={`text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-sm transition-all hover:shadow-md hover:ring-2 hover:ring-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${selectedCategory === "ACTIVE_EMPLOYEE"
                ? "ring-2 ring-blue-500 bg-blue-50/80"
                : ""
              }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Active Employees
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {summaryLoading ? "—" : (summary?.activeEmployees ?? 0)}
                </p>
              </div>
              <div className="p-2 rounded-xl shrink-0 bg-blue-100 text-blue-600">
                <Users size={18} />
              </div>
            </div>
            <p className="text-[11px] text-blue-600 mt-2 font-medium">
              {selectedCategory === "ACTIVE_EMPLOYEE"
                ? "Viewing details ↓"
                : "Click for details"}
            </p>
          </button>
          <button
            type="button"
            onClick={() => handleCardClick("DIVISION_ER_HEAD")}
            className={`text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-sm transition-all hover:shadow-md hover:ring-2 hover:ring-indigo-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${selectedCategory === "DIVISION_ER_HEAD"
                ? "ring-2 ring-indigo-500 bg-indigo-50/80"
                : ""
              }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Subdivision ER/Head
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {summaryLoading ? "—" : (summary?.divisionErHead ?? 0)}
                </p>
              </div>
              <div className="p-2 rounded-xl shrink-0 bg-indigo-100 text-indigo-600">
                <Building2 size={18} />
              </div>
            </div>
            <p className="text-[11px] text-blue-600 mt-2 font-medium">
              {selectedCategory === "DIVISION_ER_HEAD"
                ? "Viewing details ↓"
                : "Click for details"}
            </p>
          </button>
          <button
            type="button"
            onClick={() => handleCardClick("SYSTEM_USER")}
            className={`text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-sm transition-all hover:shadow-md hover:ring-2 hover:ring-emerald-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${selectedCategory === "SYSTEM_USER"
                ? "ring-2 ring-emerald-500 bg-emerald-50/80"
                : ""
              }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  System Users
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {summaryLoading ? "—" : (summary?.systemUsers ?? 0)}
                </p>
              </div>
              <div className="p-2 rounded-xl shrink-0 bg-emerald-100 text-emerald-600">
                <ShieldCheck size={18} />
              </div>
            </div>
            <p className="text-[11px] text-blue-600 mt-2 font-medium">
              {selectedCategory === "SYSTEM_USER"
                ? "Viewing details ↓"
                : "Click for details"}
            </p>
          </button>
          {/* <button
            type="button"
            onClick={() => handleCardClick(null)}
            className={`text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-sm transition-all hover:shadow-md hover:ring-2 hover:ring-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${
              selectedCategory === null ? "ring-2 ring-slate-400 bg-slate-50/80" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Total (Deduplicated)</p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {summaryLoading ? "—" : (summary?.total ?? 0)}
                </p>
              </div>
              <div className="p-2 rounded-xl shrink-0 bg-slate-100 text-slate-600">
                <Layers size={18} />
              </div>
            </div>
            <p className="text-[11px] text-blue-600 mt-2 font-medium">
              {selectedCategory === null ? "Viewing all ↓" : "Click to view all"}
            </p>
          </button> */}
        </div>
        {summary?.generatedAt && (
          <p className="text-xs text-slate-400 mt-3">
            Generated at {formatGeneratedAt(summary.generatedAt)}
          </p>
        )}
      </div>

      {/* Data table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col min-h-[400px]">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">
              {selectedCategory
                ? CARD_LABELS[selectedCategory]
                : "Monthly Report — All Accounts"}
            </h3>
            {pagination.total > 0 && (
              <p className="text-xs text-slate-400 mt-0.5">
                {pagination.total} records
              </p>
            )}
          </div>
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
        </div>

        <div className="flex-1 p-5 overflow-auto">
          {reportLoading && !reportRows.length ? (
            <div className="flex justify-center py-12">
              <Loader2 className="animate-spin text-gray-400" size={32} />
            </div>
          ) : reportRows.length > 0 ? (
            <>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {columns.map((col) => (
                        <th
                          key={col.key}
                          className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap"
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        {columns.map((col) =>
                          col.key === "category" ? (
                            <td
                              key={col.key}
                              className="px-4 py-2.5 whitespace-nowrap"
                            >
                              <span
                                className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full ${CATEGORY_STYLE[String(row[col.key] ?? "")] ??
                                  "bg-slate-100 text-slate-600"
                                  }`}
                              >
                                {String(row[col.key] ?? "-")}
                              </span>
                            </td>
                          ) : col.key === "groupedAccounts" ? (
                            <td
                              key={col.key}
                              className="px-4 py-2.5 text-slate-700 whitespace-pre-line min-w-[280px]"
                            >
                              {String(row[col.key] ?? "-")}
                            </td>
                          ) : (
                            <td
                              key={col.key}
                              className="px-4 py-2.5 text-slate-700 whitespace-nowrap"
                            >
                              {String(row[col.key] ?? "-")}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pagination.total > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-4">
                  <p className="text-xs text-gray-500">
                    Showing {(pagination.page - 1) * pagination.limit + 1}–
                    {Math.min(
                      pagination.page * pagination.limit,
                      pagination.total,
                    )}{" "}
                    of {pagination.total.toLocaleString()} rows
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      <span className="text-xs uppercase tracking-wide text-slate-400">
                        Rows per page
                      </span>
                      <select
                        value={pageSize}
                        onChange={(e) =>
                          handlePageSizeChange(Number(e.target.value))
                        }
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
          ) : (
            <p className="text-center text-slate-400 py-16">
              No records found for this report.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
