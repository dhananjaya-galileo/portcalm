"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { getVisaCancellationBatches, approveVisaCancellationBatch, getVisaCancellationBatchPdf } from "@/api/hris";
import { listUserDocuments, getUserDocumentViewUrl } from "@/api/user-documents";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Calendar, User, CheckCircle2, FileSignature, Search, Download, Globe, AlertCircle, Eye, ThumbsUp, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

export default function GmVisaCancellationApprovalPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [batches, setBatches] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [processing, setProcessing] = useState<string | null>(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    // Approval Modal State
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedBatch, setSelectedBatch] = useState<any | null>(null);
    const [signatureFile, setSignatureFile] = useState<File | null>(null);
    const [fetchedSignature, setFetchedSignature] = useState<any>(null);
    const [useExistingSignature, setUseExistingSignature] = useState(true);
    const [sigLoading, setSigLoading] = useState(false);

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const res = await getVisaCancellationBatches({
                page: currentPage,
                limit
            });
            if (res?.success) {
                setBatches(res.data);
                setTotal(res.pagination?.total ?? res.data.length);
                setTotalPages(res.pagination?.totalPages ?? 1);
            }
        } catch (err) {
            console.error("Failed to load batches:", err);
        } finally {
            setLoading(false);
        }
    }, [currentPage, limit]);

    useEffect(() => {
        if (authData?.success) {
            init();
            initSignature();
        }
    }, [authData?.success, init]);

    const initSignature = async () => {
        setSigLoading(true);
        try {
            const res = await listUserDocuments();
            if (res.success && Array.isArray(res.data)) {
                // Find sign document if it exists in the list
                const signDoc = res.data.find((d: any) => d.fileKey?.toLowerCase().includes("sign"));
                if (signDoc) {
                    const url = await getUserDocumentViewUrl(signDoc.id);
                    setFetchedSignature({ ...signDoc, url });
                }
            }
        } catch (err) {
            console.error("Failed to load signature:", err);
        } finally {
            setSigLoading(false);
        }
    };

    const handleViewDocument = async (id: string) => {
        try {
            await getVisaCancellationBatchPdf(id);
        } catch (err: any) {
            toast.error(err.message || "Failed to load document");
        }
    };

    const handleApprove = async () => {
        if (!selectedBatch) return;
        setProcessing(selectedBatch.id);
        try {
            const res = await approveVisaCancellationBatch(
                selectedBatch.id,
                (!useExistingSignature && signatureFile) ? signatureFile : undefined
            );
            if (res.success) {
                toast.success("Visa cancellation batch approved and signed!");
                setModalOpen(false);
                setSelectedBatch(null);
                setSignatureFile(null);
                await init();
            } else {
                toast.error(res.message || "Failed to approve");
            }
        } catch (err) {
            toast.error("An error occurred during approval");
        } finally {
            setProcessing(null);
        }
    };

    const filteredBatches = useMemo(() => {
        if (!searchTerm.trim()) return batches;
        return batches.filter(b =>
            b.batchNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
            b.employees.some((be: any) => be.discontinuation.employee.fullName.toLowerCase().includes(searchTerm.toLowerCase()))
        );
    }, [batches, searchTerm]);

    const pendingBatches = useMemo(() => filteredBatches.filter(r => r.status === "PENDING"), [filteredBatches]);
    const approvedBatches = useMemo(() => filteredBatches.filter(r => r.status === "APPROVED"), [filteredBatches]);

    if (authLoading || loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
        );
    }

    const TableView = ({ data, isApproved = false }: { data: any[], isApproved?: boolean }) => (
        <div className="flex flex-col min-h-[400px]">
            <div className="flex-1">
                <Table className="text-sm">
                    <TableHeader className="bg-gray-50 text-gray-600">
                        <TableRow className="hover:bg-transparent border-none">
                            <th className="px-4 py-3 text-left font-medium">Batch Number</th>
                            <th className="px-4 py-3 text-left font-medium">Employees</th>
                            <th className="px-4 py-3 text-center font-medium">Status</th>
                            <th className="px-4 py-3 text-right font-medium">Actions</th>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={4} className="h-60 text-center">
                                    <div className="flex flex-col items-center justify-center text-slate-300">
                                        <Globe className="h-12 w-12 mb-3 opacity-20" />
                                        <p className="text-sm font-medium">No {isApproved ? 'approved' : 'pending'} visa batches found.</p>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            data.map(b => (
                                <TableRow key={b.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors group">
                                    <TableCell className="px-4 py-3">
                                        <div className="flex flex-col">
                                            <span className="text-sm text-slate-900 font-medium">{b.batchNumber}</span>
                                            <span className="text-[10px] font-medium text-slate-400">Generated {new Date(b.createdAt).toLocaleDateString()}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            <div className="flex -space-x-1.5">
                                                {b.employees.slice(0, 3).map((be: any, i: number) => (
                                                    <div key={i} className="h-7 w-7 rounded-full border border-white bg-slate-100 flex items-center justify-center text-[10px] font-medium text-slate-600" title={be.discontinuation.employee.fullName}>
                                                        {be.discontinuation.employee.fullName.charAt(0)}
                                                    </div>
                                                ))}
                                            </div>
                                            <span className="text-[11px] text-slate-500 font-medium">
                                                {b.employees.length} Employee{b.employees.length > 1 ? 's' : ''}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="px-4 py-3 text-center">
                                        <Badge variant="outline" className={`text-[10px] font-semibold px-3 py-0.5 rounded-full border border-transparent ${isApproved ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                            {b.status}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="px-4 py-3 text-right">
                                        <div className="flex justify-end gap-2">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                                                onClick={() => handleViewDocument(b.id)}
                                                title="View Document"
                                            >
                                                <Eye className="h-4 w-4" />
                                            </Button>
                                            {!isApproved && (
                                                <Button
                                                    size="sm"
                                                    className="h-8 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] rounded-full shadow transition-all active:scale-95"
                                                    onClick={() => {
                                                        setSelectedBatch(b);
                                                        setModalOpen(true);
                                                    }}
                                                >
                                                    <FileSignature className="h-3.5 w-3.5" />
                                                    Sign Batch
                                                </Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            {total > 0 && (
                <div className="p-4 border-t border-slate-50">
                    <PaginationComponent
                        currentPage={currentPage}
                        totalPages={totalPages}
                        itemsPerPage={limit}
                        totalItems={total}
                        onPageChange={setCurrentPage}
                        onItemsPerPageChange={(v) => {
                            setLimit(v);
                            setCurrentPage(1);
                        }}
                    />
                </div>
            )}
        </div>
    );

    return (
        <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
            <ExecutiveApprovalPageHeader
                title="Visa Cancellation Approval"
                description="Review and authorize batch requests for expat visa revocations. Approval authority: GM."
            >
                <div className="relative w-full md:w-[320px] group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-300 group-focus-within:text-amber-500 transition-colors" />
                    <Input
                        placeholder="Search batches..."
                        className="pl-11 pr-4 h-11 text-xs border-slate-200 bg-white rounded-2xl focus:border-amber-400 transition-all shadow-sm font-medium"
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                    />
                </div>
            </ExecutiveApprovalPageHeader>

            <Card className="border border-gray-200 shadow-sm rounded-2xl overflow-hidden bg-white p-5">
                <Tabs defaultValue="pending" className="w-full">
                    <div className="mb-4">
                        <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit">
                            <TabsList className="bg-transparent h-auto p-0 gap-1 flex">
                                <TabsTrigger
                                    value="pending"
                                    className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-amber-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10"
                                >
                                    <div className="flex items-center gap-2">
                                        <span>Pending Sign-off</span>
                                        {pendingBatches.length > 0 && (
                                            <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-amber-50 text-amber-700 text-[9px] font-semibold">
                                                {pendingBatches.length}
                                            </span>
                                        )}
                                    </div>
                                </TabsTrigger>
                                <TabsTrigger
                                    value="history"
                                    className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-emerald-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10"
                                >
                                    <div className="flex items-center gap-2">
                                        <span>Approval History</span>
                                        {approvedBatches.length > 0 && (
                                            <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[9px] font-semibold">
                                                {approvedBatches.length}
                                            </span>
                                        )}
                                    </div>
                                </TabsTrigger>
                            </TabsList>
                        </div>
                    </div>

                    <TabsContent value="pending" className="m-0 outline-none">
                        <TableView data={pendingBatches} />
                    </TabsContent>

                    <TabsContent value="history" className="m-0 outline-none">
                        <TableView data={approvedBatches} isApproved />
                    </TabsContent>
                </Tabs>
            </Card>

            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="max-w-md bg-white rounded-3xl shadow-2xl border-0 p-0 overflow-hidden">
                    <div className="p-6 space-y-6">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-900">
                                <ThumbsUp className="h-6 w-6 text-amber-600" />
                                Ok To Proceed
                            </DialogTitle>
                        </DialogHeader>

                        <div className="space-y-4">
                            <p className="text-sm text-gray-600 leading-relaxed">
                                Approve the visa cancellation batch <strong>{selectedBatch?.batchNumber}</strong>.
                                Your signature will be placed on the request letter.
                            </p>

                            <div className="space-y-3">
                                <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                                    <FileSignature className="h-4 w-4" />
                                    Your Signature
                                </div>

                                {sigLoading ? (
                                    <div className="flex items-center gap-3 p-4 rounded-2xl bg-gray-50 border border-gray-100 italic">
                                        <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                                        <span className="text-xs text-gray-500 font-medium">Fetching profile signature...</span>
                                    </div>
                                ) : useExistingSignature && fetchedSignature?.url ? (
                                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-amber-50/50 border border-amber-100">
                                        <div className="h-16 w-32 bg-white rounded-xl border border-amber-100 flex items-center justify-center p-2 shadow-sm overflow-hidden">
                                            <img
                                                src={fetchedSignature.url}
                                                alt="Profile Signature"
                                                className="max-h-full max-w-full object-contain mix-blend-multiply"
                                                referrerPolicy="no-referrer"
                                            />
                                        </div>
                                        <span className="text-sm text-amber-900 font-medium leading-tight">
                                            Signature from Profile will be used
                                        </span>
                                    </div>
                                ) : (
                                    <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 text-xs text-amber-700 font-medium">
                                        No signature found in your profile. Please upload one below or in your profile settings.
                                    </div>
                                )}

                                <div className="border-2 border-dashed border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center gap-3 hover:border-amber-200 hover:bg-amber-50/10 transition-all cursor-pointer"
                                    onClick={() => document.getElementById('visa-sig-input')?.click()}
                                >
                                    <input
                                        type="file"
                                        id="visa-sig-input"
                                        className="hidden"
                                        accept="image/*"
                                        onChange={e => {
                                            const file = e.target.files?.[0] || null;
                                            setSignatureFile(file);
                                            if (file) setUseExistingSignature(false);
                                        }}
                                    />
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-2 h-9 border-amber-200 text-amber-700 hover:bg-amber-50 rounded-xl font-bold"
                                        type="button"
                                    >
                                        <Upload className="h-4 w-4" />
                                        {signatureFile ? "Change Signature" : "Upload signature (optional)"}
                                    </Button>
                                    {signatureFile && (
                                        <div className="flex items-center gap-2 text-xs text-slate-600 font-medium animate-in fade-in slide-in-from-top-1">
                                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                            <span className="truncate max-w-[200px]">{signatureFile.name}</span>
                                            <button onClick={(e) => { e.stopPropagation(); setSignatureFile(null); }} className="p-1 hover:bg-rose-50 rounded-lg text-rose-500">
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <DialogFooter className="gap-3 sm:gap-0 pt-4 border-t border-slate-50 flex flex-col sm:flex-row">
                            <Button
                                variant="ghost"
                                onClick={() => setModalOpen(false)}
                                className="flex-1 rounded-2xl h-12 font-bold text-slate-500 hover:bg-slate-50 transition-all"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleApprove}
                                disabled={processing === selectedBatch?.id || (!useExistingSignature && !signatureFile)}
                                className="flex-1 rounded-2xl h-12 bg-amber-600 hover:bg-amber-700 text-white font-bold gap-2 shadow-lg shadow-amber-100 transition-all active:scale-95"
                            >
                                {processing === selectedBatch?.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <ThumbsUp className="h-4 w-4" />
                                )}
                                Ok To Proceed
                            </Button>
                        </DialogFooter>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function Label({ children, className }: any) {
    return <label className={`text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 ${className}`}>{children}</label>
}
