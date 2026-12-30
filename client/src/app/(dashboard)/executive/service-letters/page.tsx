"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { getDiscontinuations, approveServiceLetter, getContractAllowanceLetterPdf } from "@/api/hris";
import { ModalPortal } from "@/components/ui/modal-portal";
import { listUserDocuments, getUserDocumentViewUrl } from "@/api/user-documents";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, CheckCircle2, FileSignature, Search, Eye, ThumbsUp, Upload, X, FileText, Calendar, ClipboardCheck, History } from "lucide-react";
import toast from "react-hot-toast";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

export default function GmServiceLetterApprovalPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [records, setRecords] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [processing, setProcessing] = useState<string | null>(null);
    const [fetchingSignature, setFetchingSignature] = useState(false);

    // PDF state
    const [pdfModalOpen, setPdfModalOpen] = useState(false);
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);
    const [pdfTitle, setPdfTitle] = useState("");
    const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    // Approval Modal State
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
    const [signatureFile, setSignatureFile] = useState<File | null>(null);
    const [savedSignatureUrl, setSavedSignatureUrl] = useState<string | null>(null);
    const [useSavedSignature, setUseSavedSignature] = useState(false);

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const res = await getDiscontinuations({
                page: currentPage,
                limit,
                search: searchTerm.trim() || undefined,
                isServiceLetterGenerated: true
            });
            if (res?.success) {
                setRecords(res.data);
                setTotal(res.pagination?.total ?? res.data.length);
                setTotalPages(res.pagination?.totalPages ?? 1);
            }
        } catch (err) {
            console.error("Failed to load records:", err);
        } finally {
            setLoading(false);
        }
    }, [currentPage, limit, searchTerm]);

    const fetchSavedSignature = async () => {
        setFetchingSignature(true);
        try {
            const res = await listUserDocuments();
            if (res?.success && Array.isArray(res.data)) {
                const signDoc = res.data.find((d: any) =>
                    d.documentType === "USER_SIGN" ||
                    d.fileKey?.toLowerCase().includes("sign")
                );
                if (signDoc) {
                    const url = await getUserDocumentViewUrl(signDoc.id);
                    if (url) {
                        setSavedSignatureUrl(url);
                        setUseSavedSignature(true);
                    }
                }
            }
        } catch (err) {
            console.error("Failed to fetch saved signature:", err);
        } finally {
            setFetchingSignature(false);
        }
    };

    useEffect(() => {
        if (authData?.success) {
            init();
            fetchSavedSignature();
        }
    }, [authData?.success, init]);

    const handleViewDocument = async (r: any) => {
        const fileKey = r.signedServiceLetterFileKey || r.serviceLetterPdfFileKey || r.serviceLetterFileKey;
        if (!fileKey) {
            toast.error("Document not generated yet");
            return;
        }
        try {
            setLoadingDocId(r.id);
            const blob = await getContractAllowanceLetterPdf(fileKey);
            if (!blob || blob.size === 0) {
                toast.error("Document not available");
                return;
            }
            const url = URL.createObjectURL(blob);
            if (pdfUrl) URL.revokeObjectURL(pdfUrl);
            setPdfUrl(url);
            setPdfTitle(`Service Letter - ${r.employee?.fullName}`);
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

    const handleApprove = async () => {
        if (!selectedRecord) return;
        if (!useSavedSignature && !signatureFile) {
            toast.error("Please provide a signature");
            return;
        }
        setProcessing(selectedRecord.id);
        try {
            const res = await approveServiceLetter(selectedRecord.id, useSavedSignature ? undefined : (signatureFile || undefined));
            if (res.success) {
                toast.success("Service letter approved and signed!");
                setModalOpen(false);
                setSelectedRecord(null);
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

    const pendingRecords = useMemo(() => records.filter(r => !r.isGmSignedServiceLetter), [records]);
    const signedRecords = useMemo(() => records.filter(r => r.isGmSignedServiceLetter), [records]);
    const [activeTab, setActiveTab] = useState<"pending" | "signed">("pending");
    const activeRecords = activeTab === "pending" ? pendingRecords : signedRecords;

    if (authLoading || loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
            {/* Page header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <FileSignature size={22} className="text-blue-600" />
                    Service Letter Sign-off
                </h1>
                <p className="text-sm text-gray-500 mt-1">
                    Digitally sign and authorize employee service certificates for offboarding completion.
                </p>
            </div>

            {/* Tabs + search */}
            <div className="flex items-center justify-between border-b border-gray-200">
                <div className="flex">
                    {([
                        { key: "pending" as const, label: "Pending Review", icon: ClipboardCheck, count: pendingRecords.length },
                        { key: "signed"  as const, label: "Signed History",  icon: History,       count: signedRecords.length  },
                    ]).map(({ key, label, icon: Icon, count }) => (
                        <button
                            key={key}
                            onClick={() => setActiveTab(key)}
                            className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors -mb-px ${
                                activeTab === key
                                    ? "border-blue-600 text-blue-600"
                                    : "border-transparent text-gray-500 hover:text-gray-700"
                            }`}
                        >
                            <Icon size={15} />
                            {label}
                            {count > 0 && (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                                    {count}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
                <div className="relative pb-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                    <input
                        placeholder="Filter by employee, No..."
                        className="pl-9 pr-3 h-9 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-[240px]"
                        value={searchTerm}
                        onChange={e => {
                            setSearchTerm(e.target.value);
                            setCurrentPage(1);
                        }}
                    />
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <Table className="text-sm">
                    <TableHeader className="bg-gray-50 border-b border-gray-200">
                        <TableRow className="hover:bg-transparent">
                            <TableHead className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Employee Details</TableHead>
                            <TableHead className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 text-center">Type</TableHead>
                            <TableHead className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Last Working Day</TableHead>
                            <TableHead className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 text-center">Status</TableHead>
                            <TableHead className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {activeRecords.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="h-52 text-center text-sm text-gray-400">
                                    No {activeTab === "signed" ? "signed" : "pending"} service letters found.
                                </td>
                            </tr>
                        ) : (
                            activeRecords.map(r => (
                                <TableRow key={r.id} className="border-b border-gray-100 last:border-none hover:bg-gray-50 transition-colors">
                                    <TableCell className="px-5 py-3.5">
                                        <p className="font-semibold text-gray-800 text-sm">{r.employee?.fullName || "—"}</p>
                                        <p className="text-xs text-gray-400 mt-0.5">ID: {r.employee?.employeeNo || "—"}</p>
                                    </TableCell>
                                    <TableCell className="px-5 py-3.5 text-center">
                                        {r.employee?.isExpat ? (
                                            <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">Expat</span>
                                        ) : (
                                            <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">Local</span>
                                        )}
                                    </TableCell>
                                    <TableCell className="px-5 py-3.5">
                                        <div className="flex items-center gap-1.5 text-sm text-gray-700">
                                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                                            {new Date(r.lastWorkingDay).toLocaleDateString(undefined, { dateStyle: "medium" })}
                                        </div>
                                    </TableCell>
                                    <TableCell className="px-5 py-3.5 text-center">
                                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${activeTab === "signed" ? "bg-green-50 text-green-700 border-green-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                                            {activeTab === "signed" ? "Signed & Issued" : "Pending Signature"}
                                        </span>
                                    </TableCell>
                                    <TableCell className="px-5 py-3.5 text-right">
                                        <div className="flex justify-end items-center gap-2">
                                            <button
                                                className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50"
                                                onClick={() => handleViewDocument(r)}
                                                title="View Document"
                                                disabled={loadingDocId === r.id}
                                            >
                                                {loadingDocId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                                            </button>
                                            {activeTab === "pending" && (
                                                <button
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-colors"
                                                    onClick={() => { setSelectedRecord(r); setModalOpen(true); fetchSavedSignature(); }}
                                                >
                                                    <FileSignature className="h-3.5 w-3.5" />
                                                    Approve
                                                </button>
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
                <PaginationComponent
                    currentPage={currentPage}
                    totalPages={totalPages}
                    itemsPerPage={limit}
                    totalItems={total}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={(v) => { setLimit(v); setCurrentPage(1); }}
                />
            )}

            {/* Approve modal */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="max-w-md bg-white rounded-xl border border-gray-200 shadow-lg p-0 overflow-hidden">
                    <div className="p-6 space-y-5">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-gray-900">
                                <FileSignature className="h-5 w-5 text-blue-600" />
                                Sign Service Letter
                            </DialogTitle>
                        </DialogHeader>

                        <p className="text-sm text-gray-600">
                            Approve the service letter for <strong>{selectedRecord?.employee?.fullName}</strong>. Your signature will be placed on the document.
                        </p>

                        <div className="space-y-3">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Your Signature</p>

                            {fetchingSignature ? (
                                <div className="flex items-center gap-3 p-4 rounded-lg bg-gray-50 border border-gray-200">
                                    <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                                    <span className="text-xs text-gray-500">Fetching profile signature...</span>
                                </div>
                            ) : useSavedSignature && savedSignatureUrl ? (
                                <div className="flex items-center gap-4 p-4 rounded-lg bg-blue-50 border border-blue-100">
                                    <div className="h-14 w-28 bg-white rounded-lg border border-blue-100 flex items-center justify-center p-2 overflow-hidden">
                                        <img src={savedSignatureUrl} alt="Profile Signature" className="max-h-full max-w-full object-contain mix-blend-multiply" referrerPolicy="no-referrer" />
                                    </div>
                                    <span className="text-sm text-blue-800 font-medium">Signature from Profile will be used</span>
                                </div>
                            ) : (
                                <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-700">
                                    No signature found in your profile. Please upload one below or in your profile settings.
                                </div>
                            )}

                            <div
                                className="border-2 border-dashed border-gray-200 rounded-lg p-4 flex flex-col items-center gap-3 hover:border-blue-300 hover:bg-blue-50/30 transition-colors cursor-pointer"
                                onClick={() => document.getElementById("sl-sig-input")?.click()}
                            >
                                <input type="file" id="sl-sig-input" className="hidden" accept="image/*"
                                    onChange={e => { const file = e.target.files?.[0] || null; setSignatureFile(file); if (file) setUseSavedSignature(false); }}
                                />
                                <button type="button" className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                                    <Upload className="h-4 w-4" />
                                    {signatureFile ? "Change Signature" : "Upload signature (optional)"}
                                </button>
                                {signatureFile && (
                                    <div className="flex items-center gap-2 text-xs text-gray-600">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                                        <span className="truncate max-w-[200px]">{signatureFile.name}</span>
                                        <button onClick={e => { e.stopPropagation(); setSignatureFile(null); }} className="p-1 hover:bg-red-50 rounded text-red-400">
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <DialogFooter className="flex gap-3 pt-4 border-t border-gray-100">
                            <button onClick={() => setModalOpen(false)} className="flex-1 h-10 rounded-lg border border-gray-300 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                                Cancel
                            </button>
                            <button
                                onClick={handleApprove}
                                disabled={processing === selectedRecord?.id || (!useSavedSignature && !signatureFile)}
                                className="flex-1 h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                            >
                                {processing === selectedRecord?.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ThumbsUp className="h-4 w-4" />}
                                Approve
                            </button>
                        </DialogFooter>
                    </div>
                </DialogContent>
            </Dialog>

            {/* PDF Viewer Modal */}
            {pdfModalOpen && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-black/50" onClick={closePdfModal} />
                        <div className="relative bg-white rounded-xl shadow-xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden">
                            <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between bg-gray-50">
                                <div className="flex items-center gap-2">
                                    <FileText className="h-4 w-4 text-blue-600" />
                                    <h3 className="font-semibold text-gray-800 text-sm">{pdfTitle}</h3>
                                </div>
                                <button onClick={closePdfModal} className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 transition-colors">
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="flex-1 bg-gray-100">
                                {pdfUrl && <iframe src={pdfUrl} className="w-full h-full border-0" />}
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
}
