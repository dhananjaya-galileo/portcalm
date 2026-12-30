"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  ClipboardList,
  ArrowLeft,
  Users,
  Search,
  RefreshCw,
  Loader2,
  User,
  Upload,
  X,
  FileCheck,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import { getLeBatchCandidates, getLeBatchDependants, uploadPoeaApprovedDoc } from "@/api/visa-head";

interface BatchItem {
  leBatchItemId: string;
  id: string;
  employeeId?: string | null;
  fullName: string;
  nicOrPassport?: string | null;
  nationality?: string | null;
  contactNumber?: string | null;
  entryType?: string | null;
  poeaClearanceDate?: string | null;
  poeaApprovedDocUploaded?: boolean;
  designation?: { title: string } | null;
  onboardingFormStatus?: string | null;
  pettyCashRemarkType?: string | null;
  pettycashRemark?: string | null;
}

interface DependantItem {
  id: string;
  passportFullName: string;
  passportNumber: string;
  passportNationality: string;
  relationWithCandidate: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  departureCountry: string | null;
  employee: {
    id: string;
    employeeId: string;
    fullName: string;
    nicOrPassport: string | null;
    designation: { title: string } | null;
  };
}

const PAGE_OPTIONS = [10, 25, 50];

export default function LeBatchDetailPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const batchId = params.batchId as string;
  const batchNo = searchParams.get("batchNo") ?? undefined;
  const bothSigned = searchParams.get("bothSigned") === "1";
  const candidateScope = searchParams.get("candidateScope") ?? undefined;
  const batchType = searchParams.get("batchType") ?? undefined;
  const isDependant = batchType === "DEPENDANT";

  const [batchMeta, setBatchMeta] = useState<{ batchType?: string; purpose?: string }>({
    batchType: searchParams.get("batchType") ?? undefined,
    purpose: searchParams.get("purpose") ?? undefined,
  });

  const [items, setItems] = useState<BatchItem[]>([]);
  const [dependants, setDependants] = useState<DependantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Upload dialog state
  const [uploadDialog, setUploadDialog] = useState<{ candidateId: string; fullName: string } | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [clearanceDate, setClearanceDate] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      if (isDependant) {
        const res = await getLeBatchDependants(batchId, page, limit, search || undefined);
        const body = (res as { data?: { dependants?: DependantItem[]; totalCount?: number; totalPages?: number } })?.data;
        setDependants(Array.isArray(body?.dependants) ? body!.dependants! : []);
        setTotalCount(body?.totalCount ?? 0);
        setTotalPages(body?.totalPages ?? 1);
      } else {
        const res = await getLeBatchCandidates(batchId, page, limit, search || undefined);
        const body = (res as { data?: { candidates?: BatchItem[]; totalCount?: number; totalPages?: number; batchType?: string; purpose?: string } })?.data;
        if (body?.batchType || body?.purpose) {
          setBatchMeta({
            batchType: body.batchType || searchParams.get("batchType") || undefined,
            purpose: body.purpose || searchParams.get("purpose") || undefined,
          });
        }
        setItems(Array.isArray(body?.candidates) ? body!.candidates! : []);
        setTotalCount(body?.totalCount ?? 0);
        setTotalPages(body?.totalPages ?? 1);
      }
    } catch {
      toast.error(isDependant ? "Failed to load dependants" : "Failed to load candidates");
      isDependant ? setDependants([]) : setItems([]);
    } finally {
      setLoading(false);
    }
  }, [batchId, page, limit, search, isDependant]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const handleSearch = () => {
    setSearch(searchInput);
    setPage(1);
  };

  const openUploadDialog = (candidateId: string, fullName: string) => {
    setDocFile(null);
    setClearanceDate("");
    setUploadDialog({ candidateId, fullName });
  };

  const handleUpload = async () => {
    if (!uploadDialog || !docFile) {
      toast.error("Please select a document file");
      return;
    }
    setUploading(true);
    try {
      const res = await uploadPoeaApprovedDoc(
        batchId,
        uploadDialog.candidateId,
        docFile,
        clearanceDate || undefined,
      );
      const body = (res as { data?: { success?: boolean; message?: string } })?.data;
      if (body?.success) {
        toast.success("POEA approved document uploaded successfully");
        setUploadDialog(null);
        await fetchCandidates();
      } else {
        toast.error(body?.message || "Failed to upload document");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload document");
    } finally {
      setUploading(false);
    }
  };

  const isCandidateOnboarding =
    (batchMeta.batchType ?? batchType ?? "CANDIDATE") === "CANDIDATE" &&
    ((batchMeta.purpose ?? searchParams.get("purpose")) === "ONBOARDING" || (batchMeta.purpose ?? searchParams.get("purpose")) === "LE_REAPPLY");

  const columns: Array<{ key: string; header: string; width?: string; render: (item: BatchItem) => React.ReactNode }> = [
    {
      key: "slNo",
      header: "SL No",
      width: "60px",
      render: (item) => {
        const index = items.findIndex((i) => i.leBatchItemId === item.leBatchItemId);
        return <span className="text-sm text-gray-500">{(page - 1) * limit + index + 1}</span>;
      },
    },
    {
      key: "name",
      header: "Full Name",
      render: (item) => (
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100">
            <User className="h-4 w-4 text-violet-600" />
          </div>
          <div className="flex flex-col">
            <span className="font-medium text-gray-900 text-sm">{item.fullName ?? "—"}</span>
            {item.employeeId && (
              <span className="text-xs text-gray-500">{item.employeeId}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "designation",
      header: "Designation",
      render: (item) => (
        <span className="text-sm text-gray-700">{item.designation?.title ?? "—"}</span>
      ),
    },
    {
      key: "nicOrPassport",
      header: "NIC / Passport",
      render: (item) => (
        <span className="text-sm text-gray-700 font-mono">{item.nicOrPassport ?? "—"}</span>
      ),
    },
    {
      key: "nationality",
      header: "Nationality",
      render: (item) => (
        <span className="text-sm text-gray-700">{item.nationality ?? "—"}</span>
      ),
    },
    {
      key: "entryType",
      header: "Entry Type",
      render: (item) => (
        <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 text-xs">
          {item.entryType ?? "—"}
        </Badge>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (item) => (
        <span className="text-sm text-gray-600">{item.contactNumber ?? "—"}</span>
      ),
    },
    ...(isCandidateOnboarding
      ? [
        {
          key: "onboardingStatus",
          header: "Onboarding Status",
          render: (item: BatchItem) => {
            const status = item.onboardingFormStatus;
            if (!status) return <span className="text-sm text-gray-400">—</span>;

            const statusStyles: Record<string, string> = {
              APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
              CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
              REJECTED: "bg-red-50 text-red-700 border-red-200",
              IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
              PENDING: "bg-amber-50 text-amber-700 border-amber-200",
            };

            const style = statusStyles[status] || "bg-gray-50 text-gray-700 border-gray-200";
            const label = status.replace(/_/g, " ");

            return (
              <Badge variant="outline" className={`${style} text-xs font-medium capitalize`}>
                {label.toLowerCase()}
              </Badge>
            );
          },
        },
        {
          key: "pettyCashRemark",
          header: "Petty Cash Remark",
          render: (item: BatchItem) => {
            const remark = item.pettyCashRemarkType || item.pettycashRemark;
            if (!remark) return <span className="text-sm text-gray-400">—</span>;

            const remarkStyles: Record<string, { label: string; cls: string }> = {
              EXCLUDED_BEFORE_GENERATION: {
                label: "Excluded Before Generation",
                cls: "bg-amber-50 text-amber-700 border-amber-200",
              },
              EXCLUDED_BEFORE_ISSUANCE: {
                label: "Excluded Before Issuance",
                cls: "bg-orange-50 text-orange-700 border-orange-200",
              },
              PENDING_SETTLEMENT_RETURN: {
                label: "Pending Settlement Return",
                cls: "bg-rose-50 text-rose-700 border-rose-200",
              },
              REOPENED_BEFORE_GENERATION: {
                label: "Reopened Before Generation",
                cls: "bg-sky-50 text-sky-700 border-sky-200",
              },
              REOPENED_BEFORE_ISSUANCE: {
                label: "Reopened Before Issuance",
                cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
              },
            };

            const info = remarkStyles[remark];
            const label = info?.label || remark.replace(/_/g, " ");
            const cls = info?.cls || "bg-gray-100 text-gray-700 border-gray-200";

            return (
              <Badge variant="outline" className={`${cls} text-xs font-medium`}>
                {label}
              </Badge>
            );
          },
        },
      ]
      : []),
    ...(bothSigned
      ? [
        {
          key: "poeaDoc",
          header: "POEA Doc",
          render: (item: BatchItem) =>
            item.poeaApprovedDocUploaded ? (
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs gap-1">
                <FileCheck className="h-3 w-3" />
                Uploaded
              </Badge>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  openUploadDialog(item.id, item.fullName);
                }}
                className="h-8 gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload
              </Button>
            ),
        },
      ]
      : []),
  ];

  const dependantColumns: Array<{ key: string; header: string; width?: string; render: (item: DependantItem) => React.ReactNode }> = [
    {
      key: "slNo",
      header: "SL No",
      width: "60px",
      render: (item) => {
        const index = dependants.findIndex((d) => d.id === item.id);
        return <span className="text-sm text-gray-500">{(page - 1) * limit + index + 1}</span>;
      },
    },
    {
      key: "dependant",
      header: "Dependant",
      render: (item) => (
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-100">
            <User className="h-4 w-4 text-purple-600" />
          </div>
          <div className="flex flex-col">
            <span className="font-medium text-gray-900 text-sm">{item.passportFullName}</span>
            <span className="text-xs text-gray-500 font-mono">{item.passportNumber}</span>
          </div>
        </div>
      ),
    },
    {
      key: "relation",
      header: "Relation",
      render: (item) => (
        <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-xs capitalize">
          {item.relationWithCandidate?.toLowerCase() ?? "—"}
        </Badge>
      ),
    },
    {
      key: "nationality",
      header: "Nationality",
      render: (item) => <span className="text-sm text-gray-700">{item.passportNationality || "—"}</span>,
    },
    {
      key: "gender",
      header: "Gender",
      render: (item) => <span className="text-sm text-gray-700">{item.gender ?? "—"}</span>,
    },
    {
      key: "employee",
      header: "Employee",
      render: (item) => (
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100">
            <User className="h-4 w-4 text-violet-600" />
          </div>
          <div className="flex flex-col">
            <span className="font-medium text-gray-900 text-sm">{item.employee.fullName}</span>
            <span className="text-xs text-gray-500">{item.employee.employeeId}</span>
          </div>
        </div>
      ),
    },
    {
      key: "empDesignation",
      header: "Employee Designation",
      render: (item) => <span className="text-sm text-gray-700">{item.employee.designation?.title ?? "—"}</span>,
    },
    {
      key: "empPassport",
      header: "Employee NIC/Passport",
      render: (item) => <span className="text-sm text-gray-700 font-mono">{item.employee.nicOrPassport ?? "—"}</span>,
    },
  ];

  const listEmpty = isDependant ? dependants.length === 0 : items.length === 0;

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()} className="h-9 gap-1.5 text-gray-600">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-100">
          <ClipboardList className="h-5 w-5 text-violet-600" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            {batchNo ? `Batch ${batchNo}` : isDependant ? "Batch Dependants" : "Batch Candidates"}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isDependant
              ? "Dependants of employees in this LE batch"
              : candidateScope === "POEA_ONLY"
                ? "POEA candidates in this LE batch"
                : "LE candidates in this batch"}
          </p>
        </div>
      </div>

      <Card className="overflow-hidden border border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Users className="h-4 w-4 text-violet-500" />
              <span>{totalCount} {isDependant ? "dependant" : "candidate"}{totalCount !== 1 ? "s" : ""}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Input
                  placeholder={isDependant ? "Search name..." : "Search name, ID, NIC..."}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="h-9 w-56 border-slate-200 text-sm"
                />
                <Button size="sm" variant="outline" onClick={handleSearch} className="h-9 px-3 border-slate-200">
                  <Search className="h-3.5 w-3.5" />
                </Button>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => fetchCandidates()}
                disabled={loading}
                className="h-9 border-slate-200 gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-violet-500" />
            </div>
          ) : listEmpty ? (
            <div className="p-12 flex flex-col items-center justify-center text-center">
              <Users className="h-12 w-12 text-slate-300 mb-3" />
              <p className="text-sm font-medium text-gray-700">
                {isDependant ? "No dependants found." : "No candidates found."}
              </p>
            </div>
          ) : isDependant ? (
            <>
              <ReusableTable
                data={dependants}
                columns={dependantColumns}
                emptyMessage="No dependants found."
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
          ) : (
            <>
              <ReusableTable
                data={items}
                columns={columns}
                emptyMessage="No candidates found."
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

      {/* Upload POEA Approved Doc Dialog */}
      <Dialog open={!!uploadDialog} onOpenChange={(open) => { if (!open) setUploadDialog(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCheck className="h-5 w-5 text-violet-600" />
              Upload POEA Approved Document
            </DialogTitle>
            <DialogDescription>
              Candidate: <span className="font-medium">{uploadDialog?.fullName}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-sm font-medium">Document <span className="text-red-500">*</span></Label>
              {docFile ? (
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="text-sm text-gray-700 truncate">{docFile.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-gray-400 hover:text-red-500"
                    onClick={() => { setDocFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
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
                  <p className="text-sm text-gray-500">Click to upload approved POEA document</p>
                  <p className="text-xs text-gray-400 mt-1">PDF, PNG, JPG</p>
                </div>
              )}
              <Input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Clearance Issue Date</Label>
              <Input
                type="date"
                value={clearanceDate}
                onChange={(e) => setClearanceDate(e.target.value)}
                className="h-9 border-slate-200 text-sm"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadDialog(null)} disabled={uploading}>
              Cancel
            </Button>
            <Button
              onClick={handleUpload}
              disabled={uploading || !docFile}
              className="bg-violet-600 hover:bg-violet-700 text-white gap-2"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? "Uploading…" : "Upload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
