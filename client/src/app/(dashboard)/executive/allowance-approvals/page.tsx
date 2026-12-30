"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  getContractRenewalAllowances,
  getContractAllowanceLetterPdf,
  approveContractAllowanceLetter,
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
  FileText,
  Loader2,
  X,
  ThumbsUp,
  Upload,
  FileSignature,
  FileUp,
  CheckCircle,
  Eye,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

type ReviewRow = {
  id: string;
  employeeId: string;
  rating: number;
  reviewPeriod: string;
  status: string;
  createdAt: string;
  employee?: {
    id: string;
    employeeId: string | null;
    employeeNo?: string | null;
    fullName: string;
    email: string;
    isExpat?: boolean;
  };
  allowanceLetter?: {
    id: string;
    allowanceType: string;
    allowanceAmount: number;
    effectiveDate: string;
    isApprovedByGm: boolean;
    documentFileKey: string | null;
    signedDocumentFileKey?: string | null;
  } | null;
};

export default function GmAllowanceApprovalsPage() {
  const user = useAuthStore((s) => s.auth?.user);
  const canApprove =
    user?.role === Role.GM ||
    user?.role === Role.CEO ||
    user?.role === Role.SENIOR_MANAGER_HR ||
    user?.role === Role.GENERAL_HR_MANAGER;

  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState("");

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveRow, setApproveRow] = useState<ReviewRow | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const [approveLoading, setApproveLoading] = useState(false);

  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getContractRenewalAllowances({
        page,
        limit: pageSize,
        search: searchQuery || undefined,
        hasAllowanceLetter: true,
      });
      if (res?.success) {
        // Data is now server-paginated
        setRows(res.data || []);
        if (res.pagination) {
          setTotalCount(res.pagination.total);
          setTotalPages(res.pagination.totalPages);
        } else {
          // Fallback if pagination object is missing but data is returned
          setTotalCount(res.data.length);
          setTotalPages(1);
        }
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load allowance letters");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchQuery]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!approveModalOpen) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(async (res: any) => {
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.documents)
            ? res.documents
            : [];
        const first = list[0];
        const url = first?.fileUrl || first?.signedUrl || first?.url;
        if (url) {
          setProfileSignUrl(url);
        } else if (first?.id) {
          try {
            const viewedUrl = await getUserDocumentViewUrl(first.id);
            setProfileSignUrl(viewedUrl || null);
          } catch {
            setProfileSignUrl(null);
          }
        }
      })
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [approveModalOpen]);

  const closePdfModal = useCallback(() => {
    setPdfModalOpen(false);
    setPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPdfTitle("");
    document.body.style.overflow = "";
  }, []);

  const handleViewDocument = async (row: ReviewRow) => {
    if (!row.id) return;
    try {
      setLoadingDocId(row.id);
      const fileKey =
        row.allowanceLetter?.signedDocumentFileKey ||
        row.allowanceLetter?.documentFileKey;
      if (!fileKey) {
        toast.error("Document not generated yet");
        return;
      }
      const blob = await getContractAllowanceLetterPdf(fileKey);
      if (!blob || blob.size === 0) {
        toast.error("Document not available");
        return;
      }
      const url = URL.createObjectURL(blob);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(url);
      setPdfTitle(`Allowance Letter - ${row.employee?.fullName}`);
      document.body.style.overflow = "hidden";
      setPdfModalOpen(true);
    } catch (err) {
      toast.error("Could not load document");
    } finally {
      setLoadingDocId(null);
    }
  };

  const openApproveModal = (row: ReviewRow) => {
    setApproveRow(row);
    setSignatureFile(null);
    setApproveModalOpen(true);
  };

  const closeApproveModal = () => {
    setApproveModalOpen(false);
    setApproveRow(null);
    setSignatureFile(null);
  };

  const handleApprove = async () => {
    if (!approveRow) return;
    if (!profileSignUrl && !signatureFile) {
      toast.error(
        "Please ensure you have a signature in your Profile or upload one.",
      );
      return;
    }
    setApproveLoading(true);
    try {
      const res = await approveContractAllowanceLetter(
        approveRow.id,
        signatureFile || undefined,
      );
      if (res?.success) {
        toast.success("Allowance letter approved and signed!");
        closeApproveModal();
        fetchData();
      } else {
        toast.error("Approval failed");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to approve");
    } finally {
      setApproveLoading(false);
    }
  };

  const pendingCount = rows.filter((r) => !r.allowanceLetter?.isApprovedByGm).length;
  const signedCount = rows.filter((r) => r.allowanceLetter?.isApprovedByGm).length;

  const getInitials = (name?: string) =>
    (name || "?")
      .split(" ")
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <ExecutiveApprovalPageHeader
        title="Allowance Letter Approvals"
        description="Review and sign allowance letters for contract renewals."
      >
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search employee..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all w-64 bg-white"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="gap-2 h-10 px-4 rounded-xl"
          >
            <Loader2 className={`h-4 w-4 ${loading ? "animate-spin" : "hidden"}`} />
            Refresh
          </Button>
        </div>
      </ExecutiveApprovalPageHeader>

      {/* Stats strip */}
      {!loading && totalCount > 0 && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white border border-gray-100 rounded-2xl px-5 py-4 flex items-center gap-4 shadow-sm">
            <div className="h-10 w-10 rounded-xl bg-blue-50 flex items-center justify-center">
              <FileText className="h-5 w-5 text-blue-500" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{totalCount}</p>
              <p className="text-xs text-gray-500 font-medium">Total Letters</p>
            </div>
          </div>
          <div className="bg-white border border-amber-100 rounded-2xl px-5 py-4 flex items-center gap-4 shadow-sm">
            <div className="h-10 w-10 rounded-xl bg-amber-50 flex items-center justify-center">
              <Loader2 className="h-5 w-5 text-amber-500" />
            </div>
            <div>
              <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
              <p className="text-xs text-gray-500 font-medium">Pending Sign</p>
            </div>
          </div>
          <div className="bg-white border border-emerald-100 rounded-2xl px-5 py-4 flex items-center gap-4 shadow-sm">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 flex items-center justify-center">
              <CheckCircle className="h-5 w-5 text-emerald-500" />
            </div>
            <div>
              <p className="text-2xl font-bold text-emerald-600">{signedCount}</p>
              <p className="text-xs text-gray-500 font-medium">Approved & Signed</p>
            </div>
          </div>
        </div>
      )}

      <Card className="border border-gray-200 bg-white shadow-sm overflow-hidden rounded-2xl">
        <CardContent className="p-0">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center text-gray-400 gap-3">
              <Loader2 className="h-9 w-9 animate-spin text-amber-400" />
              <span className="text-sm font-medium">Loading pending approvals...</span>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-24 flex flex-col items-center justify-center text-gray-500 gap-3">
              <div className="h-16 w-16 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center">
                <CheckCircle className="h-8 w-8 text-gray-300" />
              </div>
              <p className="font-semibold text-gray-800">No pending approvals</p>
              <p className="text-sm text-gray-400">All generated allowance letters have been approved.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-gray-100 bg-gradient-to-r from-gray-50 to-gray-50/30">
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide">#</th>
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide">Employee</th>
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide">Emp. Type</th>
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide">Allowance</th>
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide">Amount</th>
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide">Effective Date</th>
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                    <th className="py-3.5 px-6 text-xs font-semibold text-gray-500 uppercase tracking-wide text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => {
                    const approved = row.allowanceLetter?.isApprovedByGm;
                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-gray-50 transition-colors hover:bg-amber-50/30 ${approved ? "bg-white" : "bg-white"}`}
                      >
                        {/* Row number */}
                        <td className="py-4 px-6">
                          <span className="text-xs font-semibold text-gray-400">
                            {(page - 1) * pageSize + idx + 1}
                          </span>
                        </td>

                        {/* Employee */}
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm">
                              {getInitials(row.employee?.fullName)}
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900 leading-tight">{row.employee?.fullName}</p>
                              <p className="text-xs text-gray-400 mt-0.5">{row.employee?.employeeNo}</p>
                            </div>
                          </div>
                        </td>

                        {/* Emp Type */}
                        <td className="py-4 px-6">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold ${
                            row.employee?.isExpat
                              ? "bg-purple-50 text-purple-700 border border-purple-200"
                              : "bg-sky-50 text-sky-700 border border-sky-200"
                          }`}>
                            {row.employee?.isExpat ? "Expat" : "Local"}
                          </span>
                        </td>

                        {/* Allowance type */}
                        <td className="py-4 px-6">
                          <span className="text-gray-700 font-medium">{row.allowanceLetter?.allowanceType || "—"}</span>
                        </td>

                        {/* Amount */}
                        <td className="py-4 px-6">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-100 rounded-lg text-xs font-bold">
                            USD {row.allowanceLetter?.allowanceAmount ?? "—"}
                          </span>
                        </td>

                        {/* Effective date */}
                        <td className="py-4 px-6">
                          <span className="text-gray-600 text-sm">
                            {row.allowanceLetter?.effectiveDate
                              ? new Date(row.allowanceLetter.effectiveDate).toLocaleDateString("en-GB", {
                                  day: "2-digit", month: "short", year: "numeric",
                                })
                              : "—"}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="py-4 px-6">
                          {approved ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle className="h-3.5 w-3.5" />
                              Approved & Signed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Pending Sign
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-4 px-6">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleViewDocument(row)}
                              disabled={loadingDocId === row.id}
                              className="h-8 w-8 p-0 rounded-lg border-gray-200 hover:border-amber-300 hover:bg-amber-50 transition-all"
                            >
                              {loadingDocId === row.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Eye className="h-3.5 w-3.5 text-gray-500" />
                              )}
                            </Button>
                            {canApprove && !approved && (
                              <Button
                                size="sm"
                                onClick={() => openApproveModal(row)}
                                className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white gap-1.5 text-xs font-semibold shadow-sm shadow-amber-200 transition-all"
                              >
                                <ThumbsUp className="h-3.5 w-3.5" />
                                Sign & Approve
                              </Button>
                            )}
                            {approved && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                                <CheckCircle className="h-3.5 w-3.5" />
                                Signed
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {rows.length > 0 && !loading && (
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/40 flex items-center justify-between">
              <p className="text-xs text-gray-500 font-medium">
                Showing{" "}
                <span className="text-gray-800 font-semibold">{(page - 1) * pageSize + 1}</span>
                {" "}–{" "}
                <span className="text-gray-800 font-semibold">{Math.min(page * pageSize, totalCount)}</span>
                {" "}of{" "}
                <span className="text-gray-800 font-bold">{totalCount}</span> entries
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg px-3 gap-1 text-xs"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <div className="flex items-center gap-1 px-3 py-1.5 bg-white border border-gray-200 rounded-lg shadow-sm">
                  <span className="text-xs font-bold text-gray-800">{page}</span>
                  <span className="text-[10px] text-gray-400 mx-1">of</span>
                  <span className="text-xs font-bold text-gray-800">{totalPages || 1}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg px-3 gap-1 text-xs"
                  disabled={page === totalPages || totalPages === 0}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* PDF Viewer */}
      {pdfModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closePdfModal} />
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden">
              <div className="px-6 py-4 border-b flex items-center justify-between bg-gray-50">
                <h3 className="font-bold text-gray-900">{pdfTitle}</h3>
                <Button variant="ghost" size="sm" onClick={closePdfModal}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <div className="flex-1 bg-gray-100">
                {pdfUrl && <iframe src={pdfUrl} className="w-full h-full border-0" />}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Approve Modal */}
      <Dialog open={approveModalOpen} onOpenChange={(open) => !open && closeApproveModal()}>
        <DialogContent className="max-w-md bg-white rounded-2xl shadow-2xl border-0 p-0 overflow-hidden">
          {/* Modal header */}
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100 px-6 py-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3 text-lg font-bold text-gray-900">
                <div className="h-9 w-9 rounded-xl bg-amber-100 flex items-center justify-center">
                  <ThumbsUp className="h-5 w-5 text-amber-600" />
                </div>
                Sign & Approve Letter
              </DialogTitle>
            </DialogHeader>
            {approveRow && (
              <div className="mt-3 flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white text-xs font-bold shrink-0">
                  {getInitials(approveRow.employee?.fullName)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">{approveRow.employee?.fullName}</p>
                  <p className="text-xs text-gray-500">{approveRow.allowanceLetter?.allowanceType} · USD {approveRow.allowanceLetter?.allowanceAmount}</p>
                </div>
              </div>
            )}
          </div>

          <div className="p-6 space-y-5">
            <p className="text-sm text-gray-600 leading-relaxed">
              Your signature will be embedded into the allowance letter document.
            </p>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                <FileSignature className="h-4 w-4 text-amber-600" />
                Your Signature
              </div>

              {profileSignLoading ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-gray-50 border border-gray-100">
                  <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                  <span className="text-xs text-gray-500 font-medium">Fetching profile signature...</span>
                </div>
              ) : profileSignUrl ? (
                <div className="flex items-center gap-4 p-4 rounded-xl bg-emerald-50/60 border border-emerald-100">
                  <div className="h-14 w-28 bg-white rounded-lg border border-emerald-100 flex items-center justify-center p-2 shadow-sm overflow-hidden">
                    <img
                      src={profileSignUrl}
                      alt="Profile Signature"
                      className="max-h-full max-w-full object-contain mix-blend-multiply"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">Signature ready</p>
                    <p className="text-xs text-gray-500 mt-0.5">Profile signature will be used</p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 text-xs text-amber-700 font-medium">
                  No signature found in your profile. Upload one below or in your profile settings.
                </div>
              )}

              <div
                className="border-2 border-dashed border-gray-200 rounded-xl p-4 flex flex-col items-center gap-2 hover:border-amber-300 hover:bg-amber-50/20 transition-all cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={(e) => setSignatureFile(e.target.files?.[0] || null)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2 h-9 border-amber-200 text-amber-700 hover:bg-amber-50 rounded-lg font-semibold"
                >
                  <Upload className="h-4 w-4" />
                  {signatureFile ? "Change signature file" : "Upload signature (optional)"}
                </Button>
                {signatureFile && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                    <FileUp className="h-3.5 w-3.5 text-blue-500" />
                    <span className="truncate max-w-[180px]">{signatureFile.name}</span>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setSignatureFile(null); }}
                      className="p-0.5 hover:bg-rose-50 rounded text-rose-400 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 pb-6 pt-0 gap-3 flex flex-row">
            <Button
              variant="outline"
              onClick={closeApproveModal}
              className="flex-1 rounded-xl h-11 font-semibold text-gray-600"
              disabled={approveLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleApprove}
              disabled={approveLoading || (!profileSignUrl && !signatureFile)}
              className="flex-1 rounded-xl h-11 bg-amber-600 hover:bg-amber-700 text-white font-bold gap-2 shadow-sm shadow-amber-200 transition-all active:scale-95"
            >
              {approveLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ThumbsUp className="h-4 w-4" />}
              Confirm Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
