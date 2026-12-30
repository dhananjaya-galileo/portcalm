"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { ArrowLeft, FileText, CheckCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getUnauthorizedAbsenceCaseById, divisionHeadApproveNotice } from "@/api/hris/unauthorized-absence";
import { getAbsenceStatusBadge } from "@/lib/unauthorized-absence-status";
import toast from "react-hot-toast";

const PENDING_STATUSES = ["FIRST_NOTICE_PENDING_DH_APPROVAL", "FINAL_NOTICE_PENDING_DH_APPROVAL"];

export default function DivisionHeadUnauthorizedAbsenceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const caseId = params.id as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (!caseId) return;
    async function fetchCase() {
      try {
        const res = await getUnauthorizedAbsenceCaseById(caseId);
        if (res?.success) setData(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchCase();
  }, [caseId]);

  const handleAction = async (approved: boolean) => {
    if (!approved && !comment.trim()) {
      toast.error("Please provide a comment for rejection.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await divisionHeadApproveNotice(caseId, { approved, comment });
      if (res?.success) {
        toast.success(approved ? "Approved." : "Rejected.");
        router.back();
      } else {
        toast.error(res?.message || "Failed to process.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-8 flex justify-center items-center">
        <Loader2 className="animate-spin text-gray-400 h-8 w-8" />
      </div>
    );
  }

  if (!data) return <div className="p-8">Record not found.</div>;

  const badge = getAbsenceStatusBadge(data.status);
  const isPending = PENDING_STATUSES.includes(data.status);
  const noticeLabel = data.status.startsWith("FIRST_NOTICE") ? "First Notice" : "Final Warning Notice";

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Review Unauthorized Absence Case</h1>
          <span className={`inline-flex items-center px-2.5 py-1 mt-1 rounded-full text-[11px] font-bold border uppercase tracking-tight ${badge.className}`}>
            {badge.label}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl">
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-500" />
              Case Information
            </h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-500">Employee</p>
                <p className="font-semibold text-gray-900">{data.employee?.fullName}</p>
              </div>
              <div>
                <p className="text-gray-500">Absence Start Date</p>
                <p className="font-semibold text-gray-900">{new Date(data.absenceStartDate).toLocaleDateString()}</p>
              </div>
              <div>
                <p className="text-gray-500">Contact Status</p>
                <p className="font-semibold text-gray-900">{data.contactStatus?.replace(/_/g, " ") || "—"}</p>
              </div>
              <div>
                <p className="text-gray-500">Case Opened</p>
                <p className="font-semibold text-gray-900">{new Date(data.caseOpenedAt).toLocaleDateString()}</p>
              </div>
            </div>
            {data.contactRemarks && (
              <div className="pt-2 border-t border-gray-100">
                <p className="text-gray-500 text-sm mb-1">Contact Remarks</p>
                <p className="font-medium text-gray-800 bg-gray-50 p-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap">
                  {data.contactRemarks}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-6 sticky top-6">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-indigo-500" />
              {noticeLabel} Approval
            </h3>
            {isPending ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Comments / Remarks</label>
                  <Textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Enter your approval notes..."
                    className="min-h-[100px] rounded-xl shadow-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={() => handleAction(true)} disabled={submitting} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm">
                    {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Approve"}
                  </Button>
                  <Button onClick={() => handleAction(false)} disabled={submitting} variant="outline" className="w-full border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl shadow-sm">
                    {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Reject"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl text-center">
                <p className="text-gray-500 text-sm font-medium">No approval currently pending on this case.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
