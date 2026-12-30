"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { ArrowLeft, FileText, Loader2, Eye, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getUnauthorizedAbsenceCaseById,
  recordContactAttempt,
  recordReturnToWork,
  closeRejectedCase,
  getUnauthorizedAbsenceLetterUrl,
} from "@/api/hris/unauthorized-absence";
import { AlertTriangle } from "lucide-react";
import { BASE_URL } from "@/api";
import { getAbsenceStatusBadge, isCaseClosed, NoticeStage } from "@/lib/unauthorized-absence-status";
import toast from "react-hot-toast";

const NOTICE_ROWS: { stage: NoticeStage; label: string; keyField: string }[] = [
  { stage: "FIRST", label: "First Notice", keyField: "firstNoticeDocumentKey" },
  { stage: "FINAL", label: "Final Warning Notice", keyField: "finalNoticeDocumentKey" },
  { stage: "TERMINATION", label: "Termination Notice", keyField: "terminationDocumentKey" },
];

export default function DivisionErUnauthorizedAbsenceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const caseId = params.id as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [contactStatus, setContactStatus] = useState("");
  const [remarks, setRemarks] = useState("");
  const [returnDate, setReturnDate] = useState(new Date().toISOString().split("T")[0]);
  const [closureRemark, setClosureRemark] = useState("");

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

  const handleContactAttempt = async () => {
    if (!contactStatus) {
      toast.error("Please select a contact status.");
      return;
    }
    if (!remarks.trim()) {
      toast.error("Remarks are mandatory.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await recordContactAttempt(caseId, { contactStatus: contactStatus as any, remarks });
      if (res?.success) {
        toast.success("Contact attempt recorded.");
        fetchCase();
      } else {
        toast.error(res?.message || "Failed to record contact attempt.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnToWork = async () => {
    setSubmitting(true);
    try {
      const res = await recordReturnToWork(caseId, { returnToWorkDate: returnDate });
      if (res?.success) {
        toast.success("Case closed — employee returned to work.");
        fetchCase();
      } else {
        toast.error(res?.message || "Failed to close case.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseRejected = async () => {
    if (!closureRemark.trim()) {
      toast.error("A remark is mandatory to close this case.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await closeRejectedCase(caseId, { remark: closureRemark });
      if (res?.success) {
        toast.success("Case closed.");
        fetchCase();
      } else {
        toast.error(res?.message || "Failed to close case.");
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
  const rejectionComment =
    data.rejectedFromStatus === "FIRST_NOTICE_PENDING_DH_APPROVAL"
      ? data.firstNoticeDHComment
      : data.rejectedFromStatus === "FINAL_NOTICE_PENDING_DH_APPROVAL"
        ? data.finalNoticeDHComment
        : data.rejectedFromStatus === "FIRST_NOTICE_PENDING_GM_APPROVAL"
          ? data.firstNoticeGmComment
          : data.rejectedFromStatus === "FINAL_NOTICE_PENDING_GM_APPROVAL"
            ? data.finalNoticeGmComment
            : null;
  const rejectedByLabel = data.rejectedFromStatus?.includes("_DH_") ? "Division Head" : "GM";

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Unauthorized Absence Case</h1>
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
                <p className="text-gray-500">Employee No</p>
                <p className="font-semibold text-gray-900">{data.employee?.employeeNo || "—"}</p>
              </div>
              <div>
                <p className="text-gray-500">Absence Start Date</p>
                <p className="font-semibold text-gray-900">{new Date(data.absenceStartDate).toLocaleDateString()}</p>
              </div>
              <div>
                <p className="text-gray-500">Case Opened</p>
                <p className="font-semibold text-gray-900">{new Date(data.caseOpenedAt).toLocaleDateString()}</p>
              </div>
            </div>

            {data.contactStatus && (
              <div className="pt-2 border-t border-gray-100">
                <p className="text-gray-500 text-sm mb-1">Contact Attempt — {data.contactStatus.replace(/_/g, " ")}</p>
                <p className="font-medium text-gray-800 bg-gray-50 p-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap">
                  {data.contactRemarks}
                </p>
              </div>
            )}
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
          {data.status === "CONTACT_PENDING" && (
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4 sticky top-6">
              <h3 className="font-semibold text-gray-900">Record Contact Attempt</h3>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Contact Status</label>
                <Select value={contactStatus} onValueChange={setContactStatus}>
                  <SelectTrigger className="h-11 rounded-xl shadow-sm">
                    <SelectValue placeholder="Select outcome..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="REACHED">Reached</SelectItem>
                    <SelectItem value="NOT_REACHED">Not Reached</SelectItem>
                    <SelectItem value="NO_RESPONSE">No Response</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Remarks (Mandatory)</label>
                <Textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Describe the outcome of the contact attempt..."
                  className="min-h-[100px] rounded-xl shadow-sm"
                />
              </div>
              <Button onClick={handleContactAttempt} disabled={submitting} className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-sm">
                {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Record Contact Attempt"}
              </Button>
            </div>
          )}

          {data.status === "REJECTED_PENDING_ER_CLOSURE" && (
            <div className="bg-white border border-rose-200 rounded-3xl shadow-sm p-6 space-y-4">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-500" />
                Rejected — Action Required
              </h3>
              <p className="text-sm text-gray-600">
                Rejected by <strong>{rejectedByLabel}</strong>.
              </p>
              {rejectionComment && (
                <p className="font-medium text-gray-800 bg-gray-50 p-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap">
                  {rejectionComment}
                </p>
              )}
              <p className="text-xs text-gray-500">
                This case does not resume automatically — review the rejection and close it out with a remark.
              </p>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Closure Remark (Mandatory)</label>
                <Textarea
                  value={closureRemark}
                  onChange={(e) => setClosureRemark(e.target.value)}
                  placeholder="Explain how this case is being closed..."
                  className="min-h-[100px] rounded-xl shadow-sm"
                />
              </div>
              <Button onClick={handleCloseRejected} disabled={submitting} className="w-full bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-sm">
                {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Close Case"}
              </Button>
            </div>
          )}

          {!closed && (
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <CalendarCheck className="h-5 w-5 text-emerald-500" />
                Employee Returned?
              </h3>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Return to Work Date</label>
                <Input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="h-11 rounded-xl shadow-sm"
                  max={new Date().toISOString().split("T")[0]}
                />
              </div>
              <Button
                onClick={handleReturnToWork}
                disabled={submitting}
                variant="outline"
                className="w-full border-emerald-200 text-emerald-700 hover:bg-emerald-50 rounded-xl shadow-sm"
              >
                {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Mark Returned to Work"}
              </Button>
            </div>
          )}

          {closed && (
            <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl text-center">
              <p className="text-gray-500 text-sm font-medium">This case is closed.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
