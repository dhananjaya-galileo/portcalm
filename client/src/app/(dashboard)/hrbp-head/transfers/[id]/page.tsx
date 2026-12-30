"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, CheckCircle2, XCircle, Clock, User, Send, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { getHrbpHeadTransferById, hrbpHeadApproveTransfer, hrbpHeadRejectTransfer, TransferRequest } from "@/api/transfer";
import toast from "react-hot-toast";

const ACTION_CONFIG: Record<string, { className: string; bg: string; icon: React.ReactNode }> = {
  APPROVED: { className: "text-emerald-600", bg: "bg-emerald-100", icon: <CheckCircle2 className="h-4 w-4" /> },
  REJECTED: { className: "text-rose-600", bg: "bg-rose-100", icon: <XCircle className="h-4 w-4" /> },
  PENDING: { className: "text-amber-600", bg: "bg-amber-100", icon: <Clock className="h-4 w-4" /> },
  UPCOMING: { className: "text-gray-400", bg: "bg-gray-100", icon: <Clock className="h-4 w-4" /> },
};

const STEP_ROLE: Record<number, string> = {
  1: "HRBP Head",
};

export default function HrbpHeadTransferDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [transfer, setTransfer] = useState<TransferRequest | null>(null);
  const [loading, setLoading] = useState(true);

  // Approve state
  const [approveOpen, setApproveOpen] = useState(false);
  const [approveComment, setApproveComment] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);

  // Reject state
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [rejectLoading, setRejectLoading] = useState(false);

  useEffect(() => {
    loadTransfer();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadTransfer = async () => {
    try {
      const res = await getHrbpHeadTransferById(id);
      if (res?.success) setTransfer(res.data);
    } catch {
      toast.error("Failed to load transfer details");
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    try {
      setApproveLoading(true);
      const res: any = await hrbpHeadApproveTransfer(id, approveComment);
      if (res?.success) {
        toast.success(res?.message ?? "Transfer approved. Internal Transfer Letter requested.");
        router.push("/hrbp-head/transfers");
      } else {
        toast.error(res?.message || "Failed to approve");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to approve");
    } finally {
      setApproveLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectComment.trim()) { toast.error("Comment is required"); return; }
    try {
      setRejectLoading(true);
      const res: any = await hrbpHeadRejectTransfer(id, rejectComment);
      if (res?.success) {
        toast.success("Transfer request rejected");
        router.push("/hrbp-head/transfers");
      } else {
        toast.error(res?.message || "Failed to reject");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to reject");
    } finally {
      setRejectLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-gray-400 animate-spin" />
      </div>
    );
  }
  if (!transfer) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-rose-500 font-medium">Transfer not found</p>
      </div>
    );
  }

  const isPending = transfer.status === "IN_PROGRESS" && transfer.currentStepOrder === 1;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
    <div className="space-y-6 max-w-3xl mx-auto pb-28">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900 cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="h-11 w-11 rounded-full bg-linear-to-br from-indigo-100 to-indigo-50 flex items-center justify-center shrink-0">
          <ArrowLeftRight className="h-5 w-5 text-indigo-600" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Transfer Review</h1>
        </div>
        <Badge
          className={`px-3 py-1 rounded-full border font-medium ${
            transfer.status === "APPROVED" ? "bg-emerald-100 text-emerald-700 border-emerald-200" :
            transfer.status === "REJECTED" ? "bg-rose-100 text-rose-700 border-rose-200" :
            "bg-amber-100 text-amber-700 border-amber-200"
          }`}
        >
          {transfer.status}
        </Badge>
      </div>

      {/* Employee Info */}
      <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-5">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
            <User className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">{transfer.employee.fullName}</p>
            <p className="text-sm text-gray-500">Emp No: {transfer.employee.employeeNo ?? "—"}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm pt-1">
          <div>
            <p className="text-gray-500">From Subdivision</p>
            <p className="font-medium text-gray-900">{transfer.fromSubdivisionCode}</p>
          </div>
          <div>
            <p className="text-gray-500">To Subdivision</p>
            <p className="font-medium text-gray-900">{transfer.toSubdivisionCode}</p>
          </div>
          <div>
            <p className="text-gray-500">Department</p>
            <p className="font-medium text-gray-900">{transfer.employee.department?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-gray-500">Designation</p>
            <p className="font-medium text-gray-900">
              {transfer.employee.designation
                ? `${transfer.employee.designation.title}${
                    transfer.employee.designation.level ? ` (${transfer.employee.designation.level})` : ""
                  }`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-gray-500">Initiated On</p>
            <p className="font-medium text-gray-900">{new Date(transfer.createdAt).toLocaleDateString("en-GB")}</p>
          </div>
          {transfer.effectiveTransferDate && (
            <div>
              <p className="text-gray-500">Effective Transfer Date</p>
              <p className="font-medium text-gray-900">{new Date(transfer.effectiveTransferDate).toLocaleDateString("en-GB")}</p>
            </div>
          )}
          {transfer.reason && (
            <div className="col-span-2">
              <p className="text-gray-500">Reason for Transfer</p>
              <p className="font-medium text-gray-900">{transfer.reason}</p>
            </div>
          )}
          {transfer.remarks && (
            <div className="col-span-2">
              <p className="text-gray-500">Remarks</p>
              <p className="font-medium text-gray-900">{transfer.remarks}</p>
            </div>
          )}
        </div>
        {(transfer.newBasicSalary || transfer.newGrade || transfer.newDesignation) && (
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 text-sm space-y-1">
            <p className="font-semibold text-indigo-900">Requested Salary/Designation Changes</p>
            {transfer.newBasicSalary && <p className="text-indigo-800">Salary: {transfer.newBasicSalary}</p>}
            {transfer.newGrade && <p className="text-indigo-800">Grade: {transfer.newGrade}</p>}
            {transfer.newDesignation?.department?.name && (
              <p className="text-indigo-800">Department: {transfer.newDesignation.department.name}</p>
            )}
            {transfer.newDesignation && (
              <p className="text-indigo-800">
                Designation: {transfer.newDesignation.title}
                {transfer.newDesignation.level ? ` (${transfer.newDesignation.level})` : ""}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Timeline */}
      <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2 mb-4">
          <Clock className="h-5 w-5 text-indigo-500" />
          Approval Timeline
        </h2>
        <div className="space-y-4">
          {transfer.transactions.map((tx, i) => {
            const ac = ACTION_CONFIG[tx.action] ?? ACTION_CONFIG["PENDING"];
            return (
              <div key={i} className="flex items-start gap-3">
                <span className={`mt-0.5 h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${ac.bg} ${ac.className}`}>
                  {ac.icon}
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-gray-900">
                      {STEP_ROLE[tx.stepOrder] ?? tx.role}
                      {tx.actorName && <span className="text-gray-400 font-normal"> — {tx.actorName}</span>}
                    </p>
                    <p className="text-xs text-gray-400 shrink-0">{new Date(tx.actedAt).toLocaleString("en-GB")}</p>
                  </div>
                  <p className={`text-xs font-semibold ${ac.className}`}>{tx.action}</p>
                  {tx.comment && <p className="text-xs text-gray-500 mt-0.5 italic">&quot;{tx.comment}&quot;</p>}
                </div>
              </div>
            );
          })}
          {transfer.historySteps?.map((step, i) => {
            const ac = ACTION_CONFIG[step.status] ?? ACTION_CONFIG["UPCOMING"];
            const isUpcoming = step.status === "UPCOMING";
            return (
              <div key={`hs-${i}`} className={`flex items-start gap-3 ${isUpcoming ? "opacity-50" : ""}`}>
                <span className={`mt-0.5 h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${ac.bg} ${ac.className}`}>
                  {ac.icon}
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-gray-900">
                      {step.actorRole}
                      <span className="text-gray-400 font-normal"> — {step.label}</span>
                      {step.actorName && <span className="text-gray-400 font-normal"> ({step.actorName})</span>}
                    </p>
                    {step.actedAt && (
                      <p className="text-xs text-gray-400 shrink-0">{new Date(step.actedAt).toLocaleString("en-GB")}</p>
                    )}
                  </div>
                  <p className={`text-xs font-semibold ${ac.className}`}>
                    {step.status === "UPCOMING" ? "UP NEXT" : step.status}
                  </p>
                  {step.comment && <p className="text-xs text-gray-500 mt-0.5 italic">&quot;{step.comment}&quot;</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Bar */}
      {isPending && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg">
          <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
            <p className="text-sm text-gray-600">
              Reviewing transfer for <span className="font-medium">{transfer.employee.fullName}</span>
            </p>
            <div className="flex gap-3">
              {/* Reject */}
              <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer gap-2">
                    <XCircle className="h-4 w-4" /> Reject
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md bg-white">
                  <DialogHeader>
                    <DialogTitle>Reject Transfer</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-3 py-2">
                    <Label>Comment <span className="text-rose-500">*</span></Label>
                    <Textarea
                      placeholder="Reason for rejection..."
                      value={rejectComment}
                      onChange={(e) => setRejectComment(e.target.value)}
                      className="min-h-[100px] resize-none rounded-xl"
                    />
                  </div>
                  <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setRejectOpen(false)} className="rounded-xl cursor-pointer">
                      <X className="h-4 w-4 mr-1" /> Cancel
                    </Button>
                    <Button
                      onClick={handleReject}
                      disabled={rejectLoading || !rejectComment.trim()}
                      className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl cursor-pointer"
                    >
                      {rejectLoading ? "Rejecting..." : "Confirm Reject"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* Approve */}
              <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer gap-2">
                    <Send className="h-4 w-4" /> Approve & Request Letter
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md bg-white">
                  <DialogHeader>
                    <DialogTitle>Approve Transfer Request</DialogTitle>
                  </DialogHeader>
                  <p className="text-sm text-gray-500 -mt-2">
                    Approving requests the Internal Transfer Letter from HR Ops (GM approval + signature next).
                  </p>
                  <div className="space-y-3 py-2">
                    <Label>Comment <span className="text-gray-400">(Optional)</span></Label>
                    <Textarea
                      placeholder="Add a remark..."
                      value={approveComment}
                      onChange={(e) => setApproveComment(e.target.value)}
                      className="min-h-[100px] resize-none rounded-xl"
                    />
                  </div>
                  <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setApproveOpen(false)} className="rounded-xl cursor-pointer">Cancel</Button>
                    <Button
                      onClick={handleApprove}
                      disabled={approveLoading}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer"
                    >
                      {approveLoading ? "Forwarding..." : <><CheckCircle2 className="h-4 w-4 mr-1" /> Confirm</>}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      )}
    </div>
    </div>
  );
}
