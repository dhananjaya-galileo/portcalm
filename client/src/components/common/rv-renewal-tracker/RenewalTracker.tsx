"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2, RefreshCw, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  getRenewalTracker,
  type RenewalTrackerProgress,
  type RenewalTrackerResponse,
  type RenewalTrackerRow,
} from "@/api/division-er";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import BulkExtensionDialog from "./BulkExtensionDialog";

function fmtDate(val: string | null) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function daysLeftLabel(days: number | null) {
  if (days === null) return null;
  if (days < 0) return { text: `${-days}d overdue`, tone: "text-red-600" };
  if (days === 0) return { text: "Today", tone: "text-red-600" };
  return { text: `${days}d left`, tone: days <= 42 ? "text-amber-600" : "text-gray-500" };
}

/**
 * Upcoming and in-flight RV renewals in one place: expiring RVs not yet
 * submitted, approval status, PCEC / DIE / Visa Team progress, renewed.
 * Scope (own division vs all divisions) is decided by the backend per role.
 */
/** A renewal can be requested only when none is in flight or just completed, and the contract end is known. */
const canRequestExtension = (r: RenewalTrackerRow) => !r.extensionBlockedReason;

export default function RenewalTracker({
  enableBulkExtension = false,
}: {
  /** Division ER: select employees and submit RV extension requests in bulk */
  enableBulkExtension?: boolean;
} = {}) {
  const [data, setData] = useState<RenewalTrackerResponse | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [divisionCode, setDivisionCode] = useState("all");
  const [subdivisionCode, setSubdivisionCode] = useState("all");
  // Opens on upcoming renewals — the ones that need action
  const [progress, setProgress] = useState<RenewalTrackerProgress>("UPCOMING");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  // Bulk extension selection — cleared whenever the list reloads
  const [selected, setSelected] = useState<Map<string, RenewalTrackerRow>>(new Map());
  const [bulkOpen, setBulkOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  // Loading is derived: the list is loading until the current query's response lands
  const queryKey = JSON.stringify([page, limit, debouncedSearch, progress, divisionCode, subdivisionCode, refreshKey]);
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    getRenewalTracker({
      page,
      limit,
      search: debouncedSearch || undefined,
      progress,
      divisionCode: divisionCode === "all" ? undefined : divisionCode,
      subdivisionCode: subdivisionCode === "all" ? undefined : subdivisionCode,
    })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setSelected(new Map());
        }
      })
      .catch((err) => {
        if (!cancelled) toast.error(err instanceof Error ? err.message : "Failed to load renewals");
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(queryKey);
      });
    return () => {
      cancelled = true;
    };
    // queryKey captures every input of the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey]);

  const options = data?.filterOptions ?? { divisions: [], subdivisions: [] };
  const visibleSubdivisions =
    divisionCode === "all"
      ? options.subdivisions
      : options.subdivisions.filter((s) => s.divisionCode === divisionCode);
  const rows = data?.rows ?? [];
  // Bulk extension only on the "Upcoming" view; rows not yet eligible show no checkbox
  const showBulk = enableBulkExtension && progress === "UPCOMING";
  const selectableRows = showBulk ? rows.filter(canRequestExtension) : [];
  const allSelected = selectableRows.length > 0 && selectableRows.every((r) => selected.has(r.employeeId));
  const toggleSelect = (r: RenewalTrackerRow) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(r.employeeId)) next.delete(r.employeeId);
      else next.set(r.employeeId, r);
      return next;
    });
  const toggleSelectAll = () =>
    setSelected(allSelected ? new Map() : new Map(selectableRows.map((r) => [r.employeeId, r])));
  const colCount = showBulk ? 6 : 5;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Search name, employee no, passport..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <Select
          value={progress}
          onValueChange={(v) => {
            setProgress(v as RenewalTrackerProgress);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-52 bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All renewals ({data?.progressCounts.all ?? 0})</SelectItem>
            <SelectItem value="UPCOMING">Upcoming ({data?.progressCounts.upcoming ?? 0})</SelectItem>
            <SelectItem value="IN_PROGRESS">In progress ({data?.progressCounts.inProgress ?? 0})</SelectItem>
          </SelectContent>
        </Select>
        {options.divisions.length > 1 && (
          <Select
            value={divisionCode}
            onValueChange={(v) => {
              setDivisionCode(v);
              // Keep the subdivision only if it belongs to the new division
              if (!options.subdivisions.some((s) => s.code === subdivisionCode && s.divisionCode === v)) {
                setSubdivisionCode("all");
              }
              setPage(1);
            }}
          >
            <SelectTrigger className="w-48 bg-white">
              <SelectValue placeholder="All Divisions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Divisions</SelectItem>
              {options.divisions.map((d) => (
                <SelectItem key={d.code} value={d.code}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {options.subdivisions.length > 1 && (
          <Select
            value={subdivisionCode}
            onValueChange={(v) => {
              setSubdivisionCode(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-48 bg-white">
              <SelectValue placeholder="All Sub-Divisions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sub-Divisions</SelectItem>
              {visibleSubdivisions.map((s) => (
                <SelectItem key={s.code} value={s.code}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {/* Upcoming period is set in Super Admin → System Config */}
        {data && (
          <span className="text-sm text-gray-500 whitespace-nowrap">
            RV or contract ending within {data.upcomingMonths} month{data.upcomingMonths === 1 ? "" : "s"}
          </span>
        )}
        {showBulk && (
          <Button
            size="sm"
            className="gap-1.5 ml-auto bg-blue-600 hover:bg-blue-700 text-white"
            disabled={selected.size === 0 || loading}
            onClick={() => setBulkOpen(true)}
          >
            <FileText className="w-3.5 h-3.5" />
            Extend RV Request ({selected.size})
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRefreshKey((k) => k + 1)}
          disabled={loading}
          className={`gap-2 ${showBulk ? "" : "ml-auto"}`}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {showBulk && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={toggleSelectAll}
                    disabled={loading || selectableRows.length === 0}
                    aria-label="Select all on page"
                  />
                </TableHead>
              )}
              <TableHead>Employee</TableHead>
              <TableHead>Division / Sub-Division</TableHead>
              <TableHead>RV No</TableHead>
              <TableHead>RV Expiry</TableHead>
              <TableHead>Contract End</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={colCount} className="py-16 text-center text-gray-500">
                  <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                  Loading...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colCount} className="py-16 text-center text-sm text-gray-400">
                  No renewals found.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => {
                const left = daysLeftLabel(r.daysToExpiry);
                return (
                  <TableRow key={r.employeeId}>
                    {showBulk && (
                      <TableCell>
                        {canRequestExtension(r) ? (
                          <Checkbox
                            checked={selected.has(r.employeeId)}
                            onCheckedChange={() => toggleSelect(r)}
                            aria-label={`Select ${r.name}`}
                          />
                        ) : (
                          <span
                            className="text-xs text-gray-400"
                            title={r.extensionBlockedReason ?? undefined}
                          >
                            —
                          </span>
                        )}
                      </TableCell>
                    )}
                    <TableCell>
                      <p className="font-medium text-gray-900 text-sm">{r.name}</p>
                      <p className="text-xs text-gray-500">{r.employeeNo ? `#${r.employeeNo}` : "—"}</p>
                    </TableCell>
                    <TableCell className="text-sm text-gray-700">
                      <p>{r.divisionName || "—"}</p>
                      <p className="text-xs text-gray-500">{r.subdivisionName || "—"}</p>
                    </TableCell>
                    <TableCell className="text-sm text-gray-700">{r.rvNumber ?? "—"}</TableCell>
                    <TableCell className="text-sm text-gray-700">
                      <p>{fmtDate(r.rvExpiryDate)}</p>
                      {left && <p className={`text-xs ${left.tone}`}>{left.text}</p>}
                    </TableCell>
                    <TableCell className="text-sm text-gray-700">{fmtDate(r.contractEndDate)}</TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {data && data.pagination.totalCount > 0 && (
        <PaginationComponent
          currentPage={data.pagination.page}
          totalPages={data.pagination.totalPages}
          itemsPerPage={limit}
          totalItems={data.pagination.totalCount}
          onPageChange={setPage}
          onItemsPerPageChange={(n) => {
            setLimit(n);
            setPage(1);
          }}
          itemsPerPageOptions={[10, 25, 50]}
        />
      )}

      {bulkOpen && selected.size > 0 && (
        <BulkExtensionDialog
          rows={[...selected.values()]}
          onClose={() => setBulkOpen(false)}
          onDone={() => {
            setBulkOpen(false);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
