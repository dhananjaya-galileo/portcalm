"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileOutput,
  FilePlus,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  User,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import PaginationComponent from "../ui/PaginationComponent";
import {
  getRvBatches,
  getRvBatchEmployees,
  generateRvRequestBatch,
  downloadRvApplications,
  generateRvApplication,
} from "@/api/visa-head";
import { downloadDocumentByKey } from "@/api/executives";
import { downloadBlob } from "@/utils/downloadBlob";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;
const BATCH_PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_BATCH_PAGE_SIZE = 10;

type RvBatch = {
  id: string;
  batchNo: string;
  batchDate?: string | null;
  status?: string | null;
  createdAt?: string | null;
  batchType?: string | null;
  purpose?: string | null;
  _count?: { items: number };
  division?: { productCode?: string; companyName?: string } | null;
  subdivision?: { lobCode?: string; lobName?: string } | null;
  rvApplicationsGenerated?: boolean;
  rvRequestGenerated?: boolean;
};

type ViItem = {
  id: string;
  relationWithCandidate?: string | null;
  passportFullName?: string | null;
  passportNumber?: string | null;
  isPassportCollected?: boolean;
  isPassportHandOvered?: boolean;
  /** Set once this dependant's RV application is generated for the current contract. */
  rvApplicationFileKey?: string | null;
};

type RvCandidate = {
  id: string;
  rvBatchItemId?: string;
  fullName?: string | null;
  email?: string | null;
  employeeId?: string | null;
  employeeNo?: string | null;
  nicOrPassport?: string | null;
  nationality?: string | null;
  designation?: { title?: string } | null;
  amount?: number;
  glCode?: string | null;
  visaImmigration?: ViItem[];
  commencementDate?: string | null;
  contractEndDate?: string | null;
  onboardingFormStatus?: string | null;
  pettyCashRemarkType?: string | null;
  pettycashRemark?: string | null;
  /** Set once the employee's RV application is generated for the current contract. */
  rvApplicationFileKey?: string | null;
  [key: string]: unknown;
};

const onboardingStatusStyles: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
};

const pettyCashRemarkStyles: Record<string, string> = {
  EXCLUDED_BEFORE_GENERATION: "bg-amber-50 text-amber-700 border-amber-200",
  EXCLUDED_BEFORE_ISSUANCE: "bg-orange-50 text-orange-700 border-orange-200",
  PENDING_SETTLEMENT_RETURN: "bg-purple-50 text-purple-700 border-purple-200",
};

function formatDate(val: string | null | undefined) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

/** Mirrors the backend's rvAmount tiering in RvWorkOrderService (based on contract length). */
function computeRvAmountForPeriod(c: RvCandidate): number {
  const start = c.commencementDate;
  const end = c.contractEndDate;
  if (!start || !end) return 200;
  const diffMs = new Date(end).getTime() - new Date(start).getTime();
  if (diffMs <= 0) return 200;
  const diffYears = Math.round(diffMs / (1000 * 60 * 60 * 24 * 365.25));
  if (diffYears >= 3) return 600;
  if (diffYears >= 2) return 400;
  return 200;
}

function formatContractPeriodYears(c: RvCandidate): string {
  const start = c.commencementDate;
  const end = c.contractEndDate;
  if (!start || !end) return "—";
  try {
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    if (e <= s) return "—";
    const months = Math.round((e - s) / (1000 * 60 * 60 * 24 * 30.44));
    if (months <= 0) return "—";
    const years = months / 12;
    if (years >= 1 && years % 1 === 0) return `${years} Year${years > 1 ? "s" : ""}`;
    if (years >= 1) return `${years.toFixed(1)} Years`;
    return `${months} Month${months > 1 ? "s" : ""}`;
  } catch {
    return "—";
  }
}

