"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  CreditCard,
  Eye,
  FileText,
  Hourglass,
  Search,
  Settings2,
  UserCheck,
  X,
} from "lucide-react";
import {
  exportEpfTracking,
  getEpfTracking,
  setEpfItem,
  updateEpfSettings,
  type EpfItem,
  type EpfTrackingReport,
  type EpfTrackingRow,
} from "@/api/hrbp-reports";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  ScopeFilters,
  useAssignedScope,
} from "@/components/modules/client-service/ScopeFilters";
import { ReportActions, usePersistedFilters } from "@/components/modules/client-service/reportKit";
import {
  ErrorNotice,
  PageHeader,
  formatDate,
  useDebouncedValue,
} from "@/components/modules/client-service/shared";

const ITEMS: { key: EpfItem; label: string }[] = [
  { key: "FORM", label: "EPF Form Submitted" },
  { key: "REGISTERED", label: "EPF Registered" },
  { key: "BCARD", label: "B Card Updated" },
];

const CARDS: { stage: string; title: string; description: string; icon: typeof Hourglass }[] = [
  { stage: "PENDING", title: "Pending", description: "At least one item open", icon: Hourglass },
  { stage: "OVERDUE", title: "Overdue", description: "An item is past its due date", icon: AlertTriangle },
  { stage: "DUE_TODAY", title: "Due Today", description: "An item is due today", icon: CalendarClock },
  { stage: "FORM_PENDING", title: "Form Not Submitted", description: "EPF form outstanding", icon: FileText },
  { stage: "REGISTRATION_PENDING", title: "Not Registered", description: "EPF registration outstanding", icon: UserCheck },
  { stage: "BCARD_PENDING", title: "B Card Not Updated", description: "B Card outstanding", icon: CreditCard },
  { stage: "ALL_COMPLETED", title: "All Completed", description: "All three items done", icon: BadgeCheck },
  {
    stage: "EXISTING_EMPLOYEE",
    title: "Existing Employees",
    description: "Joined before EPF tracking started",
    icon: UserCheck,
  },
];

const DEFAULTS = {
  divisionCode: "all",
  subDivisionCode: "all",
  nationality: "all",
  stage: "all",
  search: "",
  fromDate: "",
  toDate: "",
  minPendingDays: "",
};

/**
 * EPF / ETF tracking: HRBPs mark EPF form submitted, EPF registered and
 * B Card updated per employee (their assigned sub-divisions only; other
 * divisions are view only). Filters are remembered until cleared.
 */
