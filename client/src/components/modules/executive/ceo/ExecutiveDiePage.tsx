"use client";

import { useEffect, useState, useCallback, useRef } from "react";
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
  Send,
  ThumbsUp,
  Upload,
  FileUp,
  X,
  Download,
  CheckCircle2,
  FileSignature,
  Search,
  RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import {
  getDieRequestBatches,
  approveDieRequestBatch,
  downloadDieRequestBatch,
} from "@/api/executives";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import { formatDate, formatDateTime } from "@/utils/date-format";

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

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

export interface DieRequestBatch {
  id: string;
  pcecRefNo: string;
  coverLetterIssueDate?: string | null;
  status?: string;
  isApproved?: boolean;
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" | string | null;
  requestLetterKey?: string | null;
  documentKeys?: string[];
  createdAt?: string | null;
  candidates?: Array<{
    id: string;
    candidate?: {
      fullName?: string;
      employeeId?: string;
      nicOrPassport?: string;
    };
  }>;
}

export default function ExecutiveDiePage() {
  const [batches, setBatches] = useState<DieRequestBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<DieRequestBatch | null>(
    null,
  );
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "OPEN" | "CLOSED"
  >("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Fetch profile signature when approve modal opens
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
        }
      )
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [approveModalOpen]);

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDieRequestBatches({
        page,
        limit,
        search: search.trim() || undefined,
        status: statusFilter,
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: DieRequestBatch[] }).data
          : null;
      const list = Array.isArray(raw) ? raw : [];
      setBatches(list);
      const pagination = (res as {
        pagination?: { totalCount: number; totalPages: number };
      })?.pagination;
      if (pagination) {
        setTotalCount(pagination.totalCount);
        setTotalPages(pagination.totalPages);
      }
    } catch (err) {
      console.error("Failed to fetch DIE batches:", err);
      toast.error("Failed to load DIE batches");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  useEffect(() => {
    if (page > totalPages && totalPages >= 1) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const validTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/svg+xml",
        "application/pdf",
      ];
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
    }
  };

  const handleRemoveFile = () => {
    setSignatureFile(null);
    setFileName("");
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const openApproveModal = (batch: DieRequestBatch) => {
    setSelectedBatch(batch);
    setSignatureFile(null);
    setFileName("");
    fileInputRef.current && (fileInputRef.current.value = "");
    setApproveModalOpen(true);
  };

  const closeApproveModal = () => {
    setApproveModalOpen(false);
    setSelectedBatch(null);
    setSignatureFile(null);
    setFileName("");
    setProfileSignUrl(null);
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const handleDownload = async (batch: DieRequestBatch) => {
    if (!batch.documentKeys?.length) {
      toast.error("Request letter not yet generated for this batch");
      return;
    }
    setDownloadingId(batch.id);
    try {
      const blob = await downloadDieRequestBatch(batch.id, batch.pcecRefNo);
      if (!blob || blob.size === 0) {
        toast.error("No document available to download");
        return;
      }
      const fileName = `die-request-${(batch.pcecRefNo || batch.id).replace(
        /\//g,
        "_",
      )}.zip`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Download started");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to download batch",
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleApprove = async () => {
    if (!selectedBatch) return;
    if (!signatureFile && !profileSignUrl) {
      toast.error(
        "Please upload your signature in Profile first, or upload a signature file"
      );
      return;
    }
    setApproveLoading(true);
    try {
      let res: { success?: boolean; message?: string };
      if (profileSignUrl && !signatureFile) {
        res = await approveDieRequestBatch(selectedBatch.id, null, true);
      } else {
        const base64 = await fileToBase64(signatureFile!);
        res = await approveDieRequestBatch(selectedBatch.id, base64);
      }
      if (res?.success) {
        toast.success("DIE batch approved successfully");
        closeApproveModal();
        await fetchBatches();
      } else {
        toast.error(
          (res as { message?: string })?.message || "Approval failed",
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to approve DIE batch",
      );
    } finally {
      setApproveLoading(false);
    }
  };

  const columns = [
    {
      key: "pcecRefNo",
      header: "PCEC Ref No",
      render: (item: DieRequestBatch) => (
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-blue-600" />
          <span className="font-medium text-gray-900">{item.pcecRefNo}</span>
        </div>
      ),
    },
    {
      key: "batchType",
      header: "Batch Type",
      render: (item: DieRequestBatch) => {
        const type = item.batchType ?? "CANDIDATE";
        const className =
          type === "EMPLOYEE"
            ? "rounded-full bg-amber-50 text-amber-700 border-amber-200 text-xs font-medium"
            : type === "DEPENDANT"
            ? "rounded-full bg-purple-50 text-purple-700 border-purple-200 text-xs font-medium"
            : "rounded-full bg-indigo-50 text-indigo-700 border-indigo-200 text-xs font-medium";
        const label = type === "EMPLOYEE" ? "Employee" : type === "DEPENDANT" ? "Dependant" : "Candidate";
        return <Badge variant="outline" className={className}>{label}</Badge>;
      },
    },
    {
      key: "status",
      header: "Status",
      render: (item: DieRequestBatch) => (
        <Badge
          variant="outline"
          className={
            item.status === "CLOSED" || item.isApproved
              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
              : "bg-amber-100 text-amber-800 border-amber-200"
          }
        >
          {item.status === "CLOSED" || item.isApproved ? "Approved" : "Open"}
        </Badge>
      ),
    },
    {
      key: "candidateCount",
      header: "Count",
      render: (item: DieRequestBatch) => {
        const type = item.batchType ?? "CANDIDATE";
        const count = item.candidates?.length ?? 0;
        const [colorClass, label] =
          type === "EMPLOYEE"
            ? ["bg-amber-50 text-amber-700", "employee"]
            : type === "DEPENDANT"
            ? ["bg-purple-50 text-purple-700", "dependant"]
            : ["bg-indigo-50 text-indigo-700", "candidate"];
        return (
          <div className="flex items-center gap-1.5">
            <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-medium ${colorClass}`}>{count}</span>
            <span className="text-xs text-gray-500">{label}{count !== 1 ? "s" : ""}</span>
          </div>
        );
      },
    },
    {
      key: "coverLetterIssueDate",
      header: "Cover Letter Date",
      render: (item: DieRequestBatch) => (
        <span className="text-sm text-gray-600">
          {item.coverLetterIssueDate
            ? formatDate(item.coverLetterIssueDate)
            : "—"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      render: (item: DieRequestBatch) => (
        <span className="text-sm text-gray-600">
          {formatDateTime(item.createdAt)}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      width: "220px",
      render: (item: DieRequestBatch) => (
        <div className="flex items-center gap-2">
          {(item.documentKeys?.length ?? 0) > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                handleDownload(item);
              }}
              disabled={downloadingId === item.id}
              className="gap-1.5 text-xs h-8 px-3 border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              {downloadingId === item.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Download
            </Button>
          )}
          {(item.status === "OPEN" || !item.isApproved) &&
            (item.documentKeys?.length ?? 0) > 0 && (
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  openApproveModal(item);
                }}
                className="gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs h-8 px-3"
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                Approve
              </Button>
            )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">DIE Request Batches</h1>
        <p className="text-gray-600 mt-2 text-sm">
          DIE request batches (Senior Manager Approval). Signature from Profile is used automatically when approving.
        </p>
      </div>
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-blue-50/50 py-3 px-4">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-gray-900">
              Batches
            </h2>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row gap-4 p-4 border-b border-gray-100 bg-white">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    type="search"
                    placeholder="Search by PCEC ref no..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setPage(1);
                    }}
                    className="pl-9 rounded-lg border-gray-200"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onValueChange={(v) => {
                    setStatusFilter(v as "all" | "OPEN" | "CLOSED");
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-36 rounded-lg border-gray-200">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="OPEN">Open</SelectItem>
                    <SelectItem value="CLOSED">Approved</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchBatches()}
                  disabled={loading}
                  className="shrink-0 gap-2 border-gray-300 cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-800"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </Button>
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
              <div className="overflow-x-auto">
                <div className="min-w-[900px]">
                  <ReusableTable
                    data={batches}
                    columns={columns}
                    emptyMessage="No DIE request batches yet."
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

      {/* Approve Modal - Signature Upload */}
      <Dialog
        open={approveModalOpen}
        onOpenChange={(open) => !open && closeApproveModal()}
      >
        <DialogContent
          className="sm:max-w-lg bg-white"
          onPointerDownOutside={(e) => approveLoading && e.preventDefault()}
        >
          <div className="relative">
            <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              </div>
            </div>
            <DialogHeader className="pt-8">
              <DialogTitle className="flex items-center gap-2 text-center">
                <ThumbsUp className="h-5 w-5 text-green-600" />
                Approve DIE Request Batch
              </DialogTitle>
              <DialogDescription className="text-center">
                Signature from Profile is used automatically for batch{" "}
                {selectedBatch?.pcecRefNo}. It will be applied to the request
                letter.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-3">
                <Label
                  htmlFor="sig"
                  className="text-gray-700 flex items-center gap-2"
                >
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                  {!profileSignUrl && !fileName ? (
                    <span className="text-red-500">*</span>
                  ) : null}
                </Label>

                {profileSignLoading ? (
                  <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                    <span className="text-sm text-gray-600">
                      Fetching your signature from Profile…
                    </span>
                  </div>
                ) : profileSignUrl ? (
                  <div className="flex items-center gap-4 p-4 rounded-lg bg-green-50 border border-green-200">
                    <img
                      src={profileSignUrl}
                      alt="Your signature from Profile"
                      className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-green-200"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <p className="text-sm font-medium text-green-800">
                        Signature from Profile
                      </p>
                      <p className="text-xs text-green-600">
                        This will be used for the DIE batch approval
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Upload your signature in the Profile section first. It will
                    be used automatically for approvals.
                  </p>
                )}
                {profileSignUrl && (
                  <p className="text-xs text-gray-500">
                    To use a different signature, upload below.
                  </p>
                )}

                {!fileName ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-green-500 transition-colors">
                    <input
                      type="file"
                      id="sig"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".jpg,.jpeg,.png,.svg,.pdf"
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 border-green-200 text-green-700 hover:bg-green-50"
                    >
                      <Upload className="h-4 w-4" />
                      Override with different signature (optional)
                    </Button>
                    <p className="text-xs text-gray-500 mt-3">
                      Supported formats: PNG (Max 50KB)
                    </p>
                  </div>
                ) : (
                  <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <FileUp className="h-5 w-5 text-green-600" />
                        <div>
                          <p className="text-sm font-medium text-green-800">
                            {fileName}
                          </p>
                          {signatureFile && (
                            <p className="text-xs text-green-600">
                              {(signatureFile.size / 1024).toFixed(1)} KB
                            </p>
                          )}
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
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={closeApproveModal}
                disabled={approveLoading}
                className="flex-1"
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
                className="flex-1 bg-green-600 hover:bg-green-700 text-white"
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
