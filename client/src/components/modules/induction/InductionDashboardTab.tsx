"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";

import {
  deleteSavedInductionReport,
  exportStandardInductionExcel,
  getCustomReportCatalog,
  getInductionDashboard,
  getInductionDashboardCoverage,
  getInductionDashboardDrilldown,
  getUpcomingInductionRefreshers,
  listSavedInductionReports,
  runCustomInductionReport,
  saveCustomInductionReport,
} from "@/api/induction";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AcknowledgmentStatusBadge,
  BookingStatusBadge,
  downloadBlobFile,
  EmployeeInductionStatusBadge,
  formatShortDate,
} from "./InductionStatusBadge";
import type {
  CustomReportColumn,
  InductionDashboardResponse,
  InductionRequestRow,
} from "./types";

interface SavedReportItem {
  id: string;
  name: string;
  config: { columns: string[]; filters?: Record<string, any> };
}

export default function InductionDashboardTab() {
  const [period, setPeriod] = useState<"DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY">("MONTHLY");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [divisionCode, setDivisionCode] = useState("ALL");
  const [subdivisionCode, setSubdivisionCode] = useState("ALL");
  const [employeeType, setEmployeeType] = useState<"ALL" | "LOCAL" | "EXPAT">("ALL");
  const [inductionType, setInductionType] = useState<"ALL" | "NEW_JOINER" | "REFRESHER">("ALL");

  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<InductionDashboardResponse | null>(null);
  const [refresherBucket, setRefresherBucket] = useState<"30" | "60" | "90" | "OVERDUE">("30");

  // Drill-down modal (backend paginated)
  const [drillSpec, setDrillSpec] = useState<{
    title: string;
    category: "COMPLETED" | "NOT_COMPLETED" | "OVERDUE" | "PENDING_ACK" | "SUBDIVISION";
    targetDivisionCode?: string;
    targetSubdivisionCode?: string;
  } | null>(null);
  const [drillRows, setDrillRows] = useState<InductionRequestRow[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillSearch, setDrillSearch] = useState("");
  const [drillTotal, setDrillTotal] = useState(0);
  const [drillTotalPages, setDrillTotalPages] = useState(1);

  // Custom Report Builder
  const [showReportBuilder, setShowReportBuilder] = useState(false);
  const [catalog, setCatalog] = useState<CustomReportColumn[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [customPreview, setCustomPreview] = useState<{
    columns: CustomReportColumn[];
    rows: Record<string, string>[];
    total: number;
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  } | null>(null);
  const [savedReports, setSavedReports] = useState<SavedReportItem[]>([]);
  const [presetName, setPresetName] = useState("");
  const [runningCustom, setRunningCustom] = useState(false);
  const [exportingKind, setExportingKind] = useState<string | null>(null);

  // Backend pagination states for dashboard tables & modals
  const [refresherRows, setRefresherRows] = useState<any[]>([]);
  const [refresherLoading, setRefresherLoading] = useState(false);
  const [refresherPage, setRefresherPage] = useState(1);
  const [refresherLimit, setRefresherLimit] = useState(10);
  const [refresherTotal, setRefresherTotal] = useState(0);
  const [refresherTotalPages, setRefresherTotalPages] = useState(1);

  const [coverageRows, setCoverageRows] = useState<
    InductionDashboardResponse["divisionCoverage"]
  >([]);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [coveragePage, setCoveragePage] = useState(1);
  const [coverageLimit, setCoverageLimit] = useState(10);
  const [coverageTotal, setCoverageTotal] = useState(0);
  const [coverageTotalPages, setCoverageTotalPages] = useState(1);

  const [drillPage, setDrillPage] = useState(1);
  const [drillLimit, setDrillLimit] = useState(15);
  const [customPreviewPage, setCustomPreviewPage] = useState(1);
  const [customPreviewLimit, setCustomPreviewLimit] = useState(20);

  const dashboardFiltersPayload = useCallback(
    () => ({
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      divisionCode: divisionCode !== "ALL" ? divisionCode : undefined,
      subdivisionCode: subdivisionCode !== "ALL" ? subdivisionCode : undefined,
      employeeType,
      inductionType,
    }),
    [dateFrom, dateTo, divisionCode, subdivisionCode, employeeType, inductionType],
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getInductionDashboard({
        period,
        ...dashboardFiltersPayload(),
        coveragePage: 1,
        coverageLimit,
        refresherBucket,
        refresherPage: 1,
        refresherLimit,
      });
      setDashboard(res.data);
      setCoverageRows(res.data.divisionCoverage || []);
      setCoveragePage(res.data.divisionCoveragePagination?.page ?? 1);
      setCoverageTotal(res.data.divisionCoveragePagination?.total ?? 0);
      setCoverageTotalPages(res.data.divisionCoveragePagination?.totalPages ?? 1);

      setRefresherRows(res.data.upcomingRefreshers?.items || []);
      setRefresherPage(res.data.upcomingRefreshers?.pagination?.page ?? 1);
      setRefresherTotal(res.data.upcomingRefreshers?.pagination?.total ?? 0);
      setRefresherTotalPages(res.data.upcomingRefreshers?.pagination?.totalPages ?? 1);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load induction dashboard");
    } finally {
      setLoading(false);
    }
  }, [period, dashboardFiltersPayload, coverageLimit, refresherBucket, refresherLimit]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const fetchCoveragePage = useCallback(
    async (page: number, limit: number) => {
      setCoverageLoading(true);
      try {
        const res = await getInductionDashboardCoverage({
          ...dashboardFiltersPayload(),
          page,
          limit,
        });
        setCoverageRows(res.data || []);
        setCoveragePage(res.pagination?.page ?? page);
        setCoverageTotal(res.pagination?.total ?? 0);
        setCoverageTotalPages(res.pagination?.totalPages ?? 1);
      } catch (err: any) {
        toast.error(err?.message || "Failed to load division progress page");
      } finally {
        setCoverageLoading(false);
      }
    },
    [dashboardFiltersPayload],
  );

  const fetchRefresherPage = useCallback(
    async (bucket: "30" | "60" | "90" | "OVERDUE", page: number, limit: number) => {
      setRefresherLoading(true);
      try {
        const res = await getUpcomingInductionRefreshers({
          ...dashboardFiltersPayload(),
          bucket,
          page,
          limit,
        });
        setRefresherRows(res.data?.items || []);
        setRefresherPage(res.data?.pagination?.page ?? page);
        setRefresherTotal(res.data?.pagination?.total ?? 0);
        setRefresherTotalPages(res.data?.pagination?.totalPages ?? 1);
      } catch (err: any) {
        toast.error(err?.message || "Failed to load upcoming refreshers");
      } finally {
        setRefresherLoading(false);
      }
    },
    [dashboardFiltersPayload],
  );

  const loadDrilldownPage = useCallback(
    async (
      spec: NonNullable<typeof drillSpec>,
      page: number,
      limit: number,
      search: string,
    ) => {
      setDrillLoading(true);
      try {
        const res = await getInductionDashboardDrilldown({
          ...dashboardFiltersPayload(),
          category: spec.category,
          targetDivisionCode: spec.targetDivisionCode,
          targetSubdivisionCode: spec.targetSubdivisionCode,
          search: search.trim() || undefined,
          page,
          limit,
        });
        setDrillRows(res.data || []);
        setDrillPage(res.pagination?.page ?? page);
        setDrillTotal(res.pagination?.total ?? 0);
        setDrillTotalPages(res.pagination?.totalPages ?? 1);
      } catch (err: any) {
        toast.error(err?.message || "Failed to load employee details");
      } finally {
        setDrillLoading(false);
      }
    },
    [dashboardFiltersPayload],
  );

  useEffect(() => {
    if (!drillSpec) return;
    const t = setTimeout(() => {
      loadDrilldownPage(drillSpec, drillPage, drillLimit, drillSearch);
    }, 150);
    return () => clearTimeout(t);
  }, [drillSpec, drillPage, drillLimit, drillSearch, loadDrilldownPage]);

  const openDrilldown = (spec: NonNullable<typeof drillSpec>) => {
    setDrillRows([]);
    setDrillSearch("");
    setDrillPage(1);
    setDrillSpec(spec);
  };

  const openReportBuilder = async () => {
    setShowReportBuilder(true);
    try {
      const [catRes, savedRes] = await Promise.all([
        getCustomReportCatalog(),
        listSavedInductionReports(),
      ]);
      const cols = catRes.data || [];
      setCatalog(cols);
      if (selectedColumns.length === 0) {
        setSelectedColumns(
          cols.filter((c) => c.defaultSelected).map((c) => c.key),
        );
      }
      setSavedReports(savedRes.data || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load custom report catalog");
    }
  };

  const divisionOptions = useMemo(
    () => dashboard?.filterOptions?.divisions ?? [],
    [dashboard?.filterOptions?.divisions],
  );

  const subdivisionOptions = useMemo(() => {
    const subs = dashboard?.filterOptions?.subdivisions ?? [];
    if (divisionCode === "ALL") return subs;
    return subs.filter((s) => s.divisionCode === divisionCode);
  }, [dashboard?.filterOptions?.subdivisions, divisionCode]);

  const handleExportStandard = async (
    reportKind: "STANDARD" | "SUBDIVISION_WISE" | "HRBP_WISE",
  ) => {
    setExportingKind(reportKind);
    try {
      const blob = await exportStandardInductionExcel({
        reportKind,
        divisionCode: divisionCode !== "ALL" ? divisionCode : undefined,
        subdivisionCode: subdivisionCode !== "ALL" ? subdivisionCode : undefined,
        employeeType,
        inductionType,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      downloadBlobFile(blob, `induction-${reportKind.toLowerCase()}.xlsx`);
      toast.success("Excel report downloaded");
    } catch (err: any) {
      toast.error(err?.message || "Export failed");
    } finally {
      setExportingKind(null);
    }
  };

  const currentFiltersPayload = () => ({
    divisionCode: divisionCode !== "ALL" ? divisionCode : undefined,
    subdivisionCode: subdivisionCode !== "ALL" ? subdivisionCode : undefined,
    employeeType,
    inductionType,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  const handleRunCustom = async (
    format: "json" | "xlsx" | "csv",
    pageOverride?: number,
    limitOverride?: number,
  ) => {
    if (selectedColumns.length === 0) {
      toast.error("Select at least one column");
      return;
    }
    setRunningCustom(true);
    try {
      const targetPage = pageOverride ?? (format === "json" ? 1 : undefined);
      const targetLimit = limitOverride ?? (format === "json" ? customPreviewLimit : undefined);
      const res = await runCustomInductionReport({
        columns: selectedColumns,
        filters: currentFiltersPayload(),
        format,
        page: targetPage,
        limit: targetLimit,
      });
      if (format === "xlsx" || format === "csv") {
        downloadBlobFile(res as Blob, `induction-custom-report.${format}`);
        toast.success(`Downloaded ${format.toUpperCase()} report`);
      } else {
        setCustomPreview(res.data);
        setCustomPreviewPage(res.data?.pagination?.page ?? targetPage ?? 1);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to run custom report");
    } finally {
      setRunningCustom(false);
    }
  };

  const handleSavePreset = async () => {
    if (!presetName.trim()) {
      toast.error("Enter a report name");
      return;
    }
    try {
      await saveCustomInductionReport({
        name: presetName.trim(),
        config: { columns: selectedColumns, filters: currentFiltersPayload() },
      });
      setPresetName("");
      const savedRes = await listSavedInductionReports();
      setSavedReports(savedRes.data || []);
      toast.success("Custom report saved");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save report");
    }
  };

  const maxTrend = useMemo(() => {
    if (!dashboard?.trend.length) return 1;
    return Math.max(1, ...dashboard.trend.map((t) => t.total));
  }, [dashboard]);

  return (
    <div className="space-y-6">
      {/* Filters & Export Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  period === p
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {p.charAt(0) + p.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExportStandard("STANDARD")}
              disabled={Boolean(exportingKind)}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Excel (Standard)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExportStandard("SUBDIVISION_WISE")}
              disabled={Boolean(exportingKind)}
            >
              <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
              Sub-division Report
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExportStandard("HRBP_WISE")}
              disabled={Boolean(exportingKind)}
            >
              <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
              HRBP Report
            </Button>
            <Button size="sm" onClick={openReportBuilder}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Custom Report Builder
            </Button>
            <Button variant="ghost" size="sm" onClick={loadDashboard}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">From Date</label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">To Date</label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Division</label>
            <Select
              value={divisionCode}
              onValueChange={(v) => {
                setDivisionCode(v);
                setSubdivisionCode("ALL");
              }}
            >
              <SelectTrigger><SelectValue placeholder="All Divisions" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Divisions</SelectItem>
                {divisionOptions.map((d) => (
                  <SelectItem key={d.code} value={d.code}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Sub-division</label>
            <Select value={subdivisionCode} onValueChange={setSubdivisionCode}>
              <SelectTrigger><SelectValue placeholder="All Sub-divisions" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Sub-divisions</SelectItem>
                {subdivisionOptions.map((s) => (
                  <SelectItem key={s.code} value={s.code}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Staff Type</label>
              <Select value={employeeType} onValueChange={(v: any) => setEmployeeType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All</SelectItem>
                  <SelectItem value="LOCAL">Local</SelectItem>
                  <SelectItem value="EXPAT">Expat</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Induction</label>
              <Select value={inductionType} onValueChange={(v: any) => setInductionType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All</SelectItem>
                  <SelectItem value="NEW_JOINER">New Joiner</SelectItem>
                  <SelectItem value="REFRESHER">Refresher</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>

      {loading && !dashboard ? (
        <div className="flex h-48 items-center justify-center rounded-xl border bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        </div>
      ) : dashboard ? (
        <>
          {/* KPI Summary Cards (clickable drill-down) */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <button
              type="button"
              onClick={() =>
                openDrilldown({
                  title: "Completed Inductions",
                  category: "COMPLETED",
                })
              }
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-300 transition"
            >
              <p className="text-xs font-medium text-slate-500">Completed</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {dashboard.summary.completedTotal}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Local {dashboard.summary.completedLocal} · Expat {dashboard.summary.completedExpat}
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                openDrilldown({
                  title: "To Be Completed",
                  category: "NOT_COMPLETED",
                })
              }
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition"
            >
              <p className="text-xs font-medium text-slate-500">To Be Completed</p>
              <p className="mt-1 text-2xl font-bold text-indigo-700">
                {dashboard.summary.toBeCompletedTotal}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Local {dashboard.summary.toBeCompletedLocal} · Expat {dashboard.summary.toBeCompletedExpat}
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                openDrilldown({
                  title: "Overdue Inductions",
                  category: "OVERDUE",
                })
              }
              className="rounded-xl border border-red-200 bg-red-50/40 p-4 text-left hover:border-red-300 transition"
            >
              <p className="text-xs font-medium text-red-700">Overdue</p>
              <p className="mt-1 text-2xl font-bold text-red-700">
                {dashboard.summary.overdueTotal}
              </p>
              <p className="mt-1 text-xs text-red-600">Click to inspect list</p>
            </button>

            <button
              type="button"
              onClick={() =>
                openDrilldown({
                  title: "Pending Employee Acknowledgment",
                  category: "PENDING_ACK",
                })
              }
              className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-left hover:border-amber-300 transition"
            >
              <p className="text-xs font-medium text-amber-800">Pending Acknowledgment</p>
              <p className="mt-1 text-2xl font-bold text-amber-800">
                {dashboard.summary.pendingAcknowledgmentCount}
              </p>
              <p className="mt-1 text-xs text-amber-700">Completed awaiting sign-off</p>
            </button>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Refreshers Upcoming</p>
              <div className="mt-2 flex items-baseline gap-3">
                <div>
                  <span className="text-lg font-bold text-slate-900">
                    {dashboard.upcomingRefreshers.due30Count}
                  </span>
                  <span className="ml-1 text-[11px] text-slate-500">30d</span>
                </div>
                <div>
                  <span className="text-lg font-bold text-slate-900">
                    {dashboard.upcomingRefreshers.due60Count}
                  </span>
                  <span className="ml-1 text-[11px] text-slate-500">60d</span>
                </div>
                <div>
                  <span className="text-lg font-bold text-slate-900">
                    {dashboard.upcomingRefreshers.due90Count}
                  </span>
                  <span className="ml-1 text-[11px] text-slate-500">90d</span>
                </div>
              </div>
              <p className="mt-1 text-xs text-red-600">
                {dashboard.upcomingRefreshers.overdueCount} overdue refresher(s)
              </p>
            </div>
          </div>

          {/* Trend & Upcoming Refreshers */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Completions Trend ({period.toLowerCase()})
                  </h3>
                  <p className="text-xs text-slate-500">Local (teal) vs Expat (purple)</p>
                </div>
              </div>
              {dashboard.trend.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  No completions recorded in this period.
                </p>
              ) : (
                <div className="flex h-48 items-end gap-3 overflow-x-auto pt-4">
                  {dashboard.trend.map((t) => {
                    const hTotal = Math.max(8, Math.round((t.total / maxTrend) * 140));
                    const localH = Math.round((t.local / Math.max(1, t.total)) * hTotal);
                    const expatH = hTotal - localH;
                    return (
                      <div key={t.bucket} className="flex min-w-[44px] flex-col items-center gap-1">
                        <span className="text-[11px] font-semibold text-slate-700">{t.total}</span>
                        <div className="flex w-8 flex-col overflow-hidden rounded-t-md">
                          {expatH > 0 && (
                            <div
                              style={{ height: `${expatH}px` }}
                              className="bg-violet-600"
                              title={`Expat: ${t.expat}`}
                            />
                          )}
                          {localH > 0 && (
                            <div
                              style={{ height: `${localH}px` }}
                              className="bg-teal-600"
                              title={`Local: ${t.local}`}
                            />
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500">{t.bucket}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-semibold text-slate-900">Upcoming Refreshers</h3>
                <div className="flex gap-1">
                  {(
                    [
                      ["30", `30d (${dashboard.upcomingRefreshers.due30Count})`],
                      ["60", `60d (${dashboard.upcomingRefreshers.due60Count})`],
                      ["90", `90d (${dashboard.upcomingRefreshers.due90Count})`],
                      ["OVERDUE", `Overdue (${dashboard.upcomingRefreshers.overdueCount})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setRefresherBucket(k);
                        fetchRefresherPage(k, 1, refresherLimit);
                      }}
                      className={`rounded px-2.5 py-1 text-xs font-medium ${
                        refresherBucket === k
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Division / Sub</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Due Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {refresherLoading ? (
                      <TableRow>
                        <TableCell colSpan={4} className="py-6 text-center text-xs text-slate-400">
                          <Loader2 className="mx-auto h-4 w-4 animate-spin text-slate-400" />
                        </TableCell>
                      </TableRow>
                    ) : refresherRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-xs text-slate-400">
                          No refreshers in this window.
                        </TableCell>
                      </TableRow>
                    ) : (
                      refresherRows.map((r, idx) => (
                        <TableRow key={`${r.employeeId}-${idx}`}>
                          <TableCell className="text-xs font-medium">{r.employeeName}</TableCell>
                          <TableCell className="text-xs text-slate-600">
                            {r.divisionName} / {r.subdivisionName}
                          </TableCell>
                          <TableCell className="text-xs">{r.localOrExpat}</TableCell>
                          <TableCell className="text-xs">
                            <span className={r.isOverdue ? "font-semibold text-red-600" : ""}>
                              {formatShortDate(r.dueDate)}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              {refresherTotal > 0 && (
                <PaginationComponent
                  className="mt-3"
                  currentPage={refresherPage}
                  totalPages={refresherTotalPages}
                  itemsPerPage={refresherLimit}
                  totalItems={refresherTotal}
                  itemsPerPageOptions={[10, 20, 50]}
                  onPageChange={(page) => fetchRefresherPage(refresherBucket, page, refresherLimit)}
                  onItemsPerPageChange={(val) => {
                    setRefresherLimit(val);
                    fetchRefresherPage(refresherBucket, 1, val);
                  }}
                />
              )}
            </div>
          </div>

          {/* Division & Sub-division Coverage */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Division & Sub-Division Progress (Pending Listed First)
            </h3>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Division</TableHead>
                    <TableHead>Sub-division</TableHead>
                    <TableHead className="text-right">Local Done</TableHead>
                    <TableHead className="text-right">Expat Done</TableHead>
                    <TableHead className="text-right">Pending</TableHead>
                    <TableHead className="text-right">Overdue</TableHead>
                    <TableHead>Completion</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {coverageLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-sm text-slate-400">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" />
                      </TableCell>
                    </TableRow>
                  ) : coverageRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-sm text-slate-400">
                        No division induction records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    coverageRows.map((row) => (
                      <TableRow
                        key={`${row.divisionCode}-${row.subdivisionCode}`}
                        className="cursor-pointer hover:bg-slate-50"
                        onClick={() =>
                          openDrilldown({
                            title: `${row.divisionName} / ${row.subdivisionName}`,
                            category: "SUBDIVISION",
                            targetDivisionCode: row.divisionCode,
                            targetSubdivisionCode: row.subdivisionCode,
                          })
                        }
                      >
                        <TableCell className="font-medium">{row.divisionName}</TableCell>
                        <TableCell>{row.subdivisionName}</TableCell>
                        <TableCell className="text-right">{row.localDone}</TableCell>
                        <TableCell className="text-right">{row.expatDone}</TableCell>
                        <TableCell className="text-right font-semibold">
                          {row.toBeCompleted}
                        </TableCell>
                        <TableCell className="text-right text-red-600 font-semibold">
                          {row.overdue}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full bg-teal-600"
                                style={{ width: `${row.completionPercent}%` }}
                              />
                            </div>
                            <span className="text-xs font-medium">{row.completionPercent}%</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.status === "All completed" ? (
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                              All completed
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                              {row.toBeCompleted} pending
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            {coverageTotal > 0 && (
              <PaginationComponent
                className="mt-3"
                currentPage={coveragePage}
                totalPages={coverageTotalPages}
                itemsPerPage={coverageLimit}
                totalItems={coverageTotal}
                itemsPerPageOptions={[10, 20, 50]}
                onPageChange={(page) => fetchCoveragePage(page, coverageLimit)}
                onItemsPerPageChange={(val) => {
                  setCoverageLimit(val);
                  fetchCoveragePage(1, val);
                }}
              />
            )}
          </div>
        </>
      ) : null}

      {/* Drill-Down Modal (Backend Paginated) */}
      <Dialog open={Boolean(drillSpec)} onOpenChange={() => setDrillSpec(null)}>
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto">
          <DialogHeader className="flex flex-row items-center justify-between gap-3">
            <DialogTitle>{drillSpec?.title} ({drillTotal})</DialogTitle>
            <Input
              placeholder="Search name, ID, NIC..."
              value={drillSearch}
              onChange={(e) => {
                setDrillSearch(e.target.value);
                setDrillPage(1);
              }}
              className="h-8 w-56 text-xs"
            />
          </DialogHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Division / Sub-division</TableHead>
                <TableHead>HRBP</TableHead>
                <TableHead>Staff / Type</TableHead>
                <TableHead>Booking Status</TableHead>
                <TableHead>Induction Status</TableHead>
                <TableHead>Acknowledgment</TableHead>
                <TableHead>Due Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drillLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-xs text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" />
                  </TableCell>
                </TableRow>
              ) : drillRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-6 text-center text-xs text-slate-400">
                    No matching employee records found.
                  </TableCell>
                </TableRow>
              ) : (
                drillRows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.employeeName}</TableCell>
                    <TableCell className="text-xs">
                      {r.divisionName} / {r.subdivisionName}
                    </TableCell>
                    <TableCell className="text-xs">{r.hrbpName}</TableCell>
                    <TableCell className="text-xs">
                      {r.localOrExpat} · {r.inductionType === "NEW_JOINER" ? "New Joiner" : "Refresher"}
                    </TableCell>
                    <TableCell><BookingStatusBadge status={r.bookingStatus} /></TableCell>
                    <TableCell>
                      <EmployeeInductionStatusBadge status={r.employeeStatus} isOverdue={r.isOverdue} />
                    </TableCell>
                    <TableCell><AcknowledgmentStatusBadge status={r.acknowledgmentStatus} /></TableCell>
                    <TableCell className="text-xs">{formatShortDate(r.dueDate)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {drillTotal > 0 && (
            <PaginationComponent
              className="mt-3"
              currentPage={drillPage}
              totalPages={drillTotalPages}
              itemsPerPage={drillLimit}
              totalItems={drillTotal}
              itemsPerPageOptions={[10, 15, 25, 50]}
              onPageChange={setDrillPage}
              onItemsPerPageChange={(val) => {
                setDrillLimit(val);
                setDrillPage(1);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Custom Report Builder Dialog */}
      <Dialog open={showReportBuilder} onOpenChange={setShowReportBuilder}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Custom Induction Report Builder</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {savedReports.length > 0 && (
              <div className="rounded-lg border bg-slate-50 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-700">Saved Reports</p>
                <div className="flex flex-wrap gap-2">
                  {savedReports.map((sr) => (
                    <div
                      key={sr.id}
                      className="flex items-center gap-1 rounded-md border bg-white px-2.5 py-1 text-xs"
                    >
                      <button
                        type="button"
                        className="font-medium text-slate-800 hover:text-blue-600"
                        onClick={() => setSelectedColumns(sr.config.columns || [])}
                      >
                        {sr.name}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSavedInductionReport(sr.id);
                          setSavedReports((prev) => prev.filter((x) => x.id !== sr.id));
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700">
                Select Report Columns ({selectedColumns.length} selected)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 rounded-lg border p-3 max-h-56 overflow-y-auto">
                {catalog.map((col) => {
                  const checked = selectedColumns.includes(col.key);
                  return (
                    <label key={col.key} className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => {
                          setSelectedColumns((prev) =>
                            v ? [...prev, col.key] : prev.filter((k) => k !== col.key),
                          );
                        }}
                      />
                      <span>{col.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Preset name to save..."
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  className="w-56 h-8 text-xs"
                />
                <Button variant="outline" size="sm" onClick={handleSavePreset}>
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  Save
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRunCustom("json")}
                  disabled={runningCustom}
                >
                  <Filter className="mr-1.5 h-3.5 w-3.5" />
                  Preview
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRunCustom("csv")}
                  disabled={runningCustom}
                >
                  Download CSV
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleRunCustom("xlsx")}
                  disabled={runningCustom}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Download Excel
                </Button>
              </div>
            </div>

            {customPreview && (
              <div className="space-y-3">
                <div className="rounded-lg border overflow-x-auto max-h-72">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {customPreview.columns.map((c) => (
                          <TableHead key={c.key} className="text-xs whitespace-nowrap">
                            {c.label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customPreview.rows.map((row, i) => (
                        <TableRow key={i}>
                          {customPreview.columns.map((c) => (
                            <TableCell key={c.key} className="text-xs whitespace-nowrap">
                              {row[c.key] || "—"}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {customPreview.total > 0 && (
                  <PaginationComponent
                    currentPage={customPreview.pagination?.page ?? customPreviewPage}
                    totalPages={customPreview.pagination?.totalPages ?? 1}
                    itemsPerPage={customPreview.pagination?.limit ?? customPreviewLimit}
                    totalItems={customPreview.total}
                    itemsPerPageOptions={[10, 20, 50]}
                    onPageChange={(page) => handleRunCustom("json", page, customPreviewLimit)}
                    onItemsPerPageChange={(val) => {
                      setCustomPreviewLimit(val);
                      handleRunCustom("json", 1, val);
                    }}
                  />
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
