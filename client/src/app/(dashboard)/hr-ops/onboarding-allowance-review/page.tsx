"use client";

import { useCallback, useEffect, useState } from "react";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import {
  getPendingOnboardingAllowanceReviews,
  confirmOnboardingAllowanceReview,
  rejectOnboardingAllowanceReview,
  type OnboardingAllowanceReview,
} from "@/api/hr-ops/onboardingAllowanceReview";
import {
  FileText,
  Search,
  RefreshCw,
  Send,
  Loader2,
  Building2,
  DollarSign,
  Tag,
  AlertCircle,
  Eye,
  Download,
  X,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { RejectReasonDialog } from "@/components/modules/shared/RejectReasonDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import toast from "react-hot-toast";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { downloadFileByKey } from "@/utils/download-file";
import { getContractAllowanceLetterPdf } from "@/api/hris";

function StatusBadge({ signatory }: { signatory: string | null }) {
  if (!signatory) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-gray-50 text-gray-500 border border-gray-100">
        Not configured
      </span>
    );
  }

  const colorMap: Record<string, string> = {
    "General Manager": "bg-blue-50 text-blue-700 border-blue-100",
    "General HR Manager": "bg-cyan-50 text-cyan-700 border-cyan-100",
    "Senior Manager HR": "bg-teal-50 text-teal-700 border-teal-100",
    "Manager HR": "bg-indigo-50 text-indigo-700 border-indigo-100",
    CEO: "bg-purple-50 text-purple-700 border-purple-100",
    COO: "bg-violet-50 text-violet-700 border-violet-100",
  };

  const color = colorMap[signatory] || "bg-gray-50 text-gray-700 border-gray-100";

  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${color}`}>
      {signatory}
    </span>
  );
}

export default function HrOpsOnboardingAllowanceReviewPage() {
  const [mounted, setMounted] = useState(false);
  const [rows, setRows] = useState<OnboardingAllowanceReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [rejectRow, setRejectRow] = useState<OnboardingAllowanceReview | null>(null);
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPendingOnboardingAllowanceReviews(search);
      if (res?.success && res?.data) {
        setRows(res.data);
        setTotal(res.data.length);
        setTotalPages(Math.max(1, Math.ceil(res.data.length / limit)));
      } else {
        setRows([]);
        setTotal(0);
      }
    } catch (err) {
      console.error(err);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [search, limit]);

  useEffect(() => {
    setPage(1);
  }, [search, limit]);

  useEffect(() => {
    fetchData();
  }, [fetchData, page]);

  const handleConfirm = async (row: OnboardingAllowanceReview) => {
    if (!row.candidateId) return;
    if (!row.employeeId) {
      toast.error("Employee record not yet created — wait for onboarding reviewer.");
      return;
    }
    setGeneratingId(row.candidateId);
    try {
      const res = await confirmOnboardingAllowanceReview(row.candidateId);
      if (res?.success) {
        toast.success(res?.message || "Allowance letter generated successfully");
        fetchData();
      } else {
        toast.error(res?.message || "Failed to generate allowance letter");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error generating allowance letter");
    } finally {
      setGeneratingId(null);
    }
  };

  const handleReject = async (reason: string) => {
    if (!rejectRow) return;
    setRejecting(true);
    try {
      const res = await rejectOnboardingAllowanceReview(rejectRow.candidateId, reason);
      if (res?.success) {
        toast.success("Allowance review rejected. Division ER and Head have been notified.");
        setRejectRow(null);
        fetchData();
      } else {
        toast.error(res?.message || "Failed to reject allowance review");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reject allowance review");
    } finally {
      setRejecting(false);
    }
  };

  const handlePreview = async (row: OnboardingAllowanceReview) => {
    const fileKey = row.documentFileKey;
    if (!fileKey) {
      toast.error("Document not available");
      return;
    }
    setPreviewingId(row.candidateId);
    try {
      const blob = await getContractAllowanceLetterPdf(fileKey);
      if (blob && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      } else {
        toast.error("Document not available");
      }
    } catch {
      toast.error("Could not load preview");
    } finally {
      setPreviewingId(null);
    }
  };

  const handleDownload = async (row: OnboardingAllowanceReview) => {
    const fileKey = row.documentFileKey;
    if (!fileKey) {
      toast.error("Document not available");
      return;
    }
    setDownloadingId(row.candidateId);
    try {
      const filename = row.documentFileName || `Allowance_Letter_${row.fullName || "Employee"}`;
      const safeFilename = filename.replace(/[/\\?%*:|"<>]/g, "_");
      await downloadFileByKey(fileKey, safeFilename);
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingId(null);
    }
  };

  if (!mounted) return null;

  return (
    <HrGuard allowedRoles={[Role.HR_OPS]}>
      <div className="min-h-screen bg-[#f8fafc]">
        <div className="bg-white border-b border-slate-200/60 px-8 py-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="flex items-center gap-2 mb-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-100">
                  <FileText className="h-3 w-3 mr-1" />
                  HR Operations
                </span>
              </div>
              <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
                Onboarding <span className="text-blue-600">Allowance Review</span>
              </h1>
              <p className="text-slate-500 text-sm max-w-2xl">
                Review and confirm allowance details submitted by Division ER during onboarding. Once confirmed, the allowance letter will be generated and routed for approval.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="relative w-72 sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee name or ID..."
                  className="pl-9 h-11 bg-slate-50 border-slate-200 focus:bg-white transition-all rounded-xl w-full"
                />
              </div>
              <Button
                variant="outline"
                onClick={() => fetchData()}
                disabled={loading}
                className="h-11 px-4 gap-2 rounded-xl border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-all active:scale-95"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>
        </div>

        <div className="p-8">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 bg-white rounded-3xl border border-slate-100 shadow-sm">
              <Loader2 className="h-10 w-10 animate-spin text-blue-500 mb-4" />
              <p className="text-slate-500 font-medium">Fetching records...</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 bg-white rounded-3xl border border-slate-100 shadow-sm text-center p-8">
              <div className="w-20 h-20 rounded-full bg-slate-50 flex items-center justify-center mb-6">
                <FileText className="h-10 w-10 text-slate-300" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900">No pending reviews</h3>
              <p className="text-slate-500 max-w-xs mt-2">
                Candidates with allowance details will appear here once Division ER marks them as joined.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-3xl shadow-sm border border-slate-200/60 overflow-hidden flex flex-col">
              <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
                <table className="w-full text-sm min-w-[1100px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/50">
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Employee</th>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Department</th>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Allowances</th>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Allowance</th>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Salary + Allowance</th>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Approver</th>
                      <th className="px-6 py-4 text-right text-[11px] font-bold text-slate-500 uppercase tracking-wider">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => {
                      const isGenerating = generatingId === row.candidateId;
                      const hasDocument = !!row.documentFileKey;

                      return (
                        <tr key={row.candidateId} className="group hover:bg-blue-50/30 transition-all duration-200">
                          <td className="px-6 py-5">
                            <div className="flex items-center gap-4">
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-600 font-bold text-sm border border-blue-100 shadow-sm">
                                {(row.fullName ?? "?")[0]?.toUpperCase()}
                              </div>
                              <div>
                                <div className="font-semibold text-slate-900 text-sm">{row.fullName ?? "—"}</div>
                                <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                                  <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-medium uppercase tracking-tight">
                                    {row.employeeNo || row.employeeId || row.candidateId}
                                  </span>
                                  <span className="text-slate-300">|</span>
                                  <span>{row.designation}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <div className="flex items-center gap-2">
                              <Building2 className="h-3.5 w-3.5 text-slate-400" />
                              <span className="text-slate-600 font-medium">
                                {row.department?.replace(/_/g, " ") ?? "—"}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <div className="space-y-1">
                              {row.allowances.map((a, i) => (
                                <div key={i} className="flex items-center gap-2 text-xs">
                                  <Tag className="h-3 w-3 text-slate-400" />
                                  <span className="text-slate-700 font-medium">{a.type}</span>
                                  <span className="text-slate-500">USD {a.amount.toLocaleString()}</span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                              <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                              {row.totalAllowance.toLocaleString()}
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                              {row.combinedTotal.toLocaleString()}
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <StatusBadge signatory={row.approverSignatory} />
                          </td>
                          <td className="px-6 py-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handlePreview(row)}
                                disabled={!hasDocument || previewingId === row.candidateId}
                                className="h-9 w-9 text-slate-600 hover:bg-slate-100 hover:text-blue-600 rounded-xl transition-all"
                                title={hasDocument ? "Preview Letter" : "Document not available"}
                              >
                                {previewingId === row.candidateId ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDownload(row)}
                                disabled={!hasDocument || downloadingId === row.candidateId}
                                className="h-9 w-9 text-slate-600 hover:bg-slate-100 hover:text-blue-600 rounded-xl transition-all"
                                title={hasDocument ? "Download Letter" : "Document not available"}
                              >
                                {downloadingId === row.candidateId ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                                ) : (
                                  <Download className="h-4 w-4" />
                                )}
                              </Button>

                              {hasDocument ? (
                                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-100">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Already Confirmed
                                </span>
                              ) : row.openRejection ? (
                                <span
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-100 max-w-[260px]"
                                  title={row.openRejection.reason}
                                >
                                  <XCircle className="h-3 w-3 shrink-0" />
                                  <span className="truncate">Rejected: {row.openRejection.reason}</span>
                                </span>
                              ) : (
                                <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isGenerating}
                                  onClick={() => setRejectRow(row)}
                                  className="h-9 px-4 gap-2 border-rose-200 text-rose-700 hover:bg-rose-50 rounded-xl font-semibold"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject
                                </Button>
                                <Button
                                  size="sm"
                                  disabled={isGenerating || !row.employeeId}
                                  onClick={() => handleConfirm(row)}
                                  className="h-9 px-4 gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-200 border-0 rounded-xl font-semibold transition-all active:scale-95"
                                >
                                  {isGenerating ? (
                                    <>
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                      Generating…
                                    </>
                                  ) : (
                                    <>
                                      <Send className="h-3.5 w-3.5" />
                                      Confirm & Generate
                                    </>
                                  )}
                                </Button>
                                </>
                              )}

                              {!row.employeeId && (
                                <p className="text-[10px] text-amber-600 mt-1 flex items-center justify-end gap-1">
                                  <AlertCircle className="h-3 w-3" />
                                  Employee record pending
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-8 py-5 border-t border-slate-100 bg-slate-50/30">
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={total}
                  onPageChange={setPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <RejectReasonDialog
          open={!!rejectRow}
          onOpenChange={(open) => { if (!open) setRejectRow(null); }}
          submitting={rejecting}
          title="Reject Allowance Review"
          subjectLabel={`${rejectRow?.fullName ?? "Candidate"}: no allowance letter will be generated. Division ER and Division Head are told your reason and can resubmit once it is corrected.`}
          onSubmit={handleReject}
        />

        {/* PDF Preview Modal */}
        {previewUrl && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b">
                <h3 className="font-semibold text-gray-900">Allowance Letter Preview</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <iframe
                src={previewUrl}
                className="flex-1 w-full rounded-b-2xl"
                title="Allowance Letter PDF"
              />
            </div>
          </div>
        )}
      </div>
    </HrGuard>
  );
}
