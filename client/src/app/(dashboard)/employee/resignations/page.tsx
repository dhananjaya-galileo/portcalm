"use client";

import { useEffect, useState } from "react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { getEmployeeByEmail } from "@/api/employee";
import { getEmployeeResignations, submitResignation, requestResignationCancelWithdraw } from "@/api/hris";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, FileText, Calendar, AlertCircle, Clock, CheckCircle2, XCircle, Eye } from "lucide-react";
import toast from "react-hot-toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ModalPortal } from "@/components/ui/modal-portal";
import { getContractAllowanceLetterPdf } from "@/api/hris";
import { X } from "lucide-react";
import { viewFileByKey } from "@/utils/view-file";

type Resignation = {
  id: string;
  reason: string;
  proposedLwd: string;
  confirmedLwd?: string;
  createdAt: string;
  status: string;
  divisionErReviewedAt?: string;
  supervisorApprovedAt?: string;
  divisionHeadApprovedAt?: string;
  supervisorComment?: string;
  divisionHeadComment?: string;
  resignationFileKey?: string;
  resignationFileName?: string;
  cancelWithdrawStatus?: string;
  cancelWithdrawType?: string;
};

const TERMINAL_RESIGNATION_STATUSES = ["APPROVED", "REJECTED", "CANCELLED"];

