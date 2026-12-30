"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, FileText, CheckCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { getBehavioralIssueById, supervisorCommentBehavioralIssue } from "@/api/hris/behavioral-issue";
import toast from "react-hot-toast";
import { BehavioralIssueCancelWithdrawButton } from "@/components/modules/shared/BehavioralIssueCancelWithdrawButton";

export default function SupervisorBehavioralIssueDetailPage() {
  const router = useRouter();
  const params = useParams();
  const issueId = params.id as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [comment, setComment] = useState("");

  const fetchIssue = async () => {
    try {
      const res = await getBehavioralIssueById(issueId);
      if (res?.success) {
        setData(res.data);
      } else {
        toast.error(res?.message || "Failed to fetch record.");
      }
    } catch (err) {
      console.error(err);
      toast.error("An error occurred while fetching the record.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!issueId) return;
    fetchIssue();
  }, [issueId]);

  const handleAction = async (approved: boolean) => {
    if (!approved && !comment.trim() && data.status === "PENDING_SUPERVISOR_APPROVAL") {
      toast.error("Please provide a comment for rejection.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await supervisorCommentBehavioralIssue(issueId, { approved, comment });
      if (res?.success) {
        toast.success(approved ? "Action recorded." : "Rejected request.");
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

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      {/* Premium Header */}
      <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="hover:bg-slate-100 rounded-full h-10 w-10 text-gray-500 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge className="bg-blue-50 text-blue-700 hover:bg-blue-50 shadow-none text-[10px] font-bold px-2 py-0 border-blue-100">
                {data.status === "PENDING_INITIAL_APPROVAL" ? "PENDING DIVISION HEAD APPROVAL" : data.status.replace(/_/g, " ")}
              </Badge>
            </div>
            <h1 className="text-xl font-semibold text-gray-900 tracking-tight leading-none">
              Behavioral Issue: {data.employee?.fullName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Badge variant="outline" className="h-9 px-4 rounded-xl border-slate-200 text-slate-600 bg-slate-50/50 font-semibold">
            {data.issueType.replace(/_/g, " ")}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl">
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-500" />
              Issue Information
            </h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-500">Employee</p>
                <p className="font-semibold text-gray-900">{data.employee?.fullName}</p>
              </div>
              <div>
                <p className="text-gray-500">Initiator</p>
                <p className="font-semibold text-gray-900">{data.initiator?.fullName} (You)</p>
              </div>
              <div>
                <p className="text-gray-500">Issue Type</p>
                <p className="font-semibold text-gray-900">{data.issueType.replace(/_/g, " ")}</p>
              </div>
              <div>
                <p className="text-gray-500">Incident Date</p>
                <p className="font-semibold text-gray-900">{new Date(data.incidentDate).toLocaleDateString()}</p>
              </div>
            </div>
            <div className="pt-2 border-t border-gray-100">
              <p className="text-gray-500 text-sm mb-1">Description</p>
              <p className="font-medium text-gray-800 bg-gray-50 p-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap">
                {data.description}
              </p>
            </div>
          </div>

          {(data.divisionHeadComment || data.hrbpComment || data.gmComment) && (
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
              <h2 className="text-sm font-semibold text-gray-900 italic">Reviewer Remarks</h2>
              {data.divisionHeadComment && (
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">Division Head</p>
                  <p className="text-sm text-gray-600 bg-gray-50 p-2 rounded-lg">{data.divisionHeadComment}</p>
                </div>
              )}
              {data.hrbpComment && (
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">HR Ops</p>
                  <p className="text-sm text-gray-600 bg-gray-50 p-2 rounded-lg">{data.hrbpComment}</p>
                </div>
              )}
              {data.gmComment && (
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">Executive / GM</p>
                  <p className="text-sm text-gray-600 bg-gray-50 p-2 rounded-lg">{data.gmComment}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2 text-sm uppercase tracking-wider">
              Timeline
            </h3>
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="h-2 w-2 rounded-full bg-emerald-500 mt-1.5 ring-4 ring-emerald-50" />
                <div>
                  <p className="text-sm font-semibold text-gray-900">Raised</p>
                  <p className="text-xs text-gray-500">{new Date(data.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
              {data.divisionHeadApprovedAt && (
                <div className="flex gap-3">
                  <div className={`h-2 w-2 rounded-full mt-1.5 ring-4 ${data.status === "REJECTED" ? "bg-rose-500 ring-rose-50" : "bg-emerald-500 ring-emerald-50"}`} />
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{data.status === "REJECTED" ? "Division Head Rejected" : "Division Head Reviewed"}</p>
                    <p className="text-xs text-gray-500">{new Date(data.divisionHeadApprovedAt).toLocaleDateString()}</p>
                  </div>
                </div>
              )}
              {data.status === "COMPLETED" && (
                <div className="flex gap-3">
                  <div className="h-2 w-2 rounded-full bg-emerald-500 mt-1.5 ring-4 ring-emerald-50" />
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Completed</p>
                    <p className="text-xs text-gray-500">Issue processed and acknowledged.</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6">
            <BehavioralIssueCancelWithdrawButton
              issueId={data.id}
              status={data.status}
              cancelWithdrawStatus={data.cancelWithdrawStatus}
              onSuccess={fetchIssue}
            />
          </div>

          {(data.status === "PENDING_SUPERVISOR_APPROVAL" || data.status === "PENDING_SUPERVISOR_COMMENT") && (
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-6">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-blue-500" />
                {data.status === "PENDING_SUPERVISOR_APPROVAL" ? "Your Approval" : "Your Comments"}
              </h3>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    {data.status === "PENDING_SUPERVISOR_APPROVAL" ? "Remarks (Required for rejection)" : "Comments / Feedback"}
                  </label>
                  <Textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Enter your notes here..."
                    className="min-h-[100px] rounded-xl shadow-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    onClick={() => handleAction(true)}
                    disabled={submitting}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm"
                  >
                    {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : (data.status === "PENDING_SUPERVISOR_APPROVAL" ? "Approve" : "Submit Comments")}
                  </Button>
                  {data.status === "PENDING_SUPERVISOR_APPROVAL" && (
                    <Button
                      onClick={() => handleAction(false)}
                      disabled={submitting}
                      variant="outline"
                      className="w-full border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl shadow-sm"
                    >
                      {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Reject"}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
