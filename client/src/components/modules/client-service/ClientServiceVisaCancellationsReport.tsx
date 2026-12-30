"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Building2,
  ClipboardCheck,
  FileClock,
  FileSignature,
  Hourglass,
  Landmark,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Stamp,
  UserCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  exportClientServiceVisaCancellationsReport,
  getClientServiceVisaCancellationsReport,
  type ClientServiceVisaCancellationsReport,
  type LeReapplyRow,
  type RequestStage,
  type VisaCancellationRow,
  type VisaCancellationStage,
  type VisaCancellationTab,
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
import { cn } from "@/lib/utils";
import { ScopeFilters, useAssignedScope } from "./ScopeFilters";
import { ReportActions, usePersistedFilters } from "./reportKit";
import {
  useClientServiceBasePath,
  ErrorNotice,
  PageHeader,
  formatDate,
  humanize,
  useDebouncedValue,
} from "./shared";

type StageMeta = { label: string; description: string; icon: LucideIcon; tone: string };

const VC_META: Record<VisaCancellationStage, StageMeta> = {
  TO_BE_CANCELLED: {
    label: "To Be Cancelled",
    description: "Expat exits, visa not yet cancelled",
    icon: Ban,
    tone: "bg-gray-100 text-gray-700 border-gray-200",
  },
  AWAITING_EXIT_SIGN_OFF: {
    label: "Awaiting Exit Sign-off",
    description: "Service letter not yet GM-signed",
    icon: FileSignature,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  WITH_VISA_TEAM: {
    label: "Pending with Visa Team",
    description: "To batch / request awaiting GM",
    icon: Hourglass,
    tone: "bg-orange-100 text-orange-700 border-orange-200",
  },
  SUBMITTED_TO_DIE: {
    label: "Submitted to DIE",
    description: "Signed request sent to DIE",
    icon: Send,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  CONFIRMED_BY_DIE: {
    label: "Confirmed by DIE",
    description: "Cancellation confirmed",
    icon: BadgeCheck,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
};

const VC_ORDER: VisaCancellationStage[] = [
  "TO_BE_CANCELLED",
  "AWAITING_EXIT_SIGN_OFF",
  "WITH_VISA_TEAM",
  "SUBMITTED_TO_DIE",
  "CONFIRMED_BY_DIE",
];

const LE_META: Record<RequestStage, StageMeta> = {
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
    description: "Approved, LE work order",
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
    icon: Landmark,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  COMPLETED: {
    label: "LE Re-issued",
    description: "New LE on record",
    icon: BadgeCheck,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
  CANCELLED: {
    label: "Cancelled",
    description: "Withdrawn by the division",
    icon: Ban,
    tone: "bg-gray-100 text-gray-700 border-gray-200",
  },
};

const LE_ORDER: RequestStage[] = [
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_OTHER_APPROVAL",
  "CORRECTION_WITH_DIVISION",
  "PENDING_VISA_TEAM",
  "PENDING_PCEC",
  "PENDING_DIE",
  "COMPLETED",
  "CANCELLED",
];

const FILTERS_KEY = "client-service:visa-cancellations:filters";

interface Filters {
  tab: VisaCancellationTab;
  divisionCode: string;
  subDivisionCode: string;
  nationality: string;
  stage: string;
  search: string;
}

const DEFAULT_FILTERS: Filters = {
  tab: "visa-cancellation",
  divisionCode: "all",
  subDivisionCode: "all",
  nationality: "all",
  stage: "all",
  search: "",
};

function AgingCell({ days }: { days: number | null }) {
  if (days == null) return <span className="text-gray-400">—</span>;
  return (
    <span
      className={
        days > 14 ? "font-semibold text-red-600" : days > 7 ? "font-medium text-amber-600" : "text-gray-700"
      }
    >
      {days} d
    </span>
  );
}

export default function ClientServiceVisaCancellationsReportView() {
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

  const [report, setReport] = useState<ClientServiceVisaCancellationsReport | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const debouncedSearch = useDebouncedValue(filters.search);
  const exportParams = {
    tab: filters.tab,
    divisionCode: filters.divisionCode,
    subDivisionCode: filters.subDivisionCode,
    nationality: filters.nationality,
    stage: filters.stage,
    search: debouncedSearch.trim(),
  };
  const requestKey = JSON.stringify({ ...exportParams, page, limit, refreshTick });
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!filtersLoaded) return;
    let cancelled = false;
    const params = JSON.parse(requestKey);
    delete params.refreshTick;
    getClientServiceVisaCancellationsReport(params)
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

  const isVc = filters.tab === "visa-cancellation";
  // Right after a tab switch the previous tab's rows are still loaded; their
  // stages don't belong to the new tab's stage map, so hold them back.
  const rows = report?.tab === filters.tab ? report.rows : [];
  const hasActiveFilters =
    JSON.stringify({ ...filters, tab: "" }) !== JSON.stringify({ ...DEFAULT_FILTERS, tab: "" });
  const selectedStage = filters.stage === "all" ? null : filters.stage;

  const stageCards = isVc
    ? VC_ORDER.map((s) => ({ key: s, meta: VC_META[s], value: report?.visaCancellationTotals[s] }))
    : LE_ORDER.map((s) => ({ key: s, meta: LE_META[s], value: report?.leReapplyTotals[s] }));

  const switchTab = (tab: VisaCancellationTab) => {
    setFilters((f) => ({ ...f, tab, stage: "all" }));
    setPage(1);
  };

  const vcOpen = report ? report.visaCancellationTotals.TO_BE_CANCELLED : 0;
  const leOpen = report
    ? LE_ORDER.filter((s) => s !== "COMPLETED" && s !== "CANCELLED").reduce(
        (sum, s) => sum + report.leReapplyTotals[s],
        0,
      )
    : 0;

  return (
    <div>
      <PageHeader
        title="Visa Cancellation & LE Reapply"
        description="Expat visas to be cancelled — with the Visa Team, submitted to DIE, confirmed — and LE reapply requests tracked through approval, PCEC and DIE."
        actions={
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportClientServiceVisaCancellationsReport(exportParams, format)}
            filePrefix="visa_cancellation_le_reapply"
          />
        }
      />

      <div className="mb-4 inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1">
        {(
          [
            ["visa-cancellation", "Visa Cancellation", vcOpen],
            ["le-reapply", "LE Reapply", leOpen],
          ] as const
        ).map(([tab, label, open]) => (
          <button
            key={tab}
            type="button"
            onClick={() => switchTab(tab)}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
              filters.tab === tab ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900",
            )}
          >
            {label}
            {report && (
              <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">
                {open} open
              </span>
            )}
          </button>
        ))}
      </div>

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
        {hasActiveFilters && (
          <Button
            variant="ghost"
            className="gap-1"
            onClick={() => {
              setFilters({ ...DEFAULT_FILTERS, tab: filters.tab });
              setPage(1);
            }}
          >
            <X className="h-4 w-4" /> Clear filters
          </Button>
        )}
        {report && (
          <span className="text-xs text-gray-500 sm:ml-auto">
            as of {new Date(report.generatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {error && <ErrorNotice message={error} />}

      <section className="mb-6">
        <div
          className={cn(
            "grid grid-cols-1 gap-4 sm:grid-cols-2",
            isVc ? "lg:grid-cols-5" : "lg:grid-cols-4 xl:grid-cols-6",
          )}
        >
          {stageCards.map(({ key, meta, value }) => (
            <HrStatCard
              key={key}
              title={meta.label}
              description={meta.description}
              value={String(value ?? 0)}
              icon={meta.icon}
              highlight={selectedStage === key}
              clickable
              onClick={() => updateFilter("stage", selectedStage === key ? "all" : key)}
            />
          ))}
        </div>
        {isVc && report && report.visaCancellationTotals.CONFIRMED_BY_DIE === 0 && (
          <p className="mt-2 text-xs text-gray-500">
            DIE confirmation isn&apos;t recorded in the system yet, so &quot;Confirmed by
            DIE&quot; stays at 0 until the Visa Team starts recording it.
          </p>
        )}
      </section>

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
                {stageCards.map(({ key, meta }) => (
                  <th key={key} className="px-3 py-2 text-right">
                    {meta.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!report ? (
                <tr>
                  <td colSpan={14} className="px-5 py-6 text-center text-gray-500">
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
                    {stageCards.map(({ key }) => (
                      <td key={key} className="px-3 py-2 text-right">
                        {s.counts[key] ?? 0}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={14} className="px-5 py-6 text-center text-gray-500">
                    {isVc
                      ? "No expat visa cancellations in your sub-divisions."
                      : "No LE reapply requests in your sub-divisions."}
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
            {isVc ? "Visa Cancellations" : "LE Reapply Requests"}
          </h2>
          <Select value={filters.stage} onValueChange={(v) => updateFilter("stage", v)}>
            <SelectTrigger className="w-full sm:w-60">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {isVc
                ? VC_ORDER.map((s) => (
                    <SelectItem key={s} value={s}>
                      {VC_META[s].label}
                    </SelectItem>
                  ))
                : LE_ORDER.map((s) => (
                    <SelectItem key={s} value={s}>
                      {LE_META[s].label}
                    </SelectItem>
                  ))}
            </SelectContent>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              {isVc ? (
                <tr>
                  <th className="px-5 py-2">Employee</th>
                  <th className="px-5 py-2">Nationality</th>
                  <th className="px-5 py-2">Sub-Division</th>
                  <th className="px-5 py-2">Exit</th>
                  <th className="px-5 py-2">Status</th>
                  <th className="px-5 py-2">Batch</th>
                  <th className="px-5 py-2 text-right">Waiting</th>
                </tr>
              ) : (
                <tr>
                  <th className="px-5 py-2">Candidate</th>
                  <th className="px-5 py-2">Nationality</th>
                  <th className="px-5 py-2">Sub-Division</th>
                  <th className="px-5 py-2">Submitted</th>
                  <th className="px-5 py-2">Status</th>
                  <th className="px-5 py-2">Details</th>
                  <th className="px-5 py-2 text-right">Waiting</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => {
                const open = () =>
                  router.push(
                    `${basePath}/${row.link.kind === "employee" ? "employees" : "candidates"}/${row.link.id}`,
                  );
                const who = (
                  <td className="px-5 py-2">
                    <p className="font-medium text-gray-900">{row.name}</p>
                    <p className="text-xs text-gray-500">
                      {[row.employeeNo, row.passportNumber].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                );

                if (isVc) {
                  const r = row as VisaCancellationRow;
                  return (
                    <tr key={r.id} className="cursor-pointer align-top hover:bg-gray-50" onClick={open}>
                      {who}
                      <td className="px-5 py-2">{r.nationality || "—"}</td>
                      <td className="px-5 py-2">{r.subDivisionName}</td>
                      <td className="px-5 py-2 text-xs">
                        <p className="font-medium text-gray-900">{r.exitType}</p>
                        <p className="text-gray-500">LWD {formatDate(r.lastWorkingDay)}</p>
                        {r.reason && <p className="mt-0.5 max-w-xs text-gray-600">{r.reason}</p>}
                      </td>
                      <td className="px-5 py-2">
                        <div className="flex flex-wrap gap-1">
                          {r.stages
                            .filter((s) => s !== "TO_BE_CANCELLED")
                            .map((s) => (
                              <Badge key={s} variant="outline" className={`text-xs ${VC_META[s].tone}`}>
                                {VC_META[s].label}
                              </Badge>
                            ))}
                        </div>
                      </td>
                      <td className="px-5 py-2 text-xs">
                        {r.batchNumber ?? "—"}
                        {r.submittedToDieDate && (
                          <span className="block text-gray-500">
                            Sent {formatDate(r.submittedToDieDate)}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-2 text-right whitespace-nowrap">
                        <AgingCell days={r.agingDays} />
                      </td>
                    </tr>
                  );
                }

                const r = row as LeReapplyRow;
                const stage = r.stages[0];
                return (
                  <tr key={r.id} className="cursor-pointer align-top hover:bg-gray-50" onClick={open}>
                    {who}
                    <td className="px-5 py-2">{r.nationality || "—"}</td>
                    <td className="px-5 py-2">{r.subDivisionName}</td>
                    <td className="px-5 py-2 whitespace-nowrap">{formatDate(r.submittedDate)}</td>
                    <td className="px-5 py-2">
                      <Badge variant="outline" className={`text-xs ${LE_META[stage].tone}`}>
                        {stage === "PENDING_OTHER_APPROVAL" && r.currentWith
                          ? `With ${r.currentWith}`
                          : LE_META[stage].label}
                      </Badge>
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
                        {r.cancelRemark && <p>Cancelled: {r.cancelRemark}</p>}
                        {r.newCommencementDate && (
                          <p>New commencement {formatDate(r.newCommencementDate)}</p>
                        )}
                        {r.leBatchNo && <p>LE batch {r.leBatchNo}</p>}
                        {r.pcecRequestNo && <p>PCEC {r.pcecRequestNo}</p>}
                        {r.leIssuedDate && <p>LE issued {formatDate(r.leIssuedDate)}</p>}
                      </div>
                    </td>
                    <td className="px-5 py-2 text-right whitespace-nowrap">
                      <AgingCell days={r.agingDays} />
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
