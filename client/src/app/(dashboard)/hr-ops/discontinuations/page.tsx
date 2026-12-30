"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import {
    getDiscontinuations,
    updateDiscontinuationChecklist,
    generateServiceLetter,
    getServiceLetterPdf
} from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Calendar, User, CheckCircle2, FileSignature, AlertCircle, Search, Eye, History, Plus, Send, Check, Info, Download } from "lucide-react";
import toast from "react-hot-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from "@/components/ui/dialog";
import { getContractAllowanceLetterPdf } from "@/api/hris";
import { ModalPortal } from "@/components/ui/modal-portal";
import { X, FileText } from "lucide-react";
import { downloadFileByKey } from "@/utils/download-file";
import { Skeleton } from "@/components/ui/skeleton";

import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

type Discontinuation = {
    id: string;
    employeeId: string;
    employee: {
        fullName: string;
        employeeId: string;
        employeeNo: string;
        divisionCode: string;
        isExpat: boolean;
        nationality?: string;
    };
    lastWorkingDay: string;
    status: string;
    isServiceLetterGenerated: boolean;
    serviceLetterFileKey?: string;
    serviceLetterPdfFileKey?: string;
    signedServiceLetterFileKey?: string;
    resignation?: {
        resignationFileKey?: string;
    };
    // Checklist items (Prisma Model aligned)
    isAssetsReturned: boolean;
    isFinalSalarySettled: boolean;
    isDivFormalitiesDone: boolean;
    isExitInterviewDone: boolean;
    isEpfEtfClaimed: boolean;
    isEpfClaimSubmitted: boolean;
    // Expat items
    isReturnTicketSubmitted: boolean;
    returnTravelDate?: string | null;
    isPassportHandedOver: boolean;
    isPassportCollected: boolean;
    passportCollectedDate?: string | null;
    isGmApprovedVisaCancellation: boolean;
    isGmSignedServiceLetter?: boolean;
};



const isChecklistComplete = (r: Discontinuation) => {
    // Page-level check gates the "Generate Letter" action. It must NOT require
    // isServiceLetterGenerated (that is set BY generation) nor isGmApprovedVisaCancellation
    // (GM approves the visa cancellation AFTER the service letter is signed).
    const common = r.isAssetsReturned && r.isFinalSalarySettled && r.isDivFormalitiesDone && r.isExitInterviewDone && r.isEpfEtfClaimed && r.isEpfClaimSubmitted;
    if (r.employee?.isExpat) {
        // Return Travel Date mandatory (Division ER). Return Air Ticket upload optional (never blocks).
        // Passport handover + collection are completed by the Visa Team during the post-signature
        // visa-cancellation workflow, so they do not gate the pre-signature checklist here.
        return common && !!r.returnTravelDate;
    }
    return common;
};

export default function HrOpsDiscontinuationsPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [records, setRecords] = useState<Discontinuation[]>([]);

    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [searchInput, setSearchInput] = useState("");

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

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const [discRes] = await Promise.all([
                getDiscontinuations({ page: currentPage, limit, search: searchTerm.trim() || undefined })
            ]);

            if (discRes?.success) {
                setRecords(discRes.data);
                setTotal(discRes.pagination?.total ?? discRes.data.length);
                setTotalPages(discRes.pagination?.totalPages ?? 1);
            }
        } catch (err) {
            console.error("Failed to load records:", err);
        } finally {
            setLoading(false);
        }
    }, [currentPage, limit, searchTerm]);

    useEffect(() => {
        if (authData?.success) init();
    }, [authData?.success, init]);

    const handleChecklistBulkUpdate = async (id: string, updates: any) => {
        try {
            const res = await updateDiscontinuationChecklist(id, updates);
            if (res.success) {
                setRecords(prev => prev.map(r => r.id === id ? { ...r, ...res.data } : r));
                toast.success("Checklist updated");
            }
        } catch (err) {
            toast.error("Failed to update checklist");
        }
    };

    const handleGenerateLetter = async (id: string) => {
        setProcessing(id);
        try {
            const res = await generateServiceLetter(id);
            if (res.success) {
                await init();
                toast.success("Service letter generated and forwarded to GM");
            } else {
                toast.error(res.message || "Failed to generate letter");
            }
        } catch (err) {
            toast.error("An error occurred");
        } finally {
            setProcessing(null);
        }
    };

    const handleViewDocument = async (id: string, fileKey: string, title: string) => {
        if (!fileKey) return;
        try {
            setLoadingDocId(id + fileKey);
            const blob = await getContractAllowanceLetterPdf(fileKey);
            if (!blob || blob.size === 0) {
                toast.error("Document not available");
                return;
            }
            const url = URL.createObjectURL(blob);
            if (pdfUrl) URL.revokeObjectURL(pdfUrl);
            setPdfUrl(url);
            setPdfTitle(title);
            setPdfModalOpen(true);
        } catch (err) {
            toast.error("Could not load document");
        } finally {
            setLoadingDocId(null);
        }
    };

    const handleViewServiceLetter = async (id: string, title: string) => {
        try {
            setLoadingDocId(id + "service_letter");
            const blob = await getServiceLetterPdf(id);
            if (!blob || blob.size === 0) {
                toast.error("Service letter not available yet or access is restricted until LWD.");
                return;
            }
            const url = URL.createObjectURL(blob);
            if (pdfUrl) URL.revokeObjectURL(pdfUrl);
            setPdfUrl(url);
            setPdfTitle(title);
            setPdfModalOpen(true);
        } catch (err: any) {
            toast.error(err.message || "Could not load service letter. Access may be restricted.");
        } finally {
            setLoadingDocId(null);
        }
    };

    const handleDownloadServiceLetter = async (id: string, fileName: string) => {
        try {
            const blob = await getServiceLetterPdf(id);
            if (!blob || blob.size === 0) {
                toast.error("Service letter not available yet or access is restricted.");
                return;
            }
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', fileName);
            document.body.appendChild(link);
            link.click();
            link.parentNode?.removeChild(link);
        } catch (err: any) {
            toast.error("Could not download service letter.");
        }
    };

    const closePdfModal = () => {
        setPdfModalOpen(false);
        if (pdfUrl) URL.revokeObjectURL(pdfUrl);
        setPdfUrl(null);
    };



    const activeRecords = useMemo(() => records.filter(r =>
        r.status !== "EXIT_FINALIZED" &&
        r.status !== "COMPLETED" &&
        r.status !== "READY_FOR_FINALIZE" &&
        !r.isGmSignedServiceLetter
    ), [records]);
    const completedRecords = useMemo(() => records.filter(r =>
        r.status === "EXIT_FINALIZED" ||
        r.status === "COMPLETED" ||
        r.status === "READY_FOR_FINALIZE" ||
        !!r.isGmSignedServiceLetter
    ), [records]);


    const ChecklistModal = ({ record }: { record: Discontinuation }) => {
        const [isOpen, setIsOpen] = useState(false);
        const [tempValues, setTempValues] = useState<any>({});
        const [saving, setSaving] = useState(false);

        useEffect(() => {
            if (isOpen) {
                setTempValues({
                    isReturnTicketSubmitted: record.isReturnTicketSubmitted,
                    isEpfClaimSubmitted: record.isEpfClaimSubmitted,
                });
            }
        }, [isOpen, record]);

        const isLocked = record.status === "EXIT_FINALIZED" || record.status === "COMPLETED" || record.isGmSignedServiceLetter || record.status === "READY_FOR_FINALIZE" || record.isServiceLetterGenerated;
        const isExpat = record.employee?.isExpat;

        const items = [
            { id: "isAssetsReturned", label: "Assets Handed Over (IDs, etc.)", role: "Division ER", type: "boolean" as const, reviewable: false },
            { id: "isDivFormalitiesDone", label: "Division-level Formalities", role: "Division ER", type: "boolean" as const, reviewable: false },
            { id: "isExitInterviewDone", label: "Exit Interview (if applicable)", role: "Division ER", type: "boolean" as const, reviewable: false },
            { id: "isFinalSalarySettled", label: "Final Salary Settlement", role: "Payroll", type: "boolean" as const, reviewable: false },
            { id: "isEpfEtfClaimed", label: "EPF/ETF Claim Status", role: "Payroll", type: "boolean" as const, reviewable: false },
            { id: "isEpfClaimSubmitted", label: "EPF Claim Application", role: "HRBP", type: "boolean" as const, reviewable: false },
            ...(isExpat ? [
                { id: "returnTravelDate", label: "Return Travel Date", role: "Division ER", type: "date" as const, reviewable: false, mandatory: true },
                { id: "isReturnTicketSubmitted", label: "Return Air Ticket (Optional)", role: "Division ER / HR Ops", type: "boolean" as const, reviewable: true },
                { id: "isPassportHandedOver", label: "Passport Handed Over", role: "Visa Team", type: "boolean" as const, reviewable: false },
                { id: "isPassportCollected", label: "Passport Collected", role: "Visa Team", type: "boolean" as const, reviewable: false },
                { id: "passportCollectedDate", label: "Passport Collection Date", role: "Visa Team", type: "date" as const, reviewable: false },
                { id: "isGmApprovedVisaCancellation", label: "GM Approved Visa Cancel", role: "GM", type: "boolean" as const, reviewable: false },
            ] : []),
        ];

        const reviewableItems = items.filter(i => i.reviewable);
        const allSelected = reviewableItems.length > 0 && reviewableItems.every(item => tempValues[item.id]);

        const handleToggleAll = () => {
            const nextValue = !allSelected;
            setTempValues((prev: any) => {
                const updated = { ...prev };
                reviewableItems.forEach(item => {
                    // Only toggle if not already finalized (immutable rule)
                    if ((record as any)[item.id] !== true) {
                        updated[item.id] = nextValue;
                    }
                });
                return updated;
            });
        };

        const handleSave = async () => {
            setSaving(true);
            try {
                const updates: any = {};
                reviewableItems.forEach(item => {
                    updates[item.id] = tempValues[item.id];
                });
                await handleChecklistBulkUpdate(record.id, updates);
                setIsOpen(false);
            } finally {
                setSaving(false);
            }
        };

        return (
            <Dialog open={isOpen} onOpenChange={setIsOpen}>
                <DialogTrigger asChild>
                    <Button
                        variant="outline"
                        size="sm"
                        className={`h-auto py-1.5 px-3 gap-2 rounded-lg transition-all ${record.isGmSignedServiceLetter || record.status === "READY_FOR_FINALIZE" || record.status === "COMPLETED" || record.status === "EXIT_FINALIZED"
                            ? "text-slate-400 bg-slate-50 border-slate-200 cursor-default"
                            : "text-blue-600 bg-blue-50/50 border-blue-100 hover:bg-blue-100/50"
                            }`}>
                        <CheckCircle2 className="h-4 w-4" />
                        <span className="text-xs font-semibold">
                            {record.isGmSignedServiceLetter || record.status === "READY_FOR_FINALIZE" ? "View Checklist" : "Manage Checklist"}
                        </span>
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md bg-white rounded-xl border-0 shadow-2xl p-0 overflow-hidden">
                    <DialogHeader className="p-6 bg-slate-50 border-b border-slate-100">
                        <div className="flex items-center justify-between">
                            <div>
                                <DialogTitle className="text-xl font-bold text-slate-900">Offboarding Checklist</DialogTitle>
                                <DialogDescription className="text-xs text-slate-500 mt-1 font-medium">
                                    For {record.employee?.fullName}
                                </DialogDescription>
                            </div>
                            {!isChecklistComplete(record) && reviewableItems.some(item => (record as any)[item.id] !== true) && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 px-3 text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:bg-indigo-50 rounded-full"
                                    onClick={handleToggleAll}
                                >
                                    {allSelected ? "Unselect All" : "Select All"}
                                </Button>
                            )}
                        </div>
                    </DialogHeader>
                    <div className="p-6 space-y-2 max-h-[60vh] overflow-y-auto">
                        {items.map((item) => {
                            const checked = item.type === "boolean"
                                ? (item.reviewable ? tempValues[item.id] : (record as any)[item.id])
                                : false;
                            const dateVal = item.type === "date" ? (record as any)[item.id] : null;
                            const missingMandatory = item.type === "date" && (item as any).mandatory && !dateVal;

                            return (
                                <div
                                    key={item.id}
                                    className={`flex items-center gap-4 p-4 rounded-2xl border transition-all group
                                    ${item.type === "boolean" ? "cursor-pointer" : ""}
                                    ${checked ? 'bg-indigo-50/50 border-indigo-200'
                                            : missingMandatory ? 'bg-rose-50/40 border-rose-200'
                                                : 'bg-white border-slate-100 hover:border-indigo-100'}
                                `}
                                    onClick={() => {
                                        if (item.type !== "boolean") return;

                                        if (isLocked || saving) {
                                            toast.error("This record is finalized and cannot be modified.");
                                            return;
                                        }
                                        if (!item.reviewable) {
                                            toast.error(`This item must be handled by ${item.role}.`);
                                            return;
                                        }
                                        if ((record as any)[item.id] === true) {
                                            toast.error("This item has already been verified and cannot be unchecked.");
                                            return;
                                        }

                                        setTempValues((prev: any) => ({ ...prev, [item.id]: !prev[item.id] }));
                                    }}
                                >
                                    {item.type === "boolean" ? (
                                        <Checkbox
                                            id={`modal-${record.id}-${item.id}`}
                                            checked={!!checked}
                                            onCheckedChange={(c) => {
                                                if (!item.reviewable || isLocked || (record as any)[item.id] === true) return;
                                                setTempValues((prev: any) => ({ ...prev, [item.id]: !!c }));
                                            }}
                                            disabled={isLocked || !item.reviewable || (record as any)[item.id] === true || saving}
                                            className="h-5 w-5 rounded-lg border-2 border-slate-300 data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600 transition-all shadow-sm"
                                        />
                                    ) : (
                                        <div className={`h-9 w-9 flex items-center justify-center rounded-xl shrink-0 ${missingMandatory ? 'bg-rose-50 text-rose-500' : dateVal ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-50 text-slate-400'}`}>
                                            <Calendar className="h-4 w-4" />
                                        </div>
                                    )}
                                    <div className="flex-1 flex flex-col">
                                        <Label
                                            htmlFor={item.type === "boolean" ? `modal-${record.id}-${item.id}` : undefined}
                                            className={`text-sm font-medium transition-colors ${item.type === "boolean" ? "cursor-pointer" : ""} ${checked || dateVal ? 'text-blue-900' : 'text-slate-600'}`}
                                        >
                                            {item.label}
                                        </Label>
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter mt-0.5">
                                            Handled by: {item.role}
                                            {item.type === "date" && (
                                                <> · {dateVal
                                                    ? new Date(dateVal).toLocaleDateString(undefined, { dateStyle: 'medium' })
                                                    : (missingMandatory ? 'Not provided (required)' : 'Not provided')}</>
                                            )}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100 flex flex-col gap-3 sm:flex-row shadow-[0_-1px_3px_rgba(0,0,0,0.02)]">
                        <Button
                            variant="ghost"
                            className="flex-1 h-12 rounded-2xl font-semibold text-xs tracking-wide hover:bg-white hover:shadow-sm"
                            onClick={() => setIsOpen(false)}
                            disabled={saving}
                        >
                            {isChecklistComplete(record) ? "Close" : "Cancel"}
                        </Button>
                        {!isChecklistComplete(record) && (
                            <Button
                                className="flex-1 h-12 rounded-2xl bg-blue-600 hover:bg-blue-700 font-semibold text-xs tracking-wide text-white shadow-lg shadow-blue-100"
                                onClick={handleSave}
                                disabled={saving || isLocked || !reviewableItems.some(item => (record as any)[item.id] !== true)}
                            >
                                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
                                Save Checklist
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    if (authLoading) {
        return (
            <div className="flex items-center justify-center py-10">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
        );
    }

    const DiscontinuationList = ({ data, isHistory = false, listLoading = false }: { data: Discontinuation[], isHistory?: boolean, listLoading?: boolean }) => (
        <div className="overflow-x-auto border border-gray-200 rounded-lg flex flex-col">
            <div className="flex-1">
                <Table className="text-sm">
                    <TableHeader className="bg-gray-50 text-gray-600">
                        <TableRow className="hover:bg-transparent border-none">
                            <th className="px-4 py-3 text-left font-medium">Employee</th>
                            <th className="px-4 py-3 text-left font-medium">Employee No</th>
                            <th className="px-4 py-3 text-center font-medium">Type</th>
                            <th className="px-4 py-3 text-left font-medium">LWD</th>
                            <th className="px-4 py-3 text-left font-medium">Checklist</th>
                            <th className="px-4 py-3 text-center font-medium">Res. Letter</th>
                            <th className="px-4 py-3 text-center font-medium">Service Letter</th>
                            <th className="px-4 py-3 text-center font-medium">Status</th>
                            <th className="px-4 py-3 text-right font-medium">Actions</th>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {listLoading ? (
                            Array.from({ length: limit }).map((_, i) => (
                                <TableRow key={i} className="border-t border-gray-100">
                                    <TableCell className="px-4 py-4">
                                        <Skeleton className="h-4 w-32" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4">
                                        <Skeleton className="h-4 w-20" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4 text-center">
                                        <Skeleton className="h-4 w-12 mx-auto rounded-full" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4">
                                        <Skeleton className="h-4 w-24" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4">
                                        <Skeleton className="h-8 w-28 rounded-lg" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4 text-center">
                                        <Skeleton className="h-4 w-6 mx-auto" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4 text-center">
                                        <Skeleton className="h-4 w-6 mx-auto" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4 text-center">
                                        <Skeleton className="h-6 w-20 mx-auto rounded-full" />
                                    </TableCell>
                                    <TableCell className="px-4 py-4 text-right">
                                        <Skeleton className="h-8 w-24 ml-auto rounded-full" />
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : data.map((r) => (
                            <TableRow key={r.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors group">
                                <TableCell className="px-4 py-3 text-left">
                                    <span className="font-medium text-gray-900 truncate">
                                        {r.employee?.fullName || "—"}
                                    </span>
                                </TableCell>
                                <TableCell className="px-4 py-3">
                                    <span className="text-xs font-medium text-slate-600">
                                        {r.employee?.employeeNo || "—"}
                                    </span>
                                </TableCell>
                                <TableCell className="px-4 py-3 text-center">
                                    {r.employee?.isExpat ? (
                                        <Badge className="text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-100 rounded-full py-0.5 px-3">Expat</Badge>
                                    ) : (
                                        <Badge className="text-[10px] font-semibold bg-blue-50 text-blue-700 border-blue-100 rounded-full py-0.5 px-3">Local</Badge>
                                    )}
                                </TableCell>
                                <TableCell className="px-4 py-3">
                                    <div className="flex items-center gap-2 text-slate-700">
                                        <span className="font-medium">{new Date(r.lastWorkingDay).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
                                    </div>
                                </TableCell>
                                <TableCell className="px-4 py-3">
                                    <ChecklistModal record={r} />
                                </TableCell>
                                <TableCell className="px-4 py-3 text-center text-gray-400">
                                    <div className="flex items-center justify-center gap-1">
                                        {r.resignation?.resignationFileKey ? (
                                            <>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleViewDocument(r.id, r.resignation?.resignationFileKey!, `Resignation Letter - ${r.employee?.fullName}`)}
                                                    className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                                                    title="View Resignation Letter"
                                                    disabled={loadingDocId === r.id + r.resignation?.resignationFileKey}
                                                >
                                                    {loadingDocId === r.id + r.resignation?.resignationFileKey ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                    ) : (
                                                        <Eye className="h-4 w-4" />
                                                    )}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => downloadFileByKey(r.resignation?.resignationFileKey!, `Resignation_Letter - ${r.employee?.fullName || 'Employee'}`)}
                                                    className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                                                    title="Download Resignation Letter"
                                                >
                                                    <Download className="h-4 w-4" />
                                                </Button>
                                            </>
                                        ) : (
                                            <span className="text-gray-300">—</span>
                                        )}
                                    </div>
                                </TableCell>
                                <TableCell className="px-4 py-3 text-center">
                                    <div className="flex items-center justify-center gap-1">
                                        {r.isServiceLetterGenerated ? (
                                            <>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleViewServiceLetter(r.id, `Service Letter - ${r.employee?.fullName}`)}
                                                    className="h-7 w-7 p-0 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded"
                                                    title="View Service Letter"
                                                    disabled={loadingDocId === r.id + "service_letter"}
                                                >
                                                    {loadingDocId === r.id + "service_letter" ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                    ) : (
                                                        <Eye className="h-4 w-4" />
                                                    )}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleDownloadServiceLetter(r.id, `Service_Letter_${r.employee?.fullName.replace(/\s+/g, '_')}.pdf`)}
                                                    className="h-7 w-7 p-0 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded"
                                                    title="Download Service Letter"
                                                >
                                                    <Download className="h-4 w-4" />
                                                </Button>
                                            </>
                                        ) : (
                                            <span className="text-gray-300">—</span>
                                        )}
                                    </div>
                                </TableCell>
                                <TableCell className="px-4 py-3 text-center">
                                    {(() => {
                                        const s = r.status;
                                        const label =
                                            s === "PENDING_CHECKLIST" ? "Checklist Pending" :
                                                s === "PENDING_GM_SIGN_OFF" ? "Awaiting GM Signature" :
                                                    s === "READY_FOR_FINALIZE" ? "GM Signed · Exit Scheduled" :
                                                        s === "COMPLETED" ? "Exit Complete" :
                                                            s === "EXIT_FINALIZED" ? "Exit Complete" :
                                                                s.replace(/_/g, ' ');
                                        const cls =
                                            s === "COMPLETED" || s === "EXIT_FINALIZED"
                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                                                s === "READY_FOR_FINALIZE"
                                                    ? "bg-teal-50 text-teal-700 border-teal-200" :
                                                    s === "PENDING_GM_SIGN_OFF"
                                                        ? "bg-amber-50 text-amber-700 border-amber-200" :
                                                        s === "PENDING_CHECKLIST"
                                                            ? "bg-blue-50 text-blue-700 border-blue-200" :
                                                            "bg-slate-50 text-slate-600 border-slate-200";
                                        return (
                                            <Badge variant="outline" className={`text-[10px] font-semibold px-3 py-0.5 whitespace-nowrap rounded-full ${cls}`}>
                                                {label}
                                            </Badge>
                                        );
                                    })()}
                                </TableCell>
                                <TableCell className="px-4 py-3 text-right">
                                    <div className="flex justify-end gap-2">
                                        {(r.status === "EXIT_FINALIZED" || r.status === "COMPLETED") ? (
                                            <div className="h-8 w-8 flex items-center justify-center text-emerald-500 bg-emerald-50 rounded-full">
                                                <CheckCircle2 className="h-5 w-5" />
                                            </div>
                                        ) : r.isGmSignedServiceLetter || r.status === "READY_FOR_FINALIZE" ? (
                                            <Badge variant="outline" className="h-8 px-3 text-[9px] bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold rounded-full flex items-center gap-1.5">
                                                <CheckCircle2 className="h-3 w-3" />
                                                Signed · Auto Exit on LWD
                                            </Badge>
                                        ) : r.isServiceLetterGenerated ? (
                                            <Badge variant="secondary" className="h-8 px-4 text-[10px] bg-slate-100 text-slate-500 font-medium rounded-full flex items-center">
                                                Awaiting GM
                                            </Badge>
                                        ) : (
                                            <Button
                                                onClick={() => handleGenerateLetter(r.id)}
                                                disabled={processing === r.id || !isChecklistComplete(r)}
                                                className="h-8 inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-[10px] font-bold px-4 rounded-full shadow disabled:bg-slate-100 text-white disabled:text-slate-400 transition-all"
                                            >
                                                {processing === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSignature className="h-3.5 w-3.5" />}
                                                Generate Letter
                                            </Button>
                                        )}
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                        {!listLoading && data.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={9} className="h-40 text-center">
                                    <div className="flex flex-col items-center justify-center text-slate-400">
                                        <AlertCircle className="h-8 w-8 mb-2 opacity-20" />
                                        <p className="text-sm font-medium">No results found</p>
                                    </div>
                                </TableCell>
                            </TableRow>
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
        <div className="max-w-7xl mx-auto space-y-6 p-6">
            <div className="mb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="text-3xl font-bold text-gray-900">Offboarding Workflow</h1>
                    <p className="text-gray-600 mt-2 text-sm">Manage employee exits, visa cancellations, and service documents from a unified dashboard.</p>
                </div>
                <div className="relative w-full md:w-[320px] group">
                    <Input
                        placeholder="Search employee or No..."
                        className="pl-4 pr-12 h-11 border-slate-200 focus:border-indigo-500 transition-all shadow-sm rounded-2xl bg-white font-medium"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                setSearchTerm(searchInput);
                                setCurrentPage(1);
                            }
                        }}
                    />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearchTerm(searchInput);
                            setCurrentPage(1);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 p-0 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all"
                    >
                        <Search className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="active" className="w-full">
                <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit">
                    <TabsList className="bg-transparent h-auto p-0 gap-1 flex">
                        <TabsTrigger
                            value="active"
                            className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-blue-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10"
                        >
                            <div className="flex items-center gap-2">
                                <span>Ongoing Exits</span>
                                {activeRecords.length > 0 && (
                                    <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-blue-50 text-blue-700 text-[9px] font-semibold">
                                        {activeRecords.length}
                                    </span>
                                )}
                            </div>
                        </TabsTrigger>

                        <TabsTrigger
                            value="approved"
                            className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-emerald-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10"
                        >
                            <div className="flex items-center gap-2">
                                <span>Completed Exits</span>
                                {completedRecords.length > 0 && (
                                    <span className="flex items-center justify-center min-w-5 h-5 px-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[9px] font-semibold">
                                        {completedRecords.length}
                                    </span>
                                )}
                            </div>
                        </TabsTrigger>
                    </TabsList>
                </div>

                <div className="mt-8">
                    <TabsContent value="active" className="m-0 outline-none">
                        <Card className="border border-gray-200 shadow-sm overflow-hidden bg-white rounded-2xl p-5">
                            <DiscontinuationList data={activeRecords} listLoading={loading} />
                        </Card>
                    </TabsContent>



                    <TabsContent value="approved" className="m-0 outline-none">
                        <Card className="border border-gray-200 shadow-sm overflow-hidden bg-white rounded-2xl p-5">
                            <DiscontinuationList data={completedRecords} isHistory listLoading={loading} />
                        </Card>
                    </TabsContent>
                </div>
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
        </div>
    );
}
