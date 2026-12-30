"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Stamp,
  User,
  X,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getLeReapplyCandidates,
  submitLeReapplyForApproval,
  getLeReapplyApprovalEvents,
  reapplyLeReapplyEvent,
  cancelLeReapplyEvent,
  type LeReapplyCandidate,
  type LeReapplyEvent,
  type PaginationInfo,
  type PaginationMeta,
} from "@/api/division-er";
import { ApprovalTimeline } from "@/components/modules/shared/ApprovalTimeline";
import toast from "react-hot-toast";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(val: string | Date | null | undefined) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function daysSince(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const diff = Date.now() - new Date(dateStr).getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function getThreshold(entryType: LeReapplyCandidate["entryType"]): number {
  return entryType === "LE" ? 30 : 90;
}

function calcContractEndDate(commencementDate: string, years: number): Date {
  const d = new Date(commencementDate);
  d.setFullYear(d.getFullYear() + years);
  d.setDate(d.getDate() - 1);
  return d;
}

const ENTRY_TYPE_LABEL: Record<string, string> = {
  LE: "LE",
  ENTRY_VISA: "Entry Visa",
  POEA: "POEA",
};

const ENTRY_TYPE_STYLES: Record<string, string> = {
  LE: "bg-blue-100 text-blue-700 border-blue-200",
  ENTRY_VISA: "bg-violet-100 text-violet-700 border-violet-200",
  POEA: "bg-amber-100 text-amber-700 border-amber-200",
};

const CANDIDATES_PAGE_SIZE = 10;
const APPROVALS_PAGE_SIZE = 10;

// ─── Status badge ─────────────────────────────────────────────────────────────

function EventStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    PENDING: { label: "Pending", cls: "bg-amber-100 text-amber-700 border-amber-200" },
    IN_APPROVAL: { label: "In Approval", cls: "bg-blue-100 text-blue-700 border-blue-200" },
    APPROVED: { label: "Approved", cls: "bg-emerald-100 text-emerald-700 border-emerald-200" },
    REJECTED: { label: "Rejected", cls: "bg-red-100 text-red-700 border-red-200" },
    CANCELLED: { label: "Cancelled", cls: "bg-gray-100 text-gray-500 border-gray-200" },
  };
  const s = map[status] ?? { label: status, cls: "bg-gray-100 text-gray-500 border-gray-200" };
  return <Badge className={`text-xs shrink-0 ${s.cls}`}>{s.label}</Badge>;
}

// ─── Approvals tab ────────────────────────────────────────────────────────────

