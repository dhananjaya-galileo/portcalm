"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import Link from "next/link";
import {
  FileText,
  Loader2,
  Plus,
  Send,
  FileUp,
  Upload,
  X,
  ClipboardList,
  User,
  FileDown,
  ArrowRight,
  BookOpen,
  Search,
  Eye,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";
import BatchLimitDialogButton from "../ui/BatchLimitDialogButton";
import ReusableTable from "../ui/ReusableTable";
import PaginationComponent from "../ui/PaginationComponent";
import {
  getPcecBatches,
  getDieRequestBatches,
  createDieRequestBatch,
  generateDieRequestLetter,
  getDocumentDownloadBlob,
  closeDieBatch,
} from "@/api/visa-head";
import { formatDate, formatDateTime } from "@/utils/date-format";
import { downloadDieRequestBatch } from "@/api/executives";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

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
  batchType?: "CANDIDATE" | "EMPLOYEE" | string | null;
  status?: string;
  leBatchId: string;
  createdAt?: string | null;
  [key: string]: unknown;
}

export interface DieRequestBatch {
  id: string;
  pcecRefNo: string;
  batchType?: "CANDIDATE" | "EMPLOYEE" | string | null;
  coverLetterIssueDate?: string | null;
  status?: string;
  requestLetterKey?: string | null;
  documentKeys?: string[] | null;
  createdAt?: string | null;
  candidateCount?: number;
  candidates?: Array<{
    id: string;
    candidate?: {
      fullName?: string;
      employeeId?: string;
      nicOrPassport?: string;
    };
    employee?: {
      fullName?: string;
      employeeId?: string;
      nicOrPassport?: string;
    };
  }>;
}

export interface PcecCandidate {
  id: string;
  employeeId?: string | null;
  fullName?: string | null;
  nicOrPassport?: string | null;
  designation?: { title?: string } | null;
  hasCoverLetter?: boolean;
  onboardingFormStatus?: string | null;
}

