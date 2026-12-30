"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";
import { getDepartments } from "@/api/hris";
import {
  approveEmployeeChangeRequest,
  getEmployeeChangeRequests,
  rejectEmployeeChangeRequest,
  type EmployeeChangeRequest,
} from "@/api/employee";

const PAGE_SIZE = 20;

const CHANGE_TYPE_LABELS: Record<string, string> = {
  BILLING_DATA: "HRM / ONB billing data",
  BILLING_VISA_DATA: "LEP / RVP billing data",
  CANDIDATE_LE_HISTORY: "Candidate LEP data",
  REJOIN_ADD: "New rejoin record",
  REJOIN_UPDATE: "Rejoin record edit",
  INTERNAL_TRANSFER_ADD: "New internal transfer",
  INTERNAL_TRANSFER_UPDATE: "Internal transfer edit",
  HEALTH_CHECK_HISTORY_ADD: "New health check history",
  HEALTH_CHECK_HISTORY_UPDATE: "Health check history edit",
};

const FIELD_LABELS: Record<string, string> = {
  fullName: "Full Name",
  employeeNo: "Employee No",
  nicOrPassport: "NIC / Passport",
  isExpat: "Expatriate Employee",
  divisionCode: "Division Code",
  subdivisionCode: "Subdivision Code",
  commencementDate: "Commencement Date",
  joiningDate: "Joining Date",
  groupDateOfJoin: "Group Date of Join",
  activeCarder: "Active Employee",
  dateOfInactive: "Date of Inactive",
  healthCheckPassedDate: "Health Check Passed Date",
  rejoinDate: "Rejoin Date",
  previousInactiveDate: "Previous Inactive Date",
  previousSubdivisionCode: "Previous Subdivision",
  previousDesignationId: "Previous Designation",
  remarks: "Remarks",
  transferDate: "Transfer Date",
  fromSubdivisionCode: "From Subdivision",
  toSubdivisionCode: "To Subdivision",
  fromDesignationId: "From Designation",
  toDesignationId: "To Designation",
  healthCheckAppointment: "Appointment Date",
  healthCheckAppointmentTime: "Appointment Time",
  healthCheckResultStatus: "Result Status",
};

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
};

const APPROVER_LABELS: Record<string, string> = {
  [Role.PAYROLL_HEAD]: "Payroll Head",
  [Role.VISA_TEAM_HEAD]: "Visa Team Head",
};

const ENUM_VALUE_LABELS: Record<string, string> = {
  FIRST_ISSUANCE: "First Issuance",
  REAPPLY: "Reapply",
  EXTENSION: "Extension",
};

const formatDateTime = (v: string) => new Date(v).toLocaleString();

// User names can already carry the role, e.g. "VISA TEAM HEAD - Name (Visa Team Head)".
function reviewerName(request: EmployeeChangeRequest, approverLabel: string) {
  const name = request.reviewedBy?.name;
  if (!name) return approverLabel;
  return name.toLowerCase().includes(approverLabel.toLowerCase()) ? name : `${name} (${approverLabel})`;
}

// Stored dates and submitted date strings compare and display as the same plain day.
function normalize(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return value;
}

function formatValue(field: string, value: unknown, designations: Map<string, string>) {
  const normalized = normalize(value);
  if (normalized === null) return "—";
  if (typeof normalized === "boolean") return normalized ? "Yes" : "No";
  const text = ENUM_VALUE_LABELS[String(normalized)] ?? String(normalized);
  return field.endsWith("DesignationId") ? (designations.get(text) ?? text) : text;
}

type DisplayChange = { label: string; before: unknown; after: unknown };

function getChangedFields(request: EmployeeChangeRequest) {
  const previous = request.previousValues ?? {};
  const fields = [...new Set([...Object.keys(previous), ...Object.keys(request.payload)])];
  return fields.filter((f) => normalize(previous[f]) !== normalize(request.payload[f]));
}

type ChangeRow = { key: string; label: string; before: string; after: string };

function getChangeRows(request: EmployeeChangeRequest, designations: Map<string, string>): ChangeRow[] {
  const display = (request.previousValues as { changes?: DisplayChange[] } | null)?.changes;
  if (display) {
    return display.map((c, i) => ({
      key: String(i),
      label: c.label,
      before: formatValue("", c.before, designations),
      after: formatValue("", c.after, designations),
    }));
  }
  return getChangedFields(request).map((field) => ({
    key: field,
    label: FIELD_LABELS[field] ?? field,
    before: formatValue(field, request.previousValues?.[field], designations),
    after: formatValue(field, request.payload[field], designations),
  }));
}

