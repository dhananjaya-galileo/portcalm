"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import {
  Calendar,
  CheckCircle,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";

import {
  getOnboardingInductionCandidates,
  updateCandidateInductionCompletion,
  bulkBookInduction,
  type OnboardingInductionCandidateRow,
} from "@/api/onboarding-team";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Role } from "@/constants/roles";

const PAGE_SIZE_OPTIONS = [10, 25, 50];
const TODAY_INPUT_MAX = new Date().toISOString().slice(0, 10);

type InductionSectionProps = {
  role: Role.DIVISION_ER | Role.ONBOARDING_REVIEWER | Role.ONBOARDING_APPROVER;
};

function toDateInputValue(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getCandidateDetailsHref(
  role: Role.DIVISION_ER | Role.ONBOARDING_REVIEWER | Role.ONBOARDING_APPROVER,
  candidateId: string,
) {
  if (role === Role.DIVISION_ER) {
    return `/division-er/employees/${candidateId}`;
  }
  if (role === Role.ONBOARDING_REVIEWER) {
    return `/onboarding/reviewer/total/${candidateId}`;
  }
  return `/onboarding/approver/total/${candidateId}`;
}

function renderHcuBadge(row: OnboardingInductionCandidateRow) {
  const visa = row.visaImmigration?.[0];
  const isCleared = Boolean(
    row.isHcuCleared || visa?.healthCheckResultStatus === "APPROVED",
  );
  const isRejected = visa?.healthCheckResultStatus === "REJECTED";

  if (isCleared) {
    return (
      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
        APPROVED
      </Badge>
    );
  }

  if (isRejected) {
    return (
      <Badge className="border-rose-200 bg-rose-50 text-rose-700">
        REJECTED
      </Badge>
    );
  }

  if (visa?.healthCheckAppointment || row.hcuAppointmentConfirm) {
    return (
      <Badge className="border-amber-200 bg-amber-50 text-amber-700">
        {visa?.healthCheckResultStatus || "PENDING"}
      </Badge>
    );
  }

  return (
    <Badge className="border-slate-200 bg-slate-50 text-slate-600">
      NOT SCHEDULED
    </Badge>
  );
}

function InductionSectionContent({ role }: InductionSectionProps) {
  const isDivisionEr = role === Role.DIVISION_ER;

  const searchParams = useSearchParams();
  const urlCandidateId = searchParams?.get("candidateId") || "";
  const urlFullName = searchParams?.get("fullName") || "";

  const [rows, setRows] = useState<OnboardingInductionCandidateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState(urlFullName || "");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | "expat" | "local">(
    "all",
  );
  const [bookedFilter, setBookedFilter] = useState<
    "all" | "booked" | "unbooked"
  >("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [dateDrafts, setDateDrafts] = useState<Record<string, string>>({});
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [bulkDate, setBulkDate] = useState("");
  const [bulkNotes, setBulkNotes] = useState("");
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const loadRows = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await getOnboardingInductionCandidates();
      const data = res?.data ?? [];
      setRows(data);
      setDateDrafts((prev) => {
        const next = { ...prev };
        for (const row of data) {
          if (!(row.id in next)) {
            next[row.id] = toDateInputValue(row.inductionDate);
          }
        }
        return next;
      });
    } catch {
      toast.error("Failed to load induction candidates.");
      setRows([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesSearch =
        query.length === 0 ||
        (row.fullName ?? "").toLowerCase().includes(query) ||
        (row.email ?? "").toLowerCase().includes(query) ||
        (row.employeeId ?? "").toLowerCase().includes(query) ||
        (row.id ?? "").toLowerCase().includes(query) ||
        (row.positionAppliedFor ?? "").toLowerCase().includes(query) ||
        (row.divisionCode ?? "").toLowerCase().includes(query) ||
        (urlCandidateId.length > 0 && row.id === urlCandidateId);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "completed" && row.inductionCompleted) ||
        (statusFilter === "pending" && !row.inductionCompleted);

      const matchesScope =
        scopeFilter === "all" ||
        (scopeFilter === "expat" && row.isExpat === true) ||
        (scopeFilter === "local" && row.isExpat !== true);

      const matchesBooked =
        bookedFilter === "all" ||
        (bookedFilter === "booked" && row.inductionBooked === true) ||
        (bookedFilter === "unbooked" && row.inductionBooked !== true);

      return matchesSearch && matchesStatus && matchesScope && matchesBooked;
    });
  }, [rows, search, statusFilter, scopeFilter, bookedFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRows.slice(start, start + itemsPerPage);
  }, [filteredRows, currentPage, itemsPerPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, scopeFilter, bookedFilter]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const selectablePageRows = useMemo(
    () => paginatedRows.filter((row) => !row.inductionCompleted),
    [paginatedRows],
  );

  const allPageRowsSelected =
    selectablePageRows.length > 0 &&
    selectablePageRows.every((row) => selectedIds.has(row.id));

  const toggleSelectAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageRowsSelected) {
        selectablePageRows.forEach((row) => next.delete(row.id));
      } else {
        selectablePageRows.forEach((row) => next.add(row.id));
      }
      return next;
    });
  };

  const toggleSelectRow = (candidateId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(candidateId)) next.delete(candidateId);
      else next.add(candidateId);
      return next;
    });
  };

  const handleBulkBook = async () => {
    if (selectedIds.size === 0) {
      toast.error("Select at least one candidate to book.");
      return;
    }
    if (!bulkDate) {
      toast.error("Please select the induction booking date.");
      return;
    }
    if (bulkDate < TODAY_INPUT_MAX) {
      toast.error("Induction booking date cannot be in the past.");
      return;
    }

    setBulkSubmitting(true);
    try {
      const res = await bulkBookInduction({
        candidateIds: Array.from(selectedIds),
        inductionBookedDate: bulkDate,
        inductionBookingNotes: bulkNotes || null,
      });
      if (!res?.success) {
        throw new Error(res?.message || "Failed to book induction session");
      }

      toast.success(
        `Induction session booked for ${selectedIds.size} candidate${selectedIds.size === 1 ? "" : "s"}.`,
      );
      setSelectedIds(new Set());
      setBulkDate("");
      setBulkNotes("");
      setBulkDialogOpen(false);
      await loadRows(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to book induction session",
      );
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleSave = async (
    candidateId: string,
    inductionCompleted: boolean,
  ) => {
    const inductionDate = dateDrafts[candidateId] ?? "";
    if (inductionCompleted && !inductionDate) {
      toast.error("Please select the induction completed date.");
      return;
    }

    setSavingIds((prev) => ({ ...prev, [candidateId]: true }));
    try {
      const res = await updateCandidateInductionCompletion(candidateId, {
        inductionCompleted,
        inductionDate: inductionCompleted ? inductionDate : null,
      });
      if (!res?.success) {
        throw new Error(res?.message || "Failed to update induction status");
      }

      toast.success(
        inductionCompleted
          ? "Induction marked as completed."
          : "Induction status cleared.",
      );
      await loadRows(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to update induction status",
      );
    } finally {
      setSavingIds((prev) => ({ ...prev, [candidateId]: false }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-55 flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search candidate, email, employee ID..."
              className="h-9 border-slate-200 pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(value) =>
              setStatusFilter(value as "all" | "pending" | "completed")
            }
          >
            <SelectTrigger className="h-9 w-40 border-slate-200">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={scopeFilter}
            onValueChange={(value) =>
              setScopeFilter(value as "all" | "expat" | "local")
            }
          >
            <SelectTrigger className="h-9 w-44 border-slate-200">
              <SelectValue placeholder="Candidates" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All candidates</SelectItem>
              <SelectItem value="expat">Expat candidates</SelectItem>
              <SelectItem value="local">Local candidates</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={bookedFilter}
            onValueChange={(value) =>
              setBookedFilter(value as "all" | "booked" | "unbooked")
            }
          >
            <SelectTrigger className="h-9 w-40 border-slate-200">
              <SelectValue placeholder="Booking" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All bookings</SelectItem>
              <SelectItem value="booked">Booked</SelectItem>
              <SelectItem value="unbooked">Not booked</SelectItem>
            </SelectContent>
          </Select>
          {(search ||
            statusFilter !== "all" ||
            scopeFilter !== "all" ||
            bookedFilter !== "all") && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 gap-1 text-slate-600"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setScopeFilter("all");
                setBookedFilter("all");
              }}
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
            onClick={() => loadRows(true)}
          >
            <RefreshCw
              className={`mr-1.5 h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {loading
            ? "Loading induction candidates..."
            : `${filteredRows.length} ${scopeFilter === "expat" ? "expat " : scopeFilter === "local" ? "local " : ""}candidate${filteredRows.length === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Induction Candidates
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {isDivisionEr
                  ? "Select employees pending induction and book them into a session."
                  : scopeFilter === "expat"
                    ? "Expat candidates who have joined. Mark induction as completed once the booked session is conducted."
                    : scopeFilter === "local"
                      ? "Local candidates who have joined. Mark induction as completed once the booked session is conducted."
                      : "All candidates who have joined. Mark induction as completed once the booked session is conducted."}
              </p>
            </div>
            {isDivisionEr && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">
                  {selectedIds.size > 0
                    ? `${selectedIds.size} selected`
                    : "No candidates selected"}
                </span>
                {selectedIds.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-slate-600"
                    onClick={() => setSelectedIds(new Set())}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  size="sm"
                  className="h-8 bg-blue-600 hover:bg-blue-700"
                  disabled={selectedIds.size === 0}
                  onClick={() => setBulkDialogOpen(true)}
                >
                  <Calendar className="mr-1.5 h-4 w-4" />
                  Book Induction
                </Button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-9 w-9 animate-spin text-slate-400" />
          </div>
        ) : paginatedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Calendar className="h-12 w-12 text-slate-300" />
            <p className="mt-3 font-medium text-slate-600">
              No induction candidates found
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {isDivisionEr && (
                      <TableHead className="w-10">
                        <Checkbox
                          checked={allPageRowsSelected}
                          disabled={selectablePageRows.length === 0}
                          onCheckedChange={toggleSelectAllOnPage}
                          aria-label="Select all candidates on this page"
                        />
                      </TableHead>
                    )}
                    <TableHead>Candidate</TableHead>
                    <TableHead>HCU Status</TableHead>
                    <TableHead>HCU Booked Time</TableHead>
                    <TableHead>Reviewer Confirmed</TableHead>
                    <TableHead>Induction Booking</TableHead>
                    <TableHead>Induction</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedRows.map((row) => {
                    const visa = row.visaImmigration[0];
                    const saving = Boolean(savingIds[row.id]);
                    return (
                      <TableRow key={row.id}>
                        {isDivisionEr && (
                          <TableCell>
                            <Checkbox
                              checked={selectedIds.has(row.id)}
                              disabled={row.inductionCompleted}
                              onCheckedChange={() => toggleSelectRow(row.id)}
                              aria-label={`Select ${row.fullName ?? "candidate"}`}
                            />
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="flex items-start gap-3">
                            <Avatar className="h-9 w-9">
                              <AvatarFallback>
                                <User className="h-4 w-4" />
                              </AvatarFallback>
                            </Avatar>
                            <div className="space-y-1">
                              <Link
                                href={getCandidateDetailsHref(role, row.id)}
                                className="font-medium text-slate-900 hover:text-blue-600"
                              >
                                {row.fullName ?? "Candidate"}
                              </Link>
                              <p className="text-xs text-slate-500">
                                {row.employeeId ?? "—"} ·{" "}
                                {row.positionAppliedFor ?? "—"}
                              </p>
                              <p className="text-xs text-slate-500">
                                {row.email ?? "—"}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.isExpat ? (
                            <div className="space-y-1">
                              {renderHcuBadge(row)}
                              <p className="text-xs text-slate-500">
                                HCU Date:{" "}
                                {formatDisplayDate(
                                  visa?.healthCheckAppointment ?? null,
                                )}
                              </p>
                            </div>
                          ) : (
                            <span className="text-sm text-slate-400">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-slate-600">
                          {row.isExpat
                            ? (visa?.hcuBookedAppointmentTime ?? "—")
                            : "—"}
                        </TableCell>
                        <TableCell>
                          {row.isExpat ? (
                            <span className="text-sm text-slate-400">—</span>
                          ) : (
                            <Badge
                              className={
                                row.onBoardingReviewerConfirmed
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-amber-200 bg-amber-50 text-amber-700"
                              }
                            >
                              {row.onBoardingReviewerConfirmed
                                ? "Confirmed"
                                : "Pending"}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1 min-w-40">
                            <Badge
                              className={
                                row.inductionBooked
                                  ? "border-blue-200 bg-blue-50 text-blue-700"
                                  : "border-slate-200 bg-slate-50 text-slate-600"
                              }
                            >
                              {row.inductionBooked ? "Booked" : "Not booked"}
                            </Badge>
                            {row.inductionBooked && (
                              <p className="text-xs text-slate-500">
                                {formatDisplayDate(row.inductionBookedDate)}
                              </p>
                            )}
                            {row.inductionBookingNotes && (
                              <p
                                className="max-w-45 truncate text-xs text-slate-400"
                                title={row.inductionBookingNotes}
                              >
                                {row.inductionBookingNotes}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-2 min-w-55">
                            <div className="flex items-center gap-2">
                              <Badge
                                className={
                                  row.inductionCompleted
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-amber-200 bg-amber-50 text-amber-700"
                                }
                              >
                                {row.inductionCompleted
                                  ? "Completed"
                                  : "Pending"}
                              </Badge>
                              <span className="text-xs text-slate-500">
                                {row.inductionCompleted
                                  ? formatDisplayDate(row.inductionDate)
                                  : "Date not set"}
                              </span>
                            </div>
                            {!isDivisionEr && (
                              <Input
                                type="date"
                                value={dateDrafts[row.id] ?? ""}
                                onChange={(event) =>
                                  setDateDrafts((prev) => ({
                                    ...prev,
                                    [row.id]: event.target.value,
                                  }))
                                }
                                max={TODAY_INPUT_MAX}
                                disabled={saving}
                                className="h-9"
                              />
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" asChild>
                              <Link
                                href={getCandidateDetailsHref(role, row.id)}
                              >
                                <Eye className="mr-1.5 h-4 w-4" />
                                View
                              </Link>
                            </Button>
                            {!isDivisionEr &&
                              (row.inductionCompleted ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={saving}
                                  onClick={() => handleSave(row.id, false)}
                                >
                                  {saving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    "Clear"
                                  )}
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  disabled={saving}
                                  onClick={() => handleSave(row.id, true)}
                                  className="bg-emerald-600 hover:bg-emerald-700"
                                >
                                  {saving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <>
                                      <CheckCircle className="mr-1.5 h-4 w-4" />
                                      Mark Complete
                                    </>
                                  )}
                                </Button>
                              ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <PaginationComponent
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredRows.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={(value) => {
                setItemsPerPage(value);
                setCurrentPage(1);
              }}
              itemsPerPageOptions={PAGE_SIZE_OPTIONS}
              showItemsPerPage
              showInfo
            />
          </>
        )}
      </div>

      {isDivisionEr && (
        <Dialog
          open={bulkDialogOpen}
          onOpenChange={(open) => {
            if (!bulkSubmitting) setBulkDialogOpen(open);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Book Induction Session</DialogTitle>
              <DialogDescription>
                Book {selectedIds.size} selected candidate
                {selectedIds.size === 1 ? "" : "s"} into an induction
                session.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Induction Date
                </label>
                <Input
                  type="date"
                  value={bulkDate}
                  onChange={(event) => setBulkDate(event.target.value)}
                  min={TODAY_INPUT_MAX}
                  disabled={bulkSubmitting}
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Notes (optional)
                </label>
                <Textarea
                  value={bulkNotes}
                  onChange={(event) => setBulkNotes(event.target.value)}
                  placeholder="Venue, time, or other instructions..."
                  disabled={bulkSubmitting}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={bulkSubmitting}
                onClick={() => setBulkDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                disabled={bulkSubmitting}
                onClick={handleBulkBook}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {bulkSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Confirm Booking"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export default function InductionSection(props: InductionSectionProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading induction candidates...
        </div>
      }
    >
      <InductionSectionContent {...props} />
    </Suspense>
  );
}
