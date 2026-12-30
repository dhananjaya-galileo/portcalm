"use client";

import { useState, useEffect } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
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
import RenewalTracker from "@/components/common/rv-renewal-tracker/RenewalTracker";
import { Input } from "@/components/ui/input";
import {
  getRenewalEvents,
  reapplyRenewalEvent,
  type RenewalEvent,
  type RenewalVisaImmigration,
  type ApprovalTransaction,
  type PaginationMeta,
} from "@/api/division-er";

// ─── Helpers ───────────────────────────────────────────────────────────────────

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
  DEPENDENT: "Dependent",
};

const EVENT_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700 border-amber-200",
  IN_APPROVAL: "bg-blue-100 text-blue-700 border-blue-200",
  APPROVED: "bg-emerald-100 text-emerald-700 border-emerald-200",
  REJECTED: "bg-red-100 text-red-700 border-red-200",
  CANCELLED: "bg-gray-100 text-gray-600 border-gray-200",
};

const APPROVAL_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700 border-amber-200",
  APPROVED: "bg-emerald-100 text-emerald-700 border-emerald-200",
  REJECTED: "bg-red-100 text-red-700 border-red-200",
};

const PAGE_SIZE = 10;

// ─── Approval timeline ─────────────────────────────────────────────────────────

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

