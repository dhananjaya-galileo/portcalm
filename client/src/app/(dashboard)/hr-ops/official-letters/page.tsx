"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Loader2,
  User,
  CheckCircle2,
  Clock,
  ClipboardList,
  Eye,
  UserCheck,
  Wand2,
  X,
  Download,
  XCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";
import {
  getPendingGenerationRequests,
  getAllOfficialLetterRequests,
  generateOfficialLetterFromTemplate,
  rejectOfficialLetter,
} from "@/api/hr-ops/officialLetter";
import { RejectReasonDialog } from "@/components/modules/shared/RejectReasonDialog";
import { OfficialLetterRequest, OfficialLetterStatus } from "@/api/employee/officialLetter";
import { CancelLetterButton, CancellationPendingBadge, CancelledInfo } from "@/components/modules/shared/OfficialLetterCancel";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchFileBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) throw new Error(`Failed to fetch file: ${response.statusText}`);
  return response.blob();
}

type ActiveTab = "requested" | "all";

const APPROVER_ROLE_LABELS: Record<string, string> = {
  SENIOR_MANAGER_HR: "Sr. Manager HR",
  GM: "GM",
  CEO: "CEO",
  COO: "COO",
  DIVISION_ER: "Division ER",
  DIVISION_HEAD: "Division Head",
  HRBP: "HRBP",
  HRBP_HEAD: "HRBP Head",
  EXECUTIVE: "Executive",
};

function StatusBadge({
  status,
  approverRole,
}: {
  status: OfficialLetterStatus;
  approverRole?: string | null;
}) {
  switch (status) {
    case "COMPLETED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    case "CANCELLED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          <XCircle className="h-3 w-3" />
          Cancelled
        </span>
      );
    case "REJECTED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
          <XCircle className="h-3 w-3" />
          Rejected
        </span>
      );
    case "PENDING_GENERATION":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
          <ClipboardList className="h-3 w-3" />
          Awaiting Generation
        </span>
      );
    case "PENDING_HRBP_APPROVAL":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">
          <UserCheck className="h-3 w-3" />
          Awaiting HRBP
        </span>
      );
    case "PENDING_APPROVAL": {
      const roleLabel = approverRole
        ? (APPROVER_ROLE_LABELS[approverRole] ?? approverRole)
        : null;
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
          <Clock className="h-3 w-3" />
          {roleLabel ? `Pending ${roleLabel} Approval` : "Pending Approval"}
        </span>
      );
    }
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
          <Clock className="h-3 w-3" />
          Pending Approval
        </span>
      );
  }
}

const TEMPLATE_CODES = new Set([
  "SERVICE-LETTER",
  "TERM",
  "PROB-CONF",
  "SAL-INC",
  "SAL-INC-CONF",
  "PROB-SAL-INC",
  "PERF-PROMO",
  "ALLOW-CONF-HS",
  "ALLOW-CONF",
  "EMP-CONF",
  "CESSATION",
  "DESIG-REV",
  "ALLOW-DISC",
  "PROMO-LETTER",
]);

