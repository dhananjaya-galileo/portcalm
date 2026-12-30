"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ClipboardList,
  Users,
  Lock,
  Loader2,
  ShieldCheck,
  Briefcase,
  MoreHorizontal,
  PenLine,
  Upload,
  X,
  CheckCircle2,
  Clock,
  RefreshCw,
  UserCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import { getPoeaLeBatches } from "@/api/visa-head";
import { signVisaGuaranteeLetter, signJobOrderLetter, viewDocumentByKey } from "@/api/executives";
import { listUserDocuments, getUserDocumentViewUrl } from "@/api/user-documents";

type BatchStatus = "OPEN" | "CLOSED";
type DocType = "visaGuarantee" | "jobOrder";

interface PoeaBatch {
  id: string;
  batchNo: string;
  batchDate: string;
  status: BatchStatus;
  candidateScope?: string | null;
  jobOrderKey?: string | null;
  isJobOrderSigned?: boolean;
  visaGuaranteeLetterKey?: string | null;
  isVisaGuaranteeSigned?: boolean;
  _count?: { items: number };
  division?: { id: string; companyName: string; productCode: string } | null;
  subDivision?: { id: string; lobCode: string; lobName: string } | null;
}

const PAGE_OPTIONS = [5, 10, 25, 50];

function DocStatusBadge({ generated, signed, label }: { generated: boolean; signed: boolean; label: string }) {
  if (!generated) {
    return (
      <Badge variant="outline" className="bg-slate-50 text-slate-400 border-slate-200 text-xs gap-1">
        <Clock className="h-3 w-3" />
        {label} — Not Generated
      </Badge>
    );
  }
  return signed ? (
    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs gap-1">
      <CheckCircle2 className="h-3 w-3" />
      {label} — Signed
    </Badge>
  ) : (
    <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-xs gap-1">
      <Clock className="h-3 w-3" />
      {label} — Pending Signature
    </Badge>
  );
}

