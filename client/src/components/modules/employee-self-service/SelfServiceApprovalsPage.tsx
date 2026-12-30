"use client";

import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck,
  Loader2,
  Search,
  X,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

import {
  actOnSelfServiceApproval,
  getSelfServiceEventsForApproval,
  viewSelfServiceDocumentBlob,
} from "@/api/employee";

// Extension for a downloaded file whose name has none (taken from the real content type).
// Access errors (403/404) carry a clear backend message ("Access denied"); show it
// instead of the generic failure text.
const blockedOrFallback = (e: unknown, fallback: string): string => {
  const err = e as { status?: number; message?: string } | null;
  return (err?.status === 403 || err?.status === 404) && err.message
    ? err.message
    : fallback;
};

const DOWNLOAD_EXT_BY_TYPE: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};

type ApprovalAction = "APPROVE" | "REJECT";

type SelfServiceEvent = any;

function toTitleCaseWords(s: string) {
  return s
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

function renderRequestType(eventType: string) {
  if (eventType === "CONTRACT_UPDATE") return "Update Profile";
  if (eventType === "VISA_TRANSFER") return "Upload Documents";
  return eventType ?? "Self-service request";
}

function formatDateTime(value: unknown) {
  if (!value) return "—";
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function toFieldLabel(key: string) {
  // Convert camelCase / snake_case keys into readable labels.
  return key
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim();
}

/** Match yearFrom / yearTo (camelCase, snake_case, or spaced labels). */
function isYearFromToField(fieldKey: string | undefined): boolean {
  if (!fieldKey) return false;
  const n = fieldKey.replace(/[\s_-]/g, "").toLowerCase();
  return n === "yearfrom" || n === "yearto";
}

/** yearFrom / yearTo: full calendar date (year, month, day), no time. Uses UTC for ISO timestamps. */
function formatEducationDateValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number" && Number.isFinite(val)) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    }
    return String(val);
  }
  const s = String(val).trim();
  if (!s) return "—";
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d2 = new Date(`${s}T00:00:00.000Z`);
    if (!Number.isNaN(d2.getTime())) {
      return d2.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    }
  }
  if (/^\d{4}$/.test(s)) return s;
  return s;
}