function ApprovalsTab() {
  const [events, setEvents] = useState<LeReapplyEvent[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [refreshKey, setRefreshKey] = useState(0);
  const [reapplying, setReapplying] = useState<string | null>(null);
  const [resubmitEventId, setResubmitEventId] = useState<string | null>(null);
  const [resubmitDate, setResubmitDate] = useState("");
  const [resubmitYears, setResubmitYears] = useState<1 | 2 | 3>(1);
  const [cancelEventId, setCancelEventId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const resubmitEvent = resubmitEventId ? events.find((e) => e.id === resubmitEventId) : null;

  const computedResubmitEndDate = useMemo(() => {
    if (!resubmitDate) return null;
    return calcContractEndDate(resubmitDate, resubmitYears);
  }, [resubmitDate, resubmitYears]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setLoading(true);
    getLeReapplyApprovalEvents({ page, limit: APPROVALS_PAGE_SIZE, search: debouncedSearch || undefined })
      .then((res) => {
        setEvents(res.events ?? []);
        setPagination(res.pagination ?? null);
      })
      .catch(() => toast.error("Failed to load LE reapply events"))
      .finally(() => setLoading(false));
  }, [page, debouncedSearch, refreshKey]);

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleReapply = async () => {
    if (!resubmitEventId) return;
    setReapplying(resubmitEventId);
    const eventId = resubmitEventId;
    setResubmitEventId(null);
    try {
      const res = await reapplyLeReapplyEvent(eventId, {
        newCommencementDate: resubmitDate,
        contractPeriodYears: resubmitYears,
      });
      toast.success(res.message || "Resubmitted for approval");
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error("Failed to resubmit");
    } finally {
      setReapplying(null);
      setResubmitDate("");
      setResubmitYears(1);
    }
  };

  const handleCancel = async () => {
    if (!cancelEventId) return;
    setCancelling(true);
    const eventId = cancelEventId;
    setCancelEventId(null);
    try {
      const res = await cancelLeReapplyEvent(eventId);
      toast.success(res.message || "Request rejected");
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error("Failed to reject request");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <>
      {/* Resubmit dialog */}
      <Dialog
        open={!!resubmitEventId}
        onOpenChange={(open) => {
          if (!open) {
            setResubmitEventId(null);
            setResubmitDate("");
            setResubmitYears(1);
          }
        }}
      >
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-blue-600">Resubmit LE Reapply Request</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-600 pt-2">
            Update and resubmit{" "}
            <span className="font-semibold text-gray-900">{resubmitEvent?.candidate.fullName}</span>{" "}
            for approval. The request will restart from step 1.
          </p>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="resubmit-commencement-date" className="text-sm text-gray-700">
                New Commencement Date <span className="text-red-500">*</span>
              </Label>
              <Input
                id="resubmit-commencement-date"
                type="date"
                required
                value={resubmitDate}
                onChange={(e) => setResubmitDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="resubmit-contract-period" className="text-sm text-gray-700">
                Contract Period <span className="text-red-500">*</span>
              </Label>
              <select
                id="resubmit-contract-period"
                value={resubmitYears}
                onChange={(e) => setResubmitYears(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full h-9 rounded-md border border-gray-200 bg-white px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
              >
                <option value={1}>1 Year</option>
                <option value={2}>2 Years</option>
                <option value={3}>3 Years</option>
              </select>
            </div>

            {computedResubmitEndDate && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
                <p className="text-xs font-medium text-blue-700 mb-1">Calculated New Contract End Date</p>
                <p className="text-sm font-semibold text-gray-900">{fmtDate(computedResubmitEndDate)}</p>
                <p className="text-xs text-blue-600 mt-0.5">
                  {resubmitYears} year{resubmitYears !== 1 ? "s" : ""} from new commencement date
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setResubmitEventId(null);
                setResubmitDate("");
                setResubmitYears(1);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="outline"
              className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
              disabled={!!reapplying || cancelling}
              onClick={() => {
                const id = resubmitEventId;
                setResubmitEventId(null);
                setResubmitDate("");
                setResubmitYears(1);
                setCancelEventId(id);
              }}
            >
              <XCircle className="w-4 h-4" />
              Reject Request
            </Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
              disabled={!resubmitDate || !!reapplying}
              onClick={handleReapply}
            >
              <RotateCcw className="w-4 h-4" />
              Resubmit for Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject confirmation dialog */}
      <Dialog open={!!cancelEventId} onOpenChange={(open) => { if (!open) setCancelEventId(null); }}>
        <DialogContent className="max-w-sm bg-white">
          <DialogHeader>
            <DialogTitle className="text-red-600">Reject LE Reapply Request</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-600 py-2">
            This will permanently reject the request. The candidate will need a new submission to proceed. Are you sure?
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCancelEventId(null)} disabled={cancelling}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
              disabled={cancelling}
              onClick={handleCancel}
            >
              {cancelling ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-500">
          Track LE reapply requests submitted for approval and resubmit rejected ones.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRefreshKey((k) => k + 1)}
          disabled={loading}
          className="gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by candidate name..."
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

      <div className="min-h-[22rem] max-h-[22rem] overflow-y-auto space-y-3">
        {loading ? (
          <div className="flex items-center justify-center h-[22rem] gap-2 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading...</span>
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[22rem] gap-3 text-gray-400">
            <FileText className="w-10 h-10" />
            <p className="text-sm">No LE reapply approval events found.</p>
          </div>
        ) : (
          events.map((event) => {
            const isOpen = expanded.has(event.id);
            const req = event.leReapplyRequest;
            return (
              <div
                key={event.id}
                className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
              >
                <div
                  className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition"
                  onClick={() => toggleExpand(event.id)}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="text-gray-400 shrink-0">
                      {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </span>
                    <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-amber-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 text-sm leading-tight">
                        {event.candidate.fullName}
                      </p>
                      <p className="text-xs text-gray-500">
                        {[event.candidate.divisionCode, event.candidate.subdivisionCode]
                          .filter(Boolean)
                          .join(" / ")}
                      </p>
                    </div>
                    {event.approval?.pendingAt && (
                      <span className="text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded-full px-2.5 py-0.5 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        Step {event.approval.pendingAt.stepOrder} —{" "}
                        {event.approval.pendingAt.role.displayName ?? event.approval.pendingAt.role.name}
                      </span>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-2 shrink-0 ml-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-xs text-gray-400">{fmtDate(event.createdAt)}</span>
                    <EventStatusBadge status={event.status} />
                    {["PENDING", "IN_APPROVAL"].includes(event.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                        disabled={cancelling}
                        onClick={() => setCancelEventId(event.id)}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </Button>
                    )}
                    {event.status === "REJECTED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 text-blue-600 border-blue-200 hover:bg-blue-50"
                        disabled={!!reapplying}
                        onClick={() => {
                          const req = event.leReapplyRequest;
                          setResubmitDate(req?.newCommencementDate ? new Date(req.newCommencementDate).toISOString().split("T")[0] : "");
                          setResubmitYears((req?.contractPeriodYears as 1 | 2 | 3) ?? 1);
                          setResubmitEventId(event.id);
                        }}
                      >
                        {reapplying === event.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        Resubmit
                      </Button>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-gray-100 px-5 py-5 bg-gray-50/40 space-y-4">
                    {event.status === "APPROVED" ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                        <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide mb-3">
                          Applied Values
                        </p>
                        <div className="space-y-2 text-sm">
                          <div>
                            <p className="text-xs text-emerald-600">Commencement Date</p>
                            <p className="font-medium text-gray-800">
                              {fmtDate(event.candidate.commencementDate)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-emerald-600">Contract End Date</p>
                            <p className="font-medium text-gray-800">
                              {fmtDate(event.candidate.contractEndDate)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-4">
                        <div className="rounded-xl border border-gray-200 bg-white p-4">
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                            Current Values
                          </p>
                          <div className="space-y-2 text-sm">
                            <div>
                              <p className="text-xs text-gray-400">Commencement Date</p>
                              <p className="font-medium text-gray-800">
                                {fmtDate(event.candidate.commencementDate)}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">Contract End Date</p>
                              <p className="font-medium text-gray-800">
                                {fmtDate(event.candidate.contractEndDate)}
                              </p>
                            </div>
                          </div>
                        </div>

                        {req ? (
                          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                            <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-3">
                              Requested Changes
                            </p>
                            <div className="space-y-2 text-sm">
                              <div>
                                <p className="text-xs text-amber-600">New Commencement Date</p>
                                <p className="font-medium text-gray-800">
                                  {fmtDate(req.newCommencementDate)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-amber-600">Contract Period</p>
                                <p className="font-medium text-gray-800">
                                  {req.contractPeriodYears} year{req.contractPeriodYears !== 1 ? "s" : ""}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-amber-600">New Contract End Date</p>
                                <p className="font-medium text-gray-800">
                                  {fmtDate(req.newContractEndDate)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 flex items-center justify-center">
                            <p className="text-xs text-gray-400 italic">No request details</p>
                          </div>
                        )}
                      </div>
                    )}

                    {event.approval?.transactions && event.approval.transactions.length > 0 && (
                      <ApprovalTimeline transactions={event.approval.transactions} />
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {pagination && (
        <div className="flex items-center justify-between mt-4 text-sm text-gray-500">
          <span>
            Showing{" "}
            <span className="font-medium text-gray-700">
              {pagination.totalCount === 0 ? 0 : (page - 1) * APPROVALS_PAGE_SIZE + 1}
            </span>
            {" – "}
            <span className="font-medium text-gray-700">
              {Math.min(page * APPROVALS_PAGE_SIZE, pagination.totalCount)}
            </span>{" "}
            of{" "}
            <span className="font-medium text-gray-700">{pagination.totalCount}</span>
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="h-8 w-8 p-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="px-2 text-xs text-gray-600">
              Page {page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-8 w-8 p-0"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  </>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function LeReapplyPage() {
  const [activeTab, setActiveTab] = useState<"candidates" | "approvals">("candidates");
  const [candidates, setCandidates] = useState<LeReapplyCandidate[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [candidatePage, setCandidatePage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [newCommencementDate, setNewCommencementDate] = useState("");
  const [contractPeriodYears, setContractPeriodYears] = useState<1 | 2 | 3>(1);

  const computedEndDate = useMemo(() => {
    if (!newCommencementDate) return null;
    return calcContractEndDate(newCommencementDate, contractPeriodYears);
  }, [newCommencementDate, contractPeriodYears]);

  const handleSubmitForApproval = async () => {
    if (!confirmId) return;
    setSubmitting(confirmId);
    setConfirmId(null);
    try {
      const res = await submitLeReapplyForApproval(confirmId, {
        newCommencementDate,
        contractPeriodYears,
      });
      if (res.success) {
        toast.success("LE reapply submitted for approval");
        fetchCandidates(candidatePage, search);
      } else {
        toast.error(res.message || "Failed to submit");
      }
    } catch {
      toast.error("Failed to submit for approval");
    } finally {
      setSubmitting(null);
      setNewCommencementDate("");
      setContractPeriodYears(1);
    }
  };

  const confirmCandidate = confirmId
    ? candidates.find((c) => c.id === confirmId)
    : null;

  const fetchCandidates = useCallback(async (page: number, searchQuery: string) => {
    setLoading(true);
    try {
      const res = await getLeReapplyCandidates({
        page,
        limit: CANDIDATES_PAGE_SIZE,
        search: searchQuery || undefined,
      });
      setCandidates(res.data ?? []);
      setPagination(res.pagination);
    } catch {
      toast.error("Failed to load LE reapply candidates");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCandidates(candidatePage, search);
  }, [fetchCandidates, candidatePage, search]);

  const grouped = candidates.reduce<Record<string, LeReapplyCandidate[]>>(
    (acc, c) => {
      const key = c.subdivisionCode ?? "(No Subdivision)";
      if (!acc[key]) acc[key] = [];
      acc[key].push(c);
      return acc;
    },
    {},
  );
  const subdivisionKeys = Object.keys(grouped).sort();

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <>
      {/* Submit for approval dialog */}
      <Dialog
        open={!!confirmId}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmId(null);
            setNewCommencementDate("");
            setContractPeriodYears(1);
          }
        }}
      >
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-amber-600">Submit LE Reapply for Approval</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-600 pt-2">
            Submit{" "}
            <span className="font-semibold text-gray-900">{confirmCandidate?.fullName}</span>{" "}
            for Landing Endorsement reapply. This will start the approval workflow (Division Head
            → Visa Approver → Visa Team Head).
          </p>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="new-commencement-date" className="text-sm text-gray-700">
                New Commencement Date <span className="text-red-500">*</span>
              </Label>
              <Input
                id="new-commencement-date"
                type="date"
                required
                value={newCommencementDate}
                onChange={(e) => setNewCommencementDate(e.target.value)}
              />
              {confirmCandidate?.commencementDate && (
                <p className="text-xs text-gray-400">
                  Current: {fmtDate(confirmCandidate.commencementDate)}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contract-period" className="text-sm text-gray-700">
                Contract Period <span className="text-red-500">*</span>
              </Label>
              <select
                id="contract-period"
                value={contractPeriodYears}
                onChange={(e) => setContractPeriodYears(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full h-9 rounded-md border border-gray-200 bg-white px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-amber-400"
              >
                <option value={1}>1 Year</option>
                <option value={2}>2 Years</option>
                <option value={3}>3 Years</option>
              </select>
            </div>

            {computedEndDate && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="text-xs font-medium text-amber-700 mb-1">Calculated New Contract End Date</p>
                <p className="text-sm font-semibold text-gray-900">{fmtDate(computedEndDate)}</p>
                <p className="text-xs text-amber-600 mt-0.5">
                  {contractPeriodYears} year{contractPeriodYears !== 1 ? "s" : ""} from new commencement date
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setConfirmId(null);
                setNewCommencementDate("");
                setContractPeriodYears(1);
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
              disabled={!newCommencementDate}
              onClick={handleSubmitForApproval}
            >
              <RotateCcw className="w-4 h-4" />
              Submit for Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="bg-linear-to-b from-gray-50 to-white px-7 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-xl">
              <Stamp className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">LE Reapply</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Candidates whose Landing Endorsement has expired the reapply threshold and have not
                yet arrived in Sri Lanka.
              </p>
            </div>
          </div>
          {activeTab === "candidates" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchCandidates(candidatePage, search)}
              disabled={loading}
              className="gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 border-b border-gray-200">
          <button
            onClick={() => setActiveTab("candidates")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition -mb-px ${activeTab === "candidates"
              ? "border-amber-500 text-amber-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
          >
            <span className="flex items-center gap-2">
              <Stamp className="w-4 h-4" />
              Eligible Candidates
              {candidates.length > 0 && (
                <span className="bg-amber-100 text-amber-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                  {candidates.length}
                </span>
              )}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("approvals")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition -mb-px ${activeTab === "approvals"
              ? "border-amber-500 text-amber-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
          >
            <span className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Approval Requests
            </span>
          </button>
        </div>

        {activeTab === "approvals" ? (
          <ApprovalsTab />
        ) : (
          <>
            {/* Threshold info */}
            <div className="flex flex-wrap gap-3 mb-5">
              <div className="flex items-center gap-2 text-xs bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                <span className="font-semibold text-blue-700">LE</span>
                <span className="text-blue-600">≥ 30 days since issue date</span>
              </div>
              <div className="flex items-center gap-2 text-xs bg-violet-50 border border-violet-200 rounded-lg px-3 py-2">
                <span className="font-semibold text-violet-700">Entry Visa</span>
                <span className="text-violet-600">≥ 90 days since issue date</span>
              </div>
              <div className="flex items-center gap-2 text-xs bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <span className="font-semibold text-amber-700">POEA</span>
                <span className="text-amber-600">≥ 90 days since issue date</span>
              </div>
            </div>

            {/* Search */}
            <div className="relative mb-5 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search by name, employee no, subdivision..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setCandidatePage(1); setExpanded(new Set()); }}
                className="pl-9"
              />
              {search && (
                <button
                  onClick={() => { setSearch(""); setCandidatePage(1); setExpanded(new Set()); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Content */}
            {loading ? (
              <div className="flex items-center justify-center py-20 gap-2 text-gray-500">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Loading...</span>
              </div>
            ) : candidates.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
                <Stamp className="w-10 h-10" />
                <p className="text-sm">No candidates require LE reapply at this time.</p>
              </div>
            ) : (
              <>
                <div className="min-h-[26rem] max-h-[26rem] overflow-y-auto">
                  <div className="space-y-8">
                    {subdivisionKeys.map((subdivision) => (
                      <div key={subdivision}>
                        <div className="flex items-center gap-3 mb-3">
                          <div className="h-px flex-1 bg-gray-200" />
                          <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full border border-gray-200">
                            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                              {subdivision}
                            </span>
                            <span className="text-xs text-gray-400">
                              {grouped[subdivision].length} candidate
                              {grouped[subdivision].length !== 1 ? "s" : ""}
                            </span>
                          </div>
                          <div className="h-px flex-1 bg-gray-200" />
                        </div>

                        <div className="space-y-3">
                          {grouped[subdivision].map((candidate) => {
                            const threshold = getThreshold(candidate.entryType);
                            const cutoff = new Date(Date.now() - threshold * 24 * 60 * 60 * 1000);

                            const selfVI = candidate.visaImmigration.find(
                              (v) => v.relationWithCandidate === "SELF" || v.relationWithCandidate === null,
                            );
                            const matchingDependants = candidate.visaImmigration.filter(
                              (v) =>
                                v.relationWithCandidate !== "SELF" &&
                                v.relationWithCandidate !== null &&
                                v.arrivalDateToSriLanka === null &&
                                v.landingEndorsementIssuedDate !== null &&
                                new Date(v.landingEndorsementIssuedDate) <= cutoff,
                            );

                            const vi = selfVI ?? candidate.visaImmigration[0];
                            const isOpen = expanded.has(candidate.id);
                            const daysElapsed = daysSince(vi?.landingEndorsementIssuedDate);
                            const daysOver = Math.max(0, daysElapsed - threshold);
                            const entryLabel =
                              ENTRY_TYPE_LABEL[candidate.entryType ?? ""] ??
                              candidate.entryType ??
                              "—";
                            const entryStyle =
                              ENTRY_TYPE_STYLES[candidate.entryType ?? ""] ??
                              "bg-gray-100 text-gray-600 border-gray-200";

                            return (
                              <div
                                key={candidate.id}
                                className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
                              >
                                <div
                                  className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition"
                                  onClick={() => toggleExpand(candidate.id)}
                                >
                                  <div className="flex items-center gap-4 min-w-0">
                                    <span className="text-gray-400 shrink-0">
                                      {isOpen ? (
                                        <ChevronDown className="w-4 h-4" />
                                      ) : (
                                        <ChevronRight className="w-4 h-4" />
                                      )}
                                    </span>
                                    <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                                      <User className="w-4 h-4 text-amber-600" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-gray-900 text-sm leading-tight">
                                        {candidate.fullName}
                                      </p>
                                      <p className="text-xs text-gray-500">
                                        {candidate.employeeNo ? `#${candidate.employeeNo} · ` : ""}
                                        {candidate.divisionCode}
                                        {candidate.subdivisionCode ? ` / ${candidate.subdivisionCode}` : ""}
                                      </p>
                                    </div>
                                    <Badge className={`text-xs shrink-0 ${entryStyle}`}>
                                      {entryLabel}
                                    </Badge>
                                    {matchingDependants.length > 0 && (
                                      <span className="text-xs bg-orange-100 text-orange-700 border border-orange-200 rounded-full px-2 py-0.5 shrink-0">
                                        {matchingDependants.length} dependant
                                        {matchingDependants.length !== 1 ? "s" : ""}
                                      </span>
                                    )}
                                  </div>

                                  <div
                                    className="flex items-center gap-3 shrink-0 ml-4"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {vi?.landingEndorsementIssuedDate && (
                                      <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 rounded-full px-2.5 py-0.5">
                                        Issued:{" "}
                                        <span className="font-medium text-gray-700">
                                          {fmtDate(vi.landingEndorsementIssuedDate)}
                                        </span>
                                      </span>
                                    )}
                                    <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 rounded-full px-2.5 py-0.5">
                                      {daysElapsed} day{daysElapsed !== 1 ? "s" : ""} elapsed
                                    </span>
                                    {daysOver > 0 && (
                                      <span className="flex items-center gap-1 text-xs bg-red-100 text-red-700 border border-red-200 rounded-full px-2.5 py-0.5">
                                        <AlertCircle className="w-3 h-3" />
                                        {daysOver} day{daysOver !== 1 ? "s" : ""} overdue
                                      </span>
                                    )}
                                    <Button
                                      size="sm"
                                      className="h-8 gap-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs shrink-0"
                                      disabled={submitting === candidate.id}
                                      onClick={() => setConfirmId(candidate.id)}
                                    >
                                      {submitting === candidate.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      )}
                                      Submit Reapply
                                    </Button>
                                  </div>
                                </div>

                                {isOpen && (
                                  <div className="border-t border-gray-100 px-5 py-5 bg-gray-50/40">
                                    <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
                                      <div>
                                        <p className="text-xs text-gray-500 mb-0.5">Email</p>
                                        <p className="font-medium text-gray-800">{candidate.email}</p>
                                      </div>
                                      <div>
                                        <p className="text-xs text-gray-500 mb-0.5">Contact</p>
                                        <p className="font-medium text-gray-800">{candidate.contactNumber}</p>
                                      </div>
                                      <div>
                                        <p className="text-xs text-gray-500 mb-0.5">Position</p>
                                        <p className="font-medium text-gray-800">{candidate.positionAppliedFor}</p>
                                      </div>
                                      <div>
                                        <p className="text-xs text-gray-500 mb-0.5">Nationality</p>
                                        <p className="font-medium text-gray-800">{candidate.nationality}</p>
                                      </div>
                                      <div>
                                        <p className="text-xs text-gray-500 mb-0.5">Commencement Date</p>
                                        <p className="font-medium text-gray-800">
                                          {fmtDate(candidate.commencementDate)}
                                        </p>
                                      </div>
                                      {vi && (
                                        <>
                                          <div>
                                            <p className="text-xs text-gray-500 mb-0.5">Passport Number</p>
                                            <p className="font-medium text-gray-800 font-mono">
                                              {vi.passportNumber ?? "—"}
                                            </p>
                                          </div>
                                          <div>
                                            <p className="text-xs text-gray-500 mb-0.5">LE Issue Date</p>
                                            <p className="font-medium text-gray-800">
                                              {fmtDate(vi.landingEndorsementIssuedDate)}
                                            </p>
                                          </div>
                                          <div>
                                            <p className="text-xs text-gray-500 mb-0.5">LE Type</p>
                                            <p className="font-medium text-gray-800">
                                              {vi.landingEndorsementType ?? "—"}
                                            </p>
                                          </div>
                                          <div>
                                            <p className="text-xs text-gray-500 mb-0.5">LE Reissued Date</p>
                                            <p className="font-medium text-gray-800">
                                              {fmtDate(vi.landingEndorsementReissuedDate)}
                                            </p>
                                          </div>
                                          <div>
                                            <p className="text-xs text-gray-500 mb-0.5">Arrival to Sri Lanka</p>
                                            <p className="font-medium text-gray-800">
                                              {fmtDate(vi.arrivalDateToSriLanka)}
                                            </p>
                                          </div>
                                        </>
                                      )}
                                      <div>
                                        <p className="text-xs text-gray-500 mb-0.5">Reapply Threshold</p>
                                        <p className="font-medium text-gray-800">
                                          {threshold} days ({entryLabel})
                                        </p>
                                      </div>
                                    </div>

                                    {matchingDependants.length > 0 && (
                                      <div className="mt-4">
                                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                                          Dependants Requiring LE Reapply
                                        </p>
                                        <div className="space-y-2">
                                          {matchingDependants.map((dep) => {
                                            const depDays = daysSince(dep.landingEndorsementIssuedDate);
                                            const depOver = Math.max(0, depDays - threshold);
                                            return (
                                              <div
                                                key={dep.id}
                                                className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3"
                                              >
                                                <div className="flex items-center justify-between mb-2">
                                                  <div className="flex items-center gap-2">
                                                    <span className="text-sm font-semibold text-gray-800">
                                                      {dep.passportFullName ?? "—"}
                                                    </span>
                                                    <Badge className="text-xs bg-orange-100 text-orange-700 border-orange-200">
                                                      {dep.relationWithCandidate}
                                                    </Badge>
                                                  </div>
                                                  {depOver > 0 && (
                                                    <span className="flex items-center gap-1 text-xs bg-red-100 text-red-700 border border-red-200 rounded-full px-2 py-0.5">
                                                      <AlertCircle className="w-3 h-3" />
                                                      {depOver} day{depOver !== 1 ? "s" : ""} overdue
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm">
                                                  <div>
                                                    <p className="text-xs text-gray-500">Passport</p>
                                                    <p className="font-medium text-gray-800 font-mono">
                                                      {dep.passportNumber ?? "—"}
                                                    </p>
                                                  </div>
                                                  <div>
                                                    <p className="text-xs text-gray-500">Nationality</p>
                                                    <p className="font-medium text-gray-800">
                                                      {dep.passportNationality ?? "—"}
                                                    </p>
                                                  </div>
                                                  <div>
                                                    <p className="text-xs text-gray-500">LE Issue Date</p>
                                                    <p className="font-medium text-gray-800">
                                                      {fmtDate(dep.landingEndorsementIssuedDate)}
                                                    </p>
                                                  </div>
                                                  <div>
                                                    <p className="text-xs text-gray-500">LE Type</p>
                                                    <p className="font-medium text-gray-800">
                                                      {dep.landingEndorsementType ?? "—"}
                                                    </p>
                                                  </div>
                                                  <div>
                                                    <p className="text-xs text-gray-500">LE Reissued Date</p>
                                                    <p className="font-medium text-gray-800">
                                                      {fmtDate(dep.landingEndorsementReissuedDate)}
                                                    </p>
                                                  </div>
                                                  <div>
                                                    <p className="text-xs text-gray-500">Days Elapsed</p>
                                                    <p className="font-medium text-gray-800">
                                                      {depDays} day{depDays !== 1 ? "s" : ""}
                                                    </p>
                                                  </div>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {pagination && (
                  <div className="flex items-center justify-between mt-4 text-sm text-gray-500">
                    <span>
                      Showing{" "}
                      <span className="font-medium text-gray-700">
                        {pagination.totalCount === 0 ? 0 : (candidatePage - 1) * CANDIDATES_PAGE_SIZE + 1}
                      </span>
                      {" – "}
                      <span className="font-medium text-gray-700">
                        {Math.min(candidatePage * CANDIDATES_PAGE_SIZE, pagination.totalCount)}
                      </span>{" "}
                      of{" "}
                      <span className="font-medium text-gray-700">{pagination.totalCount}</span>{" "}
                      candidates
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={candidatePage <= 1}
                        onClick={() => setCandidatePage((p) => p - 1)}
                        className="h-8 w-8 p-0"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </Button>
                      {(() => {
                        const total = pagination.totalPages;
                        const pages: (number | "…")[] = [];
                        if (total <= 7) {
                          for (let i = 1; i <= total; i++) pages.push(i);
                        } else {
                          pages.push(1);
                          if (candidatePage > 3) pages.push("…");
                          for (
                            let i = Math.max(2, candidatePage - 1);
                            i <= Math.min(total - 1, candidatePage + 1);
                            i++
                          ) {
                            pages.push(i);
                          }
                          if (candidatePage < total - 2) pages.push("…");
                          pages.push(total);
                        }
                        return pages.map((p, idx) =>
                          p === "…" ? (
                            <span key={`ellipsis-${idx}`} className="px-1 text-gray-400 select-none">…</span>
                          ) : (
                            <button
                              key={p}
                              onClick={() => setCandidatePage(p as number)}
                              className={`h-8 min-w-[2rem] px-2 rounded-md border text-xs font-medium transition ${candidatePage === p
                                ? "bg-amber-500 border-amber-500 text-white"
                                : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                                }`}
                            >
                              {p}
                            </button>
                          ),
                        );
                      })()}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={candidatePage >= pagination.totalPages}
                        onClick={() => setCandidatePage((p) => p + 1)}
                        className="h-8 w-8 p-0"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
