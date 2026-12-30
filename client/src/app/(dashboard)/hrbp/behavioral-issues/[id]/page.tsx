"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { ArrowLeft, FileText, CheckCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getBehavioralIssueById, hrbpReviewBehavioralIssue } from "@/api/hris/behavioral-issue";
import toast from "react-hot-toast";
import { BehavioralIssueCancelWithdrawButton } from "@/components/modules/shared/BehavioralIssueCancelWithdrawButton";

export default function HrbpBehavioralIssueDetailPage() {
  const router = useRouter();
  const params = useParams();
  const issueId = params.id as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [comment, setComment] = useState("");
  const [feedbackNotes, setFeedbackNotes] = useState("");

  const fetchIssue = async () => {
    try {
      const res = await getBehavioralIssueById(issueId);
      if (res?.success) {
        setData(res.data);
        setComment(res.data.hrbpComment || "");
        setFeedbackNotes(res.data.hrbpFeedbackNotes || "");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!issueId) return;
    fetchIssue();
  }, [issueId]);

  const handleAction = async (approved: boolean) => {
    if (!approved && !comment.trim()) {
      toast.error("Please provide a comment for rejection.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await hrbpReviewBehavioralIssue(issueId, { approved, comment, feedbackNotes });
      if (res?.success) {
        toast.success(approved ? "Approved request." : "Rejected request.");
        router.push("/hrbp/behavioral-issues");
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
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Review Behavioral Issue</h1>
          <p className="text-sm text-gray-500 mt-1 font-medium bg-emerald-100/50 text-emerald-800 px-2 py-0.5 rounded inline-block">
            Status: {data.status === "PENDING_INITIAL_APPROVAL" ? "PENDING DIVISION HEAD APPROVAL" : data.status.replace(/_/g, " ")}
          </p>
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
                <p className="font-semibold text-gray-900">{data.initiator?.fullName} ({data.initiatorRole})</p>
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

          {data.divisionHeadComment && (
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
              <h2 className="text-sm font-semibold text-gray-900">Division Head Remarks</h2>
              <p className="font-medium text-gray-600 bg-gray-50 p-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap">
                {data.divisionHeadComment}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-6 sticky top-6">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-indigo-500" />
              HRBP Approval
            </h3>
            {data.status === "PENDING_HRBP_REVIEW" ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Comments / Remarks (Required for rejection)</label>
                  <Textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Enter approval/rejection notes..."
                    className="min-h-[80px] rounded-xl shadow-sm"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Internal HR Feedback Notes</label>
                  <Textarea
                    value={feedbackNotes}
                    onChange={(e) => setFeedbackNotes(e.target.value)}
                    placeholder="Enter internal HR feedback notes (optional)..."
                    className="min-h-[80px] rounded-xl shadow-sm"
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
                <p className="text-gray-500 text-sm font-medium">HRBP step completed.</p>
              </div>
            )}
          </div>

          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6">
            <BehavioralIssueCancelWithdrawButton
              issueId={data.id}
              status={data.status}
              cancelWithdrawStatus={data.cancelWithdrawStatus}
              onSuccess={fetchIssue}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
