"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { getPendingSupervisorResignations, reviewResignationBySupervisor, getSupervisorResignations, requestResignationCancelWithdraw } from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Calendar, Eye, Search, CheckCircle2, Info, FileText, X, User } from "lucide-react";
import toast from "react-hot-toast";
import { getContractAllowanceLetterPdf } from "@/api/hris";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";

const TERMINAL_RESIGNATION_STATUSES = ["APPROVED", "REJECTED", "CANCELLED"];

export default function SupervisorResignationsPage() {
  const { data: authData, loading: authLoading } = useAuthMe(true);
  const [activeTab, setActiveTab] = useState("pending");
  const [pendingResignations, setPendingResignations] = useState<any[]>([]);
  const [historyResignations, setHistoryResignations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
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

  // Modal form states
  const [selectedResignation, setSelectedResignation] = useState<any | null>(null);
  const [confirmedLwd, setConfirmedLwd] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [comment, setComment] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Raise cancel/withdraw on a resignation
  const [cwTarget, setCwTarget] = useState<any>(null);
  const [cwOpen, setCwOpen] = useState(false);
  const [cwSubmitting, setCwSubmitting] = useState(false);

  const fetchPending = useCallback(async (page: number) => {
    setLoading(true);
    try {
      const res = await getPendingSupervisorResignations({ page, limit, search: search.trim() || undefined });
      if (res?.success) {
        setPendingResignations(res.data);
        setPendingTotal(res.pagination?.total ?? res.data.length);
        setPendingTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error("Failed to load pending resignations:", err);
    } finally {
      setLoading(false);
    }
  }, [limit, search]);

  const fetchHistory = useCallback(async (page: number) => {
    setLoading(true);
    try {
      const res = await getSupervisorResignations({ page, limit, search: search.trim() || undefined });
      if (res?.success) {
        setHistoryResignations(res.data);
        setHistoryTotal(res.pagination?.total ?? res.data.length);
        setHistoryTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error("Failed to load history resignations:", err);
    } finally {
      setLoading(false);
    }
  }, [limit, search]);

  useEffect(() => {
    if (!authData?.success) return;
    if (activeTab === "pending") fetchPending(pendingPage);
    else fetchHistory(historyPage);
  }, [authData?.success, activeTab, pendingPage, historyPage, fetchPending, fetchHistory]);

  // Fetch the count for the non-active tab on initial load
  useEffect(() => {
    if (!authData?.success) return;
    
    if (activeTab === "pending") {
      getSupervisorResignations({ page: 1, limit: 1 }).then(res => {
        if (res?.success) {
          setHistoryTotal(res.pagination?.total ?? res.data.length);
        }
      });
    } else {
      getPendingSupervisorResignations({ page: 1, limit: 1 }).then(res => {
        if (res?.success) {
          setPendingTotal(res.pagination?.total ?? res.data.length);
        }
      });
    }
  }, [authData?.success]); // Run once on mount when auth is successful

  useEffect(() => {
    setPendingPage(1);
    setHistoryPage(1);
  }, [search, limit]);

  const openApprovalModal = (r: any) => {
    setSelectedResignation(r);
    setConfirmedLwd(r.proposedLwd ? new Date(r.proposedLwd).toISOString().split('T')[0] : "");
    setEffectiveDate(r.proposedLwd ? new Date(r.proposedLwd).toISOString().split('T')[0] : "");
    setComment("");
    setIsModalOpen(true);
  };

  const handleReview = async (action: "APPROVE" | "REJECT") => {
    if (!selectedResignation) return;
    if (action === "APPROVE" && !confirmedLwd) {
      toast.error("Please confirm the Last Working Day");
      return;
    }

    setProcessing(selectedResignation.id);
    try {
      const res = await reviewResignationBySupervisor(selectedResignation.id, {
        action,
        confirmedLwd: action === "APPROVE" ? new Date(confirmedLwd).toISOString() : new Date().toISOString(),
        effectiveDate: action === "APPROVE" ? new Date(effectiveDate).toISOString() : new Date().toISOString(),
        comment
      });

      if (res.success) {
        toast.success(`Resignation ${action === "APPROVE" ? "approved and forwarded to Division Head" : "rejected"}`);
        setIsModalOpen(false);
        setActiveTab("history");
        setHistoryPage(1);
      } else {
        toast.error(res.message || "Failed to process resignation");
      }
    } catch (err) {
      toast.error("An error occurred");
    } finally {
      setProcessing(null);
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
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  const ResignationList = ({ data, showAction = true }: { data: any[], showAction?: boolean }) => (
    <div className="overflow-x-auto border border-gray-200 rounded-lg">
      <Table className="text-sm">
        <TableHeader className="bg-gray-50 text-gray-600">
          <TableRow className="hover:bg-transparent border-none">
            <th className="px-4 py-3 text-left font-medium">Employee No</th>
            <th className="px-4 py-3 text-left font-medium">Employee Name</th>
            <th className="px-4 py-3 text-left font-medium">Proposed LWD</th>
            <th className="px-4 py-3 text-left font-medium">Confirmed Dates</th>
            <th className="px-4 py-3 text-left font-medium">Status</th>
            <th className="px-4 py-3 text-center font-medium">Letter</th>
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
              <TableCell className="px-4 py-3">
                {!showAction ? (
                  <div className="flex flex-col gap-1 text-xs">
                    <div className="font-medium text-slate-600">
                      LWD: {r.confirmedLwd ? new Date(r.confirmedLwd).toLocaleDateString() : '—'}
                    </div>
                    <div className="font-medium text-slate-600">
                      EFF: {r.effectiveDate ? new Date(r.effectiveDate).toLocaleDateString() : '—'}
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 italic">Review required</span>
                )}
              </TableCell>
              <TableCell className="px-4 py-3 text-left">
                <Badge variant="outline" className={`text-[10px] font-semibold px-2 py-0.5 whitespace-nowrap ${getStatusColor(r.status)}`}>
                  {r.status.replace(/_/g, ' ')}
                </Badge>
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
              <TableCell className="px-4 py-3 text-right">
                <div className="flex items-center justify-end gap-2">
                  {r.status === "PENDING_SUPERVISOR_APPROVAL" && r.cancelWithdrawStatus !== "PENDING_APPROVAL" && (
                    <Button
                      onClick={() => openApprovalModal(r)}
                      disabled={processing === r.id}
                      className="h-8 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold px-4 rounded-full"
                    >
                      {processing === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Review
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

  const approvedResignations = historyResignations.filter((r) => r.status !== "CANCELLED");
  const cancelledResignations = historyResignations.filter((r) => r.status === "CANCELLED");

  return (
    <div className="max-w-6xl mx-auto space-y-6 p-6">
      <ExecutiveApprovalPageHeader
        title="Resignation Approvals"
        description="Review and coordinate exit processes for subordinate resignation requests."
      >
        <div className="relative w-full md:w-80 group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
          <Input
            placeholder="Search subordinate..."
            className="pl-9 h-11 border-slate-200 focus:border-blue-500 transition-all shadow-sm rounded-xl font-medium bg-white"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </ExecutiveApprovalPageHeader>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit">
          <TabsList className="bg-transparent h-auto p-0 gap-1 flex">
            <TabsTrigger value="pending" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-blue-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
              Pending {pendingTotal > 0 && <Badge variant="secondary" className="ml-2 bg-blue-50 text-blue-700 border-blue-100">{pendingTotal}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="history" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-emerald-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
              Approved {approvedResignations.length > 0 && <Badge variant="secondary" className="ml-2 bg-emerald-50 text-emerald-700 border-emerald-100">{approvedResignations.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="cancelled" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-amber-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
              Cancelled / Withdrawn {cancelledResignations.length > 0 && <Badge variant="secondary" className="ml-2 bg-amber-50 text-amber-700 border-amber-100">{cancelledResignations.length}</Badge>}
            </TabsTrigger>
          </TabsList>
        </div>

        <Card className="mt-8 border border-gray-200 shadow-sm rounded-2xl overflow-hidden bg-white flex flex-col p-5">
          <TabsContent value="pending" className="m-0 flex-1 flex flex-col outline-none">
            <div className="flex-1">
              {loading && activeTab === "pending" ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-500 mb-4" />
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                </div>
              ) : pendingResignations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                  <CheckCircle2 className="h-10 w-10 text-slate-200 mb-3" />
                  <p className="text-slate-900 font-semibold tracking-tight uppercase text-[11px]">Queue Clear</p>
                  <p className="text-xs text-slate-400 mt-1">No applications are awaiting your review.</p>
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
              {loading && activeTab === "history" ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-500 mb-4" />
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                </div>
              ) : approvedResignations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                  <Info className="h-8 w-8 text-slate-200 mb-2" />
                  <p className="text-slate-500 font-medium">No records found</p>
                </div>
              ) : (
                <ResignationList data={approvedResignations} showAction={false} />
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
              {loading && activeTab === "cancelled" ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="h-8 w-8 animate-spin text-amber-500 mb-4" />
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                </div>
              ) : cancelledResignations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                  <Info className="h-8 w-8 text-slate-200 mb-2" />
                  <p className="text-slate-500 font-medium">No cancelled or withdrawn requests</p>
                </div>
              ) : (
                <ResignationList data={cancelledResignations} showAction={false} />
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

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden border-slate-200 shadow-2xl rounded-3xl bg-white flex flex-col max-h-[92vh]">
          <div className="px-8 py-6 border-b border-slate-100 bg-white shrink-0">
            <div className="space-y-1">
              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 font-semibold px-2 py-0.5 rounded-md text-[10px] mb-2 w-fit">
                Review Stage: Supervisor
              </Badge>
              <DialogTitle className="text-xl font-bold text-slate-900 tracking-tight">
                Resignation Review
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-500 font-medium">
                Evaluating request for {selectedResignation?.employee?.fullName}
              </DialogDescription>
            </div>
          </div>

          <div className="flex-grow overflow-y-auto px-8 py-8 space-y-10">
            {/* Employee Section */}
            <section className="space-y-4">
              <div className="flex items-center gap-3">
                <User className="h-4 w-4 text-blue-500" />
                <h3 className="text-xs font-semibold text-slate-600">Employee Information</h3>
              </div>
              <div className="flex items-center gap-4 p-5 bg-slate-50 border border-slate-100 rounded-2xl">
                <div className="h-12 w-12 rounded-xl bg-slate-900 flex items-center justify-center text-white font-bold text-lg shrink-0 shadow-inner">
                  {selectedResignation?.employee?.fullName?.charAt(0) || 'U'}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">{selectedResignation?.employee?.fullName}</p>
                  <p className="text-xs font-medium text-slate-500 mt-0.5">{selectedResignation?.employee?.employeeNo}</p>
                </div>
              </div>
            </section>

            {/* Request Details */}
            <section className="space-y-4">
              <div className="flex items-center gap-3">
                <Calendar className="h-4 w-4 text-blue-500" />
                <h3 className="text-xs font-semibold text-slate-600">Resignation Details</h3>
              </div>
              <div className="grid grid-cols-1 gap-4">
                <div className="p-5 bg-white border border-slate-100 rounded-2xl shadow-sm flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Proposed LWD</span>
                  <span className="text-sm font-bold text-slate-900">
                    {selectedResignation?.proposedLwd ? new Date(selectedResignation.proposedLwd).toLocaleDateString(undefined, { dateStyle: 'long' }) : '—'}
                  </span>
                </div>
                
                <div className="p-6 bg-slate-900 text-slate-300 border border-slate-800 rounded-2xl space-y-3 shadow-lg relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-3 opacity-10">
                        <FileText className="h-12 w-12 text-white" />
                    </div>
                    <h4 className="text-[10px] font-semibold text-slate-500">Employee Feedback / Reason</h4>
                    <p className="text-xs font-medium italic leading-relaxed">
                        "{selectedResignation?.reason || 'No reason provided.'}"
                    </p>
                </div>
              </div>
            </section>

            {/* Supervisor Form */}
            <section className="space-y-6 pt-4 border-t border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-pulse"></div>
                <h3 className="text-xs font-semibold text-blue-600">Required Supervisor Evaluation</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700 ml-1">Confirmed Last Working Day</Label>
                  <Input
                    type="date"
                    value={confirmedLwd}
                    onChange={(e) => setConfirmedLwd(e.target.value)}
                    className="h-10 border-slate-200 focus:border-blue-500 rounded-xl bg-white font-medium text-slate-700 transition-all text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700 ml-1">Effective Date</Label>
                  <Input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="h-10 border-slate-200 focus:border-blue-500 rounded-xl bg-white font-medium text-slate-700 transition-all text-sm"
                  />
                </div>
              </div>
 
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700 ml-1">Supervisor Justification / Notes</Label>
                <Textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Provide internal feedback for this decision..."
                  className="border-slate-200 focus:border-blue-500 rounded-xl bg-white font-medium min-h-[100px] text-sm transition-all p-4 leading-relaxed"
                />
                <p className="text-[10px] font-medium italic text-slate-400 leading-tight">
                  * Note: These comments are for internal review by HR and Division Heads.
                </p>
              </div>
            </section>
          </div>

          <div className="px-8 py-5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-end gap-3 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleReview("REJECT")}
              disabled={processing !== null}
              className="h-9 text-slate-400 hover:text-red-700 hover:bg-red-50 font-semibold px-5 rounded-lg text-sm"
            >
              Reject
            </Button>
            <Button
              size="sm"
              onClick={() => handleReview("APPROVE")}
              disabled={processing !== null}
              className="bg-blue-600 hover:bg-blue-700 text-white h-9 rounded-lg text-sm font-semibold px-8 shadow-md transition-all flex items-center gap-2 active:scale-[0.98]"
            >
              {processing === selectedResignation?.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Approve & Forward"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    {/* PDF Viewer Modal */}
    {pdfModalOpen && (
      <ModalPortal>
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closePdfModal} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b flex items-center justify-between bg-gray-50">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-blue-100 flex items-center justify-center">
                  <FileText className="h-4 w-4 text-blue-600" />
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