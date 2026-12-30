"use client";

import { Fragment } from "react";
import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Loader2,
  ArrowLeft,
  Building2,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Upload,
  BookCheck,
  PackageCheck,
  Eye,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  uploadRestampingCoverLetter,
  generatePassportAcknowledgement,
  generateDependantPassportAcknowledgement,
  markEmployeePassportHandedOver,
  markDependantPassportHandedOver,
} from "@/api/visa-head";
import { viewDocumentByKey } from "@/api/executives";

const PDFUploadDropzone = dynamic(
  () => import("@/components/pdf/PDFUploadDropzone"),
  { ssr: false },
);
import toast from "react-hot-toast";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  getPcecBatchById,
  getPcecBatchCandidates,
  getPcecBatchEmployees,
} from "@/api/visa-head";
import { formatDateTime } from "@/utils/date-format";

export interface PcecBatchDetails {
  id: string;
  requestNo: string;
  type: string;
  batchType?: string | null;
  purpose?: string | null;
  leBatchPurpose?: string | null;
  status?: string;
  leBatchId: string;
  createdAt?: string | null;
  itemCount: number;
}

export interface PcecBatchEmployee {
  pcecRequestItemId: string;
  id?: string;
  employeeId?: string;
  fullName?: string;
  nationality?: string;
  contractEndDate?: string | null;
  nicOrPassport?: string;
  hasCoverLetter?: boolean;
  isPassportHandOvered?: boolean | null;
  isPassportCollected?: boolean | null;
  visaImmigration?: PcecVisaImmigrationDependant[] | null;
  visaProcessContractFileKey?: string | null;
  hasVisaProcessContract?: boolean;
}

export interface PcecVisaImmigrationDependant {
  id: string;
  relationWithCandidate: string;
  passportFullName?: string | null;
  passportNumber?: string | null;
  passportNationality?: string | null;
  isPassportHandOvered?: boolean | null;
  isPassportCollected?: boolean | null;
}

export interface PcecBatchCandidate {
  id: string;
  fullName?: string;
  employeeId?: string;
  nicOrPassport?: string;
  nationality?: string;
  pcecReferenceNumber?: string;
  designation?: { title?: string };
  amount?: number;
  glCode?: string;
  hasCoverLetter?: boolean;
  visaImmigration?: PcecVisaImmigrationDependant[] | null;
  onboardingFormStatus?: string | null;
}

interface PcecBatchDetailsPageProps {
  id: string;
  filter?: string;
  backHref?: string;
}

