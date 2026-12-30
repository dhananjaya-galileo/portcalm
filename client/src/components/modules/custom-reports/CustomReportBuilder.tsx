"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Play,
  RotateCcw,
  Save,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  createSavedCustomReport,
  exportCustomReport,
  getCustomReportCatalog,
  getCustomReportFilterOptions,
  getSavedCustomReport,
  runCustomReport,
  updateSavedCustomReport,
  type CustomReportConfig,
  type CustomReportDataset,
  type CustomReportDatasetMeta,
  type CustomReportExportFormat,
  type CustomReportFilterOptions,
  type CustomReportResult,
  type CustomReportValue,
} from "@/api/custom-reports";
import { downloadBlob } from "@/utils/downloadBlob";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MultiSelectFilter } from "./MultiSelectFilter";
import { ui } from "./styles";

const PAGE_SIZE = 50;
const NONE = "__none__";

function defaultConfig(meta: CustomReportDatasetMeta): CustomReportConfig {
  return {
    dataset: meta.key,
    columns: meta.columns.filter((c) => c.defaultSelected).map((c) => c.key),
    filters: { values: {} },
    groupBy: null,
    sort: null,
  };
}

function formatValue(value: CustomReportValue | undefined, kind: string) {
  if (value === null || value === undefined || value === "") return "—";
  if (kind === "date" && typeof value === "string") {
    const d = new Date(`${value}T00:00:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    }
  }
  return String(value);
}

function fileName(title: string, format: CustomReportExportFormat) {
  const stem = title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_").slice(0, 60) || "custom_report";
  return `${stem}_${new Date().toISOString().slice(0, 10)}.${format}`;
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={`${ui.card} p-5`}>
      <div className="mb-4 flex min-h-8 items-center justify-between gap-2">
        <h2 className={ui.sectionTitle}>{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

interface Props {
  /** Custom reports root, e.g. /hr-data-analyst/custom-reports. */
  basePath: string;
  /** Saved report to open; omitted for a new report. */
  reportId?: string;
  /** Run as soon as the saved report has loaded (the list's "Run" button). */
  autoRun?: boolean;
}

/**
 * Custom Report Builder: pick a dataset, columns, filters, group-by and sort;
 * run it on live data; save it for reuse; export as CSV / Excel / PDF.
 */
export default function CustomReportBuilder({ basePath, reportId, autoRun = false }: Props) {
  const router = useRouter();
  const [catalog, setCatalog] = useState<CustomReportDatasetMeta[]>([]);
  const [config, setConfig] = useState<CustomReportConfig | null>(null);
  const [name, setName] = useState("");
  const [savedId, setSavedId] = useState<string | null>(reportId ?? null);
  const [filterOptions, setFilterOptions] = useState<CustomReportFilterOptions | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [result, setResult] = useState<CustomReportResult | null>(null);
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveAsNew, setSaveAsNew] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [saving, setSaving] = useState(false);
  const autoRunDone = useRef(false);

  const meta = useMemo(
    () => catalog.find((d) => d.key === config?.dataset) ?? null,
    [catalog, config?.dataset],
  );
  const categoricalColumns = useMemo(() => meta?.columns.filter((c) => c.categorical) ?? [], [meta]);

  // Catalog + (when editing) the saved report.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [datasets, saved] = await Promise.all([
          getCustomReportCatalog(),
          reportId ? getSavedCustomReport(reportId) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setCatalog(datasets);
        if (saved) {
          setConfig(saved.config);
          setName(saved.name);
        } else if (datasets[0]) {
          setConfig(defaultConfig(datasets[0]));
        }
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : "Failed to load the report builder");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reportId]);

  // Filter values for the chosen dataset.
  const dataset = config?.dataset;
  useEffect(() => {
    if (!dataset) return;
    let cancelled = false;
    getCustomReportFilterOptions(dataset)
      .then((o) => {
        if (cancelled) return;
        setFilterOptions(o);
        setOptionsFailed(false);
      })
      .catch(() => !cancelled && setOptionsFailed(true));
    return () => {
      cancelled = true;
    };
  }, [dataset]);
  const optionsLoading = !!dataset && !optionsFailed && filterOptions?.dataset !== dataset;

  const run = useCallback(
    async (page = 1, cfg: CustomReportConfig | null = config) => {
      if (!cfg) return;
      if (!cfg.columns.length) {
        toast.error("Pick at least one column");
        return;
      }
      setRunning(true);
      setRunError(null);
      try {
        setResult(await runCustomReport(cfg, page, PAGE_SIZE));
      } catch (e) {
        setRunError(e instanceof Error ? e.message : "Failed to run the report");
      } finally {
        setRunning(false);
      }
    },
    [config],
  );

  useEffect(() => {
    if (autoRun && config && !autoRunDone.current) {
      autoRunDone.current = true;
      void run(1, config);
    }
  }, [autoRun, config, run]);

  const update = (patch: Partial<CustomReportConfig>) => setConfig((c) => (c ? { ...c, ...patch } : c));
  const updateFilters = (patch: NonNullable<CustomReportConfig["filters"]>) =>
    setConfig((c) => (c ? { ...c, filters: { ...c.filters, ...patch } } : c));

  const changeDataset = (key: CustomReportDataset) => {
    const next = catalog.find((d) => d.key === key);
    if (!next || key === config?.dataset) return;
    setConfig(defaultConfig(next));
    setResult(null);
    setOptionsFailed(false);
  };

  const toggleColumn = (key: string, on: boolean) => {
    if (!meta || !config) return;
    const chosen = new Set(config.columns);
    if (on) chosen.add(key);
    else chosen.delete(key);
    // Keep catalog order so the report reads consistently.
    update({ columns: meta.columns.filter((c) => chosen.has(c.key)).map((c) => c.key) });
  };

  const setFilterValues = (key: string, values: string[]) => {
    const current = { ...(config?.filters?.values ?? {}) };
    if (values.length) current[key] = values;
    else delete current[key];
    updateFilters({ values: current });
  };

  const clearFilters = () => updateFilters({ values: {}, dateFrom: undefined, dateTo: undefined, search: undefined });

  const activeFilterCount =
    Object.values(config?.filters?.values ?? {}).filter((v) => v.length).length +
    (config?.filters?.dateFrom ? 1 : 0) +
    (config?.filters?.dateTo ? 1 : 0) +
    (config?.filters?.search ? 1 : 0);

  const openSave = (asNew: boolean) => {
    setSaveAsNew(asNew);
    setDraftName(asNew && name ? `${name} (copy)` : name);
    setSaveOpen(true);
  };

  const save = async () => {
    if (!config) return;
    const trimmed = draftName.trim();
    if (!trimmed) {
      toast.error("Give the report a name");
      return;
    }
    if (!config.columns.length) {
      toast.error("Pick at least one column");
      return;
    }
    setSaving(true);
    try {
      const saved =
        savedId && !saveAsNew
          ? await updateSavedCustomReport(savedId, trimmed, config)
          : await createSavedCustomReport(trimmed, config);
      setName(saved.name);
      setSaveOpen(false);
      toast.success(`Saved "${saved.name}"`);
      if (saved.id !== savedId) {
        setSavedId(saved.id);
        router.replace(`${basePath}/${saved.id}`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save the report");
    } finally {
      setSaving(false);
    }
  };

  const doExport = async (format: CustomReportExportFormat) => {
    if (!config) return;
    if (!config.columns.length) {
      toast.error("Pick at least one column");
      return;
    }
    setExporting(true);
    try {
      const title = name || `Custom Report – ${meta?.label ?? ""}`;
      const blob = await exportCustomReport(config, format, title);
      downloadBlob(blob, fileName(title, format));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  if (loadError) {
    return (
      <div className="space-y-4">
        <Link href={basePath} className="inline-flex items-center text-sm text-blue-700 hover:underline">
          <ArrowLeft className="mr-1 h-4 w-4" /> Back to My Reports
        </Link>
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</div>
      </div>
    );
  }

  if (!config || !meta) {
    return (
      <div className="flex items-center justify-center gap-2 p-16 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading report builder…
      </div>
    );
  }

  const groupCounts = new Map(result?.groups.map((g) => [g.value, g.count]) ?? []);
  const sortValue = config.sort ? `${config.sort.field}:${config.sort.direction}` : NONE;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={basePath} className="mb-1 inline-flex items-center text-sm text-blue-700 hover:underline">
            <ArrowLeft className="mr-1 h-4 w-4" /> My Reports
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">{name || "New Custom Report"}</h1>
          <p className="text-sm text-gray-500">Runs on live data every time.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className={ui.primaryBtn} onClick={() => void run(1)} disabled={running}>
            {running ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
            Run Report
          </Button>
          <Button variant="outline" className={ui.outlineBtn} onClick={() => openSave(false)}>
            <Save className="mr-2 h-4 w-4" />
            {savedId ? "Save" : "Save Report"}
          </Button>
          {savedId && (
            <Button variant="outline" className={ui.outlineBtn} onClick={() => openSave(true)}>
              Save as New
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className={ui.outlineBtn} disabled={exporting}>
                {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={ui.popover}>
              <DropdownMenuItem onClick={() => void doExport("xlsx")}>Excel (.xlsx)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void doExport("csv")}>CSV (.csv)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void doExport("pdf")}>PDF (.pdf)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 1. Data */}
      <Section title="1. Data">
        <div className="grid gap-3 md:grid-cols-[280px_1fr] md:items-center">
          <Select value={config.dataset} onValueChange={(v) => changeDataset(v as CustomReportDataset)}>
            <SelectTrigger className={`w-full ${ui.field}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={ui.popover}>
              {catalog.map((d) => (
                <SelectItem key={d.key} value={d.key}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-sm text-gray-500">{meta.description}</p>
        </div>
      </Section>

      {/* 2. Columns */}
      <Section
        title={`2. Columns (${config.columns.length} selected)`}
        action={
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-blue-700 hover:bg-blue-50 hover:text-blue-800"
              onClick={() => update({ columns: meta.columns.map((c) => c.key) })}
            >
              Select all
            </Button>
            <Button variant="ghost" size="sm" className={ui.ghostBtn} onClick={() => update({ columns: [] })}>
              Clear
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3 lg:grid-cols-5">
          {meta.columns.map((c) => (
            <label
              key={c.key}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            >
              <Checkbox
                className={ui.checkbox}
                checked={config.columns.includes(c.key)}
                onCheckedChange={(v) => toggleColumn(c.key, v === true)}
              />
              {c.label}
            </label>
          ))}
        </div>
      </Section>

      {/* 3. Filters */}
      <Section
        title={`3. Filters${activeFilterCount ? ` (${activeFilterCount} active)` : ""}`}
        action={
          activeFilterCount > 0 && (
            <Button variant="ghost" size="sm" className={ui.ghostBtn} onClick={clearFilters}>
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Clear filters
            </Button>
          )
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <Label className="mb-1 block text-xs text-gray-500">{meta.dateLabel} — From</Label>
            <Input
              type="date"
              className={ui.field}
              value={config.filters?.dateFrom ?? ""}
              onChange={(e) => updateFilters({ dateFrom: e.target.value || undefined })}
            />
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">{meta.dateLabel} — To</Label>
            <Input
              type="date"
              className={ui.field}
              value={config.filters?.dateTo ?? ""}
              onChange={(e) => updateFilters({ dateTo: e.target.value || undefined })}
            />
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">Search (name, employee no, passport, nationality)</Label>
            <Input
              className={ui.field}
              placeholder="Search…"
              value={config.filters?.search ?? ""}
              onChange={(e) => updateFilters({ search: e.target.value || undefined })}
            />
          </div>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {categoricalColumns.map((c) => (
            <MultiSelectFilter
              key={c.key}
              label={c.label}
              options={filterOptions?.options[c.key] ?? []}
              selected={config.filters?.values?.[c.key] ?? []}
              onChange={(values) => setFilterValues(c.key, values)}
            />
          ))}
        </div>
        {optionsLoading && (
          <p className="mt-2 flex items-center gap-1 text-xs text-gray-500">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading filter values…
          </p>
        )}
        {optionsFailed && (
          <p className="mt-2 text-xs text-red-600">Couldn&apos;t load filter values — you can still run the report.</p>
        )}
      </Section>

      {/* 4. Group & sort */}
      <Section title="4. Group & Sort">
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label className="mb-1 block text-xs text-gray-500">Group by</Label>
            <Select
              value={config.groupBy ?? NONE}
              onValueChange={(v) => update({ groupBy: v === NONE ? null : v })}
            >
              <SelectTrigger className={`w-full ${ui.field}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={ui.popover}>
                <SelectItem value={NONE}>No grouping</SelectItem>
                {categoricalColumns.map((c) => (
                  <SelectItem key={c.key} value={c.key}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">Sort by</Label>
            <Select
              value={sortValue}
              onValueChange={(v) => {
                if (v === NONE) return update({ sort: null });
                const [field, direction] = v.split(":");
                update({ sort: { field, direction: direction as "asc" | "desc" } });
              }}
            >
              <SelectTrigger className={`w-full ${ui.field}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={`max-h-72 ${ui.popover}`}>
                <SelectItem value={NONE}>
                  Default ({config.dataset === "WORK_ITEMS" ? "longest waiting first" : "name A–Z"})
                </SelectItem>
                {meta.columns.flatMap((c) => [
                  <SelectItem key={`${c.key}:asc`} value={`${c.key}:asc`}>
                    {c.label} — {c.kind === "number" ? "low to high" : c.kind === "date" ? "oldest first" : "A to Z"}
                  </SelectItem>,
                  <SelectItem key={`${c.key}:desc`} value={`${c.key}:desc`}>
                    {c.label} — {c.kind === "number" ? "high to low" : c.kind === "date" ? "newest first" : "Z to A"}
                  </SelectItem>,
                ])}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Section>

      {/* Results */}
      <div className={`${ui.card} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-4">
          <h2 className={ui.sectionTitle}>Results</h2>
          {result && (
            <span className="text-sm text-gray-500">
              {result.pagination.total} row{result.pagination.total === 1 ? "" : "s"} · generated{" "}
              {new Date(result.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </div>

        {runError && <div className="m-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{runError}</div>}

        {!result && !running && !runError && (
          <p className="p-10 text-center text-sm text-gray-500">
            Choose your columns and filters, then click <span className="font-medium">Run Report</span>.
          </p>
        )}

        {running && !result && (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Running report…
          </div>
        )}

        {result && (
          <>
            {result.groupBy && result.groups.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-5 py-3">
                <span className="text-xs font-medium uppercase text-gray-500">By {result.groupBy.label}:</span>
                {result.groups.map((g) => (
                  <span key={g.value} className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs text-gray-700">
                    {g.value} <span className="font-semibold">{g.count}</span>
                  </span>
                ))}
              </div>
            )}

            <div className={`overflow-x-auto ${running ? "opacity-60" : ""}`}>
              <table className="w-full text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    {result.columns.map((c) => (
                      <th key={c.key} className={`whitespace-nowrap px-3 py-2.5 font-semibold ${c.kind === "number" ? "text-right" : ""}`}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.length === 0 ? (
                    <tr>
                      <td colSpan={result.columns.length} className="p-8 text-center text-gray-500">
                        No rows match these filters.
                      </td>
                    </tr>
                  ) : (
                    result.rows.map((row, i) => {
                      const group = row.__group as string | undefined;
                      const newGroup =
                        result.groupBy && group !== undefined && (i === 0 || result.rows[i - 1].__group !== group);
                      return (
                        <Fragment key={i}>
                          {newGroup && (
                            <tr className="bg-blue-50">
                              <td colSpan={result.columns.length} className="px-3 py-1.5 text-xs font-semibold text-blue-900">
                                {result.groupBy!.label}: {group} · {groupCounts.get(group!) ?? 0}
                              </td>
                            </tr>
                          )}
                          <tr className="border-t border-gray-100 text-gray-700 hover:bg-gray-50">
                            {result.columns.map((c) => (
                              <td
                                key={c.key}
                                className={`px-3 py-2 align-top ${c.kind === "number" ? "text-right tabular-nums" : ""} ${c.key === "remark" ? "min-w-[240px]" : "whitespace-nowrap"}`}
                              >
                                {formatValue(row[c.key], c.kind)}
                              </td>
                            ))}
                          </tr>
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {result.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm">
                <span className="text-gray-500">
                  Page {result.pagination.page} of {result.pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className={ui.outlineBtn}
                    disabled={running || result.pagination.page <= 1}
                    onClick={() => void run(result.pagination.page - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className={ui.outlineBtn}
                    disabled={running || result.pagination.page >= result.pagination.totalPages}
                    onClick={() => void run(result.pagination.page + 1)}
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Save dialog */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="border-gray-200 bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-gray-900">{savedId && !saveAsNew ? "Save changes" : "Save report"}</DialogTitle>
            <DialogDescription className="text-gray-600">
              Saves the columns, filters, grouping and sort. Only you can see your saved reports.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="report-name">Report name</Label>
            <Input
              id="report-name"
              className={ui.field}
              maxLength={120}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="e.g. Pending DIE over 10 days by division"
              onKeyDown={(e) => e.key === "Enter" && void save()}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" className={ui.outlineBtn} onClick={() => setSaveOpen(false)}>
              Cancel
            </Button>
            <Button className={ui.primaryBtn} onClick={() => void save()} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
