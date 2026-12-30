"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, Clock, CheckCircle2, XCircle, User, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getTransferById, TransferRequest } from "@/api/transfer";
import toast from "react-hot-toast";

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  IN_PROGRESS: { label: "In Progress", className: "bg-blue-100 text-blue-700 border-blue-200" },
  APPROVED: { label: "Approved", className: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  REJECTED: { label: "Rejected", className: "bg-rose-100 text-rose-700 border-rose-200" },
  CANCELLED: { label: "Cancelled", className: "bg-gray-100 text-gray-600 border-gray-200" },
};

const STAGE_LABEL: Record<string, string> = {
  APPROVAL_CHAIN: "Approval Chain",
  AWAITING_LETTER_GENERATION: "Awaiting Internal Transfer Letter Generation",
  AWAITING_FINAL_APPROVAL: "Awaiting Final Approval",
  AWAITING_MOVE_OUT: "Awaiting Move-Out",
  AWAITING_MOVE_OUT_APPROVAL: "Move-Out Pending Approval",
  AWAITING_MOVE_IN: "Awaiting Move-In",
  AWAITING_ACTIVATION: "Awaiting Activation",
  COMPLETED: "Completed",
};

const ACTION_CONFIG: Record<string, { className: string; bg: string; icon: React.ReactNode }> = {
  APPROVED: { className: "text-emerald-600", bg: "bg-emerald-100", icon: <CheckCircle2 className="h-4 w-4" /> },
  REJECTED: { className: "text-rose-600", bg: "bg-rose-100", icon: <XCircle className="h-4 w-4" /> },
  PENDING: { className: "text-amber-600", bg: "bg-amber-100", icon: <Clock className="h-4 w-4" /> },
  UPCOMING: { className: "text-gray-400", bg: "bg-gray-100", icon: <Clock className="h-4 w-4" /> },
};

const STEP_ROLE: Record<number, string> = {
  1: "HRBP Head",
};

export default function HrbpTransferDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [transfer, setTransfer] = useState<TransferRequest | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getTransferById(id);
        if (res?.success) setTransfer(res.data);
      } catch {
        toast.error("Failed to load transfer details");
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [id]);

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

  const cfg = STATUS_CONFIG[transfer.status] ?? { label: transfer.status, className: "bg-gray-100 text-gray-600 border-gray-200" };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6 pb-8">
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
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Transfer Details</h1>
          </div>
          <Badge className={`px-3 py-1 rounded-full border font-medium ${cfg.className}`}>{cfg.label}</Badge>
        </div>

        {transfer.status === "APPROVED" && transfer.stage && (
          <div className="bg-blue-50 border border-blue-100 rounded-2xl px-4 py-3 text-sm text-blue-800">
            Stage: <span className="font-semibold">{STAGE_LABEL[transfer.stage] ?? transfer.stage}</span>
          </div>
        )}

        {/* Employee card */}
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
              <p className="text-gray-500">Current Sub-Division</p>
              <p className="font-medium text-gray-900">{transfer.fromSubdivisionCode}</p>
            </div>
            <div>
              <p className="text-gray-500">New Sub-Division</p>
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
          {transfer.stage === "COMPLETED" && (
            <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 text-sm space-y-1 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-emerald-800">Transfer Completed</p>
                {transfer.transferDate && (
                  <p className="text-emerald-700">
                    Transfer Date: {new Date(transfer.transferDate).toLocaleDateString("en-GB")}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Approval Timeline */}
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
      </div>
    </div>
  );
}
