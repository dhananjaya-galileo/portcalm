"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  CalendarCheck2,
  ClipboardCheck,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";
import toast from "react-hot-toast";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import PaginationComponent from "../ui/PaginationComponent";
import { getHcuStatusUpdateCandidates } from "@/api/division-er";
import { HcuStatusUpdateDialog } from "@/components/modules/visa/visa-team/HcuStatusUpdateDialog";
import { formatHealthCheckAppointmentTimesDisplay } from "@/lib/healthCheckAppointmentTime";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;

type ViItem = {
  id: string;
  healthCheckAppointment?: string | null;
  healthCheckAppointmentTime?: string | null;
  hcuBookedAppointmentTime?: string | null;
  healthCheckResultStatus?: string | null;
  arrivalDateToSriLanka?: string | null;
};

type HcuStatusCandidate = {
  id: string;
  fullName: string;
  email?: string | null;
  employeeId?: string | null;
  designation?: { title?: string } | null;
  divisionCode?: string | null;
  isHcuCleared?: boolean | null;
  hcuAppointmentConfirm?: boolean | null;
  arrivalDateTime?: string | null;
  visaImmigration?: ViItem[];
  [key: string]: unknown;
};

function formatDate(val: string | null | undefined) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

const statusBadgeClasses: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-700 border-amber-200",
  COMPLETED: "bg-blue-500/15 text-blue-700 border-blue-200",
  APPROVED: "bg-emerald-500/15 text-emerald-700 border-emerald-200",
  REJECTED: "bg-red-500/15 text-red-700 border-red-200",
};

