"use client";

import { useState, useEffect } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  getRestampingEventsForApproval,
  actOnRestampingApproval,
  getCandidateRestampingEventsForApproval,
  actOnCandidateRestampingApproval,
  getAllRestampingEvents,
  getAllCandidateRestampingEvents,
} from "@/api/division-head";
import type {
  RestampingEvent,
  CandidateRestampingEvent,
  RestampRequest,
  ApprovalTransaction,
  PaginationMeta,
} from "@/api/division-er";

// ─── Generic event shape ──────────────────────────────────────────────────────

type GenericEvent = {
  id: string;
  createdAt: string;
  status: string;
  personName: string;
  personSubtitle: string;
  restampRequests: RestampRequest[];
  approval: RestampingEvent["approval"];
  kind: "employee" | "candidate";
};

function toGenericEmployee(e: RestampingEvent): GenericEvent {
  return {
    id: e.id,
    createdAt: e.createdAt,
    status: e.status,
    personName: e.employee.fullName,
    personSubtitle: [
      e.employee.employeeNo ? `#${e.employee.employeeNo}` : null,
      e.employee.divisionCode,
      e.employee.subdivisionCode ?? null,
    ]
      .filter(Boolean)
      .join(" · "),
    restampRequests: e.restampRequests,
    approval: e.approval,
    kind: "employee",
  };
}

