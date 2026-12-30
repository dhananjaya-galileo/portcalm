"use client";

import { useState, useEffect } from "react";
import {
  CheckCircle2,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  LayoutList,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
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
import { Checkbox } from "@/components/ui/checkbox";
import RenewalTracker from "@/components/common/rv-renewal-tracker/RenewalTracker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  getRenewalEventsForApproval,
  getAllRenewalEvents,
  actOnRenewalApproval,
  bulkApproveRenewalsInBatches,
} from "@/api/division-head";
import type {
  RenewalEvent,
  RenewalVisaImmigration,
  ApprovalTransaction,
  PaginationMeta,
} from "@/api/division-er";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(val: string | null | undefined) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const RELATION_LABEL: Record<string, string> = {
  SELF: "Self",
  SPOUSE: "Spouse",
  CHILD: "Child",
  CHILDREN: "Children",
  DEPENDENT: "Dependent",
};

const EVENT_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700 border-amber-200",
  IN_APPROVAL: "bg-blue-100 text-blue-700 border-blue-200",
  APPROVED: "bg-emerald-100 text-emerald-700 border-emerald-200",
  REJECTED: "bg-red-100 text-red-700 border-red-200",
  CANCELLED: "bg-gray-100 text-gray-600 border-gray-200",
};

const PAGE_SIZE = 10;

// ─── Approval timeline ────────────────────────────────────────────────────────

