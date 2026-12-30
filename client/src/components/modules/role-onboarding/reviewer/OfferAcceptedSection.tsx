"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  CheckCircle,
  FileText,
  Loader2,
  Search,
  RefreshCw,
  User,
  Clock,
  Eye,
  X,
  CalendarClock,
} from "lucide-react";
import { CANCELLED_ONBOARDING_MESSAGE } from "@/utils/onboarding-workflow";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  getAcceptOfferLetterByCandidate,
  confirmUserByCandidateId,
  updateJoiningDateByReviewer,
  type OfferAcceptedFilterOption,
  type OfferAcceptedSubdivisionFilterOption,
} from "@/api/onboarding-team";
import ApprovedOfferLettersBySubdivision from "./ApprovedOfferLettersBySubdivision";
import {
  buildSubdivisionCounts,
  filterAcceptedCandidates,
  type AcceptedCandidateRow,
} from "./offerAcceptedUtils";
import { canShowOnboardingProceedActions } from "@/utils/onboarding-workflow";

export type { AcceptedCandidateRow };

const PAGE_SIZE_OPTIONS = [10, 25, 50];
const MAX_PREVIEW = 5;
const SEARCH_DEBOUNCE_MS = 350;

/** Format an ISO date string (or Date-like value) as yyyy-mm-dd for a native date input. */
function toDateInputValue(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().split("T")[0];
}

function todayInputValue(): string {
  return new Date().toISOString().split("T")[0];
}

