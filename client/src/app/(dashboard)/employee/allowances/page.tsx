"use client";

import { useState, useEffect, useCallback } from "react";
import { getMyAllowances, getAllowanceLetterByReviewId } from "@/api/hris";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  Loader2, 
  Banknote, 
  Download, 
  Eye, 
  Coins,
  FileText,
  Clock,
  CheckCircle,
  AlertCircle,
  X
} from "lucide-react";
import { toast } from "react-hot-toast";
import { format } from "date-fns";
import { ModalPortal } from "@/components/ui/modal-portal";

export default function MyAllowancesPage() {
  const [data, setData] = useState<{ activeAllowances: any[], allowanceLetters: any[] }>({
    activeAllowances: [],
    allowanceLetters: []
  });
  const [loading, setLoading] = useState(true);
  const [viewingId, setViewingId] = useState<string | null>(null);
  
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyAllowances();
      if (res.success) {
        setData(res.data);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load allowance information");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleViewPdf = async (row: any) => {
    setViewingId(row.reviewId);
    try {
      const url = await getAllowanceLetterByReviewId(row.reviewId);
      setPdfUrl(url);
      setPdfTitle(`${row.allowanceType} - ${format(new Date(row.effectiveDate), "PP")}`);
      setPdfModalOpen(true);
      document.body.style.overflow = "hidden";
    } catch (err: any) {
      toast.error(err.message || "Failed to load allowance letter");
    } finally {
      setViewingId(null);
    }
  };

  const closePdfModal = () => {
    setPdfModalOpen(false);
    setPdfUrl(null);
    setPdfTitle("");
    document.body.style.overflow = "";
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-10 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-600 text-xs font-semibold mb-3">
             <Coins className="h-3.5 w-3.5" />
             Financial Benefits
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-3">
            My Allowances
          </h1>
          <p className="text-slate-500 mt-2 text-lg">
            Manage your active allowances and view official document history.
          </p>
        </div>
        <Button 
          variant="outline" 
          onClick={fetchData} 
          disabled={loading}
          className="rounded-xl border-slate-200 hover:bg-slate-50 gap-2 h-11"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
          Refresh
        </Button>
      </div>

      {/* SECTION 1: ACTIVE ALLOWANCES */}
      <section className="space-y-6">
        <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shadow-sm border border-emerald-100">
                <CheckCircle className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Current Active Allowances</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-24 rounded-2xl bg-slate-50 border border-slate-100 animate-pulse" />
                ))
            ) : data.activeAllowances.length === 0 ? (
                <div className="col-span-full p-8 text-center bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl text-slate-400">
                    No active allowances found in record.
                </div>
            ) : (
                data.activeAllowances.map((allowance) => (
                    <div key={allowance.id} className="p-5 bg-white border border-slate-100 shadow-sm rounded-2xl hover:shadow-md transition-shadow">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{allowance.allowanceType}</p>
                        <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-black text-slate-900">{allowance.amount}</span>
                            <span className="text-xs font-bold text-slate-400">{allowance.currencyType}</span>
                        </div>
                    </div>
                ))
            )}
        </div>
      </section>

      {/* SECTION 2: DOCUMENT HISTORY */}
      <section className="space-y-6">
          <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 shadow-sm border border-blue-100">
                  <FileText className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Official Allowance Letters</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <Card key={i} className="rounded-3xl border-slate-200 bg-white/50 backdrop-blur-sm animate-pulse h-64" />
              ))
            ) : data.allowanceLetters.length === 0 ? (
              <div className="col-span-full py-16 flex flex-col items-center justify-center text-slate-400 bg-white border border-dashed border-slate-200 rounded-3xl w-full">
                <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center mb-6">
                    <Banknote className="h-8 w-8 text-slate-200" />
                </div>
                <p className="text-lg font-medium text-slate-900">No document history yet</p>
                <p className="text-slate-500 mt-2 max-w-xs text-center text-sm px-4">
                  Signed allowance change letters will appear here once they are generated.
                </p>
              </div>
            ) : (
              data.allowanceLetters.map((item) => (
                <Card key={item.id} className="rounded-3xl border-slate-200 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-500/5 transition-all duration-300 group overflow-hidden bg-white">
                  <CardHeader className="pb-4 relative">
                      <div className="absolute top-0 right-0 p-6">
                          <div className="bg-emerald-50 text-emerald-700 p-2 rounded-xl border border-emerald-100/50">
                              <CheckCircle className="h-5 w-5" />
                          </div>
                      </div>
                      <div className="w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform duration-500">
                        <Banknote className="h-7 w-7 text-blue-600" />
                      </div>
                      <CardTitle className="text-xl font-bold text-slate-900 leading-tight">
                        {item.allowanceType}
                      </CardTitle>
                      <p className="text-sm text-slate-500 font-medium">
                        Review Period: {item.review?.reviewPeriod || "N/A"}
                      </p>
                  </CardHeader>
                  <CardContent className="space-y-6">
                      <div className="grid grid-cols-2 gap-4">
                          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Amount</p>
                              <p className="text-lg font-bold text-slate-900 truncate">
                                {item.allowanceAmount.toLocaleString()} <span className="text-xs font-normal text-slate-500">MVR</span>
                              </p>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Effective From</p>
                              <p className="text-sm font-bold text-slate-900 mt-1">
                                {format(new Date(item.effectiveDate), "MMM dd, yyyy")}
                              </p>
                          </div>
                      </div>

                      <div className="pt-2">
                          <Button 
                            className="w-full rounded-2xl bg-slate-900 hover:bg-slate-800 text-white h-12 shadow-md shadow-slate-900/10 flex items-center justify-center gap-2 group/btn font-bold"
                            onClick={() => handleViewPdf(item)}
                            disabled={viewingId === item.reviewId}
                          >
                            {viewingId === item.reviewId ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <Eye className="h-4 w-4 group-hover/btn:translate-x-0.5 transition-transform" />
                                View Document
                              </>
                            )}
                          </Button>
                      </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
      </section>

      {/* Info Card */}
      {!loading && (data.allowanceLetters.length > 0 || data.activeAllowances.length > 0) && (
         <Card className="rounded-3xl border-blue-100 bg-blue-50/30 overflow-hidden relative">
            <CardContent className="p-6 flex flex-col md:flex-row items-center gap-6">
               <div className="h-16 w-16 min-w-[64px] rounded-2xl bg-white border border-blue-100 flex items-center justify-center text-blue-600 shadow-sm">
                  <AlertCircle className="h-8 w-8" />
               </div>
               <div>
                  <h4 className="font-bold text-blue-900 text-lg">Looking for older records?</h4>
                  <p className="text-blue-700/80 leading-relaxed text-sm">
                    Only documented allowance letters issued through the system are shown here. 
                    For historical data before system migration, please contact the HR department.
                  </p>
               </div>
            </CardContent>
         </Card>
      )}

      {/* PDF Modal */}
      {pdfModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={closePdfModal} />
            <div className="relative bg-white rounded-[2rem] shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="px-8 py-5 border-b flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-4">
                   <div className="w-10 h-10 rounded-xl bg-blue-600/10 flex items-center justify-center text-blue-600">
                      <FileText className="h-5 w-5" />
                   </div>
                   <div>
                      <h3 className="font-bold text-slate-900 leading-none mb-1 text-sm md:text-base">{pdfTitle}</h3>
                      <p className="text-[10px] md:text-xs text-slate-500 font-medium tracking-tight">Official Allowance Document</p>
                   </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" onClick={closePdfModal} className="rounded-xl hover:bg-slate-200 transition-colors h-10 w-10">
                    <X className="h-5 w-5" />
                    </Button>
                </div>
              </div>
              <div className="flex-1 bg-slate-100 relative">
                {pdfUrl ? (
                    <object data={pdfUrl} type="application/pdf" className="w-full h-full shadow-inner">
                        <div className="flex flex-col items-center justify-center h-full gap-6 p-8 text-center bg-white">
                            <div className="w-20 h-20 rounded-3xl bg-amber-50 flex items-center justify-center text-amber-600 mb-2">
                                <AlertCircle className="h-10 w-10" />
                            </div>
                            <div className="max-w-md">
                                <h4 className="text-xl font-bold text-slate-900 mb-2">Browser Preview Unavailable</h4>
                                <p className="text-slate-500 mb-8">Your browser doesn't support inline PDF previews. You can safely download the document below to view it.</p>
                                <Button asChild className="rounded-2xl h-12 px-8 bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-lg shadow-blue-500/20">
                                    <a href={pdfUrl} download={pdfTitle + ".pdf"}>
                                        <Download className="h-5 w-5 mr-3" />
                                        Download PDF Document
                                    </a>
                                </Button>
                            </div>
                        </div>
                    </object>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
                        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                        <span className="font-medium">Preparing document...</span>
                    </div>
                )}
              </div>
              {pdfUrl && (
                  <div className="p-4 md:p-6 bg-slate-50 border-t flex items-center justify-center">
                       <Button asChild variant="outline" className="rounded-2xl border-slate-200 bg-white h-11 px-8 gap-3 font-semibold text-slate-700 transition-all hover:bg-slate-100">
                           <a href={pdfUrl} download={pdfTitle + ".pdf"}>
                               <Download className="h-4 w-4" />
                               Save Copy for Records
                           </a>
                       </Button>
                  </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
