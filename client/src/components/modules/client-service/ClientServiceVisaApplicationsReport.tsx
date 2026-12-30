"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Building2,
  CalendarClock,
  ClipboardCheck,
  FileClock,
  FileWarning,
  Hourglass,
  PauseCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  Stamp,
  UserCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  exportClientServiceVisaApplicationsReport,
  getClientServiceVisaApplicationsReport,
  BATCH_TYPES,
  BATCHED_STAGES,
  HOLDER_KINDS,
  ISSUANCE_STAGES,
  type BatchType,
  type ClientServiceVisaApplicationsReport,
  type HolderKind,
  type IssuanceStage,
  type VisaApplicationStage,
} from "@/api/client-service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { ReportActions, usePersistedFilters } from "./reportKit";
import {
  useClientServiceBasePath,
  ErrorNotice,
  PageHeader,
  formatDate,
  humanize,
  useDebouncedValue,
} from "./shared";

const STAGE_META: Record<
  VisaApplicationStage,
  { label: string; description: string; icon: LucideIcon; tone: string }
> = {
  PENDING_DIVISION_HEAD: {
    label: "Division Head Approval",
    description: "Waiting on Division Head",
    icon: UserCheck,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  PENDING_VISA_REVIEW: {
    label: "Visa Review",
    description: "With Visa Reviewer / POEA",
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
  PENDING_MANAGEMENT: {
    label: "SM HR / CEO",
    description: "Management approval",
    icon: Building2,
    tone: "bg-indigo-100 text-indigo-700 border-indigo-200",
  },
  CORRECTION_WITH_DIVISION: {
    label: "Correction with Division",
    description: "Returned, awaiting resubmission",
    icon: RotateCcw,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  PENDING_PC_LETTER: {
    label: "Police Clearance Letter",
    description: "Pending with Visa Head",
    icon: FileWarning,
    tone: "bg-orange-100 text-orange-700 border-orange-200",
  },
  PENDING_WO_CONFIRMATION: {
    label: "WO Confirmation",
    description: "Awaiting division confirmation",
    icon: Hourglass,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  PENDING_PCEC: {
    label: "PCEC Approval",
    description: "Submitted to PCEC",
    icon: Stamp,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  PENDING_DIE: {
    label: "DIE Approval",
    description: "Submitted to DIE",
    icon: Stamp,
    tone: "bg-purple-100 text-purple-700 border-purple-200",
  },
  WO_APPROVED: {
    label: "WO Approved",
    description: "LE / EV work order approved",
    icon: BadgeCheck,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
  WO_ON_HOLD: {
    label: "WO On Hold",
    description: "LE / EV work order on hold",
    icon: PauseCircle,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  WO_CANCELLED: {
    label: "WO Cancelled",
    description: "LE / EV work order cancelled",
    icon: Ban,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  LE_ISSUED: {
    label: "LE Issued",
    description: "Landing endorsement issued",
    icon: BadgeCheck,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
  EV_ISSUED: {
    label: "EV Issued",
    description: "Entry visa issued",
    icon: BadgeCheck,
    tone: "bg-green-100 text-green-700 border-green-200",
  },
  NOT_ISSUED_WITH_DIE: {
    label: "LE / EV Not Yet Issued",
    description: "Sent to DIE, no LE or EV issued yet",
    icon: Hourglass,
    tone: "bg-orange-100 text-orange-700 border-orange-200",
  },
  LE_EXPIRING: {
    label: "LE Expiring",
    description: "Within the expiry window",
    icon: CalendarClock,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  EV_EXPIRING: {
    label: "EV Expiring",
    description: "Within the expiry window",
    icon: CalendarClock,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  LE_EXPIRED: {
    label: "LE Expired",
    description: "Past 30 days, reapply due",
    icon: AlertTriangle,
    tone: "bg-red-600 text-white border-red-600",
  },
  EV_EXPIRED: {
    label: "EV Expired",
    description: "Past 90 days, reapply due",
    icon: AlertTriangle,
    tone: "bg-red-600 text-white border-red-600",
  },
  DEPENDANT_PENDING_DIVISION_HEAD: {
    label: "Division Head Approval",
    description: "Dependants waiting on Division Head",
    icon: UserCheck,
    tone: "bg-amber-100 text-amber-700 border-amber-200",
  },
  DEPENDANT_PENDING_VISA_REVIEW: {
    label: "Visa Review",
    description: "Dependants with Visa Reviewer",
    icon: FileClock,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  DEPENDANT_PENDING_VISA_APPROVAL: {
    label: "Visa Approval",
    description: "Dependants with Visa Approver",
    icon: ClipboardCheck,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  DEPENDANT_PENDING_VISA_HEAD: {
    label: "Visa Head",
    description: "Dependants with Visa Team Head",
    icon: ShieldCheck,
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  DEPENDANT_PENDING_MANAGEMENT: {
    label: "SM HR / CEO",
    description: "Dependants – management approval",
    icon: Building2,
    tone: "bg-indigo-100 text-indigo-700 border-indigo-200",
  },
  DEPENDANT_CORRECTION_WITH_DIVISION: {
    label: "Correction with Division",
    description: "Dependants returned, awaiting resubmission",
    icon: RotateCcw,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
};

/** Dependant stages share card labels with the candidate ones; disambiguate in chips / dropdown. */
const stageLabel = (s: VisaApplicationStage) =>
  s.startsWith("DEPENDANT_") ? `Dependant – ${STAGE_META[s].label}` : STAGE_META[s].label;

const STAGE_GROUPS: { title: string; note?: string; stages: VisaApplicationStage[] }[] = [
  {
    title: "Approval Pipeline",
    stages: [
      "PENDING_DIVISION_HEAD",
      "PENDING_VISA_REVIEW",
      "PENDING_VISA_APPROVAL",
      "PENDING_VISA_HEAD",
      // SM HR / CEO filter not required for now.
      // "PENDING_MANAGEMENT",
      "CORRECTION_WITH_DIVISION",
    ],
  },
  {
    title: "Dependant Approval Pipeline",
    stages: [
      "DEPENDANT_PENDING_DIVISION_HEAD",
      "DEPENDANT_PENDING_VISA_REVIEW",
      "DEPENDANT_PENDING_VISA_APPROVAL",
      "DEPENDANT_PENDING_VISA_HEAD",
      // SM HR / CEO filter not required for now.
      // "DEPENDANT_PENDING_MANAGEMENT",
      "DEPENDANT_CORRECTION_WITH_DIVISION",
    ],
  },
  {
    title: "Visa Team Processing",
    stages: [
      "PENDING_PC_LETTER",
      "PENDING_WO_CONFIRMATION",
      "PENDING_PCEC",
      "PENDING_DIE",
    ],
  },
  {
    title: "LE / EV Work Orders",
    stages: ["WO_APPROVED", "WO_ON_HOLD", "WO_CANCELLED"],
  },
  {
    title: "LE / EV Issuance",
    note: "Counted per person — candidates and their dependants",
    stages: [
      "LE_ISSUED",
      "EV_ISSUED",
      "NOT_ISSUED_WITH_DIE",
      "LE_EXPIRING",
      "EV_EXPIRING",
      "LE_EXPIRED",
      "EV_EXPIRED",
    ],
  },
];

/** Tabs of the PCEC / DIE Approval views, one per batch type. */
const BATCH_TABS: Record<BatchType, { label: string; nameHeader: string }> = {
  CANDIDATE: { label: "Candidate Batch", nameHeader: "Candidate" },
  DEPENDANT: { label: "Dependant Batch", nameHeader: "Employee / Dependants" },
  EMPLOYEE: { label: "Employee Batch", nameHeader: "Employee" },
};

/** Tabs of the LE / EV issuance views: every holder, or one kind. */
type HolderTab = "ALL" | HolderKind;
const HOLDER_TABS: Record<HolderTab, string> = {
  ALL: "All",
  CANDIDATE: "Candidates",
  DEPENDANT: "Dependants",
};

const isIssuanceStage = (s: string): s is IssuanceStage =>
  (ISSUANCE_STAGES as readonly string[]).includes(s);

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const EXPIRY_WINDOWS = [7, 14, 30, 60, 90];
const FILTERS_KEY = "client-service:visa-applications:filters";

interface Filters {
  divisionCode: string;
  subDivisionCode: string;
  nationality: string;
  stage: string;
  search: string;
  expiryWindowDays: number;
}

const DEFAULT_FILTERS: Filters = {
  divisionCode: "all",
  subDivisionCode: "all",
  nationality: "all",
  stage: "all",
  search: "",
  expiryWindowDays: 7,
};

export default function ClientServiceVisaApplicationsReportView() {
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
  const [batchTab, setBatchTab] = useState<BatchType>("CANDIDATE");
  const [holderTab, setHolderTab] = useState<HolderTab>("ALL");
  const [refreshTick, setRefreshTick] = useState(0);

  const [report, setReport] = useState<ClientServiceVisaApplicationsReport | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const debouncedSearch = useDebouncedValue(filters.search);
  const batchedStage = BATCHED_STAGES.find((s) => s === filters.stage);
  const issuanceStage = isIssuanceStage(filters.stage) ? filters.stage : undefined;
  const exportParams = {
    divisionCode: filters.divisionCode,
    subDivisionCode: filters.subDivisionCode,
    nationality: filters.nationality,
    stage: filters.stage,
    batchType: batchedStage ? batchTab : undefined,
    holderType: issuanceStage && holderTab !== "ALL" ? holderTab : undefined,
    search: debouncedSearch.trim(),
    expiryWindowDays: filters.expiryWindowDays,
  };
  // Data only reloads on filter changes or the Refresh button (no polling).
  const requestKey = JSON.stringify({ ...exportParams, page, limit, refreshTick });
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!filtersLoaded) return;
    let cancelled = false;
    const params = JSON.parse(requestKey);
    delete params.refreshTick;
    getClientServiceVisaApplicationsReport(params)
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
    JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);
  const selectedStage =
    filters.stage === "all" ? null : (filters.stage as VisaApplicationStage);
  // Visa Head and PC Letter overlap for the same rows; in either filtered view
  // only the selected chip is shown. Counts and the export keep both stages.
  const HIDDEN_CHIP: Partial<Record<VisaApplicationStage, VisaApplicationStage>> = {
    PENDING_PC_LETTER: "PENDING_VISA_HEAD",
    PENDING_VISA_HEAD: "PENDING_PC_LETTER",
  };
  const hiddenChip = selectedStage ? HIDDEN_CHIP[selectedStage] : undefined;
  const visibleStages = (stages: VisaApplicationStage[]) =>
    hiddenChip ? stages.filter((s) => s !== hiddenChip) : stages;

  return (
    <div>
      <PageHeader
        title="New Visa Applications"
        description="Status of expat visa applications in your divisions, from Division Head approval to LE / EV issuance."
        actions={
          <ReportActions
            loading={loading}
            canExport={!!report}
            onRefresh={() => setRefreshTick((t) => t + 1)}
            exportFile={(format) => exportClientServiceVisaApplicationsReport(exportParams, format)}
            filePrefix="new_visa_applications"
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
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="Expiry window" />
          </SelectTrigger>
          <SelectContent>
            {EXPIRY_WINDOWS.map((d) => (
              <SelectItem key={d} value={String(d)}>
                Expiring in {d} days
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
            {report.totalApplications} applications
            {report.totalDependantApplications > 0 &&
              ` · ${report.totalDependantApplications} dependant`}{" "}
            · updated{" "}
            {new Date(report.generatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {error && <ErrorNotice message={error} />}

      {STAGE_GROUPS.map((group) => (
        <section key={group.title} className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            {group.title}
            {group.note && (
              <span className="ml-2 text-xs font-normal normal-case tracking-normal text-gray-400">
                {group.note}
              </span>
            )}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {group.stages.map((stage) => {
              const meta = STAGE_META[stage];
              const split = isIssuanceStage(stage) ? report?.holderTotals?.[stage] : undefined;
              return (
                <HrStatCard
                  key={stage}
                  title={meta.label}
                  description={
                    split
                      ? `${meta.description} · ${plural(split.CANDIDATE, "candidate")}, ${plural(split.DEPENDANT, "dependant")}`
                      : meta.description
                  }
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
                <th className="px-5 py-2 text-right">Applications</th>
                <th className="px-5 py-2 text-right">Div Head</th>
                <th className="px-5 py-2 text-right">Visa</th>
                <th className="px-5 py-2 text-right">Correction</th>
                <th className="px-5 py-2 text-right">PC Letter</th>
                <th className="px-5 py-2 text-right">PCEC</th>
                <th className="px-5 py-2 text-right">DIE</th>
                <th className="px-5 py-2 text-right">Issued</th>
                <th className="px-5 py-2 text-right">Expiring</th>
                <th className="px-5 py-2 text-right">Reapply Due</th>
                <th className="px-5 py-2 text-right">Dependants</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!report ? (
                <tr>
                  <td colSpan={13} className="px-5 py-6 text-center text-gray-500">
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
                      <td className="px-5 py-2 text-right font-medium">{s.total}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_DIVISION_HEAD}</td>
                      <td className="px-5 py-2 text-right">
                        {c.PENDING_VISA_REVIEW + c.PENDING_VISA_APPROVAL + c.PENDING_VISA_HEAD}
                      </td>
                      <td className="px-5 py-2 text-right">{c.CORRECTION_WITH_DIVISION}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_PC_LETTER}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_PCEC}</td>
                      <td className="px-5 py-2 text-right">{c.PENDING_DIE}</td>
                      <td className="px-5 py-2 text-right">{c.LE_ISSUED + c.EV_ISSUED}</td>
                      <td className="px-5 py-2 text-right">{c.LE_EXPIRING + c.EV_EXPIRING}</td>
                      <td className="px-5 py-2 text-right">{c.LE_EXPIRED + c.EV_EXPIRED}</td>
                      <td className="px-5 py-2 text-right">{s.dependantTotal}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={13} className="px-5 py-6 text-center text-gray-500">
                    No visa applications in your sub-divisions.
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
            Applications
            {selectedStage && (
              <span className="ml-2 text-sm font-normal text-gray-500">
                — {stageLabel(selectedStage)}
              </span>
            )}
          </h2>
          <Select value={filters.stage} onValueChange={(v) => updateFilter("stage", v)}>
            <SelectTrigger className="w-full sm:w-60">
              <SelectValue placeholder="Stage" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All stages</SelectItem>
              {STAGE_GROUPS.flatMap((g) => g.stages).map((s) => (
                <SelectItem key={s} value={s}>
                  {stageLabel(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {batchedStage && (
          <div className="border-b border-gray-200 px-5 py-3">
            <Tabs
              value={batchTab}
              onValueChange={(v) => {
                setBatchTab(v as BatchType);
                setPage(1);
              }}
            >
              <TabsList>
                {BATCH_TYPES.map((t) => (
                  <TabsTrigger key={t} value={t} className="gap-2 px-3">
                    {BATCH_TABS[t].label}
                    <span className="rounded-full bg-gray-200 px-1.5 text-xs text-gray-700">
                      {report?.batchTotals?.[batchedStage]?.[t] ?? 0}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        )}
        {issuanceStage && (
          <div className="border-b border-gray-200 px-5 py-3">
            <Tabs
              value={holderTab}
              onValueChange={(v) => {
                setHolderTab(v as HolderTab);
                setPage(1);
              }}
            >
              <TabsList>
                {(["ALL", ...HOLDER_KINDS] as HolderTab[]).map((t) => {
                  const split = report?.holderTotals?.[issuanceStage];
                  const count =
                    t === "ALL" ? (split ? split.CANDIDATE + split.DEPENDANT : 0) : (split?.[t] ?? 0);
                  return (
                    <TabsTrigger key={t} value={t} className="gap-2 px-3">
                      {HOLDER_TABS[t]}
                      <span className="rounded-full bg-gray-200 px-1.5 text-xs text-gray-700">
                        {count}
                      </span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-2">
                  {batchedStage
                    ? BATCH_TABS[batchTab].nameHeader
                    : issuanceStage
                      ? "Visa Holder"
                      : "Candidate"}
                </th>
                <th className="px-5 py-2">Nationality</th>
                <th className="px-5 py-2">Sub-Division</th>
                <th className="px-5 py-2">Currently With</th>
                <th className="px-5 py-2">Stages</th>
                <th className="px-5 py-2">Details</th>
                <th className="px-5 py-2 text-right">Aging</th>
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
                    {r.holder ? (
                      <>
                        <p className="font-medium text-gray-900">
                          {r.holder.name}
                          <Badge
                            variant="outline"
                            className={`ml-2 text-xs ${
                              r.holder.kind === "DEPENDANT"
                                ? "border-violet-200 bg-violet-100 text-violet-700"
                                : "border-sky-200 bg-sky-100 text-sky-700"
                            }`}
                          >
                            {r.holder.kind === "DEPENDANT"
                              ? humanize(r.holder.relation ?? "DEPENDANT")
                              : "Candidate"}
                          </Badge>
                          {r.holder.addedLater && (
                            <Badge
                              variant="outline"
                              className="ml-1 border-gray-200 bg-gray-100 text-xs text-gray-600"
                            >
                              Added later
                            </Badge>
                          )}
                        </p>
                        {r.holder.kind === "DEPENDANT" && (
                          <p className="text-xs text-gray-600">of {r.candidateName}</p>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="font-medium text-gray-900">
                          {r.candidateName}
                          {r.applicantType === "DEPENDANT" && (
                            <Badge
                              variant="outline"
                              className="ml-2 border-violet-200 bg-violet-100 text-xs text-violet-700"
                            >
                              Dependant
                            </Badge>
                          )}
                        </p>
                        {r.applicantType === "DEPENDANT" && r.dependants.length > 0 && (
                          <p className="text-xs text-gray-600">{r.dependants.join(", ")}</p>
                        )}
                      </>
                    )}
                    <p className="text-xs text-gray-500">
                      {[r.employeeNo, r.passportNumber].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                  <td className="px-5 py-2">{r.nationality || "—"}</td>
                  <td className="px-5 py-2">{r.subDivisionName}</td>
                  <td className="px-5 py-2">
                    {r.formStatus === "APPROVED" ? "Approved" : humanize(r.currentRole)}
                  </td>
                  <td className="px-5 py-2">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      {r.stages.length ? (
                        visibleStages(r.stages).map((s) => (
                          <Badge
                            key={s}
                            variant="outline"
                            className={`text-xs ${STAGE_META[s].tone}`}
                          >
                            {stageLabel(s)}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-2 text-xs text-gray-700">
                    <div className="flex max-w-sm flex-col gap-1">
                      {r.correction && (
                        <p>
                          <AlertTriangle className="mr-1 inline h-3 w-3 text-red-600" />
                          <span className="font-medium">
                            Returned by {humanize(r.correction.returnedByRole)}:
                          </span>{" "}
                          {r.correction.reason || "No reason given"}
                        </p>
                      )}
                      {r.woCancelReason && (
                        <p>
                          <span className="font-medium">WO cancelled:</span> {r.woCancelReason}
                        </p>
                      )}
                      {r.leExpiryDate && <p>LE expiry: {formatDate(r.leExpiryDate)}</p>}
                      {r.evExpiryDate && <p>EV expiry: {formatDate(r.evExpiryDate)}</p>}
                      {r.pcecRequestNo && (
                        <p>
                          <span className="font-medium">PCEC:</span> {r.pcecRequestNo}
                          {r.batchPurpose && ` · ${humanize(r.batchPurpose)}`}
                        </p>
                      )}
                      {r.diePcecRefNo && (
                        <p>
                          <span className="font-medium">DIE (PCEC ref):</span> {r.diePcecRefNo}
                        </p>
                      )}
                      {!r.correction &&
                        !r.woCancelReason &&
                        !r.leExpiryDate &&
                        !r.evExpiryDate &&
                        !r.pcecRequestNo &&
                        !r.diePcecRefNo && (
                        <span className="text-gray-400">—</span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-2 text-right whitespace-nowrap">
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
                  </td>
                </tr>
              ))}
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
