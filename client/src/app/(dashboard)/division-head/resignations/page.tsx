"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import {
    getPendingDivisionHeadResignations,
    reviewResignationByDivisionHead,
    getDivisionHeadResignations,
    getResignationCancelWithdrawals,
    approveResignationCancelWithdraw,
    rejectResignationCancelWithdraw,
    requestResignationCancelWithdraw,
} from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Calendar, Eye, Search, CheckCircle2, Info, FileText, Check, X, User, ThumbsUp, ThumbsDown, Ban, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { getContractAllowanceLetterPdf } from "@/api/hris";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";

const TERMINAL_RESIGNATION_STATUSES = ["APPROVED", "REJECTED", "CANCELLED"];
const CANCEL_WITHDRAW_ROLE_LABELS: Record<string, string> = {
    EMPLOYEE: "Employee/Supervisor",
    DIVISION_HEAD: "Division Head",
    DIVISION_ER: "Division ER",
    HR_OPS: "HR Ops",
    HR_MANAGER: "HR Manager",
    HRBP: "HRBP",
    HRBP_HEAD: "HRBP Head",
};

export default function DivisionHeadResignationsPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [activeTab, setActiveTab] = useState("pending");
    const [pendingResignations, setPendingResignations] = useState<any[]>([]);
    const [historyResignations, setHistoryResignations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState<string | null>(null);
    const [historyStatusFilter, setHistoryStatusFilter] = useState<"ALL" | "APPROVED" | "REJECTED">("ALL");

    // Modal & PDF state
    const [selectedResignation, setSelectedResignation] = useState<any | null>(null);
    const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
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

    // Cancel/withdraw — pending + decided, paginated server-side
    const [cwData, setCwData] = useState<any[]>([]);
    const [cwTotal, setCwTotal] = useState(0);
    const [cwTotalPages, setCwTotalPages] = useState(1);
    const [cwPage, setCwPage] = useState(1);
    const [cwLoading, setCwLoading] = useState(true);

    // Raise cancel/withdraw on behalf of a pending resignation
    const [cwTarget, setCwTarget] = useState<any>(null);
    const [cwOpen, setCwOpen] = useState(false);
    const [cwSubmitting, setCwSubmitting] = useState(false);

    // Approve/reject a pending cancel/withdraw request
    const [cwDecision, setCwDecision] = useState<{ item: any; type: "APPROVE" | "REJECT" } | null>(null);
    const [cwDecisionComment, setCwDecisionComment] = useState("");
    const [cwDecisionSubmitting, setCwDecisionSubmitting] = useState(false);

    const fetchCancelWithdrawals = useCallback(async (page: number) => {
        setCwLoading(true);
        try {
            const res = await getResignationCancelWithdrawals({ page, limit, search: search.trim() || undefined });
            if (res?.success) {
                setCwData(res.data);
                setCwTotal(res.pagination?.total ?? 0);
                setCwTotalPages(res.pagination?.totalPages ?? 1);
            }
        } catch (err) {
            console.error("Failed to load cancel/withdraw requests:", err);
        } finally {
            setCwLoading(false);
        }
    }, [limit, search]);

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
                toast.success(`Resignation ${type === "WITHDRAW" ? "withdrawn" : "cancelled"}.`);
                setCwOpen(false);
                fetchPending(pendingPage);
                fetchCancelWithdrawals(cwPage);
            } else {
                toast.error((res as any)?.message ?? "Failed to submit request");
            }
        } catch (err: any) {
            toast.error(err?.message ?? "Failed to submit request");
        } finally {
            setCwSubmitting(false);
        }
    };

    const openCwDecision = (item: any, type: "APPROVE" | "REJECT") => {
        setCwDecision({ item, type });
        setCwDecisionComment("");
    };

    const handleCwDecision = async () => {
        if (!cwDecision) return;
        setCwDecisionSubmitting(true);
        try {
            const fn = cwDecision.type === "APPROVE" ? approveResignationCancelWithdraw : rejectResignationCancelWithdraw;
            const res = await fn(cwDecision.item.id, cwDecisionComment);
            if ((res as any)?.success) {
                toast.success(`Cancel/withdraw request ${cwDecision.type === "APPROVE" ? "approved" : "rejected"}.`);
                setCwDecision(null);
                fetchPending(pendingPage);
                fetchHistory(historyPage);
                fetchCancelWithdrawals(cwPage);
            } else {
                toast.error((res as any)?.message ?? "Failed to submit decision");
            }
        } catch (err: any) {
            toast.error(err?.message ?? "Failed to submit decision");
        } finally {
            setCwDecisionSubmitting(false);
        }
    };

    const fetchPending = useCallback(async (page: number) => {
        setLoading(true);
        try {
            const res = await getPendingDivisionHeadResignations({ page, limit, search: search.trim() || undefined });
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
            const res = await getDivisionHeadResignations({ page, limit, search: search.trim() || undefined });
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
        else if (activeTab === "history") fetchHistory(historyPage);
        else fetchCancelWithdrawals(cwPage);
    }, [authData?.success, activeTab, pendingPage, historyPage, cwPage, fetchPending, fetchHistory, fetchCancelWithdrawals]);

    useEffect(() => {
        setPendingPage(1);
        setHistoryPage(1);
        setCwPage(1);
    }, [search, limit]);

    const handleReview = async (id: string, action: "APPROVE" | "REJECT") => {
        setProcessing(id);
        try {
            const res = await reviewResignationByDivisionHead(id, { action });
            if (res.success) {
                toast.success(`Resignation ${action === "APPROVE" ? "approved and forwarded to HR Ops" : "rejected"}`);
                setIsReviewModalOpen(false);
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

    const openReviewModal = (r: any) => {
        setSelectedResignation(r);
        setIsReviewModalOpen(true);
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
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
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

                        <th className="px-4 py-3 text-left font-medium">Confirmed Dates</th>
                        <th className="px-4 py-3 text-left font-medium">Status</th>
                        <th className="px-4 py-3 text-center font-medium">Letter</th>
                        {showAction && <th className="px-4 py-3 text-right font-medium">Action</th>}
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

                            <TableCell className="px-4 py-3">
                                <div className="flex flex-col gap-1 text-xs text-slate-700">
                                    <div className="font-medium">
                                        LWD: {r.confirmedLwd ? new Date(r.confirmedLwd).toLocaleDateString() : '—'}
                                    </div>
                                    <div className="font-medium">
                                        EFF: {r.effectiveDate ? new Date(r.effectiveDate).toLocaleDateString() : '—'}
                                    </div>
                                </div>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-left">
                                <Badge variant="outline" className={`text-[10px] font-semibold px-3 py-0.5 whitespace-nowrap ${getStatusColor(r.status)}`}>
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
                                        title="View Record"
                                        disabled={loadingDocId === r.id}
                                    >
                                        {loadingDocId === r.id ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <Eye className="h-4 w-4" />
                                        )}
                                    </Button>
                                ) : (
                                    <span className="text-gray-300">—</span>
                                )}
                            </TableCell>
                            {showAction && (
                                <TableCell className="px-4 py-3 text-right">
                                    <div className="flex items-center justify-end gap-2">
                                        {r.status === "PENDING_DIVISION_HEAD_APPROVAL" && r.cancelWithdrawStatus !== "PENDING_APPROVAL" && (
                                            <Button
                                                size="sm"
                                                onClick={() => openReviewModal(r)}
                                                disabled={processing === r.id}
                                                className="h-8 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-full text-[10px] font-bold shadow-sm transition-all active:scale-95"
                                            >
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
                            )}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );

    const filteredHistory = historyResignations.filter(r => {
        if (historyStatusFilter === "ALL") return true;
        return r.status === historyStatusFilter;
    });

    return (
        <div className="max-w-6xl mx-auto space-y-6 p-6">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">Division Oversight</h1>
                    <p className="text-slate-500 text-sm font-medium">Monitor and provide final division-level approval for resignation requests.</p>
                </div>
                <div className="relative w-full md:w-80 group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                    <Input
                        placeholder="Search employee..."
                        className="pl-9 h-11 border-slate-200 focus:border-indigo-500 transition-all shadow-sm rounded-xl bg-white font-medium"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit">
                    <TabsList className="bg-transparent h-auto p-0 gap-1 flex">
                        <TabsTrigger
                            value="pending"
                            className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-indigo-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10"
                        >
                            <div className="flex items-center gap-2">
                                <span>Pending</span>
                                {pendingTotal > 0 && (
                                    <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-[9px] font-semibold">
                                        {pendingTotal}
                                    </span>
                                )}
                            </div>
                        </TabsTrigger>
                        <TabsTrigger
                            value="history"
                            className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-emerald-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10"
                        >
                            <div className="flex items-center gap-2">
                                <span>Reviewed</span>
                                {historyTotal > 0 && (
                                    <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[9px] font-semibold">
                                        {historyTotal}
                                    </span>
                                )}
                            </div>
                        </TabsTrigger>
                        <TabsTrigger
                            value="cancelWithdraw"
                            className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-amber-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10"
                        >
                            <div className="flex items-center gap-2">
                                <span>Cancel/Withdraw</span>
                                {cwTotal > 0 && (
                                    <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-amber-50 text-amber-700 text-[9px] font-semibold">
                                        {cwTotal}
                                    </span>
                                )}
                            </div>
                        </TabsTrigger>
                    </TabsList>
                </div>

                <Card className="mt-8 border border-gray-200 shadow-sm rounded-2xl overflow-hidden bg-white flex flex-col p-5">
                    <TabsContent value="pending" className="m-0 flex-1 flex flex-col outline-none">
                        <div className="flex-1">
                            {loading && activeTab === "pending" ? (
                                <div className="flex flex-col items-center justify-center py-10">
                                    <Loader2 className="h-8 w-8 animate-spin text-indigo-500 mb-4" />
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                                </div>
                            ) : pendingResignations.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                                    <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center mb-4 shadow-sm border border-slate-100">
                                        <CheckCircle2 className="h-8 w-8 text-emerald-400 opacity-25" />
                                    </div>
                                    <p className="text-slate-500 font-bold text-sm">Workflow Complete</p>
                                    <p className="text-xs text-slate-400 mt-1">No resignations are currently awaiting your signature.</p>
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
                        <div className="px-6 py-4 border-b border-slate-50 flex items-center justify-end gap-2 bg-slate-50/30">
                            <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider mr-2">Filter View:</span>
                            <div className="flex items-center bg-white p-1 rounded-lg border border-slate-200 shadow-sm">
                                {["ALL", "APPROVED", "REJECTED"].map((s) => (
                                    <button
                                        key={s}
                                        onClick={() => setHistoryStatusFilter(s as any)}
                                        className={`px-3 py-1 rounded-md text-[9px] font-bold transition-all ${historyStatusFilter === s
                                                ? s === "APPROVED" ? "bg-emerald-600 text-white shadow-sm" : s === "REJECTED" ? "bg-red-600 text-white shadow-sm" : "bg-slate-900 text-white shadow-sm"
                                                : "text-slate-500 hover:bg-slate-50"
                                            }`}
                                    >
                                        {s}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="flex-1">
                            {loading && activeTab === "history" ? (
                                <div className="flex flex-col items-center justify-center py-10">
                                    <Loader2 className="h-8 w-8 animate-spin text-emerald-500 mb-4" />
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                                </div>
                            ) : filteredHistory.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                                    <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center mb-4 shadow-sm border border-slate-100">
                                        <Info className="h-8 w-8 text-slate-200" />
                                    </div>
                                    <p className="text-slate-500 font-medium text-sm">No records found</p>
                                    <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold tracking-tighter">Try adjusting your filters</p>
                                </div>
                            ) : (
                                <ResignationList data={filteredHistory} showAction={false} />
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

                    <TabsContent value="cancelWithdraw" className="m-0 flex-1 flex flex-col outline-none">
                        <div className="flex-1">
                            {cwLoading ? (
                                <div className="flex flex-col items-center justify-center py-10">
                                    <Loader2 className="h-8 w-8 animate-spin text-amber-500 mb-4" />
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Fetching Data...</p>
                                </div>
                            ) : cwData.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10 bg-slate-50/20 rounded-xl">
                                    <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center mb-4 shadow-sm border border-slate-100">
                                        <XCircle className="h-8 w-8 text-slate-200" />
                                    </div>
                                    <p className="text-slate-500 font-bold text-sm">No cancel/withdraw requests</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto border border-gray-200 rounded-lg">
                                    <Table className="text-sm">
                                        <TableHeader className="bg-gray-50 text-gray-600">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <th className="px-4 py-3 text-left font-medium">Employee</th>
                                                <th className="px-4 py-3 text-left font-medium">Type</th>
                                                <th className="px-4 py-3 text-left font-medium">Reason</th>
                                                <th className="px-4 py-3 text-left font-medium">Requested By</th>
                                                <th className="px-4 py-3 text-left font-medium">Status</th>
                                                <th className="px-4 py-3 text-left font-medium">Decided By</th>
                                                <th className="px-4 py-3 text-right font-medium">Actions</th>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {cwData.map((r: any) => {
                                                const isPending = r?.cancelWithdrawStatus === "PENDING_APPROVAL";
                                                return (
                                                    <TableRow key={r.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                                                        <TableCell className="px-4 py-3">
                                                            <span className="font-medium text-gray-900">{r?.employee?.fullName ?? "—"}</span>
                                                        </TableCell>
                                                        <TableCell className="px-4 py-3">
                                                            <Badge variant="outline" className={`text-[10px] font-semibold px-2 py-0.5 ${r?.cancelWithdrawType === "WITHDRAW" ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>
                                                                {r?.cancelWithdrawType === "WITHDRAW" ? "Withdraw" : "Cancel"}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell className="px-4 py-3 max-w-[220px]">
                                                            <p className="text-xs text-gray-600 truncate" title={r?.cancelWithdrawReason}>{r?.cancelWithdrawReason ?? "—"}</p>
                                                        </TableCell>
                                                        <TableCell className="px-4 py-3 text-xs text-gray-600">
                                                            {r?.cancelWithdrawRequestedBy?.name ?? "—"}
                                                            {r?.cancelWithdrawRequestedBy?.role && (
                                                                <span className="text-gray-400"> ({CANCEL_WITHDRAW_ROLE_LABELS[r.cancelWithdrawRequestedBy.role] ?? r.cancelWithdrawRequestedBy.role})</span>
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="px-4 py-3">
                                                            {isPending ? (
                                                                <Badge variant="outline" className="text-[10px] font-semibold px-2 py-0.5 bg-amber-50 text-amber-700 border-amber-200">
                                                                    Pending Approval
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="outline" className="text-[10px] font-semibold px-2 py-0.5 bg-slate-100 text-slate-600 border-slate-200">
                                                                    {r?.status?.replace(/_/g, " ")}
                                                                </Badge>
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="px-4 py-3 text-xs text-gray-600">
                                                            {isPending ? "—" : (r?.cancelWithdrawDecisionBy?.name ?? "—")}
                                                        </TableCell>
                                                        <TableCell className="px-4 py-3 text-right">
                                                            {isPending && (
                                                                <div className="flex items-center justify-end gap-2">
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-7 px-3 rounded-full text-[10px] font-bold border-slate-200 text-slate-700 hover:bg-slate-50"
                                                                        onClick={() => openCwDecision(r, "REJECT")}
                                                                    >
                                                                        Reject
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-7 px-3 rounded-full text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white"
                                                                        onClick={() => openCwDecision(r, "APPROVE")}
                                                                    >
                                                                        Approve
                                                                    </Button>
                                                                </div>
                                                            )}
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </div>
                        {cwTotal > 0 && (
                            <div className="p-4 border-t border-slate-50">
                                <PaginationComponent
                                    currentPage={cwPage}
                                    totalPages={cwTotalPages}
                                    itemsPerPage={limit}
                                    totalItems={cwTotal}
                                    onPageChange={setCwPage}
                                    onItemsPerPageChange={(v) => {
                                        setLimit(v);
                                        setCwPage(1);
                                    }}
                                />
                            </div>
                        )}
                    </TabsContent>
                </Card>
            </Tabs>

            {/* Review Dialog */}
            <Dialog open={isReviewModalOpen} onOpenChange={setIsReviewModalOpen}>
                <DialogContent className="max-w-2xl p-0 overflow-hidden border-slate-200 shadow-2xl rounded-3xl bg-white flex flex-col max-h-[92vh]">
                    <div className="px-8 py-6 border-b border-slate-100 bg-white shrink-0">
                        <div className="space-y-1">
                            <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold px-2 py-0.5 rounded-md text-[10px] mb-2 w-fit">
                                Final Review Stage: Division Head
                            </Badge>
                            <DialogTitle className="text-xl font-bold text-slate-900 tracking-tight">
                                Resignation Decision
                            </DialogTitle>
                            <DialogDescription className="text-sm text-slate-500 font-medium">
                                Provide final approval for {selectedResignation?.employee?.fullName}
                            </DialogDescription>
                        </div>
                    </div>

                    <div className="flex-grow overflow-y-auto px-8 py-8 space-y-8">
                        {/* Employee Card */}
                        <div className="flex items-center gap-4 p-5 bg-slate-50 border border-slate-100 rounded-2xl">
                            <div className="h-12 w-12 rounded-xl bg-slate-900 flex items-center justify-center text-white font-bold text-lg shrink-0 shadow-inner">
                                {selectedResignation?.employee?.fullName?.charAt(0) || 'U'}
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900">{selectedResignation?.employee?.fullName}</p>
                                <p className="text-xs font-medium text-slate-500 mt-0.5">{selectedResignation?.employee?.employeeNo} · {selectedResignation?.employee?.designation?.title}</p>
                            </div>
                        </div>

                        {/* Dates Grid */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 bg-white border border-slate-100 rounded-2xl shadow-sm">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Confirmed LWD</p>
                                <p className="text-sm font-bold text-slate-900">
                                    {selectedResignation?.confirmedLwd ? new Date(selectedResignation.confirmedLwd).toLocaleDateString(undefined, { dateStyle: 'long' }) : '—'}
                                </p>
                            </div>
                            <div className="p-4 bg-white border border-slate-100 rounded-2xl shadow-sm">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Effective Date</p>
                                <p className="text-sm font-bold text-slate-900">
                                    {selectedResignation?.effectiveDate ? new Date(selectedResignation.effectiveDate).toLocaleDateString(undefined, { dateStyle: 'long' }) : '—'}
                                </p>
                            </div>
                        </div>

                        {/* Reason Section */}
                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-indigo-500" />
                                <h4 className="text-xs font-bold text-slate-700">Resignation Reason</h4>
                            </div>
                            <div className="p-5 bg-indigo-50/50 border border-indigo-100 rounded-2xl relative overflow-hidden">
                                <p className="text-xs font-medium text-slate-700 italic leading-relaxed">
                                    "{selectedResignation?.reason || 'No reason specified.'}"
                                </p>
                            </div>
                        </div>

                        {/* Previous Approval Comments */}
                        {selectedResignation?.supervisorComment && (
                            <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                    <User className="h-4 w-4 text-slate-400" />
                                    <h4 className="text-xs font-bold text-slate-700">Supervisor Comment</h4>
                                </div>
                                <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                                        {selectedResignation.supervisorComment}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="px-8 py-5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-end gap-3 shrink-0">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleReview(selectedResignation.id, "REJECT")}
                            disabled={processing !== null}
                            className="h-10 text-slate-500 hover:text-red-700 hover:bg-red-50 font-bold px-6 rounded-xl text-xs transition-all"
                        >
                            <ThumbsDown className="h-3.5 w-3.5 mr-2" />
                            Reject Application
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => handleReview(selectedResignation.id, "APPROVE")}
                            disabled={processing !== null}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white h-10 rounded-xl text-xs font-bold px-8 shadow-lg shadow-indigo-100 transition-all flex items-center gap-2 active:scale-[0.98]"
                        >
                            {processing === selectedResignation?.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ThumbsUp className="h-3.5 w-3.5 mr-1" />}
                            Grant Final Approval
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

            <CancelWithdrawDialog
                open={cwOpen}
                onOpenChange={setCwOpen}
                submitting={cwSubmitting}
                subjectLabel={cwTarget ? `Resignation for ${cwTarget?.employee?.fullName ?? "this employee"}` : undefined}
                onSubmit={handleCancelWithdraw}
            />

            <Dialog open={!!cwDecision} onOpenChange={(open) => !open && !cwDecisionSubmitting && setCwDecision(null)}>
                <DialogContent className="bg-white max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-lg font-bold">
                            {cwDecision?.type === "APPROVE" ? (
                                <><Ban className="h-5 w-5 text-rose-600" /> Approve {cwDecision?.item?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"}</>
                            ) : (
                                <><XCircle className="h-5 w-5 text-slate-600" /> Reject {cwDecision?.item?.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Request</>
                            )}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <p className="text-sm text-gray-600">
                            {cwDecision?.type === "APPROVE"
                                ? `This will mark the resignation for ${cwDecision?.item?.employee?.fullName ?? "this employee"} as cancelled.`
                                : `The request will be rejected and the resignation returns to its previous state.`}
                        </p>
                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-gray-700">Comment (optional)</label>
                            <textarea
                                value={cwDecisionComment}
                                onChange={(e) => setCwDecisionComment(e.target.value)}
                                placeholder="Add any comments..."
                                rows={3}
                                className="w-full p-3 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all resize-none"
                            />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setCwDecision(null)} disabled={cwDecisionSubmitting}>
                            Close
                        </Button>
                        <Button
                            onClick={handleCwDecision}
                            disabled={cwDecisionSubmitting}
                            className={cwDecision?.type === "APPROVE" ? "bg-rose-600 hover:bg-rose-700 text-white gap-2" : "bg-slate-600 hover:bg-slate-700 text-white gap-2"}
                        >
                            {cwDecisionSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : cwDecision?.type === "APPROVE" ? <Ban className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                            {cwDecision?.type === "APPROVE" ? "Approve" : "Reject"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