function toGenericCandidate(e: CandidateRestampingEvent): GenericEvent {
  return {
    id: e.id,
    createdAt: e.createdAt,
    status: e.status,
    personName: e.candidate.fullName,
    personSubtitle: [
      e.candidate.divisionCode,
      e.candidate.subdivisionCode ?? null,
    ]
      .filter(Boolean)
      .join(" · "),
    restampRequests: e.restampRequests,
    approval: e.approval,
    kind: "candidate",
  };
}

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
  return (
    <Badge className={`text-xs shrink-0 ${s.cls}`}>{s.label}</Badge>
  );
}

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
            const dotColor = isApproved
              ? "bg-emerald-500"
              : isResubmitted
                ? "bg-blue-500"
                : "bg-red-400";
            const badgeStyle = isApproved
              ? "bg-emerald-100 text-emerald-700 border-emerald-200"
              : isResubmitted
                ? "bg-blue-100 text-blue-700 border-blue-200"
                : "bg-red-100 text-red-700 border-red-200";

            return (
              <div key={tx.id} className="flex items-start gap-3">
                <div
                  className={`w-3 h-3 rounded-full ${dotColor} shrink-0 mt-0.5 -ml-4.25 z-10 ring-2 ring-white`}
                />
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

// ─── Passport card ────────────────────────────────────────────────────────────

function PassportCard({
  label,
  number,
  fullName,
  nationality,
  placeIssued,
  dateIssued,
  dateExpiry,
  comments,
  accent,
}: {
  label: string;
  number: string;
  fullName?: string | null;
  nationality?: string | null;
  placeIssued: string;
  dateIssued: string;
  dateExpiry: string;
  comments?: string | null;
  accent: "blue" | "amber" | "violet";
}) {
  const styles: Record<string, { wrap: string; badge: string }> = {
    blue: {
      wrap: "border-blue-200 bg-blue-50",
      badge: "bg-blue-100 text-blue-700 border-blue-200",
    },
    amber: {
      wrap: "border-amber-200 bg-amber-50",
      badge: "bg-amber-100 text-amber-700 border-amber-200",
    },
    violet: {
      wrap: "border-violet-200 bg-violet-50",
      badge: "bg-violet-100 text-violet-700 border-violet-200",
    },
  };
  const s = styles[accent];

  return (
    <div className={`rounded-xl border p-4 ${s.wrap}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</span>
        <Badge className={`text-xs font-mono ${s.badge}`}>{number}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
        {fullName && (
          <>
            <span className="text-gray-500">Full Name</span>
            <span className="font-medium text-gray-800">{fullName}</span>
          </>
        )}
        {nationality && (
          <>
            <span className="text-gray-500">Nationality</span>
            <span className="font-medium text-gray-800">{nationality}</span>
          </>
        )}
        <span className="text-gray-500">Place Issued</span>
        <span className="font-medium text-gray-800">{placeIssued}</span>
        <span className="text-gray-500">Date Issued</span>
        <span className="font-medium text-gray-800">{fmtDate(dateIssued)}</span>
        <span className="text-gray-500">Date Expiry</span>
        <span className="font-medium text-gray-800">{fmtDate(dateExpiry)}</span>
        {comments && (
          <>
            <span className="text-gray-500">Comments</span>
            <span className="font-medium text-gray-800">{comments}</span>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Restamp request card ─────────────────────────────────────────────────────

function RestampRequestCard({ req }: { req: RestampRequest }) {
  const vi = req.visaImmigration;
  const relation = vi.relationWithCandidate ?? "SELF";

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center">
            <User className="w-3.5 h-3.5 text-indigo-600" />
          </div>
          <span className="text-sm font-semibold text-gray-800">{vi.passportFullName}</span>
          <Badge variant="outline" className="text-xs text-indigo-600 border-indigo-300">
            {RELATION_LABEL[relation] ?? relation}
          </Badge>
        </div>
        <span className="text-xs text-gray-400">{fmtDate(req.createdAt)}</span>
      </div>

      <div className="p-4 space-y-3">
        <PassportCard
          label="Requested New Passport"
          number={req.passportNumber}
          fullName={req.passportFullName}
          nationality={req.passportNationality}
          placeIssued={req.passportPlaceIssued}
          dateIssued={req.passportDateIssued}
          dateExpiry={req.passportDateExpiry}
          comments={req.passportComments}
          accent="blue"
        />
        <PassportCard
          label="Current Passport (will be archived on approval)"
          number={vi.passportNumber}
          fullName={vi.passportFullName}
          nationality={vi.passportNationality}
          placeIssued={vi.passportPlaceIssued}
          dateIssued={vi.passportDateIssued}
          dateExpiry={vi.passportDateExpiry}
          comments={vi.passportComments}
          accent="amber"
        />
        {vi.previousPassports.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Passport History
            </p>
            {vi.previousPassports.map((pp, idx) => (
              <PassportCard
                key={pp.id}
                label={`Previous Passport #${idx + 1}`}
                number={pp.passportNumber}
                placeIssued={pp.placeIssued}
                dateIssued={pp.dateIssued}
                dateExpiry={pp.dateExpiry}
                accent="violet"
              />
            ))}
          </div>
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
  event: GenericEvent;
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
      const fn =
        event.kind === "candidate"
          ? actOnCandidateRestampingApproval
          : actOnRestampingApproval;
      const res = await fn(event.id, action, comment.trim() || undefined);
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
            {isReject ? "Reject Restamping Request" : "Approve Restamping Request"}
          </DialogTitle>
        </DialogHeader>

        <div className="py-2 space-y-3">
          <p className="text-sm text-gray-600">
            {isReject
              ? "Rejecting will send this request back for correction."
              : "Approving will advance this request to the next step or apply the passport changes if this is the final step."}
          </p>

          <p className="text-sm font-medium text-gray-800">
            {event.kind === "candidate" ? "Candidate" : "Employee"}:{" "}
            <span className="font-semibold">{event.personName}</span>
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

// ─── Event list ───────────────────────────────────────────────────────────────

function EventList({
  events,
  loading,
  expanded,
  onToggle,
  onAct,
  emptyLabel,
  pendingApprovalOnly,
}: {
  events: GenericEvent[];
  loading: boolean;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onAct: (event: GenericEvent, action: "APPROVE" | "REJECT") => void;
  emptyLabel: string;
  pendingApprovalOnly: boolean;
}) {
  const grouped = events.reduce<Record<string, GenericEvent[]>>((acc, ev) => {
    const key = ev.personSubtitle.split(" · ").pop() ?? "(No Subdivision)";
    if (!acc[key]) acc[key] = [];
    acc[key].push(ev);
    return acc;
  }, {});
  const keys = Object.keys(grouped).sort();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 gap-2 text-gray-500">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading...</span>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
        <Stamp className="w-10 h-10" />
        <p className="text-sm">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {keys.map((subdivision) => (
        <div key={subdivision}>
          <div className="flex items-center gap-3 mb-3">
            <div className="h-px flex-1 bg-gray-200" />
            <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full border border-gray-200">
              <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                {subdivision}
              </span>
              <span className="text-xs text-gray-400">
                {grouped[subdivision].length} event
                {grouped[subdivision].length !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <div className="space-y-4">
            {grouped[subdivision].map((event) => {
              const isOpen = expanded.has(event.id);
              return (
                <div
                  key={event.id}
                  className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
                >
                  <div
                    className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition"
                    onClick={() => onToggle(event.id)}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="text-gray-400 shrink-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </span>

                      <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4 text-indigo-600" />
                      </div>

                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 text-sm leading-tight">
                          {event.personName}
                        </p>
                        <p className="text-xs text-gray-500">{event.personSubtitle}</p>
                      </div>

                      <Badge className="text-xs bg-indigo-100 text-indigo-700 border-indigo-200 shrink-0">
                        RESTAMPING
                      </Badge>

                      <span className="text-xs text-gray-400 shrink-0">
                        {event.restampRequests.length} passport
                        {event.restampRequests.length !== 1 ? "s" : ""}
                      </span>

                      {event.approval?.pendingAt && (
                        <span className="text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded-full px-2.5 py-0.5 flex items-center gap-1 shrink-0">
                          <Clock className="w-3 h-3" />
                          Step {event.approval.pendingAt.stepOrder} —{" "}
                          {event.approval.pendingAt.role.displayName ??
                            event.approval.pendingAt.role.name}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-2 shrink-0 ml-4"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-xs text-gray-400 mr-1">{fmtDate(event.createdAt)}</span>
                      {!pendingApprovalOnly && (
                        <EventStatusBadge status={event.status} />
                      )}
                      {(pendingApprovalOnly || event.status === "PENDING" || event.status === "IN_APPROVAL") && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
                            onClick={() => onAct(event, "REJECT")}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={() => onAct(event, "APPROVE")}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="border-t border-gray-100 px-5 py-5 space-y-4 bg-gray-50/40">
                      {event.restampRequests.length === 0 ? (
                        <p className="text-sm text-gray-400 italic">
                          No restamp request details found.
                        </p>
                      ) : (
                        event.restampRequests.map((req) => (
                          <RestampRequestCard key={req.id} req={req} />
                        ))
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
        </div>
      ))}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;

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

type ViewMode = "pending" | "all";

export default function DivisionHeadRestampingPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("pending");
  const [activeTab, setActiveTab] = useState<"employees" | "candidates">("employees");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [empEvents, setEmpEvents] = useState<GenericEvent[]>([]);
  const [empLoading, setEmpLoading] = useState(true);
  const [empPage, setEmpPage] = useState(1);
  const [empPagination, setEmpPagination] = useState<PaginationMeta | null>(null);
  const [empRefreshKey, setEmpRefreshKey] = useState(0);

  const [candEvents, setCandEvents] = useState<GenericEvent[]>([]);
  const [candLoading, setCandLoading] = useState(true);
  const [candPage, setCandPage] = useState(1);
  const [candPagination, setCandPagination] = useState<PaginationMeta | null>(null);
  const [candRefreshKey, setCandRefreshKey] = useState(0);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<{
    event: GenericEvent;
    action: "APPROVE" | "REJECT";
  } | null>(null);

  // Debounce search — reset pages when search or view mode changes
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setEmpPage(1);
      setCandPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  // Reset pages on view mode change
  useEffect(() => {
    setEmpPage(1);
    setCandPage(1);
    setExpanded(new Set());
  }, [viewMode]);

  // Fetch employee events
  useEffect(() => {
    setEmpLoading(true);
    const fn = viewMode === "pending" ? getRestampingEventsForApproval : getAllRestampingEvents;
    fn({ page: empPage, limit: PAGE_SIZE, search: debouncedSearch || undefined })
      .then((res) => {
        setEmpEvents((res.events ?? []).map(toGenericEmployee));
        setEmpPagination(res.pagination ?? null);
      })
      .catch(() => toast.error("Failed to load employee restamping events"))
      .finally(() => setEmpLoading(false));
  }, [empPage, debouncedSearch, empRefreshKey, viewMode]);

  // Fetch candidate events
  useEffect(() => {
    setCandLoading(true);
    const fn = viewMode === "pending" ? getCandidateRestampingEventsForApproval : getAllCandidateRestampingEvents;
    fn({ page: candPage, limit: PAGE_SIZE, search: debouncedSearch || undefined })
      .then((res) => {
        setCandEvents((res.events ?? []).map(toGenericCandidate));
        setCandPagination(res.pagination ?? null);
      })
      .catch(() => toast.error("Failed to load candidate restamping events"))
      .finally(() => setCandLoading(false));
  }, [candPage, debouncedSearch, candRefreshKey, viewMode]);

  const handleRefresh = () => {
    setEmpRefreshKey((k) => k + 1);
    setCandRefreshKey((k) => k + 1);
  };

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const isLoading = empLoading || candLoading;
  const currentEvents = activeTab === "employees" ? empEvents : candEvents;
  const currentLoading = activeTab === "employees" ? empLoading : candLoading;
  const currentPage = activeTab === "employees" ? empPage : candPage;
  const currentPagination = activeTab === "employees" ? empPagination : candPagination;
  const setCurrentPage = activeTab === "employees" ? setEmpPage : setCandPage;

  const totalEmp = empPagination?.totalCount ?? empEvents.length;
  const totalCand = candPagination?.totalCount ?? candEvents.length;

  return (
    <div className="bg-gray-50 px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 rounded-xl">
            <Stamp className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Restamping</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {viewMode === "pending"
                ? "Review and approve restamping requests pending your approval."
                : "All restamping events across your division."}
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
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isLoading}
            className="gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-5 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by name, passport..."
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

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-xl p-1 w-fit">
        {(
          [
            { key: "employees", label: "Employees", count: totalEmp },
            { key: "candidates", label: "Candidates", count: totalCand },
          ] as const
        ).map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === key
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
              }`}
          >
            {label}
            <span
              className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${activeTab === key
                ? "bg-indigo-100 text-indigo-700"
                : "bg-gray-200 text-gray-500"
                }`}
            >
              {count}
            </span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="h-[28rem] max-h-[28rem] overflow-y-auto">
        <EventList
          events={currentEvents}
          loading={currentLoading}
          expanded={expanded}
          onToggle={toggleExpand}
          onAct={(event, action) => setDialog({ event, action })}
          pendingApprovalOnly={viewMode === "pending"}
          emptyLabel={
            viewMode === "pending"
              ? activeTab === "employees"
                ? "No employee restamping requests pending your approval."
                : "No candidate restamping requests pending your approval."
              : activeTab === "employees"
                ? "No employee restamping events found for your division."
                : "No candidate restamping events found for your division."
          }
        />
      </div>
      <PaginationBar
        pagination={currentPagination}
        page={currentPage}
        loading={currentLoading}
        onPageChange={setCurrentPage}
      />

      {/* Approve / Reject dialog */}
      {dialog && (
        <ActionDialog
          event={dialog.event}
          action={dialog.action}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            if (dialog.event.kind === "employee") setEmpRefreshKey((k) => k + 1);
            else setCandRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