export default function EpfTrackingView({ canEditSettings = false }: { canEditSettings?: boolean }) {
  const scope = useAssignedScope();
  const { filters, setFilters, loaded } = usePersistedFilters("hrbp:epf-tracking:filters", DEFAULTS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [refreshTick, setRefreshTick] = useState(0);
  const [report, setReport] = useState<EpfTrackingReport | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const debouncedSearch = useDebouncedValue(filters.search);
  const params = {
    ...filters,
    search: debouncedSearch.trim(),
    minPendingDays: filters.minPendingDays || undefined,
  };
  const requestKey = JSON.stringify({ ...params, page, limit, refreshTick });
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    const { refreshTick: _tick, ...query } = JSON.parse(requestKey);
    getEpfTracking(query)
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
  }, [requestKey, loaded]);

  const update = (key: keyof typeof DEFAULTS, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const hasActiveFilters = JSON.stringify(filters) !== JSON.stringify(DEFAULTS);

  const toggle = async (row: EpfTrackingRow, item: EpfItem, done: boolean) => {
    const key = `${row.id}:${item}`;
    setSaving(key);
    try {
      const result = await setEpfItem(row.id, item, done);
      if (result.warning) toast(result.warning, { icon: "⚠️" });
      else toast.success(done ? "Marked as completed" : "Marked as pending");
      setRefreshTick((t) => t + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setSaving(null);
    }
  };

  const settings = report?.settings;

  return (
    <div>
      <PageHeader
        title="EPF / ETF Tracking"
        viewOnly={false}
        description={
          settings
            ? `Tracking started ${formatDate(settings.startDate)}: employees who joined earlier are counted as done (untick an item if there's a real gap). Due after joining: EPF form ${settings.formDays} days, registration ${settings.registeredDays} days, B Card ${settings.bCardDays} days. You can update your assigned sub-divisions; other divisions are view only.`
            : "EPF form, EPF registration and B Card status of new joiners."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {canEditSettings && (
              <Button variant="outline" className="gap-2" onClick={() => setShowSettings((s) => !s)}>
                <Settings2 className="h-4 w-4" /> Due Days
              </Button>
            )}
            <ReportActions
              loading={loading}
              canExport={!!report && report.totalItems > 0}
              onRefresh={() => setRefreshTick((t) => t + 1)}
              exportFile={(format) => exportEpfTracking(params, format)}
              filePrefix="epf_tracking"
            />
          </div>
        }
      />

      {showSettings && settings && (
        <DueDaysSettings
          initial={settings}
          onSaved={() => {
            setShowSettings(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={filters.search}
            onChange={(e) => update("search", e.target.value)}
            placeholder="Name, NIC / passport or employee no."
            className="pl-9"
          />
        </div>
        <ScopeFilters
          scope={scope}
          divisionCode={filters.divisionCode}
          subDivisionCode={filters.subDivisionCode}
          onDivisionChange={(v) => update("divisionCode", v)}
          onSubDivisionChange={(v) => update("subDivisionCode", v)}
          nationality={filters.nationality}
          onNationalityChange={(v) => update("nationality", v)}
        />
        <Select value={filters.stage} onValueChange={(v) => update("stage", v)}>
          <SelectTrigger className="w-full sm:w-52">
            <SelectValue placeholder="Pending status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {CARDS.map((c) => (
              <SelectItem key={c.stage} value={c.stage}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">Joined</span>
          <Input
            type="date"
            value={filters.fromDate}
            onChange={(e) => update("fromDate", e.target.value)}
            className="w-40"
            aria-label="Joined from"
          />
          <span className="text-xs text-gray-500">to</span>
          <Input
            type="date"
            value={filters.toDate}
            onChange={(e) => update("toDate", e.target.value)}
            className="w-40"
            aria-label="Joined to"
          />
        </div>
        <Input
          type="number"
          min={0}
          value={filters.minPendingDays}
          onChange={(e) => update("minPendingDays", e.target.value)}
          placeholder="Pending ≥ days"
          className="w-full sm:w-36"
        />
        {hasActiveFilters && (
          <Button
            variant="ghost"
            className="gap-1"
            onClick={() => {
              setFilters(DEFAULTS);
              setPage(1);
            }}
          >
            <X className="h-4 w-4" /> Clear
          </Button>
        )}
      </div>

      {error && <ErrorNotice message={error} />}

      {/* Summary cards (click to filter) */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CARDS.map((c) => (
          <HrStatCard
            key={c.stage}
            title={c.title}
            description={c.description}
            value={String(report?.totals[c.stage] ?? 0)}
            icon={c.icon}
            highlight={filters.stage === c.stage}
            clickable
            onClick={() => update("stage", filters.stage === c.stage ? "all" : c.stage)}
          />
        ))}
      </div>

      {/* List */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Sub-Division</th>
                <th className="px-4 py-3">Joined</th>
                {ITEMS.map((i) => (
                  <th key={i.key} className="px-4 py-3">
                    {i.label}
                  </th>
                ))}
                <th className="px-4 py-3">Pending Since</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report?.rows.map((r) => (
                <tr key={r.id} className={loading ? "opacity-60" : undefined}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{r.name}</div>
                    <div className="text-xs text-gray-500">{r.employeeNo ?? "—"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{r.subDivisionName}</div>
                    {!r.canEdit && (
                      <Badge variant="outline" className="mt-1 gap-1 border-blue-200 bg-blue-50 text-blue-700">
                        <Eye className="h-3 w-3" /> View only
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.date)}</td>
                  {ITEMS.map((i) => {
                    const status = r.items[i.key];
                    const overdue = !status.done && status.dueOn < todayKey();
                    return (
                      <td key={i.key} className="px-4 py-3">
                        <label className="flex items-center gap-2">
                          <Checkbox
                            checked={status.done}
                            disabled={!r.canEdit || saving === `${r.id}:${i.key}`}
                            onCheckedChange={(v) => toggle(r, i.key, v === true)}
                            aria-label={`${i.label} for ${r.name}`}
                          />
                          <span
                            className={
                              status.done
                                ? "text-xs text-green-700"
                                : overdue
                                  ? "text-xs font-medium text-red-600"
                                  : "text-xs text-gray-500"
                            }
                          >
                            {status.done
                              ? status.doneOn
                                ? `Done ${formatDate(status.doneOn)}`
                                : "Done (existing employee)"
                              : `${overdue ? "Overdue" : "Due"} ${formatDate(status.dueOn)}`}
                          </span>
                        </label>
                      </td>
                    );
                  })}
                  <td className="px-4 py-3 whitespace-nowrap">
                    {r.agingDays === null ? "—" : `${r.agingDays} day${r.agingDays === 1 ? "" : "s"}`}
                  </td>
                </tr>
              ))}
              {report && report.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                    No employees to track for these filters.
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
      </div>
    </div>
  );
}

/** Today as "YYYY-MM-DD" in Asia/Colombo, matching the backend's due dates. */
function todayKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** HRBP Head: days after joining each item is due. */
function DueDaysSettings({
  initial,
  onSaved,
}: {
  initial: { formDays: number; registeredDays: number; bCardDays: number };
  onSaved: () => void;
}) {
  const [values, setValues] = useState({
    formDays: String(initial.formDays),
    registeredDays: String(initial.registeredDays),
    bCardDays: String(initial.bCardDays),
  });
  const [saving, setSaving] = useState(false);

  const fields: { key: keyof typeof values; label: string }[] = [
    { key: "formDays", label: "EPF form (days)" },
    { key: "registeredDays", label: "Registration (days)" },
    { key: "bCardDays", label: "B Card (days)" },
  ];

  const save = async () => {
    const parsed = Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, Number(v)]),
    ) as { formDays: number; registeredDays: number; bCardDays: number };
    if (Object.values(parsed).some((n) => !Number.isInteger(n) || n < 1 || n > 365)) {
      toast.error("Each value must be a whole number of days between 1 and 365");
      return;
    }
    setSaving(true);
    try {
      await updateEpfSettings(parsed);
      toast.success("Due days updated");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
      {fields.map((f) => (
        <label key={f.key} className="flex flex-col gap-1 text-xs text-gray-600">
          {f.label}
          <Input
            type="number"
            min={1}
            max={365}
            value={values[f.key]}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            className="w-32"
          />
        </label>
      ))}
      <Button onClick={save} disabled={saving}>
        {saving ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}
