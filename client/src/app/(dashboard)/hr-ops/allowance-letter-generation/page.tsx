"use client";

import { useCallback, useEffect, useState } from "react";
import { downloadFileByKey } from "@/utils/download-file";
import { formatAddress } from "@/utils/address";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";

import { Role } from "@/constants/roles";
import {
  getContractRenewalAllowances,
  generateContractAllowanceLetter,
  getContractAllowanceLetterPdf,
} from "@/api/hris";
import {
  FileText,
  RefreshCw,
  Send,
  Eye,
  CheckCircle,
  X,
  Loader2,

  Calendar,
  User,
  DollarSign,
  Tag,
  Building2,
  Search,
  Download,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import toast from "react-hot-toast";
import { ModalPortal } from "@/components/ui/modal-portal";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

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
    permanentAddress?: string;
    gender?: string;
    designation?: { title: string };
    department?: { name: string };
  };
  isSalaryAdjustmentRecommended?: boolean;
  salaryIncrementAmount?: number;
  effectiveDate?: string;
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

function StatusBadge({ letter }: { letter: ReviewRow["allowanceLetter"] }) {
  if (!letter) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-100 shadow-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
        Not Generated
      </span>
    );
  }
  if (letter.isApprovedByGm) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-sm">
        <CheckCircle className="h-3 w-3" />
        GM Approved
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-100 shadow-sm">
      <span className="h-1.5 w-1.5 rounded-full bg-blue-500 inline-block" />
      Pending GM
    </span>
  );
}

