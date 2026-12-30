"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  FileText,
  Loader2,
  Download,
  Eye,
  Plus,
  Clock,
  CheckCircle2,
  UserCheck,
  ClipboardList,
  ThumbsUp,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getActiveLetterTypes,
  getMyOfficialLetterRequests,
  raiseOfficialLetterRequest,
  acknowledgeOfficialLetterRequest,
  OfficialLetterRequest,
  OfficialLetterType,
  OfficialLetterStatus,
} from "@/api/employee/officialLetter";
import { CancelLetterButton, CancellationPendingBadge } from "@/components/modules/shared/OfficialLetterCancel";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchFileBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) throw new Error(`Failed to fetch file: ${response.statusText}`);
  return response.blob();
}

function StatusBadge({ status }: { status: OfficialLetterStatus }) {
  switch (status) {
    case "COMPLETED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          Ready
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
          Being Prepared
        </span>
      );
    case "PENDING_HRBP_APPROVAL":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">
          <UserCheck className="h-3 w-3" />
          Under Review
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
          <Clock className="h-3 w-3" />
          Pending Approval
        </span>
      );
  }
}

function statusDescription(status: OfficialLetterStatus): string {
  switch (status) {
    case "PENDING_ER_APPROVAL":
    case "PENDING":
      return "Awaiting Division ER approval";
    case "PENDING_HRBP_APPROVAL":
      return "Approved by Division ER — awaiting HRBP review";
    case "PENDING_GENERATION":
      return "Fully approved — HR Ops is preparing your letter";
    case "COMPLETED":
      return "Your letter is ready for download";
    case "REJECTED":
      return "Rejected. You can raise a new request";
    case "CANCELLED":
      return "Cancelled. You can raise a new request";
    default:
      return status;
  }
}

// Only these letter types can be self-requested by employees
const EMPLOYEE_ALLOWED_LETTER_CODES = [
  "EMP-CONF",
  "SERVICE-LETTER",
  "SAL-INC-CONF"
];

export default function OfficialLettersPage() {
  const [requests, setRequests] = useState<OfficialLetterRequest[]>([]);
  const [letterTypes, setLetterTypes] = useState<OfficialLetterType[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  const [selectedTypeId, setSelectedTypeId] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    Promise.all([
      getActiveLetterTypes().catch(() => ({ success: false, data: [] })),
      getMyOfficialLetterRequests().catch(() => ({ success: false, data: [] })),
    ])
      .then(([typesRes, requestsRes]) => {
        setLetterTypes(
          (typesRes.data ?? []).filter((t) =>
            EMPLOYEE_ALLOWED_LETTER_CODES.includes(t.code),
          ),
        );
        setRequests(requestsRes.data ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedTypeId) {
      toast.error("Please select a letter type");
      return;
    }
    setSubmitting(true);
    try {
      const res = await raiseOfficialLetterRequest({ letterTypeId: selectedTypeId, reason });
      toast.success("Request submitted — Division ER has been notified");
      setRequests((prev) => [res.data, ...prev]);
      setSelectedTypeId("");
      setReason("");
    } catch {
      toast.error("Failed to raise request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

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

  const handleAcknowledge = async (req: OfficialLetterRequest) => {
    setAcknowledgingId(req.id);
    try {
      const res = await acknowledgeOfficialLetterRequest(req.id);
      toast.success("Letter acknowledged — Division Head and HRBP have been notified");
      setRequests((prev) => prev.map((r) => (r.id === req.id ? res.data : r)));
    } catch {
      toast.error("Failed to acknowledge letter");
    } finally {
      setAcknowledgingId(null);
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
      let downloadName = req.fileName || "official-letter";
      if (req.employee?.fullName) {
        const cleanName = req.employee.fullName.replace(/\s+/g, "_");
        downloadName = `${req.letterType.code}_${cleanName}`;
      }

      // Ensure correct extension based on blob type
      if (blob.type === "application/pdf") {
        if (!downloadName.toLowerCase().endsWith(".pdf")) {
          if (downloadName.toLowerCase().endsWith(".docx")) {
            downloadName = downloadName.slice(0, -5);
          }
          downloadName += ".pdf";
        }
      } else if (blob.type.includes("word") || blob.type.includes("officedocument")) {
        if (!downloadName.toLowerCase().endsWith(".docx")) {
          downloadName += ".docx";
        }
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

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Official Letters</h1>

      {/* Request Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Request a Letter
          </CardTitle>
          <p className="text-sm text-slate-500">
            Submit a request and it will go through Division ER and HRBP approval before HR Ops prepares your letter.
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-6">
              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
              <span className="text-sm text-slate-500">Loading…</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="letterType">Letter Type</Label>
                <select
                  id="letterType"
                  value={selectedTypeId}
                  onChange={(e) => setSelectedTypeId(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  required
                >
                  <option value="">Select a letter type…</option>
                  {letterTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reason">Reason (optional)</Label>
                <textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  placeholder="Add any additional context or purpose for this letter…"
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 resize-none"
                />
              </div>
              <Button
                type="submit"
                disabled={submitting || !selectedTypeId}
                className="bg-gray-900 hover:bg-gray-800 text-white"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4 mr-1" />
                )}
                {submitting ? "Submitting…" : "Submit Request"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* My Requests */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            My Requests
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-8">
              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
              <span className="text-sm text-slate-500">Loading requests…</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="py-10 text-center">
              <FileText className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No requests yet. Submit one above.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-slate-900">{req.letterType.name}</p>
                      <StatusBadge status={req.status} />
                      <CancellationPendingBadge req={req} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{statusDescription(req.status)}</p>
                    {req.reason && (
                      <p className="text-sm text-slate-500 mt-1 italic">{req.reason}</p>
                    )}
                    <div className="mt-2">
                      <CancelLetterButton
                        req={req}
                        onDone={(updated) =>
                          updated && setRequests((prev) => prev.map((r) => (r.id === req.id ? { ...r, ...updated } : r)))
                        }
                      />
                    </div>
                    {req.status === "REJECTED" && req.rejectionReason && (
                      <p className="text-sm text-rose-600 mt-1">Reason: {req.rejectionReason}</p>
                    )}
                    <p className="text-xs text-slate-400 mt-1">
                      Requested on {new Date(req.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                    </p>
                    {req.status === "COMPLETED" && req.fileKey && (
                      <div className="flex flex-col gap-2 mt-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleView(req)}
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
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownload(req)}
                            disabled={downloadingId === req.id}
                            className="border-blue-300 text-blue-700 hover:bg-blue-50"
                          >
                            {downloadingId === req.id ? (
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                            ) : (
                              <Download className="h-4 w-4 mr-1" />
                            )}
                            Download
                          </Button>
                          {!req.isAcknowledged && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleAcknowledge(req)}
                              disabled={acknowledgingId === req.id}
                              className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                            >
                              {acknowledgingId === req.id ? (
                                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                              ) : (
                                <ThumbsUp className="h-4 w-4 mr-1" />
                              )}
                              Acknowledge
                            </Button>
                          )}
                        </div>
                        {req.isAcknowledged && (
                          <p className="text-xs text-emerald-600 flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Acknowledged{req.acknowledgedAt ? ` on ${new Date(req.acknowledgedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}` : ""}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
