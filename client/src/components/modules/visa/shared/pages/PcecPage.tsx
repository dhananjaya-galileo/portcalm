"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  FileText,
  Loader2,
  Download,
  Search,
  X,
  Eye,
  FilePlus2,
  ChevronDown,
  FileSignature,
  Stamp,
  RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";
import ReusableTable from "../ui/ReusableTable";
import PaginationComponent from "../ui/PaginationComponent";
import {
  getPcecBatches,
  downloadPcecBatch,
  generatePcecBatch,
  generatePcecVisaProcessContract,
  generatePcecRecommendationLetter,
  generatePcecRestampRvApplication,
  type PcecOrgUnitFilterOption,
  type PcecSubdivisionFilterOption,
} from "@/api/visa-head";
import { formatDateTime, formatDate } from "@/utils/date-format";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

function formatOrgUnitDisplay(code: string, name?: string | null) {
  if (!code && !name) return "—";
  if (name && name !== code) return `${code} — ${name}`;
  return code || name || "—";
}

/** Badge colors for PCEC type */
const PCEC_TYPE_BADGE: Record<
  string,
  { bg: string; text: string; border: string }
> = {
  LE: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  LE_DEPENDANT: {
    bg: "bg-violet-50",
    text: "text-violet-700",
    border: "border-violet-200",
  },
  ENTRY_VISA: {
    bg: "bg-teal-50",
    text: "text-teal-700",
    border: "border-teal-200",
  },
};

function getTypeBadgeClass(type: string) {
  const t = (type ?? "").toUpperCase();
  const style = PCEC_TYPE_BADGE[t] ?? {
    bg: "bg-slate-50",
    text: "text-slate-700",
    border: "border-slate-200",
  };
  return `rounded-full text-xs font-medium ${style.bg} ${style.text} border ${style.border}`;
}

export interface PcecBatch {
  id: string;
  requestNo: string;
  type: string;
  batchType?: string | null;
  purpose?: string | null;
  status?: string;
  leBatchId: string;
  createdAt?: string | null;
  documentKeys?: string[];
  hasVisaProcessContracts?: boolean;
  hasVisaProcessContractsApproved?: boolean;
  hasRecommendationLetters?: boolean;
  /** Re-stamping batches: every employee has their new RV application */
  hasRvApplications?: boolean;
  _count?: { items?: number };
  division?: { id: string; companyName: string; productCode: string } | null;
  subDivision?: { lobCode: string; lobName: string } | null;
  leBatch?: {
    division?: { id: string; companyName: string; productCode: string } | null;
  } | null;
  [key: string]: unknown;
}

interface PcecRenewalActionsMenuProps {
  item: PcecBatch;
  generatingId: string | null;
  generatingContractId: string | null;
  generatingRecommendationId: string | null;
  hasRecommendationLetter: boolean;
  hasVisaProcessContract: boolean;
  hasPcecLetter: boolean;
  onGenerate: (item: PcecBatch) => void;
  onGenerateContract: (item: PcecBatch) => void;
  onGenerateRecommendation: (item: PcecBatch) => void;
}