export default function RvPage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  // Batch list state (server-side)
  const [batches, setBatches] = useState<RvBatch[]>([]);
  const [batchTotalCount, setBatchTotalCount] = useState(0);
  const [batchTotalPages, setBatchTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [batchPage, setBatchPage] = useState(1);
  const [batchLimit, setBatchLimit] = useState(DEFAULT_BATCH_PAGE_SIZE);
  const [batchSearch, setBatchSearch] = useState("");
  const [batchSearchInput, setBatchSearchInput] = useState("");
  const [batchStatusFilter, setBatchStatusFilter] = useState<"all" | "OPEN" | "CLOSED">("all");

  // Candidate detail state (server-side)
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<RvBatch | null>(null);
  const [batchMeta, setBatchMeta] = useState<{ batchType?: string | null; purpose?: string | null }>({});
  const [candidates, setCandidates] = useState<RvCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const currentBatchType = selectedBatch?.batchType ?? batchMeta.batchType;
  const currentPurpose = selectedBatch?.purpose ?? batchMeta.purpose;
  const isEmployeeOnboarding =
    (currentBatchType ?? "").toUpperCase() === "EMPLOYEE" &&
    (currentPurpose ?? "").toUpperCase() === "ONBOARDING";

  // Action state
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [downloadingRvAppId, setDownloadingRvAppId] = useState<string | null>(null);
  // Per-person RV application actions, keyed by employee id or dependant id
  const [generatingPersonId, setGeneratingPersonId] = useState<string | null>(null);
  const [downloadingPersonId, setDownloadingPersonId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Debounce search
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchBatches = useCallback(async (
    p: number,
    l: number,
    search: string,
    status: "all" | "OPEN" | "CLOSED",
  ) => {
    setLoading(true);
    try {
      const res = await getRvBatches({ page: p, limit: l, search: search || undefined, status });
      const body = res as {
        success?: boolean;
        data?: {
          batches: RvBatch[];
          totalCount: number;
          totalPages: number;
          page: number;
          limit: number;
        };
      };
      const data = body?.data;
      if (data && Array.isArray(data.batches)) {
        setBatches(data.batches);
        setBatchTotalCount(data.totalCount ?? 0);
        setBatchTotalPages(data.totalPages ?? 1);
      } else {
        setBatches([]);
        setBatchTotalCount(0);
        setBatchTotalPages(1);
      }
    } catch {
      toast.error("Failed to load RV batches");
      setBatches([]);
      setBatchTotalCount(0);
      setBatchTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBatchCandidates = useCallback(
    async (batchId: string, pageNum: number, pageLimit: number, batchType?: string) => {
      setLoadingCandidates(true);
      try {
        const res = (await getRvBatchEmployees(batchId, pageNum, pageLimit, batchType)) as {
          success?: boolean;
          data?: {
            employees: RvCandidate[];
            totalCount: number;
            totalPages: number;
            batchType?: string;
            purpose?: string;
          };
        };
        const data = res?.data ?? res;
        if (data && typeof data === "object") {
          const d = data as {
            employees?: RvCandidate[];
            totalCount?: number;
            totalPages?: number;
            batchType?: string;
            purpose?: string;
          };
          setCandidates(d.employees ?? []);
          setTotalCount(d.totalCount ?? 0);
          setTotalPages(d.totalPages ?? 1);
          if (d.batchType || d.purpose) {
            setBatchMeta((prev) => ({
              batchType: d.batchType ?? prev.batchType,
              purpose: d.purpose ?? prev.purpose,
            }));
          }
        } else {
          setCandidates([]);
          setTotalCount(0);
          setTotalPages(1);
        }
      } catch {
        toast.error("Failed to load batch candidates");
        setCandidates([]);
        setTotalCount(0);
        setTotalPages(1);
      } finally {
        setLoadingCandidates(false);
      }
    },
    [],
  );

  // Fetch batches whenever server-side params change
  useEffect(() => {
    fetchBatches(batchPage, batchLimit, batchSearch, batchStatusFilter);
  }, [batchPage, batchLimit, batchSearch, batchStatusFilter, fetchBatches]);

  // Fetch candidates when selected batch or page changes
  const selectedBatchType = selectedBatch?.batchType ?? batchMeta.batchType;
  useEffect(() => {
    if (selectedBatchId) {
      fetchBatchCandidates(selectedBatchId, page, limit, selectedBatchType ?? undefined);
    } else {
      setCandidates([]);
      setTotalCount(0);
      setTotalPages(1);
    }
  }, [selectedBatchId, selectedBatchType, page, limit, fetchBatchCandidates]);

  const handleSearchInputChange = (value: string) => {
    setBatchSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setBatchSearch(value);
      setBatchPage(1);
    }, 400);
  };

  const handleStatusChange = (v: "all" | "OPEN" | "CLOSED") => {
    setBatchStatusFilter(v);
    setBatchPage(1);
  };

  const clearBatchFilters = () => {
    setBatchSearchInput("");
    setBatchSearch("");
    setBatchStatusFilter("all");
    setBatchPage(1);
  };

  const activeBatchFiltersCount = [
    batchSearch,
    batchStatusFilter !== "all",
  ].filter(Boolean).length;

  const handleSelectBatch = (batch: RvBatch) => {
    setSelectedBatchId(batch.id);
    setSelectedBatch(batch);
    setBatchMeta({ batchType: batch.batchType, purpose: batch.purpose });
    setPage(1);
  };

  const handleBackToBatches = () => {
    setSelectedBatchId(null);
    setSelectedBatch(null);
    setBatchMeta({});
    setCandidates([]);
    setPage(1);
    // Forms may have been generated inside the batch, which changes its actions.
    fetchBatches(batchPage, batchLimit, batchSearch, batchStatusFilter);
  };

  const refreshCurrentView = useCallback(() => {
    if (selectedBatchId) {
      fetchBatchCandidates(selectedBatchId, page, limit, selectedBatchType ?? undefined);
    } else {
      fetchBatches(batchPage, batchLimit, batchSearch, batchStatusFilter);
    }
  }, [selectedBatchId, page, limit, selectedBatchType, batchPage, batchLimit, batchSearch, batchStatusFilter, fetchBatchCandidates, fetchBatches]);

  const handleGenerateRvRequest = useCallback(
    async (batchId: string) => {
      setGeneratingId(batchId);
      try {
        const res = (await generateRvRequestBatch(batchId)) as {
          success?: boolean;
          data?: unknown;
          message?: string;
        };
        if (res?.success ?? false) {
          toast.success("RV request batch generated successfully");
          refreshCurrentView();
        } else {
          toast.error(res?.message ?? "Failed to generate");
        }
      } catch (error: any) {
        if (error?.response?.data?.message) {
          toast.error(error.response.data.message);
        } else if (error?.message) {
          toast.error(error.message);
        } else {
          toast.error("Failed to generate RV request batch");
        }
      } finally {
        setGeneratingId(null);
      }
    },
    [refreshCurrentView],
  );

  const handleGenerateRvApplication = useCallback(
    async (employeeId: string, dependantId?: string) => {
      if (!selectedBatchId) return;
      setGeneratingPersonId(dependantId ?? employeeId);
      try {
        const res = (await generateRvApplication(selectedBatchId, employeeId, dependantId)) as {
          success?: boolean;
          data?: unknown;
          message?: string;
        };
        if (res?.success ?? false) {
          toast.success("RV application generated successfully");
        } else {
          toast.error(res?.message ?? "Failed to generate RV application");
        }
        fetchBatchCandidates(selectedBatchId, page, limit, selectedBatch?.batchType ?? undefined);
      } catch (error: any) {
        if (error?.response?.data?.message) {
          toast.error(error.response.data.message);
        } else if (error?.message) {
          toast.error(error.message);
        } else {
          toast.error("Failed to generate RV application");
        }
      } finally {
        setGeneratingPersonId(null);
      }
    },
    [selectedBatchId, selectedBatch, page, limit, fetchBatchCandidates],
  );

  const handleDownloadPersonRvApplication = useCallback(
    async (personId: string, fileKey: string, name?: string | null) => {
      setDownloadingPersonId(personId);
      try {
        const fileName = `rv-application-${(name || personId).trim().replace(/[^\w-]+/g, "_")}`;
        const blob = await downloadDocumentByKey(fileKey, fileName);
        downloadBlob(blob, `${fileName}.pdf`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to download RV application");
      } finally {
        setDownloadingPersonId(null);
      }
    },
    [],
  );

  // Generate / Download for one person's RV application
  const renderRvApplicationActions = (
    personId: string,
    fileKey: string | null | undefined,
    name: string | null | undefined,
    onGenerate: () => void,
  ) => {
    const isGeneratingThis = generatingPersonId === personId;
    const isDownloadingThis = downloadingPersonId === personId;
    return (
      <div className="flex items-center justify-end gap-2">
        {!readOnly && (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-slate-200 cursor-pointer"
            // Allowed on closed batches too: the RV request does not depend on these forms
            disabled={!!fileKey || !!generatingPersonId}
            title={fileKey ? "RV application already generated" : undefined}
            onClick={onGenerate}
          >
            {isGeneratingThis ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FilePlus className="h-3.5 w-3.5" />
            )}
            Generate
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 border-slate-200 cursor-pointer"
          disabled={!fileKey || isDownloadingThis}
          title={!fileKey ? "RV application not generated yet" : undefined}
          onClick={() => fileKey && handleDownloadPersonRvApplication(personId, fileKey, name)}
        >
          {isDownloadingThis ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          Download
        </Button>
      </div>
    );
  };

  const renderDependantGroups = () => (
    <div className="divide-y divide-slate-100">
      {candidates.map((c) => {
        const dependents = (c.visaImmigration ?? []).filter(
          (vi) => vi.relationWithCandidate !== "SELF",
        );
        return (
          <div key={c.id} className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-violet-500/10 to-indigo-500/10">
                <User className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <p className="font-medium text-gray-900">
                  {c.fullName ?? "—"}
                  {c.employeeId ? ` (${c.employeeId})` : ""}
                </p>
                <p className="text-xs text-gray-500">{c.nicOrPassport ?? "—"}</p>
              </div>
              <Badge variant="outline" className="text-xs font-medium ml-auto">
                {dependents.length} dependant{dependents.length !== 1 ? "s" : ""}
              </Badge>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead className="font-semibold text-slate-700">Dependant</TableHead>
                    <TableHead className="font-semibold text-slate-700">Relation</TableHead>
                    <TableHead className="font-semibold text-slate-700">Passport No.</TableHead>
                    <TableHead className="font-semibold text-slate-700">Contract Period</TableHead>
                    <TableHead className="font-semibold text-slate-700">Amount</TableHead>
                    <TableHead className="text-right font-semibold text-slate-700">RV Application</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dependents.map((dep) => (
                    <TableRow key={dep.id} className="border-b border-slate-100/80 last:border-0">
                      <TableCell>
                        <p className="font-medium text-gray-900">{dep.passportFullName ?? "—"}</p>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600 capitalize">
                        {dep.relationWithCandidate?.toLowerCase() ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600 font-mono">
                        {dep.passportNumber ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatContractPeriodYears(c)}
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        $ {computeRvAmountForPeriod(c)}
                      </TableCell>
                      <TableCell className="text-right">
                        {renderRvApplicationActions(
                          dep.id,
                          dep.rvApplicationFileKey,
                          dep.passportFullName,
                          () => handleGenerateRvApplication(c.id, dep.id),
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        );
      })}
    </div>
  );

  const handleDownloadRvApplications = useCallback(
    async (batchId: string, batchNo?: string | null) => {
      setDownloadingRvAppId(batchId);
      try {
        const blob = await downloadRvApplications(batchId);
        if (!blob || blob.size === 0) {
          toast.error("No RV application forms available to download");
          return;
        }
        const fileName = `rv-applications-${(batchNo || batchId).replace(/\//g, "_")}.zip`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success("Download started");
      } catch (error: any) {
        if (error?.response?.data?.message) {
          toast.error(error.response.data.message);
        } else if (error?.message) {
          toast.error(error.message);
        } else {
          toast.error("Failed to download RV applications");
        }
      } finally {
        setDownloadingRvAppId(null);
      }
    },
    [],
  );

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
      <div className="border-b border-slate-200 bg-gradient-to-r from-violet-50/80 to-slate-50/80 px-6 py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {selectedBatchId && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBackToBatches}
                className="gap-1.5 -ml-2 shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to batches
              </Button>
            )}
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/20">
              <Building2 className="h-5 w-5 text-violet-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {selectedBatchId
                  ? `RV Batch – ${selectedBatch?.batchNo ?? "Batch"}`
                  : "RV Batches"}
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                {selectedBatchId
                  ? "View Employees in this RV batch."
                  : "Select a batch to view Employees."}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={refreshCurrentView}
            disabled={loading || loadingCandidates}
            className="gap-2 shrink-0 border-slate-200 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading || loadingCandidates ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>

        {!selectedBatchId && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative min-w-0 flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search batch number..."
                value={batchSearchInput}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                className="h-9 pl-9 pr-3 border-slate-200 bg-white"
              />
            </div>
            <Select
              value={batchStatusFilter}
              onValueChange={(v) => handleStatusChange(v as "all" | "OPEN" | "CLOSED")}
            >
              <SelectTrigger className="h-9 w-40 border-slate-200 bg-white">
                <Filter className="h-3.5 w-3.5 text-slate-500 mr-1.5 shrink-0" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="OPEN">Open</SelectItem>
                <SelectItem value="CLOSED">Closed</SelectItem>
              </SelectContent>
            </Select>
            {activeBatchFiltersCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearBatchFilters}
                className="h-9 text-slate-600"
              >
                <X className="h-4 w-4 mr-1" />
                Clear filters ({activeBatchFiltersCount})
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        {loading && !selectedBatchId ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-12 w-12 animate-spin text-violet-500" />
            <p className="text-sm text-gray-500 mt-2">Loading batches...</p>
          </div>
        ) : loadingCandidates && selectedBatchId ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-12 w-12 animate-spin text-violet-500" />
            <p className="text-sm text-gray-500 mt-2">Loading candidates...</p>
          </div>
        ) : !selectedBatchId && batches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            {activeBatchFiltersCount > 0 ? (
              <>
                <Search className="h-16 w-16 text-gray-200 mb-4" />
                <h3 className="text-lg font-semibold text-gray-900">No matching batches</h3>
                <p className="text-sm text-gray-500 mt-2 max-w-md">Try adjusting your search or filters.</p>
                <Button variant="outline" size="sm" onClick={clearBatchFilters} className="mt-4">
                  Clear filters
                </Button>
              </>
            ) : (
              <>
                <Building2 className="h-16 w-16 text-gray-200 mb-4 mx-auto" />
                <h3 className="text-lg font-semibold text-gray-900">No RV batches found</h3>
                <p className="text-sm text-gray-500 mt-2 max-w-md mx-auto">
                  RV batches are created when candidates complete passport handover.
                </p>
              </>
            )}
          </div>
        ) : !selectedBatchId ? (
          <>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="font-semibold text-slate-700 w-12">S.No</TableHead>
                  <TableHead className="font-semibold text-slate-700">Batch No.</TableHead>
                  <TableHead className="font-semibold text-slate-700">Batch Date</TableHead>
                  <TableHead className="font-semibold text-slate-700">Status</TableHead>
                  <TableHead className="font-semibold text-slate-700">Type</TableHead>
                  <TableHead className="font-semibold text-slate-700">Purpose</TableHead>
                  <TableHead className="font-semibold text-slate-700">Employees</TableHead>
                  <TableHead className="font-semibold text-slate-700">Division</TableHead>
                  <TableHead className="font-semibold text-slate-700">Subdivision</TableHead>
                  <TableHead className="text-right font-semibold text-slate-700">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((batch, index) => {
                  const isClosed = batch.status?.toUpperCase() === "CLOSED";
                  const isGenerating = generatingId === batch.id;
                  const rvRequestGenerated = batch.rvRequestGenerated ?? false;
                  return (
                    <TableRow
                      key={batch.id}
                      className="border-b border-slate-100/80 transition-colors hover:bg-slate-50/50"
                    >
                      <TableCell className="text-sm text-slate-500">
                        {(batchPage - 1) * batchLimit + index + 1}
                      </TableCell>
                      <TableCell className="font-medium text-gray-900">
                        {batch.batchNo ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        {formatDate(batch.batchDate as string)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={
                            isClosed
                              ? "bg-slate-100 text-slate-600"
                              : "bg-violet-100 text-violet-700"
                          }
                        >
                          {batch.status ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                          {batch.batchType ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                          {batch.purpose ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        {batch._count?.items ?? 0}
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        <div className="flex flex-col">
                          <span className="font-medium text-gray-900">{batch.division?.companyName ?? "—"}</span>
                          {batch.division?.productCode && (
                            <span className="text-xs text-gray-500">{batch.division.productCode}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">
                        <div className="flex flex-col">
                          <span className="font-medium text-gray-900">{batch.subdivision?.lobName ?? "—"}</span>
                          {batch.subdivision?.lobCode && (
                            <span className="text-xs text-gray-500">{batch.subdivision.lobCode}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            className="gap-1.5 bg-violet-600 hover:bg-violet-700 cursor-pointer"
                            onClick={() => handleSelectBatch(batch)}
                          >
                            <Eye className="h-3.5 w-3.5 text-white" />
                            <span className="text-white">View</span>
                          </Button>
                          <DropdownMenu
                            open={openMenuId === batch.id}
                            onOpenChange={(o) => {
                              if (!o && (isGenerating || downloadingRvAppId === batch.id)) return;
                              setOpenMenuId(o ? batch.id : null);
                            }}
                          >
                            <DropdownMenuTrigger asChild>
                              <Button size="sm" variant="outline" className="gap-1.5 border-slate-200 cursor-pointer">
                                Actions
                                <ChevronDown className="h-3.5 w-3.5" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                disabled={downloadingRvAppId === batch.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadRvApplications(batch.id, batch.batchNo);
                                }}
                              >
                                {downloadingRvAppId === batch.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" />
                                )}
                                Download RV App
                              </DropdownMenuItem>
                              {!readOnly && (
                                <DropdownMenuItem
                                  // Independent of the per-person RV application forms
                                  disabled={rvRequestGenerated || isGenerating}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleGenerateRvRequest(batch.id);
                                  }}
                                >
                                  {isGenerating ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <FileOutput className="h-3.5 w-3.5" />
                                  )}
                                  Generate RV Request
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="px-6 py-4 border-t border-slate-200">
              <PaginationComponent
                currentPage={batchPage}
                totalPages={batchTotalPages}
                itemsPerPage={batchLimit}
                totalItems={batchTotalCount}
                onPageChange={setBatchPage}
                onItemsPerPageChange={(v) => {
                  setBatchLimit(v);
                  setBatchPage(1);
                }}
                itemsPerPageOptions={BATCH_PAGE_SIZE_OPTIONS}
                showItemsPerPage
                showInfo
              />
            </div>
          </>
        ) : candidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <User className="h-16 w-16 text-gray-200 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900">No Employees in this batch</h3>
            <p className="text-sm text-gray-500 mt-2 max-w-md">This batch has no Employees.</p>
          </div>
        ) : selectedBatch?.batchType === "DEPENDANT" ? (
          <>
            {renderDependantGroups()}
            {totalCount > 0 && (
              <div className="px-6 py-4 border-t border-slate-200">
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={totalCount}
                  onPageChange={setPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
                    setPage(1);
                  }}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              </div>
            )}
          </>
        ) : (
          <>
            <Table className="w-full min-w-[950px]">
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="font-semibold text-slate-700 w-12 text-center">#</TableHead>
                  <TableHead className="font-semibold text-slate-700 min-w-[100px] whitespace-nowrap">Employee ID</TableHead>
                  <TableHead className="font-semibold text-slate-700 w-[26%] min-w-[220px] max-w-[280px]">Employees</TableHead>
                  <TableHead className="font-semibold text-slate-700 min-w-[120px] whitespace-nowrap">Passport No.</TableHead>
                  <TableHead className="font-semibold text-slate-700 w-[18%] min-w-[160px] max-w-[200px]">Designation</TableHead>
                  <TableHead className="font-semibold text-slate-700 min-w-[110px] whitespace-nowrap">Contract Period</TableHead>
                  <TableHead className="font-semibold text-slate-700 min-w-[90px] whitespace-nowrap">Amount</TableHead>
                  {isEmployeeOnboarding && (
                    <>
                      <TableHead className="font-semibold text-slate-700 min-w-[150px] whitespace-nowrap">Onboarding Status</TableHead>
                      <TableHead className="font-semibold text-slate-700 min-w-[180px] whitespace-nowrap">Petty Cash Remark</TableHead>
                    </>
                  )}
                  <TableHead className="font-semibold text-slate-700 w-12">#</TableHead>
                  <TableHead className="font-semibold text-slate-700">Employee ID</TableHead>
                  <TableHead className="font-semibold text-slate-700">Employees</TableHead>
                  <TableHead className="font-semibold text-slate-700">Passport No.</TableHead>
                  <TableHead className="font-semibold text-slate-700">Designation</TableHead>
                  <TableHead className="font-semibold text-slate-700">Contract Period</TableHead>
                  <TableHead className="font-semibold text-slate-700">Amount</TableHead>
                  <TableHead className="text-right font-semibold text-slate-700">RV Application</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {candidates.map((c, idx) => {
                  const isEmployeeBatch = selectedBatch?.batchType === "EMPLOYEE";
                  const dependents = isEmployeeBatch
                    ? []
                    : (c.visaImmigration ?? []).filter(
                      (vi) => vi.relationWithCandidate !== "SELF",
                    );
                  const slNo = (page - 1) * limit + idx + 1;
                  return (
                    <React.Fragment key={c.id}>
                      <TableRow className="border-b border-slate-100/80 transition-colors hover:bg-slate-50/50">
                        <TableCell className="text-sm text-slate-500 font-medium w-12 text-center">{slNo}</TableCell>
                        <TableCell className="text-sm font-mono text-slate-700 min-w-[100px] whitespace-nowrap">
                          {c.employeeNo ?? "—"}
                        </TableCell>
                        <TableCell className="w-[26%] min-w-[220px] max-w-[280px] whitespace-normal">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-violet-500/10 to-indigo-500/10">
                              <User className="h-5 w-5 text-violet-600" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-medium text-gray-900 break-words leading-snug" title={c.fullName ?? ""}>
                                  {c.fullName ?? "—"}
                                </p>
                                {dependents.length > 0 && (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">
                                    <Users className="h-3 w-3" />
                                    {dependents.length}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500 truncate">{c.employeeId ?? c.email ?? "—"}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-gray-600 font-mono min-w-[120px] whitespace-nowrap">
                          {c.nicOrPassport ?? "—"}
                        </TableCell>
                        <TableCell className="w-[18%] min-w-[160px] max-w-[200px] whitespace-normal text-sm text-gray-600">
                          <p className="break-words leading-snug" title={c.designation?.title ?? ""}>
                            {c.designation?.title ?? "—"}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm text-gray-600 min-w-[110px] whitespace-nowrap">
                          {formatContractPeriodYears(c)}
                        </TableCell>
                        <TableCell className="text-sm font-medium min-w-[90px] whitespace-nowrap">
                          {c.amount != null ? `$ ${c.amount * (dependents.length + 1)}` : "—"}
                        </TableCell>
                        {isEmployeeOnboarding && (
                          <>
                            <TableCell className="min-w-[150px] whitespace-nowrap">
                              {(() => {
                                const status = c.onboardingFormStatus;
                                if (!status) {
                                  return <span className="text-sm text-gray-400">—</span>;
                                }
                                return (
                                  <Badge
                                    variant="outline"
                                    className={`text-xs font-medium capitalize ${onboardingStatusStyles[status] || "bg-gray-50 text-gray-700 border-gray-200"
                                      }`}
                                  >
                                    {status.toLowerCase().replace(/_/g, " ")}
                                  </Badge>
                                );
                              })()}
                            </TableCell>
                            <TableCell className="min-w-[180px] whitespace-nowrap">
                              {(() => {
                                const remark = (c.pettyCashRemarkType ??
                                  c.pettycashRemark) as string | null | undefined;
                                if (!remark) {
                                  return (
                                    <span className="text-sm text-gray-400">—</span>
                                  );
                                }

                                const style =
                                  pettyCashRemarkStyles[remark] ||
                                  "bg-gray-50 text-gray-700 border-gray-200";
                                const label = remark.replace(/_/g, " ");

                                return (
                                  <Badge
                                    variant="outline"
                                    className={`${style} text-xs font-medium capitalize`}
                                  >
                                    {label.toLowerCase()}
                                  </Badge>
                                );
                              })()}
                            </TableCell>
                          </>
                        )}
                        <TableCell className="text-right">
                          {isEmployeeBatch &&
                            renderRvApplicationActions(
                              c.id,
                              c.rvApplicationFileKey,
                              c.fullName,
                              () => handleGenerateRvApplication(c.id),
                            )}
                        </TableCell>
                      </TableRow>
                      {dependents.length > 0 && (
                        <TableRow className="bg-violet-50/20 border-b border-slate-100">
                          <TableCell />
                          <TableCell />
                          <TableCell />
                          <TableCell colSpan={isEmployeeOnboarding ? 6 : 4} className="py-2 pl-4 pr-4">
                            <div className="flex items-center gap-1.5 mb-2">
                              <Users className="h-3.5 w-3.5 text-violet-500" />
                              <span className="text-xs font-semibold text-violet-700">
                                Dependants ({dependents.length})
                              </span>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              {dependents.map((dep) => (
                                <div
                                  key={dep.id}
                                  className="flex items-center gap-3 rounded-lg bg-white border border-violet-100 px-3 py-2 text-xs"
                                >
                                  <span className="font-medium text-slate-800 min-w-0 flex-1 truncate">
                                    {dep.passportFullName ?? "—"}
                                  </span>
                                  <span className="text-slate-400 shrink-0">
                                    {dep.relationWithCandidate ?? "—"}
                                  </span>
                                  <span className="text-slate-500 font-mono shrink-0">
                                    {dep.passportNumber ?? "—"}
                                  </span>
                                  {dep.isPassportHandOvered ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200/60 shrink-0">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Handed Over
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/60 shrink-0">
                                      Pending
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>

            {totalCount > 0 && (
              <div className="px-6 py-4 border-t border-slate-200">
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={totalCount}
                  onPageChange={setPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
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
      </div>
    </div>
  );
}