export default function HcuStatusPage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  const [candidates, setCandidates] = useState<HcuStatusCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogCandidate, setDialogCandidate] = useState<{
    id: string;
    name?: string;
  } | null>(null);

  // Filters & pagination
  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const res = (await getHcuStatusUpdateCandidates()) as {
        success?: boolean;
        data?: HcuStatusCandidate[];
      };
      const list = res?.data ?? [];
      setCandidates(Array.isArray(list) ? list : []);
    } catch {
      toast.error("Failed to load HCU status candidates");
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  useEffect(() => {
    setPage(1);
  }, [search, divisionFilter, statusFilter]);

  const primaryVi = (c: HcuStatusCandidate) => c.visaImmigration?.[0];

  const availableDivisions = useMemo(() => {
    const set = new Set<string>();
    candidates.forEach((c) => c.divisionCode && set.add(c.divisionCode));
    return Array.from(set).sort();
  }, [candidates]);

  const availableStatuses = useMemo(() => {
    const set = new Set<string>();
    candidates.forEach((c) => {
      const vi = primaryVi(c);
      if (c.isHcuCleared) set.add("Cleared");
      else if (vi?.healthCheckResultStatus) set.add(vi.healthCheckResultStatus);
      else set.add("Pending");
    });
    return Array.from(set).sort();
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    let list = candidates;
    const searchLower = search.toLowerCase().trim();
    if (searchLower) {
      list = list.filter(
        (c) =>
          (c.fullName ?? "").toLowerCase().includes(searchLower) ||
          (c.employeeId ?? "").toLowerCase().includes(searchLower) ||
          (c.email ?? "").toLowerCase().includes(searchLower)
      );
    }
    if (divisionFilter !== "all") {
      list = list.filter((c) => c.divisionCode === divisionFilter);
    }
    if (statusFilter !== "all") {
      list = list.filter((c) => {
        const vi = primaryVi(c);
        if (statusFilter === "Cleared") return !!c.isHcuCleared;
        if (statusFilter === "Pending")
          return !c.isHcuCleared && !vi?.healthCheckResultStatus;
        return vi?.healthCheckResultStatus === statusFilter;
      });
    }
    return list;
  }, [candidates, search, divisionFilter, statusFilter]);

  const paginatedCandidates = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredCandidates.slice(start, start + limit);
  }, [filteredCandidates, page, limit]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / limit));
  const activeFiltersCount =
    (search ? 1 : 0) +
    (divisionFilter !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0);

  const clearFilters = () => {
    setSearch("");
    setDivisionFilter("all");
    setStatusFilter("all");
    setPage(1);
  };

  const getStatusDisplay = (c: HcuStatusCandidate) => {
    const vi = primaryVi(c);
    const hcuStatus = vi?.healthCheckResultStatus;
    if (c.isHcuCleared)
      return {
        label: "Cleared",
        class: "bg-emerald-500/15 text-emerald-700 border-emerald-200",
      };
    if (hcuStatus)
      return {
        label: hcuStatus,
        class:
          statusBadgeClasses[hcuStatus] ??
          "bg-slate-100 text-slate-700 border-slate-200",
      };
    return { label: "—", class: "text-gray-500" };
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
      {/* Header with filters */}
      <div className="border-b border-slate-200 bg-gradient-to-r from-teal-50/80 to-slate-50/80 px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/20">
              <ClipboardCheck className="h-5 w-5 text-teal-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                HCU Status Update
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                Update HCU passed status and upload reports for candidates with
                booking confirmed.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchCandidates}
            className="gap-2 shrink-0 border-slate-200 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Filters - always visible */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search by name, email, employee ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-64 pl-9 border-slate-200"
              />
            </div>
            <Select value={divisionFilter} onValueChange={setDivisionFilter}>
              <SelectTrigger className="h-9 w-40 border-slate-200">
                <Filter className="h-3.5 w-3.5 text-slate-500 mr-1.5" />
                <SelectValue placeholder="Division" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All divisions</SelectItem>
                {availableDivisions.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-40 border-slate-200">
                <Filter className="h-3.5 w-3.5 text-slate-500 mr-1.5" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Cleared">Cleared</SelectItem>
                {availableStatuses
                  .filter((s) => s !== "Cleared" && s !== "Pending")
                  .map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            {activeFiltersCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-9 text-slate-600"
              >
                <X className="h-4 w-4 mr-1" />
                Clear filters ({activeFiltersCount})
              </Button>
            )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-12 w-12 animate-spin text-teal-500" />
            <p className="text-sm text-gray-500 mt-2">Loading candidates...</p>
          </div>
        ) : candidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <CalendarCheck2 className="h-16 w-16 text-gray-200 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900">
              No candidates for HCU status update
            </h3>
            <p className="text-sm text-gray-500 mt-2 max-w-md">
              Candidates appear here after HCU booking is uploaded. Use HCU
              Booking to upload booking details first.
            </p>
          </div>
        ) : filteredCandidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Search className="h-16 w-16 text-gray-200 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900">
              No matching candidates
            </h3>
            <p className="text-sm text-gray-500 mt-2">
              Try adjusting your search or filters.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={clearFilters}
              className="mt-4"
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="font-semibold text-slate-700">
                    Candidate
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">
                    Division
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">
                    Health Check Date
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">
                    Current Status
                  </TableHead>
                  <TableHead className="text-right font-semibold text-slate-700">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedCandidates.map((c) => {
                  const vi = primaryVi(c);
                  const health = vi?.healthCheckAppointment;
                  const status = getStatusDisplay(c);

                  return (
                    <TableRow
                      key={c.id}
                      className=" border-slate-100/80 hover:bg-slate-50/50 transition-colors"
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500/10 to-cyan-500/10">
                            <User className="h-5 w-5 text-teal-600" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">
                              {c.fullName ?? "—"}
                            </p>
                            <p className="text-xs text-gray-500">
                              {c.employeeId ?? c.email ?? "—"}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {c.divisionCode ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        <span className="font-medium">
                          {formatDate(health as string)}
                        </span>
                        {vi?.healthCheckAppointmentTime && (
                          <span className="text-gray-500 ml-1.5 text-xs">
                            (
                            {formatHealthCheckAppointmentTimesDisplay(
                              vi.healthCheckAppointmentTime,
                            )}
                            )
                          </span>
                        )}
                        {vi?.hcuBookedAppointmentTime && (
                          <span className="block text-xs font-semibold text-emerald-700 mt-1 tabular-nums">
                            Confirmed slot: {vi.hcuBookedAppointmentTime}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {status.label !== "—" ? (
                          <Badge variant="outline" className={status.class}>
                            {status.label}
                          </Badge>
                        ) : (
                          <span className="text-gray-500 text-sm">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {readOnly ? (
                          <span className="text-sm text-slate-500">—</span>
                        ) : (
                          <Button
                            size="sm"
                            className="gap-1.5 bg-teal-600 hover:bg-teal-700 cursor-pointer"
                            onClick={() =>
                              setDialogCandidate({
                                id: c.id,
                                name: (c.fullName as string) ?? undefined,
                              })
                            }
                          >
                            <ClipboardCheck className="h-3.5 w-3.5 text-white" />
                            <span className="text-white sm:block">
                              Update HCU Status
                            </span>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {filteredCandidates.length > 0 && (
              <PaginationComponent
                currentPage={page}
                totalPages={totalPages}
                itemsPerPage={limit}
                totalItems={filteredCandidates.length}
                onPageChange={setPage}
                onItemsPerPageChange={(v) => {
                  setLimit(v);
                  setPage(1);
                }}
                itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                showItemsPerPage
                showInfo
              />
            )}
          </>
        )}
      </div>

      {dialogCandidate && (
        <HcuStatusUpdateDialog
          open={!!dialogCandidate}
          onOpenChange={(open) => !open && setDialogCandidate(null)}
          candidateId={dialogCandidate.id}
          candidateName={dialogCandidate.name}
          onSuccess={fetchCandidates}
        />
      )}
    </div>
  );
}