function formatPayloadValue(val: unknown, fieldKey?: string): ReactNode {
  if (val === null || val === undefined) return "—";
  if (typeof val === "string") {
    const t = val.trim();
    if (!t) return "—";
    if (isYearFromToField(fieldKey)) return formatEducationDateValue(t);
    return t;
  }
  if (typeof val === "number" || typeof val === "boolean") {
    if (isYearFromToField(fieldKey)) return formatEducationDateValue(val);
    return String(val);
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return "—";

    // If array contains only primitives, show a compact comma-separated list.
    const allPrimitive = val.every((x) => {
      if (x === null || x === undefined) return true;
      const t = typeof x;
      return t === "string" || t === "number" || t === "boolean";
    });

    if (allPrimitive) {
      const parts = val
        .map((x) => (x === null || x === undefined ? "" : String(x)))
        .filter(Boolean);
      return parts.length ? parts.join(", ") : "—";
    }

    // Arrays of objects: render as readable blocks (not raw JSON).
    const items = val.filter((x) => x && typeof x === "object" && !Array.isArray(x));
    const nonEmptyItems = items.slice(0, 4);

    if (nonEmptyItems.length === 0) {
      return JSON.stringify(val);
    }

    return (
      <div className="space-y-2">
        {nonEmptyItems.map((item: any, idx: number) => {
          const entries = Object.entries(item ?? {}).filter(([, v]) => v !== null && v !== undefined);
          const visible = entries.slice(0, 6);
          return (
            <div
              key={`${idx}`}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1"
            >
              <p className="text-[11px] font-semibold text-slate-500">
                Item {idx + 1}
              </p>
              {visible.length === 0 ? (
                <p className="text-xs text-slate-500">—</p>
              ) : (
                <div className="grid grid-cols-1 gap-1 pt-1">
                  {visible.map(([k, v]) => (
                    <div key={k} className="flex items-start gap-2">
                      <span className="text-xs text-slate-500 min-w-30">
                        {toFieldLabel(k)}
                      </span>
                      <span className="text-xs text-slate-900 wrap-break-word">
                        {formatPayloadValue(v, k)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {val.length > 4 && (
          <p className="text-xs text-slate-500">+{val.length - 4} more item(s)</p>
        )}
      </div>
    );
  }

  if (typeof val === "object") {
    const objEntries = Object.entries(val as Record<string, unknown>).filter(
      ([, v]) => v !== null && v !== undefined,
    );
    if (objEntries.length === 0) return "—";
    if (objEntries.length <= 6) {
      return (
        <div className="space-y-1">
          {objEntries.map(([k, v]) => (
            <div key={k} className="flex items-start gap-2">
              <span className="text-xs text-slate-500 min-w-30">
                {toFieldLabel(k)}
              </span>
              <span className="text-xs text-slate-900 wrap-break-word">
                {formatPayloadValue(v, k)}
              </span>
            </div>
          ))}
        </div>
      );
    }
    return JSON.stringify(val);
  }

  return String(val);
}

export default function SelfServiceApprovalsPage({
  title,
  description,
  showOrgFilters = true,
}: {
  title: string;
  description: string;
  showOrgFilters?: boolean;
}) {
  const [events, setEvents] = useState<SelfServiceEvent[]>([]);
  const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [requestTypeFilter, setRequestTypeFilter] = useState<
    "ALL" | "CONTRACT_UPDATE" | "VISA_TRANSFER"
  >("ALL");
  const [pendingRoleFilter, setPendingRoleFilter] = useState<"ALL" | string>("ALL");
  const [divisionFilter, setDivisionFilter] = useState<"ALL" | string>("ALL");
  const [subdivisionFilter, setSubdivisionFilter] = useState<"ALL" | string>("ALL");
  const [visibleCount, setVisibleCount] = useState(12);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  const [dialog, setDialog] = useState<{
    open: boolean;
    event: SelfServiceEvent | null;
    action: ApprovalAction | null;
    comment: string;
  }>({ open: false, event: null, action: null, comment: "" });

  const [submitting, setSubmitting] = useState(false);
  const [viewingForDocKey, setViewingForDocKey] = useState<string | null>(null);
  const [downloadingForDocKey, setDownloadingForDocKey] = useState<
    string | null
  >(null);

  const fetchEvents = useCallback(async (tab: "pending" | "history" = activeTab) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getSelfServiceEventsForApproval(tab);
      const items = Array.isArray(res?.data) ? res.data : [];
      setEvents(items);
      setVisibleCount(12);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load requests";
      setError(msg);
      toast.error("Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchEvents(activeTab);
  }, [fetchEvents, activeTab]);

  const divisionOptions = useMemo(() => {
    const set = new Set<string>();
    events.forEach((e) => {
      const d = String(e?.employee?.divisionCode ?? "").trim();
      if (d) set.add(d);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [events]);

  const subdivisionOptions = useMemo(() => {
    const set = new Set<string>();
    events.forEach((e) => {
      const d = String(e?.employee?.divisionCode ?? "").trim();
      const s = String(e?.employee?.subdivisionCode ?? "").trim();
      if (!s) return;
      if (divisionFilter === "ALL" || d === divisionFilter) set.add(s);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [events, divisionFilter]);

  useEffect(() => {
    if (subdivisionFilter === "ALL") return;
    if (!subdivisionOptions.includes(subdivisionFilter)) {
      setSubdivisionFilter("ALL");
    }
  }, [subdivisionFilter, subdivisionOptions]);

  useEffect(() => {
    setVisibleCount(12);
  }, [
    search,
    requestTypeFilter,
    pendingRoleFilter,
    divisionFilter,
    subdivisionFilter,
    showOrgFilters,
  ]);

  useEffect(() => {
    if (!showOrgFilters) {
      setDivisionFilter("ALL");
      setSubdivisionFilter("ALL");
    }
  }, [showOrgFilters]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return events.filter((e) => {
      const emp = e?.employee ?? {};
      const eventType = String(e?.eventType ?? "");
      const division = String(emp?.divisionCode ?? "").trim();
      const subdivision = String(emp?.subdivisionCode ?? "").trim();
      const name = String(emp?.fullName ?? "");
      const empNo = String(emp?.employeeNo ?? "");
      const roleName = String(e?.approval?.pendingAt?.role?.name ?? "");

      const typeMatch =
        requestTypeFilter === "ALL" || eventType === requestTypeFilter;
      const roleMatch =
        pendingRoleFilter === "ALL" || roleName === pendingRoleFilter;
      const divisionMatch = !showOrgFilters || divisionFilter === "ALL" || division === divisionFilter;
      const subdivisionMatch =
        !showOrgFilters ||
        subdivisionFilter === "ALL" ||
        subdivision === subdivisionFilter;
      const textMatch =
        !q ||
        name.toLowerCase().includes(q) ||
        empNo.toLowerCase().includes(q) ||
        division.toLowerCase().includes(q) ||
        subdivision.toLowerCase().includes(q) ||
        eventType.toLowerCase().includes(q);

      return (
        typeMatch &&
        roleMatch &&
        divisionMatch &&
        subdivisionMatch &&
        textMatch
      );
    });
  }, [
    events,
    search,
    requestTypeFilter,
    pendingRoleFilter,
    divisionFilter,
    subdivisionFilter,
    showOrgFilters,
  ]);

  const roleOptions = useMemo(() => {
    const unique = new Set<string>();
    events.forEach((e) => {
      const roleName = e?.approval?.pendingAt?.role?.name;
      if (roleName) unique.add(String(roleName));
    });
    return ["ALL", ...Array.from(unique)] as const;
  }, [events]);

  const stats = useMemo(() => {
    const total = events.length;
    const profileUpdates = events.filter(
      (e) => e?.eventType === "CONTRACT_UPDATE",
    ).length;
    const documentUploads = events.filter(
      (e) => e?.eventType === "VISA_TRANSFER",
    ).length;
    return { total, profileUpdates, documentUploads };
  }, [events]);

  const visibleEvents = filtered.slice(0, visibleCount);

  const initialsFromName = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "—";

  const closeDialog = () =>
    setDialog({ open: false, event: null, action: null, comment: "" });

  const submit = async () => {
    if (!dialog.event || !dialog.action) return;

    const eventId = String(dialog.event.id);
    const action = dialog.action;

    try {
      if (action === "REJECT" && !dialog.comment.trim()) {
        toast.error("Comment is required for rejection");
        return;
      }

      setSubmitting(true);
      const res = await actOnSelfServiceApproval(
        eventId,
        action,
        action === "REJECT" ? dialog.comment.trim() : undefined,
      );
      toast.success(res?.message ?? "Action completed");
      closeDialog();
      await fetchEvents(activeTab);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Action failed";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const requestCards = visibleEvents.map((e) => {
    const emp = e?.employee ?? {};
    const eventType = String(e?.eventType ?? "");
    const status = e?.approval?.status as
      | "PENDING"
      | "REJECTED"
      | "APPROVED"
      | undefined;
    const pendingRole =
      e?.approval?.pendingAt?.role?.displayName ??
      e?.approval?.pendingAt?.role?.name;

    const rejectedTx = (e?.approval?.transactions ?? [])
      .slice()
      .reverse()
      .find((t: any) => t?.action === "REJECTED" || t?.comment);

    const stagedDocs = Array.isArray(e?.staged?.documents) ? e.staged.documents : [];
    const stagedPayload = e?.staged?.payload;
    const eventId = String(e?.id ?? "");
    const isExpanded = !!expandedMap[eventId];
    const historyTx = (e?.approval?.transactions ?? []).filter((t: any) => {
      const action = String(t?.action ?? "");
      return action === "APPROVED" || action === "REJECTED";
    });
    const canTakeAction = status === "PENDING" && activeTab === "pending";

    const handleViewDoc = async (doc: any) => {
      if (!doc?.fileUrl) return;
      const key = String(doc?.fileKey ?? doc?.documentType ?? "doc");
      setViewingForDocKey(key);
      try {
        const blob = await viewSelfServiceDocumentBlob(eventId, key);
        const blobUrl = URL.createObjectURL(blob);
        // With "noopener" window.open always returns null, which made View report a
        // failure even when the tab opened. Open normally and cut the opener link after.
        const opened = window.open(blobUrl, "_blank");

        if (!opened) {
          URL.revokeObjectURL(blobUrl);
          throw new Error("Popup blocked");
        }
        opened.opener = null;

        // Allow new tab time to load blob before cleanup.
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      } catch (e: unknown) {
        toast.error(blockedOrFallback(e, "Failed to open document"));
      } finally {
        setViewingForDocKey(null);
      }
    };

    const handleDownloadDoc = async (doc: any) => {
      if (!doc?.fileKey) return;
      const key = String(doc?.fileKey ?? doc?.documentType ?? "doc");
      setDownloadingForDocKey(key);
      try {
        const fileName = String(
          doc?.fileName ?? doc?.documentType ?? "document",
        );
        // Fetch through the authenticated API (same as View) instead of the pre-signed
        // S3 link, which fails from the browser (CORS) or after it expires.
        const blob = await viewSelfServiceDocumentBlob(eventId, key);
        const ext = DOWNLOAD_EXT_BY_TYPE[blob.type] ?? "";
        const saveAs =
          ext && !/\.[A-Za-z0-9]{2,5}$/.test(fileName) ? `${fileName}${ext}` : fileName;
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = saveAs;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        toast.success("Download started");
      } catch (e: unknown) {
        toast.error(blockedOrFallback(e, "Failed to download document"));
      } finally {
        setDownloadingForDocKey(null);
      }
    };

    const empName = String(emp?.fullName ?? "Employee");

    return (
      <article
        key={e?.id}
        className="group rounded-xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all duration-200 hover:border-zinc-300 hover:shadow-[0_4px_24px_rgba(0,0,0,0.06)]"
      >
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-zinc-700 to-zinc-900 text-xs font-semibold text-white shadow-inner"
              aria-hidden
            >
              {initialsFromName(empName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h3 className="truncate text-[15px] font-semibold tracking-tight text-zinc-900">
                  {empName}
                </h3>
                {emp?.employeeNo && (
                  <span className="text-xs font-medium text-zinc-400">
                    #{emp.employeeNo}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                {[emp?.divisionCode, emp?.subdivisionCode].filter(Boolean).join(" · ") ||
                  "—"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={
                    eventType === "CONTRACT_UPDATE"
                      ? "inline-flex items-center rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-800"
                      : "inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800"
                  }
                >
                  {renderRequestType(eventType)}
                </span>
                <span className="text-[11px] text-zinc-400">
                  {formatDateTime(e?.createdAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 sm:shrink-0">
            {status === "REJECTED" ? (
              <Badge className="border-0 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800">
                Rejected
              </Badge>
            ) : status === "APPROVED" ? (
              <Badge className="border-0 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                Approved
              </Badge>
            ) : (
              <Badge className="border-0 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                Pending
              </Badge>
            )}
            {pendingRole && status === "PENDING" && (
              <span className="hidden text-[11px] text-zinc-500 sm:inline">
                Awaiting <span className="font-medium text-zinc-700">{pendingRole}</span>
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              onClick={() =>
                setExpandedMap((prev) => ({ ...prev, [eventId]: !prev[eventId] }))
              }
            >
              {isExpanded ? (
                <>
                  Collapse <ChevronUp className="ml-1 h-3.5 w-3.5 opacity-70" />
                </>
              ) : (
                <>
                  Review <ChevronDown className="ml-1 h-3.5 w-3.5 opacity-70" />
                </>
              )}
            </Button>
            {canTakeAction && (
              <>
                <div className="hidden h-6 w-px bg-zinc-200 sm:block" aria-hidden />
                <Button
                  size="sm"
                  className="h-8 bg-zinc-900 text-xs font-medium text-white shadow-sm hover:bg-zinc-800"
                  onClick={() =>
                    setDialog({ open: true, event: e, action: "APPROVE", comment: "" })
                  }
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  onClick={() =>
                    setDialog({ open: true, event: e, action: "REJECT", comment: "" })
                  }
                >
                  <XCircle className="mr-1.5 h-3.5 w-3.5 text-red-600" />
                  Reject
                </Button>
              </>
            )}
          </div>
        </div>

        {isExpanded && (
          <div className="border-t border-zinc-100 bg-zinc-50/60 px-4 py-4 sm:px-5">
            {pendingRole && status === "PENDING" && (
              <p className="mb-3 text-xs text-zinc-600 sm:hidden">
                Awaiting <span className="font-medium text-zinc-800">{pendingRole}</span>
              </p>
            )}

            {eventType === "VISA_TRANSFER" && (
              <div className="space-y-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Submitted documents
                </p>
                {stagedDocs.length > 0 ? (
                  <div className="space-y-2">
                    {stagedDocs.slice(0, 6).map((doc: any, idx: number) => {
                      const docType = doc?.documentType
                        ? toTitleCaseWords(String(doc.documentType))
                        : `Document ${idx + 1}`;
                      const fileUrl = doc?.fileUrl as string | undefined;
                      const fileKey = String(doc?.fileKey ?? docType);

                      return (
                        <div
                          key={`${docType}-${doc?.fileKey ?? idx}`}
                          className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/80 bg-white px-3 py-2.5 shadow-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-900">
                              {docType}
                            </p>
                            <p className="truncate text-xs text-zinc-500">
                              {doc?.fileName ? String(doc.fileName) : "—"}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 border-zinc-200 text-xs"
                              disabled={!fileUrl}
                              onClick={() => handleViewDoc(doc)}
                            >
                              {viewingForDocKey === fileKey ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "View"
                              )}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 border-zinc-200 text-xs"
                              disabled={!fileUrl}
                              onClick={() => handleDownloadDoc(doc)}
                            >
                              {downloadingForDocKey === fileKey ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Download"
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                    {stagedDocs.length > 6 && (
                      <p className="text-xs text-zinc-500">
                        +{stagedDocs.length - 6} more document(s)
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-zinc-600">—</p>
                )}
              </div>
            )}

            {eventType === "CONTRACT_UPDATE" && (
              <div className="space-y-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Submitted fields
                </p>
                {stagedPayload && typeof stagedPayload === "object" ? (
                  (() => {
                    const entries = Object.entries(
                      stagedPayload as Record<string, unknown>,
                    );
                    const visible = entries.slice(0, 8);
                    return (
                      <div className="space-y-2">
                        {visible.length === 0 ? (
                          <p className="text-sm text-zinc-600">—</p>
                        ) : (
                          visible.map(([k, v]) => (
                            <div
                              key={k}
                              className="flex items-start justify-between gap-4 rounded-lg border border-zinc-200/80 bg-white px-3 py-2.5 shadow-sm"
                            >
                              <p className="text-sm font-medium text-zinc-800 wrap-break-word">
                                {toFieldLabel(k)}
                              </p>
                              <div className="max-w-[58%] text-xs text-zinc-600 wrap-break-word text-right sm:text-left">
                                {formatPayloadValue(v, k)}
                              </div>
                            </div>
                          ))
                        )}
                        {entries.length > visible.length && (
                          <p className="text-xs text-zinc-500">
                            +{entries.length - visible.length} more field(s)
                          </p>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-sm text-zinc-600">—</p>
                )}
              </div>
            )}

            {status === "REJECTED" && rejectedTx?.comment && (
              <div className="mt-4 space-y-2 rounded-lg border border-red-100 bg-red-50/50 px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-red-400">
                  Last rejection comment
                </p>
                <p className="text-sm leading-relaxed text-red-900">
                  {String(rejectedTx.comment)}
                </p>
              </div>
            )}

            {historyTx.length > 0 && (
              <div className="mt-4 space-y-2 rounded-lg border border-zinc-200 bg-white px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Approval / rejection history
                </p>
                <div className="space-y-2">
                  {historyTx.map((tx: any) => {
                    const action = String(tx?.action ?? "");
                    const isRejected = action === "REJECTED";
                    const actor =
                      tx?.user?.name ?? tx?.user?.email ?? "Unknown approver";
                    return (
                      <div
                        key={String(tx?.id ?? `${action}-${tx?.actedAt}`)}
                        className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={
                              isRejected
                                ? "text-xs font-semibold text-red-700"
                                : "text-xs font-semibold text-emerald-700"
                            }
                          >
                            {isRejected ? "Rejected" : "Approved"} - Step{" "}
                            {String(tx?.stepOrder ?? "-")}
                          </span>
                          <span className="text-xs text-zinc-500">
                            {formatDateTime(tx?.actedAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-700">{String(actor)}</p>
                        {tx?.comment && (
                          <p className="mt-1 text-xs text-zinc-600">
                            Comment: {String(tx.comment)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </article>
    );
  });

  const isReject = dialog.action === "REJECT";

  return (
    <div className="min-h-screen bg-gradient-to-b from-zinc-50 to-zinc-100/70">
      <div className="w-full px-4 py-8 sm:px-6 lg:px-8">
        {/* Page header */}
        <header className="mb-8 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
          <div className="flex flex-col gap-6 bg-linear-to-r from-white via-zinc-50/60 to-zinc-100/60 px-5 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white shadow-sm">
                <FileCheck className="h-6 w-6 text-zinc-700" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  Approvals
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">
                  {title}
                </h1>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-500">
                  {description}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
                {(
                  [
                    ["pending", "Pending"],
                    ["history", "History"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setActiveTab(value)}
                    className={
                      activeTab === value
                        ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 shadow-sm"
                        : "rounded-md px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900"
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-baseline gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 shadow-sm">
                <span className="text-2xl font-semibold tabular-nums text-zinc-900">
                  {stats.total}
                </span>
                <span className="text-xs font-medium text-zinc-500">Total</span>
              </div>
              <div className="flex items-baseline gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 shadow-sm">
                <span className="text-2xl font-semibold tabular-nums text-violet-700">
                  {stats.profileUpdates}
                </span>
                <span className="text-xs font-medium text-zinc-500">Profile</span>
              </div>
              <div className="flex items-baseline gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 shadow-sm">
                <span className="text-2xl font-semibold tabular-nums text-sky-700">
                  {stats.documentUploads}
                </span>
                <span className="text-xs font-medium text-zinc-500">Documents</span>
              </div>
            </div>
          </div>
        </header>

        {/* Sticky filters */}
        <div className="sticky top-0 z-20 -mx-4 mb-6 border-b border-zinc-200/80 bg-zinc-50/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <Card className="border-zinc-200/90 bg-white/95 shadow-sm">
            <CardContent className="space-y-4 p-4">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden
                />
                <Input
                  placeholder="Search name, employee no, division, or request type…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 border-zinc-200 bg-white pl-9 pr-9 text-sm shadow-sm"
                />
                {search && (
                  <button
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    type="button"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {showOrgFilters && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-600">
                      Division
                    </Label>
                    <Select
                      value={divisionFilter}
                      onValueChange={(v) => {
                        setDivisionFilter(v);
                      }}
                    >
                      <SelectTrigger className="h-10 w-full border-zinc-200 bg-white text-sm shadow-sm">
                        <SelectValue placeholder="All divisions" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All divisions</SelectItem>
                        {divisionOptions.map((code) => (
                          <SelectItem key={code} value={code}>
                            {code}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-600">
                      Subdivision
                    </Label>
                    <Select
                      value={subdivisionFilter}
                      onValueChange={setSubdivisionFilter}
                    >
                      <SelectTrigger className="h-10 w-full border-zinc-200 bg-white text-sm shadow-sm">
                        <SelectValue placeholder="All subdivisions" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All subdivisions</SelectItem>
                        {subdivisionOptions.map((code) => (
                          <SelectItem key={code} value={code}>
                            {code}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
                  {(
                    [
                      ["ALL", "All types"],
                      ["CONTRACT_UPDATE", "Profile"],
                      ["VISA_TRANSFER", "Documents"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRequestTypeFilter(value)}
                      className={
                        requestTypeFilter === value
                          ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 shadow-sm"
                          : "rounded-md px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900"
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {roleOptions.map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setPendingRoleFilter(role)}
                      className={
                        pendingRoleFilter === role
                          ? "rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-[11px] font-semibold text-white"
                          : "rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                      }
                    >
                      {role === "ALL" ? "All roles" : toTitleCaseWords(role)}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200 bg-white py-24 shadow-sm">
            <Loader2 className="h-8 w-8 animate-spin text-zinc-400" />
            <p className="text-sm font-medium text-zinc-500">Loading requests…</p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50 px-4 py-4 text-sm text-amber-950 shadow-sm">
            {error}
          </div>
        ) : requestCards.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-zinc-300 bg-white py-20 shadow-sm">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-100">
              <Search className="h-7 w-7 text-zinc-400" strokeWidth={1.5} />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-zinc-900">No requests match</p>
              <p className="mt-1 text-sm text-zinc-500">
                Try adjusting filters or search.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <p className="text-xs font-medium text-zinc-500">
                Showing{" "}
                <span className="font-semibold text-zinc-800">{visibleEvents.length}</span> of{" "}
                <span className="font-semibold text-zinc-800">{filtered.length}</span>
              </p>
            </div>
            {requestCards}
            {filtered.length > visibleCount && (
              <div className="flex justify-center pt-4">
                <Button
                  variant="outline"
                  className="min-w-50 border-zinc-300 bg-white font-medium text-zinc-800 hover:bg-zinc-50"
                  onClick={() => setVisibleCount((prev) => prev + 12)}
                >
                  Load more ({filtered.length - visibleCount} left)
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog open={dialog.open} onOpenChange={(o) => (!o ? closeDialog() : null)}>
        <DialogContent className="max-w-md gap-0 overflow-hidden border-zinc-200 p-0 shadow-xl sm:rounded-xl">
          <DialogHeader className="border-b border-zinc-100 bg-zinc-50/80 px-6 py-4 text-left">
            <DialogTitle
              className={
                isReject
                  ? "text-lg font-semibold text-red-700"
                  : "text-lg font-semibold text-zinc-900"
              }
            >
              {isReject ? "Reject request" : "Approve request"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 px-6 py-5">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                Employee
              </p>
              <p className="mt-0.5 text-sm font-semibold text-zinc-900">
                {dialog.event?.employee?.fullName ?? "—"}
              </p>
            </div>

            {isReject && (
              <div className="space-y-2">
                <Label htmlFor="comment" className="text-sm font-medium text-zinc-700">
                  Comment <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="comment"
                  placeholder="Provide a clear reason for the employee…"
                  value={dialog.comment}
                  onChange={(e) => setDialog((p) => ({ ...p, comment: e.target.value }))}
                  rows={3}
                  className="resize-none border-zinc-200"
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 border-t border-zinc-100 bg-zinc-50/50 px-6 py-4">
            <Button variant="outline" className="border-zinc-300" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              onClick={submit}
              disabled={submitting}
              className={
                isReject
                  ? "bg-red-600 font-medium text-white hover:bg-red-700"
                  : "bg-zinc-900 font-medium text-white hover:bg-zinc-800"
              }
            >
              {submitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isReject ? "Rejecting…" : "Approving…"}
                </span>
              ) : isReject ? (
                "Confirm reject"
              ) : (
                "Confirm approve"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

