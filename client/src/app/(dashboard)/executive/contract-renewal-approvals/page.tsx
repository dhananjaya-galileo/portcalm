"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  getPendingContractRenewals,
  approveContractRenewalByGm,
  getContractRenewalDocument,
} from "@/api/onboarding-team";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
} from "@/api/user-documents";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  FileDown,
  Eye,
  Search,
  Clock,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

export default function ContractRenewalApprovalsPage() {
  const user = useAuthStore((s) => s.auth?.user);
  const canApprove = user?.role === Role.GM || user?.role === Role.CEO || user?.role === Role.COO;

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState("");

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveRow, setApproveRow] = useState<any | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const [approveLoading, setApproveLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pagination & Search state
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const fetchData = useCallback(async (currentPage: number) => {
    setLoading(true);
    try {
      const res = await getPendingContractRenewals({
        page: currentPage,
        limit,
        search: search.trim() || undefined,
      });
      // Handle both legacy (array) and paginated (object) response
      if (res && "data" in res) {
        setRows(res.data.filter((r: any) => r.evaluationData?.contractRenewalDocKey));
        setTotal(res.pagination?.total ?? res.data.length);
        setTotalPages(res.pagination?.totalPages ?? 1);
      } else if (Array.isArray(res)) {
        const legacyRes = res as any[];
        setRows(legacyRes.filter((r: any) => r.evaluationData?.contractRenewalDocKey));
        setTotal(legacyRes.length);
        setTotalPages(1);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load contract renewal documents");
    } finally {
      setLoading(false);
    }
  }, [limit, search]);

  useEffect(() => {
    setPage(1);
  }, [search, limit]);

  useEffect(() => {
    fetchData(page);
  }, [fetchData, page]);

  // Load GM signature from profile
  useEffect(() => {
    if (!approveModalOpen) return;
    setProfileSignLoading(true);
    listUserDocuments()
      .then(async (res: any) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.documents) ? res.documents : [];
        const first = list[0];
        if (first) {
          const url = first?.fileUrl || first?.signedUrl || first?.url;
          if (url) {
            setProfileSignUrl(url);
          } else if (first.id) {
            const viewedUrl = await getUserDocumentViewUrl(first.id);
            setProfileSignUrl(viewedUrl || null);
          }
        } else {
          setProfileSignUrl(null);
        }
      })
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [approveModalOpen]);

  const closePdfModal = useCallback(() => {
    setPdfModalOpen(false);
    setPdfUrl(null);
    setPdfTitle("");
    document.body.style.overflow = "";
  }, []);

  const handleViewDocument = async (row: any) => {
    try {
      setLoadingDocId(row.id);
      const fileKey = row.evaluationData?.contractRenewalSignedDocKey || row.evaluationData?.contractRenewalDocKey;
      if (!fileKey) throw new Error("Document key not found");
      const url = await getContractRenewalDocument(row.id);
      setPdfUrl(url);
      setPdfTitle(`Contract Renewal - ${row.employee?.fullName}`);
      document.body.style.overflow = "hidden";
      setPdfModalOpen(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to load document");
    } finally {
      setLoadingDocId(null);
    }
  };

  const openApproveModal = (row: any) => {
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
    setApproveLoading(true);
    try {
      await approveContractRenewalByGm(approveRow.id, signatureFile || undefined);
      toast.success("Contract renewal approved and signed!");
      closeApproveModal();
      fetchData(page);
    } catch (err: any) {
      toast.error(err?.message || "Failed to approve");
    } finally {
      setApproveLoading(false);
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <ExecutiveApprovalPageHeader
        title="Contract Renewal Approvals"
        description="Review and sign contract renewal letters for approved reviews."
      >
        <div className="flex items-center gap-3 flex-1 max-w-md sm:max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee..."
              className="pl-9 h-10 bg-white border-gray-200"
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => fetchData(page)} disabled={loading} className="gap-2 h-10 rounded-xl shrink-0">
            <Loader2 className={`h-4 w-4 ${loading ? "animate-spin" : "hidden"}`} />
            Refresh
          </Button>
        </div>
      </ExecutiveApprovalPageHeader>

      <Card className="border border-gray-200 bg-white shadow-sm overflow-hidden rounded-2xl">
        <CardContent className="p-0">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-gray-400">
              <Loader2 className="h-8 w-8 animate-spin mb-2" />
              <span>Loading pending approvals...</span>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center text-gray-500">
              <CheckCircle className="h-12 w-12 text-gray-100 mb-3" />
              <p className="font-medium text-gray-900">No pending contract renewals</p>
              <p className="text-sm">{search ? "Try adjusting your search" : "Wait for Onboarding Team to generate the documents."}</p>
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-600 border-b border-gray-100 bg-gray-50">
                      <th className="py-3 px-6 font-medium">Employee</th>
                      <th className="py-3 px-6 font-medium">Employee No</th>
                      <th className="py-3 px-6 text-center font-medium">Type</th>
                      <th className="py-3 px-6 font-medium">Designation</th>
                      <th className="py-3 px-6 font-medium">Renewal Date</th>
                      <th className="py-3 px-6 font-medium">Status</th>
                      <th className="py-3 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {rows.map((row) => {
                      const evalData = row.evaluationData || {};
                      const isApproved = evalData.contractRenewalStatus === "APPROVED";

                      return (
                        <tr key={row.id} className="hover:bg-gray-50/50 transition-colors border-t border-gray-50">
                          <td className="py-3 px-6">
                            <span className="font-medium text-gray-900 truncate">
                              {row.employee?.fullName || "—"}
                            </span>
                          </td>
                          <td className="py-3 px-6">
                            <span className="text-xs font-medium text-slate-600">
                              {row.employee?.employeeNo || "—"}
                            </span>
                          </td>
                          <td className="py-3 px-6 text-center">
                            {row.employee?.isExpat ? (
                              <Badge className="text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-100 rounded-full py-0.5 px-3">Expat</Badge>
                            ) : (
                              <Badge className="text-[10px] font-semibold bg-blue-50 text-blue-700 border-blue-100 rounded-full py-0.5 px-3">Local</Badge>
                            )}
                          </td>
                          <td className="py-3 px-6 text-gray-600">
                            {row.employee?.designation?.title}
                          </td>
                          <td className="py-3 px-6 text-gray-600 ">
                            <span className="font-medium">
                              {evalData.contractRenewalData?.commencementDate ? format(new Date(evalData.contractRenewalData.commencementDate), "MMM dd, yyyy") : "—"}
                            </span>
                          </td>
                          <td className="py-3 px-6">
                            {isApproved ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100 gap-1 rounded-full text-[10px] font-semibold">
                                <CheckCircle className="h-3 w-3" /> Approved
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-50 text-amber-700 border-amber-100 gap-1 rounded-full text-[10px] font-semibold">
                                <Clock className="h-3 w-3" /> Pending Sign
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-6 text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleViewDocument(row)}
                                className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                                disabled={loadingDocId === row.id}
                                title="View Document"
                              >
                                {loadingDocId === row.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </Button>
                              {canApprove && !isApproved && (
                                <Button
                                  size="sm"
                                  onClick={() => openApproveModal(row)}
                                  className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] rounded-full shadow transition-all active:scale-95"
                                >
                                  <FileSignature className="h-3.5 w-3.5" />
                                  Sign & Approve
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="p-4 border-t border-gray-100">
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
                {pdfUrl && (
                  <object data={pdfUrl} type="application/pdf" className="w-full h-full">
                    <div className="flex flex-col items-center justify-center h-full gap-4">
                      <p>Loading PDF preview...</p>
                      <Button asChild>
                        <a href={pdfUrl} target="_blank">Download to view</a>
                      </Button>
                    </div>
                  </object>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Approve Modal */}
      <Dialog open={approveModalOpen} onOpenChange={(open) => !open && closeApproveModal()}>
        <DialogContent className="max-w-md bg-white rounded-3xl shadow-2xl border-0 p-0 overflow-hidden">
          <div className="p-6 space-y-6">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-900">
                <ThumbsUp className="h-6 w-6 text-amber-600" />
                Ok To Proceed
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <p className="text-sm text-gray-600 leading-relaxed">
                Approve the contract renewal for <strong>{approveRow?.employee?.fullName}</strong>.
                Your signature will be placed on the document.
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
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-amber-50/50 border border-amber-100">
                    <div className="h-16 w-32 bg-white rounded-xl border border-amber-100 flex items-center justify-center p-2 shadow-sm overflow-hidden">
                      <img
                        src={profileSignUrl}
                        alt="Profile Signature"
                        className="max-h-full max-w-full object-contain mix-blend-multiply"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <span className="text-sm text-amber-900 font-medium leading-tight">
                      Signature from Profile will be used
                    </span>
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 text-xs text-amber-700 font-medium">
                    No signature found in your profile. Please upload one below or in your profile settings.
                  </div>
                )}

                <div className="border-2 border-dashed border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center gap-3 hover:border-amber-200 hover:bg-amber-50/10 transition-all cursor-pointer"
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
                    className="gap-2 h-9 border-amber-200 text-amber-700 hover:bg-amber-50 rounded-xl font-bold"
                  >
                    <Upload className="h-4 w-4" />
                    {signatureFile ? "Change Signature file" : "Upload signature (optional)"}
                  </Button>
                  {signatureFile && (
                    <div className="flex items-center gap-2 text-xs text-slate-600 font-medium animate-in fade-in slide-in-from-top-1">
                      <FileUp className="h-3.5 w-3.5 text-blue-500" />
                      <span className="truncate max-w-[200px]">{signatureFile.name}</span>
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
                className="flex-1 rounded-2xl h-12 font-bold text-slate-500 hover:bg-slate-50 transition-all"
                disabled={approveLoading}
              >
                Cancel
              </Button>
              <Button
                onClick={handleApprove}
                disabled={approveLoading || (!profileSignUrl && !signatureFile)}
                className="flex-1 rounded-2xl h-12 bg-amber-600 hover:bg-amber-700 text-white font-bold gap-2 shadow-lg shadow-amber-100 transition-all active:scale-95"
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


