"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import {
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ClipboardList,
  Lock,
  Users,
  Loader2,
  Send,
  ArrowRight,
  MoreHorizontal,
  ShieldCheck,
  Briefcase,
  Eye,
  FileSignature,
  FileText,
  Download,
  Wallet,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";
import ReusableTable from "../ui/ReusableTable";
import PaginationComponent from "../ui/PaginationComponent";
import BatchLimitDialogButton from "../ui/BatchLimitDialogButton";
import {
  getLeBatches,
  generatePcecBatch,
  generateJobOrderLetter,
  generateVisaGuaranteeLetter,
  generateLeReapplyVisaProcessContract,
  generateLeReapplyRecommendationLetter,
  generateLePettyCash,
  downloadLeBatch,
} from "@/api/visa-head";

export type LEBatchStatus = "OPEN" | "CLOSED";

export type LEBatchType = "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
export type LEBatchPurpose = "ONBOARDING" | "RESTAMPING" | "LE_REAPPLY";

export interface LEBatch {
  id: string;
  batchNo: string;
  batchDate: string;
  status: LEBatchStatus;
  batchType?: LEBatchType | null;
  purpose?: LEBatchPurpose | null;
  candidateScope?: "ALL_NON_POEA" | "POEA_ONLY" | null;
  jobOrderKey?: string | null;
  visaGuaranteeLetterKey?: string | null;
  hasVisaProcessContracts?: boolean;
  hasRecommendationLetters?: boolean;
  pettyCashId?: string | null;
  _count?: { items: number };
  division?: { id: string; companyName: string; productCode: string } | null;
  subDivision?: { id: string; lobCode: string; lobName: string } | null;
}

const BATCH_PAGE_SIZE = 10;
const BATCH_PAGE_OPTIONS = [5, 10, 25, 50];