export default function SmPoeaBatchPage() {
  const [batches, setBatches] = useState<PoeaBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | "OPEN" | "CLOSED">("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Sign dialog state
  const [signDialog, setSignDialog] = useState<{ batchId: string; docType: DocType; batchNo: string } | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [signing, setSigning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [signMode, setSignMode] = useState<"profile" | "upload">("profile");
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPoeaLeBatches({ page, limit, status: statusFilter });
      const data = res && typeof res === "object" && "data" in res
        ? (res as { data?: PoeaBatch[] }).data
        : null;
      setBatches(Array.isArray(data) ? data : []);
      const pagination = (res as { pagination?: { totalCount: number; totalPages: number } })?.pagination;
      if (pagination) {
        setTotalCount(pagination.totalCount);
        setTotalPages(pagination.totalPages);
      }
    } catch {
      toast.error("Failed to load POEA batches");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter]);

  useEffect(() => { fetchBatches(); }, [fetchBatches]);

  const fetchProfileSign = useCallback(async () => {
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    try {
      const res = await listUserDocuments();
      const docs = (res as { data?: Array<{ id: string; fileKey?: string }> })?.data;
      if (Array.isArray(docs) && docs.length > 0) {
        const signDoc = docs.find((d) => d.fileKey?.includes("sign")) ?? docs[0];
        if (signDoc) {
          const url = await getUserDocumentViewUrl(signDoc.id);
          setProfileSignUrl(url);
        }
      }
    } catch {
      setProfileSignUrl(null);
    } finally {
      setProfileSignLoading(false);
    }
  }, []);

  const openSignDialog = (batchId: string, docType: DocType, batchNo: string) => {
    setSignatureFile(null);
    setSignMode("profile");
    setProfileSignUrl(null);
    setSignDialog({ batchId, docType, batchNo });
    fetchProfileSign();
  };

  const handleSign = async () => {
    if (!signDialog) return;
    setSigning(true);
    try {
      const fn = signDialog.docType === "visaGuarantee" ? signVisaGuaranteeLetter : signJobOrderLetter;
      const fileToSend = signMode === "upload" ? (signatureFile ?? undefined) : undefined;
      const res = await fn(signDialog.batchId, fileToSend);
      const body = (res as { data?: { success?: boolean; message?: string } })?.data;
      if (body?.success) {
        const label = signDialog.docType === "visaGuarantee" ? "Visa Guarantee Letter" : "Job Order Letter";
        toast.success(`${label} signed successfully`);
        setSignDialog(null);
        await fetchBatches();
      } else {
        toast.error(body?.message || "Failed to sign document");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sign document");
    } finally {
      setSigning(false);
    }
  };

  const handlePreview = async (fileKey: string) => {
    try {
      const url = await viewDocumentByKey(fileKey);
      window.open(url, "_blank");
    } catch {
      toast.error("Failed to load document");
    }
  };

  const columns: Array<{
    key: string;
    header: string;
    width?: string;
    render: (item: PoeaBatch) => React.ReactNode;
  }> = [
    {
      key: "slNo",
      header: "SL No",
      width: "minmax(60px, 0.4fr)",
      render: (item) => (
        <span className="text-sm text-gray-500">
          {(page - 1) * limit + batches.indexOf(item) + 1}
        </span>
      ),
    },
    {
      key: "batchNo",
      header: "Batch No",
      width: "minmax(180px, 1.4fr)",
      render: (item) => (
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-violet-500" />
          <span className="font-medium text-gray-900">{item.batchNo}</span>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      width: "minmax(160px, 1.3fr)",
      render: (item) => (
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
      width: "minmax(150px, 1.2fr)",
      render: (item) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium text-gray-900">{item.subDivision?.lobName ?? "—"}</span>
          {item.subDivision?.lobCode && (
            <span className="text-xs text-gray-500">{item.subDivision.lobCode}</span>
          )}
        </div>
      ),
    },
    {
      key: "candidates",
      header: "Candidates",
      width: "minmax(110px, 0.7fr)",
      render: (item) => (
        <div className="flex items-center gap-1.5 text-sm text-gray-700">
          <Users className="h-4 w-4 text-gray-400" />
          {item._count?.items ?? 0}
        </div>
      ),
    },
    {
      key: "docStatus",
      header: "Document Status",
      width: "minmax(200px, 1.6fr)",
      render: (item) => (
        <div className="flex flex-col gap-1.5">
          <DocStatusBadge
            generated={!!item.visaGuaranteeLetterKey}
            signed={!!item.isVisaGuaranteeSigned}
            label="Visa Guarantee"
          />
          <DocStatusBadge
            generated={!!item.jobOrderKey}
            signed={!!item.isJobOrderSigned}
            label="Job Order"
          />
        </div>
      ),
    },
    {
      key: "status",
      header: "Batch Status",
      width: "minmax(110px, 0.7fr)",
      render: (item) => (
        <Badge
          variant="outline"
          className={
            item.status === "OPEN"
              ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium"
              : "bg-slate-50 text-slate-700 border-slate-200"
          }
        >
          {item.status === "OPEN" ? (
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Open
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <Lock className="h-3 w-3" />
              Closed
            </span>
          )}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      width: "minmax(90px, 0.5fr)",
      render: (item) => {
        const hasVG = !!item.visaGuaranteeLetterKey;
        const hasJO = !!item.jobOrderKey;
        if (!hasVG && !hasJO) {
          return <span className="text-sm text-gray-400">No documents</span>;
        }
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" onClick={(e) => e.stopPropagation()} className="h-8 w-8 p-0 border-slate-200">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {/* Visa Guarantee */}
              {hasVG && (
                <>
                  <DropdownMenuItem
                    onClick={(e) => { e.stopPropagation(); handlePreview(item.visaGuaranteeLetterKey!); }}
                    className="gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-blue-500" />
                    Preview Visa Guarantee
                  </DropdownMenuItem>
                  {!item.isVisaGuaranteeSigned && (
                    <DropdownMenuItem
                      onClick={(e) => { e.stopPropagation(); openSignDialog(item.id, "visaGuarantee", item.batchNo); }}
                      className="gap-2 cursor-pointer"
                    >
                      <PenLine className="h-4 w-4 text-blue-600" />
                      Sign Visa Guarantee
                    </DropdownMenuItem>
                  )}
                </>
              )}
              {/* Job Order */}
              {hasJO && (
                <>
                  {hasVG && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    onClick={(e) => { e.stopPropagation(); handlePreview(item.jobOrderKey!); }}
                    className="gap-2 cursor-pointer"
                  >
                    <Briefcase className="h-4 w-4 text-amber-500" />
                    Preview Job Order
                  </DropdownMenuItem>
                  {!item.isJobOrderSigned && (
                    <DropdownMenuItem
                      onClick={(e) => { e.stopPropagation(); openSignDialog(item.id, "jobOrder", item.batchNo); }}
                      className="gap-2 cursor-pointer"
                    >
                      <PenLine className="h-4 w-4 text-amber-600" />
                      Sign Job Order
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  const signDocLabel = signDialog?.docType === "visaGuarantee" ? "Visa Guarantee Letter" : "Job Order Letter";

  return (
    <div className="space-y-6 p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">POEA Batches</h1>
        <p className="text-gray-600 mt-2 text-sm">
          Review and sign visa guarantee and job order letters for POEA batches.
        </p>
      </div>

      <Card className="overflow-hidden border border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-gray-600">{totalCount} batch{totalCount !== 1 ? "es" : ""} found</span>
            <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => fetchBatches()}
              disabled={loading}
              className="h-9 border-slate-200 gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Select
              value={statusFilter}
              onValueChange={(v) => { setStatusFilter(v as "all" | "OPEN" | "CLOSED"); setPage(1); }}
            >
              <SelectTrigger className="w-[160px] h-9 border-slate-200 bg-white text-sm">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="OPEN">Open</SelectItem>
                <SelectItem value="CLOSED">Closed</SelectItem>
              </SelectContent>
            </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-violet-500" />
            </div>
          ) : batches.length === 0 ? (
            <div className="p-12 flex flex-col items-center justify-center text-center">
              <ClipboardList className="h-12 w-12 text-slate-300 mb-3" />
              <p className="text-sm font-medium text-gray-700">No POEA batches found.</p>
            </div>
          ) : (
            <>
              <ReusableTable
                data={batches}
                columns={columns}
                emptyMessage="No batches found."
                loading={false}
                hoverEffect
                striped
                rowClassName="border-b border-slate-100 last:border-0"
                headerClassName="bg-slate-50/80"
              />
              {totalPages > 0 && (
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={totalCount}
                  onPageChange={setPage}
                  onItemsPerPageChange={(n) => { setLimit(n); setPage(1); }}
                  itemsPerPageOptions={PAGE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Sign dialog */}
      <Dialog open={!!signDialog} onOpenChange={(open) => { if (!open) setSignDialog(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PenLine className="h-5 w-5 text-violet-600" />
              Sign {signDocLabel}
            </DialogTitle>
            <DialogDescription>
              Batch <span className="font-medium">{signDialog?.batchNo}</span>. Choose how to sign this document.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Mode toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSignMode("profile")}
                className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-left transition-colors ${
                  signMode === "profile"
                    ? "border-violet-500 bg-violet-50 text-violet-700"
                    : "border-slate-200 bg-white text-gray-600 hover:border-slate-300"
                }`}
              >
                <UserCircle className="h-4 w-4 shrink-0" />
                <div>
                  <p className="text-sm font-medium leading-none">Profile Sign</p>
                  <p className="text-xs text-gray-400 mt-0.5">Use saved signature</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSignMode("upload")}
                className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-left transition-colors ${
                  signMode === "upload"
                    ? "border-violet-500 bg-violet-50 text-violet-700"
                    : "border-slate-200 bg-white text-gray-600 hover:border-slate-300"
                }`}
              >
                <Upload className="h-4 w-4 shrink-0" />
                <div>
                  <p className="text-sm font-medium leading-none">Upload Sign</p>
                  <p className="text-xs text-gray-400 mt-0.5">Use a new image</p>
                </div>
              </button>
            </div>

            {/* Profile signature preview */}
            {signMode === "profile" && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 min-h-[100px] flex items-center justify-center">
                {profileSignLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
                ) : profileSignUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profileSignUrl} alt="Profile signature" className="max-h-24 max-w-full object-contain" />
                ) : (
                  <p className="text-sm text-center text-gray-400">
                    No profile signature found.<br />
                    <span className="text-xs">Upload one from your profile settings, or use the Upload option above.</span>
                  </p>
                )}
              </div>
            )}

            {/* Upload area */}
            {signMode === "upload" && (
              <div className="space-y-2">
                {signatureFile ? (
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="text-sm text-gray-700 truncate">{signatureFile.name}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 text-gray-400 hover:text-red-500"
                      onClick={() => { setSignatureFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div
                    className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 cursor-pointer hover:border-violet-300 hover:bg-violet-50/30 transition-colors"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-6 w-6 text-slate-400 mb-2" />
                    <p className="text-sm text-gray-500">Click to upload signature image</p>
                    <p className="text-xs text-gray-400 mt-1">PNG, JPG up to 5MB</p>
                  </div>
                )}
                <Input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => setSignatureFile(e.target.files?.[0] ?? null)}
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSignDialog(null)} disabled={signing}>
              Cancel
            </Button>
            <Button
              onClick={handleSign}
              disabled={signing || (signMode === "upload" && !signatureFile)}
              className="bg-violet-600 hover:bg-violet-700 text-white gap-2"
            >
              {signing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
              {signing ? "Signing…" : `Sign ${signDocLabel}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
