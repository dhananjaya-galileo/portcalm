"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Building2,
  Landmark,
  Search,
  ShieldCheck,
  Stamp,
  UserX,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  CANCELLATION_OUTCOMES,
  CANCELLATION_SOURCES,
  exportClientServiceCancellationsReport,
  getClientServiceCancellationsReport,
  type CancellationBucket,
  type CancellationSource,
  type ClientServiceCancellationsReport,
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

const BUCKET_META: Record<
  CancellationBucket,
  { label: string; description: string; icon: LucideIcon; tone: string }
> = {
  BY_DIVISION: {
    label: "By Division",
    description: "Division ER / Head",
    icon: Building2,
    tone: "bg-orange-100 text-orange-700 border-orange-200",
  },
  BY_VISA_TEAM: {
    label: "By Visa Team",
    description: "Reviewer / Approver / Head / POEA",
    icon: ShieldCheck,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  BY_PCEC: {
    label: "By PCEC",
    description: "Rejected at PCEC",
    icon: Stamp,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  BY_DIE: {
    label: "By DIE",
    description: "Rejected at DIE",
    icon: Landmark,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  BY_HR_MANAGEMENT: {
    label: "By HR / Management",
    description: "SM HR / GM / CEO / Onboarding",
    icon: Users,
    tone: "bg-indigo-100 text-indigo-700 border-indigo-200",
  },
  BY_CANDIDATE: {
    label: "By Candidate",
    description: "Offer declined / withdrawn",
    icon: UserX,
    tone: "bg-gray-100 text-gray-700 border-gray-200",
  },
  BY_SYSTEM: {
    label: "Auto (System)",
    description: "Auto-rejected on a deadline",
    icon: Bot,
    tone: "bg-gray-100 text-gray-700 border-gray-200",
  },
};

const BUCKET_ORDER: CancellationBucket[] = [
  "BY_DIVISION",
  "BY_VISA_TEAM",
  "BY_PCEC",
  "BY_DIE",
  "BY_HR_MANAGEMENT",
  "BY_CANDIDATE",
  "BY_SYSTEM",
];

const SOURCE_LABELS: Record<CancellationSource, string> = {
  ONBOARDING: "Visa / Onboarding Application",
  WO_CONFIRMATION: "LE / EV Work Order",
  LE_REAPPLY: "LE Reapply",
  RESTAMPING: "Re-stamp",
  RENEWAL: "RV Renewal",
};

const OUTCOME_TONE: Record<string, string> = {
  REJECTED: "bg-red-100 text-red-700 border-red-200",
  CANCELLED: "bg-gray-100 text-gray-700 border-gray-200",
  WITHDRAWN: "bg-amber-100 text-amber-700 border-amber-200",
};

const FILTERS_KEY = "client-service:cancellations:filters";

type View = "all" | "month" | "day";

interface Filters {
  divisionCode: string;
  subDivisionCode: string;
  nationality: string;
  by: string;
  outcome: string;
  source: string;
  candidateType: string;
  search: string;
  view: View;
  month: string;
  day: string;
}

const DEFAULT_FILTERS: Filters = {
  divisionCode: "all",
  subDivisionCode: "all",
  nationality: "all",
  by: "all",
  outcome: "all",
  source: "all",
  candidateType: "all",
  search: "",
  view: "all",
  month: reportTodayKey().slice(0, 7),
  day: reportTodayKey(),
};

export default function ClientServiceCancellationsReportView() {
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

  const [report, setReport] = useState<ClientServiceCancellationsReport | null>(null);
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
    by: filters.by,
    outcome: filters.outcome,
    source: filters.source,
    candidateType: filters.candidateType,
    search: debouncedSearch.trim(),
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
    getClientServiceCancellationsReport(params)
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
  const selectedBucket = filters.by === "all" ? null : (filters.by as CancellationBucket);

  return (
    <div>
      <PageHeader
        title="Cancelled / Rejected"
        description="Every cancelled or rejected application and request in your divisions, with who stopped it and the remark they gave."
        actions={
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportClientServiceCancellationsReport(exportParams, format)}
            filePrefix="cancelled_rejected"
          />
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={filters.search}
            onChange={(e) => updateFilter("search", e.target.value)}
            placeholder="Name, passport, employee no. or remark"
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
        <Select value={filters.source} onValueChange={(v) => updateFilter("source", v)}>
          <SelectTrigger className="w-full sm:w-56">
            <SelectValue placeholder="Request type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All request types</SelectItem>
            {CANCELLATION_SOURCES.map((s) => (
              <SelectItem key={s} value={s}>
                {SOURCE_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.outcome} onValueChange={(v) => updateFilter("outcome", v)}>
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue placeholder="Outcome" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All outcomes</SelectItem>
            {CANCELLATION_OUTCOMES.map((o) => (
              <SelectItem key={o} value={o}>
                {humanize(o)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.candidateType}
          onValueChange={(v) => updateFilter("candidateType", v)}
        >
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue placeholder="Local / Expat" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Local & Expat</SelectItem>
            <SelectItem value="LOCAL">Local</SelectItem>
            <SelectItem value="EXPAT">Expat</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filters.view} onValueChange={(v) => updateFilter("view", v as View)}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue placeholder="View" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All dates</SelectItem>
            <SelectItem value="month">Monthly</SelectItem>
            <SelectItem value="day">Daily</SelectItem>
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
            {report.totalClosed} items · as of{" "}
            {new Date(report.generatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {error && <ErrorNotice message={error} />}

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Cancelled / Rejected By
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {BUCKET_ORDER.map((b) => {
            const meta = BUCKET_META[b];
            return (
              <HrStatCard
                key={b}
                title={meta.label}
                description={meta.description}
                value={String(report?.totals[b] ?? 0)}
                icon={meta.icon}
                highlight={selectedBucket === b}
                clickable
                onClick={() => updateFilter("by", selectedBucket === b ? "all" : b)}
              />
            );
          })}
        </div>
        {report && report.totals.BY_PCEC === 0 && report.totals.BY_DIE === 0 && (
          <p className="mt-2 text-xs text-gray-500">
            PCEC and DIE have no reject step in the system today, so these stay at 0 until
            one is recorded.
          </p>
        )}
      </section>

      {filters.view !== "day" && (
        <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm">
          <h2 className="border-b border-gray-200 px-5 py-3 text-base font-semibold text-gray-900">
            {filters.view === "month" ? `Daily — ${filters.month}` : "Monthly"}
          </h2>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-2">{filters.view === "month" ? "Day" : "Month"}</th>
                  <th className="px-5 py-2 text-right">Total</th>
                  {BUCKET_ORDER.map((b) => (
                    <th key={b} className="px-5 py-2 text-right">
                      {BUCKET_META[b].label.replace("By ", "")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {report?.timeline.length ? (
                  report.timeline.map((t) => (
                    <tr
                      key={t.period}
                      className="cursor-pointer hover:bg-gray-50"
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
                      <td className="px-5 py-2 text-right font-medium">{t.total}</td>
                      {BUCKET_ORDER.map((b) => (
                        <td key={b} className="px-5 py-2 text-right">
                          {t.counts[b]}
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={BUCKET_ORDER.length + 2} className="px-5 py-6 text-center text-gray-500">
                      {report ? "Nothing cancelled or rejected in this period." : "Loading…"}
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
                <th className="px-5 py-2 text-right">Total</th>
                {BUCKET_ORDER.map((b) => (
                  <th key={b} className="px-5 py-2 text-right">
                    {BUCKET_META[b].label.replace("By ", "")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!report ? (
                <tr>
                  <td colSpan={BUCKET_ORDER.length + 3} className="px-5 py-6 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              ) : report.subDivisions.length ? (
                report.subDivisions.map((s) => (
                  <tr key={s.subDivisionCode}>
                    <td className="px-5 py-2">{s.divisionName}</td>
                    <td className="px-5 py-2">
                      {s.subDivisionName}
                      <span className="ml-1 text-xs text-gray-500">({s.subDivisionCode})</span>
                    </td>
                    <td className="px-5 py-2 text-right font-medium">{s.total}</td>
                    {BUCKET_ORDER.map((b) => (
                      <td key={b} className="px-5 py-2 text-right">
                        {s.counts[b]}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={BUCKET_ORDER.length + 3} className="px-5 py-6 text-center text-gray-500">
                    Nothing cancelled or rejected in your sub-divisions for these filters.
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
            Items
            {selectedBucket && (
              <span className="ml-2 text-sm font-normal text-gray-500">
                — {BUCKET_META[selectedBucket].label}
              </span>
            )}
          </h2>
          <Select value={filters.by} onValueChange={(v) => updateFilter("by", v)}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue placeholder="By" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              {BUCKET_ORDER.map((b) => (
                <SelectItem key={b} value={b}>
                  {BUCKET_META[b].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2">Name</th>
                <th className="px-5 py-2">Nationality</th>
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2">Request</th>
                <th className="px-5 py-2">Outcome</th>
                <th className="px-5 py-2">By</th>
                <th className="px-5 py-2">Date</th>
                <th className="px-5 py-2">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report?.rows.map((r) => (
                <tr
                  key={r.id}
                  className="cursor-pointer align-top hover:bg-gray-50"
                  onClick={() =>
                    router.push(
                      `${basePath}/${r.link.kind === "employee" ? "employees" : "candidates"}/${r.link.id}`,
                    )
                  }
                >
                  <td className="px-5 py-2">
                    <p className="font-medium text-gray-900">{r.name}</p>
                    <p className="text-xs text-gray-500">
                      {[r.employeeNo, r.passportNumber, humanize(r.candidateType)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </td>
                  <td className="px-5 py-2">{r.nationality || "—"}</td>
                  <td className="px-5 py-2">{r.subDivisionName}</td>
                  <td className="px-5 py-2">{SOURCE_LABELS[r.source]}</td>
                  <td className="px-5 py-2">
                    <Badge variant="outline" className={`text-xs ${OUTCOME_TONE[r.outcome]}`}>
                      {humanize(r.outcome)}
                    </Badge>
                  </td>
                  <td className="px-5 py-2">
                    <Badge variant="outline" className={`text-xs ${BUCKET_META[r.by].tone}`}>
                      {BUCKET_META[r.by].label}
                    </Badge>
                    {r.byRole && (
                      <span className="mt-0.5 block text-xs text-gray-500">
                        {humanize(r.byRole)}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-2 whitespace-nowrap">
                    {r.dateKey ? formatDate(r.dateKey) : "—"}
                  </td>
                  <td className="max-w-sm px-5 py-2 text-xs text-gray-700">
                    {r.remark || <span className="text-gray-400">No remark</span>}
                  </td>
                </tr>
              ))}
              {!loading && report?.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-6 text-center text-gray-500">
                    Nothing to show.
                  </td>
                </tr>
              )}
              {!report && (
                <tr>
                  <td colSpan={8} className="px-5 py-6 text-center text-gray-500">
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
