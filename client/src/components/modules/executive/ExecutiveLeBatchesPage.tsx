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
  X,
  CheckCircle2,
  ShieldAlert,
  Search,
  FileSignature,
  AlertCircle,
  Upload,
  FileUp,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import {
  getExecutiveLeBatches,
  signLeBatchVisaProcessContract,
  type ExecutiveLeBatch,
} from "@/api/executives";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import { formatDate } from "@/utils/date-format";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

export default function ExecutiveLeBatchesPage() {
  const [batches, setBatches] = useState<ExecutiveLeBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<ExecutiveLeBatch | null>(null);
  const [signLoading, setSignLoading] = useState(false);

  // Signature state
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filter & pagination
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "OPEN" | "CLOSED">("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getExecutiveLeBatches({
        page,
        limit,
        status: statusFilter,
        search: search.trim() || undefined,
      });
      setBatches(Array.isArray(res?.data) ? res.data : []);
      if (res?.pagination) {
        setTotalCount(res.pagination.totalCount);
        setTotalPages(res.pagination.totalPages);
      }
    } catch {
      toast.error("Failed to load LE batches");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  useEffect(() => {
    if (page > totalPages && totalPages >= 1) setPage(totalPages);
  }, [page, totalPages]);

  // Fetch profile signature when modal opens
  useEffect(() => {
    if (!confirmOpen) return;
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
  }, [confirmOpen]);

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

  const openConfirm = (batch: ExecutiveLeBatch) => {
    setSelectedBatch(batch);
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setConfirmOpen(true);
  };

  const closeConfirm = () => {
    setConfirmOpen(false);
    setSelectedBatch(null);
    setSignatureFile(null);
    setFileName("");
    setProfileSignUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSign = async () => {
    if (!selectedBatch) return;
    if (!signatureFile && !profileSignUrl) {
      toast.error("Please upload your signature in Profile first, or upload a signature file");
      return;
    }
    setSignLoading(true);
    try {
      const res = await signLeBatchVisaProcessContract(selectedBatch.id, signatureFile);
      if (res?.success) {
        toast.success(`Visa process contracts signed for ${res.data?.signed ?? 0} candidate(s)`);
        closeConfirm();
        await fetchBatches();
      } else {
        toast.error(res?.message || "Signing failed");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sign");
    } finally {
      setSignLoading(false);
    }
  };

  const columns = [
    {
      key: "batchNo",
      header: "Batch No",
      render: (item: ExecutiveLeBatch) => (
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-orange-500" />
          <span className="font-medium text-gray-900">{item.batchNo}</span>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      render: (item: ExecutiveLeBatch) => (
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
      key: "candidates",
      header: "Candidates",
      render: (item: ExecutiveLeBatch) => (
        <span className="text-sm font-medium text-gray-700">{item._count?.items ?? 0}</span>
      ),
    },
    {
      key: "contracts",
      header: "Visa Process Contracts",
      render: (item: ExecutiveLeBatch) =>
        item.hasVisaProcessContracts ? (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1">
            <CheckCircle2 className="h-3 w-3" />
            Generated
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 gap-1">
            <AlertCircle className="h-3 w-3" />
            Not Generated
          </Badge>
        ),
    },
    {
      key: "signed",
      header: "Contract Signed",
      render: (item: ExecutiveLeBatch) =>
        item.isVisaProcessContractSigned ? (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1">
            <CheckCircle2 className="h-3 w-3" />
            Signed
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-gray-50 text-gray-500 border-gray-200 gap-1">
            <AlertCircle className="h-3 w-3" />
            Pending
          </Badge>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: ExecutiveLeBatch) => (
        <Badge
          variant="outline"
          className={
            item.status === "CLOSED"
              ? "bg-slate-50 text-slate-700 border-slate-200"
              : "bg-amber-50 text-amber-700 border-amber-200"
          }
        >
          {item.status === "CLOSED" ? "Closed" : "Open"}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      render: (item: ExecutiveLeBatch) => (
        <span className="text-sm text-gray-600">{formatDate(item.createdAt)}</span>
      ),
    },
    {
      key: "action",
      header: "Action",
      width: "140px",
      render: (item: ExecutiveLeBatch) => {
        const canSign = item.hasVisaProcessContracts && !item.isVisaProcessContractSigned;
        return (
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              openConfirm(item);
            }}
            disabled={!canSign}
            variant={canSign ? "default" : "outline"}
            className={
              canSign
                ? "gap-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs h-8 px-3"
                : "gap-1.5 text-xs h-8 px-3"
            }
          >
            <FileSignature className="h-3.5 w-3.5" />
            {item.isVisaProcessContractSigned ? "Signed" : "Sign"}
          </Button>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-orange-50/50">
          <div className="flex items-center gap-2">
            <FileSignature className="h-5 w-5 text-orange-600" />
            <h2 className="text-lg font-semibold text-gray-900">LE Reapply Batches</h2>
          </div>
          <p className="text-sm text-gray-500 mt-0.5">
            Review and sign visa process contracts for LE reapply batches.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
          ) : (
            <>
              {/* Filter bar */}
              <div className="flex flex-col sm:flex-row gap-3 p-4 border-b border-gray-100 bg-white">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    type="search"
                    placeholder="Search by batch no or division..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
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
                    <SelectItem value="CLOSED">Closed</SelectItem>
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

              <div className="overflow-x-auto">
                <div className="min-w-[900px]">
                  <ReusableTable
                    data={batches}
                    columns={columns}
                    emptyMessage="No LE reapply batches found."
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

      {/* Sign Confirmation Modal */}
      <Dialog open={confirmOpen} onOpenChange={(open) => !open && closeConfirm()}>
        <DialogContent
          className="sm:max-w-lg bg-white"
          onPointerDownOutside={(e) => {
            if (signLoading) e.preventDefault();
          }}
        >
          <div className="relative">
            <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center">
                <FileSignature className="h-6 w-6 text-orange-600" />
              </div>
            </div>
            <DialogHeader className="pt-8">
              <DialogTitle className="text-center text-xl font-bold text-gray-900">
                Sign Visa Process Contracts
              </DialogTitle>
              <DialogDescription className="text-center text-gray-600">
                Batch <span className="font-medium">{selectedBatch?.batchNo}</span> —{" "}
                {selectedBatch?._count?.items ?? 0} candidate(s)
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5 py-5">
              {/* Signature section */}
              <div className="space-y-3">
                <Label className="text-gray-700 flex items-center gap-2">
                  <FileSignature className="h-4 w-4" />
                  Your Signature
                </Label>

                {profileSignLoading ? (
                  <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-500 ml-4" />
                    <span className="text-sm text-gray-600">Fetching your signature from Profile…</span>
                  </div>
                ) : profileSignUrl && !fileName ? (
                  <div className="flex items-center gap-4 p-4 rounded-lg bg-orange-50 border border-orange-200">
                    <img
                      src={profileSignUrl}
                      alt="Your signature"
                      className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-orange-200"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <p className="text-sm font-medium text-orange-800">Signature from Profile</p>
                      <p className="text-xs text-orange-600">This will be used for signing</p>
                    </div>
                  </div>
                ) : !fileName ? (
                  <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    No signature found in your Profile. Upload one below or add it in your Profile settings.
                  </p>
                ) : null}

                {profileSignUrl && !fileName && (
                  <p className="text-xs text-gray-500">To use a different signature, upload below.</p>
                )}

                {/* Override / upload area */}
                {!fileName ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-5 text-center hover:border-orange-400 transition-colors">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".jpg,.jpeg,.png,.svg,.pdf"
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 border-orange-200 text-orange-700 hover:bg-orange-50"
                    >
                      <Upload className="h-4 w-4" />
                      {profileSignUrl ? "Override with different signature (optional)" : "Upload Signature"}
                    </Button>
                    <p className="text-xs text-gray-500 mt-2">Supported: PNG, JPEG, SVG, PDF (max 5MB)</p>
                  </div>
                ) : (
                  <div className="border border-orange-200 bg-orange-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <FileUp className="h-5 w-5 text-orange-600" />
                        <div>
                          <p className="text-sm font-medium text-orange-800">{fileName}</p>
                          <p className="text-xs text-orange-600">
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
                    <p className="text-sm font-medium text-blue-800">Confirmation</p>
                    <p className="text-xs text-blue-700 mt-1">
                      By confirming, you approve the visa process contracts for all candidates in
                      this LE reapply batch. Only contracts generated within the last 30 days will
                      be signed.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="gap-3">
              <Button
                variant="outline"
                onClick={closeConfirm}
                disabled={signLoading}
                className="flex-1 bg-white"
              >
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
              <Button
                onClick={handleSign}
                disabled={
                  signLoading ||
                  (profileSignLoading && !signatureFile) ||
                  (!profileSignLoading && !profileSignUrl && !signatureFile)
                }
                className="flex-1 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white shadow-md"
              >
                {signLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Signing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Confirm Sign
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
