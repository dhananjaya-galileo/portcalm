"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ClipboardList,
  Users,
  Lock,
  Loader2,
  DownloadCloud,
  ShieldCheck,
  Briefcase,
  MoreHorizontal,
  CheckCircle2,
  Clock,
  RefreshCw,
  Eye,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "@/components/modules/visa/shared/ui/ReusableTable";
import PaginationComponent from "@/components/modules/visa/shared/ui/PaginationComponent";
import { getPoeaLeBatches, getDocumentDownloadBlob } from "@/api/visa-head";

type BatchStatus = "OPEN" | "CLOSED";

interface PoaLeBatch {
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

export default function PoeaLeBatchPage() {
  const router = useRouter();
  const [batches, setBatches] = useState<PoaLeBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | "OPEN" | "CLOSED">("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPoeaLeBatches({ page, limit, status: statusFilter });
      const data = res && typeof res === "object" && "data" in res
        ? (res as { data?: PoaLeBatch[] }).data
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

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const handleDownload = async (
    fileKey: string,
    docType: "jobOrder" | "visaGuarantee",
    batchNo: string,
  ) => {
    const id = `${fileKey}-${docType}`;
    setDownloadingId(id);
    try {
      const blob = await getDocumentDownloadBlob(fileKey);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const ext = fileKey.split(".").pop() ?? "pdf";
      const label = docType === "visaGuarantee" ? "Visa_Guarantee" : "Job_Order";
      a.href = url;
      a.download = `${label}_${batchNo}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingId(null);
    }
  };

  const columns: Array<{
    key: string;
    header: string;
    width?: string;
    render: (item: PoaLeBatch) => React.ReactNode;
  }> = [
      {
        key: "slNo",
        header: "SL No",
        width: "minmax(60px, 0.4fr)",
        render: (item) => {
          const index = batches.indexOf(item);
          return (
            <span className="text-sm text-gray-500">{(page - 1) * limit + index + 1}</span>
          );
        },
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
        width: "minmax(160px, 1.4fr)",
        render: (item) => (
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
        key: "documents",
        header: "Documents",
        width: "minmax(200px, 1.6fr)",
        render: (item) => (
          <div className="flex flex-col gap-1.5">
            <Badge
              variant="outline"
              className={
                item.isVisaGuaranteeSigned
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-xs"
                  : item.visaGuaranteeLetterKey
                    ? "bg-amber-50 text-amber-700 border-amber-200 text-xs"
                    : "bg-slate-50 text-slate-500 border-slate-200 text-xs"
              }
            >
              {item.isVisaGuaranteeSigned ? (
                <CheckCircle2 className="h-3 w-3 mr-1" />
              ) : item.visaGuaranteeLetterKey ? (
                <Clock className="h-3 w-3 mr-1" />
              ) : (
                <ShieldCheck className="h-3 w-3 mr-1" />
              )}
              {item.isVisaGuaranteeSigned
                ? "Guarantee Signed"
                : item.visaGuaranteeLetterKey
                  ? "Guarantee Pending"
                  : "No Guarantee"}
            </Badge>
            <Badge
              variant="outline"
              className={
                item.isJobOrderSigned
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-xs"
                  : item.jobOrderKey
                    ? "bg-amber-50 text-amber-700 border-amber-200 text-xs"
                    : "bg-slate-50 text-slate-500 border-slate-200 text-xs"
              }
            >
              {item.isJobOrderSigned ? (
                <CheckCircle2 className="h-3 w-3 mr-1" />
              ) : item.jobOrderKey ? (
                <Clock className="h-3 w-3 mr-1" />
              ) : (
                <Briefcase className="h-3 w-3 mr-1" />
              )}
              {item.isJobOrderSigned
                ? "Job Order Signed"
                : item.jobOrderKey
                  ? "Job Order Pending"
                  : "No Job Order"}
            </Badge>
          </div>
        ),
      },
      {
        key: "status",
        header: "Status",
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
        width: "minmax(100px, 0.6fr)",
        render: (item) => {
          const hasAnySigned = !!(item.isVisaGuaranteeSigned || item.isJobOrderSigned);
          if (!hasAnySigned) {
            return <span className="text-sm text-gray-400">No signed docs</span>;
          }
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => e.stopPropagation()}
                  className="h-8 w-8 p-0 border-slate-200"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {item.isVisaGuaranteeSigned && (
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownload(item.visaGuaranteeLetterKey!, "visaGuarantee", item.batchNo);
                    }}
                    disabled={downloadingId === `${item.visaGuaranteeLetterKey}-visaGuarantee`}
                    className="gap-2 cursor-pointer"
                  >
                    {downloadingId === `${item.visaGuaranteeLetterKey}-visaGuarantee` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-blue-500" />
                    )}
                    Download Visa Guarantee
                  </DropdownMenuItem>
                )}
                {item.isJobOrderSigned && (
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownload(item.jobOrderKey!, "jobOrder", item.batchNo);
                    }}
                    disabled={downloadingId === `${item.jobOrderKey}-jobOrder`}
                    className="gap-2 cursor-pointer"
                  >
                    {downloadingId === `${item.jobOrderKey}-jobOrder` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Briefcase className="h-4 w-4 text-amber-500" />
                    )}
                    Download Job Order
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
      {
        key: "view",
        header: "",
        width: "minmax(90px, 0.5fr)",
        render: (item) => (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              router.push(
                `/visa/poea/le-batch/${item.id}?batchNo=${encodeURIComponent(item.batchNo)}&bothSigned=${item.isVisaGuaranteeSigned && item.isJobOrderSigned ? "1" : "0"}`
              );
            }}
            className="h-8 gap-1.5 border-slate-200 text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            View
          </Button>
        ),
      },
    ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">POEA Batches</h1>
        <p className="text-gray-600 mt-2 text-sm">
          LE batches containing POEA candidates. Download visa guarantee and job order letters.
        </p>
      </div>

      <Card className="overflow-hidden border border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <DownloadCloud className="h-4 w-4 text-violet-500" />
              <span>{totalCount} batch{totalCount !== 1 ? "es" : ""} found</span>
            </div>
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
              onValueChange={(v) => {
                setStatusFilter(v as "all" | "OPEN" | "CLOSED");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-40 h-9 border-slate-200 bg-white text-sm">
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
              <p className="text-xs text-gray-500 mt-1">
                POEA batches are created automatically when POEA candidates are approved.
              </p>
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
                  onItemsPerPageChange={(n) => {
                    setLimit(n);
                    setPage(1);
                  }}
                  itemsPerPageOptions={PAGE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