function PcecRenewalActionsMenu({
  item,
  generatingId,
  generatingContractId,
  generatingRecommendationId,
  hasRecommendationLetter,
  hasVisaProcessContract,
  hasPcecLetter,
  onGenerate,
  onGenerateContract,
  onGenerateRecommendation,
}: PcecRenewalActionsMenuProps) {
  const [open, setOpen] = useState(false);

  const isGeneratingThis =
    generatingId === item.id ||
    generatingContractId === item.id ||
    generatingRecommendationId === item.id;
  const isGeneratingPcec = generatingId === item.id;
  const isGeneratingContract = generatingContractId === item.id;
  const isGeneratingRecommendation = generatingRecommendationId === item.id;

  // Bottom-to-top sequential unlock:
  // Step 1 (bottom): Recommendation Letter — always the first step
  const recommendationDisabled = hasRecommendationLetter || isGeneratingThis;
  // Step 2 (middle): Visa Process Contract — unlocks after recommendation done
  const contractDisabled =
    !hasRecommendationLetter || hasVisaProcessContract || isGeneratingThis;
  // Step 3 (top): PCEC Req Letter — unlocks after contract done
  const pcecDisabled =
    !hasVisaProcessContract || hasPcecLetter || isGeneratingThis;

  if (hasRecommendationLetter && hasVisaProcessContract && hasPcecLetter)
    return null;

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(val) => {
        if (!val && isGeneratingThis) return;
        setOpen(val);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 text-xs h-8 px-3 border-blue-200 text-blue-700 hover:bg-blue-50"
        >
          {isGeneratingThis ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FilePlus2 className="h-3.5 w-3.5" />
          )}
          Actions
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {/* Top — unlocks last */}
        <DropdownMenuItem
          onSelect={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onGenerate(item);
          }}
          disabled={pcecDisabled}
          className="gap-2 text-xs cursor-pointer"
        >
          {isGeneratingPcec ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
          ) : (
            <FilePlus2 className="h-3.5 w-3.5 text-blue-600" />
          )}
          Generate PCEC Req Letter
        </DropdownMenuItem>
        {/* Middle — unlocks second */}
        <DropdownMenuItem
          onSelect={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onGenerateContract(item);
          }}
          disabled={contractDisabled}
          className="gap-2 text-xs cursor-pointer"
        >
          {isGeneratingContract ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
          ) : (
            <FileSignature className="h-3.5 w-3.5 text-violet-600" />
          )}
          Generate Visa Process Contract
        </DropdownMenuItem>
        {/* Bottom — unlocks first */}
        <DropdownMenuItem
          onSelect={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onGenerateRecommendation(item);
          }}
          disabled={recommendationDisabled}
          className="gap-2 text-xs cursor-pointer"
        >
          {isGeneratingRecommendation ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
          ) : (
            <Stamp className="h-3.5 w-3.5 text-teal-600" />
          )}
          Generate Recommendation Letter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function PcecPage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  const router = useRouter();
  const basePath = useVisaBasePath();
  const [pcecBatches, setPcecBatches] = useState<PcecBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [generatingContractId, setGeneratingContractId] = useState<
    string | null
  >(null);
  const [generatingRecommendationId, setGeneratingRecommendationId] = useState<
    string | null
  >(null);
  const [recommendationGeneratedIds, setRecommendationGeneratedIds] = useState<
    Set<string>
  >(new Set());
  const [generatingRvApplicationId, setGeneratingRvApplicationId] = useState<
    string | null
  >(null);
  const [rvApplicationGeneratedIds, setRvApplicationGeneratedIds] = useState<
    Set<string>
  >(new Set());
  const [contractGeneratedIds, setContractGeneratedIds] = useState<Set<string>>(
    new Set(),
  );
  const [pcecLetterGeneratedIds, setPcecLetterGeneratedIds] = useState<
    Set<string>
  >(new Set());

  // Filter & pagination (API-driven)
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "OPEN" | "APPROVED">(
    "all",
  );
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [subDivisionFilter, setSubDivisionFilter] = useState("all");
  const [divisionOptions, setDivisionOptions] = useState<
    PcecOrgUnitFilterOption[]
  >([]);
  const [subdivisionOptions, setSubdivisionOptions] = useState<
    PcecSubdivisionFilterOption[]
  >([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const fetchPcecBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPcecBatches({
        page,
        limit,
        search: search.trim() || undefined,
        status: statusFilter,
        divisionCode: divisionFilter,
        subDivisionCode: subDivisionFilter,
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: PcecBatch[] }).data
          : null;
      const list = raw ?? [];
      setPcecBatches(Array.isArray(list) ? list : []);
      const filterOpts = (
        res as {
          filterOptions?: {
            divisions?: PcecOrgUnitFilterOption[];
            subdivisionOptions?: PcecSubdivisionFilterOption[];
          };
        }
      )?.filterOptions;
      if (filterOpts?.divisions?.length) {
        setDivisionOptions(filterOpts.divisions);
      }
      if (filterOpts?.subdivisionOptions?.length) {
        setSubdivisionOptions(filterOpts.subdivisionOptions);
      }
      const pagination = (
        res as { pagination?: { totalCount: number; totalPages: number } }
      )?.pagination;
      if (pagination) {
        setTotalCount(pagination.totalCount);
        setTotalPages(pagination.totalPages);
      }
    } catch (err) {
      console.error("Failed to fetch PCEC batches:", err);
      toast.error("Failed to load PCEC batches");
      setPcecBatches([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, divisionFilter, subDivisionFilter]);

  const visibleSubdivisionOptions = useMemo(() => {
    if (divisionFilter === "all") return subdivisionOptions;
    return subdivisionOptions.filter((s) => s.divisionCode === divisionFilter);
  }, [subdivisionOptions, divisionFilter]);

  useEffect(() => {
    if (subDivisionFilter === "all") return;
    const visibleCodes = new Set(visibleSubdivisionOptions.map((s) => s.code));
    if (!visibleCodes.has(subDivisionFilter)) {
      setSubDivisionFilter("all");
    }
  }, [divisionFilter, visibleSubdivisionOptions, subDivisionFilter]);

  useEffect(() => {
    fetchPcecBatches();
  }, [fetchPcecBatches]);

  useEffect(() => {
    if (page > totalPages && totalPages >= 1) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const handleDownload = async (batch: PcecBatch) => {
    setDownloadingId(batch.id);
    try {
      const blob = await downloadPcecBatch(batch.id);
      if (!blob || blob.size === 0) {
        toast.error("No documents available to download");
        return;
      }
      const fileName = `pcec-batch-${(batch.requestNo || batch.id).replace(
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

  const handleGenerate = async (batch: PcecBatch) => {
    setGeneratingId(batch.id);
    try {
      const bt = batch.batchType ?? "CANDIDATE";
      const res = bt === "EMPLOYEE" || bt === "DEPENDANT"
        ? await generatePcecBatch(undefined, batch.id, batch.purpose ?? undefined)
        : await generatePcecBatch(batch.leBatchId);
      if ((res as { success?: boolean })?.success) {
        toast.success("Documents generated successfully");
        setPcecLetterGeneratedIds((prev) => new Set([...prev, batch.id]));
        await fetchPcecBatches();
      } else {
        toast.error("Failed to generate documents");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate documents",
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const handleGenerateVisaProcessContract = async (batch: PcecBatch) => {
    setGeneratingContractId(batch.id);
    try {
      const res = await generatePcecVisaProcessContract(batch.id);
      if ((res as { success?: boolean })?.success) {
        toast.success("Visa process contract generated successfully");
        setContractGeneratedIds((prev) => new Set([...prev, batch.id]));
        await fetchPcecBatches();
      } else {
        toast.error("Failed to generate visa process contract");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to generate visa process contract",
      );
    } finally {
      setGeneratingContractId(null);
    }
  };

  const handleGenerateRvApplication = async (batch: PcecBatch) => {
    setGeneratingRvApplicationId(batch.id);
    try {
      const res = await generatePcecRestampRvApplication(batch.id);
      if (res?.success) {
        toast.success("RV application generated successfully");
        setRvApplicationGeneratedIds((prev) => new Set([...prev, batch.id]));
      } else {
        toast.error("Failed to generate RV application");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate RV application",
      );
    } finally {
      setGeneratingRvApplicationId(null);
    }
  };

  const handleGenerateRecommendationLetter = async (batch: PcecBatch) => {
    setGeneratingRecommendationId(batch.id);
    try {
      const res = await generatePcecRecommendationLetter(batch.id);
      if ((res as { success?: boolean })?.success) {
        toast.success("Recommendation letter generated successfully");
        setRecommendationGeneratedIds((prev) => new Set([...prev, batch.id]));
      } else {
        toast.error("Failed to generate recommendation letter");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to generate recommendation letter",
      );
    } finally {
      setGeneratingRecommendationId(null);
    }
  };

  const pcecColumns = [
    {
      key: "slNo",
      header: "SL No",
      align: "center" as const,
      width: "60px",
      render: (item: PcecBatch) => (
        <span className="text-sm text-gray-500 tabular-nums">
          {pcecBatches.indexOf(item) + 1}
        </span>
      ),
    },
    {
      key: "requestNo",
      header: "Request No",
      width: "minmax(240px, 2fr)",
      cellClassName: "overflow-visible",
      headerClassName: "shrink-0",
      render: (item: PcecBatch) => (
        <div className="flex min-w-[220px] items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
          <span
            className="font-medium text-gray-900 whitespace-nowrap"
            title={item.requestNo}
          >
            {item.requestNo}
          </span>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      width: "minmax(130px, 1.5fr)",
      render: (item: PcecBatch) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium text-gray-900">
            {item.division?.companyName ?? "—"}
          </span>
          {item.division?.productCode && (
            <span className="text-xs text-gray-500">
              {item.division.productCode}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "subDivision",
      header: "Sub Division",
      width: "minmax(120px, 1.2fr)",
      render: (item: PcecBatch) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium text-gray-900">
            {item.subDivision?.lobName ?? "—"}
          </span>
          {item.subDivision?.lobCode && (
            <span className="text-xs text-gray-500">
              {item.subDivision.lobCode}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "batchType",
      header: "Batch Type",
      width: "110px",
      render: (item: PcecBatch) => {
        const bt = item.batchType ?? "CANDIDATE";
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
        return (
          <Badge
            variant="outline"
            className={`rounded-full text-xs font-medium border ${styles[bt] ?? styles.CANDIDATE}`}
          >
            {labels[bt] ?? bt}
          </Badge>
        );
      },
    },
    {
      key: "purpose",
      header: "Purpose",
      width: "120px",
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
      width: "70px",
      render: (item: PcecBatch) => (
        <span className="text-sm font-medium text-gray-700">
          {item._count?.items ?? 0}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "100px",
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
      width: "110px",
      render: (item: PcecBatch) => (
        <span className="text-sm text-gray-600">
          {formatDate(item.createdAt)}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      width: "300px",
      render: (item: PcecBatch) => {
        const hasDocuments = (item.documentKeys?.length ?? 0) > 0;
        const isEmployee = (item.batchType ?? "CANDIDATE") === "EMPLOYEE";
        const isRestamping = item.purpose === "RESTAMPING";
        const isRenewal = item.purpose === "RENEWAL";
        const hasRecommendationLetter =
          !!item.hasRecommendationLetters ||
          recommendationGeneratedIds.has(item.id);
        const hasVisaProcessContract =
          !!item.hasVisaProcessContracts || contractGeneratedIds.has(item.id);
        const hasPcecLetter =
          (item.documentKeys?.length ?? 0) > 0 ||
          pcecLetterGeneratedIds.has(item.id);
        const hasRvApplication =
          !!item.hasRvApplications || rvApplicationGeneratedIds.has(item.id);
        const isAnyGenerating =
          generatingId === item.id ||
          generatingContractId === item.id ||
          generatingRecommendationId === item.id ||
          generatingRvApplicationId === item.id;

        return (
          <div className="flex items-center gap-1.5 flex-nowrap">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                router.push(
                  `${basePath}/pcec/${item.id}?name=${encodeURIComponent(item.requestNo ?? "")}`,
                )
              }
              className="gap-1.5 text-xs h-8 px-3 border-slate-200 text-gray-700 hover:bg-slate-50"
            >
              <Eye className="h-3.5 w-3.5" />
              View
            </Button>

            {hasDocuments && (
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
            )}

            {isEmployee && isRenewal ? (
              <PcecRenewalActionsMenu
                item={item}
                generatingId={generatingId}
                generatingContractId={generatingContractId}
                generatingRecommendationId={generatingRecommendationId}
                hasRecommendationLetter={hasRecommendationLetter}
                hasVisaProcessContract={hasVisaProcessContract}
                hasPcecLetter={hasPcecLetter}
                onGenerate={handleGenerate}
                onGenerateContract={handleGenerateVisaProcessContract}
                onGenerateRecommendation={handleGenerateRecommendationLetter}
              />
            ) : isEmployee &&
              !(hasDocuments && isRestamping && hasRvApplication) &&
              !(
                hasPcecLetter &&
                (isRestamping ? hasRvApplication : hasVisaProcessContract) &&
                hasRecommendationLetter
              ) ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isAnyGenerating}
                    className="gap-1.5 text-xs h-8 px-3 border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    {isAnyGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FilePlus2 className="h-3.5 w-3.5" />
                    )}
                    Actions
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      handleGenerate(item);
                    }}
                    disabled={
                      generatingId === item.id ||
                      hasPcecLetter ||
                      (isRestamping && !hasRecommendationLetter)
                    }
                    className="gap-2 text-xs cursor-pointer"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-blue-600" />
                    Generate PCEC Req Letter
                  </DropdownMenuItem>
                  {!isRestamping && (
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        handleGenerateVisaProcessContract(item);
                      }}
                      disabled={
                        generatingContractId === item.id ||
                        hasVisaProcessContract
                      }
                      className="gap-2 text-xs cursor-pointer"
                    >
                      <FileSignature className="h-3.5 w-3.5 text-violet-600" />
                      Generate Visa Process Contract
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      handleGenerateRecommendationLetter(item);
                    }}
                    disabled={
                      generatingRecommendationId === item.id ||
                      hasRecommendationLetter
                    }
                    className="gap-2 text-xs cursor-pointer"
                  >
                    <Stamp className="h-3.5 w-3.5 text-teal-600" />
                    Generate Recommendation Letter
                  </DropdownMenuItem>
                  {isRestamping && (
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        handleGenerateRvApplication(item);
                      }}
                      disabled={
                        generatingRvApplicationId === item.id ||
                        hasRvApplication
                      }
                      className="gap-2 text-xs cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-indigo-600" />
                      Generate RV Application
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              !hasDocuments && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleGenerate(item);
                  }}
                  disabled={generatingId === item.id}
                  className="gap-1.5 text-xs h-8 px-3 border-blue-200 text-blue-700 hover:bg-blue-50"
                >
                  {generatingId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FilePlus2 className="h-3.5 w-3.5" />
                  )}
                  Generate
                </Button>
              )
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-emerald-50/50">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-emerald-600" />
                <h2 className="text-lg font-semibold text-gray-900">
                  PCEC Batches
                </h2>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                PCEC request batches generated from LE batches.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => fetchPcecBatches()}
              disabled={loading}
              className="shrink-0 gap-2 text-gray-600 hover:text-gray-900"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {/* Filter bar - always visible */}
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
              value={divisionFilter}
              onValueChange={(v) => {
                setDivisionFilter(v);
                setSubDivisionFilter("all");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-52 rounded-lg border-gray-200">
                <SelectValue placeholder="All Divisions" />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                <SelectItem value="all">All Divisions</SelectItem>
                {divisionOptions.map((d) => (
                  <SelectItem key={d.code} value={d.code}>
                    {formatOrgUnitDisplay(d.code, d.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={subDivisionFilter}
              onValueChange={(v) => {
                setSubDivisionFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-52 rounded-lg border-gray-200">
                <SelectValue placeholder="All Subdivisions" />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                <SelectItem value="all">All Subdivisions</SelectItem>
                {visibleSubdivisionOptions.map((s) => (
                  <SelectItem key={s.code} value={s.code}>
                    {formatOrgUnitDisplay(s.code, s.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
            {(search ||
              statusFilter !== "all" ||
              divisionFilter !== "all" ||
              subDivisionFilter !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setDivisionFilter("all");
                  setSubDivisionFilter("all");
                  setPage(1);
                }}
                className="shrink-0 text-gray-600 hover:text-gray-900"
              >
                <X className="h-4 w-4 mr-1" />
                Clear
              </Button>
            )}
          </div>

          {/* Data area - loading only here */}
          {loading ? (
            <div className="p-12 flex items-center justify-center min-h-[200px]">
              <Loader2 className="h-10 w-10 animate-spin text-emerald-500" />
            </div>
          ) : (
            <>
              <ReusableTable
                data={pcecBatches}
                columns={pcecColumns}
                emptyMessage="No PCEC batches yet."
                loading={false}
                hoverEffect
                striped
                className="rounded-none border-0 shadow-none"
                rowClassName="border-b border-gray-100 last:border-0"
                headerClassName="bg-gray-50/80"
              />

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
    </div>
  );
}
