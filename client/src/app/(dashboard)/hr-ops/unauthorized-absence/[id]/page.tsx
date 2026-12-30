"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { useHrRole } from "@/hooks/useHrRole";
import { Role } from "@/constants/roles";
import { ArrowLeft, FileText, Loader2, Eye, Send, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getUnauthorizedAbsenceCaseById,
  hrOpsProcessNotice,
  recordRegisteredPostDispatch,
  getUnauthorizedAbsenceLetterUrl,
} from "@/api/hris/unauthorized-absence";
import { BASE_URL } from "@/api";
import { getAbsenceStatusBadge, getNoticeStage, isCaseClosed, NoticeStage } from "@/lib/unauthorized-absence-status";
import toast from "react-hot-toast";

const NOTICE_ROWS: { stage: NoticeStage; label: string; keyField: string }[] = [
  { stage: "FIRST", label: "First Notice", keyField: "firstNoticeDocumentKey" },
  { stage: "FINAL", label: "Final Warning Notice", keyField: "finalNoticeDocumentKey" },
  { stage: "TERMINATION", label: "Termination Notice", keyField: "terminationDocumentKey" },
];

const PENDING_HR_PROCESSING = [
  "FIRST_NOTICE_PENDING_HR_PROCESSING",
  "FINAL_NOTICE_PENDING_HR_PROCESSING",
  "TERMINATION_PENDING_HR_PROCESSING",
];

function HrOpsUnauthorizedAbsenceDetail() {
  const router = useRouter();
  const params = useParams();
  const caseId = params.id as string;
  const { role } = useHrRole();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [dispatchDate, setDispatchDate] = useState(new Date().toISOString().split("T")[0]);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [reportByDate, setReportByDate] = useState("");

  const fetchCase = async () => {
    try {
      const res = await getUnauthorizedAbsenceCaseById(caseId);
      if (res?.success) setData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!caseId) return;
    fetchCase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId]);

  const handleProcess = async () => {
    const stage = getNoticeStage(data.status);
    if (!stage) return;
    if (!reportByDate) {
      toast.error("Please set the \"report to work on or before\" date.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await hrOpsProcessNotice(caseId, { stage, reportByDate });
      if (res?.success) {
        toast.success("Letter generated and routed for GM approval.");
        fetchCase();
      } else {
        toast.error(res?.message || "Failed to process.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisteredPost = async () => {
    setSubmitting(true);
    try {
      const res = await recordRegisteredPostDispatch(caseId, { dispatchDate, trackingNumber: trackingNumber || undefined });
      if (res?.success) {
        toast.success("Registered post dispatch recorded.");
        fetchCase();
      } else {
        toast.error(res?.message || "Failed to record dispatch.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewLetter = async (stage: NoticeStage) => {
    try {
      const res = await getUnauthorizedAbsenceLetterUrl(caseId, stage);
      if (res.success && res.url) {
        window.open(`${BASE_URL}${res.url}`, "_blank");
      } else {
        toast.error("Could not retrieve the letter URL.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error viewing letter.");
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
  const closed = isCaseClosed(data.status);
  const canProcess = PENDING_HR_PROCESSING.includes(data.status);
  const canRegisteredPost = data.status === "FINAL_NOTICE_ISSUED" && role === Role.HR_OPS;
  const noticeLabel = data.status.startsWith("FIRST_NOTICE")
    ? "First Notice"
    : data.status.startsWith("FINAL_NOTICE")
    ? "Final Warning Notice"
    : "Termination Notice";

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Process Unauthorized Absence Case</h1>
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
          </div>

          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-500" />
              Notices
            </h2>
            <div className="space-y-2">
              {NOTICE_ROWS.map((row) => (
                <div key={row.stage} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100">
                  <span className="text-sm font-medium text-gray-700">{row.label}</span>
                  {data[row.keyField] ? (
                    <Button
                      onClick={() => handleViewLetter(row.stage)}
                      variant="outline"
                      className="border-indigo-200 text-indigo-700 hover:bg-indigo-50 shadow-sm font-bold text-xs px-4 h-8 rounded-xl gap-1.5"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Button>
                  ) : (
                    <span className="text-xs text-gray-400 italic">Not issued yet</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {canProcess && (
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4 sticky top-6">
              <h3 className="font-semibold text-gray-900">Process {noticeLabel}</h3>
              <p className="text-xs text-gray-500">Generates the letter and routes it to the GM for sign-off.</p>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Report to Work On or Before</label>
                <Input
                  type="date"
                  value={reportByDate}
                  onChange={(e) => setReportByDate(e.target.value)}
                  className="h-11 rounded-xl shadow-sm"
                  min={new Date().toISOString().split("T")[0]}
                />
              </div>
              <Button onClick={handleProcess} disabled={submitting} className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-sm gap-2">
                {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : <Send className="h-4 w-4" />}
                Generate & Route to GM
              </Button>
            </div>
          )}

          {canRegisteredPost && (
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <Truck className="h-5 w-5 text-rose-500" />
                Registered Post Dispatch
              </h3>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Dispatch Date</label>
                <Input type="date" value={dispatchDate} onChange={(e) => setDispatchDate(e.target.value)} className="h-11 rounded-xl shadow-sm" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Tracking Number (Optional)</label>
                <Input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} placeholder="e.g. RR123456789LK" className="h-11 rounded-xl shadow-sm" />
              </div>
              <Button onClick={handleRegisteredPost} disabled={submitting} className="w-full bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-sm">
                {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Record Dispatch"}
              </Button>
            </div>
          )}

          {!canProcess && !canRegisteredPost && (
            <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl text-center">
              <p className="text-gray-500 text-sm font-medium">
                {closed ? "This case is closed." : "No action currently pending from HR Ops on this case."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HrOpsUnauthorizedAbsenceDetailPage() {
  return (
    <HrGuard allowedRoles={[Role.HR_OPS, Role.HR_MANAGER]}>
      <HrOpsUnauthorizedAbsenceDetail />
    </HrGuard>
  );
}
