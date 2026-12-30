"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import {
    getDiscontinuations,
    updateDiscontinuationChecklist,
} from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, CheckCircle2, AlertCircle, Search, Check } from "lucide-react";
import toast from "react-hot-toast";
import { Input } from "@/components/ui/input";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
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
    };
    lastWorkingDay: string;
    status: string;
    isAssetsReturned: boolean;
    isFinalSalarySettled: boolean;
    isDivFormalitiesDone: boolean;
    isExitInterviewDone: boolean;
    isEpfEtfClaimed: boolean;
    isEpfClaimSubmitted: boolean;
    isServiceLetterGenerated: boolean;
    isGmSignedServiceLetter?: boolean;
};

const isChecklistComplete = (r: Discontinuation) => {
    const common =
        r.isAssetsReturned &&
        r.isFinalSalarySettled &&
        r.isDivFormalitiesDone &&
        r.isExitInterviewDone &&
        r.isEpfEtfClaimed &&
        r.isEpfClaimSubmitted;
    if (r.employee?.isExpat) {
        return common;
    }
    return common;
};

export default function HrbpOffboardingPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [records, setRecords] = useState<Discontinuation[]>([]);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const discRes = await getDiscontinuations({
                page: currentPage,
                limit,
                search: searchTerm.trim() || undefined,
            });
            if (discRes?.success) {
                const all = discRes.data as Discontinuation[];
                const pendingHrbp = all.filter(
                    (r) => !r.isEpfClaimSubmitted && r.status !== "COMPLETED" && r.status !== "EXIT_FINALIZED"
                );
                setRecords(pendingHrbp);
                setTotal(discRes.pagination?.total ?? all.length);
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

    const handleChecklistUpdate = async (id: string, updates: any) => {
        try {
            const res = await updateDiscontinuationChecklist(id, updates);
            if (res.success) {
                setRecords((prev) =>
                    prev.map((r) => (r.id === id ? { ...r, ...res.data } : r))
                );
                toast.success("EPF Claim confirmation saved");
            } else {
                toast.error("Update failed");
            }
        } catch (err) {
            toast.error("Failed to update");
        }
    };

    const handleSearch = () => {
        setSearchTerm(searchInput);
        setCurrentPage(1);
    };

    const HrbpChecklistModal = ({ record }: { record: Discontinuation }) => {
        const [isOpen, setIsOpen] = useState(false);
        const [tempValues, setTempValues] = useState<any>({});
        const [saving, setSaving] = useState(false);

        useEffect(() => {
            if (isOpen) {
                setTempValues({
                    isEpfClaimSubmitted: record.isEpfClaimSubmitted,
                });
            }
        }, [isOpen, record]);

        const isLocked =
            record.status === "EXIT_FINALIZED" ||
            record.status === "COMPLETED" ||
            record.isGmSignedServiceLetter ||
            record.status === "READY_FOR_FINALIZE";

        const allReviewed = tempValues.isEpfClaimSubmitted === true;

        const handleSave = async () => {
            setSaving(true);
            try {
                await handleChecklistUpdate(record.id, {
                    isEpfClaimSubmitted: tempValues.isEpfClaimSubmitted,
                });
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
                        className={`h-8 gap-2 rounded-lg text-[10px] font-semibold ${
                            record.isEpfClaimSubmitted
                                ? "text-emerald-600 bg-emerald-50 border-emerald-200 cursor-default"
                                : "text-amber-600 bg-amber-50/50 border-amber-200 hover:bg-amber-100/50"
                        }`}
                        disabled={record.isEpfClaimSubmitted}
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {record.isEpfClaimSubmitted ? "Confirmed" : "Confirm EPF Claim"}
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md bg-white rounded-xl border-0 shadow-2xl p-0 overflow-hidden">
                    <DialogHeader className="p-6 bg-slate-50 border-b border-slate-100">
                        <DialogTitle className="text-xl font-bold text-slate-900">
                            EPF Claim Application Confirmation
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 mt-1 font-medium">
                            For {record.employee?.fullName}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-6 space-y-4">
                        <div className="flex items-center gap-4 p-4 rounded-2xl border border-slate-200 bg-white">
                            <Checkbox
                                id={`hrbp-epf-${record.id}`}
                                checked={!!tempValues.isEpfClaimSubmitted}
                                onCheckedChange={(checked) => {
                                    setTempValues((prev: any) => ({
                                        ...prev,
                                        isEpfClaimSubmitted: !!checked,
                                    }));
                                }}
                                disabled={isLocked || saving}
                                className="h-5 w-5 rounded-lg border-2 border-slate-300 data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600"
                            />
                            <div className="flex-1 flex flex-col">
                                <Label
                                    htmlFor={`hrbp-epf-${record.id}`}
                                    className="text-sm font-medium text-slate-700 cursor-pointer"
                                >
                                    EPF Claim Application has been submitted by the employee
                                </Label>
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter mt-0.5">
                                    HRBP confirmation — required for offboarding completion
                                </span>
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100 flex flex-col gap-3 sm:flex-row">
                        <Button
                            variant="ghost"
                            className="flex-1 h-12 rounded-2xl font-semibold text-xs tracking-wide hover:bg-white hover:shadow-sm"
                            onClick={() => setIsOpen(false)}
                            disabled={saving}
                        >
                            Close
                        </Button>
                        <Button
                            className="flex-1 h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-700 font-semibold text-xs tracking-wide text-white shadow-lg shadow-indigo-100"
                            onClick={handleSave}
                            disabled={saving || isLocked || !allReviewed}
                        >
                            {saving ? (
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            ) : (
                                <Check className="h-4 w-4 mr-2" />
                            )}
                            Confirm
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    if (authLoading || loading)
        return (
            <div className="flex items-center justify-center py-10">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
        );

    return (
        <div className="max-w-7xl mx-auto space-y-6 p-6">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900">HRBP Offboarding</h1>
                    <p className="text-gray-600 mt-2 text-sm">
                        Confirm EPF Claim Application submissions for employees exiting the organization.
                    </p>
                </div>
                <div className="relative w-full md:w-[320px] group">
                    <Input
                        placeholder="Search employee or No..."
                        className="pl-4 pr-12 h-11 border-slate-200 focus:border-indigo-500 transition-all shadow-sm rounded-2xl bg-white font-medium"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") handleSearch();
                        }}
                    />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleSearch}
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 p-0 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all"
                    >
                        <Search className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <Card className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">EPF Claim Confirmations</h2>
                    <Badge variant="outline" className="text-[10px] font-semibold text-slate-500">
                        {records.length} pending
                    </Badge>
                </div>
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50/50">
                                <TableHead className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">
                                    Employee
                                </TableHead>
                                <TableHead className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3 text-center">
                                    Type
                                </TableHead>
                                <TableHead className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">
                                    LWD
                                </TableHead>
                                <TableHead className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3 text-center">
                                    Status
                                </TableHead>
                                <TableHead className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3 text-center">
                                    EPF Claim
                                </TableHead>
                                <TableHead className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3 text-right">
                                    Actions
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {records.map((r) => (
                                <TableRow
                                    key={r.id}
                                    className="border-t border-gray-100 hover:bg-gray-50 transition-colors group"
                                >
                                    <TableCell className="px-4 py-3">
                                        <div className="flex flex-col">
                                            <span className="text-sm font-medium text-slate-900">
                                                {r.employee?.fullName}
                                            </span>
                                            <span className="text-[10px] text-slate-400 font-medium">
                                                {r.employee?.employeeNo}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="px-4 py-3 text-center">
                                        {r.employee?.isExpat ? (
                                            <Badge className="text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-100 rounded-full py-0.5 px-3">
                                                Expat
                                            </Badge>
                                        ) : (
                                            <Badge className="text-[10px] font-semibold bg-blue-50 text-blue-700 border-blue-100 rounded-full py-0.5 px-3">
                                                Local
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="px-4 py-3">
                                        <span className="text-xs text-slate-600">
                                            {new Date(r.lastWorkingDay).toLocaleDateString(undefined, {
                                                dateStyle: "medium",
                                            })}
                                        </span>
                                    </TableCell>
                                    <TableCell className="px-4 py-3 text-center">
                                        <Badge
                                            variant="outline"
                                            className={`text-[10px] font-semibold px-3 py-0.5 whitespace-nowrap rounded-full ${
                                                r.status === "COMPLETED" || r.status === "EXIT_FINALIZED"
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                    : r.status === "PENDING_GM_SIGN_OFF"
                                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                                    : "bg-blue-50 text-blue-700 border-blue-200"
                                            }`}
                                        >
                                            {r.status.replace(/_/g, " ")}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="px-4 py-3 text-center">
                                        {r.isEpfClaimSubmitted ? (
                                            <Badge className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200 rounded-full py-0.5 px-3">
                                                Confirmed
                                            </Badge>
                                        ) : (
                                            <Badge variant="outline" className="text-[10px] font-semibold text-slate-400 rounded-full py-0.5 px-3">
                                                Pending
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="px-4 py-3 text-right">
                                        <HrbpChecklistModal record={r} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
                {!loading && records.length === 0 && (
                    <div className="p-10 text-center text-slate-400">
                        <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        <p className="text-sm font-medium">No pending EPF claim confirmations</p>
                    </div>
                )}
            </Card>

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
}
