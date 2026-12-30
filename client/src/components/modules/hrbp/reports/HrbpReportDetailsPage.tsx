"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format, subDays } from "date-fns";
import { ArrowLeft, Download, Filter, Rows3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import ReusableTable from "@/components/modules/hrbp/ui/ReusableTable";
import { exportGenericExcel, exportGenericPdf } from "./hrbpReportsExporters";
import { REPORT_CARDS, type ReportKey } from "./reportCatalog";
import ApplyFiltersButton from "./ApplyFiltersButton";
import type { ReportsRouteKey } from "@/components/modules/reports/reportsRoleConfig";
import { getDivisions, getHrbpEmployeesList } from "@/api/hrbp";
import { getHrbpHeadEmployeesList } from "@/api/hrbp-head";
import {
  runReportMasterExcelExport,
  supportsMasterReportExport,
} from "@/components/modules/hrbp/utils/reportMasterExport";
import type {
  ReportListParams,
  ReportsListResponse,
} from "@/api/reportListParams";

type GenericRow = Record<string, any>;

type ReportFetcher = (
  params?: ReportListParams,
) => Promise<ReportsListResponse<GenericRow>>;

function isDivisionWiseReport(key: ReportKey) {
  return (
    key === "total" ||
    key === "visa" ||
    key === "landing" ||
    key === "approved" ||
    key === "monthVisa" ||
    key === "landingExpired" ||
    key === "monthLandingExpired" ||
    key === "landingReissued" ||
    key === "auditTurnaround" ||
    key.startsWith("division")
  );
}

type Props = {
  reportKey: ReportKey;
  routeKey: ReportsRouteKey;
  basePath: string;
  reportCards?: typeof REPORT_CARDS;
  fetchers: {
    total: ReportFetcher;
    division: ReportFetcher;
    visa: ReportFetcher;
    divisionVisa: ReportFetcher;
    landing: ReportFetcher;
    divisionLanding: ReportFetcher;
    approved: ReportFetcher;
    divisionApproved: ReportFetcher;
    monthVisa: ReportFetcher;
    landingExpired: ReportFetcher;
    monthLandingExpired: ReportFetcher;
    landingReissued: ReportFetcher;
    divisionLandingReissued: ReportFetcher;
    divisionOfferLetterIssued: ReportFetcher;
    divisionOfferLetterAccepted: ReportFetcher;
    auditTurnaround: ReportFetcher;
    genderWise: ReportFetcher;
    nationalityWise: ReportFetcher;
    ageWise: ReportFetcher;
    resignationWise: ReportFetcher;
    contractIssued: ReportFetcher;
    contractRenewalIssued: ReportFetcher;
  };
};

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];

const JOINED_STATUS_OPTIONS = ["Joined", "Not Joined"];

const RESIGNATION_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "PENDING_DIVISION_ER", label: "Pending Division ER" },
  { value: "PENDING_SUPERVISOR_APPROVAL", label: "Pending Supervisor Approval" },
  { value: "PENDING_DIVISION_HEAD_APPROVAL", label: "Pending Division Head Approval" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
];

const CONTRACT_TYPE_OPTIONS = [
  "General Employment Contract",
  "Central Team Contract",
  "Contract Acknowledgement",
];

const RECOMMENDED_ACTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "RENEW", label: "Renew" },
  { value: "RENEW_WITH_CHANGES", label: "Renew With Changes" },
  { value: "EXTEND", label: "Extend" },
  { value: "TERMINATE", label: "Terminate" },
  { value: "DISCONTINUE", label: "Discontinue" },
];

function isDateLikeKey(key: string) {
  const k = key.toLowerCase();
  return (
    k.includes("date") ||
    k.includes("timestamp") ||
    k.includes("at")
  );
}

function safeFormatDate(value: unknown, key?: string) {
  if (!value) return "-";
  const date = new Date(value as string | number | Date);
  if (Number.isNaN(date.getTime())) return String(value);
  const normalizedKey = (key ?? "").toLowerCase();
  if (normalizedKey.includes("timestamp")) {
    return format(date, "dd MMM yyyy, hh:mm a");
  }
  return format(date, "dd MMM yyyy");
}

function safeFormatHoursWithMins(value: unknown) {
  if (value === null || value === undefined || value === "") return "-";
  const num = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(num)) return String(value);

  const hours = num;
  const minutes = Math.round(hours * 60);

  const hoursStr = Number.isInteger(hours) ? String(hours) : hours.toFixed(2);
  return `${hoursStr} (${minutes} mins)`;
}