export default function HrOpsContractRenewalsPage() {
  const [mounted, setMounted] = useState(false);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ReviewRow | null>(null);
  const [generating, setGenerating] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  // Pagination & Search state
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Form state
  const [form, setForm] = useState({
    date: "",
    fullName: "",
    addressLine1: "",
    employeeId: "",
    salutationName: "",
    allowanceType: "",
    allowanceAmount: "",
    effectiveDate: "",
  });

  const handleDownloadPdf = () => {
    if (!pdfPreviewUrl || !selected) return;
    const filename = `${form.allowanceType || "Allowance_Letter"} - ${selected.employee?.fullName || "Employee"}`.replace(/[/\\?%*:|"<>]/g, "_");
    const link = document.createElement("a");
    link.href = pdfPreviewUrl;
    link.download = `${filename}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    setMounted(true);
    const today = new Date().toISOString().split("T")[0];
    setForm(f => ({ ...f, date: today, effectiveDate: today }));
  }, []);

  const fetchData = useCallback(async (currentPage: number) => {
    setLoading(true);
    try {
      const res = await getContractRenewalAllowances({
        page: currentPage,
        limit,
        search: search.trim() || undefined,
      });
      if (res?.success && res?.data) {
        setRows(Array.isArray(res.data) ? res.data : []);
        setTotal(res.pagination?.total ?? res.data.length);
        setTotalPages(res.pagination?.totalPages ?? 1);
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
  }, [limit, search]);

  useEffect(() => {
    setPage(1);
  }, [search, limit]);

  useEffect(() => {
    fetchData(page);
  }, [fetchData, page]);

  const openRow = (row: ReviewRow) => {
    setSelected(row);
    setPdfPreviewUrl(null);
    // Pre-fill form with employee data
    const emp = row.employee;
    const salutationPrefix = emp?.gender === "FEMALE" ? "Ms." : "Mr.";
    const fullName = (emp?.fullName ?? "").trim();
    const nameParts = fullName.split(/\s+/);
    const lastName = nameParts[nameParts.length - 1] ?? "";

    // Pre-fill from review if not set in existing letter
    const defaultAllowanceType = row.isSalaryAdjustmentRecommended ? "Salary Adjustment" : "";
    const defaultAllowanceAmount = row.salaryIncrementAmount ? String(row.salaryIncrementAmount) : "";
    const defaultEffectiveDate = row.effectiveDate
      ? row.effectiveDate.split("T")[0]
      : new Date().toISOString().split("T")[0];

    setForm({
      date: new Date().toISOString().split("T")[0],
      fullName: emp?.fullName ?? "",
      addressLine1: formatAddress(emp?.permanentAddress),
      employeeId: emp?.employeeId ?? "",
      salutationName: `${salutationPrefix} ${lastName}`,
      allowanceType: row.allowanceLetter?.allowanceType ?? defaultAllowanceType,
      allowanceAmount: row.allowanceLetter?.allowanceAmount
        ? String(row.allowanceLetter.allowanceAmount)
        : defaultAllowanceAmount,
      effectiveDate: row.allowanceLetter?.effectiveDate
        ? row.allowanceLetter.effectiveDate.split("T")[0]
        : defaultEffectiveDate,
    });
  };

  const handleGenerate = async () => {
    if (!selected) return;
    if (!form.allowanceType || !form.allowanceAmount || !form.effectiveDate) {
      toast.error("Please fill in all required fields");
      return;
    }
    setGenerating(true);
    try {
      const res = await generateContractAllowanceLetter(selected.id, {
        ...form,
        allowanceAmount: Number(form.allowanceAmount),
      });
      if (res?.success) {
        toast.success("Allowance letter generated & sent to GM for approval!");
        setSelected(null);
        fetchData(page);
      } else {
        toast.error((res as any)?.message ?? "Failed to generate letter");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Error generating letter");
    } finally {
      setGenerating(false);
    }
  };

  const handlePreview = async (letter: ReviewRow["allowanceLetter"]) => {
    const fileKey = letter?.signedDocumentFileKey || letter?.documentFileKey;
    if (!fileKey || !letter) return;
    setLoadingPreviewId(letter.id);
    try {
      const blob = await getContractAllowanceLetterPdf(fileKey);
      if (!blob || blob.size === 0) {
        toast.error("Document not available");
        return;
      }
      const url = URL.createObjectURL(blob);
      setPdfPreviewUrl(url);
    } catch (err: any) {
      toast.error(err?.message ?? "Could not load preview");
    } finally {
      setLoadingPreviewId(null);
    }
  };

  if (!mounted) return null;

  return (
    <HrGuard allowedRoles={[Role.HR_OPS]}>
      <div className="min-h-screen bg-[#f8fafc]">
        {/* Header */}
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
                Allowance <span className="text-blue-600">Letter Generation</span>
              </h1>
              <p className="text-slate-500 text-sm max-w-2xl">
                Manage and generate allowance entitlement letters for employees with renewed contracts.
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
                onClick={() => fetchData(page)}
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
              <h3 className="text-lg font-semibold text-slate-900">No records found</h3>
              <p className="text-slate-500 max-w-xs mt-2">
                Employees whose contracts have been renewed will appear here once their reviews are finalized.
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
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Rating</th>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Allowance</th>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Status</th>
                      <th className="px-6 py-4 text-right text-[11px] font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                      <tr key={row.id} className="group hover:bg-blue-50/30 transition-all duration-200">
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-4">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-600 font-bold text-sm border border-blue-100 shadow-sm">
                              {(row.employee?.fullName ?? "?")[0]?.toUpperCase()}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 text-sm">{row.employee?.fullName ?? "—"}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                                <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-medium uppercase tracking-tight">
                                  {row.employee?.employeeNo || row.employee?.employeeId || "—"}
                                </span>
                                <span className="text-slate-300">|</span>
                                <span>{row.employee?.designation?.title ?? "—"}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-2">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            <span className="text-slate-600 font-medium">
                              {row.employee?.department?.name?.replace(/_/g, " ") ?? "—"}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border shadow-sm ${row.rating >= 4
                            ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                            : row.rating >= 3
                              ? "bg-amber-50 text-amber-700 border-amber-100"
                              : "bg-rose-50 text-rose-700 border-rose-100"
                            }`}>
                            <Star className={`h-3.5 w-3.5 ${row.rating >= 4 ? "fill-emerald-500 text-emerald-500" : row.rating >= 3 ? "fill-amber-500 text-amber-500" : "fill-rose-500 text-rose-500"
                              }`} />
                            <span className="font-bold text-sm">{row.rating}</span>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          {row.allowanceLetter ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-900">{row.allowanceLetter.allowanceType}</div>
                              <div className="inline-flex items-center text-[11px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md font-bold border border-blue-100">
                                <DollarSign className="h-3 w-3 mr-0.5" />
                                {row.allowanceLetter.allowanceAmount}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-slate-400">
                              <Tag className="h-3.5 w-3.5 opacity-40" />
                              <span className="italic text-xs font-medium">Not Configured</span>
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-5">
                          <StatusBadge letter={row.allowanceLetter} />
                        </td>
                        <td className="px-6 py-5 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-100 group-hover:opacity-100 transition-opacity">
                            {!row.allowanceLetter ? (
                              <Button
                                size="sm"
                                className="h-9 px-4 gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-200 border-0 rounded-xl font-semibold transition-all active:scale-95"
                                onClick={() => openRow(row)}
                              >
                                <FileText className="h-3.5 w-3.5" />
                                Generate
                              </Button>
                            ) : (
                              <div className="flex items-center gap-1">
                                {(row.allowanceLetter?.signedDocumentFileKey || row.allowanceLetter?.documentFileKey) && (
                                  <>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-9 w-9 text-slate-600 hover:bg-slate-100 hover:text-blue-600 rounded-xl transition-all"
                                      onClick={() => handlePreview(row.allowanceLetter)}
                                      disabled={loadingPreviewId === row.allowanceLetter?.id}
                                      title="Preview Letter"
                                    >
                                      {loadingPreviewId === row.allowanceLetter?.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                                      ) : (
                                        <Eye className="h-4 w-4" />
                                      )}
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-9 w-9 text-slate-600 hover:bg-slate-100 hover:text-blue-600 rounded-xl transition-all"
                                      onClick={() => {
                                        const letter = row.allowanceLetter;
                                        const fileKey = letter?.signedDocumentFileKey || letter?.documentFileKey;
                                        if (fileKey) {
                                          downloadFileByKey(
                                            fileKey,
                                            `${letter?.allowanceType || "Allowance_Letter"} - ${row.employee?.fullName || "Employee"}`
                                          );
                                        }
                                      }}
                                      title="Download Letter"
                                    >
                                      <Download className="h-4 w-4" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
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

        {/* PDF Preview Modal */}
        {pdfPreviewUrl && (
          <ModalPortal>
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[95vh] flex flex-col overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 border-b">
                  <h3 className="font-semibold text-gray-900">Allowance Letter Preview</h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
                      setPdfPreviewUrl(null);
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <iframe
                  src={pdfPreviewUrl}
                  className="flex-1 w-full rounded-b-2xl"
                  title="Allowance Letter PDF"
                />
              </div>
            </div>
          </ModalPortal>

        )}

        {/* Generate Form Modal */}
        {selected && (
          <ModalPortal>
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-auto">
                {/* Modal Header */}
                <div className="px-6 py-5 border-b border-slate-100/80 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-gray-900 text-base">Generate Allowance Letter</h3>
                  </div>
                  <button
                    onClick={() => setSelected(null)}
                    className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Employee Info */}
                <div className="px-6 py-4 bg-slate-50/50 border-b border-slate-100/60 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-600 font-bold text-sm flex-shrink-0">
                    {(selected.employee?.fullName ?? "?")[0].toUpperCase()}
                  </div>
                  <div>
                    <div className="font-semibold text-gray-900">{selected.employee?.fullName}</div>
                    <div className="text-xs text-gray-500">
                      {selected.employee?.employeeNo} · {selected.employee?.designation?.title} · {selected.employee?.department?.name}
                    </div>
                  </div>
                </div>

                {/* Form */}
                <div className="px-6 py-5 grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1.5 mb-1">
                      <Calendar className="h-3 w-3" /> Letter Date
                    </Label>
                    <Input
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1.5 mb-1">
                      <User className="h-3 w-3" /> Full Name (as on letter)
                    </Label>
                    <Input
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="John Doe"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1.5 mb-1">
                      <User className="h-3 w-3" /> Salutation Name
                    </Label>
                    <Input
                      value={form.salutationName}
                      onChange={(e) => setForm({ ...form, salutationName: e.target.value })}
                      placeholder="Mr. Doe"
                    />
                  </div>

                  <div className="col-span-2">
                    <Label className="text-xs font-medium text-gray-600 mb-1 block">Address Line 1</Label>
                    <Input
                      value={form.addressLine1}
                      onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                      placeholder="123, Main Street, Colombo"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1.5 mb-1">
                      <Tag className="h-3 w-3" /> Allowance Type <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      value={form.allowanceType}
                      onChange={(e) => setForm({ ...form, allowanceType: e.target.value })}
                      placeholder="e.g. Housing Allowance"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1.5 mb-1">
                      <DollarSign className="h-3 w-3" /> Allowance Amount (USD) <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={form.allowanceAmount}
                      onChange={(e) => setForm({ ...form, allowanceAmount: e.target.value })}
                      placeholder="500"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1.5 mb-1">
                      <Calendar className="h-3 w-3" /> Effective Date <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      type="date"
                      value={form.effectiveDate}
                      onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                    />
                  </div>


                </div>


                {/* Footer */}
                <div className="px-6 py-5 border-t border-slate-100/80 flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setSelected(null)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={handleGenerate}
                    disabled={generating}
                    className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {generating ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Generating…</>
                    ) : (
                      <><Send className="h-4 w-4" /> Generate</>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

      </div>
    </HrGuard>
  );
}
