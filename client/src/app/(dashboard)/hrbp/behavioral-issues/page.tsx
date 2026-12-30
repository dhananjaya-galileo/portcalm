"use client";

import { useEffect, useState, useCallback } from "react";
import { AlertTriangle, Search, Loader2, ArrowUpDown, Mail, Eye } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { getBehavioralIssues, hrbpReviewBehavioralIssue } from "@/api/hris/behavioral-issue";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import toast from "react-hot-toast";
import { CheckCircle, FileText } from "lucide-react";
import { BehavioralIssueCancelWithdrawButton } from "@/components/modules/shared/BehavioralIssueCancelWithdrawButton";


export default function HrbpBehavioralIssuesPage() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedIssue, setSelectedIssue] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [feedbackNotes, setFeedbackNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBehavioralIssues({ page, limit, search: search.trim() || undefined });
      if (res?.success) {
        setData(res.data);
        setTotal(res.pagination.total);
        setTotalPages(res.pagination.totalPages);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search]);

  const openReviewModal = (issue: any) => {
    setSelectedIssue(issue);
    setComment(issue.hrbpComment || "");
    setFeedbackNotes(issue.hrbpFeedbackNotes || "");
    setIsModalOpen(true);
  };

  const handleAction = async (approved: boolean) => {
    if (!selectedIssue) return;
    if (!approved && !comment.trim()) {
      toast.error("Please provide a comment for rejection.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await hrbpReviewBehavioralIssue(selectedIssue.id, { approved, comment, feedbackNotes });
      if (res?.success) {
        toast.success(approved ? "Approved request." : "Rejected request.");
        setIsModalOpen(false);
        fetchIssues();
      } else {
        toast.error(res?.message || "Failed to process.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [search, limit]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  return (
    <HrGuard allowedRoles={[Role.HRBP, Role.HRBP_HEAD]}>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Behavioral Issues Reviews</h1>
            <p className="text-sm text-gray-500 mt-1 font-medium">
              Review and provide approvals for disciplinary warning requests.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative group flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-rose-500 transition-colors" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="pl-9 h-10 bg-white border-gray-200 focus:border-rose-500 rounded-xl transition-all shadow-sm"
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm overflow-hidden flex flex-col">
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-white text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">EMPLOYEE <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">EMPLOYEE NO <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">TYPE <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">DESIGNATION <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">DEPARTMENT <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">ISSUE TYPE <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">STATUS <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] text-right whitespace-nowrap">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={8} className="px-6 py-4">
                        <div className="h-8 bg-gray-100 animate-pulse rounded-md w-full"></div>
                      </td>
                    </tr>
                  ))
                ) : data.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-gray-400 font-medium">
                      No matching records found.
                    </td>
                  </tr>
                ) : (
                  data.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-100 last:border-0">
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-slate-200 overflow-hidden shrink-0">
                            <img src={item.employee?.avatar || `https://ui-avatars.com/api/?name=${item.employee?.fullName}&background=random`} alt="" className="h-full w-full object-cover" />
                          </div>
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 text-sm">{item.employee?.fullName}</span>
                            <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5"><Mail className="h-3 w-3" /> {item.employee?.workEmail || item.employee?.email || "No Email"}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-600 uppercase tracking-tight">{item.employee?.employeeNo || "—"}</div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold border border-slate-300 text-slate-700 bg-white shadow-sm">
                          {item.employee?.isExpat ? "Expat" : "Local"}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-slate-700 font-medium whitespace-nowrap text-sm">
                        {item.employee?.designation?.title || "—"}
                      </td>
                      <td className="px-6 py-5 text-slate-700 font-medium whitespace-nowrap text-sm">
                        {item.employee?.department?.name || "—"}
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold border border-slate-200 text-red-600 bg-slate-50">
                          {item.issueType.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        {item.cancelWithdrawStatus === "PENDING_APPROVAL" ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            {item.cancelWithdrawType === "WITHDRAW" ? "WITHDRAWAL" : "CANCELLATION"} PENDING APPROVAL
                          </span>
                        ) : (
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold ${item.status === "COMPLETED" || item.status === "APPROVED"
                            ? "bg-blue-50 text-blue-600 border border-transparent"
                            : item.status === "REJECTED" || item.status === "CANCELLED"
                              ? "bg-rose-50 text-rose-600 border border-transparent"
                              : "bg-blue-50 text-blue-600 border border-transparent"
                            }`}>
                            {item.status === "PENDING_INITIAL_APPROVAL" ? "PENDING DIVISION HEAD APPROVAL" : item.status.replace(/_/g, " ")}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-5 text-right whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openReviewModal(item)}
                          className="h-8 px-4 rounded-full border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm font-semibold text-xs flex items-center gap-1.5 ml-auto"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {item.status === 'PENDING_HRBP_REVIEW' && item.cancelWithdrawStatus !== "PENDING_APPROVAL" ? 'Review' : 'View'}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!loading && total > 0 && (
            <div className="p-4 border-t border-gray-100 bg-gray-50/30">
              <PaginationComponent
                currentPage={page}
                totalPages={totalPages}
                itemsPerPage={limit}
                totalItems={total}
                onPageChange={setPage}
                onItemsPerPageChange={(v) => {
                  setLimit(v);
                  setPage(1);
                }}
              />
            </div>
          )}
        </div>
      </div>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-lg bg-white rounded-lg p-0 overflow-hidden border-0 shadow-2xl max-h-[90vh] flex flex-col">
          {selectedIssue && (
            <div className="flex flex-col space-y-6 overflow-y-auto p-6 md:p-8 custom-scrollbar">
              <div className="text-center space-y-2">
                <div className="mx-auto w-14 h-14 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mb-4 ring-8 ring-blue-50/50">
                  <FileText className="h-6 w-6" />
                </div>
                <DialogTitle className="text-2xl font-bold text-gray-900">Review Behavioral Issue</DialogTitle>
                <p className="text-sm text-gray-500">
                  Review the details and provide your decision for <span className="font-semibold text-gray-700">{selectedIssue.employee?.fullName}</span>
                </p>
              </div>

              <div className="bg-gray-50/80 rounded-2xl p-5 border border-gray-100 text-sm space-y-3 shadow-sm">
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-medium">Issue Type</span>
                  <span className="font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md text-xs">{selectedIssue.issueType.replace(/_/g, " ")}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-medium">Incident Date</span>
                  <span className="font-medium text-gray-900">{new Date(selectedIssue.incidentDate).toLocaleDateString("en-GB")}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-medium">Initiator</span>
                  <span className="font-medium text-gray-900">{selectedIssue.initiator?.fullName}</span>
                </div>
                <div className="pt-3 border-t border-gray-200 mt-3 space-y-1.5">
                  <span className="text-gray-500 font-medium text-xs uppercase tracking-wider">Incident Description</span>
                  <p className="text-gray-700 text-sm leading-relaxed">{selectedIssue.description}</p>
                </div>
                {selectedIssue.divisionHeadComment && (
                  <div className="pt-3 border-t border-gray-200 mt-3 space-y-1.5">
                    <span className="text-gray-500 font-medium text-xs uppercase tracking-wider">Division Head Remarks</span>
                    <p className="text-gray-700 text-sm italic">"{selectedIssue.divisionHeadComment}"</p>
                  </div>
                )}
              </div>

              <BehavioralIssueCancelWithdrawButton
                issueId={selectedIssue.id}
                status={selectedIssue.status}
                cancelWithdrawStatus={selectedIssue.cancelWithdrawStatus}
                onSuccess={() => {
                  setIsModalOpen(false);
                  fetchIssues();
                }}
              />

              {selectedIssue.status === "PENDING_HRBP_REVIEW" && selectedIssue.cancelWithdrawStatus !== "PENDING_APPROVAL" ? (
                <div className="space-y-6">
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-gray-700">Comments / Remarks <span className="text-gray-400 font-normal">(Required for rejection)</span></label>
                      <Textarea
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Add any comments or notes about this review..."
                        className="min-h-[80px] rounded-xl border-gray-200 focus:border-blue-500 shadow-sm resize-none text-sm"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-gray-700">Internal HR Feedback Notes <span className="text-gray-400 font-normal">(Optional)</span></label>
                      <Textarea
                        value={feedbackNotes}
                        onChange={(e) => setFeedbackNotes(e.target.value)}
                        placeholder="Internal notes (not shared with employee)..."
                        className="min-h-[60px] rounded-xl border-gray-200 focus:border-blue-500 shadow-sm resize-none text-sm"
                      />
                    </div>
                  </div>

                  <div className="bg-blue-50/80 p-4 rounded-xl border border-blue-100 flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                    <div className="text-sm text-blue-900">
                      <p className="font-semibold mb-0.5">Approval Confirmation</p>
                      <p className="text-blue-800/80 text-xs leading-relaxed">By approving, you confirm that this behavioral issue is valid and will proceed to formal warnings/actions.</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <Button
                      onClick={() => setIsModalOpen(false)}
                      variant="ghost"
                      className="h-11 px-5 rounded-xl font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                    >
                      Cancel
                    </Button>
                    <div className="flex gap-3">
                      <Button
                        onClick={() => handleAction(false)}
                        disabled={submitting}
                        variant="outline"
                        className="h-11 px-6 border-gray-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200 rounded-xl  shadow-sm"
                      >
                        {submitting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : null}
                        Reject
                      </Button>
                      <Button
                        onClick={() => handleAction(true)}
                        disabled={submitting}
                        className="h-11 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-sm shadow-blue-100"
                      >
                        {submitting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <CheckCircle className="h-4 w-4 mr-2" />}
                        Approve
                      </Button>
                    </div>
                  </div>
                </div>
              ) : selectedIssue.cancelWithdrawStatus === "PENDING_APPROVAL" ? (
                <div className="bg-amber-50 border border-amber-100 p-6 rounded-2xl text-center space-y-3">
                  <div className="bg-white h-12 w-12 rounded-full flex items-center justify-center mx-auto shadow-sm">
                    <AlertTriangle className="h-6 w-6 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-amber-900 font-bold text-base">
                      {selectedIssue.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Pending Approval
                    </p>
                    <p className="text-amber-700/70 text-sm mt-1">
                      A request to {selectedIssue.cancelWithdrawType === "WITHDRAW" ? "withdraw" : "cancel"} this behavioral issue is awaiting Division Head approval. Review is paused until it's decided.
                    </p>
                  </div>
                  {selectedIssue.cancelWithdrawReason && (
                    <div className="bg-white/80 p-4 rounded-xl text-left text-sm text-amber-900 italic border border-amber-100 shadow-sm mt-4">
                      "{selectedIssue.cancelWithdrawReason}"
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-2xl text-center space-y-3">
                  <div className="bg-white h-12 w-12 rounded-full flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle className="h-6 w-6 text-emerald-600" />
                  </div>
                  <div>
                    <p className="text-emerald-900 font-bold text-base">Review Completed</p>
                    <p className="text-emerald-700/70 text-sm mt-1">This behavioral issue has already been processed.</p>
                  </div>
                  {selectedIssue.hrbpComment && (
                    <div className="bg-white/80 p-4 rounded-xl text-left text-sm text-emerald-900 italic border border-emerald-100 shadow-sm mt-4">
                      "{selectedIssue.hrbpComment}"
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </HrGuard>
  );
}