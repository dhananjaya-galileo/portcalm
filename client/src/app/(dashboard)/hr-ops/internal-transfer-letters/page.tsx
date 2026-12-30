"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { FileText, Loader2, User, Eye, Wand2, X, Clock, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  getPendingLetterGeneration,
  getAllInternalTransferLetters,
  generateInternalTransferLetter,
  TransferRequest,
  TRANSFER_STAGE_LABELS,
} from "@/api/transfer";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchFileBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) throw new Error(`Failed to fetch file: ${response.statusText}`);
  return response.blob();
}

type ActiveTab = "pending" | "all";

function StageBadge({ stage }: { stage?: string }) {
  const isReady = stage === "AWAITING_LETTER_GENERATION";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        isReady ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"
      }`}
    >
      {isReady ? <Clock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
      {stage ? (TRANSFER_STAGE_LABELS[stage as keyof typeof TRANSFER_STAGE_LABELS] ?? stage) : "—"}
    </span>
  );
}

function GenerateAction({ request, onGenerated }: { request: TransferRequest; onGenerated: () => void }) {
  const [generating, setGenerating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleGenerate = async () => {
    setConfirmOpen(false);
    setGenerating(true);
    try {
      await generateInternalTransferLetter(request.id);
      toast.success("Letter generated and sent for final approval");
      onGenerated();
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to generate letter");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <Button
        size="sm"
        onClick={() => setConfirmOpen(true)}
        disabled={generating}
        className="bg-blue-700 hover:bg-blue-800 text-white"
      >
        {generating ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Wand2 className="h-4 w-4 mr-1" />}
        {generating ? "Generating…" : "Generate Letter"}
      </Button>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Internal Transfer Letter</DialogTitle>
            <DialogDescription>
              Generate the Internal Transfer Letter for{" "}
              <span className="font-medium text-slate-900">{request.employee.fullName}</span> using
              the system template? It will then be sent to the configured approver for final
              approval and signature.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              <X className="h-4 w-4 mr-1" />
              Cancel
            </Button>
            <Button onClick={handleGenerate} className="bg-blue-700 hover:bg-blue-800 text-white">
              <Wand2 className="h-4 w-4 mr-1" />
              Generate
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
  onView,
  onGenerated,
}: {
  req: TransferRequest;
  viewingId: string | null;
  onView: (req: TransferRequest) => void;
  onGenerated: () => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-medium text-slate-900">Internal Transfer Letter</p>
            <StageBadge stage={req.stage} />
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

          {req.letterFileKey && (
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
            </div>
          )}
        </div>

        {req.stage === "AWAITING_LETTER_GENERATION" && (
          <GenerateAction request={req} onGenerated={onGenerated} />
        )}
      </div>
    </div>
  );
}

export default function HrOpsInternalTransferLettersPage() {
  const [pending, setPending] = useState<TransferRequest[]>([]);
  const [all, setAll] = useState<TransferRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("pending");
  const [viewingId, setViewingId] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      getPendingLetterGeneration().catch(() => ({ data: [] })),
      getAllInternalTransferLetters().catch(() => ({ data: [] })),
    ])
      .then(([pendingRes, allRes]) => {
        setPending((pendingRes as any).data ?? []);
        setAll((allRes as any).data ?? []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleView = async (req: TransferRequest) => {
    setViewingId(req.id);
    try {
      const blob = await fetchFileBlob(`/transfer/hr-ops/letters/${req.id}/view`);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("Failed to view letter");
    } finally {
      setViewingId(null);
    }
  };

  const displayed = activeTab === "pending" ? pending : all;

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Internal Transfer Letters</h1>
        <p className="text-sm text-slate-500 mt-1">
          Generate Internal Transfer Letters for transfers approved by HRBP Head.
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
          Awaiting Generation
          {pending.length > 0 && (
            <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
              {pending.length}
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
          {all.length > 0 && <span className="ml-1.5 text-xs text-slate-400">({all.length})</span>}
        </button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {activeTab === "pending" ? "Awaiting Generation" : "All Internal Transfer Letters"}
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
                  ? "No letters awaiting generation."
                  : "No internal transfer letters found."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayed.map((req) => (
                <RequestCard key={req.id} req={req} viewingId={viewingId} onView={handleView} onGenerated={loadData} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
