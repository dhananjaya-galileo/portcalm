"use client";

import { useState, useEffect } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  getRestampingEvents,
  getCandidateRestampingEvents,
  updateRestampRequest,
  reapplyRestampingEvent,
  reapplyCandidateRestampingEvent,
  type RestampingEvent,
  type CandidateRestampingEvent,
  type RestampRequest,
  type ApprovalTransaction,
  type PaginationMeta,
} from "@/api/division-er";

// ─── helpers ───────────────────────────────────────────────────────────────────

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
                <div className={`w-3 h-3 rounded-full ${dotColor} shrink-0 mt-0.5 -ml-4.25 z-10 ring-2 ring-white`} />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={`text-xs ${badgeStyle}`}>
                      {isApproved ? (
                        <><CheckCircle2 className="w-3 h-3 mr-1" />Approved</>
                      ) : isResubmitted ? (
                        <><RotateCcw className="w-3 h-3 mr-1" />Resubmitted</>
                      ) : (
                        <><XCircle className="w-3 h-3 mr-1" />Rejected</>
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

// ─── Passport detail card ──────────────────────────────────────────────────────

function PassportCard({
  label, number, fullName, nationality, placeIssued, dateIssued, dateExpiry, comments, accent,
}: {
  label: string;
  number: string;
  fullName?: string | null;
  nationality?: string | null;
  placeIssued: string;
  dateIssued: string;
  dateExpiry: string;
  comments?: string | null;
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
        <Badge className={`text-xs font-mono ${s.badge}`}>{number}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
        {fullName && (<><span className="text-gray-500">Full Name</span><span className="font-medium text-gray-800">{fullName}</span></>)}
        {nationality && (<><span className="text-gray-500">Nationality</span><span className="font-medium text-gray-800">{nationality}</span></>)}
        <span className="text-gray-500">Place Issued</span><span className="font-medium text-gray-800">{placeIssued}</span>
        <span className="text-gray-500">Date Issued</span><span className="font-medium text-gray-800">{fmtDate(dateIssued)}</span>
        <span className="text-gray-500">Date Expiry</span><span className="font-medium text-gray-800">{fmtDate(dateExpiry)}</span>
        {comments && (<><span className="text-gray-500">Comments</span><span className="font-medium text-gray-800">{comments}</span></>)}
      </div>
    </div>
  );
}

// ─── Edit restamp request dialog ───────────────────────────────────────────────

type EditPayload = {
  passportNumber: string;
  passportFullName: string;
  passportNationality: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportComments: string;
};

function toDateInput(val: string | null | undefined): string {
  if (!val) return "";
  return new Date(val).toISOString().slice(0, 10);
}

function EditRestampDialog({
  open, onClose, eventId, request, onSaved,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  request: RestampRequest;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<EditPayload>({
    passportNumber: request.passportNumber,
    passportFullName: request.passportFullName,
    passportNationality: request.passportNationality,
    passportPlaceIssued: request.passportPlaceIssued,
    passportDateIssued: toDateInput(request.passportDateIssued),
    passportDateExpiry: toDateInput(request.passportDateExpiry),
    passportComments: request.passportComments ?? "",
  });
  const [saving, setSaving] = useState(false);

  const set = (key: keyof EditPayload) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSave = async () => {
    if (!form.passportNumber || !form.passportFullName || !form.passportNationality ||
      !form.passportPlaceIssued || !form.passportDateIssued || !form.passportDateExpiry) {
      toast.error("All passport fields are required");
      return;
    }
    setSaving(true);
    try {
      await updateRestampRequest(eventId, request.id, {
        ...form,
        passportComments: form.passportComments || null,
      });
      toast.success("Request updated successfully");
      onSaved();
      onClose();
    } catch {
      toast.error("Failed to update request");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg bg-white">
        <DialogHeader>
          <DialogTitle>Edit Restamp Request</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Passport Number *</Label><Input value={form.passportNumber} onChange={set("passportNumber")} /></div>
            <div className="space-y-1"><Label>Full Name *</Label><Input value={form.passportFullName} onChange={set("passportFullName")} /></div>
            <div className="space-y-1"><Label>Nationality *</Label><Input value={form.passportNationality} onChange={set("passportNationality")} /></div>
            <div className="space-y-1"><Label>Place Issued *</Label><Input value={form.passportPlaceIssued} onChange={set("passportPlaceIssued")} /></div>
            <div className="space-y-1"><Label>Date Issued *</Label><Input type="date" value={form.passportDateIssued} onChange={set("passportDateIssued")} /></div>
            <div className="space-y-1"><Label>Date Expiry *</Label><Input type="date" value={form.passportDateExpiry} onChange={set("passportDateExpiry")} /></div>
          </div>
          <div className="space-y-1">
            <Label>Comments</Label>
            <Textarea value={form.passportComments} onChange={set("passportComments")} rows={2} placeholder="Optional" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Single restamp request card ───────────────────────────────────────────────

function RestampRequestCard({
  req, eventId, isRejected, onEdited,
}: {
  req: RestampRequest;
  eventId: string;
  isRejected: boolean;
  onEdited: () => void;
}) {
  const vi = req.visaImmigration;
  const relation = vi.relationWithCandidate ?? "SELF";
  const relationLabel = RELATION_LABEL[relation] ?? relation;
  const [editOpen, setEditOpen] = useState(false);

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center">
            <User className="w-3.5 h-3.5 text-indigo-600" />
          </div>
          <span className="text-sm font-semibold text-gray-800">{vi.passportFullName}</span>
          <Badge variant="outline" className="text-xs text-indigo-600 border-indigo-300">{relationLabel}</Badge>
        </div>
        <div className="flex items-center gap-2">
          {req.isApplied ? (
            <Badge className="text-xs bg-emerald-100 text-emerald-700 border-emerald-200 gap-1">
              <CheckCircle2 className="w-3 h-3" /> Applied
            </Badge>
          ) : (
            <Badge className="text-xs bg-amber-100 text-amber-700 border-amber-200 gap-1">
              <Clock className="w-3 h-3" /> Pending Approval
            </Badge>
          )}
          <span className="text-xs text-gray-400">{fmtDate(req.createdAt)}</span>
          {isRejected && !req.isApplied && (
            <Button
              size="sm" variant="outline"
              className="h-7 text-xs gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-50"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="w-3 h-3" /> Edit
            </Button>
          )}
        </div>
      </div>
      <div className="p-4 space-y-3">
        <PassportCard
          label="Requested New Passport" number={req.passportNumber}
          fullName={req.passportFullName} nationality={req.passportNationality}
          placeIssued={req.passportPlaceIssued} dateIssued={req.passportDateIssued}
          dateExpiry={req.passportDateExpiry} comments={req.passportComments}
          accent={req.isApplied ? "emerald" : "blue"}
        />
        <PassportCard
          label="Current Passport (unchanged until approved)" number={vi.passportNumber}
          fullName={vi.passportFullName} nationality={vi.passportNationality}
          placeIssued={vi.passportPlaceIssued} dateIssued={vi.passportDateIssued}
          dateExpiry={vi.passportDateExpiry} comments={vi.passportComments}
          accent="amber"
        />
        {vi.previousPassports.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Passport History</p>
            {vi.previousPassports.map((pp, idx) => (
              <PassportCard
                key={pp.id} label={`Previous Passport #${idx + 1}`} number={pp.passportNumber}
                placeIssued={pp.placeIssued} dateIssued={pp.dateIssued} dateExpiry={pp.dateExpiry}
                accent="violet"
              />
            ))}
          </div>
        )}
      </div>
      {editOpen && (
        <EditRestampDialog
          open={editOpen} onClose={() => setEditOpen(false)}
          eventId={eventId} request={req} onSaved={onEdited}
        />
      )}
    </div>
  );
}

// ─── Generic event list ─────────────────────────────────────────────────────────

type GenericEvent = {
  id: string;
  status: string;
  createdAt: string;
  restampRequests: RestampRequest[];
  approval: {
    id: string;
    currentStep: number;
    status: string;
    pendingAt: { stepOrder: number; role: { name: string; displayName: string | null } };
    transactions: ApprovalTransaction[];
  } | null;
  // resolved by caller
  personName: string;
  personSubtitle: string;
  subdivisionCode: string | null;
};

function EventList({
  events,
  loading,
  emptyLabel,
  onReapply,
  reapplying,
  onRefresh,
}: {
  events: GenericEvent[];
  loading: boolean;
  emptyLabel: string;
  onReapply: (eventId: string) => void;
  reapplying: string | null;
  onRefresh: () => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const grouped = events.reduce<Record<string, GenericEvent[]>>((acc, event) => {
    const key = event.subdivisionCode ?? "(No Subdivision)";
    if (!acc[key]) acc[key] = [];
    acc[key].push(event);
    return acc;
  }, {});
  const subdivisionKeys = Object.keys(grouped).sort();

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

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
      {subdivisionKeys.map((subdivision) => (
        <div key={subdivision}>
          <div className="flex items-center gap-3 mb-3">
            <div className="h-px flex-1 bg-gray-200" />
            <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full border border-gray-200">
              <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{subdivision}</span>
              <span className="text-xs text-gray-400">
                {grouped[subdivision].length} event{grouped[subdivision].length !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <div className="space-y-4">
            {grouped[subdivision].map((event) => {
              const isOpen = expanded.has(event.id);
              const isRejected = event.status === "REJECTED";
              const pendingCount = event.restampRequests.filter((r) => !r.isApplied).length;
              const appliedCount = event.restampRequests.filter((r) => r.isApplied).length;
              const isReapplying = reapplying === event.id;

              return (
                <div key={event.id} className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
                  {/* header row */}
                  <div
                    className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition"
                    onClick={() => toggle(event.id)}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="text-gray-400 shrink-0">
                        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </span>
                      <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4 text-indigo-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 text-sm leading-tight">{event.personName}</p>
                        <p className="text-xs text-gray-500">{event.personSubtitle}</p>
                      </div>
                      <Badge className="text-xs bg-indigo-100 text-indigo-700 border-indigo-200 shrink-0">
                        RESTAMPING
                      </Badge>
                      <div className="flex items-center gap-1.5 text-xs shrink-0">
                        {pendingCount > 0 && (
                          <span className="bg-amber-100 text-amber-700 border border-amber-200 rounded-full px-2 py-0.5">
                            {pendingCount} pending
                          </span>
                        )}
                        {appliedCount > 0 && (
                          <span className="bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5">
                            {appliedCount} applied
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 ml-4" onClick={(e) => e.stopPropagation()}>
                      <Badge className={`text-xs ${EVENT_STATUS_STYLES[event.status] ?? "bg-gray-100 text-gray-600"}`}>
                        {event.status}
                      </Badge>
                      {event.approval ? (
                        <Badge className={`text-xs ${APPROVAL_STATUS_STYLES[event.approval.status] ?? "bg-gray-100 text-gray-600"}`}>
                          Approval: {event.approval.status}
                        </Badge>
                      ) : (
                        <Badge className="text-xs bg-gray-100 text-gray-500 border-gray-200">No Approval</Badge>
                      )}
                      {event.approval?.pendingAt && event.status !== "REJECTED" && (
                        <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 rounded-full px-2.5 py-0.5">
                          Pending at:{" "}
                          <span className="font-medium text-gray-700">
                            {event.approval.pendingAt.role.displayName ?? event.approval.pendingAt.role.name}
                          </span>{" "}
                          (Step {event.approval.pendingAt.stepOrder})
                        </span>
                      )}
                      {isRejected && (
                        <Button
                          size="sm"
                          className="h-8 gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
                          disabled={isReapplying}
                          onClick={() => onReapply(event.id)}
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

                  {/* expanded content */}
                  {isOpen && (
                    <div className="border-t border-gray-100 px-5 py-5 space-y-4 bg-gray-50/40">
                      {isRejected && (
                        <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
                          <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-medium">This request was rejected.</p>
                            <p className="text-xs text-red-600 mt-0.5">
                              Edit the passport details below to correct any issues, then click{" "}
                              <strong>Reapply for Approval</strong> to restart the workflow.
                            </p>
                          </div>
                        </div>
                      )}
                      {event.restampRequests.length === 0 ? (
                        <p className="text-sm text-gray-400 italic">No restamp requests found.</p>
                      ) : (
                        event.restampRequests.map((req) => (
                          <RestampRequestCard
                            key={req.id} req={req} eventId={event.id}
                            isRejected={isRejected} onEdited={onRefresh}
                          />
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

// ─── Main page ─────────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;

type ActiveTab = "employees" | "candidates";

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

export default function RestampingPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("employees");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // employee state
  const [empEvents, setEmpEvents] = useState<RestampingEvent[]>([]);
  const [empLoading, setEmpLoading] = useState(true);
  const [empReapplying, setEmpReapplying] = useState<string | null>(null);
  const [empPage, setEmpPage] = useState(1);
  const [empPagination, setEmpPagination] = useState<PaginationMeta | null>(null);
  const [empRefreshKey, setEmpRefreshKey] = useState(0);

  // candidate state
  const [candEvents, setCandEvents] = useState<CandidateRestampingEvent[]>([]);
  const [candLoading, setCandLoading] = useState(true);
  const [candReapplying, setCandReapplying] = useState<string | null>(null);
  const [candPage, setCandPage] = useState(1);
  const [candPagination, setCandPagination] = useState<PaginationMeta | null>(null);
  const [candRefreshKey, setCandRefreshKey] = useState(0);

  // Debounce search — reset pages when search changes
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setEmpPage(1);
      setCandPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  // Fetch employee events
  useEffect(() => {
    setEmpLoading(true);
    getRestampingEvents({
      page: empPage,
      limit: PAGE_SIZE,
      search: debouncedSearch || undefined,
    })
      .then((res) => {
        setEmpEvents(res.events ?? []);
        setEmpPagination(res.pagination ?? null);
      })
      .catch(() => toast.error("Failed to load employee restamping events"))
      .finally(() => setEmpLoading(false));
  }, [empPage, debouncedSearch, empRefreshKey]);

  // Fetch candidate events
  useEffect(() => {
    setCandLoading(true);
    getCandidateRestampingEvents({
      page: candPage,
      limit: PAGE_SIZE,
      search: debouncedSearch || undefined,
    })
      .then((res) => {
        setCandEvents(res.events ?? []);
        setCandPagination(res.pagination ?? null);
      })
      .catch(() => toast.error("Failed to load candidate restamping events"))
      .finally(() => setCandLoading(false));
  }, [candPage, debouncedSearch, candRefreshKey]);

  const handleRefresh = () => {
    setEmpRefreshKey((k) => k + 1);
    setCandRefreshKey((k) => k + 1);
  };

  const handleEmpReapply = async (eventId: string) => {
    setEmpReapplying(eventId);
    try {
      await reapplyRestampingEvent(eventId);
      toast.success("Resubmitted for approval");
      setEmpRefreshKey((k) => k + 1);
    } catch {
      toast.error("Failed to resubmit");
    } finally {
      setEmpReapplying(null);
    }
  };

  const handleCandReapply = async (eventId: string) => {
    setCandReapplying(eventId);
    try {
      await reapplyCandidateRestampingEvent(eventId);
      toast.success("Resubmitted for approval");
      setCandRefreshKey((k) => k + 1);
    } catch {
      toast.error("Failed to resubmit");
    } finally {
      setCandReapplying(null);
    }
  };

  // Map to generic shape
  const empGeneric: GenericEvent[] = empEvents.map((e) => ({
    id: e.id,
    status: e.status,
    createdAt: e.createdAt,
    restampRequests: e.restampRequests,
    approval: e.approval,
    personName: e.employee.fullName,
    personSubtitle: [
      e.employee.employeeNo ? `#${e.employee.employeeNo}` : null,
      e.employee.divisionCode,
      e.employee.subdivisionCode,
    ].filter(Boolean).join(" · "),
    subdivisionCode: e.employee.subdivisionCode,
  }));

  const candGeneric: GenericEvent[] = candEvents.map((e) => ({
    id: e.id,
    status: e.status,
    createdAt: e.createdAt,
    restampRequests: e.restampRequests,
    approval: e.approval,
    personName: e.candidate.fullName,
    personSubtitle: [
      e.candidate.divisionCode,
      e.candidate.subdivisionCode,
    ].filter(Boolean).join(" · "),
    subdivisionCode: e.candidate.subdivisionCode,
  }));

  const isLoading = activeTab === "employees" ? empLoading : candLoading;
  const totalEmp = empPagination?.totalCount ?? empEvents.length;
  const totalCand = candPagination?.totalCount ?? candEvents.length;

  return (
    <div className="bg-linear-to-b from-gray-50 to-white px-7 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 rounded-xl">
            <Stamp className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Restamping</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              All restamping requests for your division — staged new passport details, current passport, history, and approval status.
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading} className="gap-2">
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-5 bg-gray-100 p-1 rounded-lg w-fit">
        <button
          onClick={() => setActiveTab("employees")}
          className={`px-5 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${activeTab === "employees"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Employees
          {totalEmp > 0 && (
            <span className={`text-xs rounded-full px-1.5 py-0.5 font-semibold ${activeTab === "employees" ? "bg-indigo-100 text-indigo-700" : "bg-gray-200 text-gray-600"
              }`}>
              {totalEmp}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("candidates")}
          className={`px-5 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${activeTab === "candidates"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
            }`}
        >
          Candidates
          {totalCand > 0 && (
            <span className={`text-xs rounded-full px-1.5 py-0.5 font-semibold ${activeTab === "candidates" ? "bg-indigo-100 text-indigo-700" : "bg-gray-200 text-gray-600"
              }`}>
              {totalCand}
            </span>
          )}
        </button>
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

      {/* Content */}
      {activeTab === "employees" ? (
        <>
          <div className="h-[28rem] max-h-[28rem] overflow-y-auto">
            <EventList
              events={empGeneric}
              loading={empLoading}
              emptyLabel="No employee restamping events found for your division."
              onReapply={handleEmpReapply}
              reapplying={empReapplying}
              onRefresh={() => setEmpRefreshKey((k) => k + 1)}
            />
          </div>
          <PaginationBar
            pagination={empPagination}
            page={empPage}
            loading={empLoading}
            onPageChange={setEmpPage}
          />
        </>
      ) : (
        <>
          <div className="min-h-[400px]">
            <EventList
              events={candGeneric}
              loading={candLoading}
              emptyLabel="No candidate restamping events found for your division."
              onReapply={handleCandReapply}
              reapplying={candReapplying}
              onRefresh={() => setCandRefreshKey((k) => k + 1)}
            />
          </div>
          <PaginationBar
            pagination={candPagination}
            page={candPage}
            loading={candLoading}
            onPageChange={setCandPage}
          />
        </>
      )}
    </div>
  );
}
