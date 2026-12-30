"use client";

import {
  FileText,
  Loader2,
  CheckCircle,
  Clock,
  Send,
  User,
  Calendar,
  Eye,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { useState, useEffect, useCallback, useMemo } from "react";
import toast from "react-hot-toast";
import { ModalPortal } from "@/components/ui/modal-portal";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  getPendingContractRenewals,
  generateContractRenewalDoc,
  getContractRenewalDocument,
} from "@/api/onboarding-team";
import { format, addMonths, subDays } from "date-fns";

export default function ContractRenewalSection() {
  const [renewals, setRenewals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReview, setSelectedReview] = useState<any | null>(null);
  const [generating, setGenerating] = useState(false);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState("");

  const fetchRenewals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getPendingContractRenewals();
      setRenewals(Array.isArray(data) ? data : data?.data ?? []);
    } catch {
      toast.error("Failed to load pending contract renewals.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    fetchRenewals();
  }, [fetchRenewals]);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return renewals;
    const q = searchQuery.toLowerCase();
    return renewals.filter(r =>
      (r.employee?.fullName || "").toLowerCase().includes(q) ||
      (r.employee?.employeeNo || "").toLowerCase().includes(q)
    );
  }, [renewals, searchQuery]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;

  useEffect(() => {
    setPage(1);
  }, [searchQuery]);

  const handleGenerate = async (review: any) => {
    setGenerating(true);
    setSelectedReview(review);
    try {
      await generateContractRenewalDoc(review.id, {} as any);
      toast.success("Contract renewal document generated and sent to GM.");
      fetchRenewals();
    } catch (err: any) {
      toast.error(err.message || "Failed to generate document.");
    } finally {
      setGenerating(false);
      setSelectedReview(null);
    }
  };

  const closePdfModal = useCallback(() => {
    setPdfModalOpen(false);
    setPdfUrl(null);
    setPdfTitle("");
    document.body.style.overflow = "";
  }, []);

  const handleViewDocument = async (review: any) => {
    try {
      setLoadingDocId(review.id);
      const url = await getContractRenewalDocument(review.id);
      setPdfUrl(url);
      setPdfTitle(`Contract Renewal - ${review.employee?.fullName}`);
      document.body.style.overflow = "hidden";
      setPdfModalOpen(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to load document.");
    } finally {
      setLoadingDocId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <>
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-6 py-4 bg-gray-50/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <FileText className="h-5 w-5 text-blue-500" />
                Contract Renewals Pending Review
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Prepare contract renewal letters for approved performance reviews.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search employee..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 w-[220px] rounded-lg text-sm bg-white border-slate-200 focus:ring-blue-500"
                />
              </div>
              <Badge className="bg-blue-50 text-blue-700 border-blue-100 text-[10px] font-semibold px-3 py-1 rounded-full whitespace-nowrap">
                {renewals.filter(r => (r.evaluationData?.contractRenewalStatus || "PENDING") === "PENDING").length} Pending
              </Badge>
            </div>
          </div>
        </div>

        <div className="px-6 py-4">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle className="h-12 w-12 text-slate-200" />
              <p className="mt-3 font-medium text-slate-600">
                {searchQuery ? `No results found for "${searchQuery}"` : "No pending contract renewals found."}
              </p>
            </div>
          ) : (
            <div className="space-y-4 min-h-[300px]">
              {paginated.map((review) => {
                const evalData = review.evaluationData || {};
                const currentStatus = evalData.contractRenewalStatus || "PENDING";

                return (
                  <div
                    key={review.id}
                    className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/30 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                        <User className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900">{review.employee?.fullName}</h3>
                        <div className="flex items-center gap-2 text-sm text-slate-500">
                          <span>{review.employee?.designation?.title}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            Due: {review.effectiveDate ? format(new Date(review.effectiveDate), "MMM dd, yyyy") : "N/A"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {currentStatus === "APPROVED" ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-100 gap-1 rounded-full text-[10px] font-semibold">
                          <CheckCircle className="h-3 w-3" /> Approved
                        </Badge>
                      ) : currentStatus === "PENDING_GM_APPROVAL" ? (
                        <Badge className="bg-amber-50 text-amber-700 border-amber-100 gap-1 rounded-full text-[10px] font-semibold">
                          <Clock className="h-3 w-3" /> Awaiting GM
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => handleGenerate(review)}
                          disabled={generating && selectedReview?.id === review.id}
                          className="h-8 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] rounded-full shadow transition-all active:scale-95 gap-2"
                        >
                          {generating && selectedReview?.id === review.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Prepare Renewal
                        </Button>
                      )}

                      {/* View Document Button - Shows for both APPROVED and PENDING_GM_APPROVAL statuses */}
                      {evalData.contractRenewalDocKey && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleViewDocument(review)}
                            disabled={loadingDocId === review.id}
                            className="h-7 w-7 p-0 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                            title="View Document"
                          >
                            {loadingDocId === review.id ? (
                              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {filtered.length > 0 && (
          <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/30 flex items-center justify-between">
            <p className="text-xs text-slate-500 font-medium">
              Showing <span className="text-slate-900">{(page - 1) * pageSize + 1}</span> to{" "}
              <span className="text-slate-900">{Math.min(page * pageSize, filtered.length)}</span> of{" "}
              <span className="text-slate-900 font-bold">{filtered.length}</span> entries
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-lg"
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="flex items-center px-3 py-1 bg-white border border-slate-200 rounded-lg shadow-sm">
                <span className="text-xs font-bold text-slate-700">{page}</span>
                <span className="text-[10px] text-slate-400 mx-1.5 font-medium">of</span>
                <span className="text-xs font-bold text-slate-700">{totalPages}</span>
              </div>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-lg"
                disabled={page === totalPages}
                onClick={() => setPage(p => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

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
    </>
  );
}