"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  FileText,
  CheckCircle,
  X,
  Loader2,
  Calendar,
  User,
  ShieldAlert,
  ThumbsUp,
  FileSignature,
  Upload,
  FileUp,
  Eye,
  CheckCircle2,
  Clock3,
} from "lucide-react";
import { format } from "date-fns";
import { useRef } from "react";
import {
  getBehavioralIssues,
  getBehavioralIssueLetterUrl,
  acknowledgeBehavioralIssue,
} from "@/api/hris/behavioral-issue";
import { BASE_URL } from "@/api";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export default function BehavioralIssuesPage() {
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIssue, setSelectedIssue] = useState<any | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchIssues = async () => {
    setLoading(true);
    try {
      const res = await getBehavioralIssues({}); // Fetch all for status visibility
      if (res.success) {
        setIssues(res.data);
      }
    } catch (err) {
      console.error("Failed to fetch behavioral issues", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssues();
  }, []);


  const handleOpenAcknowledge = (issue: any) => {
    setSelectedIssue(issue);
    setComment("I acknowledge the behavioral issue and warning.");
    setModalOpen(true);
    setError(null);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedIssue(null);
    setComment("");
    setError(null);
    setSignatureFile(null);
  };

  const handleSubmitAcknowledge = async () => {
    if (!selectedIssue) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await acknowledgeBehavioralIssue(selectedIssue.id, { comment }, signatureFile || undefined);
      if (res.success) {
        setModalOpen(false);
        setSignatureFile(null);
        fetchIssues();
      } else {
        setError(res.message || "Failed to acknowledge issue.");
      }
    } catch (err: any) {
      setError(err.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewLetter = async (issueId: string) => {
    try {
      const res = await getBehavioralIssueLetterUrl(issueId);
      if (res.success && res.url) {
        window.open(`${BASE_URL}${res.url}`, "_blank");
      } else {
        alert("Could not retrieve the letter URL.");
      }
    } catch (err) {
      console.error("Error viewing letter:", err);
      alert("An error occurred while opening the letter.");
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    try {
      return format(new Date(dateStr), "dd MMM yyyy");
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl  text-gray-900 flex items-center gap-3">
          <ShieldAlert className="h-8 w-8 text-rose-600" />
          Behavioral Acknowledgements
        </h1>
        <p className="text-gray-500">
          Review and acknowledge behavioral incidents or warnings recorded for your profile.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-rose-500" />
            {issues.some(i => i.status === "PENDING_EMPLOYEE_ACK") ? "Pending Acknowledgements" : "Behavioral History"}
          </h2>
        </div>

        {loading ? (
          <div className="p-12 space-y-4">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="h-20 rounded-xl bg-gray-100 animate-pulse"
                style={{ animationDelay: `${i * 100}ms` }}
              />
            ))}
          </div>
        ) : issues.length === 0 ? (
          <div className="py-20 px-6 text-center">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mb-4">
              <CheckCircle className="h-8 w-8 text-emerald-500" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900">All Clear!</h3>
            <p className="text-gray-500 mt-1 max-w-sm mx-auto">
              You have no pending behavioral acknowledgements at this time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-gray-50/50 text-gray-500 font-bold text-[11px] tracking-wider">
                  <th className="px-6 py-4">Incident Type</th>
                  <th className="px-6 py-4">Initiated By</th>
                  <th className="px-6 py-4">Incident Date</th>
                  <th className="px-6 py-4">Raised On</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {issues.map((item) => (
                  <tr key={item.id} className="group hover:bg-gray-50/80 transition-colors">
                    <td className="px-6 py-5">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-100 uppercase tracking-tighter">
                        {item.issueType}
                      </span>
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500">
                          <User className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{item.initiator?.fullName || "Supervisor"}</p>
                          <p className="text-[11px] text-gray-500">{item.initiator?.designation?.title || "Staff"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5 text-gray-600 font-medium">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-gray-400" />
                        {formatDate(item.incidentDate)}
                      </div>
                    </td>
                    <td className="px-6 py-5 text-gray-500">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="px-6 py-5">
                      {item.status === "COMPLETED" ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100 gap-1.5 px-3 py-1 rounded-full font-bold text-[10px] hover:bg-emerald-100 transition-colors uppercase tracking-tight">
                          <CheckCircle2 className="h-3 w-3" />
                          Acknowledged
                        </Badge>
                      ) : item.status === "PENDING_EMPLOYEE_ACK" ? (
                        <Badge className="bg-amber-50 text-amber-700 border-amber-100 gap-1.5 px-3 py-1 rounded-full font-bold text-[10px] hover:bg-amber-100 transition-colors uppercase tracking-tight">
                          <Clock3 className="h-3 w-3" />
                          Awaiting Acknowledgment
                        </Badge>
                      ) : item.status === "PENDING_INITIAL_APPROVAL" ? (
                        <Badge className="bg-blue-50 text-blue-700 border-blue-100 gap-1.5 px-3 py-1 rounded-full font-bold text-[10px] hover:bg-blue-100 transition-colors uppercase tracking-tight">
                          <Clock3 className="h-3 w-3" />
                          Pending Div Head Approval
                        </Badge>
                      ) : item.status === "PENDING_HRBP_REVIEW" ? (
                        <Badge className="bg-indigo-50 text-indigo-700 border-indigo-100 gap-1.5 px-3 py-1 rounded-full font-bold text-[10px] hover:bg-indigo-100 transition-colors uppercase tracking-tight">
                          <Clock3 className="h-3 w-3" />
                          Pending HRBP Review
                        </Badge>
                      ) : item.status === "PENDING_LETTER_APPROVAL" ? (
                        <Badge className="bg-purple-50 text-purple-700 border-purple-100 gap-1.5 px-3 py-1 rounded-full font-bold text-[10px] hover:bg-purple-100 transition-colors uppercase tracking-tight">
                          <Clock3 className="h-3 w-3" />
                          Pending Letter Approval
                        </Badge>
                      ) : (
                        <Badge className="bg-gray-50 text-gray-700 border-gray-100 gap-1.5 px-3 py-1 rounded-full font-bold text-[10px] hover:bg-gray-100 transition-colors uppercase tracking-tight">
                          {item.status.replace(/_/g, " ")}
                        </Badge>
                      )}
                    </td>
                    <td className="px-6 py-5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {item.status === "COMPLETED" ? (
                          <Button
                            onClick={() => handleViewLetter(item.id)}
                            variant="outline"
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 shadow-sm font-bold text-xs px-5 h-9 rounded-xl gap-2"
                          >
                            <Eye className="h-4 w-4" />
                            View
                          </Button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Button
                              onClick={() => handleViewLetter(item.id)}
                              variant="outline"
                              className="border-gray-200 text-gray-600 hover:bg-gray-50 shadow-sm font-bold text-xs px-4 h-9 rounded-xl gap-2"
                            >
                              <Eye className="h-4 w-4" />
                              View
                            </Button>
                            {item.status === "PENDING_EMPLOYEE_ACK" && (
                              <Button
                                onClick={() => handleOpenAcknowledge(item)}
                                className="bg-rose-600 hover:bg-rose-700 text-white shadow-sm font-bold text-xs px-5 h-9 rounded-xl"
                              >
                                Review & Acknowledge
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Acknowledgment Modal */}
      {modalOpen && selectedIssue && (
        <ModalPortal>
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
            onClick={closeModal}
          />
          <div className="fixed inset-0 flex items-center justify-center p-4 z-50 pointer-events-none">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200 pointer-events-auto border border-gray-100">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-rose-50/30">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-rose-100 rounded-xl">
                    <ShieldAlert className="h-5 w-5 text-rose-600" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-gray-900">
                      Behavioral Acknowledgement
                    </h2>
                    <p className="text-[10px] text-rose-600 font-bold uppercase tracking-widest">
                      Action Required
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeModal}
                  className="p-2 hover:bg-gray-200/50 rounded-xl transition-colors"
                >
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>

              <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-100 text-red-600 text-xs rounded-xl flex items-center gap-2">
                    <AlertCircle className="h-4 w-4" />
                    {error}
                  </div>
                )}

                <div className="space-y-4">
                  <div className="rounded-2xl border border-gray-100 bg-gray-50/50 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                        Incident Information
                      </h3>
                      <Badge variant="outline" className="bg-white text-rose-600 border-rose-100 text-[10px]">
                        {selectedIssue.issueType}
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-gray-400 font-medium">Description of Incident:</p>
                      <p className="text-sm text-gray-800 leading-relaxed italic bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
                        "{selectedIssue.description}"
                      </p>
                    </div>
                  </div>

                  <div className="bg-amber-50 rounded-xl p-4 border border-amber-100 text-xs text-amber-800 italic leading-relaxed">
                    "By clicking acknowledge, I confirm that I have been informed of the behavioral concern described above. This acknowledgment confirms that the incident has been discussed with me."
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-700 ml-1">
                      Comments / Feedback (Optional)
                    </label>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Enter any additional comments or clarifications..."
                      className="w-full min-h-[100px] p-4 text-sm bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all outline-none resize-none"
                    />
                  </div>

                  {selectedIssue.documentFileKey && !["TERMINATION", "DETAILED_TERMINATION", "CESSATION_OF_EMPLOYMENT"].includes(selectedIssue.outcomeType) && (
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-700 ml-1 flex items-center gap-2">
                        <FileSignature className="h-4 w-4 text-rose-500" />
                        Signature (Required for Official Letter)
                      </label>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            setSignatureFile(e.target.files[0]);
                          }
                        }}
                        className="hidden"
                        accept="image/png, image/jpeg, image/jpg"
                      />
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        className={cn(
                          "flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-2xl cursor-pointer transition-all",
                          signatureFile
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-gray-200 bg-gray-50 text-gray-500 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600"
                        )}
                      >
                        {signatureFile ? (
                          <>
                            <CheckCircle2 className="h-8 w-8 mb-2 text-emerald-500" />
                            <p className="font-semibold text-sm">{signatureFile.name}</p>
                            <p className="text-xs mt-1 text-emerald-600/70">Click to change signature</p>
                          </>
                        ) : (
                          <>
                            <Upload className="h-8 w-8 mb-2 text-gray-400" />
                            <p className="font-semibold text-sm">Upload your signature</p>
                            <p className="text-xs mt-1 text-gray-400">PNG, JPG up to 2MB</p>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <Button
                    variant="outline"
                    onClick={closeModal}
                    className="flex-1 h-12 rounded-2xl font-bold text-gray-600"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSubmitAcknowledge}
                    disabled={submitting}
                    className="flex-1 h-12 rounded-2xl font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-200"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Acknowledge"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