export default function HrbpReportDetailsPage({
  reportKey,
  routeKey,
  basePath,
  reportCards,
  fetchers,
}: Props) {
  const router = useRouter();
  const cards = reportCards ?? REPORT_CARDS;
  const reportMeta = cards.find((r) => r.key === reportKey);
  const showDivisionFilters = isDivisionWiseReport(reportKey);

  const now = new Date();
  const [month, setMonth] = useState(format(now, "yyyy-MM"));
  const [fromDate, setFromDate] = useState(format(subDays(now, 30), "yyyy-MM-dd"));
  const [toDate, setToDate] = useState(format(now, "yyyy-MM-dd"));
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [subDivisionFilter, setSubDivisionFilter] = useState("all");
  const [divisionOptions, setDivisionOptions] = useState<string[]>(["all"]);
  const [divisionLabels, setDivisionLabels] = useState<Record<string, string>>({});
  const [subdivisionOptions, setSubdivisionOptions] = useState<string[]>(["all"]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [genderFilter, setGenderFilter] = useState("all");
  const [nationalityFilter, setNationalityFilter] = useState("all");
  const [nationalityOptions, setNationalityOptions] = useState<string[]>(["all"]);
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [resignationStatusFilter, setResignationStatusFilter] = useState("all");
  const [joinedStatusFilter, setJoinedStatusFilter] = useState("all");
  const [contractTypeFilter, setContractTypeFilter] = useState("all");
  const [recommendedActionFilter, setRecommendedActionFilter] = useState("all");

  const [rows, setRows] = useState<GenericRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!showDivisionFilters) return;
    let cancelled = false;
    const loadDivisions = async () => {
      try {
        const [listRes, divisionsRes] = await Promise.all([
          routeKey === "hrbp-head"
            ? getHrbpHeadEmployeesList({ page: 1, limit: 1, includeFilterOptions: true })
            : getHrbpEmployeesList({ page: 1, limit: 1, includeFilterOptions: true }),
          getDivisions(),
        ]);
        const opts = (listRes as { data?: { filterOptions?: { divisions?: string[] } } })
          ?.data?.filterOptions;
        const divisionCodes = opts?.divisions ?? [];
        if (!cancelled) {
          setDivisionOptions(["all", ...divisionCodes]);
          const labels = ((divisionsRes as any)?.data ?? []).reduce(
            (acc: Record<string, string>, item: any) => {
              const code = item?.divisionCode;
              const name = item?.divisionName ?? item?.companyName;
              if (code && name) acc[code] = name;
              return acc;
            },
            {},
          );
          setDivisionLabels(labels);
        }
      } catch {
        // Keep fallback options
      }
    };
    void loadDivisions();
    return () => {
      cancelled = true;
    };
  }, [routeKey, showDivisionFilters]);

  useEffect(() => {
    if (!showDivisionFilters) return;
    let cancelled = false;
    const loadSubdivisions = async () => {
      try {
        const params = {
          page: 1,
          limit: 5000,
          ...(divisionFilter !== "all" ? { divisionCode: divisionFilter } : {}),
        };
        const res =
          routeKey === "hrbp-head"
            ? await getHrbpHeadEmployeesList(params)
            : await getHrbpEmployeesList(params);
        const items = (res as { data?: { items?: Array<Record<string, unknown>> } })?.data?.items ?? [];
        const subdivisions = Array.from(
          new Set(
            items
              .map((item) => {
                const v =
                  (item.subDivisionCode as string | undefined) ??
                  (item.subdivisionCode as string | undefined);
                return typeof v === "string" ? v : undefined;
              })
              .filter((v): v is string => Boolean(v && v.trim())),
          ),
        ).sort((a, b) => a.localeCompare(b));
        if (!cancelled) {
          setSubdivisionOptions(["all", ...subdivisions]);
          if (
            subDivisionFilter !== "all" &&
            !subdivisions.includes(subDivisionFilter)
          ) {
            setSubDivisionFilter("all");
          }
        }
      } catch {
        if (!cancelled) setSubdivisionOptions(["all"]);
      }
    };
    void loadSubdivisions();
    return () => {
      cancelled = true;
    };
  }, [routeKey, showDivisionFilters, divisionFilter, subDivisionFilter]);

  useEffect(() => {
    if (reportKey !== "nationalityWise") return;
    let cancelled = false;
    const loadNationalities = async () => {
      try {
        const res = await fetchers.nationalityWise({ all: true });
        const items = res.data?.items ?? [];
        const byNormalizedKey = new Map<string, string>();
        for (const item of items) {
          const raw = item.nationality;
          if (!raw || !String(raw).trim()) continue;
          const trimmed = String(raw).trim();
          const key = trimmed.toLowerCase();
          if (!byNormalizedKey.has(key)) {
            const titleCased = trimmed.replace(
              /\w\S*/g,
              (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
            );
            byNormalizedKey.set(key, titleCased);
          }
        }
        const values = Array.from(byNormalizedKey.values()).sort((a, b) =>
          a.localeCompare(b),
        );
        if (!cancelled) setNationalityOptions(["all", ...values]);
      } catch {
        if (!cancelled) setNationalityOptions(["all"]);
      }
    };
    void loadNationalities();
    return () => {
      cancelled = true;
    };
  }, [reportKey, routeKey]);

  const buildListParams = (opts?: {
    page?: number;
    limit?: number;
    all?: boolean;
  }): ReportListParams => {
    const params: ReportListParams = {
      page: opts?.page ?? currentPage,
      limit: opts?.limit ?? pageSize,
      search: search.trim() || undefined,
      from: fromDate,
      to: toDate,
      month,
      all: opts?.all,
    };
    if (showDivisionFilters) {
      params.divisionCode = divisionFilter;
      params.subDivisionCode = subDivisionFilter;
    }
    if (reportKey === "genderWise" && genderFilter !== "all") {
      params.gender = genderFilter;
    }
    if (reportKey === "nationalityWise" && nationalityFilter !== "all") {
      params.nationality = nationalityFilter;
    }
    if (reportKey === "ageWise") {
      if (minAge.trim()) params.minAge = minAge.trim();
      if (maxAge.trim()) params.maxAge = maxAge.trim();
    }
    if (reportKey === "resignationWise" && resignationStatusFilter !== "all") {
      params.status = resignationStatusFilter;
    }
    if (
      reportKey === "divisionOfferLetterIssued" &&
      joinedStatusFilter !== "all"
    ) {
      params.joinedStatus = joinedStatusFilter;
    }
    if (reportKey === "contractIssued" && contractTypeFilter !== "all") {
      params.contractType = contractTypeFilter;
    }
    if (
      reportKey === "contractRenewalIssued" &&
      recommendedActionFilter !== "all"
    ) {
      params.recommendedAction = recommendedActionFilter;
    }
    return params;
  };

  const fetchReport = async (opts?: {
    page?: number;
    limit?: number;
    all?: boolean;
  }) => {
    const params = buildListParams(opts);
    if (reportKey === "total") return fetchers.total(params);
    if (reportKey === "division") return fetchers.division(params);
    if (reportKey === "visa") return fetchers.visa(params);
    if (reportKey === "divisionVisa") return fetchers.divisionVisa(params);
    if (reportKey === "landing") return fetchers.landing(params);
    if (reportKey === "divisionLanding") return fetchers.divisionLanding(params);
    if (reportKey === "approved") return fetchers.approved(params);
    if (reportKey === "divisionApproved") return fetchers.divisionApproved(params);
    if (reportKey === "monthVisa") return fetchers.monthVisa(params);
    if (reportKey === "landingExpired") return fetchers.landingExpired(params);
    if (reportKey === "monthLandingExpired") {
      return fetchers.monthLandingExpired(params);
    }
    if (reportKey === "landingReissued") return fetchers.landingReissued(params);
    if (reportKey === "divisionLandingReissued") {
      return fetchers.divisionLandingReissued(params);
    }
    if (reportKey === "divisionOfferLetterIssued") {
      return fetchers.divisionOfferLetterIssued(params);
    }
    if (reportKey === "divisionOfferLetterAccepted") {
      return fetchers.divisionOfferLetterAccepted(params);
    }
    if (reportKey === "genderWise") return fetchers.genderWise(params);
    if (reportKey === "nationalityWise") return fetchers.nationalityWise(params);
    if (reportKey === "ageWise") return fetchers.ageWise(params);
    if (reportKey === "resignationWise") return fetchers.resignationWise(params);
    if (reportKey === "contractIssued") return fetchers.contractIssued(params);
    if (reportKey === "contractRenewalIssued") {
      return fetchers.contractRenewalIssued(params);
    }
    return fetchers.auditTurnaround(params);
  };

  const loadData = async (opts?: { page?: number; limit?: number }) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchReport(opts);
      const payload = res.data;
      setRows(payload?.items ?? []);
      setTotalCount(payload?.total ?? 0);
      setCurrentPage(payload?.page ?? 1);
      setTotalPages(Math.max(1, payload?.totalPages ?? 1));
      if (opts?.limit) setPageSize(opts.limit);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load report data");
      setRows([]);
      setTotalCount(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  const loadAllForExport = async () => {
    const res = await fetchReport({ all: true });
    return res.data?.items ?? [];
  };

  const handleDownloadExcel = async () => {
    try {
      setIsExporting(true);
      if (supportsMasterReportExport(reportKey)) {
        await runReportMasterExcelExport({
          routeKey,
          reportKey,
          fromDate,
          toDate,
          search,
          divisionFilter,
          subDivisionFilter,
          loadAllRows: loadAllForExport,
        });
        return;
      }

      const allRows = await loadAllForExport();
      exportGenericExcel(allRows, `${reportKey}_report.xlsx`);
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
    void loadData({ page: 1 });
  }, [reportKey]);

  const handleApplyFilters = () => {
    setCurrentPage(1);
    void loadData({ page: 1 });
  };

  const columns = useMemo(() => {
    const sample = rows[0] ?? {};
    return Object.keys(sample).map((key) => ({
      key,
      header: key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase()),
      render: (row: GenericRow) =>
        isDateLikeKey(key) ? (
          safeFormatDate(row[key], key)
        ) : key.toLowerCase().includes("hours") ? (
          safeFormatHoursWithMins(row[key])
        ) : (
          String(row[key] ?? "-")
        ),
    }));
  }, [rows]);

  if (!reportMeta) {
    return (
      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardContent className="p-6 space-y-4">
          <p className="text-sm text-slate-600">
            This report is not available for your role.
          </p>
          <Button variant="outline" onClick={() => router.push(basePath)}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Reports
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="bg-linear-to-r from-blue-700 to-indigo-700 px-5 py-4 md:px-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(basePath)}
            className="w-fit text-white hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Cards
          </Button>
        </div>
        <div className="p-5 md:p-6">
          {loading ? (
            <div className="space-y-6">
              <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                <div className="space-y-3 flex-1 min-w-0">
                  <Skeleton className="h-8 w-[min(100%,28rem)] rounded-lg" />
                  <Skeleton className="h-4 w-full max-w-2xl rounded-lg" />
                  <Skeleton className="h-4 w-full max-w-xl rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-3 xl:min-w-75 w-full xl:w-auto">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <Skeleton className="h-3 w-24 rounded-md" />
                    <Skeleton className="h-7 w-16 rounded-md" />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <Skeleton className="h-3 w-14 rounded-md" />
                    <Skeleton className="h-7 w-20 rounded-md" />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-9 w-36 rounded-md" />
                <Skeleton className="h-9 w-32 rounded-md" />
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                <div className="space-y-2">
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                    {reportMeta?.title ?? "Report Details"}
                  </h1>
                  <p className="text-sm text-slate-600">{reportMeta?.description}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 xl:min-w-75">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Total rows</p>
                    <p className="text-xl font-bold text-slate-900">{totalCount.toLocaleString()}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Page</p>
                    <p className="text-xl font-bold text-slate-900">{currentPage} / {totalPages}</p>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  className="border-primary/30 hover:bg-primary/10"
                  disabled={isExporting}
                  onClick={() => void handleDownloadExcel()}
                >
                  <Download className="h-4 w-4 mr-2" />
                  {isExporting ? "Exporting..." : "Download Excel"}
                </Button>
                <Button
                  variant="outline"
                  className="border-primary/30 hover:bg-primary/10"
                  onClick={async () => {
                    const allRows = await loadAllForExport();
                    exportGenericPdf(
                      allRows,
                      reportMeta?.title ?? reportKey,
                      `${reportKey}_report.pdf`,
                    );
                  }}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardContent className="p-4 md:p-6 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 relative">
            {loading && (
              <div
                className="absolute inset-0 z-10 rounded-2xl bg-white/60 backdrop-blur-[2px] flex items-center justify-center pointer-events-auto"
                aria-hidden
              >
                <span className="text-xs font-medium text-primary animate-pulse">Loading report…</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-3">
              <Filter className="h-4 w-4" />
              Filters
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
              <div className="xl:col-span-2">
                <label className="text-xs text-slate-500 mb-1 block">Search</label>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search in report..."
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                />
              </div>
              {showDivisionFilters && (
                <>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Division</label>
                    <select
                      value={divisionFilter}
                      onChange={(e) => {
                        setDivisionFilter(e.target.value);
                        setSubDivisionFilter("all");
                      }}
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                    >
                      {divisionOptions.map((code) => (
                        <option key={code} value={code}>
                          {code === "all" ? "All divisions" : (divisionLabels[code] ?? code)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Subdivision</label>
                    <select
                      value={subDivisionFilter}
                      onChange={(e) => setSubDivisionFilter(e.target.value)}
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                    >
                      {subdivisionOptions.map((code) => (
                        <option key={code} value={code}>
                          {code === "all" ? "All subdivisions" : code}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              {reportKey === "genderWise" && (
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Gender</label>
                  <select
                    value={genderFilter}
                    onChange={(e) => setGenderFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                  >
                    <option value="all">All genders</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g.charAt(0) + g.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {reportKey === "nationalityWise" && (
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Nationality</label>
                  <select
                    value={nationalityFilter}
                    onChange={(e) => setNationalityFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                  >
                    {nationalityOptions.map((n) => (
                      <option key={n} value={n}>
                        {n === "all" ? "All nationalities" : n}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {reportKey === "ageWise" && (
                <>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Min age</label>
                    <input
                      type="number"
                      min={0}
                      value={minAge}
                      onChange={(e) => setMinAge(e.target.value)}
                      placeholder="e.g. 18"
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">Max age</label>
                    <input
                      type="number"
                      min={0}
                      value={maxAge}
                      onChange={(e) => setMaxAge(e.target.value)}
                      placeholder="e.g. 60"
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                    />
                  </div>
                </>
              )}
              {reportKey === "resignationWise" && (
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Status</label>
                  <select
                    value={resignationStatusFilter}
                    onChange={(e) => setResignationStatusFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                  >
                    <option value="all">All statuses</option>
                    {RESIGNATION_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {reportKey === "divisionOfferLetterIssued" && (
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Joined status</label>
                  <select
                    value={joinedStatusFilter}
                    onChange={(e) => setJoinedStatusFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                  >
                    <option value="all">All</option>
                    {JOINED_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {reportKey === "contractIssued" && (
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Contract type</label>
                  <select
                    value={contractTypeFilter}
                    onChange={(e) => setContractTypeFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                  >
                    <option value="all">All contract types</option>
                    {CONTRACT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {reportKey === "contractRenewalIssued" && (
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Recommended action</label>
                  <select
                    value={recommendedActionFilter}
                    onChange={(e) => setRecommendedActionFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                  >
                    <option value="all">All actions</option>
                    {RECOMMENDED_ACTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="text-xs text-slate-500 mb-1 block">From date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1 block">To date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1 block">Month</label>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full bg-white"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-slate-600 min-h-5">
              <Rows3 className="h-4 w-4 shrink-0" />
              {loading ? (
                <Skeleton className="h-4 w-28 rounded-md inline-block" />
              ) : (
                <span>
                  {totalCount.toLocaleString()} rows
                  {totalCount > rows.length
                    ? ` (showing ${rows.length} on this page)`
                    : ""}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setPageSize(next);
                  setCurrentPage(1);
                  void loadData({ page: 1, limit: next });
                }}
                className="border border-slate-300 rounded-lg px-2 py-2 text-sm bg-white"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}/page
                  </option>
                ))}
              </select>
              <ApplyFiltersButton
                loading={loading}
                onClick={handleApplyFilters}
              />
            </div>
          </div>

          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-0 bg-white border-b border-slate-200">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={`h-${i}`} className="h-10 px-3 sm:px-4 flex items-center">
                    <Skeleton className="h-3 w-[70%] max-w-20 rounded-md" />
                  </div>
                ))}
              </div>
              {Array.from({ length: 10 }).map((_, r) => (
                <div
                  key={`r-${r}`}
                  className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-0 border-b border-slate-100 last:border-b-0 bg-white"
                >
                  {Array.from({ length: 8 }).map((__, c) => (
                    <div key={`c-${r}-${c}`} className="h-12 px-3 sm:px-4 flex items-center">
                      <Skeleton
                        className="h-3 rounded-md"
                        style={{ width: `${45 + ((r + c * 3) % 5) * 8}%` }}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <ReusableTable
              loading={false}
              data={rows}
              columns={columns as any}
              keyExtractor={(row: any, i?: any) => String(row.itemNo ?? row.id ?? `${i ?? ""}-${row.employeeNo ?? ""}`)}
              emptyMessage="No data for current filters"
              striped
            />
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              className="border-slate-300"
              disabled={loading || currentPage <= 1}
              onClick={() => {
                const next = Math.max(1, currentPage - 1);
                setCurrentPage(next);
                void loadData({ page: next });
              }}
            >
              Previous
            </Button>
            {loading ? (
              <Skeleton className="h-4 w-28 rounded-md" />
            ) : (
              <span className="text-sm text-gray-600">
                Page {currentPage} of {totalPages}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              className="border-slate-300"
              disabled={loading || currentPage >= totalPages}
              onClick={() => {
                const next = Math.min(totalPages, currentPage + 1);
                setCurrentPage(next);
                void loadData({ page: next });
              }}
            >
              Next
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