// ─── Residence visa card ───────────────────────────────────────────────────────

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
  accent: "blue" | "amber" | "violet" | "emerald";
}) {
  const styles: Record<string, { wrap: string; badge: string }> = {
    blue: { wrap: "border-blue-200 bg-blue-50", badge: "bg-blue-100 text-blue-700 border-blue-200" },
    amber: { wrap: "border-amber-200 bg-amber-50", badge: "bg-amber-100 text-amber-700 border-amber-200" },
    violet: { wrap: "border-violet-200 bg-violet-50", badge: "bg-violet-100 text-violet-700 border-violet-200" },
    emerald: { wrap: "border-emerald-200 bg-emerald-50", badge: "bg-emerald-100 text-emerald-700 border-emerald-200" },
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
        {applicationType && (
          <>
            <span className="text-gray-500">Application Type</span>
            <span className="font-medium text-gray-800">{applicationType}</span>
          </>
        )}
        {validityPeriod && (
          <>
            <span className="text-gray-500">Validity Period</span>
            <span className="font-medium text-gray-800">{validityPeriod}</span>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Visa immigration row (self or dependent) ──────────────────────────────────

function VisaImmigrationRow({ vi }: { vi: RenewalVisaImmigration }) {
  const relation = vi.relationWithCandidate ?? "SELF";
  const relationLabel = RELATION_LABEL[relation] ?? relation;
  const prevRv = vi.previousResidenceVisas[0] ?? null;

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 bg-gray-50 border-b border-gray-200">
        <div className="w-6 h-6 rounded-full bg-teal-100 flex items-center justify-center">
          <User className="w-3.5 h-3.5 text-teal-600" />
        </div>
        <Badge variant="outline" className="text-xs text-teal-600 border-teal-300">
          {relationLabel}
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

// ─── Main page ─────────────────────────────────────────────────────────────────

type ViewMode = "requests" | "tracker";

export default function RvRenewalPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("requests");
  const [events, setEvents] = useState<RenewalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [reapplying, setReapplying] = useState<string | null>(null);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  // Fetch events (the tracker tab loads its own data)
  useEffect(() => {
    if (viewMode === "tracker") return;
    setLoading(true);
    getRenewalEvents({ page, limit: PAGE_SIZE, search: debouncedSearch || undefined })
      .then((res) => {
        setEvents(res.events ?? []);
        setPagination(res.pagination ?? null);
      })
      .catch(() => toast.error("Failed to load renewal events"))
      .finally(() => setLoading(false));
  }, [viewMode, page, debouncedSearch, refreshKey]);

  const handleReapply = async (eventId: string) => {
    setReapplying(eventId);
    try {
      await reapplyRenewalEvent(eventId);
      toast.success("Resubmitted for approval");
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error("Failed to resubmit");
    } finally {
      setReapplying(null);
    }
  };

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <div className="bg-linear-to-b from-gray-50 to-white px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-teal-100 rounded-xl">
            <RefreshCw className="w-6 h-6 text-teal-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">RV Renewal</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {viewMode === "requests"
                ? "All RV renewal approval requests for your division — current visa status, previous RV history, and approval progress."
                : "Upcoming and in-progress RV renewals for your division — expiry, approval status and processing stage."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
            <button
              onClick={() => setViewMode("requests")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${viewMode === "requests"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Requests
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
          {viewMode === "requests" && (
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
        <RenewalTracker enableBulkExtension />
      ) : (
        <>

          {/* Search */}
          <div className="relative mb-5 max-w-sm">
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

          {/* Content */}
          {loading ? (
            <div className="flex items-center justify-center py-20 gap-2 text-gray-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading...</span>
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
              <RefreshCw className="w-10 h-10" />
              <p className="text-sm">No RV renewal events found for your division.</p>
            </div>
          ) : (
            <div className="max-h-[30rem] h-[30rem] overflow-y-auto space-y-4">
              {events.map((event) => {
                const isOpen = expanded.has(event.id);
                const isRejected = event.status === "REJECTED";
                const isReapplying = reapplying === event.id;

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
                        <span className="text-gray-400 shrink-0">
                          {isOpen
                            ? <ChevronDown className="w-4 h-4" />
                            : <ChevronRight className="w-4 h-4" />}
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
                            Contract ends: <span className="font-medium text-gray-700">{fmtDate(event.employee.contractEndDate)}</span>
                          </span>
                        )}
                      </div>

                      {/* right side */}
                      <div className="flex items-center gap-3 shrink-0 ml-4" onClick={(e) => e.stopPropagation()}>
                        <Badge className={`text-xs ${EVENT_STATUS_STYLES[event.status] ?? "bg-gray-100 text-gray-600"}`}>
                          {event.status}
                        </Badge>

                        {event.approval ? (
                          <Badge className={`text-xs ${APPROVAL_STATUS_STYLES[event.approval.status] ?? "bg-gray-100 text-gray-600"}`}>
                            Approval: {event.approval.status}
                          </Badge>
                        ) : (
                          <Badge className="text-xs bg-gray-100 text-gray-500 border-gray-200">
                            No Approval
                          </Badge>
                        )}

                        {event.approval?.pendingAt && event.status !== "REJECTED" && (
                          <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 rounded-full px-2.5 py-0.5">
                            Pending at:{" "}
                            <span className="font-medium text-gray-700">
                              {event.approval.pendingAt.role.displayName ?? event.approval.pendingAt.role.name}
                            </span>
                            {" "}(Step {event.approval.pendingAt.stepOrder})
                          </span>
                        )}

                        {isRejected && (
                          <Button
                            size="sm"
                            className="h-8 gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs"
                            disabled={isReapplying}
                            onClick={() => handleReapply(event.id)}
                          >
                            {isReapplying
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : <RotateCcw className="w-3.5 h-3.5" />}
                            Reapply for Approval
                          </Button>
                        )}

                        <span className="text-xs text-gray-400">{fmtDate(event.createdAt)}</span>
                      </div>
                    </div>

                    {/* ── Expanded content ── */}
                    {isOpen && (
                      <div className="border-t border-gray-100 px-5 py-5 space-y-4 bg-gray-50/40">
                        {isRejected && (
                          <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
                            <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <div>
                              <p className="font-medium">This renewal request was rejected.</p>
                              <p className="text-xs text-red-600 mt-0.5">
                                Click <strong>Reapply for Approval</strong> to restart the workflow.
                              </p>
                            </div>
                          </div>
                        )}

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
    </div>
  );
}
