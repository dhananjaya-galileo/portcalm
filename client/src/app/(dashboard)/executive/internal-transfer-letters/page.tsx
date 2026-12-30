"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { FileText, Loader2, User, Eye, Check, X, CheckCircle2, XCircle, History, Upload, FileSignature } from "lucide-react";
import toast from "react-hot-toast";
import {
  getPendingLetterFinalApproval,
  getFinalApprovalHistory,
  approveInternalTransferLetter,
  rejectInternalTransferLetter,
  TransferRequest,
} from "@/api/transfer";
import { listUserDocuments, getUserDocumentViewUrl } from "@/api/user-documents";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchFileBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) throw new Error(`Failed to fetch file: ${response.statusText}`);
  return response.blob();
}

function RequestCard({
  req,
  viewingId,
  onView,
  onDecided,
}: {
  req: TransferRequest;
  viewingId: string | null;
  onView: (req: TransferRequest) => void;
  onDecided: () => void;
}) {
  const [approving, setApproving] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState("");

  const [signOpen, setSignOpen] = useState(false);
  const [fetchingSignature, setFetchingSignature] = useState(false);
  const [savedSignatureUrl, setSavedSignatureUrl] = useState<string | null>(null);
  const [useSavedSignature, setUseSavedSignature] = useState(false);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);

  const openSignModal = async () => {
    setSignOpen(true);
    setFetchingSignature(true);
    try {
      const res = await listUserDocuments();
      const signDoc = res?.data?.find(
        (d: any) => d.documentType === "USER_SIGN" || d.fileKey?.toLowerCase().includes("sign"),
      );
      if (signDoc) {
        const url = await getUserDocumentViewUrl(signDoc.id);
        if (url) {
          setSavedSignatureUrl(url);
          setUseSavedSignature(true);
        }
      }
    } catch {
      // No saved signature — user can still upload one below.
    } finally {
      setFetchingSignature(false);
    }
  };

  const handleApprove = async () => {
    if (!useSavedSignature && !signatureFile) {
      toast.error("Please provide a signature");
      return;
    }
    setApproving(true);
    try {
      await approveInternalTransferLetter(req.id, useSavedSignature ? undefined : signatureFile || undefined);
      toast.success("Letter approved, signed, and saved to employee documents");
      setSignOpen(false);
      setSignatureFile(null);
      onDecided();
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to approve letter");
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (!comment.trim()) {
      toast.error("A comment is required to reject");
      return;
    }
    setRejecting(true);
    try {
      await rejectInternalTransferLetter(req.id, comment);
      toast.success("Transfer rejected");
      setRejectOpen(false);
      onDecided();
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to reject letter");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-slate-900">Internal Transfer Letter</p>
          <div className="flex items-center gap-1 mt-1 text-sm text-slate-500">
            <User className="h-3.5 w-3.5" />
            <span>{req.employee.fullName}</span>
            {req.employee.employeeNo && (
              <span className="text-slate-400">· {req.employee.employeeNo}</span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {req.fromSubdivisionCode} → {req.toSubdivisionCode}
          </p>

          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <Button variant="outline" size="sm" onClick={() => onView(req)} disabled={viewingId === req.id}>
              {viewingId === req.id ? (
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
              ) : (
                <Eye className="h-4 w-4 mr-1" />
              )}
              View Draft
            </Button>
            <Button
              size="sm"
              onClick={openSignModal}
              disabled={approving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {approving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
              Approve & Sign
            </Button>
            <Button variant="outline" size="sm" onClick={() => setRejectOpen(true)} disabled={rejecting}>
              <X className="h-4 w-4 mr-1" />
              Reject
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Internal Transfer Letter</DialogTitle>
            <DialogDescription>
              Rejecting will end this transfer request for{" "}
              <span className="font-medium text-slate-900">{req.employee.fullName}</span>. Please
              provide a reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Reason for rejection"
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleReject}
              disabled={rejecting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {rejecting && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={signOpen} onOpenChange={(open) => { setSignOpen(open); if (!open) setSignatureFile(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSignature className="h-5 w-5" />
              Sign Internal Transfer Letter
            </DialogTitle>
            <DialogDescription>
              Approve the transfer letter for{" "}
              <span className="font-medium text-slate-900">{req.employee.fullName}</span>. Your
              signature will be stamped on the document.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Your Signature</p>

            {fetchingSignature ? (
              <div className="flex items-center gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                <span className="text-xs text-slate-500">Fetching profile signature...</span>
              </div>
            ) : useSavedSignature && savedSignatureUrl ? (
              <div className="flex items-center gap-4 p-4 rounded-lg bg-emerald-50 border border-emerald-100">
                <div className="h-14 w-28 bg-white rounded-lg border border-emerald-100 flex items-center justify-center p-2 overflow-hidden">
                  <img
                    src={savedSignatureUrl}
                    alt="Profile Signature"
                    className="max-h-full max-w-full object-contain mix-blend-multiply"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <span className="text-sm text-emerald-800 font-medium">Signature from Profile will be used</span>
              </div>
            ) : (
              <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-700">
                No signature found in your profile. Please upload one below or in your profile settings.
              </div>
            )}

            <div
              className="border-2 border-dashed border-slate-200 rounded-lg p-4 flex flex-col items-center gap-3 hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors cursor-pointer"
              onClick={() => document.getElementById(`itl-sig-input-${req.id}`)?.click()}
            >
              <input
                type="file"
                id={`itl-sig-input-${req.id}`}
                className="hidden"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setSignatureFile(file);
                  if (file) setUseSavedSignature(false);
                }}
              />
              <button
                type="button"
                className="inline-flex items-center gap-2 px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Upload className="h-4 w-4" />
                {signatureFile ? "Change Signature" : "Upload signature"}
              </button>
              {signatureFile && (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="truncate max-w-[200px]">{signatureFile.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSignatureFile(null);
                    }}
                    className="p-1 hover:bg-red-50 rounded text-red-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSignOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleApprove}
              disabled={approving || (!useSavedSignature && !signatureFile)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {approving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
              Approve & Sign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HistoryCard({
  req,
  viewingId,
  onView,
}: {
  req: TransferRequest;
  viewingId: string | null;
  onView: (req: TransferRequest) => void;
}) {
  const isApproved = !!req.letterApprovedAt;
  const decision = req.transactions?.[0];

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-medium text-slate-900">Internal Transfer Letter</p>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                isApproved ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
              }`}
            >
              {isApproved ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
              {isApproved ? "Approved" : "Rejected"}
            </span>
          </div>
          <div className="flex items-center gap-1 mt-1 text-sm text-slate-500">
            <User className="h-3.5 w-3.5" />
            <span>{req.employee.fullName}</span>
            {req.employee.employeeNo && (
              <span className="text-slate-400">· {req.employee.employeeNo}</span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {req.fromSubdivisionCode} → {req.toSubdivisionCode}
          </p>
          {decision && (
            <p className="text-xs text-slate-500 mt-1">
              {isApproved ? "Approved" : "Rejected"} by{" "}
              <span className="font-medium text-slate-700">{decision.actorName ?? "—"}</span> on{" "}
              {new Date(decision.actedAt).toLocaleString()}
              {decision.comment && <span className="text-slate-400"> · &ldquo;{decision.comment}&rdquo;</span>}
            </p>
          )}

          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <Button variant="outline" size="sm" onClick={() => onView(req)} disabled={viewingId === req.id}>
              {viewingId === req.id ? (
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
              ) : (
                <Eye className="h-4 w-4 mr-1" />
              )}
              View Letter
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

type ActiveTab = "pending" | "history";

export default function ExecutiveInternalTransferLettersPage() {
  const [pending, setPending] = useState<TransferRequest[]>([]);
  const [history, setHistory] = useState<TransferRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("pending");
  const [viewingId, setViewingId] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      getPendingLetterFinalApproval().catch(() => ({ data: [] })),
      getFinalApprovalHistory().catch(() => ({ data: [] })),
    ])
      .then(([pendingRes, historyRes]) => {
        setPending(pendingRes.data ?? []);
        setHistory(historyRes.data ?? []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleView = async (req: TransferRequest) => {
    setViewingId(req.id);
    try {
      const blob = await fetchFileBlob(`/transfer/final-approval/${req.id}/view`);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("Failed to view letter draft");
    } finally {
      setViewingId(null);
    }
  };

  const displayed = activeTab === "pending" ? pending : history;

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Internal Transfer Letters</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review and give final approval on Internal Transfer Letters. Approving stamps your saved
          signature and saves the letter to the employee&apos;s documents.
        </p>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("pending")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
            activeTab === "pending"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Awaiting Your Approval
          {pending.length > 0 && (
            <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
              {pending.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
            activeTab === "history"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          <History className="h-3.5 w-3.5" />
          History
          {history.length > 0 && <span className="ml-1 text-xs text-slate-400">({history.length})</span>}
        </button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {activeTab === "pending" ? "Awaiting Your Approval" : "Approval History"}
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
                {activeTab === "pending"
                  ? "No Internal Transfer Letters are awaiting your approval."
                  : "No Internal Transfer Letters have been approved or rejected yet."}
              </p>
            </div>
          ) : activeTab === "pending" ? (
            <div className="space-y-4">
              {pending.map((req) => (
                <RequestCard key={req.id} req={req} viewingId={viewingId} onView={handleView} onDecided={loadData} />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {history.map((req) => (
                <HistoryCard key={req.id} req={req} viewingId={viewingId} onView={handleView} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
