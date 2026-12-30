"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  ArrowLeft,
  Building2,
  Eye,
  FileSignature,
  FileText,
  FileUp,
  Filter,
  HandCoins,
  LayoutGrid,
  LayoutList,
  Loader2,
  RefreshCw,
  Search,
  Stamp,
  User,
  Users,
  PackageCheck,
  X,
} from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import PaginationComponent from "../ui/PaginationComponent";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

import {
  getHcuBatches,
  getHcuBatchCandidates,
  getHcuBatchEmployees,
  generatePassportAcknowledgement,
  generateDependantPassportAcknowledgement,
  markPassportCollected,
  markDependantPassportHandedOver,
  updateRvPayment,
  getDocumentViewBlob,
  type VisaPenalty,
} from "@/api/visa-head";
import { penaltyNotice } from "./rvPenaltyFormat";

type StatusFilter = "all" | "pending" | "ready" | "collected";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;
const BATCH_PAGE_SIZE = 10;

type HcuBatch = {
  id: string;
  batchNo: string;
  status?: string;
  batchType?: string | null;
  purpose?: string | null;
  createdAt?: string | null;
  _count?: { items: number };
  division?: { id: string; companyName: string; productCode: string } | null;
  subDivision?: { id: string; lobName: string; lobCode: string } | null;
};

type ViItem = {
  id: string;
  relationWithCandidate?: string | null;
  passportFullName?: string | null;
  passportNumber?: string | null;
  passportNationality?: string | null;
  isLeVisaIssued?: boolean | null;
  isPcecCleared?: boolean | null;
  isRvIssued?: boolean | null;
  healthCheckResultStatus?: string | null;
  healthCheckAppointment?: string | null;
  healthCheckAppointmentTime?: string | null;
  arrivalDateToSriLanka?: string | null;
  hasLePaymentSlip?: boolean;
  hasInvitationLetterApproved?: boolean;
  hasDocumentsUploaded?: boolean;
  passportAcknowledgementFileKey?: string | null;
};

type PassportCandidate = {
  id: string;
  fullName?: string | null;
  email?: string | null;
  employeeId?: string | null;
  nicOrPassport?: string | null;
  designation?: { title?: string } | null;
  divisionCode?: string | null;
  isHcuCleared?: boolean | null;
  isPassportHandOvered?: boolean | null;
  hasDocumentsUploaded?: boolean | null;
  passportAcknowledgementFileKey?: string | null;
  visaImmigration?: ViItem[];
  relationWithCandidate?: string | null;
  onboardingFormStatus?: string | null;
  pettyCashRemarkType?: string | null;
  pettycashRemark?: string | null;
  /** Set only for a dependant row flattened out of a DEPENDANT batch's employee items. */
  dependantEmployeeId?: string | null;
  dependantEmployeeLabel?: string | null;
  [key: string]: unknown;
};

type HcuDependantGroup = {
  employeeId: string;
  employeeLabel: string;
  divisionCode: string | null;
  subdivisionCode: string | null;
  items: PassportCandidate[];
};

/** DEPENDANT batches store items keyed by employeeId (same as EMPLOYEE), so they're fetched the same way. */
function isEmployeeLikeBatch(batchType?: string | null): boolean {
  return batchType === "EMPLOYEE" || batchType === "DEPENDANT";
}

function getBatchTypeLabel(batchType?: string | null): "Employee" | "Dependant" | "Candidate" {
  if (batchType === "EMPLOYEE") return "Employee";
  if (batchType === "DEPENDANT") return "Dependant";
  return "Candidate";
}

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

