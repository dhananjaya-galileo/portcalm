"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { getDivisionErPendingOffboarding, getDivisionErOffboardingHistory, updateDiscontinuationChecklist } from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Loader2, Search, CheckCircle2, AlertCircle, Check } from "lucide-react";
import toast from "react-hot-toast";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

export default function DivisionErOffboardingPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [allRecords, setAllRecords] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState("pending");
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const fetchFn = activeTab === "pending" ? getDivisionErPendingOffboarding : getDivisionErOffboardingHistory;
            const res = await fetchFn({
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
    }, [activeTab, currentPage, limit, searchTerm]);

    useEffect(() => {
        if (authData?.success) init();
    }, [authData?.success, init]);

    const records = allRecords;

    const handleChecklistUpdate = async (id: string, updates: any) => {
        try {
            const res = await updateDiscontinuationChecklist(id, updates);
            if (res.success) {
                setAllRecords(prev => prev.map(r => r.id === id ? { ...r, ...res.data } : r));
                toast.success("Division ER checklist updated");
                init(); // Refresh list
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
                    isAssetsReturned: record.isAssetsReturned,
                    isDivFormalitiesDone: record.isDivFormalitiesDone,
                    isExitInterviewDone: record.isExitInterviewDone,
                    returnTravelDate: record.returnTravelDate || "",
                });
            }
        }, [isOpen, record]);

        const isExpat = record?.employee?.isExpat;

        const items = [
            { id: "isAssetsReturned", label: "Assets Handed Over (IDs, etc.)", type: "boolean" as const },
            { id: "isDivFormalitiesDone", label: "Division-level Formalities", type: "boolean" as const },
            { id: "isExitInterviewDone", label: "Exit Interview (if applicable)", type: "boolean" as const },
            ...(isExpat ? [
                { id: "returnTravelDate", label: "Return Travel Date (Mandatory)", type: "date" as const, mandatory: true },
            ] : []),
        ];

        const allDone = record.isAssetsReturned && record.isDivFormalitiesDone && record.isExitInterviewDone && (!isExpat || record.returnTravelDate);

        const handleSave = async () => {
            setSaving(true);
            try {
                // Only send items Division ER owns (booleans + mandatory return travel date).
                const updates: any = {};
                items.forEach(item => {
                    updates[item.id] = tempValues[item.id];
                });
                await handleChecklistUpdate(record.id, updates);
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
                        className={`h-8 gap-2 ${allDone ? 'text-emerald-600 bg-emerald-50 border-emerald-100 opacity-80 cursor-not-allowed' : 'text-blue-600 bg-blue-50/50 border-blue-100 hover:bg-blue-100'}`}
                        disabled={allDone}
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        <span className="text-xs font-semibold">{allDone ? 'Checklist Completed' : 'Update ER Checklist'}</span>
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md bg-white rounded-xl border-0 shadow-2xl p-0 overflow-hidden">
                    <DialogHeader className="p-6 bg-slate-50 border-b border-slate-100">
                        <DialogTitle className="text-xl font-bold text-slate-900">Division ER Checklist</DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 mt-1">
                            Complete Division ER formalities for {record.employee?.fullName}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-6 space-y-2">
                        {items.map((item) => {
                            const isDone = record[item.id] === true || (item.type === "date" && !!record[item.id]);
                            return (
                                <div
                                    key={item.id}
                                    className={`flex items-center gap-4 p-4 rounded-2xl border transition-all ${item.type === "boolean" ? "cursor-pointer" : ""} ${tempValues[item.id] ? 'bg-indigo-50/50 border-indigo-200' : 'bg-white border-slate-100'}`}
                                    onClick={() => {
                                        if (item.type === "boolean" && !isDone && !saving) {
                                            setTempValues((prev: any) => ({ ...prev, [item.id]: !prev[item.id] }));
                                        }
                                    }}
                                >
                                    {item.type === "boolean" ? (
                                        <Checkbox
                                            checked={tempValues[item.id]}
                                            onCheckedChange={(checked) => setTempValues((prev: any) => ({ ...prev, [item.id]: !!checked }))}
                                            disabled={isDone || saving}
                                            className="h-5 w-5 rounded-lg border-2 border-slate-300"
                                        />
                                    ) : (
                                        <Input
                                            type="date"
                                            value={tempValues[item.id] ? new Date(tempValues[item.id]).toISOString().split("T")[0] : ""}
                                            onChange={(e) => setTempValues((prev: any) => ({ ...prev, [item.id]: e.target.value }))}
                                            disabled={isDone || saving}
                                            onClick={(e) => e.stopPropagation()}
                                            className="h-9 w-40 rounded-lg border-slate-300 focus:border-indigo-500"
                                        />
                                    )}
                                    <Label className={`text-sm font-medium text-slate-700 ${item.type === "boolean" ? "cursor-pointer" : ""}`}>
                                        {item.label}
                                        {item.mandatory && !tempValues[item.id] && (
                                            <span className="block text-[9px] font-bold text-rose-500 uppercase tracking-tighter mt-0.5">
                                                Mandatory for expats
                                            </span>
                                        )}
                                    </Label>
                                </div>
                            );
                        })}
                    </div>
                    <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100">
                        <Button variant="ghost" className="flex-1 h-12 rounded-2xl" onClick={() => setIsOpen(false)} disabled={saving}>
                            {allDone ? "Close" : "Cancel"}
                        </Button>
                        {!allDone && (
                            <Button className="flex-1 h-12 rounded-2xl bg-blue-600 text-white" onClick={handleSave} disabled={saving || (isExpat && !tempValues.returnTravelDate)}>
                                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
                                Save
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    };

    if (authLoading || loading) return <div className="flex items-center justify-center min-h-[400px]"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>;

    return (
        <div className="max-w-7xl mx-auto space-y-6 p-6">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="mb-6">
                    <h1 className="text-3xl font-bold text-gray-900">Division ER Offboarding</h1>
                    <p className="text-gray-600 mt-2 text-sm">Handle assets, formalities, and exit interviews for separating employees.</p>
                </div>
                <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        placeholder="Search employee..."
                        className="pl-9 h-11 rounded-2xl"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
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
                                    <TableHead className="text-center">Assets Returned</TableHead>
                                    <TableHead className="text-center">Div Formalities</TableHead>
                                    <TableHead className="text-center">Exit Interview</TableHead>
                                    <TableHead className="text-right">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {records.map((r) => (
                                    <TableRow key={r.id}>
                                        <TableCell>
                                            <div className="font-medium text-gray-900">{r.employee?.fullName}</div>
                                            <div className="text-[10px] text-slate-500 uppercase tracking-tighter">{r.employee?.employeeNo}</div>
                                        </TableCell>
                                        <TableCell>{new Date(r.lastWorkingDay).toLocaleDateString()}</TableCell>
                                        <TableCell className="text-center">
                                            {r.isAssetsReturned ? <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100">Done</Badge> : <Badge variant="outline" className="text-slate-400">Pending</Badge>}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {r.isDivFormalitiesDone ? <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100">Done</Badge> : <Badge variant="outline" className="text-slate-400">Pending</Badge>}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {r.isExitInterviewDone ? <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100">Done</Badge> : <Badge variant="outline" className="text-slate-400">Pending</Badge>}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <ChecklistModal record={r} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {records.length === 0 && <TableRow><TableCell colSpan={6} className="h-40 text-center text-slate-400">{activeTab === "pending" ? "No pending offboarding records found." : "No offboarding history found."}</TableCell></TableRow>}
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
