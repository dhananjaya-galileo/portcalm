"use client";

import { useState, useEffect } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  History,
  Loader2,
  RefreshCw,
  Search,
  Stamp,
  User,
  X,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import type { LeReapplyEvent, PaginationMeta } from "@/api/division-er";
import { ApprovalTimeline } from "@/components/modules/shared/ApprovalTimeline";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(val: string | null | undefined) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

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

// ─── Action dialog ────────────────────────────────────────────────────────────

function ActionDialog({
  event,
  action,
  onClose,
  onDone,
  actOnEvent,
}: {
  event: LeReapplyEvent;
  action: "APPROVE" | "REJECT";
  onClose: () => void;
  onDone: () => void;
  actOnEvent: (eventId: string, action: "APPROVE" | "REJECT", comment?: string) => Promise<{ success: boolean; message: string }>;
}) {
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isReject = action === "REJECT";

  const handleSubmit = async () => {
    if (isReject && !comment.trim()) {
      toast.error("Please provide a reason for rejection");
      return;
    }
    setSubmitting(true);
    try {
      const res = await actOnEvent(event.id, action, comment.trim() || undefined);
      toast.success(res.message || (isReject ? "Request rejected" : "Request approved"));
      onDone();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <DialogTitle className={isReject ? "text-red-600" : "text-emerald-600"}>
            {isReject ? "Reject LE Reapply Request" : "Approve LE Reapply Request"}
          </DialogTitle>
        </DialogHeader>

        <div className="py-2 space-y-3">
          <p className="text-sm text-gray-600">
            {isReject
              ? "Rejecting will send this request back to the Division ER for correction."
              : "Approving will advance this request to the next step in the approval chain."}
          </p>
          <p className="text-sm font-medium text-gray-800">
            Candidate: <span className="font-semibold">{event.candidate.fullName}</span>
          </p>
          {event.leReapplyRequest && (
            <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-500">New Commencement Date</span>
                <span className="font-medium text-gray-800">
                  {fmtDate(event.leReapplyRequest.newCommencementDate)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Contract Period</span>
                <span className="font-medium text-gray-800">
                  {event.leReapplyRequest.contractPeriodYears} year
                  {event.leReapplyRequest.contractPeriodYears !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">New Contract End Date</span>
                <span className="font-medium text-gray-800">
                  {fmtDate(event.leReapplyRequest.newContractEndDate)}
                </span>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="comment" className="text-sm">
              Comment {isReject && <span className="text-red-500">*</span>}
            </Label>
            <Textarea
              id="comment"
              placeholder={isReject ? "Reason for rejection (required)" : "Optional comment"}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className={
              isReject
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
            ) : isReject ? (
              <XCircle className="w-4 h-4 mr-1.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mr-1.5" />
            )}
            {isReject ? "Reject" : "Approve"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Pagination bar ───────────────────────────────────────────────────────────

function PaginationBar({
  pagination,
  page,
  loading,
  onPageChange,
}: {
  pagination: PaginationMeta | null;
  page: number;
  loading: boolean;
  onPageChange: (p: number) => void;
}) {
  if (!pagination) return null;
  const start = (page - 1) * pagination.limit + 1;
  const end = Math.min(page * pagination.limit, pagination.totalCount);
  return (
    <div className="flex items-center justify-between pt-4 mt-2 border-t border-gray-100 text-sm text-gray-500">
      <span>
        Showing {pagination.totalCount === 0 ? 0 : start}–{end} of {pagination.totalCount} events
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-1"
          disabled={page === 1 || loading}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </Button>
        <span className="text-sm text-gray-600 px-1">
          Page {page} of {pagination.totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="gap-1"
          disabled={page === pagination.totalPages || loading}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

// ─── Main shared component ────────────────────────────────────────────────────

const PAGE_SIZE = 10;

interface Props {
  fetchEvents: (params: {
    page?: number;
    limit?: number;
    search?: string;
  }) => Promise<{ events: LeReapplyEvent[]; pagination: PaginationMeta }>;
  actOnEvent: (
    eventId: string,
    action: "APPROVE" | "REJECT",
    comment?: string,
  ) => Promise<{ success: boolean; message: string }>;
  fetchHistory: (params?: {
    page?: number;
    limit?: number;
    search?: string;
  }) => Promise<{ events: LeReapplyEvent[]; pagination: PaginationMeta }>;
}

// ─── Event card (shared between tabs) ────────────────────────────────────────

function EventCard({
  event,
  expanded,
  onToggle,
  actions,
}: {
  event: LeReapplyEvent;
  expanded: boolean;
  onToggle: () => void;
  actions?: React.ReactNode;
}) {
  const req = event.leReapplyRequest;
  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
      <div
        className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition"
        onClick={onToggle}
      >
        <div className="flex items-center gap-4 min-w-0">
          <span className="text-gray-400 shrink-0">
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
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
          <Badge className="text-xs bg-amber-100 text-amber-700 border-amber-200 shrink-0">
            LE REAPPLY
          </Badge>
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
          {actions}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-gray-100 px-5 py-5 bg-gray-50/40 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Current Values
              </p>
              <div className="space-y-2 text-sm">
                <div>
                  <p className="text-xs text-gray-400">Commencement Date</p>
                  <p className="font-medium text-gray-800">{fmtDate(event.candidate.commencementDate)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Contract End Date</p>
                  <p className="font-medium text-gray-800">{fmtDate(event.candidate.contractEndDate)}</p>
                </div>
              </div>
            </div>
            {req ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide mb-3">
                  Requested Changes
                </p>
                <div className="space-y-2 text-sm">
                  <div>
                    <p className="text-xs text-emerald-600">New Commencement Date</p>
                    <p className="font-medium text-gray-800">{fmtDate(req.newCommencementDate)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-emerald-600">Contract Period</p>
                    <p className="font-medium text-gray-800">
                      {req.contractPeriodYears} year{req.contractPeriodYears !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-emerald-600">New Contract End Date</p>
                    <p className="font-medium text-gray-800">{fmtDate(req.newContractEndDate)}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 flex items-center justify-center">
                <p className="text-xs text-gray-400 italic">No request details</p>
              </div>
            )}
          </div>
          {event.approval?.transactions && event.approval.transactions.length > 0 && (
            <ApprovalTimeline transactions={event.approval.transactions} />
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main shared component ────────────────────────────────────────────────────

export function LeReapplyApprovalPage({ fetchEvents, actOnEvent, fetchHistory }: Props) {
  const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");

  // ── Pending tab state ──
  const [events, setEvents] = useState<LeReapplyEvent[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [refreshKey, setRefreshKey] = useState(0);
  const [dialog, setDialog] = useState<{ event: LeReapplyEvent; action: "APPROVE" | "REJECT" } | null>(null);

  // ── History tab state ──
  const [historyEvents, setHistoryEvents] = useState<LeReapplyEvent[]>([]);
  const [historyPagination, setHistoryPagination] = useState<PaginationMeta | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearch, setHistorySearch] = useState("");
  const [historyDebouncedSearch, setHistoryDebouncedSearch] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState<Set<string>>(new Set());
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const t = setTimeout(() => { setHistoryDebouncedSearch(historySearch); setHistoryPage(1); }, 400);
    return () => clearTimeout(t);
  }, [historySearch]);

  useEffect(() => {
    setLoading(true);
    fetchEvents({ page, limit: PAGE_SIZE, search: debouncedSearch || undefined })
      .then((res) => { setEvents(res.events ?? []); setPagination(res.pagination ?? null); })
      .catch(() => toast.error("Failed to load LE reapply events"))
      .finally(() => setLoading(false));
  }, [page, debouncedSearch, refreshKey, fetchEvents]);

  useEffect(() => {
    if (activeTab !== "history") return;
    setHistoryLoading(true);
    fetchHistory({ page: historyPage, limit: PAGE_SIZE, search: historyDebouncedSearch || undefined })
      .then((res) => { setHistoryEvents(res.events ?? []); setHistoryPagination(res.pagination ?? null); })
      .catch(() => toast.error("Failed to load approval history"))
      .finally(() => setHistoryLoading(false));
  }, [activeTab, historyPage, historyDebouncedSearch, historyRefreshKey, fetchHistory]);

  const toggleExpand = (id: string) =>
    setExpanded((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const toggleHistoryExpand = (id: string) =>
    setHistoryExpanded((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  return (
    <div className="bg-gray-50 px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-100 rounded-xl">
            <Stamp className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">LE Reapply Approvals</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Review and approve LE reapply requests pending your approval.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => activeTab === "history" ? setHistoryRefreshKey((k) => k + 1) : setRefreshKey((k) => k + 1)}
          disabled={activeTab === "pending" ? loading : historyLoading}
          className="gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${(activeTab === "pending" ? loading : historyLoading) ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-gray-200">
        <button
          onClick={() => setActiveTab("pending")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition -mb-px ${activeTab === "pending" ? "border-amber-500 text-amber-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}
        >
          <span className="flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Pending Approval
            {events.length > 0 && (
              <span className="bg-amber-100 text-amber-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                {events.length}
              </span>
            )}
          </span>
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition -mb-px ${activeTab === "history" ? "border-amber-500 text-amber-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}
        >
          <span className="flex items-center gap-2">
            <History className="w-4 h-4" />
            History
          </span>
        </button>
      </div>

      {activeTab === "pending" ? (
        <>
          {/* Search */}
          <div className="relative mb-5 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search by candidate name..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="min-h-[24rem] max-h-[24rem] overflow-y-auto space-y-4">
            {loading ? (
              <div className="flex items-center justify-center h-[24rem] gap-2 text-gray-500">
                <Loader2 className="w-5 h-5 animate-spin" /><span>Loading...</span>
              </div>
            ) : events.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[24rem] gap-3 text-gray-400">
                <Stamp className="w-10 h-10" />
                <p className="text-sm">No LE reapply requests pending your approval.</p>
              </div>
            ) : events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                expanded={expanded.has(event.id)}
                onToggle={() => toggleExpand(event.id)}
                actions={
                  <>
                    <Button size="sm" variant="outline" className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50" onClick={() => setDialog({ event, action: "REJECT" })}>
                      <XCircle className="w-3.5 h-3.5" />Reject
                    </Button>
                    <Button size="sm" className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => setDialog({ event, action: "APPROVE" })}>
                      <CheckCircle2 className="w-3.5 h-3.5" />Approve
                    </Button>
                  </>
                }
              />
            ))}
          </div>

          <PaginationBar pagination={pagination} page={page} loading={loading} onPageChange={setPage} />
        </>
      ) : (
        <>
          {/* History search */}
          <div className="relative mb-5 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search by candidate name..." value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} className="pl-9" />
            {historySearch && (
              <button onClick={() => setHistorySearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="min-h-[24rem] max-h-[24rem] overflow-y-auto space-y-4">
            {historyLoading ? (
              <div className="flex items-center justify-center h-[24rem] gap-2 text-gray-500">
                <Loader2 className="w-5 h-5 animate-spin" /><span>Loading...</span>
              </div>
            ) : historyEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[24rem] gap-3 text-gray-400">
                <FileText className="w-10 h-10" />
                <p className="text-sm">No approval history found.</p>
              </div>
            ) : historyEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                expanded={historyExpanded.has(event.id)}
                onToggle={() => toggleHistoryExpand(event.id)}
              />
            ))}
          </div>

          <PaginationBar pagination={historyPagination} page={historyPage} loading={historyLoading} onPageChange={setHistoryPage} />
        </>
      )}

      {dialog && (
        <ActionDialog
          event={dialog.event}
          action={dialog.action}
          actOnEvent={actOnEvent}
          onClose={() => setDialog(null)}
          onDone={() => { setDialog(null); setRefreshKey((k) => k + 1); }}
        />
      )}
    </div>
  );
}
