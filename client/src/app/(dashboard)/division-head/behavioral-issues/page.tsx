"use client";

import { useEffect, useState, useCallback } from "react";
import { AlertTriangle, Search, Plus, FileSignature, FileText, ArrowUpDown, Mail, Eye, XCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  getBehavioralIssues,
  getPendingBehavioralIssueCancelWithdrawals,
  approveBehavioralIssueCancelWithdraw,
  rejectBehavioralIssueCancelWithdraw,
} from "@/api/hris/behavioral-issue";
import { useRouter } from "next/navigation";
import ReviewModal from "@/components/modules/division-head/behavioral-issues/ReviewModal";
import toast from "react-hot-toast";

export default function DivisionHeadBehavioralIssuesPage() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState<string>("all");
  const [counts, setCounts] = useState({ all: 0, pending: 0, completed: 0, rejected: 0 });

  // Modal state
  const [selectedIssue, setSelectedIssue] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Cancel / withdraw requests awaiting Division Head approval
  const [cwData, setCwData] = useState<any[]>([]);
  const [cwLoading, setCwLoading] = useState(false);
  const [cwDecision, setCwDecision] = useState<{ issue: any; type: "APPROVE" | "REJECT" } | null>(null);
  const [cwComment, setCwComment] = useState("");
  const [cwSubmitting, setCwSubmitting] = useState(false);

  const fetchCancelWithdrawals = useCallback(async () => {
    setCwLoading(true);
    try {
      const res = await getPendingBehavioralIssueCancelWithdrawals();
      setCwData(Array.isArray(res) ? res : []);
    } catch (err) {
      console.error(err);
    } finally {
      setCwLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCancelWithdrawals();
  }, [fetchCancelWithdrawals]);

  const openCwDecision = (issue: any, type: "APPROVE" | "REJECT") => {
    setCwDecision({ issue, type });
    setCwComment("");
  };

  const submitCwDecision = async () => {
    if (!cwDecision) return;
    setCwSubmitting(true);
    try {
      const action = cwDecision.type === "APPROVE" ? approveBehavioralIssueCancelWithdraw : rejectBehavioralIssueCancelWithdraw;
      const res = await action(cwDecision.issue.id, cwComment);
      if (res?.success) {
        toast.success(cwDecision.type === "APPROVE" ? "Request approved." : "Request rejected.");
        setCwDecision(null);
        fetchCancelWithdrawals();
      } else {
        toast.error(res?.message || "Failed to process.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setCwSubmitting(false);
    }
  };

  const fetchIssues = useCallback(async () => {
    if (status === "CANCEL_WITHDRAW") return;
    setLoading(true);
    try {
      const res = await getBehavioralIssues({ 
        page, 
        limit, 
        search: search.trim() || undefined,
        status: status === "all" ? undefined : status
      });
      if (res?.success) {
        setData(res.data);
        setTotal(res.pagination.total);
        setTotalPages(res.pagination.totalPages);

        if (status === "all") {
          setCounts(prev => ({ ...prev, all: res.pagination.total }));
        } else if (status === "PENDING") {
          setCounts(prev => ({ ...prev, pending: res.pagination.total }));
        } else if (status === "COMPLETED") {
          setCounts(prev => ({ ...prev, completed: res.pagination.total }));
        } else if (status === "REJECTED") {
          setCounts(prev => ({ ...prev, rejected: res.pagination.total }));
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, status]);

  useEffect(() => {
    setPage(1);
  }, [search, limit, status]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  return (
    <>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900">Behavioral Issues</h1>
            <p className="text-gray-600 mt-2 text-sm">
              Review and approve warning requests from supervisors in your division.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative group flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-amber-500 transition-colors" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="pl-9 h-10 bg-white border-gray-200 focus:border-amber-500 rounded-xl transition-all shadow-sm"
              />
            </div>
            <Button
              onClick={() => router.push("/division-head/behavioral-issues/new")}
              className="h-10 px-4 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
            >
              <Plus className="h-4 w-4 mr-2" />
              Raise Request
            </Button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit">
            <button
              onClick={() => setStatus("all")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "all"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              All Records
              {counts.all > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'all' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.all}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("PENDING")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "PENDING"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Pending Approval
              {counts.pending > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'PENDING' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.pending}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("COMPLETED")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "COMPLETED"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Completed
              {counts.completed > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'COMPLETED' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.completed}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("REJECTED")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "REJECTED"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Rejected
              {counts.rejected > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'REJECTED' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {counts.rejected}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatus("CANCEL_WITHDRAW")}
              className={`px-6 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 ${status === "CANCEL_WITHDRAW"
                ? "bg-white text-rose-600 shadow-sm border border-slate-200/60"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
                }`}
            >
              Cancel/Withdraw
              {cwData.length > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${status === 'CANCEL_WITHDRAW' ? 'bg-rose-50 text-rose-600' : 'bg-slate-200 text-slate-600'}`}>
                  {cwData.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {status === "CANCEL_WITHDRAW" ? (
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm overflow-hidden flex flex-col">
            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-white text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">EMPLOYEE</th>
                    <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">REQUESTED BY</th>
                    <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">ACTION</th>
                    <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">REASON</th>
                    <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] text-right whitespace-nowrap">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {cwLoading ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-5">
                        <div className="h-10 bg-slate-100 animate-pulse rounded-xl w-full"></div>
                      </td>
                    </tr>
                  ) : cwData.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-10 text-slate-400 font-medium italic">
                        No pending cancel/withdraw requests.
                      </td>
                    </tr>
                  ) : (
                    cwData.map((item: any) => (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-100 last:border-0">
                        <td className="px-6 py-5 whitespace-nowrap">
                          <span className="font-semibold text-slate-800 text-sm">{item.employee?.fullName ?? "—"}</span>
                        </td>
                        <td className="px-6 py-5 whitespace-nowrap text-xs text-slate-600">
                          {item.cancelWithdrawRequestedBy?.name ?? "—"}
                          <span className="text-slate-400"> ({item.cancelWithdrawRequestedBy?.role ?? "—"})</span>
                        </td>
                        <td className="px-6 py-5 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold border ${item.cancelWithdrawType === "WITHDRAW" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>
                            {item.cancelWithdrawType === "WITHDRAW" ? "Withdraw" : "Cancel"}
                          </span>
                        </td>
                        <td className="px-6 py-5 text-xs text-slate-600 max-w-xs truncate" title={item.cancelWithdrawReason}>
                          {item.cancelWithdrawReason ?? "—"}
                        </td>
                        <td className="px-6 py-5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 gap-1 text-slate-700 border-slate-200 hover:bg-slate-50 text-xs px-3 rounded-lg"
                              onClick={() => openCwDecision(item, "REJECT")}
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 gap-1 bg-rose-600 hover:bg-rose-700 text-white text-xs px-3 rounded-lg"
                              onClick={() => openCwDecision(item, "APPROVE")}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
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
                    <div className="flex items-center gap-1.5">ISSUE TYPE <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1.5">REVIEW STATUS <ArrowUpDown className="h-3 w-3 opacity-50" /></div>
                  </th>
                  <th className="px-6 py-4 font-bold uppercase tracking-wider text-[11px] text-right whitespace-nowrap">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={7} className="px-6 py-5">
                        <div className="h-10 bg-slate-100 animate-pulse rounded-xl w-full"></div>
                      </td>
                    </tr>
                  ))
                ) : data.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-slate-400 font-medium italic">
                      No pending behavioral issue requests found.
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
                            <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5"><Mail className="h-3 w-3"/> {item.employee?.workEmail || item.employee?.email || "No Email"}</span>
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
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold border border-slate-200 text-slate-600 bg-slate-50">
                          {item.issueType.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap text-center">
                        {item.cancelWithdrawStatus === "PENDING_APPROVAL" ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              {item.cancelWithdrawType === "WITHDRAW" ? "WITHDRAWAL" : "CANCELLATION"} REQUESTED
                            </span>
                            <span className="text-[10px] text-slate-400">by {item.cancelWithdrawRequestedBy?.name ?? "—"}</span>
                          </div>
                        ) : item.status === "CANCELLED" ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-transparent">
                              {item.cancelWithdrawType === "WITHDRAW" ? "WITHDRAWN" : "CANCELLED"}
                            </span>
                            <span className="text-[10px] text-slate-400">by {item.cancelWithdrawRequestedBy?.name ?? "—"}</span>
                          </div>
                        ) : (
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold ${item.status === "COMPLETED" || item.status === "APPROVED"
                            ? "bg-blue-50 text-blue-600 border border-transparent"
                            : item.status === "REJECTED"
                              ? "bg-rose-50 text-rose-600 border border-transparent"
                              : "bg-amber-50 text-amber-700 border border-transparent"
                            }`}>
                            {item.status === "PENDING_INITIAL_APPROVAL" ? "PENDING REVIEW" : item.status.replace(/_/g, " ")}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-5 text-right whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedIssue(item);
                            setIsModalOpen(true);
                          }}
                          className="h-8 px-4 rounded-full border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm font-semibold text-xs flex items-center gap-1.5 ml-auto"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {item.status === "PENDING_INITIAL_APPROVAL" ? "Review" : "View"}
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
        )}
      </div>

      <ReviewModal
        issue={selectedIssue}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedIssue(null);
        }}
        onSuccess={fetchIssues}
      />

      <Dialog open={!!cwDecision} onOpenChange={(o) => !cwSubmitting && !o && setCwDecision(null)}>
        <DialogContent className="bg-white max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              {cwDecision?.type === "APPROVE" ? (
                <><CheckCircle2 className="h-5 w-5 text-rose-600" /> Approve {cwDecision?.issue.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"}</>
              ) : (
                <><XCircle className="h-5 w-5 text-slate-600" /> Reject Request</>
              )}
            </DialogTitle>
            <DialogDescription>
              {cwDecision?.issue.employee?.fullName ? `For ${cwDecision.issue.employee.fullName}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Textarea
              placeholder="Add a comment (optional)..."
              value={cwComment}
              onChange={(e) => setCwComment(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCwDecision(null)} disabled={cwSubmitting}>
              Close
            </Button>
            <Button
              onClick={submitCwDecision}
              disabled={cwSubmitting}
              className={cwDecision?.type === "APPROVE" ? "bg-rose-600 hover:bg-rose-700 text-white gap-2" : "bg-slate-600 hover:bg-slate-700 text-white gap-2"}
            >
              {cwSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : cwDecision?.type === "APPROVE" ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
              {cwDecision?.type === "APPROVE" ? "Approve" : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
