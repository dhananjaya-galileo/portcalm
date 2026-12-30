"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CalendarClock,
  CalendarX,
  ClipboardCheck,
  FileClock,
  FileInput,
  Hourglass,
  RotateCcw,
  Search,
  ShieldCheck,
  Stamp,
  UserCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  exportClientServiceRenewalsReport,
  getClientServiceRenewalsReport,
  type ClientServiceRenewalsReport,
  type RenewalStage,
} from "@/api/client-service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HrStatCard } from "@/components/modules/hrbp/HrStatCard";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { ScopeFilters, useAssignedScope } from "./ScopeFilters";
import { ReportActions, reportTodayKey, usePersistedFilters } from "./reportKit";
import {
  useClientServiceBasePath,
  ErrorNotice,
  PageHeader,
  formatDate,
  humanize,
  useDebouncedValue,
} from "./shared";

const STAGE_META: Record<
  RenewalStage,
  { label: string; description: string; icon: LucideIcon; tone: string }
> = {
  RV_EXPIRED: {
    label: "RV Expired",
    description: "Residence visa already expired",
    icon: CalendarX,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  RV_EXPIRING: {
    label: "RV Expiring",
    description: "Within the expiry window",
    icon: CalendarClock,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  PENDING_DIVISION_SUBMIT: {
    label: "Pending Division Submission",
    description: "Due, renewal not submitted",
    icon: FileInput,
    tone: "bg-orange-100 text-orange-700 border-orange-200",
  },
  PENDING_DIVISION_HEAD: {
    label: "Division Head Approval",
    description: "Waiting on Division Head",
    icon: UserCheck,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  PENDING_VISA_REVIEW: {
    label: "Visa Review",
    description: "With Visa Reviewer",
    icon: FileClock,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  PENDING_VISA_APPROVAL: {
    label: "Visa Approval",
    description: "With Visa Approver",
    icon: ClipboardCheck,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  PENDING_VISA_HEAD: {
    label: "Visa Head",
    description: "With Visa Team Head",
    icon: ShieldCheck,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  PENDING_OTHER_APPROVAL: {
    label: "Other Approval",
    description: "Other configured approver",
    icon: Building2,
    tone: "bg-indigo-100 text-indigo-700 border-indigo-200",
  },
  CORRECTION_WITH_DIVISION: {
    label: "Correction with Division",
    description: "Sent back, awaiting resubmission",
    icon: RotateCcw,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  PENDING_VISA_TEAM: {
    label: "Visa Team Process",
    description: "Approved, with Visa Team",
    icon: Hourglass,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  PENDING_PCEC: {
    label: "Pending PCEC",
    description: "Submitted to PCEC",
    icon: Stamp,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  PENDING_DIE: {
    label: "Pending DIE",
    description: "Submitted to DIE",
    icon: Stamp,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  RENEWED: {
    label: "Renewed",
    description: "New RV issued",
    icon: BadgeCheck,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
};

const STAGE_GROUPS: { title: string; stages: RenewalStage[] }[] = [
  {
    title: "RV Expiry",
    stages: ["RV_EXPIRED", "RV_EXPIRING", "PENDING_DIVISION_SUBMIT", "RENEWED"],
  },
  {
    title: "Renewal Approval",
    stages: [
      "PENDING_DIVISION_HEAD",
      "PENDING_VISA_REVIEW",
      "PENDING_VISA_APPROVAL",
      "PENDING_VISA_HEAD",
      "PENDING_OTHER_APPROVAL",
      "CORRECTION_WITH_DIVISION",
    ],
  },
  {
    title: "Processing",
    stages: ["PENDING_VISA_TEAM", "PENDING_PCEC", "PENDING_DIE"],
  },
];

const EXPIRY_WINDOWS = [30, 42, 60, 90, 180];
const FILTERS_KEY = "client-service:renewals:filters";

type View = "all" | "month" | "day";

interface Filters {
  divisionCode: string;
  subDivisionCode: string;
  nationality: string;
  stage: string;
  search: string;
  expiryWindowDays: number;
  view: View;
  month: string;
  day: string;
}

const DEFAULT_FILTERS: Filters = {
  divisionCode: "all",
  subDivisionCode: "all",
  nationality: "all",
  stage: "all",
  search: "",
  expiryWindowDays: 42,
  view: "all",
  month: reportTodayKey().slice(0, 7),
  day: reportTodayKey(),
};

function expiryText(days: number | null) {
  if (days === null) return null;
  if (days < 0) return { text: `Expired ${-days} d ago`, cls: "font-semibold text-red-600" };
  if (days === 0) return { text: "Expires today", cls: "font-semibold text-red-600" };
  return {
    text: `${days} d left`,
    cls: days <= 14 ? "font-medium text-amber-600" : "text-gray-600",
  };
}

export default function ClientServiceRenewalsReportView() {
  const router = useRouter();
  const basePath = useClientServiceBasePath();
  const scope = useAssignedScope();

  const {
    filters,
    setFilters,
    loaded: filtersLoaded,
  } = usePersistedFilters<Filters>(FILTERS_KEY, DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [refreshTick, setRefreshTick] = useState(0);

  const [report, setReport] = useState<ClientServiceRenewalsReport | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const debouncedSearch = useDebouncedValue(filters.search);
  const exportParams = {
    divisionCode: filters.divisionCode,
    subDivisionCode: filters.subDivisionCode,
    nationality: filters.nationality,
    stage: filters.stage,
    search: debouncedSearch.trim(),
    expiryWindowDays: filters.expiryWindowDays,
    view: filters.view,
    date:
      filters.view === "month"
        ? filters.month
        : filters.view === "day"
          ? filters.day
          : undefined,
  };
  const requestKey = JSON.stringify({ ...exportParams, page, limit, refreshTick });
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!filtersLoaded) return;
    let cancelled = false;
    const params = JSON.parse(requestKey);
    delete params.refreshTick;
    getClientServiceRenewalsReport(params)
      .then((res) => {
        if (cancelled) return;
        setReport(res);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoadedKey(requestKey));
    return () => {
      cancelled = true;
    };
  }, [requestKey, filtersLoaded]);

  const hasActiveFilters =
    JSON.stringify({ ...filters, month: "", day: "" }) !==
    JSON.stringify({ ...DEFAULT_FILTERS, month: "", day: "" });
  const selectedStage = filters.stage === "all" ? null : (filters.stage as RenewalStage);

  const timelineMax = Math.max(1, ...(report?.timeline ?? []).map((t) => t.expiring));

  return (
    <div>
      <PageHeader
        title="RV Renewals"
        description="RVs expiring or expired, renewals due from the division, and where each submitted renewal is — approval, correction, Visa Team, PCEC or DIE."
        actions={
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportClientServiceRenewalsReport(exportParams, format)}
            filePrefix="rv_renewals"
          />
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={filters.search}
            onChange={(e) => updateFilter("search", e.target.value)}
            placeholder="Name, passport or employee no."
            className="pl-9"
          />
        </div>
        <ScopeFilters
          scope={scope}
          divisionCode={filters.divisionCode}
          subDivisionCode={filters.subDivisionCode}
          onDivisionChange={(v) => updateFilter("divisionCode", v)}
          onSubDivisionChange={(v) => updateFilter("subDivisionCode", v)}
          nationality={filters.nationality}
          onNationalityChange={(v) => updateFilter("nationality", v)}
        />
        <Select
          value={String(filters.expiryWindowDays)}
          onValueChange={(v) => updateFilter("expiryWindowDays", Number(v))}
        >
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder="Expiring window" />
          </SelectTrigger>
          <SelectContent>
            {EXPIRY_WINDOWS.map((d) => (
              <SelectItem key={d} value={String(d)}>
                Expiring in {d} days{d === 42 ? " (6 wks)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.view} onValueChange={(v) => updateFilter("view", v as View)}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="View" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All expiry dates</SelectItem>
            <SelectItem value="month">Expiring in month</SelectItem>
            <SelectItem value="day">Expiring on day</SelectItem>
          </SelectContent>
        </Select>
        {filters.view === "month" && (
          <Input
            type="month"
            value={filters.month}
            onChange={(e) => e.target.value && updateFilter("month", e.target.value)}
            className="w-full sm:w-44"
          />
        )}
        {filters.view === "day" && (
          <Input
            type="date"
            value={filters.day}
            onChange={(e) => e.target.value && updateFilter("day", e.target.value)}
            className="w-full sm:w-44"
          />
        )}
        {hasActiveFilters && (
          <Button
            variant="ghost"
            className="gap-1"
            onClick={() => {
              setFilters(DEFAULT_FILTERS);
              setPage(1);
            }}
          >
            <X className="h-4 w-4" /> Clear filters
          </Button>
        )}
        {report && (
          <span className="text-xs text-gray-500 sm:ml-auto">
            {report.totalEmployees} employees · as of{" "}
            {new Date(report.generatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {error && <ErrorNotice message={error} />}

      {STAGE_GROUPS.map((group) => (
        <section key={group.title} className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            {group.title}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {group.stages.map((stage) => {
              const meta = STAGE_META[stage];
              return (
                <HrStatCard
                  key={stage}
                  title={meta.label}
                  description={meta.description}
                  value={String(report?.totals[stage] ?? 0)}
                  icon={meta.icon}
                  highlight={selectedStage === stage}
                  clickable
                  onClick={() =>
                    updateFilter("stage", selectedStage === stage ? "all" : stage)
                  }
                />
              );
            })}
          </div>
        </section>
      ))}

      {filters.view !== "day" && (
        <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm">
          <h2 className="border-b border-gray-200 px-5 py-3 text-base font-semibold text-gray-900">
            {filters.view === "month"
              ? `RV Expiry by Day — ${filters.month}`
              : "RV Expiry by Month"}
          </h2>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-2">{filters.view === "month" ? "Day" : "Month"}</th>
                  <th className="px-5 py-2 text-right">RVs Expiring</th>
                  <th className="px-5 py-2 text-right">Renewal In Progress</th>
                  <th className="px-5 py-2 text-right">Not Yet Submitted</th>
                  <th className="hidden px-5 py-2 md:table-cell" aria-hidden />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {report?.timeline.length ? (
                  report.timeline.map((t) => (
                    <tr
                      key={t.period}
                      className="cursor-pointer hover:bg-gray-50"
                      title={filters.view === "month" ? "Open that day" : "Open that month"}
                      onClick={() => {
                        setPage(1);
                        setFilters((f) =>
                          f.view === "month"
                            ? { ...f, view: "day", day: t.period }
                            : { ...f, view: "month", month: t.period },
                        );
                      }}
                    >
                      <td className="px-5 py-2 font-medium">
                        {filters.view === "month" ? formatDate(t.period) : t.period}
                      </td>
                      <td className="px-5 py-2 text-right">{t.expiring}</td>
                      <td className="px-5 py-2 text-right">{t.inProgress}</td>
                      <td
                        className={`px-5 py-2 text-right ${t.notSubmitted ? "font-medium text-orange-600" : ""}`}
                      >
                        {t.notSubmitted}
                      </td>
                      <td className="hidden w-1/3 px-5 py-2 md:table-cell">
                        <div className="flex h-2 overflow-hidden rounded bg-gray-100">
                          <div
                            className="bg-blue-500"
                            style={{ width: `${(t.inProgress / timelineMax) * 100}%` }}
                          />
                          <div
                            className="bg-orange-500"
                            style={{ width: `${(t.notSubmitted / timelineMax) * 100}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-gray-500">
                      {report ? "No RV expiries for this period." : "Loading…"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm">
        <h2 className="border-b border-gray-200 px-5 py-3 text-base font-semibold text-gray-900">
          By Sub-Division
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2">Division</th>
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2 text-right">Expired</th>
                <th className="px-5 py-2 text-right">Expiring</th>
                <th className="px-5 py-2 text-right">Not Submitted</th>
                <th className="px-5 py-2 text-right">Approval</th>
                <th className="px-5 py-2 text-right">Correction</th>
                <th className="px-5 py-2 text-right">Visa Team</th>
                <th className="px-5 py-2 text-right">PCEC</th>
                <th className="px-5 py-2 text-right">DIE</th>
                <th className="px-5 py-2 text-right">Renewed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!report ? (
                <tr>
                  <td colSpan={11} className="px-5 py-6 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              ) : report.subDivisions.length ? (
                report.subDivisions.map((s) => {
                  const c = s.counts;
                  return (
                    <tr key={s.subDivisionCode}>
                      <td className="px-5 py-2">{s.divisionName}</td>
                      <td className="px-5 py-2">
                        {s.subDivisionName}
                        <span className="ml-1 text-xs text-gray-500">({s.subDivisionCode})</span>
                      </td>
                      <td className="px-5 py-2 text-right">{c.RV_EXPIRED}</td>
                      <td className="px-5 py-2 text-right">{c.RV_EXPIRING}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_DIVISION_SUBMIT}</td>
                      <td className="px-5 py-2 text-right">
                        {c.PENDING_DIVISION_HEAD +
                          c.PENDING_VISA_REVIEW +
                          c.PENDING_VISA_APPROVAL +
                          c.PENDING_VISA_HEAD +
                          c.PENDING_OTHER_APPROVAL}
                      </td>
                      <td className="px-5 py-2 text-right">{c.CORRECTION_WITH_DIVISION}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_VISA_TEAM}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_PCEC}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_DIE}</td>
                      <td className="px-5 py-2 text-right">{c.RENEWED}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={11} className="px-5 py-6 text-center text-gray-500">
                    Nothing due or in progress in your sub-divisions for these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-3">
          <h2 className="text-base font-semibold text-gray-900">
            Employees
            {selectedStage && (
              <span className="ml-2 text-sm font-normal text-gray-500">
                — {STAGE_META[selectedStage].label}
              </span>
            )}
          </h2>
          <Select value={filters.stage} onValueChange={(v) => updateFilter("stage", v)}>
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STAGE_GROUPS.flatMap((g) => g.stages).map((s) => (
                <SelectItem key={s} value={s}>
                  {STAGE_META[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2">Employee</th>
                <th className="px-5 py-2">Nationality</th>
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2">RV Expiry</th>
                <th className="px-5 py-2">Status</th>
                <th className="px-5 py-2">Details</th>
                <th className="px-5 py-2 text-right">Waiting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report?.rows.map((r) => {
                const exp = expiryText(r.daysToExpiry);
                return (
                  <tr
                    key={r.id}
                    className="cursor-pointer align-top hover:bg-gray-50"
                    onClick={() => router.push(`${basePath}/employees/${r.link.id}`)}
                  >
                    <td className="px-5 py-2">
                      <p className="font-medium text-gray-900">{r.name}</p>
                      <p className="text-xs text-gray-500">
                        {[r.employeeNo, r.passportNumber].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </td>
                    <td className="px-5 py-2">{r.nationality || "—"}</td>
                    <td className="px-5 py-2">{r.subDivisionName}</td>
                    <td className="px-5 py-2 whitespace-nowrap">
                      {r.rvExpiryDate ? formatDate(r.rvExpiryDate) : "—"}
                      {exp && <span className={`block text-xs ${exp.cls}`}>{exp.text}</span>}
                    </td>
                    <td className="px-5 py-2">
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {r.stages.map((s) => (
                          <Badge key={s} variant="outline" className={`text-xs ${STAGE_META[s].tone}`}>
                            {s === "PENDING_OTHER_APPROVAL" && r.currentWith
                              ? `With ${r.currentWith}`
                              : STAGE_META[s].label}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-2 text-xs text-gray-700">
                      <div className="flex max-w-sm flex-col gap-1">
                        {r.correction && (
                          <p>
                            <AlertTriangle className="mr-1 inline h-3 w-3 text-red-600" />
                            <span className="font-medium">
                              Returned
                              {r.correction.returnedByRole
                                ? ` by ${humanize(r.correction.returnedByRole)}`
                                : ""}
                              :
                            </span>{" "}
                            {r.correction.reason || "No reason given"}
                          </p>
                        )}
                        {r.renewalSubmittedDate && (
                          <p>Submitted {formatDate(r.renewalSubmittedDate)}</p>
                        )}
                        {r.pcecRequestNo && <p>PCEC {r.pcecRequestNo}</p>}
                        {r.rvNumber && <p>RV {r.rvNumber}</p>}
                        {r.contractEndDate && (
                          <p className="text-gray-500">
                            Contract ends {formatDate(r.contractEndDate)}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-2 text-right whitespace-nowrap">
                      {r.agingDays == null ? (
                        <span className="text-gray-400">—</span>
                      ) : (
                        <span
                          className={
                            r.agingDays > 14
                              ? "font-semibold text-red-600"
                              : r.agingDays > 7
                                ? "font-medium text-amber-600"
                                : "text-gray-700"
                          }
                        >
                          {r.agingDays} d
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!loading && report?.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-6 text-center text-gray-500">
                    Nothing to show.
                  </td>
                </tr>
              )}
              {!report && (
                <tr>
                  <td colSpan={7} className="px-5 py-6 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {report && report.pagination.total > 0 && (
          <div className="border-t border-gray-100">
            <PaginationComponent
              currentPage={report.pagination.page}
              totalPages={report.pagination.totalPages}
              itemsPerPage={report.pagination.limit}
              totalItems={report.pagination.total}
              onPageChange={setPage}
              onItemsPerPageChange={(l) => {
                setLimit(l);
                setPage(1);
              }}
              itemsPerPageOptions={[10, 25, 50, 100]}
              showItemsPerPage
              showInfo
            />
          </div>
        )}
      </section>
    </div>
  );
}