export default function DiePage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  const basePath = useVisaBasePath();
  const [activeTab, setActiveTab] = useState<"pcec" | "die">("die");
  const [pcecBatches, setPcecBatches] = useState<PcecBatch[]>([]);
  const [dieBatches, setDieBatches] = useState<DieRequestBatch[]>([]);
  const [loadingPcec, setLoadingPcec] = useState(true);
  const [loadingDie, setLoadingDie] = useState(true);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [pcecRefNo, setPcecRefNo] = useState("");
  const [coverLetterIssueDate, setCoverLetterIssueDate] = useState("");
  const [coverLetterFile, setCoverLetterFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [batchType, setBatchType] = useState<"CANDIDATE" | "EMPLOYEE" | "DEPENDANT">("CANDIDATE");
  const [creating, setCreating] = useState(false);
  const [generatingBatchId, setGeneratingBatchId] = useState<string | null>(
    null,
  );
  const [downloadingBatchId, setDownloadingBatchId] = useState<string | null>(
    null,
  );
  const [closingBatchId, setClosingBatchId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // PCEC Reference tab: filter & pagination (backend-driven)
  const [pcecSearch, setPcecSearch] = useState("");
  const [pcecSearchDebounced, setPcecSearchDebounced] = useState("");
  const [pcecStatusFilter, setPcecStatusFilter] = useState("all");
  const [pcecPage, setPcecPage] = useState(1);
  const [pcecLimit, setPcecLimit] = useState(10);
  const [pcecTotalPages, setPcecTotalPages] = useState(1);
  const [pcecTotalItems, setPcecTotalItems] = useState(0);

  // DIE Request Batches tab: filter & pagination (backend-driven)
  const [dieSearch, setDieSearch] = useState("");
  const [dieSearchDebounced, setDieSearchDebounced] = useState("");
  const [dieStatusFilter, setDieStatusFilter] = useState("all");
  const [dieBatchTypeFilter, setDieBatchTypeFilter] = useState("all");
  const [diePage, setDiePage] = useState(1);
  const [dieLimit, setDieLimit] = useState(10);
  const [dieTotalPages, setDieTotalPages] = useState(1);
  const [dieTotalItems, setDieTotalItems] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setPcecSearchDebounced(pcecSearch), 400);
    return () => clearTimeout(t);
  }, [pcecSearch]);

  useEffect(() => {
    const t = setTimeout(() => setDieSearchDebounced(dieSearch), 400);
    return () => clearTimeout(t);
  }, [dieSearch]);

  const fetchPcecBatches = useCallback(async () => {
    setLoadingPcec(true);
    try {
      const res = await getPcecBatches({
        page: pcecPage,
        limit: pcecLimit,
        search: pcecSearchDebounced,
        status: pcecStatusFilter as "all" | "OPEN" | "APPROVED",
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: PcecBatch[] }).data
          : null;
      const pagination =
        res && typeof res === "object" && "pagination" in res
          ? (res as { pagination?: { totalPages?: number; totalCount?: number } })
              .pagination
          : null;
      setPcecBatches(Array.isArray(raw) ? raw : []);
      setPcecTotalPages(pagination?.totalPages || 1);
      setPcecTotalItems(pagination?.totalCount || 0);
    } catch (err) {
      console.error("Failed to fetch PCEC batches:", err);
      toast.error("Failed to load PCEC batches");
      setPcecBatches([]);
    } finally {
      setLoadingPcec(false);
    }
  }, [pcecPage, pcecLimit, pcecSearchDebounced, pcecStatusFilter]);

  const fetchDieBatches = useCallback(async () => {
    setLoadingDie(true);
    try {
      const res = await getDieRequestBatches({
        page: diePage,
        limit: dieLimit,
        search: dieSearchDebounced,
        status: dieStatusFilter as "all" | "OPEN" | "CLOSED",
        batchType:
          dieBatchTypeFilter === "all"
            ? undefined
            : (dieBatchTypeFilter as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT"),
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: DieRequestBatch[] }).data
          : null;
      const pagination =
        res && typeof res === "object" && "pagination" in res
          ? (res as { pagination?: { totalPages?: number; totalCount?: number } })
              .pagination
          : null;
      setDieBatches(Array.isArray(raw) ? raw : []);
      setDieTotalPages(pagination?.totalPages || 1);
      setDieTotalItems(pagination?.totalCount || 0);
    } catch (err) {
      console.error("Failed to fetch DIE batches:", err);
      toast.error("Failed to load DIE request batches");
      setDieBatches([]);
    } finally {
      setLoadingDie(false);
    }
  }, [diePage, dieLimit, dieSearchDebounced, dieStatusFilter, dieBatchTypeFilter]);

  useEffect(() => {
    fetchPcecBatches();
  }, [fetchPcecBatches]);

  useEffect(() => {
    fetchDieBatches();
  }, [fetchDieBatches]);

  const handleGenerateRequestLetter = async (batchId: string) => {
    setGeneratingBatchId(batchId);
    try {
      const res = await generateDieRequestLetter(batchId);
      if (res?.success) {
        toast.success("Request letter generated successfully");
        await fetchDieBatches();
      } else {
        toast.error(res?.message || "Failed to generate request letter");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to generate request letter",
      );
    } finally {
      setGeneratingBatchId(null);
    }
  };

  const handleCloseBatch = async (batch: DieRequestBatch) => {
    setClosingBatchId(batch.id);
    try {
      const res = await closeDieBatch(batch.id);
      if ((res as { success?: boolean })?.success) {
        toast.success("Batch closed");
        await fetchDieBatches();
      } else {
        toast.error((res as { message?: string })?.message || "Failed to close batch");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to close batch");
    } finally {
      setClosingBatchId(null);
    }
  };

  const handleDownload = async (batch: DieRequestBatch) => {
    if (!batch.documentKeys?.length) {
      toast.error("Request letter not yet generated for this batch");
      return;
    }
    setDownloadingBatchId(batch.id);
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
      setDownloadingBatchId(null);
    }
  };

  const openCreateModal = () => {
    setPcecRefNo("");
    setCoverLetterIssueDate("");
    setCoverLetterFile(null);
    setFileName("");
    setBatchType("CANDIDATE");
    fileInputRef.current && (fileInputRef.current.value = "");
    setCreateModalOpen(true);
  };

  const closeCreateModal = () => {
    setCreateModalOpen(false);
    setPcecRefNo("");
    setCoverLetterIssueDate("");
    setCoverLetterFile(null);
    setFileName("");
    setBatchType("CANDIDATE");
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Only allow PDF files
      const validTypes = [
        "application/pdf",
        "application/x-pdf",
        "application/acrobat",
        "applications/vnd.pdf",
        "text/pdf",
        "text/x-pdf"
      ];

      // Check by MIME type and file extension as fallback
      const isValidPDF = validTypes.includes(file.type) ||
        file.name.toLowerCase().endsWith('.pdf');

      if (!isValidPDF) {
        toast.error("Please upload only PDF files");
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        toast.error("File size must be less than 10MB");
        return;
      }

      setCoverLetterFile(file);
      setFileName(file.name);
    }
  };

  const handleRemoveFile = () => {
    setCoverLetterFile(null);
    setFileName("");
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const handleCreateDieBatch = async () => {
    if (!pcecRefNo?.trim()) {
      toast.error("PCEC reference number is required");
      return;
    }
    if (!coverLetterIssueDate) {
      toast.error("Cover letter issue date is required");
      return;
    }
    if (!coverLetterFile) {
      toast.error("Cover letter file is required");
      return;
    }
    setCreating(true);
    try {
      const res = await createDieRequestBatch(
        pcecRefNo.trim(),
        coverLetterIssueDate || undefined,
        coverLetterFile,
        batchType,
      );
      const success =
        res && "data" in res && res.status >= 200 && res.status < 300;
      if (success) {
        toast.success("DIE request batch created successfully");
        closeCreateModal();
        await fetchDieBatches();
        setActiveTab("die");
      } else {
        const msg =
          (res as { statusText?: string })?.statusText ||
          "Failed to create DIE request batch";
        toast.error(msg);
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to create DIE request batch",
      );
    } finally {
      setCreating(false);
    }
  };

  const pcecColumns = [
    {
      key: "requestNo",
      header: "Request No",
      align: "left" as const,
      render: (item: PcecBatch) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
            <BookOpen className="h-4 w-4 text-slate-600" />
          </div>
          <span className="font-medium text-gray-900">{item.requestNo}</span>
        </div>
      ),
    },
    {
      key: "count",
      header: "Count",
      align: "center" as const,
      render: (item: PcecBatch) => (
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-700">
          {(item as { _count?: { items: number } })._count?.items ?? 0}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "center" as const,
      render: (item: PcecBatch) => (
        <Badge
          variant="outline"
          className={
            item.status === "OPEN"
              ? "rounded-full bg-amber-50 text-amber-700 border-amber-200"
              : "rounded-full bg-slate-50 text-slate-600 border-slate-200"
          }
        >
          {item.status ?? "—"}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      align: "center" as const,
      render: (item: PcecBatch) => (
        <span className="text-sm text-gray-500 tabular-nums">
          {formatDateTime(item.createdAt)}
        </span>
      ),
    },
  ];

  const dieColumns = [
    {
      key: "pcecRefNo",
      header: "PCEC Ref No",
      align: "left" as const,
      width: "minmax(180px, 2fr)",
      render: (item: DieRequestBatch) => (
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100">
            <ClipboardList className="h-4 w-4 text-indigo-600" />
          </div>
          <span
            className="block min-w-0 truncate font-medium text-gray-900"
            title={item.pcecRefNo}
          >
            {item.pcecRefNo}
          </span>
        </div>
      ),
    },
    {
      key: "coverLetterIssueDate",
      header: "Cover Letter Date",
      align: "center" as const,
      width: "minmax(150px, 1.2fr)",
      render: (item: DieRequestBatch) => (
        <span className="text-sm text-gray-600 tabular-nums">
          {item.coverLetterIssueDate
            ? formatDate(item.coverLetterIssueDate)
            : "—"}
        </span>
      ),
    },
    {
      key: "batchType",
      header: "Batch Type",
      width: "minmax(110px, 0.9fr)",
      render: (item: DieRequestBatch) => {
        const bt = item.batchType ?? "CANDIDATE";
        const badgeClass =
          bt === "EMPLOYEE"
            ? "rounded-full bg-amber-50 text-amber-700 border-amber-200 text-xs font-medium"
            : bt === "DEPENDANT"
            ? "rounded-full bg-purple-50 text-purple-700 border-purple-200 text-xs font-medium"
            : "rounded-full bg-indigo-50 text-indigo-700 border-indigo-200 text-xs font-medium";
        const label = bt === "EMPLOYEE" ? "Employee" : bt === "DEPENDANT" ? "Dependant" : "Candidate";
        return <Badge variant="outline" className={badgeClass}>{label}</Badge>;
      },
    },
    {
      key: "candidateCount",
      header: "Count",
      width: "minmax(120px, 0.9fr)",
      render: (item: DieRequestBatch) => {
        const bt = item.batchType ?? "CANDIDATE";
        const count = item.candidates?.length ?? 0;
        const colorClass = bt === "EMPLOYEE" ? "bg-amber-50 text-amber-700" : bt === "DEPENDANT" ? "bg-purple-50 text-purple-700" : "bg-indigo-50 text-indigo-700";
        const label = bt === "EMPLOYEE" ? "employee" : bt === "DEPENDANT" ? "dependant" : "candidate";
        return (
          <div className="flex items-center gap-1.5">
            <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-medium ${colorClass}`}>{count}</span>
            <span className="text-xs text-gray-500">{label}{count !== 1 ? "s" : ""}</span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      align: "center" as const,
      width: "minmax(100px, 0.8fr)",
      render: (item: DieRequestBatch) => (
        <Badge
          variant="outline"
          className={
            item.status === "OPEN"
              ? "rounded-full bg-emerald-50 text-emerald-700 border-emerald-200"
              : "rounded-full bg-slate-50 text-slate-600 border-slate-200"
          }
        >
          {item.status ?? "—"}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      align: "center" as const,
      width: "minmax(140px, 1fr)",
      render: (item: DieRequestBatch) => (
        <span className="text-sm text-gray-500 tabular-nums">
          {formatDate(item.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right" as const,
      width: "minmax(220px, 1.5fr)",
      render: (item: DieRequestBatch) => (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex max-w-full flex-wrap items-center justify-end gap-2"
        >
          {item.status === "OPEN" && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50 hover:border-indigo-300"
              asChild
            >
              <Link
                href={
                  item.requestLetterKey || (item.documentKeys?.length ?? 0) > 0
                    ? `${basePath}/die/view/${item.id}?pcecRefNo=${encodeURIComponent(item.pcecRefNo || "")}&batchType=${item.batchType ?? "CANDIDATE"}&status=${item.status ?? ""}`
                    : `${basePath}/die/upload/${item.id}?pcecRefNo=${encodeURIComponent(item.pcecRefNo || "")}&batchType=${item.batchType ?? "CANDIDATE"}`
                }
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Link>
            </Button>
          )}
          {item.status === "CLOSED" && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-indigo-600  border-indigo-200 hover:bg-indigo-50 hover:border-indigo-300"
              asChild
            >
              <Link
                href={`${basePath}/die/view/${item.id}?pcecRefNo=${encodeURIComponent(item.pcecRefNo || "")}&batchType=${item.batchType ?? "CANDIDATE"}`}
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Link>
            </Button>
          )}
          {(item.candidateCount ?? item.candidates?.length ?? 0) > 0 && (
            <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
              {(item.batchType ?? "CANDIDATE") === "EMPLOYEE" ? (
                <Button
                  variant="default"
                  size="sm"
                  className="gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs h-8 px-3"
                  onClick={() => handleCloseBatch(item)}
                  disabled={closingBatchId === item.id || item.status === "CLOSED"}
                >
                  {closingBatchId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  {item.status === "CLOSED" ? "Closed" : "Close Batch"}
                </Button>
              ) : (
                <>
                  <Button
                    variant="default"
                    size="sm"
                    className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3"
                    onClick={() => handleGenerateRequestLetter(item.id)}
                    disabled={
                      generatingBatchId === item.id ||
                      item.status === "CLOSED" ||
                      !!item.requestLetterKey ||
                      (item.documentKeys?.length ?? 0) > 0
                    }
                  >
                    {generatingBatchId === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    {item.requestLetterKey || (item.documentKeys?.length ?? 0) > 0
                      ? "Generated"
                      : "Generate"}
                  </Button>
                  {(item.documentKeys?.length ?? 0) > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-emerald-600 border-emerald-200 hover:bg-emerald-50 h-8 px-3 text-xs"
                      onClick={() => handleDownload(item)}
                      disabled={downloadingBatchId === item.id}
                    >
                      {downloadingBatchId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileDown className="h-3.5 w-3.5" />
                      )}
                      Download
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Workflow hint */}
      <div className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 to-slate-50/80 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
          <span className="font-medium text-indigo-700">DIE workflow:</span>
          <span>Create batch</span>
          <ArrowRight className="h-4 w-4 text-indigo-300" />
          <span>Upload candidates</span>
          <ArrowRight className="h-4 w-4 text-indigo-300" />
          <span>Generate request letter</span>
          <ArrowRight className="h-4 w-4 text-indigo-300" />
          <span className="text-indigo-600">Senior Manager approves</span>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "pcec" | "die")}
      >
        <TabsList className="h-11 bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
          <TabsTrigger
            value="pcec"
            className="rounded-lg px-5 cursor-pointer data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <BookOpen className="h-4 w-4 mr-2" />
            PCEC Reference
          </TabsTrigger>
          <TabsTrigger
            value="die"
            className="rounded-lg px-5 cursor-pointer data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Send className="h-4 w-4 mr-2" />
            DIE Request Batches
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pcec" className="mt-5">
          <Card className="overflow-hidden border border-slate-200 shadow-sm rounded-xl">
            <CardHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-200">
                  <BookOpen className="h-4 w-4 text-slate-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    PCEC Batches (Reference)
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Use these when creating DIE batches. Match the PCEC Request
                    No for each DIE batch.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {/* Filter bar - always visible */}
              <div className="flex flex-col sm:flex-row gap-4 p-4 border-b border-slate-100 bg-white">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    type="search"
                    placeholder="Search by request no or type..."
                    value={pcecSearch}
                    onChange={(e) => {
                      setPcecSearch(e.target.value);
                      setPcecPage(1);
                    }}
                    className="pl-9 rounded-lg border-slate-200"
                  />
                </div>
                <Select
                  value={pcecStatusFilter}
                  onValueChange={(v) => {
                    setPcecStatusFilter(v);
                    setPcecPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[140px] rounded-lg border-slate-200">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="OPEN">OPEN</SelectItem>
                    <SelectItem value="APPROVED">APPROVED</SelectItem>
                  </SelectContent>
                </Select>
                {(pcecSearch || pcecStatusFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPcecSearch("");
                      setPcecStatusFilter("all");
                      setPcecPage(1);
                    }}
                    className="shrink-0 text-slate-600 hover:text-slate-900"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Clear
                  </Button>
                )}
              </div>

              {/* Data area - loading only here */}
              {loadingPcec ? (
                <div className="p-12 flex items-center justify-center min-h-[200px]">
                  <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
                </div>
              ) : (
                <>
                  <ReusableTable
                    data={pcecBatches}
                    columns={pcecColumns}
                    emptyMessage={
                      pcecSearch || pcecStatusFilter !== "all"
                        ? "No matches for your filters."
                        : "No PCEC batches yet."
                    }
                    loading={false}
                    hoverEffect
                    striped
                    horizontalScroll
                    rowClassName="border-b border-slate-100 last:border-0"
                    headerClassName="bg-slate-50/80"
                  />

                  <div className="border-t border-slate-100">
                    <PaginationComponent
                      currentPage={pcecPage}
                      totalPages={pcecTotalPages}
                      itemsPerPage={pcecLimit}
                      totalItems={pcecTotalItems}
                      onPageChange={setPcecPage}
                      onItemsPerPageChange={(limit) => {
                        setPcecLimit(limit);
                        setPcecPage(1);
                      }}
                      itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                      showItemsPerPage={true}
                      showInfo={true}
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="die" className="mt-5">
          <Card className="overflow-hidden border border-slate-200 shadow-sm rounded-xl">
            <CardHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100">
                    <Send className="h-4 w-4 text-indigo-600" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">
                      DIE Request Batches
                    </h2>
                    <p className="text-sm text-gray-500 mt-0.5">
                      Create batches from PCEC, upload candidates, then generate
                      request letters.
                    </p>
                  </div>
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <BatchLimitDialogButton />
                    <Button
                      onClick={openCreateModal}
                      disabled={creating}
                      className="gap-2 bg-indigo-600 cursor-pointer hover:bg-indigo-700 shrink-0 rounded-lg h-10 px-5"
                    >
                      {creating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4 text-white" />
                      )}
                      <span className="text-white">Create DIE Batch</span>
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {/* Filter bar - always visible */}
              <div className="flex flex-col sm:flex-row gap-4 p-4 border-b border-slate-100 bg-white">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    type="search"
                    placeholder="Search by PCEC reference no..."
                    value={dieSearch}
                    onChange={(e) => {
                      setDieSearch(e.target.value);
                      setDiePage(1);
                    }}
                    className="pl-9 rounded-lg border-slate-200"
                  />
                </div>
                <Select
                  value={dieStatusFilter}
                  onValueChange={(v) => {
                    setDieStatusFilter(v);
                    setDiePage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[160px] rounded-lg border-slate-200">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="OPEN">OPEN</SelectItem>
                    <SelectItem value="CLOSED">CLOSED</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={dieBatchTypeFilter}
                  onValueChange={(v) => {
                    setDieBatchTypeFilter(v);
                    setDiePage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[160px] rounded-lg border-slate-200">
                    <SelectValue placeholder="All Batch Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Batch Types</SelectItem>
                    <SelectItem value="CANDIDATE">Candidate</SelectItem>
                    <SelectItem value="EMPLOYEE">Employee</SelectItem>
                    <SelectItem value="DEPENDANT">Dependant</SelectItem>
                  </SelectContent>
                </Select>
                {(dieSearch ||
                  dieStatusFilter !== "all" ||
                  dieBatchTypeFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDieSearch("");
                      setDieStatusFilter("all");
                      setDieBatchTypeFilter("all");
                      setDiePage(1);
                    }}
                    className="shrink-0 text-slate-600 hover:text-slate-900"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Clear
                  </Button>
                )}
              </div>

              {/* Data area - loading only here */}
              {loadingDie ? (
                <div className="p-12 flex items-center justify-center min-h-[200px]">
                  <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
                </div>
              ) : (
                <>
                  <ReusableTable
                    data={dieBatches}
                    columns={dieColumns}
                    emptyMessage={
                      dieSearch ||
                      dieStatusFilter !== "all" ||
                      dieBatchTypeFilter !== "all"
                        ? "No matches for your filters."
                        : readOnly
                          ? "No DIE request batches yet."
                          : "No DIE request batches yet. Click Create DIE Batch to add one."
                    }
                    loading={false}
                    hoverEffect
                    striped
                    horizontalScroll
                    rowClassName="border-b border-slate-100 last:border-0"
                    headerClassName="bg-slate-50/80"
                  />

                  <div className="border-t border-slate-100">
                    <PaginationComponent
                      currentPage={diePage}
                      totalPages={dieTotalPages}
                      itemsPerPage={dieLimit}
                      totalItems={dieTotalItems}
                      onPageChange={setDiePage}
                      onItemsPerPageChange={(limit) => {
                        setDieLimit(limit);
                        setDiePage(1);
                      }}
                      itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                      showItemsPerPage
                      showInfo
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create DIE Request Batch Modal */}
      <Dialog
        open={createModalOpen}
        onOpenChange={(open) => !open && closeCreateModal()}
      >
        <DialogContent
          className="sm:max-w-lg bg-white rounded-2xl shadow-xl"
          onPointerDownOutside={(e) => {
            if (creating) e.preventDefault();
          }}
        >
          <DialogHeader className="space-y-3">
            <DialogTitle className="text-center sm:text-left text-xl">
              Create DIE Request Batch
            </DialogTitle>
            <DialogDescription className="text-center sm:text-left">
              Reference a PCEC batch, add cover letter issue date, and upload
              the cover letter file.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-4">
            <div className="space-y-2">
              <Label htmlFor="pcecRefNo" className="text-sm font-medium">
                PCEC Reference Number <span className="text-red-500">*</span>
              </Label>
              <Input
                id="pcecRefNo"
                value={pcecRefNo}
                onChange={(e) => setPcecRefNo(e.target.value)}
                placeholder="e.g. PCEC/2025/001"
                className="w-full rounded-lg border-slate-200"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="batchType" className="text-sm font-medium">
                Batch Type <span className="text-red-500">*</span>
              </Label>
              <Select
                value={batchType}
                onValueChange={(v) => setBatchType(v as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT")}
              >
                <SelectTrigger id="batchType" className="w-full rounded-lg border-slate-200">
                  <SelectValue placeholder="Select batch type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CANDIDATE">Candidate</SelectItem>
                  <SelectItem value="EMPLOYEE">Employee</SelectItem>
                  <SelectItem value="DEPENDANT">Dependant</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="coverLetterIssueDate"
                className="text-sm font-medium"
              >
                Cover Letter Issue Date <span className="text-red-500">*</span>
              </Label>
              <Input
                id="coverLetterIssueDate"
                type="date"
                value={coverLetterIssueDate}
                onChange={(e) => setCoverLetterIssueDate(e.target.value)}
                className="w-full rounded-lg border-slate-200"
              />
              <p className="text-xs text-slate-500">
                Date of the PCEC approval letter. It is printed on the DIE request letter.
              </p>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="coverLetter"
                className="flex items-center gap-2 text-sm font-medium"
              >
                <FileUp className="h-4 w-4" />
                Cover Letter <span className="text-red-500">*</span>
              </Label>
              {!fileName ? (
                <div className="rounded-xl border-2 border-dashed border-slate-200 p-8 text-center hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors">
                  <input
                    type="file"
                    id="coverLetter"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".pdf,application/pdf"
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-2 rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300"
                  >
                    <Upload className="h-4 w-4" />
                    Choose Cover Letter File
                  </Button>
                  <p className="text-xs text-slate-500 mt-3">
                    PDF files only. Max 5MB.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <FileUp className="h-5 w-5 text-indigo-600" />
                      <div>
                        <p className="text-sm font-medium text-indigo-900">
                          {fileName}
                        </p>
                        <p className="text-xs text-indigo-600">
                          {coverLetterFile &&
                            `${(coverLetterFile.size / 1024).toFixed(1)} KB`}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveFile}
                      className="h-8 w-8 p-0 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-3 pt-2">
            <Button
              variant="outline"
              onClick={closeCreateModal}
              disabled={creating}
              className="flex-1 rounded-lg border-gray-200 cursor-pointer"
            >
              <span className="text-gray-700">Cancel</span>
            </Button>
            <Button
              onClick={handleCreateDieBatch}
              disabled={creating || !pcecRefNo?.trim() || !coverLetterIssueDate || !coverLetterFile}
              className="flex-1 bg-indigo-600 cursor-pointer hover:bg-indigo-700 rounded-lg"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2 text-white" />
                  <span className="text-white">Create Batch</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
