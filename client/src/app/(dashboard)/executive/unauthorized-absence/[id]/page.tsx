"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { ArrowLeft, FileText, CheckCircle, Loader2, ThumbsUp, FileSignature, Upload, FileUp, X, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
} from "@/api/user-documents";
import {
  getUnauthorizedAbsenceCaseById,
  approveNoticeLetter,
  getUnauthorizedAbsenceLetterUrl,
} from "@/api/hris/unauthorized-absence";
import { BASE_URL } from "@/api";
import { getAbsenceStatusBadge, getNoticeStage, NoticeStage } from "@/lib/unauthorized-absence-status";
import toast from "react-hot-toast";

const PENDING_GM_STATUSES = [
  "FIRST_NOTICE_PENDING_GM_APPROVAL",
  "FINAL_NOTICE_PENDING_GM_APPROVAL",
  "TERMINATION_PENDING_GM_APPROVAL",
];

const NOTICE_ROWS: { stage: NoticeStage; label: string; keyField: string }[] = [
  { stage: "FIRST", label: "First Notice", keyField: "firstNoticeDocumentKey" },
  { stage: "FINAL", label: "Final Warning Notice", keyField: "finalNoticeDocumentKey" },
  { stage: "TERMINATION", label: "Termination Notice", keyField: "terminationDocumentKey" },
];

export default function ExecutiveUnauthorizedAbsenceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const caseId = params.id as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [comment, setComment] = useState("");

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (!approveModalOpen) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(async (res: any) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.documents) ? res.documents : [];
        const first = list[0];
        const urlFromList = first?.fileUrl ?? first?.signedUrl ?? first?.url;
        if (urlFromList) {
          setProfileSignUrl(urlFromList);
          return;
        }
        if (first?.id) {
          try {
            const url = await getUserDocumentViewUrl(first.id);
            setProfileSignUrl(url ?? null);
          } catch {
            setProfileSignUrl(null);
          }
        }
      })
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [approveModalOpen]);

  const handleAction = async (approved: boolean) => {
    if (!approved && !comment.trim()) {
      toast.error("Please provide a comment for rejection.");
      return;
    }

    if (approved && !approveModalOpen) {
      setApproveModalOpen(true);
      return;
    }

    if (approved && !profileSignUrl && !signatureFile) {
      toast.error("Please upload your signature in Profile first, or upload a signature file");
      return;
    }

    const stage = getNoticeStage(data.status);
    if (!stage) return;

    setSubmitting(true);
    try {
      const res = await approveNoticeLetter(caseId, { approved, comment, stage }, signatureFile || undefined);
      if (res?.success) {
        toast.success(approved ? "Approved letter." : "Rejected letter.");
        setApproveModalOpen(false);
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

  const handleViewLetter = async (stage?: NoticeStage) => {
    try {
      const resolvedStage = stage ?? getNoticeStage(data.status) ?? undefined;
      const res = await getUnauthorizedAbsenceLetterUrl(caseId, resolvedStage);
      if (res.success && res.url) {
        window.open(`${BASE_URL}${res.url}`, "_blank");
      } else {
        toast.error("Failed to get letter URL");
      }
    } catch (err: any) {
      toast.error(err.message || "Error viewing letter");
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
  const isPending = PENDING_GM_STATUSES.includes(data.status);
  const noticeLabel = data.status.startsWith("FIRST_NOTICE")
    ? "First Notice"
    : data.status.startsWith("FINAL_NOTICE")
    ? "Final Warning Notice"
    : "Termination Notice";

  return (
    <>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()} className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Sign Off {noticeLabel}</h1>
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
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-6 sticky top-6">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-amber-500" />
                Letter Approval
              </h3>
              {isPending ? (
                <div className="space-y-4">
                  <Button
                    onClick={() => handleViewLetter()}
                    variant="outline"
                    className="w-full border-indigo-200 text-indigo-700 hover:bg-indigo-50 rounded-xl shadow-sm gap-2 h-11"
                  >
                    <Eye className="h-5 w-5" />
                    View Letter Template
                  </Button>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Comments / Remarks (Optional)</label>
                    <Textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Enter approval notes..."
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
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-2xl text-center shadow-sm">
                  <p className="text-emerald-700 text-sm font-semibold flex items-center justify-center gap-2">
                    <CheckCircle className="h-4 w-4" />
                    No letter currently pending your approval.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* GM: Ok To Proceed approve modal */}
      <Dialog open={approveModalOpen} onOpenChange={(open) => !open && setApproveModalOpen(false)}>
        <DialogContent className="max-w-md bg-white rounded-lg shadow-2xl border-0 p-0 overflow-hidden">
          <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-900">
                <ThumbsUp className="h-6 w-6 text-blue-600" />
                Ok To Proceed
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <p className="text-sm text-gray-600 leading-relaxed">
                Approve the {noticeLabel.toLowerCase()} for <strong>{data.employee?.fullName ?? "this employee"}</strong>.
                Your signature will be placed on the document.
              </p>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                </div>

                {profileSignLoading ? (
                  <div className="flex items-center gap-3 p-4 rounded-2xl bg-gray-50 border border-gray-100 italic">
                    <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                    <span className="text-xs text-gray-500 font-medium">Fetching profile signature...</span>
                  </div>
                ) : profileSignUrl ? (
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-blue-50/50 border border-blue-100">
                    <div className="h-16 w-32 bg-white rounded-xl border border-blue-100 flex items-center justify-center p-2 shadow-sm overflow-hidden">
                      <img
                        src={profileSignUrl}
                        alt="Profile Signature"
                        className="max-h-full max-w-full object-contain mix-blend-multiply"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <span className="text-sm text-blue-900 font-medium leading-tight">
                      Signature from Profile will be used
                    </span>
                  </div>
                ) : (
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100 text-xs text-blue-700 font-medium">
                    No signature found in your profile. Please upload one below or in your profile settings.
                  </div>
                )}

                <div
                  className="border-2 border-dashed border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center gap-3 hover:border-blue-200 hover:bg-blue-50/10 transition-all cursor-pointer"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".jpg,.jpeg,.png,.webp,.svg"
                    onChange={(e) => setSignatureFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  <Button type="button" variant="outline" size="sm" className="gap-2 h-9 border-blue-200 text-blue-700 hover:bg-blue-50 rounded-xl font-bold">
                    <Upload className="h-4 w-4" />
                    {signatureFile ? "Change file" : "Upload signature (optional)"}
                  </Button>

                  {signatureFile && (
                    <div className="flex items-center gap-2 text-xs text-slate-600 font-medium animate-in fade-in slide-in-from-top-1">
                      <FileUp className="h-3.5 w-3.5 text-blue-500" />
                      <span className="truncate max-w-[200px]">{signatureFile.name} ({(signatureFile.size / 1024).toFixed(1)} KB)</span>
                      <button type="button" onClick={(e) => { e.stopPropagation(); setSignatureFile(null); }} className="p-1 hover:bg-rose-50 rounded-lg text-rose-500 transition-colors">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="gap-3 sm:gap-0 pt-4 border-t border-slate-50 flex flex-col sm:flex-row">
              <Button
                variant="ghost"
                onClick={() => setApproveModalOpen(false)}
                disabled={submitting}
                className="flex-1 rounded-2xl h-12 font-bold text-slate-500 hover:bg-slate-50 transition-all"
              >
                Cancel
              </Button>
              <Button
                onClick={() => handleAction(true)}
                disabled={submitting || (profileSignLoading && !signatureFile) || (!profileSignLoading && !profileSignUrl && !signatureFile)}
                className="flex-1 rounded-2xl h-12 bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 shadow-lg shadow-blue-100 transition-all active:scale-95"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ThumbsUp className="h-4 w-4" />}
                Ok To Proceed
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