export default function EmployeeResignationsPage() {
  const { data: authData, loading: authLoading } = useAuthMe(true);
  const [employee, setEmployee] = useState<any>(null);
  const [resignations, setResignations] = useState<Resignation[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState("");
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<string>("submit");
  const [filter, setFilter] = useState<"PENDING" | "APPROVED">("PENDING");
  const [reason, setReason] = useState("");
  const [lastWorkingDay, setLastWorkingDay] = useState("");
  const [file, setFile] = useState<File | null>(null);

  // Withdraw an in-flight resignation
  const [withdrawTarget, setWithdrawTarget] = useState<Resignation | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);

  const pendingCount = resignations.filter(r => !TERMINAL_RESIGNATION_STATUSES.includes(r.status)).length;
  const approvedCount = resignations.filter(r => r.status === "APPROVED").length;

  useEffect(() => {
    async function init() {
      try {
        const empRes = await getEmployeeByEmail();
        if (empRes?.success && empRes?.data) {
          setEmployee(empRes.data);
          const resignRes = await getEmployeeResignations(empRes.data.id);
          if (resignRes?.success) {
            setResignations(resignRes.data);
            const hasActive = resignRes.data.some((r: any) => r.status !== "REJECTED" && r.status !== "CANCELLED");
            if (hasActive) {
              setActiveTab("history");
              // If we have an approved one but no pending, default to approved filter
              const hasPending = resignRes.data.some((r: any) => !TERMINAL_RESIGNATION_STATUSES.includes(r.status));
              if (!hasPending && resignRes.data.some((r: any) => r.status === "APPROVED")) {
                setFilter("APPROVED");
              }
            }
          }
        }
      } catch (err) {
        console.error("Failed to load resignation data:", err);
      } finally {
        setLoading(false);
      }
    }
    if (authData?.success) init();
  }, [authData?.success]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id) return;
    if (!reason || !lastWorkingDay) {
      toast.error("Please fill in all required fields");
      return;
    }
    if (reason.length < 10) {
      toast.error("Reason must be at least 10 characters long");
      return;
    }

    if (file) {
      if (file.type !== "application/pdf") {
        toast.error("Only PDF files are allowed");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("File size must be less than 5MB");
        return;
      }
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("reason", reason);
      const isoLwd = new Date(lastWorkingDay).toISOString();
      formData.append("proposedLwd", isoLwd);
      if (file) formData.append("resignationFile", file);

      const res = await submitResignation(employee.id, formData);
      if (res.status === 201 || res.status === 200) {
        toast.success("Resignation submitted successfully");
        setReason("");
        setLastWorkingDay("");
        setFile(null);
        const resignRes = await getEmployeeResignations(employee.id);
        if (resignRes?.success) {
          setResignations(resignRes.data);
          setActiveTab("history");
          setFilter("PENDING");
        }
      } else {
        toast.error(res.data?.message || "Failed to submit resignation");
      }
    } catch (err) {
      toast.error("An error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const openWithdraw = (r: Resignation) => {
    setWithdrawTarget(r);
    setWithdrawOpen(true);
  };

  const handleWithdraw = async (_type: "CANCEL" | "WITHDRAW", reason: string) => {
    if (!withdrawTarget || !employee?.id) return;
    setWithdrawSubmitting(true);
    try {
      const res = await requestResignationCancelWithdraw(withdrawTarget.id, reason, "WITHDRAW");
      if ((res as any)?.success) {
        toast.success("Resignation withdrawal requested. Division Head approval is required.");
        setWithdrawOpen(false);
        const resignRes = await getEmployeeResignations(employee.id);
        if (resignRes?.success) setResignations(resignRes.data);
      } else {
        toast.error((res as any)?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const handleViewDocument = async (r: Resignation) => {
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
      setPdfTitle(`Resignation Letter - ${employee?.fullName}`);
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

  const getStatusDisplay = (r: Resignation) => {
    if (r.cancelWithdrawStatus === "PENDING_APPROVAL") {
      return { label: "Withdrawal Pending Approval", color: "bg-amber-50 text-amber-700 border-amber-200" };
    }
    const s = r.status;
    if (s === "APPROVED") return { label: "Fully Approved", color: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    if (s === "REJECTED") return { label: "Rejected", color: "bg-red-50 text-red-700 border-red-200" };
    if (s === "CANCELLED") return { label: "Withdrawn", color: "bg-slate-100 text-slate-600 border-slate-200" };
    if (s === "PENDING_DIVISION_ER") return { label: "Pending Division ER", color: "bg-amber-50 text-amber-700 border-amber-200" };
    if (s === "PENDING_SUPERVISOR_APPROVAL") return { label: "Pending Supervisor", color: "bg-amber-50 text-amber-700 border-amber-200" };
    if (s === "PENDING_DIVISION_HEAD_APPROVAL") return { label: "Pending Division Head", color: "bg-amber-50 text-amber-700 border-amber-200" };
    return { label: s.replace(/_/g, ' '), color: "bg-slate-50 text-slate-700 border-slate-200" };
  };

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  const hasActiveResignation = resignations.some(r => r.status !== "REJECTED" && r.status !== "CANCELLED");
  const filteredResignations = resignations.filter(r => {
    if (filter === "PENDING") return !TERMINAL_RESIGNATION_STATUSES.includes(r.status);
    if (filter === "APPROVED") return r.status === "APPROVED";
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-8 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Resignations</h1>
        <p className="text-slate-500 text-base">Submit and track your resignation requests with ease.</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="bg-slate-100/50 p-1.5 rounded-2xl w-fit mb-8">
          <TabsTrigger value="submit" className="rounded-xl px-8 py-4 data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all" disabled={hasActiveResignation}>
            <Plus className="h-4 w-4 mr-2" />
            Submit New
          </TabsTrigger>
          <TabsTrigger value="history" className="rounded-xl px-8 py-4 data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all">
            <Clock className="h-4 w-4 mr-2" />
            My Requests {(pendingCount + approvedCount) > 0 && (
              <Badge variant="secondary" className="ml-2 bg-indigo-100 text-indigo-700 hover:bg-indigo-100 border-0">
                {pendingCount + approvedCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="submit" className="mt-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle>Submit Resignation</CardTitle>
              <CardDescription>
                Provide the details for your resignation. Your request will go through supervisor, Division ER, and Division Head for approval.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="lastWorkingDay">Proposed Last Working Day</Label>
                    <div className="relative">
                      <Input
                        id="lastWorkingDay"
                        type="date"
                        min={new Date().toISOString().split("T")[0]}
                        value={lastWorkingDay}
                        onChange={(e) => setLastWorkingDay(e.target.value)}
                        required
                        className="pl-10"
                      />
                      <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="file">Resignation Letter (Optional)</Label>
                    <Input
                      id="file"
                      type="file"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      accept=".pdf"
                    />
                    <p className="text-xs text-slate-500">Supported format: PDF. Max 5MB.</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="reason">Reason for Resignation</Label>
                    <span className={`text-[10px] font-bold uppercase tracking-widest ${reason.length < 10 ? 'text-amber-500' : 'text-emerald-500'}`}>
                      {reason.length < 10 ? `${10 - reason.length} characters remaining` : 'Minimum reached'}
                    </span>
                  </div>
                  <Textarea
                    id="reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Briefly explain the reason for your resignation (min. 10 characters)..."
                    rows={4}
                    required
                    className={reason.length > 0 && reason.length < 10 ? 'border-amber-300 focus-visible:ring-amber-500/20' : ''}
                  />
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex gap-3">
                  <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-800">
                    <p className="font-semibold">Important Notice</p>
                    <p>Once submitted, your resignation will trigger the offboarding process. Please ensure all details are correct as this action may be irreversible once approved by the management.</p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="min-w-[150px] cursor-pointer bg-black hover:bg-black/90 text-white font-black uppercase tracking-widest text-xs h-10 rounded-lg shadow-xl shadow-indigo-100 transition-all border-0"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <FileText className="h-4 w-4 mr-2" />
                    )}
                    {submitting ? "SUBMITTING..." : "SUBMIT"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-6">
          <Card className="border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/30 border-b border-slate-100 pb-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl">My Resignation Requests</CardTitle>
                  <CardDescription>Track the approval status of your resignation requests.</CardDescription>
                </div>
                <div className="flex items-center bg-slate-100 p-1 rounded-xl w-fit">
                  <Button
                    variant={filter === "PENDING" ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setFilter("PENDING")}
                    className={`rounded-lg px-4 h-8 text-xs font-semibold transition-all ${filter === "PENDING" ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500'}`}
                  >
                    Pending
                    <Badge className="ml-2 bg-indigo-50 text-indigo-600 border-0 h-4 px-1.5 text-[10px]">{pendingCount}</Badge>
                  </Button>
                  <Button
                    variant={filter === "APPROVED" ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setFilter("APPROVED")}
                    className={`rounded-lg px-4 h-8 text-xs font-semibold transition-all ${filter === "APPROVED" ? 'bg-white shadow-sm text-emerald-600' : 'text-slate-500'}`}
                  >
                    Approved
                    <Badge className="ml-2 bg-emerald-50 text-emerald-600 border-0 h-4 px-1.5 text-[10px]">{approvedCount}</Badge>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {filteredResignations.length === 0 ? (
                <div className="text-center py-20 bg-white">
                  <div className="bg-slate-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-slate-100">
                    <FileText className="h-8 w-8 text-slate-300" />
                  </div>
                  <p className="text-slate-500 font-medium tracking-tight">No {filter.toLowerCase()} requests found.</p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 rounded-lg">
                  <Table className="text-sm">
                    <TableHeader className="bg-gray-50 text-gray-600">
                      <TableRow className="hover:bg-transparent border-none">
                        <th className="px-4 py-3 text-left font-medium">Employee No</th>
                        <th className="px-4 py-3 text-left font-medium">Employee Name</th>
                        <th className="px-4 py-3 text-left font-medium">Proposed LWD</th>
                        <th className="px-4 py-3 text-left font-medium">Reason</th>
                        <th className="px-4 py-3 text-left font-medium text-center">Letter</th>
                        <th className="px-4 py-3 text-left font-medium text-center border-l border-gray-200">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredResignations.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((r) => {
                        const status = getStatusDisplay(r);
                        return (
                          <TableRow key={r.id} className="group border-t border-gray-100 hover:bg-gray-50 transition-colors">
                            <TableCell className="px-4 py-3">
                              <span className="font-medium text-gray-900">
                                {employee?.employeeNo || "—"}
                              </span>
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              <span className="font-medium text-gray-900">
                                {employee?.fullName || "—"}
                              </span>
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              <div className="flex flex-col">
                                <span className="text-sm font-medium text-gray-700">
                                  {new Date(r.confirmedLwd || r.proposedLwd).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                                </span>
                                <span className="text-[10px] text-gray-400 italic">Submitted {new Date(r.createdAt).toLocaleDateString()}</span>
                              </div>
                            </TableCell>
                            <TableCell className="px-4 py-3 max-w-[250px]">
                              <p className="text-sm text-gray-600 truncate" title={r.reason}>"{r.reason}"</p>
                            </TableCell>
                            <TableCell className="text-center">
                              {r.resignationFileKey ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 rounded-lg hover:bg-white hover:shadow-sm border border-transparent hover:border-slate-200 transition-all"
                                  onClick={() => handleViewDocument(r)}
                                  disabled={loadingDocId === r.id}
                                >
                                  {loadingDocId === r.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                                  ) : (
                                    <Eye className="h-4 w-4 text-slate-400" />
                                  )}
                                </Button>
                              ) : <span className="text-slate-200">-</span>}
                            </TableCell>
                            <TableCell className="px-4 py-3 text-center border-l border-gray-100">
                              <Badge variant="outline" className={`${status.color} border px-3 py-0.5 rounded-full text-[10px] font-semibold tracking-tight`}>
                                {status.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-right">
                              {!TERMINAL_RESIGNATION_STATUSES.includes(r.status) && (
                                r.cancelWithdrawStatus === "PENDING_APPROVAL" ? (
                                  <span className="text-[10px] font-semibold text-amber-600">Withdrawal Pending</span>
                                ) : (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openWithdraw(r)}
                                    className="h-7 px-3 rounded-lg text-[10px] font-semibold text-slate-600 border-slate-200 hover:bg-slate-50"
                                  >
                                    Withdraw
                                  </Button>
                                )
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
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

      <CancelWithdrawDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        submitting={withdrawSubmitting}
        fixedType="WITHDRAW"
        title="Withdraw Resignation"
        submitLabel="Withdraw Request"
        subjectLabel="This will ask the Division Head to approve withdrawing your resignation."
        onSubmit={handleWithdraw}
      />
    </div>
  );
}
