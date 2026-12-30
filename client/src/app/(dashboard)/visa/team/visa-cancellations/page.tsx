"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import {
    getEligibleExpatEmployees,
    createVisaCancellationBatch,
    getVisaCancellationBatches,
    updateDiscontinuationChecklist
} from "@/api/hris";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHeader, TableRow, TableHead } from "@/components/ui/table";
import { Loader2, User, History, Plus, Send, Eye } from "lucide-react";
import toast from "react-hot-toast";
import { viewFileByKey } from "@/utils/view-file";

type Discontinuation = {
    id: string;
    employee: {
        fullName: string;
        employeeId: string;
        employeeNo: string;
        nationality?: string;
    };
    isPassportHandedOver: boolean;
    isPassportCollected: boolean;
    passportCollectedDate?: string | null;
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
            employee: { fullName: string; employeeId: string; employeeNo: string }
        }
    }>;
};

export default function VisaTeamVisaCancellationsPage() {
    const { data: authData, loading: authLoading } = useAuthMe(true);
    const [batches, setBatches] = useState<VisaBatch[]>([]);
    const [eligibleExpats, setEligibleExpats] = useState<Discontinuation[]>([]);
    const [selectedExpats, setSelectedExpats] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState<string | null>(null);

    const markPassportAction = async (exp: Discontinuation, action: "handover" | "collect") => {
        setProcessing(`${exp.id}-${action}`);
        try {
            const updates: any = {};
            if (action === "handover") {
                updates.isPassportHandedOver = true;
            } else {
                updates.isPassportCollected = true;
                updates.passportCollectedDate = new Date().toISOString();
            }
            const res = await updateDiscontinuationChecklist(exp.id, updates);
            if (res.success) {
                toast.success(`Passport ${action === "handover" ? "handed over" : "collected"}`);
                setEligibleExpats(prev => prev.map(e => e.id === exp.id ? { ...e, ...res.data } : e));
            } else {
                toast.error("Passport update failed");
            }
        } catch (err: any) {
            toast.error(err?.message || "Failed to update passport status");
        } finally {
            setProcessing(null);
        }
    };

    const init = useCallback(async () => {
        try {
            setLoading(true);
            const [expatRes, batchRes] = await Promise.all([
                getEligibleExpatEmployees(),
                getVisaCancellationBatches()
            ]);

            if (expatRes?.success) setEligibleExpats(expatRes.data);
            if (batchRes?.success) setBatches(batchRes.data);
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

    const handleCreateVisaBatch = async () => {
        if (selectedExpats.length === 0) return;
        setProcessing("visa-batch");
        try {
            const res = await createVisaCancellationBatch(selectedExpats);
            if (res.success) {
                toast.success("Visa cancellation batch created and sent to GM for approval");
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

    if (authLoading || loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
            <div className="mb-6">
                <h1 className="text-2xl font-semibold text-gray-900">Visa Cancellations</h1>
                <p className="text-sm text-gray-500 mt-1">
                    Manage expat visa cancellations. Select eligible employees to generate a cancellation batch request for GM approval.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-1 border-0 shadow-lg shadow-slate-100 rounded-3xl overflow-hidden bg-white flex flex-col">
                    <div className="p-6 bg-gray-50 border-b border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                            <Plus className="h-4 w-4 text-blue-600" />
                            Create New Batch
                        </h3>
                        <p className="text-[10px] text-gray-500 mt-1 font-medium">Select expat employees to initiate visa cancellation</p>
                    </div>
                    <div className="p-4 flex-1 overflow-y-auto space-y-2 min-h-[200px] max-h-[500px]">
                        {eligibleExpats.length === 0 ? (
                            <div className="py-12 text-center flex flex-col items-center justify-center h-full">
                                <User className="h-8 w-8 text-slate-200 mb-2" />
                                <p className="text-xs text-slate-400 font-medium">No expat employees eligible for visa batching.</p>
                            </div>
                        ) : (
                            eligibleExpats.map(exp => (
                                <div key={exp.id} className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${selectedExpats.includes(exp.id) ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-white border-slate-100 hover:border-blue-200'}`}
                                    onClick={() => {
                                        setSelectedExpats(prev => prev.includes(exp.id) ? prev.filter(i => i !== exp.id) : [...prev, exp.id]);
                                    }}
                                >
                                    <Checkbox checked={selectedExpats.includes(exp.id)} className="rounded-full border-slate-300 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600" />
                                    <div className="flex flex-col">
                                        <span className="text-xs font-medium text-slate-700">{exp.employee?.fullName}</span>
                                        <span className="text-[10px] text-slate-400 font-medium">{exp.employee?.employeeNo} • {exp.employee?.nationality}</span>
                                    </div>
                                    <div className="ml-auto flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                        <Badge variant="outline" className={`text-[9px] font-semibold ${exp.isPassportCollected ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : exp.isPassportHandedOver ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                            {exp.isPassportCollected ? "Collected" : exp.isPassportHandedOver ? "Held by Visa Team" : "Not collected"}
                                        </Badge>
                                        {exp.isPassportHandedOver && !exp.isPassportCollected && (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="h-6 px-2 text-[9px] font-semibold text-emerald-700 hover:bg-emerald-50 rounded"
                                                onClick={() => markPassportAction(exp, "collect")}
                                                disabled={processing === `${exp.id}-collect`}
                                            >
                                                {processing === `${exp.id}-collect` ? <Loader2 className="h-3 w-3 animate-spin" /> : "Collect"}
                                            </Button>
                                        )}
                                        {!exp.isPassportHandedOver && (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="h-6 px-2 text-[9px] font-semibold text-indigo-700 hover:bg-indigo-50 rounded"
                                                onClick={() => markPassportAction(exp, "handover")}
                                                disabled={processing === `${exp.id}-handover`}
                                            >
                                                {processing === `${exp.id}-handover` ? <Loader2 className="h-3 w-3 animate-spin" /> : "Handover"}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                    {eligibleExpats.length > 0 && (
                        <div className="p-4 bg-gray-50/50 border-t border-gray-200">
                            <Button
                                disabled={selectedExpats.length === 0 || processing === "visa-batch"}
                                onClick={handleCreateVisaBatch}
                                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-2xl shadow-lg shadow-blue-100 transition-all active:scale-95"
                            >
                                {processing === "visa-batch" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
                                Generate Batch Request ({selectedExpats.length})
                            </Button>
                        </div>
                    )}
                </Card>

                <Card className="lg:col-span-2 border-0 shadow-lg shadow-slate-100 rounded-3xl overflow-hidden bg-white">
                    <div className="p-6 bg-gray-50 border-b border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                            <History className="h-4 w-4 text-blue-600" />
                            Expat Batch History
                        </h3>
                    </div>
                    <div className="overflow-x-auto">
                        <Table className="text-sm">
                            <TableHeader className="bg-gray-50 text-gray-600">
                                <TableRow className="border-none">
                                    <th className="px-4 py-3 text-left font-medium">Batch Reference</th>
                                    <th className="px-4 py-3 text-center font-medium">Employees</th>
                                    <th className="px-4 py-3 text-center font-medium">Status</th>
                                    <th className="px-4 py-3 text-right font-medium">Document</th>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {batches.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="h-40 text-center">
                                            <p className="text-xs text-slate-400 font-medium tracking-tight">No visa cancellation batches generated yet.</p>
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
                </Card>
            </div>
        </div>
    );
}
