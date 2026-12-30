"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { getPendingDivisionErResignations, reviewResignationByDivisionEr, getDivisionErResignations, requestResignationCancelWithdraw } from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Calendar, Eye, Search, CheckCircle2, Info, FileText, X, ThumbsUp } from "lucide-react";
import toast from "react-hot-toast";
import { getContractAllowanceLetterPdf } from "@/api/hris";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";

const TERMINAL_RESIGNATION_STATUSES = ["APPROVED", "REJECTED", "CANCELLED"];

export default function DivisionErResignationsPage() {
  const { data: authData, loading: authLoading } = useAuthMe(true);
  const [activeTab, setActiveTab] = useState("pending");
  const [pendingResignations, setPendingResignations] = useState<any[]>([]);
  const [historyResignations, setHistoryResignations] = useState<any[]>([]);
  const [loadingPending, setLoadingPending] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState("");
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  // Pagination & Search
  const [search, setSearch] = useState("");
  const [pendingPage, setPendingPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [pendingTotalPages, setPendingTotalPages] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);

  // Approve confirmation
  const [approveTarget, setApproveTarget] = useState<any>(null);

  // Raise cancel/withdraw on a resignation
  const [cwTarget, setCwTarget] = useState<any>(null);
  const [cwOpen, setCwOpen] = useState(false);
  const [cwSubmitting, setCwSubmitting] = useState(false);

  const fetchPending = useCallback(async (page: number) => {
    setLoadingPending(true);
    try {
      const res = await getPendingDivisionErResignations({ page, limit, search: search.trim() || undefined });
      if (res?.success) {
        setPendingResignations(res.data);
        setPendingTotal(res.pagination?.total ?? res.data.length);
        setPendingTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error("Failed to load pending resignations:", err);
    } finally {
      setLoadingPending(false);
    }
  }, [limit, search]);

  const fetchHistory = useCallback(async (page: number) => {
    setLoadingHistory(true);
    try {
      const res = await getDivisionErResignations({ page, limit, search: search.trim() || undefined });
      if (res?.success) {
        setHistoryResignations(res.data);
        setHistoryTotal(res.pagination?.total ?? res.data.length);
        setHistoryTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error("Failed to load history resignations:", err);
    } finally {
      setLoadingHistory(false);
    }
  }, [limit, search]);

  useEffect(() => {
    if (!authData?.success) return;
    fetchPending(pendingPage);
    fetchHistory(historyPage);
  }, [authData?.success, pendingPage, historyPage, fetchPending, fetchHistory]);

  useEffect(() => {
    setPendingPage(1);
    setHistoryPage(1);
  }, [search, limit]);

  const handleReview = async (id: string) => {
    setProcessing(id);
    try {
      const res = await reviewResignationByDivisionEr(id);
      if (res.success) {
        toast.success("Resignation verified and forwarded to supervisor");
        // Auto switch tab to history to see the new record
        setActiveTab("history");
        // Refresh both lists to ensure data consistency
        fetchPending(pendingPage);
        fetchHistory(1);
      } else {
        toast.error(res.message || "Failed to process resignation");
      }
    } catch (err) {
      toast.error("An error occurred");
    } finally {
      setProcessing(null);
      setApproveTarget(null);
    }
  };

  const openCancelWithdraw = (r: any) => {
    setCwTarget(r);
    setCwOpen(true);
  };

  const handleCancelWithdraw = async (type: "CANCEL" | "WITHDRAW", reason: string) => {
    if (!cwTarget) return;
    setCwSubmitting(true);
    try {
      const res = await requestResignationCancelWithdraw(cwTarget.id, reason, type);
      if ((res as any)?.success) {
        toast.success(`Resignation ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} request submitted.`);
        setCwOpen(false);
        fetchPending(pendingPage);
        fetchHistory(historyPage);
      } else {
        toast.error((res as any)?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setCwSubmitting(false);
    }
  };

  const handleViewDocument = async (r: any) => {
    if (!r.resignationFileKey) return;
    try {
      setLoadingDocId(r.id);
      const blob = await getContractAllowanceLetterPdf(r.resignationFileKey);
      if (!blob || blob.size === 0) {
        toast.error("Document not available");
        return;
      }
      const url = URL.createObjectURL(blob);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(url);
      setPdfTitle(`Resignation Letter - ${r.employee?.fullName}`);
      setPdfModalOpen(true);
    } catch (err) {
      toast.error("Could not load document");
    } finally {
      setLoadingDocId(null);
    }
  };

  const closePdfModal = () => {
    setPdfModalOpen(false);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "PENDING_DIVISION_ER": return "bg-amber-50 text-amber-700 border-amber-200";
      case "PENDING_SUPERVISOR_APPROVAL": return "bg-blue-50 text-blue-700 border-blue-200";
      case "PENDING_DIVISION_HEAD_APPROVAL": return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "APPROVED": return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "REJECTED": return "bg-red-50 text-red-700 border-red-200";
      case "COMPLETED": return "bg-slate-100 text-slate-700 border-slate-200";
      default: return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  const ResignationList = ({ data }: { data: any[] }) => (
    <div className="overflow-x-auto border border-gray-200 rounded-lg">
      <Table className="text-sm">
        <TableHeader className="bg-gray-50 text-gray-600">
          <TableRow className="hover:bg-transparent border-none">
            <th className="px-4 py-3 text-left font-medium">Employee No</th>
            <th className="px-4 py-3 text-left font-medium">Employee Name</th>
            <th className="px-4 py-3 text-left font-medium">Proposed LWD</th>
            <th className="px-4 py-3 text-left font-medium">Reason</th>
            <th className="px-4 py-3 text-left font-medium text-center">Letter</th>
            <th className="px-4 py-3 text-left font-medium text-center">Status</th>
            <th className="px-4 py-3 text-right font-medium">Action</th>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((r) => (
            <TableRow key={r.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
              <TableCell className="px-4 py-3">
                <span className="font-medium text-gray-900">
                  {r.employee?.employeeNo || "—"}
                </span>
              </TableCell>
              <TableCell className="px-4 py-3">
                <span className="font-medium text-gray-900">
                  {r.employee?.fullName || "—"}
                </span>
              </TableCell>
              <TableCell className="px-4 py-3 text-gray-700">
                {new Date(r.proposedLwd).toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </TableCell>
              <TableCell className="px-4 py-3 text-gray-700 max-w-[200px]">
                <p className="truncate" title={r.reason}>"{r.reason}"</p>
              </TableCell>
              <TableCell className="px-4 py-3 text-center">
                {r.resignationFileKey ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleViewDocument(r)}
                    className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                    disabled={loadingDocId === r.id}
                  >
                    {loadingDocId === r.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                ) : (
                  <span className="text-gray-300">—</span>
                )}
              </TableCell>
              <TableCell className="px-4 py-3 text-center">
                <Badge variant="outline" className={`text-[10px] font-semibold tracking-tight px-2 py-0.5 whitespace-nowrap ${getStatusColor(r.status)}`}>
                  {r.status.replace(/_/g, ' ')}
                </Badge>
              </TableCell>
              <TableCell className="px-4 py-3 text-right">
                <div className="flex items-center justify-end gap-2">
                  {r.status === "PENDING_DIVISION_ER" && r.cancelWithdrawStatus !== "PENDING_APPROVAL" && (
                    <Button
                      onClick={() => setApproveTarget(r)}
                      disabled={processing === r.id}
                      className="h-8 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold px-4 rounded-full"
                    >
                      {processing === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Approve
                    </Button>
                  )}
                  {!TERMINAL_RESIGNATION_STATUSES.includes(r.status) && r.cancelWithdrawStatus !== "PENDING_APPROVAL" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openCancelWithdraw(r)}
                      className="h-8 px-4 rounded-full text-[10px] font-bold border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      Cancel / Withdraw
                    </Button>
                  )}
                  {r.cancelWithdrawStatus === "PENDING_APPROVAL" && (
                    <Badge variant="outline" className="text-[10px] font-semibold px-2 py-0.5 bg-amber-50 text-amber-700 border-amber-200 whitespace-nowrap">
                      {r.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Pending
                    </Badge>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );

  const reviewedResignations = historyResignations.filter((r) => r.status !== "CANCELLED");
  const cancelledResignations = historyResignations.filter((r) => r.status === "CANCELLED");

  return (
    <div className="max-w-6xl mx-auto space-y-6 p-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Resignation History</h1>
          <p className="text-slate-500 font-medium">Manage and verify employee resignation requests across the division.</p>
        </div>
        <div className="relative w-full md:w-80 group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
          <Input
            placeholder="Search employee..."
            className="pl-9 h-11 border-slate-200 focus:border-indigo-500 transition-all shadow-sm rounded-xl font-medium"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit">
          <TabsList className="bg-transparent h-auto p-0 gap-1 flex">
            <TabsTrigger value="pending" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-indigo-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
              Pending {pendingTotal > 0 && <Badge variant="secondary" className="ml-2 bg-indigo-50 text-indigo-700 border-indigo-100">{pendingTotal}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="history" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-emerald-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
              Reviewed {reviewedResignations.length > 0 && <Badge variant="secondary" className="ml-2 bg-emerald-50 text-emerald-700 border-emerald-100">{reviewedResignations.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="cancelled" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-amber-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
              Cancelled / Withdrawn {cancelledResignations.length > 0 && <Badge variant="secondary" className="ml-2 bg-amber-50 text-amber-700 border-amber-100">{cancelledResignations.length}</Badge>}
            </TabsTrigger>
          </TabsList>
        </div>

        <Card className="mt-8 border border-gray-200 shadow-sm rounded-2xl overflow-hidden bg-white flex flex-col p-5">
          <TabsContent value="pending" className="m-0 flex-1 flex flex-col outline-none">
            <div className="flex-1">
              {loadingPending ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Loader2 className="h-8 w-8 animate-spin text-indigo-500 mb-4" />
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                </div>
              ) : pendingResignations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                  <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center mb-4 shadow-sm border border-slate-100">
                    <CheckCircle2 className="h-8 w-8 text-emerald-400 opacity-20" />
                  </div>
                  <p className="text-slate-500 font-bold">No Pending Requests</p>
                  <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-tight">All resignations have been verified.</p>
                </div>
              ) : (
                <ResignationList data={pendingResignations} />
              )}
            </div>
            {pendingTotal > 0 && (
              <div className="p-4 border-t border-slate-50">
                <PaginationComponent
                  currentPage={pendingPage}
                  totalPages={pendingTotalPages}
                  itemsPerPage={limit}
                  totalItems={pendingTotal}
                  onPageChange={setPendingPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
                    setPendingPage(1);
                  }}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="m-0 flex-1 flex flex-col outline-none">
            <div className="flex-1">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-500 mb-4" />
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                </div>
              ) : reviewedResignations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                  <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center mb-4 shadow-sm border border-slate-100">
                    <Info className="h-8 w-8 text-slate-200" />
                  </div>
                  <p className="text-slate-500 font-medium">No Verified Records</p>
                </div>
              ) : (
                <ResignationList data={reviewedResignations} />
              )}
            </div>
            {historyTotal > 0 && (
              <div className="p-4 border-t border-slate-50">
                <PaginationComponent
                  currentPage={historyPage}
                  totalPages={historyTotalPages}
                  itemsPerPage={limit}
                  totalItems={historyTotal}
                  onPageChange={setHistoryPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
                    setHistoryPage(1);
                  }}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="cancelled" className="m-0 flex-1 flex flex-col outline-none">
            <div className="flex-1">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Loader2 className="h-8 w-8 animate-spin text-amber-500 mb-4" />
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                </div>
              ) : cancelledResignations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                  <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center mb-4 shadow-sm border border-slate-100">
                    <Info className="h-8 w-8 text-slate-200" />
                  </div>
                  <p className="text-slate-500 font-medium">No cancelled or withdrawn requests</p>
                </div>
              ) : (
                <ResignationList data={cancelledResignations} />
              )}
            </div>
            {historyTotal > 0 && (
              <div className="p-4 border-t border-slate-50">
                <PaginationComponent
                  currentPage={historyPage}
                  totalPages={historyTotalPages}
                  itemsPerPage={limit}
                  totalItems={historyTotal}
                  onPageChange={setHistoryPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
                    setHistoryPage(1);
                  }}
                />
              </div>
            )}
          </TabsContent>
        </Card>
      </Tabs>

      {/* PDF Viewer Modal */}
      {pdfModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closePdfModal} />
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="px-6 py-4 border-b flex items-center justify-between bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-lg bg-indigo-100 flex items-center justify-center">
                    <FileText className="h-4 w-4 text-indigo-600" />
                  </div>
                  <h3 className="font-bold text-gray-900">{pdfTitle}</h3>
                </div>
                <Button variant="ghost" size="sm" onClick={closePdfModal} className="rounded-full hover:bg-gray-200">
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <div className="flex-1 bg-slate-100">
                {pdfUrl && <iframe src={pdfUrl} className="w-full h-full border-0" />}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Approve Confirmation */}
      <Dialog open={!!approveTarget} onOpenChange={(open) => !open && !processing && setApproveTarget(null)}>
        <DialogContent className="bg-white max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <ThumbsUp className="h-5 w-5 text-blue-600" />
              Approve Resignation
            </DialogTitle>
            <DialogDescription>
              This will verify the resignation for <span className="font-semibold">{approveTarget?.employee?.fullName}</span> and forward it to the supervisor for approval.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setApproveTarget(null)} disabled={!!processing}>
              Cancel
            </Button>
            <Button
              onClick={() => handleReview(approveTarget.id)}
              disabled={!!processing}
              className="bg-blue-600 hover:bg-blue-700 text-white gap-2"
            >
              {processing === approveTarget?.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Confirm Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CancelWithdrawDialog
        open={cwOpen}
        onOpenChange={setCwOpen}
        submitting={cwSubmitting}
        subjectLabel={cwTarget ? `Resignation for ${cwTarget?.employee?.fullName ?? "this employee"}` : undefined}
        onSubmit={handleCancelWithdraw}
      />
    </div>
  );
}