function ApprovalTimeline({ transactions }: { transactions: ApprovalTransaction[] }) {
  if (transactions.length === 0) return null;

  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
        Approval Timeline
      </p>
      <div className="relative pl-5">
        <div className="absolute left-1.5 top-0 bottom-0 w-px bg-gray-200" />
        <div className="space-y-3">
          {transactions.map((tx) => {
            const isApproved = tx.action === "APPROVED";
            const isResubmitted = tx.action === "RESUBMITTED";
            const dotColor = isApproved ? "bg-emerald-500" : isResubmitted ? "bg-blue-500" : "bg-red-400";
            const badgeStyle = isApproved
              ? "bg-emerald-100 text-emerald-700 border-emerald-200"
              : isResubmitted
                ? "bg-blue-100 text-blue-700 border-blue-200"
                : "bg-red-100 text-red-700 border-red-200";

            return (
              <div key={tx.id} className="flex items-start gap-3">
                <div className={`w-3 h-3 rounded-full ${dotColor} shrink-0 mt-0.5 -ml-4.25 z-10 ring-2 ring-white`} />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={`text-xs ${badgeStyle}`}>
                      {isApproved ? (
                        <><CheckCircle2 className="w-3 h-3 mr-1" /> Approved</>
                      ) : isResubmitted ? (
                        <><RotateCcw className="w-3 h-3 mr-1" /> Resubmitted</>
                      ) : (
                        <><XCircle className="w-3 h-3 mr-1" /> Rejected</>
                      )}
                    </Badge>
                    <span className="text-xs text-gray-500">Step {tx.stepOrder}</span>
                    {tx.user && (
                      <span className="text-xs text-gray-600 font-medium">
                        {tx.user.name ?? tx.user.email}
                      </span>
                    )}
                    <span className="text-xs text-gray-400">{fmtDate(tx.actedAt)}</span>
                  </div>
                  {tx.comment && (
                    <p className="text-xs text-gray-500 mt-1 italic">"{tx.comment}"</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Residence visa card ──────────────────────────────────────────────────────

function RvCard({
  label,
  visaNumber,
  issuedDate,
  expiryDate,
  applicationType,
  validityPeriod,
  accent,
}: {
  label: string;
  visaNumber: string | null;
  issuedDate: string | null;
  expiryDate: string | null;
  applicationType?: string | null;
  validityPeriod?: string | null;
  accent: "blue" | "amber" | "violet";
}) {
  const styles: Record<string, { wrap: string; badge: string }> = {
    blue: { wrap: "border-blue-200 bg-blue-50", badge: "bg-blue-100 text-blue-700 border-blue-200" },
    amber: { wrap: "border-amber-200 bg-amber-50", badge: "bg-amber-100 text-amber-700 border-amber-200" },
    violet: { wrap: "border-violet-200 bg-violet-50", badge: "bg-violet-100 text-violet-700 border-violet-200" },
  };
  const s = styles[accent];

  return (
    <div className={`rounded-xl border p-4 ${s.wrap}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</span>
        {visaNumber ? (
          <Badge className={`text-xs font-mono ${s.badge}`}>{visaNumber}</Badge>
        ) : (
          <Badge className="text-xs bg-gray-100 text-gray-400 border-gray-200">Not set</Badge>
        )}
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
        <span className="text-gray-500">Issued Date</span>
        <span className="font-medium text-gray-800">{fmtDate(issuedDate)}</span>
        <span className="text-gray-500">Expiry Date</span>
        <span className="font-medium text-gray-800">{fmtDate(expiryDate)}</span>
        {applicationType && <>
          <span className="text-gray-500">Application Type</span>
          <span className="font-medium text-gray-800">{applicationType}</span>
        </>}
        {validityPeriod && <>
          <span className="text-gray-500">Validity Period</span>
          <span className="font-medium text-gray-800">{validityPeriod}</span>
        </>}
      </div>
    </div>
  );
}

// ─── Visa immigration row ─────────────────────────────────────────────────────

function VisaImmigrationRow({ vi }: { vi: RenewalVisaImmigration }) {
  const relation = vi.relationWithCandidate ?? "SELF";
  const prevRv = vi.previousResidenceVisas[0] ?? null;

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 bg-gray-50 border-b border-gray-200">
        <div className="w-6 h-6 rounded-full bg-teal-100 flex items-center justify-center">
          <User className="w-3.5 h-3.5 text-teal-600" />
        </div>
        <Badge variant="outline" className="text-xs text-teal-600 border-teal-300">
          {RELATION_LABEL[relation] ?? relation}
        </Badge>
      </div>
      <div className="p-4 space-y-3">
        <RvCard
          label="Current Residence Visa (after reset)"
          visaNumber={vi.residenceVisaNumber}
          issuedDate={vi.residenceVisaIssuedDate}
          expiryDate={vi.residenceVisaExpiryDate}
          applicationType={vi.residenceVisaApplicationType}
          validityPeriod={vi.residenceVisaValidityPeriod}
          accent="blue"
        />
        {prevRv && (
          <RvCard
            label="Previous Residence Visa (archived at submission)"
            visaNumber={prevRv.visaNumber}
            issuedDate={prevRv.issuedDate}
            expiryDate={prevRv.expiryDate}
            accent="amber"
          />
        )}
      </div>
    </div>
  );
}

// ─── Action dialog ────────────────────────────────────────────────────────────

function ActionDialog({
  event,
  action,
  onClose,
  onDone,
}: {
  event: RenewalEvent;
  action: "APPROVE" | "REJECT";
  onClose: () => void;
  onDone: () => void;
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
      const res = await actOnRenewalApproval(event.id, action, comment.trim() || undefined);
      toast.success(res.message);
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
            {isReject ? "Reject RV Renewal Request" : "Approve RV Renewal Request"}
          </DialogTitle>
        </DialogHeader>
        <div className="py-2 space-y-3">
          <p className="text-sm text-gray-600">
            {isReject
              ? "Rejecting will send this request back to Division ER for resubmission."
              : "Approving will advance this request to the next step, or add the employee to the PCEC renewal batch if this is the final step."}
          </p>
          <p className="text-sm font-medium text-gray-800">
            Employee: <span className="font-semibold">{event.employee.fullName}</span>
          </p>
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
            className={isReject ? "bg-red-600 hover:bg-red-700 text-white" : "bg-emerald-600 hover:bg-emerald-700 text-white"}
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

// ─── Bulk approve dialog ──────────────────────────────────────────────────────

function BulkApproveDialog({
  events,
  onClose,
  onDone,
}: {
  events: RenewalEvent[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<{ processed: number; total: number } | null>(null);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await bulkApproveRenewalsInBatches(
        events.map((e) => e.id),
        comment.trim() || undefined,
        (processed, total) => setProgress({ processed, total }),
      );
      if (res.error && res.results.length === 0) {
        toast.error(res.error);
        return;
      }
      if (res.approvedCount > 0) {
        toast.success(`${res.approvedCount} RV renewal request${res.approvedCount === 1 ? "" : "s"} approved`);
      }
      if (res.failedCount > 0) {
        const nameById = new Map(events.map((e) => [e.id, e.employee.fullName]));
        const failures = res.results
          .filter((r) => !r.success)
          .map((r) => `${nameById.get(r.eventId) ?? r.eventId}: ${r.message}`);
        toast.error(`${res.failedCount} not approved — ${failures.join("; ")}`, { duration: 8000 });
      }
      if (res.error) {
        // A later batch failed after earlier ones went through — those are already processed.
        toast.error(`Stopped before finishing: ${res.error}`, { duration: 8000 });
      }
      onDone();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Bulk approval failed");
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !submitting && onClose()}>
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <DialogTitle className="text-emerald-600">
            Approve {events.length} RV Renewal Request{events.length === 1 ? "" : "s"}
          </DialogTitle>
        </DialogHeader>
        <div className="py-2 space-y-3">
          <p className="text-sm text-gray-600">
            Each request will advance to its next step, or be added to the PCEC renewal batch if this is the final step.
          </p>
          <ul className="max-h-40 overflow-y-auto text-sm text-gray-800 list-disc pl-5 space-y-0.5">
            {events.map((e) => (
              <li key={e.id}>
                {e.employee.fullName}
                {e.employee.employeeNo ? <span className="text-gray-500"> · #{e.employee.employeeNo}</span> : null}
              </li>
            ))}
          </ul>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-comment" className="text-sm">
              Comment
            </Label>
            <Textarea
              id="bulk-comment"
              placeholder="Optional comment (applied to all selected)"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />
          </div>
          {submitting && progress && (
            <div className="space-y-2">
              <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${progress.total ? (progress.processed / progress.total) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="text-xs text-amber-700">
                Approval in progress — please don&apos;t close or refresh this page until it finishes.
              </p>
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
            ) : (
              <CheckCheck className="w-4 h-4 mr-1.5" />
            )}
            {submitting && progress
              ? `Approving ${progress.processed} / ${progress.total}…`
              : "Approve All"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Pagination bar ────────────────────────────────────────────────────────────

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
    <div className="flex items-center justify-between pt-5 border-t border-gray-100 mt-4">
      <p className="text-sm text-gray-500">
        Showing {start}–{end} of {pagination.totalCount} events
      </p>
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

// ─── Main page ────────────────────────────────────────────────────────────────

type ViewMode = "pending" | "all" | "tracker";

export default function DivisionHeadRvRenewalPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("pending");
  const [events, setEvents] = useState<RenewalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<{ event: RenewalEvent; action: "APPROVE" | "REJECT" } | null>(null);
  // Bulk selection — pending view only, cleared whenever the list reloads
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  // Reset page + expanded on view mode change
  useEffect(() => {
    setPage(1);
    setExpanded(new Set());
  }, [viewMode]);

  // Fetch events (the tracker tab loads its own data)
  useEffect(() => {
    if (viewMode === "tracker") return;
    setLoading(true);
    const fn = viewMode === "pending" ? getRenewalEventsForApproval : getAllRenewalEvents;
    fn({ page, limit: PAGE_SIZE, search: debouncedSearch || undefined })
      .then((res) => {
        setEvents(res.events ?? []);
        setSelected(new Set());
        setPagination(res.pagination ?? null);
      })
      .catch(() => toast.error("Failed to load renewal events"))
      .finally(() => setLoading(false));
  }, [viewMode, page, debouncedSearch, refreshKey]);

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allSelected = events.length > 0 && events.every((e) => selected.has(e.id));
  const toggleSelectAll = () =>
    setSelected(allSelected ? new Set() : new Set(events.map((e) => e.id)));
  const selectedEvents = events.filter((e) => selected.has(e.id));

  const canAct = (event: RenewalEvent) =>
    viewMode === "pending" ||
    event.status === "PENDING" ||
    event.status === "IN_APPROVAL";

  return (
    <div className="bg-gray-50 px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-teal-100 rounded-xl">
            <RefreshCw className="w-6 h-6 text-teal-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">RV Renewal</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {viewMode === "pending"
                ? "Review and approve RV renewal requests pending your approval."
                : viewMode === "all"
                  ? "All RV renewal events across your division."
                  : "Upcoming and in-progress RV renewals for your division — expiry, approval status and processing stage."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
            <button
              onClick={() => setViewMode("pending")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${viewMode === "pending"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Pending Approval
            </button>
            <button
              onClick={() => setViewMode("all")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${viewMode === "all"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <History className="w-3.5 h-3.5" />
              All Events
            </button>
            <button
              onClick={() => setViewMode("tracker")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${viewMode === "tracker"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              Renewal Tracker
            </button>
          </div>
          {viewMode !== "tracker" && (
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
          )}
        </div>
      </div>

      {viewMode === "tracker" ? (
        <RenewalTracker />
      ) : (
        <>

          {/* Search + bulk actions */}
          <div className="flex items-center justify-between gap-4 mb-5">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search by name, employee no, division..."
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
            {viewMode === "pending" && events.length > 0 && (
              <div className="flex items-center gap-3 shrink-0">
                <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={toggleSelectAll}
                    disabled={loading}
                  />
                  Select all on page
                </label>
                <Button
                  size="sm"
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={selected.size === 0 || loading}
                  onClick={() => setBulkOpen(true)}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Approve Selected ({selected.size})
                </Button>
              </div>
            )}
          </div>

          {/* Content */}
          {loading ? (
            <div className="flex items-center justify-center py-20 gap-2 text-gray-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading...</span>
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
              <RefreshCw className="w-10 h-10" />
              <p className="text-sm">
                {viewMode === "pending"
                  ? "No RV renewal requests pending your approval."
                  : "No RV renewal events found for your division."}
              </p>
            </div>
          ) : (
            <div className="h-[28rem] max-h-[28rem] overflow-y-auto space-y-4">
              {events.map((event) => {
                const isOpen = expanded.has(event.id);
                const showActions = canAct(event);

                return (
                  <div
                    key={event.id}
                    className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
                  >
                    {/* ── Event header row ── */}
                    <div
                      className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition"
                      onClick={() => toggleExpand(event.id)}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        {viewMode === "pending" && (
                          <span onClick={(e) => e.stopPropagation()} className="shrink-0 flex items-center">
                            <Checkbox
                              checked={selected.has(event.id)}
                              onCheckedChange={() => toggleSelect(event.id)}
                              aria-label={`Select ${event.employee.fullName}`}
                            />
                          </span>
                        )}
                        <span className="text-gray-400 shrink-0">
                          {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </span>

                        <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4 text-teal-600" />
                        </div>

                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 text-sm leading-tight">
                            {event.employee.fullName}
                          </p>
                          <p className="text-xs text-gray-500">
                            {event.employee.employeeNo ? `#${event.employee.employeeNo} · ` : ""}
                            {event.employee.divisionCode}
                            {event.employee.subdivisionCode ? ` / ${event.employee.subdivisionCode}` : ""}
                          </p>
                        </div>

                        <Badge className="text-xs bg-teal-100 text-teal-700 border-teal-200 shrink-0">
                          RV RENEWAL
                        </Badge>

                        {event.employee.contractEndDate && (
                          <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 rounded-full px-2.5 py-0.5 shrink-0">
                            Contract ends:{" "}
                            <span className="font-medium text-gray-700">{fmtDate(event.employee.contractEndDate)}</span>
                          </span>
                        )}

                        {event.approval?.pendingAt && (viewMode === "pending" || event.status === "IN_APPROVAL") && (
                          <span className="text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded-full px-2.5 py-0.5 flex items-center gap-1 shrink-0">
                            <Clock className="w-3 h-3" />
                            Step {event.approval.pendingAt.stepOrder} —{" "}
                            {event.approval.pendingAt.role.displayName ?? event.approval.pendingAt.role.name}
                          </span>
                        )}
                      </div>

                      {/* right: status + action buttons + date */}
                      <div
                        className="flex items-center gap-2 shrink-0 ml-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-xs text-gray-400 mr-1">{fmtDate(event.createdAt)}</span>
                        {viewMode === "all" && (
                          <Badge className={`text-xs ${EVENT_STATUS_STYLES[event.status] ?? "bg-gray-100 text-gray-600"}`}>
                            {event.status}
                          </Badge>
                        )}
                        {showActions && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
                              onClick={() => setDialog({ event, action: "REJECT" })}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </Button>
                            <Button
                              size="sm"
                              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                              onClick={() => setDialog({ event, action: "APPROVE" })}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* ── Expanded content ── */}
                    {isOpen && (
                      <div className="border-t border-gray-100 px-5 py-5 space-y-4 bg-gray-50/40">
                        {event.employee.visaImmigration.length === 0 ? (
                          <p className="text-sm text-gray-400 italic">No visa immigration records found.</p>
                        ) : (
                          <div className="space-y-3">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                              Residence Visa Records
                            </p>
                            {event.employee.visaImmigration.map((vi) => (
                              <VisaImmigrationRow key={vi.id} vi={vi} />
                            ))}
                          </div>
                        )}
                        {event.approval?.transactions && (
                          <ApprovalTimeline transactions={event.approval.transactions} />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <PaginationBar
            pagination={pagination}
            page={page}
            loading={loading}
            onPageChange={setPage}
          />
        </>
      )}

      {bulkOpen && selectedEvents.length > 0 && (
        <BulkApproveDialog
          events={selectedEvents}
          onClose={() => setBulkOpen(false)}
          onDone={() => {
            setBulkOpen(false);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}

      {/* Approve / Reject dialog */}
      {dialog && (
        <ActionDialog
          event={dialog.event}
          action={dialog.action}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
