"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  FileCheck,
  ThumbsUp,
  Upload,
  FileUp,
  X,
  CheckCircle2,
  ShieldAlert,
  Download,
  Search,
  FileSignature,
  Clock,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import { Checkbox } from "@/components/ui/checkbox";
import {
  getPcecBatches,
  bulkApprovePcecBatchesInBatches,
  downloadPcecBatch,
} from "@/api/ceo";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import { formatDate } from "@/utils/date-format";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
// Must match the max in the backend BulkApprovePcecBatchesSchema
const MAX_BULK_APPROVE = 50;


export interface PcecBatch {
  id: string;
  requestNo: string;
  type: string;
  batchType?: string | null;
  purpose?: string | null;
  status?: "OPEN" | "APPROVED" | string;
  leBatchId: string;
  createdAt?: string | null;
  documentKeys?: string[] | null;
  _count?: { items?: number };
  division?: { id: string; companyName: string; productCode: string } | null;
  subDivision?: { lobCode: string; lobName: string } | null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data URL prefix (e.g. "data:image/png;base64,")
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64 || "");
    };
    reader.onerror = () => reject(reader.error);
  });
}

const isApprovable = (batch: PcecBatch) =>
  batch.status === "OPEN" && (batch.documentKeys?.length ?? 0) > 0;

