"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FileText,
  Loader2,
  Search,
  X,
  Eye,
  FileSignature,
  Upload,
  FileUp,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import { getPcecRenewalBatches } from "@/api/executives";
import { approvePcecVisaProcessContracts } from "@/api/visa-head";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import { formatDateTime } from "@/utils/date-format";
import { type PcecBatch } from "@/components/modules/visa/shared/pages/PcecPage";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const BASE_PATH = "/executive/pcec-renewal";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64 || "");
    };
    reader.onerror = () => reject(reader.error);
  });
}

export default function PcecRenewalPage() {
  const router = useRouter();
  const [pcecBatches, setPcecBatches] = useState<PcecBatch[]>([]);
  const [loading, setLoading] = useState(true);
  // Approve modal state
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<PcecBatch | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filter & pagination (API-driven)
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "OPEN" | "APPROVED">("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Fetch profile signature when modal opens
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
              setProfileSignUrl(url);
            } catch {
              setProfileSignUrl(null);
            }
          } else {
            setProfileSignUrl(null);
          }
        },
      )
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [approveModalOpen]);

  const fetchPcecBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPcecRenewalBatches({
        page,
        limit,
        search: search.trim() || undefined,
        status: statusFilter,
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: PcecBatch[] }).data
          : null;
      const list = raw ?? [];
      setPcecBatches(Array.isArray(list) ? list : []);
      const pagination = (
        res as { pagination?: { totalCount: number; totalPages: number } }
      )?.pagination;
      if (pagination) {
        setTotalCount(pagination.totalCount);
        setTotalPages(pagination.totalPages);
      }
    } catch (err) {
      console.error("Failed to fetch PCEC renewal batches:", err);
      toast.error("Failed to load PCEC renewal batches");
      setPcecBatches([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter]);

  useEffect(() => {
    fetchPcecBatches();
  }, [fetchPcecBatches]);

  useEffect(() => {
    if (page > totalPages && totalPages >= 1) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const openApproveModal = (batch: PcecBatch) => {
    setSelectedBatch(batch);
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setApproveModalOpen(true);
  };

  const closeApproveModal = () => {
    setApproveModalOpen(false);
    setSelectedBatch(null);
    setSignatureFile(null);
    setFileName("");
    setProfileSignUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/svg+xml", "application/pdf"];
    if (!validTypes.includes(file.type)) {
      toast.error("Please upload a valid image or PDF (JPEG, PNG, SVG, PDF)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be less than 5MB");
      return;
    }
    setSignatureFile(file);
    setFileName(file.name);
  };

  const handleRemoveFile = () => {
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleApprove = async () => {
    if (!selectedBatch) return;
    if (!signatureFile && !profileSignUrl) {
      toast.error("Please upload your signature in Profile first, or upload a signature file");
      return;
    }
    setApproveLoading(true);
    try {
      let res: { success?: boolean; message?: string };
      if (profileSignUrl && !signatureFile) {
        res = await approvePcecVisaProcessContracts(selectedBatch.id, null, true);
      } else {
        const base64 = await fileToBase64(signatureFile!);
        res = await approvePcecVisaProcessContracts(selectedBatch.id, base64);
      }
      if (res?.success) {
        toast.success("Visa process contracts approved successfully");
        closeApproveModal();
        await fetchPcecBatches();
      } else {
        toast.error((res as { message?: string })?.message || "Approval failed");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve visa process contracts");
    } finally {
      setApproveLoading(false);
    }
  };

  const pcecColumns = [
    {
      key: "slNo",
      header: "S.No",
      width: "48px",
      render: (item: PcecBatch) => (
        <span className="text-sm text-slate-500">
          {(page - 1) * limit + pcecBatches.indexOf(item) + 1}
        </span>
      ),
    },
    {
      key: "requestNo",
      header: "Request No",
      render: (item: PcecBatch) => (
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-emerald-600" />
          <span className="font-medium text-gray-900">{item.requestNo}</span>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      render: (item: PcecBatch) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium text-gray-900">
            {item.division?.companyName ?? "—"}
          </span>
          {item.division?.productCode && (
            <span className="text-xs text-gray-500">{item.division.productCode}</span>
          )}
        </div>
      ),
    },
    {
      key: "subDivision",
      header: "Sub Division",
      render: (item: PcecBatch) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium text-gray-900">
            {item.subDivision?.lobName ?? "—"}
          </span>
          {item.subDivision?.lobCode && (
            <span className="text-xs text-gray-500">{item.subDivision.lobCode}</span>
          )}
        </div>
      ),
    },
    {
      key: "batchType",
      header: "Batch Type",
      render: (item: PcecBatch) => {
        const bt = item.batchType ?? "CANDIDATE";
        const isEmployee = bt === "EMPLOYEE";
        return (
          <Badge
            variant="outline"
            className={
              isEmployee
                ? "rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                : "rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200"
            }
          >
            {isEmployee ? "Employee" : "Candidate"}
          </Badge>
        );
      },
    },
    {
      key: "purpose",
      header: "Purpose",
      render: (item: PcecBatch) => {
        const purpose = item.purpose ?? "ONBOARDING";
        const styles: Record<string, string> = {
          ONBOARDING: "bg-blue-50 text-blue-700 border-blue-200",
          RENEWAL: "bg-amber-50 text-amber-700 border-amber-200",
          RESTAMPING: "bg-violet-50 text-violet-700 border-violet-200",
        };
        const label: Record<string, string> = {
          ONBOARDING: "Onboarding",
          RENEWAL: "Renewal",
          RESTAMPING: "Restamping",
        };
        return (
          <Badge
            variant="outline"
            className={`rounded-full text-xs font-medium border ${styles[purpose] ?? "bg-slate-50 text-slate-700 border-slate-200"}`}
          >
            {label[purpose] ?? purpose}
          </Badge>
        );
      },
    },
    {
      key: "count",
      header: "Count",
      render: (item: PcecBatch) => (
        <span className="text-sm font-medium text-gray-700">
          {item._count?.items ?? 0}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: PcecBatch) => (
        <Badge
          variant="outline"
          className={
            item.status === "OPEN"
              ? "bg-amber-50 text-amber-800 border-amber-200"
              : "bg-gray-50 text-gray-700 border-gray-200"
          }
        >
          {item.status ?? "—"}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      render: (item: PcecBatch) => (
        <span className="text-sm text-gray-600">{formatDateTime(item.createdAt)}</span>
      ),
    },
    {
      key: "action",
      header: "Action",
      width: "220px",
      render: (item: PcecBatch) => {
        const allHaveVisaProcessContract = !!item.hasVisaProcessContracts;
        const allApproved = !!item.hasVisaProcessContractsApproved;

        return (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                router.push(
                  `${BASE_PATH}/${item.id}?name=${encodeURIComponent(item.requestNo ?? "")}`,
                )
              }
              className="gap-1.5 text-xs h-8 px-3 border-slate-200 text-gray-700 hover:bg-slate-50 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              View
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                openApproveModal(item);
              }}
              disabled={!allHaveVisaProcessContract || allApproved}
              className="gap-1.5 text-xs h-8 px-3 border-violet-200 text-violet-700 hover:bg-violet-50 disabled:opacity-40 cursor-pointer"
            >
              <FileSignature className="h-3.5 w-3.5" />
              Sign Proc Contract
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">PCEC Renewal Batches</h1>
        <p className="text-gray-600 mt-2 text-sm">
          Employee PCEC batches with purpose of Renewal.
        </p>
      </div>
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-emerald-50/50 py-3 px-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-gray-900">Batches</h2>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {/* Filter bar */}
          <div className="flex flex-col sm:flex-row gap-4 p-4 border-b border-gray-100 bg-white">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                type="search"
                placeholder="Search by request no..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                onKeyDown={(e) => e.key === "Enter" && setPage(1)}
                className="pl-9 rounded-lg border-gray-200"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as "all" | "OPEN" | "APPROVED");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-36 rounded-lg border-gray-200">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="OPEN">Open</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
              </SelectContent>
            </Select>
            {(search || statusFilter !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setPage(1);
                }}
                className="shrink-0 text-gray-600 hover:text-gray-900"
              >
                <X className="h-4 w-4 mr-1" />
                Clear
              </Button>
            )}
          </div>

          {loading ? (
            <div className="p-12 flex items-center justify-center min-h-[200px]">
              <Loader2 className="h-10 w-10 animate-spin text-emerald-500" />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <div className="min-w-[800px]">
                  <ReusableTable
                    data={pcecBatches}
                    columns={pcecColumns}
                    emptyMessage="No PCEC renewal batches found."
                    loading={false}
                    hoverEffect
                    striped
                    rowClassName="border-b border-gray-100 last:border-0"
                    headerClassName="bg-gray-50/80"
                  />
                </div>
              </div>

              {totalPages > 0 && (
                <div className="border-t border-gray-100">
                  <PaginationComponent
                    currentPage={page}
                    totalPages={totalPages}
                    itemsPerPage={limit}
                    totalItems={totalCount}
                    onPageChange={setPage}
                    onItemsPerPageChange={(l) => {
                      setLimit(l);
                      setPage(1);
                    }}
                    itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                    showItemsPerPage
                    showInfo
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Approve Visa Process Contract Modal */}
      <Dialog open={approveModalOpen} onOpenChange={(open) => !open && closeApproveModal()}>
        <DialogContent
          className="sm:max-w-lg bg-white"
          onPointerDownOutside={(e) => { if (approveLoading) e.preventDefault(); }}
        >
          <div className="relative">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-violet-100 to-purple-100 flex items-center justify-center">
                <FileSignature className="h-6 w-6 text-violet-600" />
              </div>
            </div>
            <DialogHeader className="pt-8">
              <DialogTitle className="text-center text-2xl font-bold text-gray-900">
                Approve Visa Process Contract
              </DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Batch {selectedBatch?.requestNo ?? ""}. Your signature will be applied to all visa process contracts in this batch.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 py-6">
              <div className="space-y-3">
                <Label htmlFor="vpc-signature" className="text-gray-700 flex items-center gap-2">
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                  {!profileSignUrl && !fileName ? <span className="text-red-500">*</span> : null}
                </Label>

                {profileSignLoading ? (
                  <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-500 ml-3" />
                    <span className="text-sm text-gray-600">Fetching your signature from Profile…</span>
                  </div>
                ) : profileSignUrl ? (
                  <div className="flex items-center gap-4 p-4 rounded-lg bg-violet-50 border border-violet-200">
                    <img
                      src={profileSignUrl}
                      alt="Your signature from Profile"
                      className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-violet-200"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <p className="text-sm font-medium text-violet-800">Signature from Profile</p>
                      <p className="text-xs text-violet-600">This will be applied to the contracts</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Upload your signature in the Profile section first. It will be used automatically for approvals.
                  </p>
                )}

                {profileSignUrl && (
                  <p className="text-xs text-gray-500">To use a different signature, upload below.</p>
                )}

                {!fileName ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-violet-500 transition-colors">
                    <input
                      type="file"
                      id="vpc-signature"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".jpg,.jpeg,.png,.svg,.pdf"
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 border-violet-200 text-violet-700 hover:bg-violet-50"
                    >
                      <Upload className="h-4 w-4" />
                      {profileSignUrl ? "Override with different signature (optional)" : "Upload Signature"}
                    </Button>
                    <p className="text-xs text-gray-500 mt-3">Supported formats: PNG (Max 50KB)</p>
                  </div>
                ) : (
                  <div className="border border-violet-200 bg-violet-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <FileUp className="h-5 w-5 text-violet-600" />
                        <div>
                          <p className="text-sm font-medium text-violet-800">{fileName}</p>
                          <p className="text-xs text-violet-600">
                            {signatureFile && `${(signatureFile.size / 1024).toFixed(1)} KB`}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveFile}
                        className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 text-blue-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-blue-800">Approval Confirmation</p>
                    <p className="text-xs text-blue-700 mt-1">
                      By approving, you confirm all visa process contracts in this batch have been reviewed. Your signature will be embedded in each contract.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="gap-3">
              <Button
                variant="outline"
                onClick={closeApproveModal}
                disabled={approveLoading}
                className="flex-1 bg-white"
              >
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
              <Button
                onClick={handleApprove}
                disabled={
                  approveLoading ||
                  (profileSignLoading && !signatureFile) ||
                  (!profileSignLoading && !profileSignUrl && !signatureFile)
                }
                className="flex-1 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white shadow-md"
              >
                {approveLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Confirm Approval
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
