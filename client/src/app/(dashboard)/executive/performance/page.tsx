"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  getConfirmationChangeLog,
  getSalaryIncrementDocumentPdf,
  approveSalaryIncrementLetter,
  type ConfirmationChangeLogEntry,
} from "@/api/hris";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  History,
  FileText,
  Loader2,
  X,
  ThumbsUp,
  Upload,
  FileSignature,
  FileUp,
  Eye,
  Download,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";


import { toast } from "sonner";
import { downloadFileByKey } from "@/utils/download-file";
import { ModalPortal } from "@/components/ui/modal-portal";

import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

/** Read role from cookie (fallback when store not yet rehydrated). */
function getRoleFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/\brole=([^;]+)/);
  return m ? decodeURIComponent(m[1].trim()) : null;
}

/** Normalize role string for comparison (handles spaces, casing, object with .name). */
function normalizeRole(value: unknown): string {
  if (typeof value === "string")
    return value.replace(/\s+/g, "_").toUpperCase();
  const name = (value as { name?: string } | null)?.name;
  return typeof name === "string"
    ? name.replace(/\s+/g, "_").toUpperCase()
    : "";
}

export default function ExecutivePerformancePage() {
  const storeRole = useAuthStore(
    (s) => s.auth?.user?.role as string | undefined,
  );
  const cookieRole =
    typeof document !== "undefined" ? getRoleFromCookie() : null;
  const userRole = storeRole ?? cookieRole ?? undefined;
  const roleStr = normalizeRole(userRole);
  const canApproveLetter =
    roleStr === Role.SENIOR_MANAGER_HR || roleStr === Role.GM || roleStr === Role.GENERAL_HR_MANAGER;

  const [changeLog, setChangeLog] = useState<ConfirmationChangeLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState<string>("");
  const [filterType, setFilterType] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveEntry, setApproveEntry] =
    useState<ConfirmationChangeLogEntry | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const [approveLoading, setApproveLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchChangeLog();
  }, []);

  useEffect(() => {
    if (!approveModalOpen) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(
        async (res: {
          success?: boolean;
          data?: UserDocument[];
          documents?: UserDocument[];
        }) => {
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.documents)
              ? res.documents
              : [];
          const first = list[0];
          const urlFromList =
            first?.fileUrl ??
            (first as { signedUrl?: string; url?: string })?.signedUrl ??
            (first as { signedUrl?: string; url?: string })?.url;
          if (urlFromList) {
            setProfileSignUrl(urlFromList);
            return;
          }
          if (first?.id) {
            try {
              const url = await getUserDocumentViewUrl(first.id);
              setProfileSignUrl(url ?? null);
            } catch {
              setProfileSignUrl(null);
            }
          }
        },
      )
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [approveModalOpen]);

  const handleDownloadPdf = useCallback(() => {
    if (!pdfUrl || !pdfTitle) return;
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = `${pdfTitle}.pdf`.replace(/[/\\?%*:|"<>]/g, "_"); // Sanitize filename
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [pdfUrl, pdfTitle]);

  const closePdfModal = useCallback(() => {
    setPdfModalOpen(false);
    setPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPdfTitle("");
    document.body.style.overflow = "";
  }, []);

  const fetchChangeLog = async () => {
    try {
      setLoading(true);
      const res = await getConfirmationChangeLog({ limit: 100 });
      if (res?.success && res?.data) {
        setChangeLog(Array.isArray(res.data.items) ? res.data.items : []);
      }
    } catch (err) {
      console.error("Failed to fetch change log:", err);
      toast.error("Failed to load performance data");
    } finally {
      setLoading(false);
    }
  };

  const handleViewDocument = async (entry: ConfirmationChangeLogEntry) => {
    const fileKey = entry.signedDocumentFileKey || entry.documentFileKey;
    if (!fileKey) return;
    try {
      setLoadingDocId(entry.id);
      const blob = await getSalaryIncrementDocumentPdf(fileKey);
      if (!blob || blob.size === 0) {
        toast.error("Document not available");
        return;
      }
      const url = URL.createObjectURL(
        blob.type === "application/pdf"
          ? blob
          : new Blob([blob], { type: "application/pdf" }),
      );
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(url);
      const docLabel =
        entry.documentType === "PROB-CONF" ? "Probation Confirmation" :
          entry.documentType === "SAL-INC-CONF" ? "Salary Increment" :
            entry.documentType === "PROB-SAL-INC" ? "Probation & Salary Increment" :
              entry.documentType === "PERF-PROMO" ? "Promotion with Salary Increment" :
                "Confirmation";
      setPdfTitle(
        `${docLabel} - ${entry.employee?.fullName ?? "Employee"}`,
      );
      document.body.style.overflow = "hidden";
      setPdfModalOpen(true);
    } catch (err) {
      toast.error("Could not load document");
    } finally {
      setLoadingDocId(null);
    }
  };

  const openApproveModal = (entry: ConfirmationChangeLogEntry) => {
    setApproveEntry(entry);
    setSignatureFile(null);
    setProfileSignUrl(null);
    setProfileSignLoading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setApproveModalOpen(true);
  };

  const closeApproveModal = () => {
    setApproveModalOpen(false);
    setApproveEntry(null);
    setSignatureFile(null);
    setProfileSignUrl(null);
  };

  const handleApprove = async () => {
    if (!approveEntry) return;
    if (!profileSignUrl && !signatureFile) {
      toast.error(
        "Please upload your signature in Profile first, or upload a signature file",
      );
      return;
    }
    setApproveLoading(true);
    try {
      const res = await approveSalaryIncrementLetter(
        approveEntry.id,
        signatureFile ?? undefined,
      );
      const ok =
        (res as { success?: boolean; data?: { success?: boolean } })?.success ??
        (res as { data?: { success?: boolean } })?.data?.success;
      if (ok) {
        toast.success("Salary increment letter approved successfully");
        closeApproveModal();
        await fetchChangeLog();
      } else {
        toast.error("Approval failed");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setApproveLoading(false);
    }
  };

  const filteredLogs = changeLog.filter(log => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch = !term ||
      log.employee?.fullName?.toLowerCase().includes(term) ||
      log.employee?.employeeNo?.toLowerCase().includes(term);

    if (!matchesSearch) return false;
    if (filterType === "all") return true;
    return log.documentType === filterType;
  });

  // Reset to page 1 when filter or search changes
  useEffect(() => { setCurrentPage(1); }, [filterType, searchTerm]);

  const totalFiltered = filteredLogs.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / itemsPerPage));
  const startIdx = (currentPage - 1) * itemsPerPage;
  const paginatedLogs = filteredLogs.slice(startIdx, startIdx + itemsPerPage);

  const getReviewCategory = (entry: ConfirmationChangeLogEntry) => {
    const backendType = entry.confirmation?.review?.type;

    if (backendType === "ADHOC") return "Ad-hoc";
    if (backendType === "PROBATION") return "Probation";

    // Fallback to inference for older records or specific doc types
    const type = entry.documentType;
    if (type === "PERF-ADHOC" || type === "ADHOC-LETTER") return "Ad-hoc";
    if (type === "PROB-CONF" || type === "PROB-SAL-INC") return "Probation";
    if (type === "PERF-REN") return "Contract";
    return "Normal";
  };

  const getDocTypeLabel = (type?: string | null) => {
    switch (type) {
      case "PROB-CONF": return "Probation Only";
      case "SAL-INC-CONF": return "Salary Increments";
      case "PROB-SAL-INC": return "Probation & Inc";
      case "PERF-PROMO": return "Promo & Salary";
      case "PERF-ADHOC": return "Ad-hoc Review";
      case "PERF-REN": return "Normal Review";
      default: return "—";
    }
  };

  /** Returns a human-readable letter name used in the approval modal description. */
  const getApprovalLetterDescription = (type?: string | null): string => {
    switch (type) {
      case "PROB-CONF": return "Probation Confirmation letter";
      case "SAL-INC-CONF": return "Salary Increment letter";
      case "PROB-SAL-INC": return "Probation Confirmation & Salary Increment letter";
      case "PERF-PROMO": return "Promotion with Salary Increment letter";
      case "PERF-ADHOC": return "Ad-hoc Performance Review letter";
      case "PERF-REN": return "Performance Review letter";
      default: return "confirmation letter";
    }
  };

  const counts = useMemo(() => {
    return {
      all: changeLog.length,
      "PROB-CONF": changeLog.filter(l => l.documentType === "PROB-CONF").length,
      "SAL-INC-CONF": changeLog.filter(l => l.documentType === "SAL-INC-CONF").length,
      "PROB-SAL-INC": changeLog.filter(l => l.documentType === "PROB-SAL-INC").length,
      "PERF-PROMO": changeLog.filter(l => l.documentType === "PERF-PROMO").length,
      // "PERF-ADHOC": changeLog.filter(l => l.documentType === "PERF-ADHOC").length,
      // "PERF-REN": changeLog.filter(l => l.documentType === "PERF-REN").length,
    };
  }, [changeLog]);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto">
      <ExecutiveApprovalPageHeader
        title="Performance & Salary Changes"
        description="Salary increments and promotions applied by HR Ops. View confirmation letters where available."
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200/50 w-fit overflow-x-auto no-scrollbar">
          <button
            onClick={() => setFilterType("all")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${filterType === "all"
              ? "bg-white text-blue-600 shadow-sm border border-slate-200/60"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
              }`}
          >
            All
            <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${filterType === 'all' ? 'bg-blue-50 text-blue-600' : 'bg-slate-200 text-slate-600'}`}>
              {counts.all}
            </span>
          </button>
          <button
            onClick={() => setFilterType("PROB-CONF")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${filterType === "PROB-CONF"
              ? "bg-white text-blue-600 shadow-sm border border-slate-200/60"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
              }`}
          >
            Probation Only
            <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${filterType === 'PROB-CONF' ? 'bg-blue-50 text-blue-600' : 'bg-slate-200 text-slate-600'}`}>
              {counts["PROB-CONF"]}
            </span>
          </button>
          <button
            onClick={() => setFilterType("SAL-INC-CONF")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${filterType === "SAL-INC-CONF"
              ? "bg-white text-blue-600 shadow-sm border border-slate-200/60"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
              }`}
          >
            Salary Increments
            <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${filterType === 'SAL-INC-CONF' ? 'bg-blue-50 text-blue-600' : 'bg-slate-200 text-slate-600'}`}>
              {counts["SAL-INC-CONF"]}
            </span>
          </button>
          <button
            onClick={() => setFilterType("PROB-SAL-INC")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${filterType === "PROB-SAL-INC"
              ? "bg-white text-blue-600 shadow-sm border border-slate-200/60"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
              }`}
          >
            Probation & Inc
            <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${filterType === 'PROB-SAL-INC' ? 'bg-blue-50 text-blue-600' : 'bg-slate-200 text-slate-600'}`}>
              {counts["PROB-SAL-INC"]}
            </span>
          </button>
          <button
            onClick={() => setFilterType("PERF-PROMO")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${filterType === "PERF-PROMO"
              ? "bg-white text-blue-600 shadow-sm border border-slate-200/60"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/30 border border-transparent"
              }`}
          >
            Promo & Salary
            <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${filterType === 'PERF-PROMO' ? 'bg-blue-50 text-blue-600' : 'bg-slate-200 text-slate-600'}`}>
              {counts["PERF-PROMO"]}
            </span>
          </button>
        </div>

        <div className="relative w-full md:w-[300px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search Name or Employee ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          />
        </div>
      </div>


      <Card className="border border-gray-200 bg-white shadow-sm overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Loading...</span>
            </div>
          ) : changeLog.length === 0 ? (
            <div className="py-12 text-center text-gray-500">
              <History className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p className="text-sm font-medium">
                No salary or promotion changes yet
              </p>
              <p className="text-xs mt-1">Applied changes will appear here</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-600 border-b border-gray-100 bg-gray-50">
                    <th className="py-3 px-4 font-medium">Employee</th>
                    <th className="py-3 px-4 font-medium">Employee No</th>
                    <th className="py-3 px-4 font-medium">Review Type</th>
                    <th className="py-3 px-4 font-medium">Change Type</th>
                    <th className="py-3 px-4 font-medium">Previous Salary</th>
                    <th className="py-3 px-4 font-medium">New Salary</th>
                    <th className="py-3 px-4 font-medium">Increment</th>
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium">Letter</th>
                    <th className="py-3 px-4 text-right">Actions</th>

                  </tr>
                </thead>
                <tbody>
                  {paginatedLogs.map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <span className="font-medium text-gray-900 truncate">
                            {entry.employee?.fullName ?? "—"}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {entry.employee?.email ?? ""}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-gray-600">
                          {entry.employee?.employeeNo ?? "—"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-semibold px-2 py-0 rounded-full border-none ${getReviewCategory(entry) === "Ad-hoc"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-indigo-50 text-indigo-700"
                            }`}
                        >
                          {getReviewCategory(entry)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className="text-[10px] font-semibold px-2 py-0 rounded-full bg-blue-50 text-blue-700 border-none"
                        >
                          {getDocTypeLabel(entry.documentType)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-gray-700">
                        {entry.employee?.currencyType ?? "USD"}{" "}
                        {parseFloat(entry.previousSalary).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-gray-700 font-medium">
                        {entry.employee?.currencyType ?? "USD"}{" "}
                        {parseFloat(entry.newSalary).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        {entry.salaryIncrementAmount != null ? (
                          <span className="text-green-600 font-medium">
                            +{entry.employee?.currencyType ?? "USD"}{" "}
                            {entry.salaryIncrementAmount.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-gray-500 text-xs">
                        {new Date(entry.appliedAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4">
                        {entry.documentFileKey ? (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                              onClick={() => handleViewDocument(entry)}
                              disabled={loadingDocId === entry.id}
                              title="View Document"
                            >
                              {loadingDocId === entry.id ? (
                                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                              onClick={() => downloadFileByKey(
                                entry.signedDocumentFileKey || entry.documentFileKey!,
                                `Performance Letter - ${entry.employee?.fullName || 'Employee'}`
                              )}
                              title="Download Document"
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : (
                          <span className="text-gray-300 text-xs italic">N/A</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex justify-end items-center">
                          {canApproveLetter && entry.documentFileKey && (
                            entry.approvedBySeniorManagerId || entry.signedDocumentFileKey ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border-transparent text-[10px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap">
                                Approved
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                className="h-8 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] rounded-full shadow transition-all active:scale-95"
                                onClick={() => openApproveModal(entry)}
                              >
                                Approve
                              </Button>

                            )
                          )}
                        </div>
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {!loading && totalFiltered > 0 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 bg-white text-sm text-gray-600">
              <span>
                Showing <strong>{startIdx + 1}</strong> –{" "}
                <strong>{Math.min(startIdx + itemsPerPage, totalFiltered)}</strong>{" "}
                of <strong>{totalFiltered}</strong> entr{totalFiltered !== 1 ? "ies" : "y"}
              </span>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-gray-500">Rows:</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                    className="border border-gray-200 rounded-lg px-2 py-1 text-xs bg-white focus:ring-1 focus:ring-gray-300 outline-none"
                  >
                    {[5, 10, 20, 50].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="h-7 w-7 flex items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    &lsaquo;
                  </button>
                  <span className="px-2 text-xs font-medium text-gray-700">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    className="h-7 w-7 flex items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    &rsaquo;
                  </button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* PDF viewer modal */}
      {pdfModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50">
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={closePdfModal}
              aria-hidden
            />
            <div className="absolute inset-0 flex items-center justify-center p-2 sm:p-4">
              <div
                className="relative flex flex-col w-full max-w-7xl max-h-[95vh] bg-white rounded-xl shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 bg-gray-50 shrink-0">
                  <h3 className="font-semibold text-gray-900 truncate pr-4">
                    {pdfTitle}
                  </h3>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={closePdfModal}
                      className="rounded-lg p-2 hover:bg-gray-200 transition-colors"
                      aria-label="Close"
                    >
                      <X className="h-5 w-5 text-gray-600" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 min-h-0 bg-gray-100">
                  {pdfUrl && (
                    <iframe
                      src={`${pdfUrl}#toolbar=1&navpanes=1&scrollbar=1`}
                      title="Confirmation of Salary Increment"
                      className="w-full h-full min-h-[85vh] border-0 outline-none"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Senior Manager: Ok To Proceed approve modal */}
      <Dialog
        open={approveModalOpen}
        onOpenChange={(open) => !open && closeApproveModal()}
      >
        <DialogContent className="max-w-md bg-white rounded-lg shadow-2xl border-0 p-0 overflow-hidden">
          <div className="p-6 space-y-6">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-900">
                <ThumbsUp className="h-6 w-6 text-blue-600" />
                Ok To Proceed
              </DialogTitle>

            </DialogHeader>

            <div className="space-y-4">
              <p className="text-sm text-gray-600 leading-relaxed">
                Approve the{" "}
                <strong>{getApprovalLetterDescription(approveEntry?.documentType)}</strong>{" "}
                for{" "}
                <strong>{approveEntry?.employee?.fullName ?? "this employee"}</strong>.
                {" "}Your signature will be placed on the document.
              </p>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                </div>

                {profileSignLoading ? (
                  <div className="flex items-center gap-3 p-4 rounded-2xl bg-gray-50 border border-gray-100 italic">
                    <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                    <span className="text-xs text-gray-500 font-medium">Fetching profile signature...</span>
                  </div>
                ) : profileSignUrl ? (
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-blue-50/50 border border-blue-100">
                    <div className="h-16 w-32 bg-white rounded-xl border border-blue-100 flex items-center justify-center p-2 shadow-sm overflow-hidden">
                      <img
                        src={profileSignUrl}
                        alt="Profile Signature"
                        className="max-h-full max-w-full object-contain mix-blend-multiply"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <span className="text-sm text-blue-900 font-medium leading-tight">
                      Signature from Profile will be used
                    </span>
                  </div>
                ) : (
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100 text-xs text-blue-700 font-medium">
                    No signature found in your profile. Please upload one below or in your profile settings.
                  </div>
                )}


                <div className="border-2 border-dashed border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center gap-3 hover:border-blue-200 hover:bg-blue-50/10 transition-all cursor-pointer"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".jpg,.jpeg,.png,.webp,.svg"
                    onChange={(e) => setSignatureFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-2 h-9 border-blue-200 text-blue-700 hover:bg-blue-50 rounded-xl font-bold"
                  >
                    <Upload className="h-4 w-4" />
                    {signatureFile ? "Change file" : "Upload signature (optional)"}
                  </Button>

                  {signatureFile && (
                    <div className="flex items-center gap-2 text-xs text-slate-600 font-medium animate-in fade-in slide-in-from-top-1">
                      <FileUp className="h-3.5 w-3.5 text-blue-500" />
                      <span className="truncate max-w-[200px]">{signatureFile.name} ({(signatureFile.size / 1024).toFixed(1)} KB)</span>
                      <button type="button" onClick={(e) => { e.stopPropagation(); setSignatureFile(null); }} className="p-1 hover:bg-rose-50 rounded-lg text-rose-500 transition-colors">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="gap-3 sm:gap-0 pt-4 border-t border-slate-50 flex flex-col sm:flex-row">
              <Button
                variant="ghost"
                onClick={closeApproveModal}
                disabled={approveLoading}
                className="flex-1 rounded-2xl h-12 font-bold text-slate-500 hover:bg-slate-50 transition-all"
              >
                Cancel
              </Button>
              <Button
                onClick={handleApprove}
                disabled={
                  approveLoading ||
                  (profileSignLoading && !signatureFile) ||
                  (!profileSignLoading && !profileSignUrl && !signatureFile)
                }
                className="flex-1 rounded-2xl h-12 bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 shadow-lg shadow-blue-100 transition-all active:scale-95"
              >
                {approveLoading ? (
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