/** Format a yyyy-mm-dd date input value for display (e.g. "07 Jul 2026"). */
function formatDisplayDate(value: string): string {
  if (!value) return "";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

type JoiningReadiness =
  | "confirmed"
  | "ready"
  | "awaiting-division-head"
  | "awaiting-hrbp";

/** Where a candidate stands in the ER -> Division Head -> HRBP -> Reviewer joining chain. */
function getJoiningReadiness(row: AcceptedCandidateRow): JoiningReadiness {
  if (row.onBoardingReviewerConfirmed) return "confirmed";
  if (!row.divisionHeadConfirmed) return "awaiting-division-head";
  if (!row.hrbpConfirmed) return "awaiting-hrbp";
  return "ready";
}

type OfferAcceptedSectionProps = {
  compact?: boolean;
  onConfirmSuccess?: () => void;
};

export default function OfferAcceptedSection({
  onConfirmSuccess,
  compact = false,
}: OfferAcceptedSectionProps = {}) {
  const [allRows, setAllRows] = useState<AcceptedCandidateRow[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "confirmed" | "pending"
  >("all");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [subdivisionFilter, setSubdivisionFilter] = useState("all");
  const [divisionOptions, setDivisionOptions] = useState<
    OfferAcceptedFilterOption[]
  >([]);
  const [subdivisionOptions, setSubdivisionOptions] = useState<
    OfferAcceptedSubdivisionFilterOption[]
  >([]);

  // Compact dashboard preview (server-paginated)
  const [compactRows, setCompactRows] = useState<AcceptedCandidateRow[]>([]);
  const [compactLoading, setCompactLoading] = useState(true);

  // Update joining date — Onboarding Reviewer can do this at any time.
  const [joiningDateCandidate, setJoiningDateCandidate] =
    useState<AcceptedCandidateRow | null>(null);
  const [joiningDateValue, setJoiningDateValue] = useState("");
  const [savingJoiningDate, setSavingJoiningDate] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const loadAllData = useCallback(async (silent = false) => {
    if (!silent) setInitialLoading(true);
    else setRefreshing(true);
    try {
      const res = await getAcceptOfferLetterByCandidate({ all: true });
      const list = (res?.data ?? []) as AcceptedCandidateRow[];
      setAllRows(list);
      if (res?.filterOptions) {
        setDivisionOptions(res.filterOptions.divisions ?? []);
        setSubdivisionOptions(res.filterOptions.subdivisions ?? []);
      }
    } catch {
      toast.error("Failed to load candidates who accepted the offer.");
      setAllRows([]);
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadCompactData = useCallback(async () => {
    setCompactLoading(true);
    try {
      const res = await getAcceptOfferLetterByCandidate({
        page: 1,
        limit: MAX_PREVIEW,
      });
      setCompactRows((res?.data ?? []) as AcceptedCandidateRow[]);
    } catch {
      setCompactRows([]);
    } finally {
      setCompactLoading(false);
    }
  }, []);

  useEffect(() => {
    if (compact) {
      loadCompactData();
    } else {
      loadAllData();
    }
  }, [compact, loadAllData, loadCompactData]);

  const availableSubdivisions = useMemo(() => {
    if (divisionFilter === "all") return subdivisionOptions;
    return subdivisionOptions.filter(
      (sub) => sub.divisionCode === divisionFilter,
    );
  }, [divisionFilter, subdivisionOptions]);

  const scopedByDivision = useMemo(() => {
    if (divisionFilter === "all") return allRows;
    return allRows.filter((row) => row.divisionCode === divisionFilter);
  }, [allRows, divisionFilter]);

  const filteredRows = useMemo(
    () =>
      filterAcceptedCandidates(allRows, {
        search: debouncedSearch,
        status: statusFilter,
        divisionCode: divisionFilter,
        subdivisionCode:
          subdivisionFilter === "unassigned" ? "unassigned" : subdivisionFilter,
      }),
    [
      allRows,
      debouncedSearch,
      statusFilter,
      divisionFilter,
      subdivisionFilter,
    ],
  );

  const subdivisionCounts = useMemo(
    () =>
      buildSubdivisionCounts(
        filterAcceptedCandidates(scopedByDivision, {
          search: debouncedSearch,
          status: statusFilter,
        }),
        subdivisionOptions,
      ),
    [scopedByDivision, debouncedSearch, statusFilter, subdivisionOptions],
  );

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRows.slice(start, start + itemsPerPage);
  }, [filteredRows, currentPage, itemsPerPage]);

  const totalCount = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));

  const activeFiltersCount = [
    debouncedSearch,
    statusFilter !== "all",
    divisionFilter !== "all",
    subdivisionFilter !== "all",
  ].filter(Boolean).length;

  const handleConfirm = async (candidateId: string) => {
    setConfirmingId(candidateId);
    try {
      await confirmUserByCandidateId(candidateId);
      toast.success("Candidate confirmed successfully.");
      await loadAllData(true);
      onConfirmSuccess?.();
    } catch (error: unknown) {
      const err = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const errorMessage =
        err?.response?.data?.message ||
        err?.message ||
        CANCELLED_ONBOARDING_MESSAGE;
      toast.error(errorMessage);
    } finally {
      setConfirmingId(null);
    }
  };

  const handleOpenJoiningDateDialog = (row: AcceptedCandidateRow) => {
    setJoiningDateCandidate(row);
    setJoiningDateValue(toDateInputValue(row.joiningDate) || todayInputValue());
  };

  const handleSaveJoiningDate = async () => {
    if (!joiningDateCandidate || !joiningDateValue) return;
    setSavingJoiningDate(true);
    try {
      const res = await updateJoiningDateByReviewer(
        joiningDateCandidate.id,
        joiningDateValue,
      );
      if (res?.success) {
        toast.success("Joining date updated.");
        setJoiningDateCandidate(null);
        await loadAllData(true);
      } else {
        toast.error(
          (res as { message?: string })?.message ||
            "Failed to update joining date.",
        );
      }
    } catch (error) {
      toast.error(
        (error as Error)?.message || "Failed to update joining date.",
      );
    } finally {
      setSavingJoiningDate(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setDivisionFilter("all");
    setSubdivisionFilter("all");
    setCurrentPage(1);
  };

  const handleDivisionFilterChange = (value: string) => {
    setDivisionFilter(value);
    setSubdivisionFilter("all");
    setCurrentPage(1);
  };

  const handleSubdivisionSelect = (code: string) => {
    setSubdivisionFilter(code);
    setCurrentPage(1);
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, statusFilter, divisionFilter, subdivisionFilter]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  // —— Compact dashboard preview ——
  if (compact) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Candidates who accepted the offer
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Summary — open a candidate for full details.
          </p>
        </div>
        <div className="px-6 py-4">
          {compactLoading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : compactRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FileText className="h-12 w-12 text-slate-300" />
              <p className="mt-3 font-medium text-slate-600">
                No candidates have accepted the offer yet
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {compactRows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <Link
                    href={`/onboarding/reviewer/total/${row.id}`}
                    className="min-w-0 flex-1 font-medium text-slate-900 hover:underline"
                  >
                    {row.fullName ?? row.email ?? "Candidate"}
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    {(() => {
                      const readiness = getJoiningReadiness(row);
                      if (readiness === "confirmed") {
                        return (
                          <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                            Confirmed
                          </Badge>
                        );
                      }
                      if (readiness === "awaiting-division-head") {
                        return (
                          <Badge className="border-slate-200 bg-slate-100 text-slate-600">
                            Awaiting Division Head
                          </Badge>
                        );
                      }
                      if (readiness === "awaiting-hrbp") {
                        return (
                          <Badge className="border-slate-200 bg-slate-100 text-slate-600">
                            Awaiting HRBP
                          </Badge>
                        );
                      }
                      return canShowOnboardingProceedActions(row.status) ? (
                        <Button
                          size="sm"
                          disabled={confirmingId === row.id}
                          onClick={() => handleConfirm(row.id)}
                        >
                          Confirm
                        </Button>
                      ) : null;
                    })()}
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/onboarding/reviewer/total/${row.id}`}>
                        View
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  const tableLoading = initialLoading;
  const showTableOverlay = refreshing && !initialLoading;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search name, email, designation…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 border-slate-200 pl-9"
            />
          </div>
          <Select value={divisionFilter} onValueChange={handleDivisionFilterChange}>
            <SelectTrigger className="h-9 w-[160px] border-slate-200">
              <SelectValue placeholder="Division" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All divisions</SelectItem>
              {divisionOptions.map((d) => (
                <SelectItem key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={subdivisionFilter}
            onValueChange={(v) => {
              setSubdivisionFilter(v);
              setCurrentPage(1);
            }}
            disabled={availableSubdivisions.length === 0}
          >
            <SelectTrigger className="h-9 w-[160px] border-slate-200">
              <SelectValue placeholder="Subdivision" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All subdivisions</SelectItem>
              {scopedByDivision.some((r) => !r.subdivisionCode) && (
                <SelectItem value="unassigned">Unassigned</SelectItem>
              )}
              {availableSubdivisions.map((sub) => (
                <SelectItem key={sub.code} value={sub.code}>
                  {sub.code} — {sub.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v as "all" | "confirmed" | "pending");
              setCurrentPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-[120px] border-slate-200">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
            </SelectContent>
          </Select>
          {activeFiltersCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 gap-1 text-slate-600"
              onClick={clearFilters}
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            disabled={refreshing}
            onClick={() => loadAllData(true)}
          >
            <RefreshCw
              className={`mr-1.5 h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {initialLoading
            ? "Loading…"
            : `${totalCount} candidate${totalCount === 1 ? "" : "s"} · filters apply instantly`}
        </p>
      </div>

      <ApprovedOfferLettersBySubdivision
        rows={subdivisionCounts}
        activeSubdivision={subdivisionFilter}
        onSubdivisionSelect={handleSubdivisionSelect}
        loading={initialLoading}
      />

      {/* Table */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {showTableOverlay && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        )}
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-base font-semibold text-slate-900">
            Accepted offers & confirm
          </h2>
        </div>

        {tableLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-9 w-9 animate-spin text-slate-400" />
          </div>
        ) : paginatedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <FileText className="h-12 w-12 text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">
              No candidates match your filters
            </p>
            {activeFiltersCount > 0 && (
              <Button
                variant="link"
                className="mt-1"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Candidate</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Designation</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joining date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedRows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <Link
                          href={`/onboarding/reviewer/total/${row.id}`}
                          className="flex items-center gap-2 font-medium hover:text-blue-600"
                        >
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={row.profilePhotoUrl ?? undefined} />
                            <AvatarFallback>
                              <User className="h-4 w-4" />
                            </AvatarFallback>
                          </Avatar>
                          {row.fullName ?? row.email ?? "—"}
                        </Link>
                      </TableCell>
                      <TableCell className="text-slate-600">{row.email}</TableCell>
                      <TableCell className="text-slate-600">
                        {row.designation ?? "—"}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const readiness = getJoiningReadiness(row);
                          if (readiness === "confirmed") {
                            return (
                              <Badge className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700">
                                <CheckCircle className="h-3 w-3" />
                                Confirmed
                              </Badge>
                            );
                          }
                          if (readiness === "awaiting-division-head") {
                            return (
                              <Badge className="gap-1 border-slate-200 bg-slate-100 text-slate-600">
                                <Clock className="h-3 w-3" />
                                Awaiting Division Head
                              </Badge>
                            );
                          }
                          if (readiness === "awaiting-hrbp") {
                            return (
                              <Badge className="gap-1 border-slate-200 bg-slate-100 text-slate-600">
                                <Clock className="h-3 w-3" />
                                Awaiting HRBP
                              </Badge>
                            );
                          }
                          return (
                            <Badge className="gap-1 border-amber-200 bg-amber-50 text-amber-700">
                              <Clock className="h-3 w-3" />
                              Pending
                            </Badge>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {row.joiningDate
                          ? formatDisplayDate(toDateInputValue(row.joiningDate))
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {getJoiningReadiness(row) === "ready" &&
                            canShowOnboardingProceedActions(row.status) && (
                            <Button
                              size="sm"
                              disabled={confirmingId === row.id}
                              onClick={() => handleConfirm(row.id)}
                              className="gap-1 bg-emerald-600 hover:bg-emerald-700"
                            >
                              {confirmingId === row.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <>
                                  <CheckCircle className="h-4 w-4" />
                                  Confirm
                                </>
                              )}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1"
                            onClick={() => handleOpenJoiningDateDialog(row)}
                          >
                            <CalendarClock className="h-4 w-4" />
                            Joining date
                          </Button>
                          <Button variant="outline" size="sm" asChild>
                            <Link
                              href={`/onboarding/reviewer/total/${row.id}`}
                              className="gap-1"
                            >
                              <Eye className="h-4 w-4" />
                              View
                            </Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <PaginationComponent
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalCount}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={(n) => {
                setItemsPerPage(n);
                setCurrentPage(1);
              }}
              itemsPerPageOptions={PAGE_SIZE_OPTIONS}
              showItemsPerPage
              showInfo
            />
          </>
        )}
      </div>

      {/* Update joining date — Onboarding Reviewer, no time restriction */}
      <Dialog
        open={!!joiningDateCandidate}
        onOpenChange={(open) => !open && setJoiningDateCandidate(null)}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-emerald-500" />
              Update joining date
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-slate-600">
              Candidate:{" "}
              <span className="font-medium text-slate-900">
                {joiningDateCandidate?.fullName ?? joiningDateCandidate?.email}
              </span>
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                Commencement date
              </label>
              <Input
                type="date"
                value={toDateInputValue(joiningDateCandidate?.commencementDate)}
                disabled
                className="border-slate-200 bg-slate-50 text-sm text-slate-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                Joining date <span className="text-red-500">*</span>
              </label>
              <Input
                type="date"
                value={joiningDateValue}
                onChange={(e) => setJoiningDateValue(e.target.value)}
                className="border-slate-200 text-sm"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setJoiningDateCandidate(null)}
              disabled={savingJoiningDate}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={!joiningDateValue || savingJoiningDate}
              onClick={handleSaveJoiningDate}
            >
              {savingJoiningDate ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CalendarClock className="h-3.5 w-3.5" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
