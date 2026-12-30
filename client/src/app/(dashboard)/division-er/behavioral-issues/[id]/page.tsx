"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, AlertTriangle, Calendar, User, FileText, Clock, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBehavioralIssueById, divisionHeadApproveBehavioralIssue } from "@/api/hris/behavioral-issue";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { Textarea } from "@/components/ui/textarea";
import { BehavioralIssueCancelWithdrawButton } from "@/components/modules/shared/BehavioralIssueCancelWithdrawButton";

export default function DivisionErBehavioralIssueDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [issue, setIssue] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [comment, setComment] = useState("");

  const fetchIssue = async () => {
    try {
      const res = await getBehavioralIssueById(params.id as string);
      if (res?.success) {
        setIssue(res.data);
        setComment(res.data.divisionHeadComment || "");
      } else {
        toast.error("Failed to load issue details.");
      }
    } catch (err) {
      console.error(err);
      toast.error("An error occurred.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssue();
  }, [params.id]);

  const handleAction = async (approved: boolean) => {
    if (!approved && !comment.trim()) {
      toast.error("Please provide a comment for rejection.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await divisionHeadApproveBehavioralIssue(params.id as string, { approved, comment });
      if (res?.success) {
        toast.success(approved ? "Approved request." : "Rejected request.");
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

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
    </div>
  );

  if (!issue) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 text-center">
      <AlertTriangle className="h-16 w-16 text-amber-500 mb-4" />
      <h1 className="text-2xl font-bold text-slate-900">Issue Not Found</h1>
      <p className="text-slate-500 mt-2">The behavioral issue you are looking for does not exist or you don't have access.</p>
      <Button onClick={() => router.back()} className="mt-6 rounded-xl">Go Back</Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-slate-500 hover:text-slate-900 border border-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Issue Details</h1>
            <p className="text-sm text-slate-500 font-medium">Viewing behavioral case: <span className="text-blue-600 font-bold">#{issue.id.slice(-6).toUpperCase()}</span></p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Main Details Card */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
              <div className="bg-slate-50/50 px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-500" />
                  Description of Issue
                </h3>
                <span className="bg-rose-50 text-rose-600 px-3 py-1 rounded-lg text-[10px] font-bold border border-rose-100 uppercase tracking-wider">
                  {issue.issueType.replace(/_/g, " ")}
                </span>
              </div>
              <div className="p-8">
                <p className="text-slate-700 font-medium leading-relaxed whitespace-pre-wrap italic">
                  "{issue.description}"
                </p>
              </div>
            </div>

            {/* Timeline / Progress */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-8">
              <h3 className="font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Clock className="h-4 w-4 text-blue-500" />
                Case Timeline
              </h3>
              <div className="space-y-8 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-100">
                <div className="relative pl-10">
                  <div className="absolute left-0 top-1 h-6 w-6 rounded-full bg-blue-100 border-4 border-white shadow-sm flex items-center justify-center">
                    <CheckCircle2 className="h-3 w-3 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">Initiated by {issue.initiator?.fullName}</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">
                      {format(new Date(issue.createdAt), "PPP p")}
                    </p>
                  </div>
                </div>

                <div className="relative pl-10 opacity-60">
                  <div className={`absolute left-0 top-1 h-6 w-6 rounded-full border-4 border-white shadow-sm flex items-center justify-center ${issue.status !== "PENDING_INITIAL_APPROVAL" && issue.status !== "REJECTED" ? "bg-blue-100" : "bg-slate-100"}`}>
                    <div className={`h-2 w-2 rounded-full ${issue.status !== "PENDING_INITIAL_APPROVAL" && issue.status !== "REJECTED" ? "bg-blue-600" : "bg-slate-300"}`}></div>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">Current Status</p>
                    <span className="inline-block mt-1 px-3 py-1 bg-amber-50 text-amber-700 border border-amber-100 rounded-lg text-[10px] font-bold uppercase tracking-tight">
                      {issue.status.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            {/* Employee Info Card */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6 overflow-hidden relative">
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50/50 rounded-full blur-2xl -mr-16 -mt-16"></div>
              <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2 relative z-10">
                <User className="h-4 w-4 text-blue-500" />
                Employee Info
              </h3>
              <div className="space-y-4 relative z-10">
                <div className="p-3 bg-slate-50 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Full Name</p>
                  <p className="text-sm font-bold text-slate-800">{issue.employee?.fullName}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Employee ID</p>
                  <p className="text-sm font-bold text-slate-800">{issue.employee?.employeeNo}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Designation</p>
                  <p className="text-sm font-bold text-slate-800">{issue.employee?.designation?.title}</p>
                </div>
              </div>
            </div>

            {/* Incident Date Card */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6">
              <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-blue-500" />
                Incident Date
              </h3>
              <div className="p-4 bg-blue-50 rounded-2xl text-center">
                <p className="text-xl font-black text-blue-700 tracking-tight">
                  {format(new Date(issue.incidentDate), "MMMM dd, yyyy")}
                </p>
              </div>
            </div>

            {/* Approval Action Card */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6 space-y-6">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Your Approval
              </h3>
              {issue.status === "PENDING_INITIAL_APPROVAL" ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Comments / Remarks</label>
                    <Textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Enter your approval notes..."
                      className="min-h-[100px] rounded-xl shadow-sm border-slate-200 focus:border-emerald-500 focus:ring-emerald-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Button 
                      onClick={() => handleAction(true)} 
                      disabled={submitting} 
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm h-12"
                    >
                      Approve
                    </Button>
                    <Button 
                      onClick={() => handleAction(false)} 
                      disabled={submitting} 
                      variant="outline" 
                      className="w-full border-2 border-rose-200 text-rose-600 hover:bg-rose-50 font-bold rounded-xl h-12"
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-center">
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Approval step completed.</p>
                </div>
              )}
            </div>

            {/* Cancel / Withdraw */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-6">
              <BehavioralIssueCancelWithdrawButton
                issueId={issue.id}
                status={issue.status}
                cancelWithdrawStatus={issue.cancelWithdrawStatus}
                onSuccess={fetchIssue}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