export default function PassportAcknowledgementPage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  const [batches, setBatches] = useState<HcuBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<HcuBatch | null>(null);
  const [candidates, setCandidates] = useState<PassportCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [passportAckId, setPassportAckId] = useState<string | null>(null);
  // Blocks a second acknowledgement before the disabled state re-renders (fast double-click)
  const passportAckInFlight = useRef(false);
  const [handoverId, setHandoverId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [viewMode, setViewMode] = useState<"card" | "table">("table");
  const [batchViewMode, setBatchViewMode] = useState<"card" | "table">("table");
  const [batchPage, setBatchPage] = useState(1);
  const [batchLimit, setBatchLimit] = useState(BATCH_PAGE_SIZE);
  const [batchSearch, setBatchSearch] = useState("");
  const [batchStatusFilter, setBatchStatusFilter] = useState<
    "all" | "OPEN" | "CLOSED"
  >("all");
  const [batchTotalCount, setBatchTotalCount] = useState(0);
  const [batchTotalPages, setBatchTotalPages] = useState(1);
  const [uploadTarget, setUploadTarget] = useState<PassportCandidate | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);
  const [paymentSlipFile, setPaymentSlipFile] = useState<File | null>(null);
  const [rvStampFile, setRvStampFile] = useState<File | null>(null);
  const [viewingKey, setViewingKey] = useState<string | null>(null);

  const isCandidateOnboarding =
    (selectedBatch?.batchType ?? "").toUpperCase() === "CANDIDATE" &&
    (selectedBatch?.purpose ?? "").toUpperCase() === "ONBOARDING";

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = (await getHcuBatches({
        page: batchPage,
        limit: batchLimit,
        search: batchSearch.trim() || undefined,
        status: batchStatusFilter,
      })) as {
        success?: boolean;
        data?: HcuBatch[];
        pagination?: { totalCount: number; totalPages: number };
      };
      const list = Array.isArray(res?.data) ? res.data : [];
      setBatches(list);
      const pag = res?.pagination;
      if (pag) {
        setBatchTotalCount(pag.totalCount ?? 0);
        setBatchTotalPages(pag.totalPages ?? 1);
      } else {
        setBatchTotalCount(list.length);
        setBatchTotalPages(1);
      }
    } catch {
      toast.error("Failed to load batches");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [batchPage, batchLimit, batchSearch, batchStatusFilter]);

  const fetchBatchCandidates = useCallback(
    async (batchId: string, pageNum: number, pageLimit: number) => {
      setLoadingCandidates(true);
      try {
        const isEmployee = isEmployeeLikeBatch(selectedBatch?.batchType);
        const res = isEmployee
          ? ((await getHcuBatchEmployees(batchId, pageNum, pageLimit, {
            search: search.trim() || undefined,
            statusFilter: statusFilter as "all" | "pending" | "ready" | "collected",
            passportAcknowledgement: true,
          })) as {
            success?: boolean;
            data?: { candidates: PassportCandidate[]; totalCount: number; totalPages: number };
          })
          : ((await getHcuBatchCandidates(batchId, pageNum, pageLimit, {
            search: search.trim() || undefined,
            statusFilter,
            passportAcknowledgement: true,
          })) as {
            success?: boolean;
            data?: { candidates: PassportCandidate[]; totalCount: number; totalPages: number };
          });
        const data = res?.data ?? res;
        if (data && typeof data === "object") {
          const list =
            (data as { candidates?: PassportCandidate[] }).candidates ?? [];
          setCandidates(list);
          setTotalCount((data as { totalCount?: number }).totalCount ?? 0);
          setTotalPages((data as { totalPages?: number }).totalPages ?? 1);
          const rawBatchType = (data as { batchType?: string }).batchType;
          const rawPurpose = (data as { purpose?: string }).purpose;
          if (
            (rawBatchType && !selectedBatch?.batchType) ||
            (rawPurpose && !selectedBatch?.purpose)
          ) {
            setSelectedBatch((prev) =>
              prev
                ? {
                    ...prev,
                    batchType: prev.batchType ?? rawBatchType,
                    purpose: prev.purpose ?? rawPurpose,
                  }
                : prev,
            );
          }
        } else {
          setCandidates([]);
          setTotalCount(0);
          setTotalPages(1);
        }
      } catch {
        toast.error(
          isEmployeeLikeBatch(selectedBatch?.batchType)
            ? "Failed to load batch employees"
            : "Failed to load batch candidates",
        );
        setCandidates([]);
        setTotalCount(0);
        setTotalPages(1);
      } finally {
        setLoadingCandidates(false);
      }
    },
    [search, statusFilter, selectedBatch?.batchType],
  );

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  useEffect(() => {
    if (selectedBatchId) {
      fetchBatchCandidates(selectedBatchId, page, limit);
    } else {
      setCandidates([]);
      setTotalCount(0);
      setTotalPages(1);
    }
  }, [
    selectedBatchId,
    page,
    limit,
    search,
    statusFilter,
    fetchBatchCandidates,
  ]);

  const handleSelectBatch = (batch: HcuBatch) => {
    setSelectedBatchId(batch.id);
    setSelectedBatch(batch);
    setSearch("");
    setStatusFilter("all");
    setPage(1);
  };

  const handleBackToBatches = () => {
    setSelectedBatchId(null);
    setSelectedBatch(null);
    setCandidates([]);
    setSearch("");
    setPage(1);
  };

  const refreshCurrentView = useCallback(() => {
    if (selectedBatchId) {
      fetchBatchCandidates(selectedBatchId, page, limit);
    } else {
      fetchBatches();
    }
  }, [selectedBatchId, page, limit, fetchBatchCandidates, fetchBatches]);

  // The penalty is checked when the passport acknowledgement is generated
  const showAcknowledgementToast = (penalty: VisaPenalty | null | undefined) => {
    const notice = penaltyNotice("Passport acknowledgement generated", penalty);
    if (notice) toast(notice, { icon: "⚠️", duration: 8000 });
    else toast.success("Passport acknowledgement generated");
  };

  const handleGeneratePassportAcknowledgement = async (id: string, batchType?: string) => {
    if (passportAckInFlight.current) return;
    passportAckInFlight.current = true;
    setPassportAckId(id);
    // console.log("batchType", batchType)
    try {
      const res = await generatePassportAcknowledgement(id, batchType);
      if (res.success) {
        showAcknowledgementToast(res.data?.penalty);
        if (selectedBatchId) fetchBatchCandidates(selectedBatchId, page, limit);
      } else {
        toast.error(res.message || "Failed to generate");
      }
    } catch {
      toast.error("Failed to generate passport acknowledgement");
    } finally {
      passportAckInFlight.current = false;
      setPassportAckId(null);
    }
  };

  const handleMarkPassportCollected = async (candidateId: string) => {
    setHandoverId(candidateId);
    try {
      const res = await markPassportCollected(candidateId);
      if (res.success) {
        toast.success("Passport marked as collected");
        if (selectedBatchId) fetchBatchCandidates(selectedBatchId, page, limit);
      } else {
        toast.error(res.message || "Failed to mark passport collected");
      }
    } catch {
      toast.error("Failed to mark passport collected");
    } finally {
      setHandoverId(null);
    }
  };

  const handleGenerateDependantAck = async (visaImmigrationId: string) => {
    if (passportAckInFlight.current) return;
    passportAckInFlight.current = true;
    setPassportAckId(visaImmigrationId);
    try {
      const res = await generateDependantPassportAcknowledgement(visaImmigrationId);
      if (res.success) {
        showAcknowledgementToast(res.data?.penalty);
        if (selectedBatchId) fetchBatchCandidates(selectedBatchId, page, limit);
      } else {
        toast.error(res.message || "Failed to generate");
      }
    } catch {
      toast.error("Failed to generate passport acknowledgement");
    } finally {
      passportAckInFlight.current = false;
      setPassportAckId(null);
    }
  };

  const handleMarkDependantCollected = async (visaImmigrationId: string) => {
    setHandoverId(visaImmigrationId);
    try {
      const res = await markDependantPassportHandedOver(visaImmigrationId);
      if (res.success) {
        toast.success("Passport marked as collected");
        if (selectedBatchId) fetchBatchCandidates(selectedBatchId, page, limit);
      } else {
        toast.error(res.message || "Failed to mark passport collected");
      }
    } catch {
      toast.error("Failed to mark passport collected");
    } finally {
      setHandoverId(null);
    }
  };

  const handleViewDocument = async (fileKey: string) => {
    setViewingKey(fileKey);
    try {
      const blob = await getDocumentViewBlob(fileKey);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
    } catch {
      toast.error("Failed to open document");
    } finally {
      setViewingKey(null);
    }
  };

  const closeUploadModal = () => {
    setUploadTarget(null);
    setPaymentSlipFile(null);
    setRvStampFile(null);
  };

  const handleSubmitUpload = async () => {
    if (!uploadTarget) return;
    const hasFiles = !!paymentSlipFile || !!rvStampFile;
    if (!hasFiles) {
      toast.error("Please select at least one file to upload");
      return;
    }
    setUploading(true);
    try {
      const res = await updateRvPayment(uploadTarget.id, {
        paymentSlip: paymentSlipFile ?? undefined,
        rvStamp: rvStampFile ?? undefined,
      });
      if (res.success) {
        toast.success(res.message ?? "Documents uploaded successfully");
        closeUploadModal();
        if (selectedBatchId) fetchBatchCandidates(selectedBatchId, page, limit);
      } else {
        toast.error(res.message ?? "Upload failed");
      }
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const isDependantBatchView = selectedBatch?.batchType === "DEPENDANT";

  const dependantGroups: HcuDependantGroup[] = useMemo(() => {
    if (!isDependantBatchView) return [];
    const map = new Map<string, HcuDependantGroup>();
    for (const c of candidates) {
      const key = (c.dependantEmployeeId as string | null) ?? "unknown";
      if (!map.has(key)) {
        map.set(key, {
          employeeId: key,
          employeeLabel: (c.dependantEmployeeLabel as string | null) ?? "—",
          divisionCode: (c.divisionCode as string | null) ?? null,
          subdivisionCode: (c.subdivisionCode as string | null) ?? null,
          items: [],
        });
      }
      map.get(key)!.items.push(c);
    }
    return Array.from(map.values());
  }, [candidates, isDependantBatchView]);

  const renderDependantAction = (c: PassportCandidate) => (
    <div className="flex items-center justify-end gap-2">
      {c.passportAcknowledgementFileKey && (
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
          disabled={viewingKey === c.passportAcknowledgementFileKey}
          onClick={() =>
            handleViewDocument(c.passportAcknowledgementFileKey as string)
          }
        >
          {viewingKey === c.passportAcknowledgementFileKey ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
          View
        </Button>
      )}
      {c.isPassportHandOvered ? (
        <Badge variant="secondary" className="bg-slate-100 text-slate-600">
          Done
        </Badge>
      ) : readOnly ? (
        <Badge variant="secondary" className="bg-amber-100 text-amber-800">
          Pending
        </Badge>
      ) : c.passportAcknowledgementFileKey ? (
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
          disabled={!!handoverId}
          onClick={() => handleMarkDependantCollected(c.id)}
        >
          {handoverId === c.id ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <HandCoins className="h-3.5 w-3.5" />
          )}
          Handover
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 border-indigo-300 text-indigo-700 hover:bg-indigo-50"
          disabled={passportAckId !== null}
          onClick={() => handleGenerateDependantAck(c.id)}
        >
          {passportAckId === c.id ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileSignature className="h-3.5 w-3.5" />
          )}
          Passport Acknowledgement
        </Button>
      )}
    </div>
  );

  const renderDependantGroups = () => {
    if (dependantGroups.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center px-6">
          <PackageCheck className="h-16 w-16 text-gray-200 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900">
            {search ? "No matching dependants" : "No HCU cleared dependants"}
          </h3>
          <p className="text-sm text-gray-500 mt-2 max-w-md mx-auto">
            {search
              ? "Try adjusting your search."
              : "An employee's dependants appear here only once every one of their dependants has been HCU cleared."}
          </p>
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-100">
        {dependantGroups.map((group) => (
          <div key={group.employeeId} className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500/10 to-blue-500/10">
                <User className="h-5 w-5 text-indigo-600" />
              </div>
              <div>
                <p className="font-medium text-gray-900">{group.employeeLabel}</p>
                <p className="text-xs text-gray-500">
                  {group.divisionCode ?? "—"}
                  {group.subdivisionCode ? ` · ${group.subdivisionCode}` : ""}
                </p>
              </div>
              <Badge variant="outline" className="text-xs font-medium ml-auto">
                {group.items.length} dependant{group.items.length !== 1 ? "s" : ""}
              </Badge>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead className="font-semibold text-slate-700">Dependant</TableHead>
                    <TableHead className="font-semibold text-slate-700">Relation</TableHead>
                    <TableHead className="font-semibold text-slate-700">Passport No.</TableHead>
                    <TableHead className="font-semibold text-slate-700">Status</TableHead>
                    <TableHead className="text-right font-semibold text-slate-700">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {group.items.map((c) => (
                    <TableRow key={c.id} className="border-b border-slate-100/80 last:border-0">
                      <TableCell>
                        <p className="font-medium text-gray-900">{c.fullName ?? "—"}</p>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600 capitalize">
                        {(c.relationWithCandidate as string | null)?.toLowerCase() ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600 font-mono">
                        {c.nicOrPassport ?? "—"}
                      </TableCell>
                      <TableCell>
                        {c.isPassportHandOvered ? (
                          <Badge
                            variant="secondary"
                            className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                          >
                            Collected
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="bg-amber-100 text-amber-800 hover:bg-amber-100"
                          >
                            Pending
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">{renderDependantAction(c)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const readyForHandoverCount = candidates.filter(
    (c) =>
      (c.hasDocumentsUploaded ?? false) && !(c.isPassportHandOvered ?? false),
  ).length;
  const collectedCount = candidates.filter(
    (c) => c.isPassportHandOvered,
  ).length;
  const pendingCount = candidates.length - collectedCount;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
      <Dialog
        open={!!uploadTarget}
        onOpenChange={(open) => {
          if (!open && !uploading) closeUploadModal();
        }}
      >
        <DialogContent
          className="sm:max-w-lg bg-white"
          showCloseButton={!uploading}
        >
          <DialogHeader className="pb-4">
            <DialogTitle className="text-lg">
              Upload Payment Slip & RV Stamp
            </DialogTitle>
            <p className="text-xs text-slate-500 -mt-1">
              Both documents are required for Handover. You can upload them
              together or in separate attempts.
            </p>
            {uploadTarget && (
              <p className="text-sm font-normal text-slate-500 mt-0.5 flex items-center gap-1.5">
                <User className="h-4 w-4 shrink-0" />
                {uploadTarget.fullName ?? "—"}
              </p>
            )}
          </DialogHeader>
          <div className="space-y-6 py-2">
            <div className="space-y-2">
              <Label className="flex items-center gap-2 text-slate-700">
                <FileText className="h-4 w-4 text-indigo-600" />
                Payment Slip
              </Label>
              <label
                className={`
                  flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed
                  px-6 py-6 cursor-pointer transition-all
                  ${paymentSlipFile
                    ? "border-indigo-300 bg-indigo-50/50"
                    : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50/50"
                  }
                  ${uploading ? "pointer-events-none opacity-70" : ""}
                `}
              >
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) =>
                    setPaymentSlipFile(e.target.files?.[0] ?? null)
                  }
                  disabled={uploading}
                  className="hidden"
                />
                {paymentSlipFile ? (
                  <div className="flex items-center gap-3 w-full max-w-full">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100">
                      <FileText className="h-5 w-5 text-indigo-600" />
                    </div>
                    <span
                      className="text-sm font-medium text-slate-700 truncate flex-1"
                      title={paymentSlipFile.name}
                    >
                      {paymentSlipFile.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-slate-400 hover:text-red-600"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setPaymentSlipFile(null);
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <FileUp className="h-10 w-10 text-slate-400" />
                    <span className="text-sm font-medium text-slate-600">
                      Click to browse or drag file
                    </span>
                    <span className="text-xs text-slate-400">
                      PDF, JPG, PNG, WebP
                    </span>
                  </>
                )}
              </label>
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2 text-slate-700">
                <Stamp className="h-4 w-4 text-indigo-600" />
                RV Stamped
              </Label>
              <label
                className={`
                  flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed
                  px-6 py-6 cursor-pointer transition-all
                  ${rvStampFile
                    ? "border-indigo-300 bg-indigo-50/50"
                    : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50/50"
                  }
                  ${uploading ? "pointer-events-none opacity-70" : ""}
                `}
              >
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setRvStampFile(e.target.files?.[0] ?? null)}
                  disabled={uploading}
                  className="hidden"
                />
                {rvStampFile ? (
                  <div className="flex items-center gap-3 w-full max-w-full">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100">
                      <Stamp className="h-5 w-5 text-indigo-600" />
                    </div>
                    <span
                      className="text-sm font-medium text-slate-700 truncate flex-1"
                      title={rvStampFile.name}
                    >
                      {rvStampFile.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-slate-400 hover:text-red-600"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setRvStampFile(null);
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <FileUp className="h-10 w-10 text-slate-400" />
                    <span className="text-sm font-medium text-slate-600">
                      Click to browse or drag file
                    </span>
                    <span className="text-xs text-slate-400">
                      PDF, JPG, PNG, WebP
                    </span>
                  </>
                )}
              </label>
            </div>
          </div>
          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-6 mt-2">
            <Button
              variant="outline"
              onClick={closeUploadModal}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmitUpload}
              disabled={uploading || (!paymentSlipFile && !rvStampFile)}
              className="gap-2 bg-indigo-600 hover:bg-indigo-700"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="h-4 w-4" />
              )}
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="border-b border-slate-200 bg-gradient-to-r from-indigo-50/80 to-slate-50/80 px-6 py-4">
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
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20">
              <FileSignature className="h-5 w-5 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {selectedBatchId
                  ? `Passport Acknowledgement – ${selectedBatch?.batchNo ?? "Batch"
                  }`
                  : "Passport Acknowledgement"}
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                {selectedBatchId
                  ? "Generate passport acknowledgement for HCU cleared candidates. Mark when candidate has collected passport."
                  : "Select a batch to view HCU cleared candidates and generate passport acknowledgement."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!selectedBatchId ? (
              <div className="flex items-center border rounded-lg border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setBatchViewMode("card")}
                  className={`p-2 rounded-md transition-colors ${batchViewMode === "card"
                    ? "bg-indigo-100 text-indigo-700"
                    : "text-slate-500 hover:bg-slate-100"
                    }`}
                  title="Card view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setBatchViewMode("table")}
                  className={`p-2 rounded-md transition-colors ${batchViewMode === "table"
                    ? "bg-indigo-100 text-indigo-700"
                    : "text-slate-500 hover:bg-slate-100"
                    }`}
                  title="Table view"
                >
                  <LayoutList className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center border rounded-lg border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("card")}
                  className={`p-2 rounded-md transition-colors ${viewMode === "card"
                    ? "bg-indigo-100 text-indigo-700"
                    : "text-slate-500 hover:bg-slate-100"
                    }`}
                  title="Card view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`p-2 rounded-md transition-colors ${viewMode === "table"
                    ? "bg-indigo-100 text-indigo-700"
                    : "text-slate-500 hover:bg-slate-100"
                    }`}
                  title="Table view"
                >
                  <LayoutList className="h-4 w-4" />
                </button>
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={refreshCurrentView}
              disabled={loading || loadingCandidates}
              className="gap-2 border-slate-200 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading || loadingCandidates ? "animate-spin" : ""
                  }`}
              />
              Refresh
            </Button>
          </div>
        </div>

        {selectedBatchId && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="flex gap-2">
              <div className="rounded-lg border-2 border-indigo-200 bg-white px-4 py-2">
                <span className="text-sm font-medium text-slate-600">
                  Pending
                </span>
                <span className="ml-2 text-lg font-bold text-indigo-600">
                  {pendingCount}
                </span>
              </div>
              <div className="rounded-lg border-2 border-amber-200 bg-white px-4 py-2">
                <span className="text-sm font-medium text-slate-600">
                  Ready for handover
                </span>
                <span className="ml-2 text-lg font-bold text-amber-600">
                  {readyForHandoverCount}
                </span>
              </div>
              <div className="rounded-lg border-2 border-emerald-200 bg-white px-4 py-2">
                <span className="text-sm font-medium text-slate-600">
                  Collected
                </span>
                <span className="ml-2 text-lg font-bold text-emerald-600">
                  {collectedCount}
                </span>
              </div>
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as StatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger size="sm" className="w-44 h-9 border-slate-200">
                <Filter className="h-4 w-4 text-slate-500 shrink-0" />
                <SelectValue placeholder="Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All candidates</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="ready">Ready for handover</SelectItem>
                <SelectItem value="collected">Collected</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative flex-1 min-w-0 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search in batch..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="h-9 pl-8 pr-3 border-slate-200"
              />
            </div>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        {/* Batch search bar - always visible when no batch selected */}
        {!selectedBatchId && (
          <div className="p-5 pb-0 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="relative flex-1 min-w-0 max-w-xs">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search batches by batch no or status..."
                  value={batchSearch}
                  onChange={(e) => {
                    setBatchSearch(e.target.value);
                    setBatchPage(1);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && setBatchPage(1)}
                  className="pl-9 border-slate-200"
                />
              </div>
              <Select
                value={batchStatusFilter}
                onValueChange={(v) => {
                  setBatchStatusFilter(v as "all" | "OPEN" | "CLOSED");
                  setBatchPage(1);
                }}
              >
                <SelectTrigger className="w-[140px] border-slate-200">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="OPEN">Open</SelectItem>
                  <SelectItem value="CLOSED">Closed</SelectItem>
                </SelectContent>
              </Select>
              {(batchSearch || batchStatusFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setBatchSearch("");
                    setBatchStatusFilter("all");
                    setBatchPage(1);
                  }}
                  className="text-slate-600"
                >
                  <X className="h-4 w-4 mr-1" />
                  Clear
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Data area - loading only here */}
        {loading && !selectedBatchId ? (
          <div className="flex flex-col items-center justify-center py-20 min-h-[200px]">
            <Loader2 className="h-12 w-12 animate-spin text-indigo-500" />
            <p className="text-sm text-gray-500 mt-2">Loading batches...</p>
          </div>
        ) : loadingCandidates && selectedBatchId ? (
          <div className="flex flex-col items-center justify-center py-20 min-h-[200px]">
            <Loader2 className="h-12 w-12 animate-spin text-indigo-500" />
            <p className="text-sm text-gray-500 mt-2">Loading candidates...</p>
          </div>
        ) : !selectedBatchId && batches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <FileSignature className="h-16 w-16 text-gray-200 mb-4 mx-auto" />
            <h3 className="text-lg font-semibold text-gray-900">
              No batches found
            </h3>
            <p className="text-sm text-gray-500 mt-2 max-w-md mx-auto">
              No HCU batches found. Candidates appear here after they are added
              to the HCU process and HCU cleared.
            </p>
          </div>
        ) : !selectedBatchId ? (
          <div className="p-5">
            {batchViewMode === "card" ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {batches.map((batch) => (
                  <div
                    key={batch.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-indigo-300 hover:bg-indigo-50/30"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10">
                        <Building2 className="h-5 w-5 text-indigo-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {batch.batchNo}
                        </p>
                        <p className="text-sm text-gray-500">
                          {batch.division?.companyName ?? "—"}
                          {batch.division?.productCode && (
                            <span className="ml-1 text-xs text-gray-400">({batch.division.productCode})</span>
                          )}
                        </p>
                        <p className="text-sm text-gray-500">
                          {batch._count?.items ?? 0} candidate
                          {(batch._count?.items ?? 0) !== 1 ? "s" : ""}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {formatDate(batch.createdAt as string)} •{" "}
                          {batch.status ?? "—"}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                      onClick={() => handleSelectBatch(batch)}
                    >
                      <Eye className="h-3.5 w-3.5 text-white" />
                      <span className="text-white">View</span>
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="font-semibold text-slate-700">
                      Batch
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Division
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Subdivision
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Type
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Purpose
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Count
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Created
                    </TableHead>
                    <TableHead className="font-semibold text-slate-700">
                      Status
                    </TableHead>
                    <TableHead className="text-right font-semibold text-slate-700">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batches.map((batch) => (
                    <TableRow
                      key={batch.id}
                      className="border-b border-slate-100 hover:bg-slate-50/50"
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10">
                            <Building2 className="h-5 w-5 text-indigo-600" />
                          </div>
                          <span className="font-medium text-gray-900">
                            {batch.batchNo}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-gray-900">{batch.division?.companyName ?? "—"}</span>
                          {batch.division?.productCode && (
                            <span className="text-xs text-gray-500">{batch.division.productCode}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {batch.subDivision ? (
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">{batch.subDivision.lobName}</span>
                            <span className="text-xs text-gray-500">{batch.subDivision.lobCode}</span>
                          </div>
                        ) : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-xs ${batch.batchType === "EMPLOYEE"
                            ? "border-teal-300 text-teal-700 bg-teal-50"
                            : batch.batchType === "DEPENDANT"
                              ? "border-violet-300 text-violet-700 bg-violet-50"
                              : "border-blue-300 text-blue-700 bg-blue-50"
                            }`}
                        >
                          {getBatchTypeLabel(batch.batchType)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-xs ${batch.purpose === "RENEWAL" ? "border-amber-300 text-amber-700 bg-amber-50" : "border-indigo-300 text-indigo-700 bg-indigo-50"}`}
                        >
                          {batch.purpose === "RENEWAL" ? "Renewal" : "Onboarding"}
                        </Badge>
                      </TableCell>
                      <TableCell>{batch._count?.items ?? 0}</TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatDate(batch.createdAt as string)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {batch.status ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                          onClick={() => handleSelectBatch(batch)}
                        >
                          <Eye className="h-3.5 w-3.5 text-white" />
                          <span className="text-white">View</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {batchTotalPages > 0 && (
              <div className="px-0 py-4 border-t border-slate-200 mt-4">
                <PaginationComponent
                  currentPage={batchPage}
                  totalPages={batchTotalPages}
                  itemsPerPage={batchLimit}
                  totalItems={batchTotalCount}
                  onPageChange={setBatchPage}
                  onItemsPerPageChange={(l) => {
                    setBatchLimit(l);
                    setBatchPage(1);
                  }}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              </div>
            )}
          </div>
        ) : isDependantBatchView ? (
          <>
            {renderDependantGroups()}
            {totalPages > 0 && dependantGroups.length > 0 && (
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
        ) : candidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <PackageCheck className="h-16 w-16 text-gray-200 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900">
              No HCU cleared candidates
            </h3>
            <p className="text-sm text-gray-500 mt-2 max-w-md">
              Candidates appear here after HCU status is marked as cleared. Use
              HCU Status tab to update candidates first.
            </p>
          </div>
        ) : viewMode === "card" ? (
          <div className="p-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {candidates.map((c) => {
                const dependents = (c.visaImmigration ?? []).filter(
                  (vi) => vi.relationWithCandidate !== "SELF",
                );
                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-200 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10">
                          <User className="h-5 w-5 text-indigo-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">
                            {c.fullName ?? "—"}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            {c.employeeId ?? c.email ?? "—"}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="secondary"
                        className={`shrink-0 ${c.isPassportHandOvered
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                          }`}
                      >
                        {c.isPassportHandOvered ? "Collected" : "Pending"}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">
                      <span className="font-medium text-slate-500">
                        Division:
                      </span>{" "}
                      {c.divisionCode ?? "—"}
                    </p>
                    {isCandidateOnboarding && (
                      <div className="space-y-1.5 mb-2 text-sm text-gray-600">
                        <p className="flex items-center gap-1.5">
                          <span className="font-medium text-slate-500">
                            Onboarding:
                          </span>{" "}
                          {c.onboardingFormStatus ? (
                            <Badge
                              variant="outline"
                              className="text-xs font-medium capitalize"
                            >
                              {(c.onboardingFormStatus as string)
                                .toLowerCase()
                                .replace(/_/g, " ")}
                            </Badge>
                          ) : (
                            "—"
                          )}
                        </p>
                        {(c.pettyCashRemarkType || c.pettycashRemark) && (
                          <p className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-500">
                              Petty Cash:
                            </span>{" "}
                            <Badge
                              variant="outline"
                              className="text-xs font-medium capitalize"
                            >
                              {String(
                                c.pettyCashRemarkType || c.pettycashRemark,
                              )
                                .toLowerCase()
                                .replace(/_/g, " ")}
                            </Badge>
                          </p>
                        )}
                      </div>
                    )}
                    <p className="text-sm text-gray-600 mb-4 font-mono">
                      <span className="font-medium text-slate-500">
                        Passport:
                      </span>{" "}
                      {c.nicOrPassport ?? "—"}
                    </p>
                    {dependents.length > 0 && (
                      <div className="mb-4 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                          <Users className="h-3.5 w-3.5" />
                          Dependants ({dependents.length})
                        </p>
                        <div className="space-y-2">
                          {dependents.map((dep) => (
                            <div
                              key={dep.id}
                              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-gray-600"
                            >
                              <p className="font-medium text-gray-800">
                                {dep.passportFullName ?? "—"} (
                                {dep.relationWithCandidate ?? "—"})
                              </p>
                              <p className="font-mono">
                                {dep.passportNumber ?? "—"}
                              </p>
                              {dep.passportAcknowledgementFileKey && (
                                <button
                                  className="mt-1 flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                                  disabled={viewingKey === dep.passportAcknowledgementFileKey}
                                  onClick={() =>
                                    handleViewDocument(dep.passportAcknowledgementFileKey as string)
                                  }
                                >
                                  {viewingKey === dep.passportAcknowledgementFileKey ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Eye className="h-3 w-3" />
                                  )}
                                  View Ack
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {c.passportAcknowledgementFileKey && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                          disabled={viewingKey === c.passportAcknowledgementFileKey}
                          onClick={() =>
                            handleViewDocument(c.passportAcknowledgementFileKey as string)
                          }
                        >
                          {viewingKey === c.passportAcknowledgementFileKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          <span className="cursor-pointer">View</span>
                        </Button>
                      )}
                      {c.isPassportHandOvered ? (
                        <Badge
                          variant="secondary"
                          className="bg-slate-100 text-slate-600"
                        >
                          Done
                        </Badge>
                      ) : readOnly ? (
                        <Badge
                          variant="secondary"
                          className="bg-amber-100 text-amber-800"
                        >
                          Pending
                        </Badge>
                      ) : !isEmployeeLikeBatch(selectedBatch?.batchType) && (c.hasDocumentsUploaded ?? false) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                          disabled={!!handoverId}
                          onClick={() => handleMarkPassportCollected(c.id)}
                        >
                          {handoverId === c.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <HandCoins className="h-3.5 w-3.5" />
                          )}
                          <span className="cursor-pointer">Handover</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                          disabled={passportAckId !== null}
                          onClick={() =>
                            handleGeneratePassportAcknowledgement(c.id, selectedBatch?.batchType ?? undefined)
                          }
                        >
                          {passportAckId === c.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileSignature className="h-3.5 w-3.5" />
                          )}
                          <span className="cursor-pointer">
                            Passport Acknowledgement
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="font-semibold text-slate-700 w-12">
                    S.No
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">
                    {getBatchTypeLabel(selectedBatch?.batchType)}
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">
                    Division
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">
                    Passport No.
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">
                    Status
                  </TableHead>
                  {isCandidateOnboarding && (
                    <>
                      <TableHead className="font-semibold text-slate-700">
                        Onboarding Status
                      </TableHead>
                      <TableHead className="font-semibold text-slate-700">
                        Petty Cash Remark
                      </TableHead>
                    </>
                  )}
                  <TableHead className="text-right font-semibold text-slate-700">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {candidates.map((c, idx) => {
                  const dependents = (c.visaImmigration ?? []).filter(
                    (vi) => vi.relationWithCandidate !== "SELF",
                  );
                  return (
                    <React.Fragment key={c.id}>
                      <TableRow className="border-b border-slate-100/80 hover:bg-slate-50/50 transition-colors">
                        <TableCell className="text-sm text-slate-500 font-medium w-12">
                          {(page - 1) * limit + idx + 1}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500/10 to-teal-500/10">
                              <User className="h-5 w-5 text-indigo-600" />
                            </div>
                            <div>
                              <p className="font-medium text-gray-900">
                                {c.fullName ?? "—"}
                              </p>
                              <p className="text-xs text-gray-500">
                                {c.employeeId ?? c.email ?? "—"}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-gray-600">
                          {c.divisionCode ?? "—"}
                        </TableCell>
                        <TableCell className="text-sm text-gray-600 font-mono">
                          {c.nicOrPassport ?? "—"}
                        </TableCell>
                        <TableCell>
                          {c.isPassportHandOvered ? (
                            <Badge
                              variant="secondary"
                              className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                            >
                              Collected
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="bg-amber-100 text-amber-800 hover:bg-amber-100"
                            >
                              Pending
                            </Badge>
                          )}
                        </TableCell>
                        {isCandidateOnboarding && (
                          <>
                            <TableCell>
                              {(() => {
                                const status = c.onboardingFormStatus;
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
                            </TableCell>
                            <TableCell>
                              {(() => {
                                const remark = (c.pettyCashRemarkType ??
                                  c.pettycashRemark) as string | null | undefined;
                                if (!remark) {
                                  return (
                                    <span className="text-sm text-gray-400">
                                      —
                                    </span>
                                  );
                                }

                                const remarkStyles: Record<string, string> = {
                                  EXCLUDED_BEFORE_GENERATION:
                                    "bg-amber-50 text-amber-700 border-amber-200",
                                  EXCLUDED_BEFORE_ISSUANCE:
                                    "bg-orange-50 text-orange-700 border-orange-200",
                                  PENDING_SETTLEMENT_RETURN:
                                    "bg-purple-50 text-purple-700 border-purple-200",
                                };

                                const style =
                                  remarkStyles[remark] ||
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
                          <div className="flex items-center justify-end gap-2">
                            {c.passportAcknowledgementFileKey && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                                disabled={viewingKey === c.passportAcknowledgementFileKey}
                                onClick={() =>
                                  handleViewDocument(c.passportAcknowledgementFileKey as string)
                                }
                              >
                                {viewingKey === c.passportAcknowledgementFileKey ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                                <span className="cursor-pointer">View</span>
                              </Button>
                            )}
                            {c.isPassportHandOvered ? (
                              <Badge
                                variant="secondary"
                                className="bg-slate-100 text-slate-600"
                              >
                                Done
                              </Badge>
                            ) : readOnly ? (
                              <Badge
                                variant="secondary"
                                className="bg-amber-100 text-amber-800"
                              >
                                Pending
                              </Badge>
                            ) : !isEmployeeLikeBatch(selectedBatch?.batchType) && (c.hasDocumentsUploaded ?? false) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                disabled={!!handoverId}
                                onClick={() => handleMarkPassportCollected(c.id)}
                              >
                                {handoverId === c.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <HandCoins className="h-3.5 w-3.5" />
                                )}
                                <span className="cursor-pointer">Handover</span>
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                                disabled={passportAckId !== null}
                                onClick={() =>
                                  handleGeneratePassportAcknowledgement(c.id, selectedBatch?.batchType ?? undefined)
                                }
                              >
                                {passportAckId === c.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FileSignature className="h-3.5 w-3.5" />
                                )}
                                <span className="cursor-pointer">
                                  Passport Acknowledgement
                                </span>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      {dependents.length > 0 && (
                        <TableRow className="bg-slate-50/40">
                          <TableCell colSpan={6} className="py-2 pl-16 pr-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                              <Users className="h-3.5 w-3.5" />
                              Dependants ({dependents.length})
                            </div>
                            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                              {dependents.map((dep) => (
                                <div
                                  key={dep.id}
                                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-gray-600 space-y-0.5"
                                >
                                  <p className="font-medium text-gray-800">
                                    {dep.passportFullName ?? "—"}{" "}
                                    <span className="font-normal text-slate-500">
                                      ({dep.relationWithCandidate ?? "—"})
                                    </span>
                                  </p>
                                  <p className="font-mono">
                                    {dep.passportNumber ?? "—"}
                                  </p>
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {dep.isLeVisaIssued && (
                                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-700">
                                        LE Issued
                                      </span>
                                    )}
                                    {dep.isPcecCleared && (
                                      <span className="rounded bg-teal-100 px-1.5 py-0.5 text-teal-700">
                                        PCEC Cleared
                                      </span>
                                    )}
                                    {dep.healthCheckResultStatus && (
                                      <span
                                        className={`rounded px-1.5 py-0.5 ${dep.healthCheckResultStatus ===
                                          "APPROVED"
                                          ? "bg-emerald-100 text-emerald-700"
                                          : dep.healthCheckResultStatus ===
                                            "REJECTED"
                                            ? "bg-red-100 text-red-700"
                                            : "bg-amber-100 text-amber-700"
                                          }`}
                                      >
                                        HCU: {dep.healthCheckResultStatus}
                                      </span>
                                    )}
                                    {dep.passportAcknowledgementFileKey && (
                                      <button
                                        className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                                        disabled={viewingKey === dep.passportAcknowledgementFileKey}
                                        onClick={() =>
                                          handleViewDocument(dep.passportAcknowledgementFileKey as string)
                                        }
                                      >
                                        {viewingKey === dep.passportAcknowledgementFileKey ? (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                          <Eye className="h-3 w-3" />
                                        )}
                                        View Ack
                                      </button>
                                    )}
                                  </div>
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

            {totalPages > 0 && (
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