export default function EmployeeChangeRequestsPage({
  employeeBasePath,
  candidateBasePath,
}: {
  employeeBasePath: string;
  /** Where a candidate's name links to. Omitted where the viewer has no candidate pages. */
  candidateBasePath?: string;
}) {
  const role = useAuthStore((s) => s.auth?.user?.role);
  const isHead = role === Role.PAYROLL_HEAD || role === Role.VISA_TEAM_HEAD;
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [requests, setRequests] = useState<EmployeeChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [designations, setDesignations] = useState<Map<string, string>>(new Map());
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<EmployeeChangeRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getEmployeeChangeRequests({
        status: tab === "pending" ? "PENDING" : "REVIEWED",
        page,
        limit: PAGE_SIZE,
      });
      setRequests(res.data);
      setTotalPages(res.pagination.totalPages || 1);
    } catch (e) {
      toast.error((e as Error)?.message || "Failed to load change requests");
    } finally {
      setLoading(false);
    }
  }, [tab, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    getDepartments()
      .then((res) => {
        const map = new Map<string, string>();
        for (const dept of res?.data ?? []) {
          for (const d of dept.designations ?? []) map.set(d.id, d.title);
        }
        setDesignations(map);
      })
      .catch(() => {});
  }, []);

  const handleApprove = async (request: EmployeeChangeRequest) => {
    setApprovingId(request.id);
    try {
      const res = await approveEmployeeChangeRequest(request.id);
      toast.success(res.message);
      await load();
    } catch (e) {
      toast.error((e as Error)?.message || "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async () => {
    if (!rejecting || !rejectReason.trim()) return;
    setRejectSubmitting(true);
    try {
      const res = await rejectEmployeeChangeRequest(rejecting.id, rejectReason.trim());
      toast.success(res.message);
      setRejecting(null);
      await load();
    } catch (e) {
      toast.error((e as Error)?.message || "Failed to reject");
    } finally {
      setRejectSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-10">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Employee Change Requests</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {isHead
            ? "Analyst edits routed to you wait here. Approving a request applies the change straight away."
            : "Track the edits you submitted for approval."}
        </p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as "pending" | "history");
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading...
        </div>
      ) : requests.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {tab === "pending" ? "No requests waiting for approval" : "No reviewed requests yet"}
        </p>
      ) : (
        <div className="space-y-4">
          {requests.map((request) => {
            const rows = getChangeRows(request, designations);
            const subject = request.employee ?? request.candidate;
            const subjectName = request.employee
              ? `${request.employee.fullName ?? "Employee"}${request.employee.employeeNo ? ` (${request.employee.employeeNo})` : ""}`
              : `${request.candidate?.fullName ?? "Candidate"} (Candidate)`;
            const subjectBasePath = request.employee ? employeeBasePath : candidateBasePath;
            const approverLabel = APPROVER_LABELS[request.approverRole] ?? request.approverRole;
            return (
              <div key={request.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    {subject && subjectBasePath ? (
                      <Link
                        href={`${subjectBasePath}/${subject.id}`}
                        className="text-sm font-semibold text-slate-900 hover:underline"
                      >
                        {subjectName}
                      </Link>
                    ) : (
                      <p className="text-sm font-semibold text-slate-900">{subjectName}</p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500">
                      {CHANGE_TYPE_LABELS[request.changeType] ?? request.changeType}
                      {" · "}
                      Requested by {request.requestedBy?.name ?? "—"} on {formatDateTime(request.createdAt)}
                    </p>
                  </div>
                  <Badge className={`border-0 ${STATUS_STYLES[request.status]}`}>{request.status}</Badge>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-2 pr-4 font-semibold">Field</th>
                        <th className="py-2 pr-4 font-semibold">Before request</th>
                        <th className="py-2 font-semibold">Requested</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.key} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 pr-4 text-slate-600">{row.label}</td>
                          <td className="py-2 pr-4 text-slate-500">{row.before}</td>
                          <td className="py-2 font-medium text-slate-900">{row.after}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {request.status === "PENDING" ? (
                  <p className="mt-3 text-sm text-amber-800">
                    Pending with <span className="font-semibold">{approverLabel}</span>
                  </p>
                ) : (
                  <div className="mt-3 text-sm">
                    <p className={request.status === "APPROVED" ? "text-green-800" : "text-red-800"}>
                      {request.status === "APPROVED" ? "Approved" : "Rejected"} by{" "}
                      <span className="font-semibold">{reviewerName(request, approverLabel)}</span>
                      {request.reviewedAt ? ` on ${formatDateTime(request.reviewedAt)}` : ""}
                    </p>
                    {request.reviewComment && (
                      <p className="mt-1 text-slate-600">Reason: {request.reviewComment}</p>
                    )}
                  </div>
                )}

                {isHead && request.status === "PENDING" && (
                  <div className="mt-4 flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={approvingId === request.id}
                      onClick={() => {
                        setRejectReason("");
                        setRejecting(request);
                      }}
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      className="gap-1.5"
                      disabled={approvingId === request.id}
                      onClick={() => handleApprove(request)}
                    >
                      {approvingId === request.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm text-slate-500">
            Page {page} of {totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      <Dialog open={!!rejecting} onOpenChange={(open) => !open && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject change request</DialogTitle>
            <DialogDescription>
              The change won&apos;t be applied. The analyst will see your reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
            placeholder="Reason for rejection"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)} disabled={rejectSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleReject} disabled={rejectSubmitting || !rejectReason.trim()} className="gap-2">
              {rejectSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