export default function LEWorkorderPage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  const router = useRouter();
  const basePath = useVisaBasePath();

  const [leBatches, setLeBatches] = useState<LEBatch[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [generatingPcecId, setGeneratingPcecId] = useState<string | null>(null);
  const [generatingJobOrderId, setGeneratingJobOrderId] = useState<string | null>(null);
  const [generatingVisaGuaranteeId, setGeneratingVisaGuaranteeId] = useState<string | null>(null);
  const [generatingContractId, setGeneratingContractId] = useState<string | null>(null);
  const [generatingRecommendationId, setGeneratingRecommendationId] = useState<string | null>(null);
  const [generatingPettyCashId, setGeneratingPettyCashId] = useState<string | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [downloadingBatchId, setDownloadingBatchId] = useState<string | null>(null);
  const [pcecConfirmBatch, setPcecConfirmBatch] = useState<LEBatch | null>(null);
  const [pettyCashConfirmBatch, setPettyCashConfirmBatch] = useState<LEBatch | null>(null);

  const [batchPage, setBatchPage] = useState(1);
  const [batchLimit, setBatchLimit] = useState(BATCH_PAGE_SIZE);
  const [batchStatusFilter, setBatchStatusFilter] = useState<"all" | "OPEN" | "CLOSED">("all");
  const [batchTypeFilter, setBatchTypeFilter] = useState<"all" | "CANDIDATE" | "EMPLOYEE" | "DEPENDANT">("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | "ALL_NON_POEA" | "POEA_ONLY">("all");
  const [purposeFilter, setPurposeFilter] = useState<"all" | "ONBOARDING" | "RESTAMPING" | "LE_REAPPLY">("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [batchesTotalCount, setBatchesTotalCount] = useState(0);
  const [batchesTotalPages, setBatchesTotalPages] = useState(1);

  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter({ leWorkorder: "LE Workorder" });

  const fetchLeBatches = useCallback(async () => {
    setLoadingBatches(true);
    try {
      const res = await getLeBatches({
        ...statsCardParams,
        page: batchPage,
        limit: batchLimit,
        status: batchStatusFilter,
        batchType: batchTypeFilter !== "all" ? batchTypeFilter : undefined,
        candidateScope: scopeFilter !== "all" ? scopeFilter : undefined,
        purpose: purposeFilter !== "all" ? purposeFilter : undefined,
        search: search || undefined,
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: LEBatch[] }).data
          : null;
      const list = raw ?? [];
      setLeBatches(Array.isArray(list) ? list : []);
      const pagination = (res as { pagination?: { totalCount: number; totalPages: number } })
        ?.pagination;
      if (pagination) {
        setBatchesTotalCount(pagination.totalCount);
        setBatchesTotalPages(pagination.totalPages);
      }
    } catch (err) {
      console.error("Failed to fetch LE batches:", err);
      toast.error("Failed to load LE batches");
      setLeBatches([]);
    } finally {
      setLoadingBatches(false);
    }
  }, [batchPage, batchLimit, batchStatusFilter, batchTypeFilter, scopeFilter, purposeFilter, search, statsCardParams]);

  useEffect(() => {
    fetchLeBatches();
  }, [fetchLeBatches]);

  useEffect(() => {
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => {
      setSearch(searchInput);
      setBatchPage(1);
    }, 400);
    return () => { if (searchDebounce.current) clearTimeout(searchDebounce.current); };
  }, [searchInput]);

  const handleGeneratePcec = async (batch: LEBatch) => {
    setGeneratingPcecId(batch.id);
    try {
      const res = await generatePcecBatch(batch.id);
      const ok =
        res &&
        typeof res === "object" &&
        (res as { success?: boolean }).success;
      if (ok) {
        toast.success("PCEC batch generated");
        await fetchLeBatches();
      } else {
        toast.error(
          (res as { message?: string })?.message || "Failed to generate PCEC"
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate PCEC batch"
      );
    } finally {
      setGeneratingPcecId(null);
    }
  };

  const handleGeneratePettyCash = async (batch: LEBatch) => {
    setGeneratingPettyCashId(batch.id);
    try {
      const res = await generateLePettyCash(batch.id);
      const ok =
        res &&
        typeof res === "object" &&
        (res as { success?: boolean }).success;
      if (ok) {
        toast.success("Petty cash generated");
        await fetchLeBatches();
      } else {
        toast.error(
          (res as { message?: string })?.message || "Failed to generate petty cash"
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate petty cash"
      );
    } finally {
      setGeneratingPettyCashId(null);
    }
  };

  const handleGenerateVisaGuarantee = async (batch: LEBatch) => {
    setGeneratingVisaGuaranteeId(batch.id);
    try {
      const res = await generateVisaGuaranteeLetter(batch.id);
      const ok = res && typeof res === "object" && (res as { success?: boolean }).success;
      if (ok) {
        toast.success("Visa Guarantee letter generated");
        await fetchLeBatches();
      } else {
        toast.error((res as { message?: string })?.message || "Failed to generate Visa Guarantee letter");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate Visa Guarantee letter");
    } finally {
      setGeneratingVisaGuaranteeId(null);
      setOpenActionMenuId(null);
    }
  };

  const handleGenerateContract = async (batch: LEBatch) => {
    setGeneratingContractId(batch.id);
    try {
      const res = await generateLeReapplyVisaProcessContract(batch.id);
      const ok = res && typeof res === "object" && (res as { success?: boolean }).success;
      if (ok) {
        toast.success("Visa Process Contracts generated");
        await fetchLeBatches();
      } else {
        toast.error((res as { message?: string })?.message || "Failed to generate Visa Process Contracts");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate Visa Process Contracts");
    } finally {
      setGeneratingContractId(null);
      setOpenActionMenuId(null);
    }
  };

  const handleGenerateRecommendation = async (batch: LEBatch) => {
    setGeneratingRecommendationId(batch.id);
    try {
      const res = await generateLeReapplyRecommendationLetter(batch.id);
      const ok = res && typeof res === "object" && (res as { success?: boolean }).success;
      if (ok) {
        toast.success("Recommendation Letters generated");
        await fetchLeBatches();
      } else {
        toast.error((res as { message?: string })?.message || "Failed to generate Recommendation Letters");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate Recommendation Letters");
    } finally {
      setGeneratingRecommendationId(null);
      setOpenActionMenuId(null);
    }
  };

  const handleDownload = async (batch: LEBatch) => {
    setDownloadingBatchId(batch.id);
    try {
      const blob = await downloadLeBatch(batch.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `le-batch-${batch.batchNo.replace(/\//g, "_")}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download batch documents");
    } finally {
      setDownloadingBatchId(null);
    }
  };

  const handleGenerateJobOrder = async (batch: LEBatch) => {
    setGeneratingJobOrderId(batch.id);
    try {
      const res = await generateJobOrderLetter(batch.id);
      const ok = res && typeof res === "object" && (res as { success?: boolean }).success;
      if (ok) {
        toast.success("Job Order letter generated");
        await fetchLeBatches();
      } else {
        toast.error((res as { message?: string })?.message || "Failed to generate Job Order letter");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate Job Order letter");
    } finally {
      setGeneratingJobOrderId(null);
      setOpenActionMenuId(null);
    }
  };

  const batchColumns: Array<{
    key: string;
    header: string;
    width?: string;
    render: (item: LEBatch) => React.ReactNode;
  }> = [
    {
      key: "slNo",
      header: "SL No",
      width: "minmax(60px, 0.4fr)",
      render: (_item: LEBatch) => {
        const index = leBatches?.indexOf(_item) ?? 0;
        return <span className="text-sm text-gray-500">{index + 1}</span>;
      },
    },
    {
      key: "batchNo",
      header: "Batch No",
      width: "1.15fr",
      render: (item: LEBatch) => (
        <div className="flex w-full min-w-0 items-center gap-2">
          <ClipboardList className="h-4 w-4 shrink-0 text-violet-500" />
          <span className="block min-w-0 flex-1 truncate font-medium text-gray-900">
            {item.batchNo}
          </span>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      width: "1.25fr",
      render: (item: LEBatch) => (
        <div className="flex w-full min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-gray-900">{item.division?.companyName ?? "—"}</span>
          {item.division?.productCode && (
            <span className="truncate text-xs text-gray-500">{item.division.productCode}</span>
          )}
        </div>
      ),
    },
    {
      key: "subDivision",
      header: "Sub Division",
      width: "1fr",
      render: (item: LEBatch) => (
        <div className="flex w-full min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-gray-900">{item.subDivision?.lobName ?? "—"}</span>
          {item.subDivision?.lobCode && (
            <span className="truncate text-xs text-gray-500">{item.subDivision.lobCode}</span>
          )}
        </div>
      ),
    },
    {
      key: "candidateCount",
      header: "Candidates",
      width: "minmax(100px, 0.7fr)",
      render: (item: LEBatch) => (
        <div className="flex items-center gap-1.5 text-sm text-gray-700">
          <Users className="h-4 w-4 text-gray-400" />
          {item._count?.items ?? 0}
        </div>
      ),
    },
    {
      key: "candidateScope",
      header: "Scope",
      width: "minmax(120px, 0.85fr)",
      render: (item: LEBatch) =>
        item.candidateScope === "POEA_ONLY" ? (
          <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 font-medium text-xs">
            POEA Only
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-medium text-xs">
            Non-POEA
          </Badge>
        ),
    },
    {
      key: "batchType",
      header: "Type",
      width: "minmax(110px, 0.8fr)",
      render: (item: LEBatch) =>
        item.batchType === "EMPLOYEE" ? (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 font-medium text-xs">
            Employee
          </Badge>
        ) : item.batchType === "DEPENDANT" ? (
          <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 font-medium text-xs">
            Dependant
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 font-medium text-xs">
            Candidate
          </Badge>
        ),
    },
    {
      key: "purpose",
      header: "Purpose",
      width: "minmax(130px, 0.9fr)",
      render: (item: LEBatch) => {
        if (item.purpose === "RESTAMPING") {
          return (
            <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 font-medium text-xs">
              Restamping
            </Badge>
          );
        }
        if (item.purpose === "LE_REAPPLY") {
          return (
            <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200 font-medium text-xs">
              LE Reapply
            </Badge>
          );
        }
        return (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-medium text-xs">
            Onboarding
          </Badge>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "minmax(110px, 0.8fr)",
      render: (item: LEBatch) => (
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
      key: "action",
      header: "Action",
      width: "minmax(110px, 0.8fr)",
      render: (item: LEBatch) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              const scopeParam = item.candidateScope ? `&candidateScope=${item.candidateScope}` : "";
              const typeParam = item.batchType ? `&batchType=${item.batchType}` : "";
              const purposeParam = item.purpose ? `&purpose=${item.purpose}` : "";
              router.push(
                `${basePath}/le-workorder/view/${item.id}?batchNo=${encodeURIComponent(item.batchNo)}${scopeParam}${typeParam}${purposeParam}`
              );
            }}
            className="gap-1.5 text-xs h-8 px-3 border-slate-200 text-gray-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" />
            View
          </Button>

          <DropdownMenu
            open={openActionMenuId === item.id}
            onOpenChange={(open) => {
              const isLoading =
                generatingPcecId === item.id ||
                generatingVisaGuaranteeId === item.id ||
                generatingJobOrderId === item.id ||
                generatingContractId === item.id ||
                generatingRecommendationId === item.id ||
                generatingPettyCashId === item.id ||
                downloadingBatchId === item.id;
              if (!open && isLoading) return;
              setOpenActionMenuId(open ? item.id : null);
            }}
          >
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
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setDownloadingBatchId(item.id);
                  handleDownload(item);
                }}
                disabled={downloadingBatchId === item.id}
                className="gap-2 cursor-pointer"
              >
                {downloadingBatchId === item.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 text-slate-500" />
                )}
                Download Documents
              </DropdownMenuItem>

              {!readOnly && item.status === "OPEN" && (
                <>
                  <DropdownMenuSeparator />
                  {(item.purpose !== "LE_REAPPLY" || (item.hasVisaProcessContracts && item.hasRecommendationLetters)) && (
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setPcecConfirmBatch(item);
                      }}
                      disabled={generatingPcecId === item.id}
                      className="gap-2 cursor-pointer"
                    >
                      {generatingPcecId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4 text-violet-500" />
                      )}
                      Generate PCEC Batch
                    </DropdownMenuItem>
                  )}
                  {item.purpose === "LE_REAPPLY" && (
                    <>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          handleGenerateContract(item);
                        }}
                        disabled={!!item.hasVisaProcessContracts || generatingContractId === item.id}
                        className="gap-2 cursor-pointer"
                      >
                        {generatingContractId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileSignature className="h-4 w-4 text-blue-500" />
                        )}
                        {item.hasVisaProcessContracts ? "Contracts Generated" : "Generate Visa Process Contract"}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          handleGenerateRecommendation(item);
                        }}
                        disabled={!!item.hasRecommendationLetters || generatingRecommendationId === item.id}
                        className="gap-2 cursor-pointer"
                      >
                        {generatingRecommendationId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileText className="h-4 w-4 text-emerald-500" />
                        )}
                        {item.hasRecommendationLetters ? "Letters Generated" : "Generate Recommendation Letter"}
                      </DropdownMenuItem>
                    </>
                  )}
                  {item.candidateScope === "POEA_ONLY" && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          handleGenerateVisaGuarantee(item);
                        }}
                        disabled={!!item.visaGuaranteeLetterKey || generatingVisaGuaranteeId === item.id}
                        className="gap-2 cursor-pointer"
                      >
                        {generatingVisaGuaranteeId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-4 w-4 text-blue-500" />
                        )}
                        {item.visaGuaranteeLetterKey ? "Visa Guarantee Generated" : "Generate Visa Guarantee Letter"}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          handleGenerateJobOrder(item);
                        }}
                        disabled={!!item.jobOrderKey || generatingJobOrderId === item.id}
                        className="gap-2 cursor-pointer"
                      >
                        {generatingJobOrderId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Briefcase className="h-4 w-4 text-amber-500" />
                        )}
                        {item.jobOrderKey ? "Job Order Generated" : "Generate Job Order Letter"}
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}

              {!readOnly && item.status === "CLOSED" && !item.pettyCashId && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setPettyCashConfirmBatch(item);
                    }}
                    disabled={generatingPettyCashId === item.id}
                    className="gap-2 cursor-pointer"
                  >
                    {generatingPettyCashId === item.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Wallet className="h-4 w-4 text-emerald-500" />
                    )}
                    Generate Petty Cash
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {statsCardOn && (
        <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
      )}
      {/* Workflow hint */}
      <div className="rounded-xl border border-violet-100 bg-gradient-to-r from-violet-50/80 to-slate-50/80 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
          <span className="font-medium text-violet-700">LE workflow:</span>
          <span>Add candidates to work order</span>
          <ArrowRight className="h-4 w-4 text-violet-300" />
          <span>Create batch</span>
          <ArrowRight className="h-4 w-4 text-violet-300" />
          <span>Generate PCEC batch</span>
        </div>
      </div>

      <Card className="overflow-hidden border border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-100">
                <ClipboardList className="h-4 w-4 text-violet-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">LE Batches</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  All LE batches. Open batches can generate PCEC; closed batches are view-only.
                </p>
              </div>
            </div>
            {!readOnly && <BatchLimitDialogButton />}
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Search batch no..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="h-9 w-48 border-slate-200 bg-white text-sm"
            />
            <Select value={batchStatusFilter} onValueChange={(v) => { setBatchStatusFilter(v as typeof batchStatusFilter); setBatchPage(1); }}>
              <SelectTrigger className="h-9 w-36 border-slate-200 bg-white text-sm">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="OPEN">Open</SelectItem>
                <SelectItem value="CLOSED">Closed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={batchTypeFilter} onValueChange={(v) => { setBatchTypeFilter(v as typeof batchTypeFilter); setBatchPage(1); }}>
              <SelectTrigger className="h-9 w-36 border-slate-200 bg-white text-sm">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="CANDIDATE">Candidate</SelectItem>
                <SelectItem value="EMPLOYEE">Employee</SelectItem>
                <SelectItem value="DEPENDANT">Dependant</SelectItem>
              </SelectContent>
            </Select>
            <Select value={scopeFilter} onValueChange={(v) => { setScopeFilter(v as typeof scopeFilter); setBatchPage(1); }}>
              <SelectTrigger className="h-9 w-36 border-slate-200 bg-white text-sm">
                <SelectValue placeholder="All scopes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All scopes</SelectItem>
                <SelectItem value="ALL_NON_POEA">Non-POEA</SelectItem>
                <SelectItem value="POEA_ONLY">POEA Only</SelectItem>
              </SelectContent>
            </Select>
            <Select value={purposeFilter} onValueChange={(v) => { setPurposeFilter(v as typeof purposeFilter); setBatchPage(1); }}>
              <SelectTrigger className="h-9 w-36 border-slate-200 bg-white text-sm">
                <SelectValue placeholder="All purposes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All purposes</SelectItem>
                <SelectItem value="ONBOARDING">Onboarding</SelectItem>
                <SelectItem value="RESTAMPING">Restamping</SelectItem>
                <SelectItem value="LE_REAPPLY">LE Reapply</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadingBatches ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-violet-500" />
            </div>
          ) : leBatches.length === 0 ? (
            <div className="p-12 flex flex-col items-center justify-center text-center">
              <ClipboardList className="h-12 w-12 text-slate-300 mb-3" />
              <p className="text-sm font-medium text-gray-700">No batches found.</p>
              <p className="text-xs text-gray-500 mt-1">
                Create batches from the division workflow first.
              </p>
            </div>
          ) : (
            <>
              {batchStatusFilter === "all" &&
                leBatches.every((b) => b.status === "CLOSED") && (
                  <div className="px-6 py-3 bg-amber-50 border-b border-amber-100 text-sm text-amber-800">
                    There are no open batches. All batches are closed.
                  </div>
                )}
              <ReusableTable
                data={leBatches}
                columns={batchColumns}
                emptyMessage="No batches found."
                loading={false}
                hoverEffect
                striped
                rowClassName="border-b border-slate-100 last:border-0"
                headerClassName="bg-slate-50/80"
              />
              {batchesTotalPages > 0 && (
                <PaginationComponent
                  currentPage={batchPage}
                  totalPages={batchesTotalPages}
                  itemsPerPage={batchLimit}
                  totalItems={batchesTotalCount}
                  onPageChange={setBatchPage}
                  onItemsPerPageChange={(n) => {
                    setBatchLimit(n);
                    setBatchPage(1);
                  }}
                  itemsPerPageOptions={BATCH_PAGE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!pcecConfirmBatch} onOpenChange={(open) => { if (!open) setPcecConfirmBatch(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate PCEC Batch</DialogTitle>
            <DialogDescription>
              This will generate a PCEC batch for{" "}
              <span className="font-medium text-gray-900">{pcecConfirmBatch?.batchNo}</span> and close the LE batch. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-200 text-gray-700 hover:bg-slate-50"
              onClick={() => setPcecConfirmBatch(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={!!generatingPcecId}
              className="bg-violet-600 hover:bg-violet-700 text-white"
              onClick={async () => {
                if (!pcecConfirmBatch) return;
                const batch = pcecConfirmBatch;
                setPcecConfirmBatch(null);
                await handleGeneratePcec(batch);
              }}
            >
              {generatingPcecId ? (
                <><Loader2 className="h-4 w-4 animate-spin mr-2" />Generating...</>
              ) : (
                "Confirm"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pettyCashConfirmBatch} onOpenChange={(open) => { if (!open) setPettyCashConfirmBatch(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Petty Cash</DialogTitle>
            <DialogDescription>
              This will generate petty cash for LE batch{" "}
              <span className="font-medium text-gray-900">{pettyCashConfirmBatch?.batchNo}</span>, converted to LKR using the latest forex rate and checked against the available ledger balance. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-slate-200 text-gray-700 hover:bg-slate-50"
              onClick={() => setPettyCashConfirmBatch(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={!!generatingPettyCashId}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={async () => {
                if (!pettyCashConfirmBatch) return;
                const batch = pettyCashConfirmBatch;
                setPettyCashConfirmBatch(null);
                await handleGeneratePettyCash(batch);
              }}
            >
              {generatingPettyCashId ? (
                <><Loader2 className="h-4 w-4 animate-spin mr-2" />Generating...</>
              ) : (
                "Confirm"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
