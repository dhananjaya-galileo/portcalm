"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import {
    getEligibleExpatEmployees,
    createVisaCancellationBatch,
    getVisaCancellationBatches
} from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, History, Send, Eye, ChevronLeft, ChevronRight, Search, Globe } from "lucide-react";
import toast from "react-hot-toast";
import { viewFileByKey } from "@/utils/view-file";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Discontinuation = {
    id: string;
    employee: {
        fullName: string;
        employeeId: string;
        employeeNo?: string;
        nationality?: string;
        visaImmigration?: Array<{ passportNumber?: string }>;
    };
};

type VisaBatch = {
    id: string;
    batchNumber: string;
    status: "PENDING" | "APPROVED";
    createdAt: string;
    documentPdfFileKey?: string;
    signedDocumentFileKey?: string;
    employees: Array<{
        discontinuation: {
            employee: { fullName: string; employeeId: string; employeeNo?: string }
        }
    }>;
};

export default function VisaTeamHeadVisaCancellationsPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [batches, setBatches] = useState<VisaBatch[]>([]);
    const [eligibleExpats, setEligibleExpats] = useState<Discontinuation[]>([]);
    const [selectedExpats, setSelectedExpats] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState<string | null>(null);

    // Search & filter state
    const [searchInput, setSearchInput] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [nationalityFilter, setNationalityFilter] = useState("all");
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [eligiblePage, setEligiblePage] = useState(1);

    // Batch history pagination
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [total, setTotal] = useState(0);

    const fetchBatches = useCallback(async () => {
        try {
            const res = await getVisaCancellationBatches({ page, limit });
            if (res?.success) {
                setBatches(res.data);
                setTotal(res.pagination?.total ?? res.data.length);
            }
        } catch (err) {
            console.error("Failed to load batches:", err);
        }
    }, [page, limit]);

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const expatRes = await getEligibleExpatEmployees();
            if (expatRes?.success) setEligibleExpats(expatRes.data);
        } catch (err) {
            console.error("Failed to load records:", err);
            toast.error("Failed to load visa cancellation data.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (authData?.success) init();
    }, [authData?.success, init]);

    useEffect(() => {
        if (authData?.success) fetchBatches();
    }, [authData?.success, page, limit, fetchBatches]);

    const handleCreateVisaBatch = async () => {
        if (selectedExpats.length === 0) return;
        setProcessing("visa-batch");
        try {
            const res = await createVisaCancellationBatch(selectedExpats);
            if (res.success) {
                toast.success("Visa cancellation batch created and sent to GM");
                setSelectedExpats([]);
                await init();
            } else {
                toast.error(res.message || "Failed to create batch");
            }
        } catch (err) {
            toast.error("Failed to create batch");
        } finally {
            setProcessing(null);
        }
    };

    // Unique nationalities for filter dropdown
    const nationalities = useMemo(() => {
        const unique = new Set(eligibleExpats.map(e => e.employee?.nationality).filter(Boolean));
        return Array.from(unique) as string[];
    }, [eligibleExpats]);

    // Filtered & paginated eligible expats
    const filteredExpats = useMemo(() => {
        return eligibleExpats.filter(exp => {
            const name = exp.employee?.fullName?.toLowerCase() ?? "";
            const id = exp.employee?.employeeId?.toLowerCase() ?? "";
            const q = searchQuery.toLowerCase();
            const matchesSearch = !q || name.includes(q) || id.includes(q);
            const matchesNationality = nationalityFilter === "all" || exp.employee?.nationality === nationalityFilter;
            return matchesSearch && matchesNationality;
        });
    }, [eligibleExpats, searchQuery, nationalityFilter]);

    const totalEligiblePages = Math.ceil(filteredExpats.length / rowsPerPage);
    const paginatedExpats = filteredExpats.slice((eligiblePage - 1) * rowsPerPage, eligiblePage * rowsPerPage);

    const handleClearFilters = () => {
        setSearchInput("");
        setSearchQuery("");
        setNationalityFilter("all");
        setEligiblePage(1);
    };

    const toggleSelectAll = () => {
        const allIds = paginatedExpats.map(e => e.id);
        const allSelected = allIds.every(id => selectedExpats.includes(id));
        if (allSelected) {
            setSelectedExpats(prev => prev.filter(id => !allIds.includes(id)));
        } else {
            setSelectedExpats(prev => Array.from(new Set([...prev, ...allIds])));
        }
    };

    if (authLoading || loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
        );
    }

    const allPageSelected = paginatedExpats.length > 0 && paginatedExpats.every(e => selectedExpats.includes(e.id));

    return (
        <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
            <div className="mb-6">
                <h1 className="text-3xl font-bold text-gray-900">Visa Cancellations</h1>
                <p className="text-gray-600 mt-2 text-sm">
                    Manage expat visa cancellations. Select eligible employees to generate a cancellation batch request for GM approval.
                </p>
            </div>

            <Tabs defaultValue="create" className="w-full">
                <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit mb-6">
                    <TabsList className="bg-transparent h-auto p-0 gap-1 flex">
                        <TabsTrigger value="create" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-blue-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
                            Create Batch
                        </TabsTrigger>
                        <TabsTrigger value="history" className="px-6 py-2 rounded-xl data-[state=active]:bg-white data-[state=active]:text-emerald-600 border border-transparent data-[state=active]:border-slate-200/60 text-sm font-semibold transition-all duration-300 h-10">
                            Batch History
                        </TabsTrigger>
                    </TabsList>
                </div>

                {/* ── CREATE BATCH TAB ── */}
                <TabsContent value="create" className="space-y-4">
                    {/* Search & Filters Card */}
                    <Card className="border border-slate-200 shadow-sm rounded-2xl bg-white p-5 space-y-4">
                        {/* Search row */}
                        <div className="flex gap-3">
                            <Input
                                placeholder="Search by name, employee no..."
                                value={searchInput}
                                onChange={e => setSearchInput(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter") { setSearchQuery(searchInput); setEligiblePage(1); } }}
                                className="flex-1 h-11 rounded-xl border-slate-200 text-sm placeholder:text-slate-400 focus:border-blue-400"
                            />
                            <Button
                                onClick={() => { setSearchQuery(searchInput); setEligiblePage(1); }}
                                className="h-11 px-7 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm"
                            >
                                Search
                            </Button>
                        </div>

                        {/* Filter dropdowns */}
                        <div className="flex flex-wrap gap-3 items-center">
                            <Select value={nationalityFilter} onValueChange={v => { setNationalityFilter(v); setEligiblePage(1); }}>
                                <SelectTrigger className="w-[180px] h-10 rounded-xl border-slate-200 text-sm">
                                    <SelectValue placeholder="All nationalities" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All nationalities</SelectItem>
                                    {nationalities.map(nat => (
                                        <SelectItem key={nat} value={nat}>{nat}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select value={String(rowsPerPage)} onValueChange={v => { setRowsPerPage(Number(v)); setEligiblePage(1); }}>
                                <SelectTrigger className="w-[140px] h-10 rounded-xl border-slate-200 text-sm">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {[10, 20, 50].map(n => (
                                        <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {(searchQuery || nationalityFilter !== "all") && (
                                <button
                                    onClick={handleClearFilters}
                                    className="text-sm text-blue-600 hover:underline font-medium"
                                >
                                    Clear Filters
                                </button>
                            )}
                        </div>
                    </Card>

                    {/* Results Table Card */}
                    <Card className="border border-slate-200 shadow-sm rounded-2xl bg-white overflow-hidden">
                        {/* Count + Generate button row */}
                        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
                            <span className="text-sm font-semibold text-slate-600">
                                {filteredExpats.length} eligible expat{filteredExpats.length !== 1 ? "s" : ""} found
                            </span>
                            {selectedExpats.length > 0 && (
                                <Button
                                    disabled={processing === "visa-batch"}
                                    onClick={handleCreateVisaBatch}
                                    className="h-9 px-5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow shadow-blue-100 transition-all active:scale-95"
                                >
                                    {processing === "visa-batch"
                                        ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                                        : <Send className="h-3.5 w-3.5 mr-1.5" />}
                                    Generate Batch ({selectedExpats.length})
                                </Button>
                            )}
                        </div>

                        <div className="overflow-x-auto">
                            <Table className="text-sm">
                                <TableHeader>
                                    <TableRow className="bg-gray-50 hover:bg-gray-50 border-none">
                                        <th className="px-4 py-3 w-10">
                                            <Checkbox
                                                checked={allPageSelected}
                                                onCheckedChange={toggleSelectAll}
                                                className="rounded border-slate-300 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                            />
                                        </th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Employee</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Nationality</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Passport No.</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {paginatedExpats.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={5} className="h-52 text-center">
                                                <div className="flex flex-col items-center justify-center text-slate-300">
                                                    <Globe className="h-10 w-10 mb-2 opacity-30" />
                                                    <p className="text-sm font-medium text-slate-400">No eligible expats found.</p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        paginatedExpats.map(exp => {
                                            const isSelected = selectedExpats.includes(exp.id);
                                            const passport = exp.employee?.visaImmigration?.[0]?.passportNumber ?? "—";
                                            return (
                                                <TableRow
                                                    key={exp.id}
                                                    className={`border-t border-slate-100 cursor-pointer transition-colors ${isSelected ? "bg-blue-50 hover:bg-blue-50" : "hover:bg-slate-50"}`}
                                                    onClick={() =>
                                                        setSelectedExpats(prev =>
                                                            prev.includes(exp.id) ? prev.filter(i => i !== exp.id) : [...prev, exp.id]
                                                        )
                                                    }
                                                >
                                                    <TableCell className="px-4 py-3 w-10" onClick={e => e.stopPropagation()}>
                                                        <Checkbox
                                                            checked={isSelected}
                                                            onCheckedChange={() =>
                                                                setSelectedExpats(prev =>
                                                                    prev.includes(exp.id) ? prev.filter(i => i !== exp.id) : [...prev, exp.id]
                                                                )
                                                            }
                                                            className="rounded border-slate-300 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                                        />
                                                    </TableCell>
                                                    <TableCell className="px-4 py-3">
                                                        <div className="flex items-center gap-3">
                                                            <div className="h-9 w-9 rounded-full bg-indigo-50 flex items-center justify-center text-sm font-bold text-indigo-600 shrink-0">
                                                                {exp.employee?.fullName?.charAt(0) ?? "?"}
                                                            </div>
                                                            <div>
                                                                <p className="text-sm font-semibold text-slate-800">{exp.employee?.fullName}</p>
                                                                <p className="text-xs text-slate-400">{exp.employee?.employeeId ?? exp.employee?.employeeNo}</p>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="px-4 py-3 text-sm text-slate-600">{exp.employee?.nationality ?? "—"}</TableCell>
                                                    <TableCell className="px-4 py-3 text-sm text-slate-600 font-mono">{passport}</TableCell>
                                                    <TableCell className="px-4 py-3">
                                                        <Badge variant="outline" className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-600 border-orange-200">
                                                            PENDING BATCH
                                                        </Badge>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </div>

                        {/* Pagination */}
                        {filteredExpats.length > 0 && (
                            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                                <span>
                                    Showing {(eligiblePage - 1) * rowsPerPage + 1}–{Math.min(eligiblePage * rowsPerPage, filteredExpats.length)} of {filteredExpats.length}
                                </span>
                                <div className="flex items-center gap-1">
                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => setEligiblePage(p => Math.max(p - 1, 1))} disabled={eligiblePage === 1}>
                                        <ChevronLeft className="h-4 w-4" />
                                    </Button>
                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0 bg-blue-600 text-white hover:bg-blue-700 hover:text-white border-blue-600">
                                        {eligiblePage}
                                    </Button>
                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => setEligiblePage(p => Math.min(p + 1, totalEligiblePages))} disabled={eligiblePage >= totalEligiblePages}>
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </Card>
                </TabsContent>

                {/* ── BATCH HISTORY TAB ── */}
                <TabsContent value="history">
                    <Card className="border border-slate-200 shadow-sm rounded-2xl bg-white overflow-hidden">
                        <div className="p-5 bg-gray-50 border-b border-gray-200">
                            <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                                <History className="h-4 w-4 text-blue-600" />
                                Expat Batch History
                            </h3>
                        </div>
                        <div className="overflow-x-auto">
                            <Table className="text-sm">
                                <TableHeader>
                                    <TableRow className="bg-gray-50 hover:bg-gray-50 border-none">
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Batch Reference</th>
                                        <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 uppercase tracking-wide">Employees</th>
                                        <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wide">Document</th>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {batches.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="h-40 text-center">
                                                <p className="text-xs text-slate-400 font-medium">No visa cancellation batches generated yet.</p>
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        batches.map(v => (
                                            <TableRow key={v.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                                                <TableCell className="px-4 py-3 font-medium text-slate-700">{v.batchNumber}</TableCell>
                                                <TableCell className="px-4 py-3 text-center">
                                                    <div className="flex justify-center -space-x-2">
                                                        {v.employees.slice(0, 3).map((be, i) => (
                                                            <div key={i} className="h-7 w-7 rounded-full bg-indigo-50 border-2 border-white flex items-center justify-center text-[10px] font-black text-indigo-600 shadow-sm" title={be.discontinuation.employee.fullName}>
                                                                {be.discontinuation.employee.fullName.charAt(0)}
                                                            </div>
                                                        ))}
                                                        {v.employees.length > 3 && (
                                                            <div className="h-7 w-7 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[10px] font-black text-slate-400 shadow-sm">
                                                                +{v.employees.length - 3}
                                                            </div>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-center">
                                                    <Badge variant="outline" className={`text-[9px] font-semibold px-2 py-0.5 rounded-full ${v.status === "APPROVED" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                                                        {v.status}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => viewFileByKey(v.signedDocumentFileKey || v.documentPdfFileKey || "")}
                                                        className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-slate-500">
                            <span>Showing {total === 0 ? 0 : (page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total} entries</span>
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2">
                                    <span>Rows:</span>
                                    <select
                                        value={limit}
                                        onChange={e => { setLimit(Number(e.target.value)); setPage(1); }}
                                        className="border border-slate-200 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400"
                                    >
                                        <option value={10}>10</option>
                                        <option value={20}>20</option>
                                        <option value={50}>50</option>
                                    </select>
                                </div>
                                <div className="flex items-center gap-1">
                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => setPage(p => Math.max(p - 1, 1))} disabled={page === 1}>
                                        <ChevronLeft className="h-4 w-4" />
                                    </Button>
                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0 bg-blue-600 text-white hover:bg-blue-700 hover:text-white border-blue-600">
                                        {page}
                                    </Button>
                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => setPage(p => p + 1)} disabled={page * limit >= total}>
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
