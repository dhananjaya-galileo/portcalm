"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { getDiscontinuations, updateDiscontinuationChecklist } from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Loader2, Search, CheckCircle2, AlertCircle, Check } from "lucide-react";
import toast from "react-hot-toast";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

export default function PayrollOffboardingPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [allRecords, setAllRecords] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState("pending");
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const res = await getDiscontinuations({
                page: currentPage,
                limit,
                search: searchTerm.trim() || undefined
            });
            if (res?.success) {
                setAllRecords(res.data);
                setTotal(res.pagination?.total ?? res.data.length);
                setTotalPages(res.pagination?.totalPages ?? 1);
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

    const records = React.useMemo(() => {
        return allRecords.filter(r => {
            const isDone = r.isFinalSalarySettled && r.isEpfEtfClaimed;
            if (activeTab === "pending") {
                return r.status === "PENDING_CHECKLIST" && !isDone;
            } else {
                return isDone || r.status !== "PENDING_CHECKLIST";
            }
        });
    }, [allRecords, activeTab]);

    const handleChecklistUpdate = async (id: string, updates: any) => {
        try {
            const res = await updateDiscontinuationChecklist(id, updates);
            if (res.success) {
                setAllRecords(prev => prev.map(r => r.id === id ? { ...r, ...res.data } : r));
                toast.success("Payroll checklist updated");
                init();
            }
        } catch (err) {
            toast.error("Failed to update checklist");
        }
    };

    const ChecklistModal = ({ record }: { record: any }) => {
        const [isOpen, setIsOpen] = useState(false);
        const [tempValues, setTempValues] = useState<any>({});
        const [saving, setSaving] = useState(false);

        useEffect(() => {
            if (isOpen) {
                setTempValues({
                    isFinalSalarySettled: record.isFinalSalarySettled,
                    isEpfEtfClaimed: record.isEpfEtfClaimed,
                });
            }
        }, [isOpen, record]);

        const items = [
            { id: "isFinalSalarySettled", label: "Final Salary Settlement" },
            { id: "isEpfEtfClaimed", label: "EPF/ETF Claim Status" },
        ];

        const handleSave = async () => {
            setSaving(true);
            try {
                await handleChecklistUpdate(record.id, tempValues);
                setIsOpen(false);
            } finally {
                setSaving(false);
            }
        };

        const allDone = record.isFinalSalarySettled && record.isEpfEtfClaimed;

        return (
            <Dialog open={isOpen} onOpenChange={setIsOpen}>
                <DialogTrigger asChild>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        className={`h-8 gap-2 ${allDone ? 'text-emerald-600 bg-emerald-50 border-emerald-100 opacity-80 cursor-not-allowed' : 'text-emerald-600 bg-emerald-50/50 border-emerald-100 hover:bg-emerald-100'}`}
                        disabled={allDone}
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        <span className="text-xs font-semibold">{allDone ? 'Checklist Completed' : 'Update Payroll Checklist'}</span>
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md bg-white rounded-xl border-0 shadow-2xl p-0 overflow-hidden">
                    <DialogHeader className="p-6 bg-slate-50 border-b border-slate-100">
                        <DialogTitle className="text-xl font-bold text-slate-900">Payroll Exit Checklist</DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 mt-1">
                            Process salary and EPF/ETF for {record.employee?.fullName}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-6 space-y-2">
                        {items.map((item) => (
                            <div
                                key={item.id}
                                className={`flex items-center gap-4 p-4 rounded-2xl border transition-all cursor-pointer ${tempValues[item.id] ? 'bg-emerald-50/50 border-emerald-200' : 'bg-white border-slate-100'}`}
                                onClick={() => {
                                    if (record[item.id] !== true && !saving) {
                                        setTempValues((prev: any) => ({ ...prev, [item.id]: !prev[item.id] }));
                                    }
                                }}
                            >
                                <Checkbox
                                    checked={tempValues[item.id]}
                                    onCheckedChange={(checked) => setTempValues((prev: any) => ({ ...prev, [item.id]: !!checked }))}
                                    disabled={record[item.id] === true || saving}
                                    className="h-5 w-5 rounded-lg border-2 border-slate-300"
                                />
                                <Label className="text-sm font-medium text-slate-700 cursor-pointer">{item.label}</Label>
                            </div>
                        ))}
                    </div>
                    <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100">
                        <Button variant="ghost" className="flex-1 h-12 rounded-2xl" onClick={() => setIsOpen(false)}>
                            {allDone ? "Close" : "Cancel"}
                        </Button>
                        {!allDone && (
                            <Button className="flex-1 h-12 rounded-2xl bg-emerald-600 text-white" onClick={handleSave} disabled={saving}>
                                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
                                Save
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    if (authLoading) return <div className="flex items-center justify-center min-h-[400px]"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>;

    return (
        <div className="max-w-7xl mx-auto space-y-6 p-6">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-gray-900">Payroll Offboarding</h1>
                    <p className="text-sm text-gray-500">Verify final settlements and statutory claim statuses.</p>
                </div>
                <div className="relative w-full md:w-80 group flex gap-2">
                    <div className="relative flex-1">
                        <Input
                            placeholder="Search employee..."
                            className="pl-4 pr-10 h-11 rounded-2xl border-slate-200 focus:border-indigo-500 transition-all shadow-sm"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    setSearchTerm(searchInput);
                                    setCurrentPage(1);
                                }
                            }}
                        />
                    </div>
                    <Button
                        onClick={() => {
                            setSearchTerm(searchInput);
                            setCurrentPage(1);
                        }}
                        className="h-11 w-11 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-100 flex items-center justify-center p-0 transition-all"
                    >
                        <Search className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setCurrentPage(1); }}>
                <div className="mb-4">
                    <TabsList className="bg-slate-100 p-1 rounded-lg inline-flex">
                        <TabsTrigger value="pending" className="px-4 py-2 text-sm font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                            Pending Checklist
                        </TabsTrigger>
                        <TabsTrigger value="history" className="px-4 py-2 text-sm font-medium rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">
                            Checklist History
                        </TabsTrigger>
                    </TabsList>
                </div>

            <Card className="border border-gray-200 shadow-sm overflow-hidden bg-white rounded-2xl p-5">
                <div className="flex-1">
                    <Table>
                        <TableHeader className="bg-gray-50">
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead>LWD</TableHead>
                                <TableHead className="text-center">Salary Settled</TableHead>
                                <TableHead className="text-center">EPF/ETF Status</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                Array.from({ length: limit }).map((_, i) => (
                                    <TableRow key={i} className="border-t border-gray-100">
                                        <TableCell className="px-4 py-4">
                                            <Skeleton className="h-4 w-32" />
                                            <Skeleton className="h-3 w-16 mt-1" />
                                        </TableCell>
                                        <TableCell className="px-4 py-4">
                                            <Skeleton className="h-4 w-24" />
                                        </TableCell>
                                        <TableCell className="px-4 py-4 text-center">
                                            <Skeleton className="h-6 w-16 mx-auto rounded-full" />
                                        </TableCell>
                                        <TableCell className="px-4 py-4 text-center">
                                            <Skeleton className="h-6 w-16 mx-auto rounded-full" />
                                        </TableCell>
                                        <TableCell className="px-4 py-4 text-right">
                                            <Skeleton className="h-8 w-32 ml-auto rounded-lg" />
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <>
                                    {records.map((r) => (
                                        <TableRow key={r.id}>
                                            <TableCell>
                                                <div className="font-medium text-gray-900">{r.employee?.fullName}</div>
                                                <div className="text-[10px] text-slate-500 uppercase tracking-tighter">{r.employee?.employeeNo}</div>
                                            </TableCell>
                                            <TableCell>{new Date(r.lastWorkingDay).toLocaleDateString()}</TableCell>
                                            <TableCell className="text-center">
                                                {r.isFinalSalarySettled ? <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100">Settled</Badge> : <Badge variant="outline" className="text-slate-400">Pending</Badge>}
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {r.isEpfEtfClaimed ? <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100">Claimed</Badge> : <Badge variant="outline" className="text-slate-400">Pending</Badge>}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <ChecklistModal record={r} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {!loading && records.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={5} className="h-40 text-center text-slate-400">
                                                No pending payroll records found.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </>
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
            </Card>
            </Tabs>
        </div>
    );
}