export default function CeoPcecBatchesPage() {
  const [batches, setBatches] = useState<PcecBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [approveProgress, setApproveProgress] = useState<{
    processed: number;
    total: number;
  } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  // Filter & pagination (API-driven)
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "APPROVED">("OPEN");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPcecBatches({
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter,
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: PcecBatch[] }).data
          : null;
      const list = Array.isArray(raw) ? raw : [];
      setBatches(list);
      setSelectedIds(new Set());
      const pagination = (res as { pagination?: { totalCount: number; totalPages: number } })
        ?.pagination;
      if (pagination) {
        setTotalCount(pagination.totalCount);
        setTotalPages(pagination.totalPages);
      }
    } catch (err) {
      console.error("Failed to fetch PCEC batches:", err);
      toast.error("Failed to load PCEC batches");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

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

  const approvableBatches = batches.filter(isApprovable);
  const allApprovableSelected =
    approvableBatches.length > 0 &&
    approvableBatches.every((b) => selectedIds.has(b.id));

  const selectionFull = selectedIds.size >= MAX_BULK_APPROVE;

  const toggleSelect = (id: string, checked: boolean) => {
    if (checked && selectionFull) {
      toast.error(`You can approve up to ${MAX_BULK_APPROVE} batches at once`);
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleSelectAll = (checked: boolean) => {
    if (checked && approvableBatches.length > MAX_BULK_APPROVE) {
      toast.error(
        `Only the first ${MAX_BULK_APPROVE} batches were selected (max per approval)`
      );
    }
    setSelectedIds(
      checked
        ? new Set(
            approvableBatches.slice(0, MAX_BULK_APPROVE).map((b) => b.id)
          )
        : new Set()
    );
  };

  const openBulkApproveModal = () => {
    if (selectedIds.size === 0) return;
    if (selectedIds.size > MAX_BULK_APPROVE) {
      toast.error(`You can approve up to ${MAX_BULK_APPROVE} batches at once`);
      return;
    }
    setSignatureFile(null);
    setFileName("");
    fileInputRef.current && (fileInputRef.current.value = "");
    setApproveModalOpen(true);
  };

  const closeApproveModal = () => {
    setApproveModalOpen(false);
    setSignatureFile(null);
    setFileName("");
    setProfileSignUrl(null);
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const handleDownload = async (batch: PcecBatch) => {
    setDownloadingId(batch.id);
    try {
      const blob = await downloadPcecBatch(batch.id, batch.requestNo);
      if (!blob || blob.size === 0) {
        toast.error("No documents available to download");
        return;
      }
      const fileName = `pcec-batch-${(batch.requestNo || batch.id).replace(
        /\//g,
        "_"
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
        err instanceof Error ? err.message : "Failed to download batch"
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleBulkApprove = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (!signatureFile && !profileSignUrl) {
      toast.error(
        "Please upload your signature in Profile first, or upload a signature file"
      );
      return;
    }
    setApproveLoading(true);
    try {
      const useProfile = !!profileSignUrl && !signatureFile;
      const base64 = useProfile ? null : await fileToBase64(signatureFile!);
      const { approved, failed, message, error } = await bulkApprovePcecBatchesInBatches(
        ids,
        base64,
        useProfile,
        (done, total) => setApproveProgress({ processed: done, total }),
      );
      if (error && approved.length === 0 && failed.length === 0) {
        toast.error(error);
        return;
      }
      if (approved.length > 0) {
        toast.success(`${approved.length} PCEC batch(es) approved`);
      }
      if (failed.length > 0) {
        const requestNoById = new Map(batches.map((b) => [b.id, b.requestNo]));
        failed.forEach((f) =>
          toast.error(
            `${requestNoById.get(f.batchId) ?? f.batchId}: ${f.message}`
          )
        );
      }
      if (error) {
        // A later batch failed after earlier ones went through — those are already processed.
        toast.error(`Stopped before finishing: ${error}`);
      } else if (approved.length === 0 && failed.length === 0) {
        toast.error(message || "Approval failed");
      }
      closeApproveModal();
      await fetchBatches();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to approve PCEC batches"
      );
    } finally {
      setApproveLoading(false);
      setApproveProgress(null);
    }
  };

  const columns = [
    {
      key: "select",
      header: "",
      width: "48px",
      render: (item: PcecBatch) =>
        isApprovable(item) ? (
          <Checkbox
            checked={selectedIds.has(item.id)}
            disabled={selectionFull && !selectedIds.has(item.id)}
            onCheckedChange={(c) => toggleSelect(item.id, c === true)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Select ${item.requestNo}`}
          />
        ) : null,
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
          <span className="text-sm font-medium text-gray-900">{item.division?.companyName ?? "—"}</span>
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
            className={`rounded-md text-xs font-medium border ${styles[purpose] ?? "bg-slate-50 text-slate-700 border-slate-200"}`}
          >
            {label[purpose] ?? purpose}
          </Badge>
        );
      },
    },
    {
      key: "batchType",
      header: "Batch Type",
      render: (item: PcecBatch) => {
        const styles: Record<string, string> = {
          EMPLOYEE: "bg-indigo-50 text-indigo-700 border-indigo-200",
          DEPENDANT: "bg-purple-50 text-purple-700 border-purple-200",
          CANDIDATE: "bg-emerald-50 text-emerald-700 border-emerald-200",
        };
        const labels: Record<string, string> = {
          EMPLOYEE: "Employee",
          DEPENDANT: "Dependant",
          CANDIDATE: "Candidate",
        };
        const bt = item.batchType ?? "CANDIDATE";
        return (
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium border ${styles[bt] ?? styles.CANDIDATE}`}
          >
            {labels[bt] ?? bt}
          </Badge>
        );
      },
    },
    {
      key: "candidateCount",
      header: "Count",
      render: (item: PcecBatch) => (
        <span className="text-sm font-medium text-gray-700">
          {item._count?.items ?? 0}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      render: (item: PcecBatch) => (
        <span className="text-sm text-gray-600">
          {formatDate(item.createdAt)}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      width: "220px",
      render: (item: PcecBatch) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              handleDownload(item);
            }}
            disabled={downloadingId === item.id}
            className="gap-1.5 text-xs h-8 px-3 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
          >
            {downloadingId === item.id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-emerald-50/50">
          <div className="flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-emerald-600" />
            <h2 className="text-lg font-semibold text-gray-900">
              PCEC Batches (CEO Approval)
            </h2>
          </div>
          <p className="text-sm text-gray-500 mt-0.5">
            PCEC batches (open and approved). Signature from Profile is used
            automatically when approving.
          </p>
        </CardHeader>
        <CardContent className="p-0">
              <div className="px-4 pt-4 bg-white">
                <Tabs
                  value={statusFilter}
                  onValueChange={(v) => {
                    setStatusFilter(v as "OPEN" | "APPROVED");
                    setPage(1);
                  }}
                >
                  <TabsList className="grid h-11 w-full max-w-sm grid-cols-2 rounded-xl bg-slate-100 p-1">
                    <TabsTrigger
                      value="OPEN"
                      className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
                    >
                      <Clock className="h-4 w-4" />
                      Open
                    </TabsTrigger>
                    <TabsTrigger
                      value="APPROVED"
                      className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approved
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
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
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setDebouncedSearch(search);
                        setPage(1);
                      }
                    }}
                    className="pl-9 rounded-lg border-gray-200"
                  />
                </div>
                {search && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setDebouncedSearch("");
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
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            </div>
          ) : (
            <>

              {approvableBatches.length > 0 && (
                <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-gray-100 bg-gray-50/60">
                  <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <Checkbox
                      checked={allApprovableSelected || selectionFull}
                      onCheckedChange={(c) => toggleSelectAll(c === true)}
                    />
                    Select all open batches on this page
                    <span className="text-gray-500">
                      ({selectedIds.size}/{MAX_BULK_APPROVE} selected)
                    </span>
                  </label>
                  <Button
                    size="sm"
                    onClick={openBulkApproveModal}
                    disabled={selectedIds.size === 0}
                    className="gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs h-8 px-3"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    Approve Selected ({selectedIds.size})
                  </Button>
                </div>
              )}

              <div className="overflow-x-auto">
                <div className="min-w-[900px]">
                  <ReusableTable
                    data={batches}
                    columns={columns}
                    emptyMessage={
                      statusFilter === "OPEN"
                        ? "No open PCEC batches."
                        : "No approved PCEC batches."
                    }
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
          onPointerDownOutside={(e) => {
            if (approveLoading) e.preventDefault();
          }}
        >
          <div className="relative">
            <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              </div>
            </div>
            <DialogHeader className="pt-8">
              <DialogTitle className="text-center text-2xl font-bold text-gray-900">
                {selectedIds.size === 1
                  ? "Approve PCEC Batch"
                  : `Approve ${selectedIds.size} PCEC Batches`}
              </DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Signature from Profile is used automatically for the{" "}
                {selectedIds.size} selected batch(es). Batches are signed one
                by one, so this may take a while.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 py-6">
              <div className="space-y-3">
                <Label
                  htmlFor="ceo-signature"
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
                        This will be used on the PCEC batch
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
                      id="ceo-signature"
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
                          <p className="text-xs text-green-600">
                            {signatureFile &&
                              `${(signatureFile.size / 1024).toFixed(1)} KB`}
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
                    <p className="text-sm font-medium text-blue-800">
                      Approval Confirmation
                    </p>
                    <p className="text-xs text-blue-700 mt-1">
                      By approving, you confirm this PCEC batch has been
                      reviewed. Your signature will be attached to the approval.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {approveLoading && approveProgress && (
              <div className="space-y-2">
                <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className="h-full bg-green-600 transition-all"
                    style={{
                      width: `${approveProgress.total ? (approveProgress.processed / approveProgress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-amber-700">
                  Approval in progress — please don&apos;t close or refresh this page until it
                  finishes.
                </p>
              </div>
            )}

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
                onClick={handleBulkApprove}
                disabled={
                  approveLoading ||
                  (profileSignLoading && !signatureFile) ||
                  (!profileSignLoading && !profileSignUrl && !signatureFile)
                }
                className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md"
              >
                {approveLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Approving {approveProgress?.processed ?? 0} / {approveProgress?.total ?? selectedIds.size}…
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