function GenerateCard({
  request,
  onGenerated,
}: {
  request: OfficialLetterRequest;
  onGenerated: () => void;
}) {
  const [generating, setGenerating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const hasTemplate = TEMPLATE_CODES.has(request.letterType.code);

  const handleGenerate = async () => {
    setConfirmOpen(false);
    setGenerating(true);
    try {
      await generateOfficialLetterFromTemplate(request.id);
      toast.success("Letter generated — employee has been notified");
      onGenerated();
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to generate letter");
    } finally {
      setGenerating(false);
    }
  };

  const handleReject = async (reason: string) => {
    setRejecting(true);
    try {
      await rejectOfficialLetter(request.id, reason);
      toast.success("Request rejected — the initiator has been notified");
      setRejectOpen(false);
      onGenerated();
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to reject request");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <>
      <div className="mt-3 border-t border-slate-200 pt-3 flex items-center gap-2 flex-wrap">
        {hasTemplate ? (
          <Button
            size="sm"
            onClick={() => setConfirmOpen(true)}
            disabled={generating}
            className="bg-blue-700 hover:bg-blue-800 text-white"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4 mr-1" />
            )}
            {generating ? "Generating…" : "Generate Letter"}
          </Button>
        ) : (
          <p className="text-xs text-slate-400">No template available for this letter type.</p>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={() => setRejectOpen(true)}
          disabled={generating}
          className="border-rose-200 text-rose-700 hover:bg-rose-50"
        >
          <XCircle className="h-4 w-4 mr-1" />
          Reject
        </Button>
      </div>

      <RejectReasonDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        submitting={rejecting}
        title="Reject Request"
        subjectLabel={`${request.letterType.name} for ${(request as any).employee?.fullName ?? "the employee"}. No letter will be generated. The person who raised it is told your reason and can raise a new request.`}
        onSubmit={handleReject}
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Letter</DialogTitle>
            <DialogDescription>
              Generate the{" "}
              <span className="font-medium text-slate-900">{request.letterType.name}</span> for{" "}
              <span className="font-medium text-slate-900">
                {(request as any).employee?.fullName}
              </span>{" "}
              using the system template? Employee details will be filled in automatically and the
              employee will be notified.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              <X className="h-4 w-4 mr-1" />
              Cancel
            </Button>
            <Button onClick={handleGenerate} className="bg-blue-700 hover:bg-blue-800 text-white">
              <Wand2 className="h-4 w-4 mr-1" />
              Generate & Notify Employee
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RequestCard({
  req,
  viewingId,
  downloadingId,
  onView,
  onDownload,
  onGenerated,
}: {
  req: OfficialLetterRequest;
  viewingId: string | null;
  downloadingId: string | null;
  onView: (req: OfficialLetterRequest) => void;
  onDownload: (req: OfficialLetterRequest) => void;
  onGenerated: () => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-medium text-slate-900">{req.letterType.name}</p>
            <StatusBadge status={req.status} approverRole={req.letterType.approverRole} />
            <CancellationPendingBadge req={req} />
            {req.initiatedByRole && (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Raised by {req.initiatedByRole.replace(/_/g, " ")}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 mt-1 text-sm text-slate-500">
            <User className="h-3.5 w-3.5" />
            <span>{(req as any).employee?.fullName ?? "—"}</span>
            {(req as any).employee?.employeeNo && (
              <span className="text-slate-400">· {(req as any).employee.employeeNo}</span>
            )}
          </div>
          {req.reason && (
            <p className="text-sm text-slate-500 mt-1 italic">{req.reason}</p>
          )}
          <div className="flex flex-wrap gap-x-4 mt-1">
            <p className="text-xs text-slate-400">
              Requested{" "}
              {new Date(req.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })} ·{" "}
              {new Date(req.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
            </p>
            {req.erApprovedAt && (
              <p className="text-xs text-slate-400">
                ER approved{" "}
                {new Date(req.erApprovedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
              </p>
            )}
            {req.hrbpApprovedAt && (
              <p className="text-xs text-slate-400">
                HRBP approved{" "}
                {new Date(req.hrbpApprovedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                {req.hrbpApprovedByName ? ` by ${req.hrbpApprovedByName}` : ""}
              </p>
            )}
<CancelledInfo req={req} />
            {req.status === "REJECTED" && (
              <p className="text-xs text-rose-600">
                Rejected
                {req.rejectedAt
                  ? ` ${new Date(req.rejectedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}`
                  : ""}
                {req.rejectedByRole ? ` by ${req.rejectedByRole.replace(/_/g, " ")}` : ""}
                {req.rejectionReason ? `: ${req.rejectionReason}` : ""}
              </p>
            )}
            {req.status === "COMPLETED" && req.uploadedAt && (
              <p className="text-xs text-emerald-600">
                Generated{" "}
                {new Date(req.uploadedAt).toLocaleDateString(undefined, { dateStyle: "medium" })} ·{" "}
                {new Date(req.uploadedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                {req.uploadedByName ? ` by ${req.uploadedByName}` : ""}
                {(req as any).isAcknowledged ? " · Acknowledged" : ""}
              </p>
            )}
          </div>

          {req.fileKey && (
            <div className="flex items-center gap-2 mt-3 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onView(req)}
                disabled={viewingId === req.id}
              >
                {viewingId === req.id ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Eye className="h-4 w-4 mr-1" />
                )}
                View
              </Button>
              <Button
                size="sm"
                onClick={() => onDownload(req)}
                disabled={downloadingId === req.id}
                className="bg-blue-700 hover:bg-blue-800 text-white"
              >
                {downloadingId === req.id ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-1" />
                )}
                Download
              </Button>
            </div>
          )}
        </div>
      </div>

      {req.status === "PENDING_GENERATION" && req.cancelWithdrawStatus !== "PENDING_APPROVAL" && (
        <GenerateCard request={req} onGenerated={onGenerated} />
      )}
    </div>
  );
}

export default function HrOpsOfficialLettersPage() {
  const [pendingRequests, setPendingRequests] = useState<OfficialLetterRequest[]>([]);
  const [allRequests, setAllRequests] = useState<OfficialLetterRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("requested");
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      getPendingGenerationRequests().catch(() => ({ data: [] })),
      getAllOfficialLetterRequests().catch(() => ({ data: [] })),
    ])
      .then(([pendingRes, allRes]) => {
        setPendingRequests((pendingRes as any).data ?? []);
        setAllRequests((allRes as any).data ?? []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleView = async (req: OfficialLetterRequest) => {
    if (!req.fileKey) return;
    setViewingId(req.id);
    try {
      const blob = await fetchFileBlob(`/file/view?key=${encodeURIComponent(req.fileKey)}`);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("Failed to view letter");
    } finally {
      setViewingId(null);
    }
  };

  const handleDownload = async (req: OfficialLetterRequest) => {
    if (!req.fileKey) return;
    setDownloadingId(req.id);
    try {
      const blob = await fetchFileBlob(`/file/download?key=${encodeURIComponent(req.fileKey)}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      let extension = ".pdf";
      if (req.fileName && req.fileName.includes(".")) {
        extension = req.fileName.substring(req.fileName.lastIndexOf("."));
      }
      const letterTypeName = req.letterType?.name || "Official Letter";
      const employeeName = (req as any).employee?.fullName || "Employee";
      
      let rawName = `${letterTypeName} ${employeeName}`;
      // Sanitize filename to prevent invalid characters
      rawName = rawName.replace(/[\\/:*?"<>|]/g, "-");
      let downloadName = `${rawName}${extension}`;

      if (blob.type === "application/pdf" && downloadName.toLowerCase().endsWith(".docx")) {
        downloadName = downloadName.slice(0, -5) + ".pdf";
      }
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast.success("Download started");
    } catch {
      toast.error("Failed to download letter");
    } finally {
      setDownloadingId(null);
    }
  };

  const displayed = activeTab === "requested" ? pendingRequests : allRequests;

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Official Letters</h1>
        <p className="text-sm text-slate-500 mt-1">
          Generate letters for approved requests and manage all official letter history.
        </p>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("requested")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
            activeTab === "requested"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
        >
          Awaiting Generation
          {pendingRequests.length > 0 && (
            <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
              {pendingRequests.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("all")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
            activeTab === "all"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
        >
          All Letters
          {allRequests.length > 0 && (
            <span className="ml-1.5 text-xs text-slate-400">({allRequests.length})</span>
          )}
        </button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {activeTab === "requested" ? "Awaiting Generation" : "All Official Letter Requests"}
            {displayed.length > 0 && (
              <span className="ml-auto text-sm font-normal text-slate-500">
                {displayed.length} request{displayed.length !== 1 ? "s" : ""}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-10">
              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
              <span className="text-sm text-slate-500">Loading…</span>
            </div>
          ) : displayed.length === 0 ? (
            <div className="py-10 text-center">
              <FileText className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-500">
                {activeTab === "requested"
                  ? "No letters awaiting generation."
                  : "No letter requests found."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayed.map((req) => (
                <RequestCard
                  key={req.id}
                  req={req}
                  viewingId={viewingId}
                  downloadingId={downloadingId}
                  onView={handleView}
                  onDownload={handleDownload}
                  onGenerated={loadData}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