export default function PcecBatchDetailsPage({
  id,
  filter = "pcec",
  backHref: backHrefProp,
}: PcecBatchDetailsPageProps) {
  const [batch, setBatch] = useState<PcecBatchDetails | null>(null);
  const [candidates, setCandidates] = useState<PcecBatchCandidate[]>([]);
  const [employees, setEmployees] = useState<PcecBatchEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingCandidates, setLoadingCandidates] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [limit, setLimit] = useState(10);
  const [coverLetterFilter, setCoverLetterFilter] = useState<
    "all" | "uploaded" | "pending"
  >("all");
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [uploadTarget, setUploadTarget] = useState<PcecBatchEmployee | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [ackingId, setAckingId] = useState<string | null>(null);
  const [handingOverId, setHandingOverId] = useState<string | null>(null);
  const [viewingContractId, setViewingContractId] = useState<string | null>(null);

  const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

  const handleEmployeePassportAck = async (item: PcecBatchEmployee) => {
    if (!item.id) return;
    setAckingId(item.pcecRequestItemId);
    try {
      const res = await generatePassportAcknowledgement(item.id, undefined, true);
      if (res.success) {
        toast.success("Passport acknowledgement generated");
        setEmployees((prev) =>
          prev.map((e) =>
            e.pcecRequestItemId === item.pcecRequestItemId
              ? { ...e, isPassportHandOvered: true }
              : e,
          ),
        );
      } else {
        toast.error((res.message as string) || "Failed to generate acknowledgement");
      }
    } catch {
      toast.error("Failed to generate acknowledgement");
    } finally {
      setAckingId(null);
    }
  };

  const handleEmployeePassportHandover = async (item: PcecBatchEmployee) => {
    if (!item.id) return;
    setHandingOverId(item.pcecRequestItemId);
    try {
      const res = await markEmployeePassportHandedOver(item.id);
      if (res.success) {
        toast.success("Passport marked as handed over");
        setEmployees((prev) =>
          prev.map((e) =>
            e.pcecRequestItemId === item.pcecRequestItemId
              ? { ...e, isPassportCollected: true }
              : e,
          ),
        );
      } else {
        toast.error((res.message as string) || "Failed to mark passport handover");
      }
    } catch {
      toast.error("Failed to mark passport handover");
    } finally {
      setHandingOverId(null);
    }
  };

  const handleDependantPassportHandover = async (
    dep: PcecVisaImmigrationDependant,
    employeePcecItemId: string,
  ) => {
    setHandingOverId(dep.id);
    try {
      const res = await markDependantPassportHandedOver(dep.id);
      if (res.success) {
        toast.success("Passport marked as handed over");
        setEmployees((prev) =>
          prev.map((e) =>
            e.pcecRequestItemId === employeePcecItemId
              ? {
                ...e,
                visaImmigration: e.visaImmigration?.map((d) =>
                  d.id === dep.id ? { ...d, isPassportCollected: true } : d,
                ),
              }
              : e,
          ),
        );
      } else {
        toast.error((res.message as string) || "Failed to mark passport handover");
      }
    } catch {
      toast.error("Failed to mark passport handover");
    } finally {
      setHandingOverId(null);
    }
  };

  const handleDependantPassportAck = async (
    dep: PcecVisaImmigrationDependant,
    employeePcecItemId: string,
  ) => {
    setAckingId(dep.id);
    try {
      const res = await generateDependantPassportAcknowledgement(dep.id);
      if (res.success) {
        toast.success("Passport acknowledgement generated");
        setEmployees((prev) =>
          prev.map((e) =>
            e.pcecRequestItemId === employeePcecItemId
              ? {
                ...e,
                visaImmigration: e.visaImmigration?.map((d) =>
                  d.id === dep.id ? { ...d, isPassportHandOvered: true } : d,
                ),
              }
              : e,
          ),
        );
      } else {
        toast.error((res.message as string) || "Failed to generate acknowledgement");
      }
    } catch {
      toast.error("Failed to generate acknowledgement");
    } finally {
      setAckingId(null);
    }
  };

  const handleViewVisaProcessContract = async (item: PcecBatchEmployee) => {
    if (!item.visaProcessContractFileKey) return;
    setViewingContractId(item.pcecRequestItemId);
    try {
      const url = await viewDocumentByKey(item.visaProcessContractFileKey);
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else toast.error("Could not load contract");
    } catch {
      toast.error("Failed to open visa process contract");
    } finally {
      setViewingContractId(null);
    }
  };

  const toggleExpand = (candidateId: string, hasDependants: boolean) => {
    if (!hasDependants) return;
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(candidateId)) next.delete(candidateId);
      else next.add(candidateId);
      return next;
    });
  };

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset page when search, limit, or filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, limit, coverLetterFilter]);
  const basePath = useVisaBasePath();
  const backHref = backHrefProp ?? `${basePath}/${filter}`;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const fetchBatch = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getPcecBatchById(id);
      const data =
        res?.success && res?.data ? (res.data as PcecBatchDetails) : null;
      if (data) {
        setBatch(data);
      } else {
        setError((res as { message?: string })?.message || "Batch not found");
        setBatch(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load batch");
      setBatch(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  const batchType = batch?.batchType;

  const fetchCandidates = useCallback(async () => {
    if (!id || !batchType) return;
    try {
      setLoadingCandidates(true);
      if (batchType === "EMPLOYEE" || batchType === "DEPENDANT") {
        const res = await getPcecBatchEmployees(
          id,
          page,
          limit,
          debouncedSearch || undefined,
        );
        const raw =
          res?.success && res?.data
            ? (res.data as {
              employees?: PcecBatchEmployee[];
              totalCount?: number;
              totalPages?: number;
            })
            : null;
        if (raw) {
          setEmployees(raw.employees ?? []);
          setTotalCount(raw.totalCount ?? 0);
          setTotalPages(raw.totalPages ?? 1);
        } else {
          setEmployees([]);
        }
      } else {
        const res = await getPcecBatchCandidates(
          id,
          page,
          limit,
          debouncedSearch || undefined,
          coverLetterFilter !== "all" ? coverLetterFilter : undefined,
        );
        const raw =
          res?.success && res?.data
            ? (res.data as {
              candidates?: PcecBatchCandidate[];
              totalCount?: number;
              totalPages?: number;
            })
            : null;
        if (raw) {
          setCandidates(raw.candidates ?? []);
          setTotalCount(raw.totalCount ?? 0);
          setTotalPages(raw.totalPages ?? 1);
        } else {
          setCandidates([]);
        }
      }
    } catch (err) {
      console.error("Failed to fetch items:", err);
      toast.error("Failed to load items");
      setCandidates([]);
      setEmployees([]);
    } finally {
      setLoadingCandidates(false);
    }
  }, [id, batchType, page, limit, debouncedSearch, coverLetterFilter]);

  useEffect(() => {
    if (id) fetchBatch();
  }, [id, fetchBatch]);

  useEffect(() => {
    if (id && batchType) fetchCandidates();
  }, [id, batchType, fetchCandidates]);

  // Update URL with batch name for breadcrumb when loaded without ?name=
  useEffect(() => {
    if (batch?.requestNo && !searchParams.get("name")) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("name", batch.requestNo);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  }, [batch?.requestNo, pathname, router, searchParams]);

  const isCandidateOnboardingOrReapply = (() => {
    const batchType = (batch?.batchType ?? "").toUpperCase();
    if (batchType !== "CANDIDATE") return false;
    const purpose = (batch?.purpose ?? "").toUpperCase();
    const leBatchPurpose = (batch?.leBatchPurpose ?? "").toUpperCase();
    const validPurposes = ["ONBOARDING", "REAPPLY", "LE_REAPPLY"];
    return (
      validPurposes.includes(purpose) || validPurposes.includes(leBatchPurpose)
    );
  })();

  const getInitials = (name: string) =>
    (name || "")
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="space-y-4">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 text-sm text-emerald-600 hover:text-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to PCEC Batches
        </Link>
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-red-700">
          {error || "PCEC batch not found"}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 text-sm text-emerald-600 hover:text-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to PCEC Batches
        </Link>
      </div>

      <Card className="border border-gray-200 shadow-sm bg-white">
        <CardHeader className="border-b border-gray-100 bg-emerald-50/50">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-600" />
            <h2 className="text-lg font-semibold text-gray-900">
              PCEC Batch: {batch.requestNo}
            </h2>
          </div>
          <div className="flex flex-wrap gap-4 mt-2 text-sm">
            <div className="flex items-center gap-1.5">
              <span className="text-gray-500">Status:</span>
              <Badge
                variant="outline"
                className={
                  batch.status === "OPEN"
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-gray-50 text-gray-700 border-gray-200"
                }
              >
                {batch.status ?? "—"}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-gray-500">Created:</span>
              <span className="text-gray-700">
                {formatDateTime(batch.createdAt)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-gray-500">
                {batch.batchType === "EMPLOYEE" || batch.batchType === "DEPENDANT" ? "Employees:" : "Candidates:"}
              </span>
              <span className="text-gray-700 font-medium">
                {batch.itemCount}
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="p-4 border-b border-gray-100 flex flex-col gap-4">
            <h3 className="text-sm font-medium text-gray-700 flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              {batch.batchType === "EMPLOYEE"
                ? "Employees in this batch"
                : batch.batchType === "DEPENDANT"
                ? "Dependants in this batch"
                : "Candidates in this batch"}
            </h3>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder={
                    batch.batchType === "EMPLOYEE" || batch.batchType === "DEPENDANT"
                      ? "Search by name, employee ID..."
                      : "Search by name, employee ID, PCEC ref..."
                  }
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 pr-9 border-slate-200"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {batch.batchType !== "EMPLOYEE" && batch.batchType !== "DEPENDANT" && (
                <Select
                  value={coverLetterFilter}
                  onValueChange={(v) =>
                    setCoverLetterFilter(v as "all" | "uploaded" | "pending")
                  }
                >
                  <SelectTrigger className="w-[160px] h-9 text-sm">
                    <SelectValue placeholder="Cover letter" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All candidates</SelectItem>
                    <SelectItem value="uploaded">
                      Cover letter uploaded
                    </SelectItem>
                    <SelectItem value="pending">
                      Cover letter pending
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
          {loadingCandidates ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            </div>
          ) : batch.batchType === "EMPLOYEE" ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-gray-700 bg-gray-50/80">
                      <th className="px-4 py-3 font-medium w-12">S.No</th>
                      <th className="px-4 py-3 font-medium min-w-[180px]">
                        Employee
                      </th>
                      <th className="px-4 py-3 font-medium min-w-[120px]">
                        Employee ID
                      </th>
                      <th className="px-4 py-3 font-medium min-w-[100px]">
                        Nationality
                      </th>
                      <th className="px-4 py-3 font-medium min-w-[140px]">
                        Contract End Date
                      </th>
                      <th className="px-4 py-3 font-medium w-35">
                        Cover Letter
                      </th>
                      {batch.purpose === "RESTAMPING" && (
                        <>
                          <th className="px-4 py-3 font-medium w-40">
                            Passport Ack
                          </th>
                          <th className="px-4 py-3 font-medium w-44">
                            Passport Handover
                          </th>
                        </>
                      )}
                      {batch.purpose === "RENEWAL" && (
                        <th className="px-4 py-3 font-medium w-36">
                          Visa Contract
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {employees.length === 0 ? (
                      <tr>
                        <td
                          colSpan={batch.purpose === "RESTAMPING" ? 9 : batch.purpose === "RENEWAL" ? 8 : 7}
                          className="p-12 text-center text-gray-600"
                        >
                          <div className="flex flex-col items-center gap-2">
                            <Building2 className="h-12 w-12 text-slate-300" />
                            <p>No employees in this batch.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      employees.map((item, i) => {
                        const rowKey = item.pcecRequestItemId;
                        return (
                          <Fragment key={rowKey}>
                            <tr
                              className={`border-b border-gray-100 ${i % 2 === 1 ? "bg-gray-50/50" : ""
                                }`}
                            >
                              <td className="px-4 py-4 text-sm text-slate-500 align-middle">
                                {(page - 1) * limit + i + 1}
                              </td>
                              <td className="px-4 py-4 align-middle">
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-10 w-10 shrink-0 border border-indigo-100">
                                    <AvatarFallback className="bg-indigo-50 text-indigo-600 font-medium">
                                      {getInitials(item.fullName ?? "")}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <div className="font-medium text-gray-900">
                                      {item.fullName ?? "—"}
                                    </div>
                                    <div className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                                      <FileText className="h-3 w-3 shrink-0" />
                                      {item.nicOrPassport ?? "N/A"}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-4 align-middle text-gray-700 font-mono">
                                {item.employeeId ?? "—"}
                              </td>
                              <td className="px-4 py-4 align-middle text-gray-600">
                                {item.nationality ?? "—"}
                              </td>
                              <td className="px-4 py-4 align-middle text-gray-600">
                                {item.contractEndDate
                                  ? new Date(item.contractEndDate).toLocaleDateString()
                                  : "—"}
                              </td>
                              <td className="px-4 py-4 align-middle">
                                {(batch.purpose === "RESTAMPING" || batch.purpose === "RENEWAL") &&
                                batch.status === "APPROVED" &&
                                (batch.purpose !== "RESTAMPING" || !item.isPassportHandOvered) &&
                                !item.hasCoverLetter ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={uploadingId === item.pcecRequestItemId}
                                    onClick={() => setUploadTarget(item)}
                                    className="gap-1.5 text-xs h-8 px-3 border-blue-200 text-blue-700 hover:bg-blue-50"
                                  >
                                    {uploadingId === item.pcecRequestItemId ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Upload className="h-3.5 w-3.5" />
                                    )}
                                    Upload
                                  </Button>
                                ) : item.hasCoverLetter ? (
                                  <Badge
                                    variant="outline"
                                    className="rounded-md text-xs bg-green-50 text-green-700 border-green-200"
                                  >
                                    Uploaded
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="rounded-md text-xs bg-amber-50 text-amber-700 border-amber-200"
                                  >
                                    Pending
                                  </Badge>
                                )}
                              </td>
                              {batch.purpose === "RESTAMPING" && (
                                <>
                                  <td className="px-4 py-4 align-middle">
                                    {item.isPassportHandOvered === false ? (
                                      batch.status === "APPROVED" ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={ackingId === item.pcecRequestItemId}
                                          onClick={() => handleEmployeePassportAck(item)}
                                          className="gap-1.5 text-xs h-8 px-3 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                        >
                                          {ackingId === item.pcecRequestItemId ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <BookCheck className="h-3.5 w-3.5" />
                                          )}
                                          Acknowledge
                                        </Button>
                                      ) : (
                                        <Badge
                                          variant="outline"
                                          className="rounded-md text-xs bg-amber-50 text-amber-700 border-amber-200"
                                        >
                                          Pending
                                        </Badge>
                                      )
                                    ) : (
                                      <Badge
                                        variant="outline"
                                        className="rounded-md text-xs bg-green-50 text-green-700 border-green-200"
                                      >
                                        Acknowledged
                                      </Badge>
                                    )}
                                  </td>
                                  <td className="px-4 py-4 align-middle">
                                    {item.isPassportHandOvered === true && item.isPassportCollected === false ? (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={handingOverId === item.pcecRequestItemId}
                                        onClick={() => handleEmployeePassportHandover(item)}
                                        className="gap-1.5 text-xs h-8 px-3 border-orange-200 text-orange-700 hover:bg-orange-50"
                                      >
                                        {handingOverId === item.pcecRequestItemId ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <PackageCheck className="h-3.5 w-3.5" />
                                        )}
                                        Handover
                                      </Button>
                                    ) : item.isPassportCollected === true ? (
                                      <Badge
                                        variant="outline"
                                        className="rounded-md text-xs bg-green-50 text-green-700 border-green-200"
                                      >
                                        Handed Over
                                      </Badge>
                                    ) : null}
                                  </td>
                                </>
                              )}
                              {batch.purpose === "RENEWAL" && (
                                <td className="px-4 py-4 align-middle">
                                  {item.hasVisaProcessContract ? (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={viewingContractId === item.pcecRequestItemId}
                                      onClick={() => handleViewVisaProcessContract(item)}
                                      className="gap-1.5 text-xs h-8 px-3 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                    >
                                      {viewingContractId === item.pcecRequestItemId ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Eye className="h-3.5 w-3.5" />
                                      )}
                                      View
                                    </Button>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className="rounded-md text-xs bg-slate-50 text-slate-500 border-slate-200"
                                    >
                                      Not generated
                                    </Badge>
                                  )}
                                </td>
                              )}
                            </tr>
                          </Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {(totalPages > 1 || totalCount > 0) && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 border-t border-gray-100">
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-gray-600">
                      Page {page} of {totalPages} ({totalCount} total)
                    </span>
                    <Select
                      value={String(limit)}
                      onValueChange={(v) => setLimit(Number(v))}
                    >
                      <SelectTrigger className="w-[100px] h-8 text-sm">
                        <SelectValue placeholder="Per page" />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SIZE_OPTIONS.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n} per page
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={page >= totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : batch.batchType === "DEPENDANT" ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-gray-700 bg-gray-50/80">
                      <th className="px-4 py-3 font-medium w-12">S.No</th>
                      <th className="px-4 py-3 font-medium min-w-[180px]">Dependant</th>
                      <th className="px-4 py-3 font-medium min-w-[120px]">Relation</th>
                      <th className="px-4 py-3 font-medium min-w-[100px]">Nationality</th>
                      <th className="px-4 py-3 font-medium min-w-[180px]">Employee</th>
                      <th className="px-4 py-3 font-medium min-w-[120px]">Employee ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-12 text-center text-gray-600">
                          <div className="flex flex-col items-center gap-2">
                            <Building2 className="h-12 w-12 text-slate-300" />
                            <p>No dependants in this batch.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      (() => {
                        const rows = employees.flatMap((emp) =>
                          (emp.visaImmigration ?? []).map((dep) => ({ dep, emp }))
                        );
                        return rows.map(({ dep, emp }, i) => (
                          <tr
                            key={dep.id}
                            className={`border-b border-gray-100 ${i % 2 === 1 ? "bg-gray-50/50" : ""}`}
                          >
                            <td className="px-4 py-4 text-sm text-slate-500 align-middle">
                              {(page - 1) * limit + i + 1}
                            </td>
                            <td className="px-4 py-4 align-middle">
                              <div className="flex items-center gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-100">
                                  <FileText className="h-4 w-4 text-purple-600" />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-medium text-gray-900">
                                    {dep.passportFullName ?? "—"}
                                  </div>
                                  <div className="text-xs text-gray-500 font-mono mt-0.5">
                                    {dep.passportNumber ?? "N/A"}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4 align-middle">
                              <Badge
                                variant="outline"
                                className="bg-purple-50 text-purple-700 border-purple-200 text-xs capitalize"
                              >
                                {dep.relationWithCandidate?.toLowerCase() ?? "—"}
                              </Badge>
                            </td>
                            <td className="px-4 py-4 align-middle text-gray-600">
                              {dep.passportNationality ?? "—"}
                            </td>
                            <td className="px-4 py-4 align-middle">
                              <div className="flex items-center gap-3">
                                <Avatar className="h-8 w-8 shrink-0 border border-violet-100">
                                  <AvatarFallback className="bg-violet-50 text-violet-600 text-xs font-medium">
                                    {getInitials(emp.fullName ?? "")}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="font-medium text-gray-900 text-sm">
                                  {emp.fullName ?? "—"}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4 align-middle text-gray-700 font-mono">
                              {emp.employeeId ?? "—"}
                            </td>
                          </tr>
                        ));
                      })()
                    )}
                  </tbody>
                </table>
              </div>
              {(totalPages > 1 || totalCount > 0) && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 border-t border-gray-100">
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-gray-600">
                      Page {page} of {totalPages} ({totalCount} total)
                    </span>
                    <Select
                      value={String(limit)}
                      onValueChange={(v) => setLimit(Number(v))}
                    >
                      <SelectTrigger className="w-[100px] h-8 text-sm">
                        <SelectValue placeholder="Per page" />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SIZE_OPTIONS.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n} per page
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-gray-700 bg-gray-50/80">
                      <th className="px-4 py-3 font-medium min-w-[180px]">
                        Candidate
                      </th>
                      <th className="px-4 py-3 font-medium min-w-[120px]">
                        Designation
                      </th>
                      <th className="px-4 py-3 font-medium min-w-[100px]">
                        Nationality
                      </th>
                      <th className="px-4 py-3 font-medium min-w-[120px]">
                        PCEC Ref
                      </th>
                      {isCandidateOnboardingOrReapply && (
                        <th className="px-4 py-3 font-medium min-w-[140px]">
                          Onboarding Status
                        </th>
                      )}
                      <th className="px-4 py-3 font-medium w-[100px]">
                        Cover Letter
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isCandidateOnboardingOrReapply ? 6 : 5}
                          className="p-12 text-center text-gray-600"
                        >
                          <div className="flex flex-col items-center gap-2">
                            <Building2 className="h-12 w-12 text-slate-300" />
                            <p>No candidates in this batch.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      candidates.map((item, i) => {
                        return (
                          <Fragment key={item.id}>
                            <tr
                              className={`border-b border-gray-100 ${i % 2 === 1 ? "bg-gray-50/50" : ""
                                }`}
                            >
                              <td className="px-4 py-4 align-middle">
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-10 w-10 shrink-0 border border-emerald-100">
                                    <AvatarFallback className="bg-emerald-50 text-emerald-600 font-medium">
                                      {getInitials(item.fullName ?? "")}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <div className="font-medium text-gray-900">
                                      {item.fullName ?? "—"}
                                    </div>
                                    <div className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                                      <FileText className="h-3 w-3 shrink-0" />
                                      {item.nicOrPassport ||
                                        item.employeeId ||
                                        "N/A"}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-4 align-middle text-gray-700">
                                {item.designation?.title ?? "—"}
                              </td>
                              <td className="px-4 py-4 align-middle text-gray-600">
                                {item.nationality ?? "—"}
                              </td>
                              <td className="px-4 py-4 align-middle font-mono text-gray-600">
                                {item.pcecReferenceNumber ?? "—"}
                              </td>
                              {isCandidateOnboardingOrReapply && (
                                <td className="px-4 py-4 align-middle">
                                  {(() => {
                                    const status = item.onboardingFormStatus;
                                    if (!status) {
                                      return (
                                        <span className="text-sm text-gray-400">
                                          —
                                        </span>
                                      );
                                    }

                                    const statusStyles: Record<string, string> = {
                                      APPROVED:
                                        "bg-emerald-50 text-emerald-700 border-emerald-200",
                                      CANCELLED:
                                        "bg-rose-50 text-rose-700 border-rose-200",
                                      REJECTED:
                                        "bg-red-50 text-red-700 border-red-200",
                                      IN_PROGRESS:
                                        "bg-blue-50 text-blue-700 border-blue-200",
                                      PENDING:
                                        "bg-amber-50 text-amber-700 border-amber-200",
                                    };

                                    const style =
                                      statusStyles[status] ||
                                      "bg-gray-50 text-gray-700 border-gray-200";
                                    const label = status.replace(/_/g, " ");

                                    return (
                                      <Badge
                                        variant="outline"
                                        className={`${style} text-xs font-medium capitalize`}
                                      >
                                        {label.toLowerCase()}
                                      </Badge>
                                    );
                                  })()}
                                </td>
                              )}
                              <td className="px-4 py-4 align-middle">
                                {item.hasCoverLetter ? (
                                  <Badge
                                    variant="outline"
                                    className="rounded-md text-xs bg-green-50 text-green-700 border-green-200"
                                  >
                                    Uploaded
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="rounded-md text-xs bg-amber-50 text-amber-700 border-amber-200"
                                  >
                                    Pending
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {(totalPages > 1 || totalCount > 0) && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 border-t border-gray-100">
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-gray-600">
                      Page {page} of {totalPages} ({totalCount} total)
                    </span>
                    <Select
                      value={String(limit)}
                      onValueChange={(v) => setLimit(Number(v))}
                    >
                      <SelectTrigger className="w-[100px] h-8 text-sm">
                        <SelectValue placeholder="Per page" />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SIZE_OPTIONS.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n} per page
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={page >= totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Cover letter upload overlay for restamping batches */}
      {uploadTarget && (
        <PDFUploadDropzone
          title={`Upload Cover Letter — ${uploadTarget.fullName ?? ""}`}
          onClose={() => setUploadTarget(null)}
          onSave={async (blob) => {
            const employeeDbId = uploadTarget.id;
            if (!employeeDbId) {
              toast.error("Employee ID not found");
              return;
            }
            setUploadingId(uploadTarget.pcecRequestItemId);
            const file = new File([blob], "cover-letter.pdf", { type: "application/pdf" });
            const res = await uploadRestampingCoverLetter(employeeDbId, file);
            if (res.success) {
              toast.success("Cover letter uploaded successfully");
              setEmployees((prev) =>
                prev.map((e) =>
                  e.pcecRequestItemId === uploadTarget.pcecRequestItemId
                    ? { ...e, hasCoverLetter: true }
                    : e,
                ),
              );
            } else {
              toast.error("Failed to upload cover letter");
            }
            setUploadingId(null);
          }}
          onSaveDone={() => setUploadTarget(null)}
        />
      )}
    </div>
  );
}
