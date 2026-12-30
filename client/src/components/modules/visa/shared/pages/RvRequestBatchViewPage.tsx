"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  FileCheck,
  FileText,
  Filter,
  FileSignature,
  FileUp,
  HandCoins,
  Loader2,
  RefreshCw,
  Search,
  Stamp,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  generateGeneralContract,
  getGeneralContractFileKey,
  getRvRequestBatchEmployees,
  markPassportCollected,
  markDependantRvPassportCollected,
  updateRvPayment,
  updateDependantRvPayment,
  setDieSubmissionDate,
} from "@/api/visa-head";
import { viewDocumentByKey } from "@/api/executives";
import toast from "react-hot-toast";
import dynamic from "next/dynamic";
import PaginationComponent from "../ui/PaginationComponent";
import { formatPenaltyAmount } from "./rvPenaltyFormat";

/** Today as YYYY-MM-DD in local time, for a date input's max. */
const todayDateInput = () => new Date().toLocaleDateString("en-CA");

const formatShortDate = (val: string) =>
  new Date(val).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const PDFUploadDropzone = dynamic(
  () => import("@/components/pdf/PDFUploadDropzone"),
  { ssr: false },
);

type DocumentFilter = "all" | "pending" | "uploaded";

type ViItem = {
  id: string;
  relationWithCandidate?: string | null;
  passportFullName?: string | null;
  passportNumber?: string | null;
  isPassportCollected?: boolean;
  isPassportHandOvered?: boolean;
  residenceVisaExpiryDate?: string | null;
  residenceVisaNumber?: string | null;
  passportDieSubmissionDate?: string | null;
  documents?: { documentType?: string | null }[];
};

type RvRequestCandidate = {
  id: string;
  dieRequestCandidateId?: string;
  fullName?: string | null;
  nameWithInitials?: string | null;
  employeeId?: string | null;
  email?: string | null;
  contactNumber?: string | null;
  nationality?: string | null;
  commencementDate?: string | null;
  contractEndDate?: string | null;
  previousContractEndDate?: string | null;
  designation?: { title?: string } | null;
  candidate?: {
    id?: string;
    fullName?: string | null;
    nameWithInitials?: string | null;
    employeeId?: string | null;
    email?: string | null;
    contactNumber?: string | null;
    nationality?: string | null;
    commencementDate?: string | null;
    contractEndDate?: string | null;
    designation?: { title?: string } | null;
  };
  visaImmigration?: ViItem[];
  isRvIssued?: boolean;
  hasRvApproved?: boolean;
  hasDocumentsUploaded?: boolean;
  hasPaymentUploaded?: boolean;
  hasGeneralContract?: boolean;
  hasGeneralContractApproved?: boolean;
  isPassportHandOvered?: boolean;
  isPassportCollected?: boolean;
  /** Row from before the employee's latest RV extension — read-only */
  isPreviousCycle?: boolean;
  residenceVisaExpiryDate?: string | null;
  [key: string]: unknown;
};

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25, 50];
const DEFAULT_PAGE_SIZE = 10;
const RV_VALIDITY_OPTIONS = ["1 Year", "2 Years", "3 Years"];

// Chosen with the RV stamp (Not Required unless changed): a 6-month RV whose balance
// period is stamped after SIS clearance
type BalancePeriodChoice = "REQUIRED" | "NOT_REQUIRED";
const BALANCE_PERIOD_OPTIONS: { value: BalancePeriodChoice; label: string }[] = [
  { value: "REQUIRED", label: "Required" },
  { value: "NOT_REQUIRED", label: "Not Required" },
];

type DepUploadFields = {
  paymentSlip: File | null;
  rvStamp: File | null;
  rvIssuedDate: string;
  rvExpiryDate: string;
  rvValidityPeriod: string;
  rvVisaNumber: string;
  rvPaymentDate: string;
  balancePeriodStatus: BalancePeriodChoice;
};

interface RvRequestBatchViewPageProps {
  batchId: string;
  requestNo?: string;
  readOnly?: boolean;
  batchType?: string;
}

export default function RvRequestBatchViewPage({
  batchId,
  requestNo = "—",
  readOnly = false,
  batchType,
}: RvRequestBatchViewPageProps) {
  const basePath = useVisaBasePath();
  const [candidates, setCandidates] = useState<RvRequestCandidate[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [documentFilter, setDocumentFilter] = useState<DocumentFilter>("all");
  const [uploadTarget, setUploadTarget] = useState<RvRequestCandidate | null>(
    null
  );
  const [paymentTarget, setPaymentTarget] = useState<RvRequestCandidate | null>(null);
  const [uploading, setUploading] = useState(false);
  const [paymentUploading, setPaymentUploading] = useState(false);
  const [generatingContractId, setGeneratingContractId] = useState<
    string | null
  >(null);
  const [viewingContractId, setViewingContractId] = useState<string | null>(null);
  const [handoverId, setHandoverId] = useState<string | null>(null);
  const [paymentSlipFile, setPaymentSlipFile] = useState<File | null>(null);
  const [rvStampFile, setRvStampFile] = useState<File | null>(null);
  const [depFiles, setDepFiles] = useState<Record<string, DepUploadFields>>({});
  const [rvAppType, setRvAppType] = useState("FIRST_ISSUANCE");
  const [rvIssuedDate, setRvIssuedDate] = useState("");
  const [rvPaymentDate, setRvPaymentDate] = useState("");
  const [rvValidityPeriod, setRvValidityPeriod] = useState("");
  const [rvExpiryDate, setRvExpiryDate] = useState("");
  const [rvVisaNumber, setRvVisaNumber] = useState("");
  const [rvBalancePeriod, setRvBalancePeriod] = useState<BalancePeriodChoice>("NOT_REQUIRED");
  const [activeDropzone, setActiveDropzone] = useState<
    | { kind: "mainPaymentSlip" }
    | { kind: "depPaymentSlip"; depId: string; depName: string }
    | null
  >(null);

  // ── Per-dependant document/payment/handover (DEPENDANT batches) ────────
  const [depDocTarget, setDepDocTarget] = useState<ViItem | null>(null);
  const [depDocRvAppType, setDepDocRvAppType] = useState("FIRST_ISSUANCE");
  const [depDocIssuedDate, setDepDocIssuedDate] = useState("");
  const [depDocExpiryDate, setDepDocExpiryDate] = useState("");
  const [depDocValidityPeriod, setDepDocValidityPeriod] = useState("");
  const [depDocVisaNumber, setDepDocVisaNumber] = useState("");
  const [depDocBalancePeriod, setDepDocBalancePeriod] = useState<BalancePeriodChoice>("NOT_REQUIRED");
  const [depDocStampFile, setDepDocStampFile] = useState<File | null>(null);
  const [depDocUploading, setDepDocUploading] = useState(false);

  const [depPayTarget, setDepPayTarget] = useState<ViItem | null>(null);
  const [depPayDate, setDepPayDate] = useState("");
  const [depPaySlipFile, setDepPaySlipFile] = useState<File | null>(null);
  const [depPayUploading, setDepPayUploading] = useState(false);

  const [depHandoverId, setDepHandoverId] = useState<string | null>(null);

  const [dieTarget, setDieTarget] = useState<{ visaImmigrationId: string; name: string } | null>(null);
  const [dieDate, setDieDate] = useState("");
  const [dieSaving, setDieSaving] = useState(false);

  const normalizedBatchType = batchType?.trim().toUpperCase();
  const isEmployeeBatch = normalizedBatchType === "EMPLOYEE";
  const isDependantBatch = normalizedBatchType === "DEPENDANT";

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRvRequestBatchEmployees(batchId, page, limit, batchType);
      const d = (
        res as {
          success?: boolean;
          data?: {
            employees?: RvRequestCandidate[];
            totalCount?: number;
          };
        }
      )?.data;
      const items = Array.isArray(d?.employees) ? d.employees : [];
      setCandidates(items);
      setTotalCount(d?.totalCount ?? 0);
    } catch {
      toast.error("Failed to load employees");
      setCandidates([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [batchId, page, limit]);

  // ── RV form helpers ───────────────────────────────────────────────────
  const calcValidityMonths = (start?: string | null, end?: string | null) => {
    if (!start || !end) return 0;
    const s = new Date(start), e = new Date(end);
    return (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  };

  const formatValidity = (months: number) => {
    if (months <= 0) return "";
    const y = Math.floor(months / 12), m = months % 12;
    if (y > 0 && m === 0) return `${y} Year${y > 1 ? "s" : ""}`;
    if (y > 0) return `${y} Year${y > 1 ? "s" : ""} ${m} Month${m > 1 ? "s" : ""}`;
    return `${months} Month${months > 1 ? "s" : ""}`;
  };

  /** Format total years of contract period from commencement to end date */
  const formatContractPeriodYears = (c: RvRequestCandidate) => {
    const start = c.commencementDate ?? (c as any).candidate?.commencementDate;
    const end = c.contractEndDate ?? (c as any).candidate?.contractEndDate;
    if (!start || !end) return "—";
    const months = calcValidityMonths(start, end);
    if (months <= 0) return "—";
    const years = months / 12;
    if (years >= 1 && years % 1 === 0) return `${years} Year${years > 1 ? "s" : ""}`;
    if (years >= 1) return `${years.toFixed(1)} Years`;
    return formatValidity(months);
  };

  // Sync issued date to all dependants (deps share the same issued date as the employee)
  useEffect(() => {
    if (!uploadTarget) return;
    setDepFiles((prev) => {
      const updated = { ...prev };
      Object.keys(updated).forEach((depId) => {
        updated[depId] = { ...updated[depId], rvIssuedDate };
      });
      return updated;
    });
  }, [rvIssuedDate, uploadTarget]);

  useEffect(() => {
    if (batchId) {
      fetchCandidates();
    }
  }, [batchId, fetchCandidates]);

  const searchFiltered = search.trim()
    ? candidates.filter((c) => {
      const term = search.toLowerCase();
      const name = String(
        c.fullName ??
        c.nameWithInitials ??
        c.candidate?.fullName ??
        c.candidate?.nameWithInitials ??
        ""
      ).toLowerCase();
      const empId = String(
        c.employeeId ?? c.candidate?.employeeId ?? ""
      ).toLowerCase();
      const email = String(c.email ?? c.candidate?.email ?? "").toLowerCase();
      return (
        name.includes(term) || empId.includes(term) || email.includes(term)
      );
    })
    : candidates;

  /** Show Upload Documents when candidate hasn't uploaded RV docs yet */
  const canUploadDocuments = (c: RvRequestCandidate) =>
    !(c.hasDocumentsUploaded ?? false);

  /** Upload enabled when candidate can upload; show approval status for clarity */
  const isUploadEnabled = (c: RvRequestCandidate) => canUploadDocuments(c);

  const filteredCandidates = (() => {
    if (documentFilter === "pending") {
      return searchFiltered.filter((c) => canUploadDocuments(c));
    }
    if (documentFilter === "uploaded") {
      return searchFiltered.filter((c) => c.hasDocumentsUploaded ?? false);
    }
    return searchFiltered;
  })();

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const displayCandidates = filteredCandidates;

  const getName = (c: RvRequestCandidate) =>
    c.fullName ??
    c.nameWithInitials ??
    c.candidate?.fullName ??
    c.candidate?.nameWithInitials ??
    "—";
  const getDesignation = (c: RvRequestCandidate) =>
    (typeof c.designation === "object" && c.designation?.title) ??
    (typeof c.candidate?.designation === "object" &&
      c.candidate?.designation?.title) ??
    "—";

  const getEmployeeId = (c: RvRequestCandidate) => c.id ?? c.candidate?.id;

  const depHasDocsUploaded = (dep: ViItem) =>
    (dep.documents ?? []).some((d) => d.documentType === "RV-STAMP");
  const depHasPaymentUploaded = (dep: ViItem) =>
    (dep.documents ?? []).some((d) => d.documentType === "RV-PAY-SLIP");

  const handleSubmitUpload = async () => {
    if (!uploadTarget) return;
    if (!rvVisaNumber.trim()) {
      toast.error("Residence visa number is required");
      return;
    }
    if (!rvIssuedDate) {
      toast.error("RV issued date is required");
      return;
    }
    if (!rvExpiryDate) {
      toast.error("Visa expiry date is required");
      return;
    }
    if (rvExpiryDate <= rvIssuedDate) {
      toast.error("Visa expiry date must be after the issued date");
      return;
    }
    if (!rvValidityPeriod) {
      toast.error("Validity period is required");
      return;
    }
    if (!rvStampFile) {
      toast.error("RV stamped document is required");
      return;
    }
    // Validate dependants
    const deps = isEmployeeBatch
      ? []
      : (uploadTarget.visaImmigration ?? []).filter(
          (vi) => vi.relationWithCandidate !== "SELF"
        );
    for (const dep of deps) {
      const df = depFiles[dep.id];
      const depName = dep.passportFullName ?? "Dependant";
      if (!df?.rvVisaNumber?.trim()) {
        toast.error(`Visa number is required for ${depName}`);
        return;
      }
      if (!df?.rvExpiryDate) {
        toast.error(`Visa expiry date is required for ${depName}`);
        return;
      }
      if (rvIssuedDate && df.rvExpiryDate <= rvIssuedDate) {
        toast.error(`Visa expiry date must be after the issued date for ${depName}`);
        return;
      }
      if (!df?.rvValidityPeriod) {
        toast.error(`Validity period is required for ${depName}`);
        return;
      }
      if (!df?.rvStamp) {
        toast.error(`RV stamped document is required for ${depName}`);
        return;
      }
    }
    const employeeId = getEmployeeId(uploadTarget);
    if (!employeeId) {
      toast.error("Employee ID not found");
      return;
    }
    setUploading(true);
    try {
      // Upload main employee documents
      const res = await updateRvPayment(employeeId, {
        rvStamp: rvStampFile ?? undefined,
        residenceVisaApplicationType: rvAppType,
        residenceVisaIssuedDate: rvIssuedDate || undefined,
        residenceVisaValidityPeriod: rvValidityPeriod || undefined,
        residenceVisaExpiryDate: rvExpiryDate || undefined,
        residenceVisaNumber: rvVisaNumber || undefined,
        balancePeriodStatus: rvBalancePeriod,
      });
      if (!res.success) {
        toast.error(res.message ?? "Main employee upload failed");
        return;
      }

      // Upload dependant documents
      const depEntries = Object.entries(depFiles).filter(([, f]) => f.rvStamp);
      for (const [visaImmigrationId, f] of depEntries) {
        const res = await updateDependantRvPayment(visaImmigrationId, {
          rvStamp: f.rvStamp ?? undefined,
          residenceVisaApplicationType: rvAppType,
          residenceVisaIssuedDate: rvIssuedDate || f.rvIssuedDate || undefined,
          residenceVisaValidityPeriod: f.rvValidityPeriod || undefined,
          residenceVisaExpiryDate: f.rvExpiryDate || undefined,
          residenceVisaNumber: f.rvVisaNumber || undefined,
          balancePeriodStatus: f.balancePeriodStatus,
        });
        if (!res.success) {
          toast.error(res.message ?? `Dependant upload failed`);
          return;
        }
      }

      toast.success("Documents uploaded successfully");
      closeUploadModal();
      fetchCandidates();
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const closeUploadModal = () => {
    setUploadTarget(null);
    setRvStampFile(null);
    setDepFiles({});
    setRvIssuedDate("");
    setRvValidityPeriod("");
    setRvExpiryDate("");
    setRvVisaNumber("");
    setRvBalancePeriod("NOT_REQUIRED");
    setActiveDropzone(null);
  };

  const openUploadDialog = (c: RvRequestCandidate) => {
    setUploadTarget(c);
    setRvStampFile(null);
    setRvBalancePeriod("NOT_REQUIRED");
    const initialDepFiles: Record<string, DepUploadFields> = {};
    if (!isEmployeeBatch) {
      (c.visaImmigration ?? [])
        .filter((vi) => vi.relationWithCandidate !== "SELF")
        .forEach((vi) => {
          initialDepFiles[vi.id] = { ...emptyDep(), rvVisaNumber: vi.residenceVisaNumber ?? "" };
        });
    }
    setDepFiles(initialDepFiles);
    const hasPreviousContract = !!(c.previousContractEndDate);
    setRvAppType(hasPreviousContract ? "EXTENSION" : "FIRST_ISSUANCE");
  };

  const openPaymentDialog = (c: RvRequestCandidate) => {
    setPaymentTarget(c);
    setPaymentSlipFile(null);
    setRvPaymentDate("");
    const initialDepFiles: Record<string, DepUploadFields> = {};
    if (!isEmployeeBatch) {
      (c.visaImmigration ?? [])
        .filter((vi) => vi.relationWithCandidate !== "SELF")
        .forEach((vi) => {
          initialDepFiles[vi.id] = emptyDep();
        });
    }
    setDepFiles(initialDepFiles);
    setActiveDropzone(null);
  };

  const closePaymentModal = () => {
    setPaymentTarget(null);
    setPaymentSlipFile(null);
    setRvPaymentDate("");
    setDepFiles({});
    setActiveDropzone(null);
  };

  const handleSubmitPayment = async () => {
    if (!paymentTarget) return;
    if (!rvPaymentDate) {
      toast.error("RV payment date is required");
      return;
    }
    if (!paymentSlipFile) {
      toast.error("Payment slip is required");
      return;
    }
    const deps = isEmployeeBatch
      ? []
      : (paymentTarget.visaImmigration ?? []).filter(
          (vi) => vi.relationWithCandidate !== "SELF"
        );
    for (const dep of deps) {
      const df = depFiles[dep.id];
      const depName = dep.passportFullName ?? "Dependant";
      if (!df?.rvPaymentDate) {
        toast.error(`RV payment date is required for ${depName}`);
        return;
      }
      if (!df?.paymentSlip) {
        toast.error(`Payment slip is required for ${depName}`);
        return;
      }
    }
    const employeeId = getEmployeeId(paymentTarget);
    if (!employeeId) {
      toast.error("Employee ID not found");
      return;
    }
    setPaymentUploading(true);
    try {
      const res = await updateRvPayment(employeeId, {
        paymentSlip: paymentSlipFile,
        residenceVisaPaymentDate: rvPaymentDate || undefined,
      });
      if (!res.success) {
        toast.error(res.message ?? "Payment upload failed");
        return;
      }

      const depEntries = Object.entries(depFiles).filter(([, f]) => f.paymentSlip);
      for (const [visaImmigrationId, f] of depEntries) {
        const res = await updateDependantRvPayment(visaImmigrationId, {
          paymentSlip: f.paymentSlip ?? undefined,
          residenceVisaPaymentDate: f.rvPaymentDate || undefined,
        });
        if (!res.success) {
          toast.error(res.message ?? `Dependant payment upload failed`);
          return;
        }
      }

      toast.success("Payment uploaded successfully");
      closePaymentModal();
      fetchCandidates();
    } catch {
      toast.error("Payment upload failed");
    } finally {
      setPaymentUploading(false);
    }
  };

  const emptyDep = (): DepUploadFields => ({ paymentSlip: null, rvStamp: null, rvIssuedDate: "", rvExpiryDate: "", rvValidityPeriod: "", rvVisaNumber: "", rvPaymentDate: "", balancePeriodStatus: "NOT_REQUIRED" });

  const setDepFile = (
    visaImmigrationId: string,
    field: "paymentSlip" | "rvStamp",
    file: File | null
  ) => {
    setDepFiles((prev) => ({
      ...prev,
      [visaImmigrationId]: { ...emptyDep(), ...prev[visaImmigrationId], [field]: file },
    }));
  };

  const setDepField = (depId: string, field: "rvVisaNumber" | "rvPaymentDate" | "rvExpiryDate" | "rvValidityPeriod" | "balancePeriodStatus", value: string) => {
    setDepFiles((prev) => ({
      ...prev,
      [depId]: { ...emptyDep(), ...prev[depId], [field]: value },
    }));
  };

  const openDepDocDialog = (dep: ViItem) => {
    setDepDocTarget(dep);
    setDepDocRvAppType("FIRST_ISSUANCE");
    setDepDocIssuedDate("");
    setDepDocExpiryDate("");
    setDepDocValidityPeriod("");
    setDepDocVisaNumber(dep.residenceVisaNumber ?? "");
    setDepDocBalancePeriod("NOT_REQUIRED");
    setDepDocStampFile(null);
  };

  const closeDepDocDialog = () => {
    setDepDocTarget(null);
    setDepDocStampFile(null);
  };

  const handleSubmitDepDoc = async () => {
    if (!depDocTarget) return;
    if (!depDocVisaNumber.trim()) {
      toast.error("Visa number is required");
      return;
    }
    if (!depDocIssuedDate) {
      toast.error("RV issued date is required");
      return;
    }
    if (!depDocExpiryDate) {
      toast.error("Visa expiry date is required");
      return;
    }
    if (depDocExpiryDate <= depDocIssuedDate) {
      toast.error("Visa expiry date must be after the issued date");
      return;
    }
    if (!depDocValidityPeriod) {
      toast.error("Validity period is required");
      return;
    }
    if (!depDocStampFile) {
      toast.error("RV stamped document is required");
      return;
    }
    setDepDocUploading(true);
    try {
      const res = await updateDependantRvPayment(depDocTarget.id, {
        rvStamp: depDocStampFile,
        residenceVisaApplicationType: depDocRvAppType,
        residenceVisaIssuedDate: depDocIssuedDate,
        residenceVisaValidityPeriod: depDocValidityPeriod,
        residenceVisaExpiryDate: depDocExpiryDate,
        residenceVisaNumber: depDocVisaNumber,
        balancePeriodStatus: depDocBalancePeriod,
      });
      if (!res.success) {
        toast.error(res.message ?? "Upload failed");
        return;
      }
      toast.success("Documents uploaded successfully");
      closeDepDocDialog();
      fetchCandidates();
    } catch {
      toast.error("Upload failed");
    } finally {
      setDepDocUploading(false);
    }
  };

  const openDepPayDialog = (dep: ViItem) => {
    setDepPayTarget(dep);
    setDepPayDate("");
    setDepPaySlipFile(null);
  };

  const closeDepPayDialog = () => {
    setDepPayTarget(null);
    setDepPaySlipFile(null);
  };

  const handleSubmitDepPay = async () => {
    if (!depPayTarget) return;
    if (!depPayDate) {
      toast.error("RV payment date is required");
      return;
    }
    if (!depPaySlipFile) {
      toast.error("Payment slip is required");
      return;
    }
    setDepPayUploading(true);
    try {
      const res = await updateDependantRvPayment(depPayTarget.id, {
        paymentSlip: depPaySlipFile,
        residenceVisaPaymentDate: depPayDate,
      });
      if (!res.success) {
        toast.error(res.message ?? "Payment upload failed");
        return;
      }
      toast.success("Payment uploaded successfully");
      closeDepPayDialog();
      fetchCandidates();
    } catch {
      toast.error("Payment upload failed");
    } finally {
      setDepPayUploading(false);
    }
  };

  const openDieDialog = (vi: ViItem, name: string) => {
    setDieTarget({ visaImmigrationId: vi.id, name });
    setDieDate("");
  };

  const handleSaveDieDate = async () => {
    if (!dieTarget) return;
    if (!dieDate) {
      toast.error("DIE submission date is required");
      return;
    }
    setDieSaving(true);
    try {
      const res = await setDieSubmissionDate(dieTarget.visaImmigrationId, dieDate);
      const penalty = res?.data?.penalty;
      const warning = res?.data?.warning;
      if (warning) {
        toast(`DIE submission date saved. ${warning}`, { icon: "⚠️", duration: 8000 });
      } else {
        toast.success(
          penalty
            ? `DIE submission date saved. Penalty: ${formatPenaltyAmount(penalty)} (${penalty.overdueDays} days overdue)`
            : "DIE submission date saved",
        );
      }
      setDieTarget(null);
      fetchCandidates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save DIE submission date");
    } finally {
      setDieSaving(false);
    }
  };

  const renderDieButton = (vi: ViItem | undefined, name: string, small = false) => {
    if (readOnly || !vi) return null;
    const saved = vi.passportDieSubmissionDate;
    // Saved once, never edited: show the date without opening the dialog
    if (saved) {
      return (
        <span
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-3 text-sm font-medium text-sky-700"
          title="DIE submission date can't be changed once saved"
        >
          <CalendarCheck className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />
          DIE: {formatShortDate(saved)}
        </span>
      );
    }
    return (
      <Button
        variant="outline"
        size="sm"
        className="gap-1.5 border-sky-200 text-sky-700 hover:bg-sky-50 hover:border-sky-300"
        onClick={() => openDieDialog(vi, name)}
        title="Add DIE submission date"
      >
        <CalendarCheck className={small ? "h-3.5 w-3.5" : "h-4 w-4"} />
        DIE Submission
      </Button>
    );
  };

  const handleDepHandover = async (dep: ViItem) => {
    setDepHandoverId(dep.id);
    try {
      const res = await markDependantRvPassportCollected(dep.id);
      if (res.success) {
        toast.success("Dependant marked as handed over");
        fetchCandidates();
      } else {
        toast.error(res.message ?? "Failed to mark handover");
      }
    } catch {
      toast.error("Failed to mark handover");
    } finally {
      setDepHandoverId(null);
    }
  };

  const renderDependantGroups = () => (
    <div className="divide-y divide-slate-100">
      {displayCandidates.map((c) => {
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
                  {getName(c)}
                  {c.employeeId ? ` (${c.employeeId})` : ""}
                </p>
                <p className="text-xs text-gray-500">{formatContractPeriodYears(c)}</p>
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
                    <TableHead className="text-center font-semibold text-slate-700">Docs</TableHead>
                    <TableHead className="text-center font-semibold text-slate-700">Payment</TableHead>
                    <TableHead className="text-center font-semibold text-slate-700">Handover</TableHead>
                    <TableHead className="text-right font-semibold text-slate-700">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dependents.map((dep) => {
                    const docsUploaded = depHasDocsUploaded(dep);
                    const paymentUploaded = depHasPaymentUploaded(dep);
                    const handedOver = dep.isPassportCollected ?? false;
                    return (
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
                        <TableCell className="text-center">
                          {docsUploaded ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200/60">
                              <FileCheck className="h-3 w-3" />
                              Uploaded
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/60">
                              Pending
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {paymentUploaded ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200/60">
                              <FileCheck className="h-3 w-3" />
                              Uploaded
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/60">
                              Pending
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {handedOver ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200/60">
                              <CheckCircle2 className="h-3 w-3" />
                              Handed Over
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/60">
                              Pending
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            {!readOnly && !docsUploaded && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5 border-slate-200 hover:border-violet-300 hover:bg-violet-50/50"
                                onClick={() => openDepDocDialog(dep)}
                              >
                                <FileUp className="h-3.5 w-3.5" />
                                Upload Documents
                              </Button>
                            )}
                            {!readOnly && !paymentUploaded && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300"
                                onClick={() => openDepPayDialog(dep)}
                              >
                                <HandCoins className="h-3.5 w-3.5" />
                                Upload Payment
                              </Button>
                            )}
                            {renderDieButton(dep, dep.passportFullName ?? "Dependant", true)}
                            {!readOnly && !handedOver && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                                onClick={() => handleDepHandover(dep)}
                                disabled={depHandoverId === dep.id}
                              >
                                {depHandoverId === dep.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <HandCoins className="h-3.5 w-3.5" />
                                )}
                                Handover
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        );
      })}
    </div>
  );

  const handleMarkPassportCollected = async (c: RvRequestCandidate) => {
    const candidateId = getEmployeeId(c);
    if (!candidateId) {
      toast.error("Candidate ID not found");
      return;
    }
    setHandoverId(candidateId);
    try {
      const res = await markPassportCollected(candidateId);
      if (res.success) {
        toast.success("Passport marked as collected");
        fetchCandidates();
      } else {
        toast.error(res.message ?? "Failed to mark passport collected");
      }
    } catch {
      toast.error("Failed to mark passport collected");
    } finally {
      setHandoverId(null);
    }
  };

  const handleGenerateContract = async (c: RvRequestCandidate) => {
    const employeeId = getEmployeeId(c);
    if (!employeeId) {
      toast.error("Employee ID not found");
      return;
    }
    setGeneratingContractId(employeeId);
    try {
      const res = await generateGeneralContract(employeeId);
      if (res.success) {
        toast.success("General contract generated successfully");
        fetchCandidates();
      } else {
        toast.error(res.message ?? "Failed to generate contract");
      }
    } catch {
      toast.error("Failed to generate contract");
    } finally {
      setGeneratingContractId(null);
    }
  };

  const handleViewContract = async (c: RvRequestCandidate) => {
    const employeeId = getEmployeeId(c);
    if (!employeeId) {
      toast.error("Employee ID not found");
      return;
    }
    setViewingContractId(employeeId);
    try {
      const res = await getGeneralContractFileKey(employeeId);
      if (res.success && res.fileKey) {
        const url = await viewDocumentByKey(res.fileKey);
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        toast.error(res.message ?? "Failed to get contract");
      }
    } catch {
      toast.error("Failed to view contract");
    } finally {
      setViewingContractId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px]">
      <Dialog
        open={!!uploadTarget && !activeDropzone}
        onOpenChange={(open) => {
          if (!open && !uploading) closeUploadModal();
        }}
      >
        <DialogContent
          className="sm:max-w-lg bg-white rounded-2xl shadow-xl border-0"
          showCloseButton={!uploading}
        >
          <DialogHeader className="pb-4">
            <DialogTitle className="text-lg">Upload Documents</DialogTitle>
            {uploadTarget && (
              <p className="text-sm font-normal text-slate-500 mt-0.5 flex items-center gap-1.5">
                <User className="h-4 w-4 shrink-0" />
                {getName(uploadTarget)}
              </p>
            )}
          </DialogHeader>
          <div className="space-y-6 py-2 max-h-[65vh] overflow-y-auto pr-1">
            {/* RV Visa Details */}
            <div className="space-y-4 rounded-xl border border-violet-100 bg-violet-50/30 p-4">
              <p className="text-sm font-semibold text-violet-700">Residence Visa Details</p>
              {/* Application Type */}
              <div className="space-y-1.5">
                <Label className="text-sm text-slate-700">Application Type</Label>
                <Select value={rvAppType} disabled>
                  <SelectTrigger className="h-9 bg-slate-50 border-slate-200 text-slate-500 cursor-not-allowed">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FIRST_ISSUANCE">First Issuance</SelectItem>
                    <SelectItem value="EXTENSION">Extension</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {/* Issued Date */}
              <div className="space-y-1.5">
                <Label htmlFor="rv-issued-date" className="text-sm text-slate-700">
                  RV Issued Date <span className="text-red-500">*</span>
                </Label>
                <input
                  id="rv-issued-date"
                  type="date"
                  value={rvIssuedDate}
                  onChange={(e) => setRvIssuedDate(e.target.value)}
                  disabled={uploading}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
                />
              </div>
              {/* Validity Period */}
              <div className="space-y-1.5">
                <Label className="text-sm text-slate-700">
                  Validity Period <span className="text-red-500">*</span>
                </Label>
                <Select value={rvValidityPeriod} onValueChange={setRvValidityPeriod} disabled={uploading}>
                  <SelectTrigger className="h-9 bg-white border-slate-200">
                    <SelectValue placeholder="Select validity period" />
                  </SelectTrigger>
                  <SelectContent>
                    {RV_VALIDITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {/* Balance Period */}
              <div className="space-y-1.5">
                <Label className="text-sm text-slate-700">
                  Balance Period
                </Label>
                <Select
                  value={rvBalancePeriod}
                  onValueChange={(v) => setRvBalancePeriod(v as BalancePeriodChoice)}
                  disabled={uploading}
                >
                  <SelectTrigger className="h-9 bg-white border-slate-200">
                    <SelectValue placeholder="Select balance period" />
                  </SelectTrigger>
                  <SelectContent>
                    {BALANCE_PERIOD_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-500">
                  Required when this RV is issued for 6 months and the balance period is stamped after SIS clearance.
                </p>
              </div>
              {/* Expiry Date (user input) */}
              <div className="space-y-1.5">
                <Label htmlFor="rv-expiry-date" className="text-sm text-slate-700">
                  Visa Expiry Date <span className="text-red-500">*</span>
                </Label>
                <input
                  id="rv-expiry-date"
                  type="date"
                  value={rvExpiryDate}
                  min={rvIssuedDate || undefined}
                  onChange={(e) => setRvExpiryDate(e.target.value)}
                  disabled={uploading}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
                />
              </div>
              {/* Visa Number */}
              <div className="space-y-1.5">
                <Label htmlFor="rv-visa-number" className="text-sm text-slate-700">
                  Visa Number <span className="text-red-500">*</span>
                </Label>
                <input
                  id="rv-visa-number"
                  type="text"
                  value={rvVisaNumber}
                  onChange={(e) => setRvVisaNumber(e.target.value)}
                  disabled={uploading}
                  placeholder="Enter visa number"
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
                />
              </div>
              {/* RV Stamped */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2 text-slate-700">
                  <Stamp className="h-4 w-4 text-violet-600" />
                  RV Stamped <span className="text-red-500">*</span>
                </Label>
                <label
                  className={`
                    flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed
                    px-6 py-6 cursor-pointer transition-all
                    ${rvStampFile
                      ? "border-violet-300 bg-violet-50/50"
                      : "border-slate-200 hover:border-violet-300 hover:bg-slate-50/50"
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
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-100">
                        <Stamp className="h-5 w-5 text-violet-600" />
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

            {/* Dependant Documents */}
            {!isEmployeeBatch && (uploadTarget?.visaImmigration ?? []).filter(
              (vi) => vi.relationWithCandidate !== "SELF"
            ).length > 0 && (
                <div className="space-y-4 pt-2 border-t border-slate-100">
                  <p className="text-sm font-medium text-slate-700 flex items-center gap-2">
                    <Users className="h-4 w-4 text-violet-500" />
                    Dependants
                  </p>
                  {(uploadTarget?.visaImmigration ?? [])
                    .filter((vi) => vi.relationWithCandidate !== "SELF")
                    .map((dep) => {
                      const df = depFiles[dep.id] ?? emptyDep();
                      return (
                        <div key={dep.id} className="rounded-xl border border-violet-100 bg-violet-50/30 p-3 space-y-3">
                          <p className="text-xs font-semibold text-violet-700">
                            {dep.passportFullName ?? "—"}
                            {dep.relationWithCandidate && (
                              <span className="ml-1.5 font-normal text-slate-500">
                                · {dep.relationWithCandidate}
                              </span>
                            )}
                          </p>
                          {/* Dep RV Visa Details */}
                          <div className="space-y-2 rounded-lg border border-violet-100 bg-white p-2.5">
                            <p className="text-[11px] font-semibold text-violet-600 uppercase tracking-wide">Visa Details</p>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <Label className="text-xs text-slate-600">RV Issued Date</Label>
                                <div className="w-full h-8 rounded-md border border-slate-200 bg-slate-50 px-2 flex items-center text-xs text-slate-500">
                                  {rvIssuedDate
                                    ? new Date(rvIssuedDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                                    : <span className="text-slate-400 italic">Same as employee</span>}
                                </div>
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs text-slate-600">Visa Expiry Date <span className="text-red-500">*</span></Label>
                                <input
                                  type="date"
                                  value={df.rvExpiryDate}
                                  min={rvIssuedDate || undefined}
                                  onChange={(e) => setDepField(dep.id, "rvExpiryDate", e.target.value)}
                                  disabled={uploading}
                                  className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-violet-400 disabled:opacity-60"
                                />
                              </div>
                              <div className="col-span-2 space-y-1">
                                <Label className="text-xs text-slate-600">Validity Period <span className="text-red-500">*</span></Label>
                                <Select
                                  value={df.rvValidityPeriod}
                                  onValueChange={(v) => setDepField(dep.id, "rvValidityPeriod", v)}
                                  disabled={uploading}
                                >
                                  <SelectTrigger className="h-8 bg-white border-slate-200 text-xs">
                                    <SelectValue placeholder="Select validity period" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {RV_VALIDITY_OPTIONS.map((opt) => (
                                      <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="col-span-2 space-y-1">
                                <Label className="text-xs text-slate-600">Balance Period</Label>
                                <Select
                                  value={df.balancePeriodStatus}
                                  onValueChange={(v) => setDepField(dep.id, "balancePeriodStatus", v)}
                                  disabled={uploading}
                                >
                                  <SelectTrigger className="h-8 bg-white border-slate-200 text-xs">
                                    <SelectValue placeholder="Select balance period" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {BALANCE_PERIOD_OPTIONS.map((opt) => (
                                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="col-span-2 space-y-1">
                                <Label className="text-xs text-slate-600">Visa Number <span className="text-red-500">*</span></Label>
                                <input
                                  type="text"
                                  value={(depFiles[dep.id] ?? emptyDep()).rvVisaNumber}
                                  onChange={(e) => setDepField(dep.id, "rvVisaNumber", e.target.value)}
                                  disabled={uploading}
                                  placeholder="Enter visa number"
                                  className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-violet-400 disabled:opacity-60"
                                />
                              </div>
                            </div>
                            {/* Dep RV Stamp */}
                            <div className="space-y-1.5">
                              <Label className="text-xs flex items-center gap-1.5 text-slate-600">
                                <Stamp className="h-3.5 w-3.5 text-violet-500" />
                                RV Stamped <span className="text-red-500">*</span>
                              </Label>
                              <label
                                className={`flex items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 cursor-pointer transition-all text-xs
                                ${df.rvStamp ? "border-violet-300 bg-violet-50" : "border-slate-200 hover:border-violet-300 hover:bg-slate-50"}
                                ${uploading ? "pointer-events-none opacity-70" : ""}`}
                              >
                                <input
                                  type="file"
                                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                                  onChange={(e) => setDepFile(dep.id, "rvStamp", e.target.files?.[0] ?? null)}
                                  disabled={uploading}
                                  className="hidden"
                                />
                                {df.rvStamp ? (
                                  <>
                                    <Stamp className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                                    <span className="truncate flex-1 text-slate-700">{df.rvStamp.name}</span>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-5 w-5 shrink-0 text-slate-400 hover:text-red-600"
                                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDepFile(dep.id, "rvStamp", null); }}
                                    >
                                      <X className="h-3 w-3" />
                                    </Button>
                                  </>
                                ) : (
                                  <>
                                    <FileUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                    <span className="text-slate-500">Click to browse</span>
                                  </>
                                )}
                              </label>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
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
              disabled={uploading || !rvVisaNumber.trim() || !rvIssuedDate || !rvExpiryDate || !rvValidityPeriod || !rvStampFile}
              className="bg-violet-600 hover:bg-violet-700"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Documents
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Payment modal ───────────────────────────────────────────── */}
      <Dialog
        open={!!paymentTarget && !activeDropzone}
        onOpenChange={(open) => {
          if (!open && !paymentUploading) closePaymentModal();
        }}
      >
        <DialogContent
          className="sm:max-w-md bg-white rounded-2xl shadow-xl border-0"
          showCloseButton={!paymentUploading}
        >
          <DialogHeader className="pb-4">
            <DialogTitle className="text-lg">Upload Payment</DialogTitle>
            {paymentTarget && (
              <p className="text-sm font-normal text-slate-500 mt-0.5 flex items-center gap-1.5">
                <User className="h-4 w-4 shrink-0" />
                {getName(paymentTarget)}
              </p>
            )}
          </DialogHeader>
          <div className="space-y-5 py-2 max-h-[65vh] overflow-y-auto pr-1">
            {/* Main employee payment */}
            <div className="space-y-4 rounded-xl border border-emerald-100 bg-emerald-50/30 p-4">
              <p className="text-sm font-semibold text-emerald-700">Payment Details</p>
              <div className="space-y-1.5">
                <Label htmlFor="pay-payment-date" className="text-sm text-slate-700">
                  RV Payment Date <span className="text-red-500">*</span>
                </Label>
                <input
                  id="pay-payment-date"
                  type="date"
                  value={rvPaymentDate}
                  onChange={(e) => setRvPaymentDate(e.target.value)}
                  disabled={paymentUploading}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:opacity-60"
                />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-2 text-slate-700">
                  <FileText className="h-4 w-4 text-emerald-600" />
                  Payment Slip <span className="text-red-500">*</span>
                </Label>
                {paymentSlipFile ? (
                  <div className="flex items-center gap-3 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100">
                      <FileText className="h-5 w-5 text-emerald-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-700 truncate" title={paymentSlipFile.name}>
                        {paymentSlipFile.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveDropzone({ kind: "mainPaymentSlip" })}
                        disabled={paymentUploading}
                        className="text-xs text-emerald-600 hover:underline disabled:opacity-50"
                      >
                        Replace
                      </button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-slate-400 hover:text-red-600"
                      onClick={() => setPaymentSlipFile(null)}
                      disabled={paymentUploading}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveDropzone({ kind: "mainPaymentSlip" })}
                    disabled={paymentUploading}
                    className="w-full flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 px-6 py-6 hover:border-emerald-300 hover:bg-slate-50/50 transition-all disabled:pointer-events-none disabled:opacity-70"
                  >
                    <FileUp className="h-10 w-10 text-slate-400" />
                    <span className="text-sm font-medium text-slate-600">Click to open PDF editor</span>
                    <span className="text-xs text-slate-400">PDF only</span>
                  </button>
                )}
              </div>
            </div>

            {/* Dependant payment details */}
            {!isEmployeeBatch && (paymentTarget?.visaImmigration ?? []).filter(
              (vi) => vi.relationWithCandidate !== "SELF"
            ).length > 0 && (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <p className="text-sm font-medium text-slate-700 flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-500" />
                  Dependants
                </p>
                {(paymentTarget?.visaImmigration ?? [])
                  .filter((vi) => vi.relationWithCandidate !== "SELF")
                  .map((dep) => {
                    const df = depFiles[dep.id] ?? emptyDep();
                    return (
                      <div key={dep.id} className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-3 space-y-3">
                        <p className="text-xs font-semibold text-emerald-700">
                          {dep.passportFullName ?? "—"}
                          {dep.relationWithCandidate && (
                            <span className="ml-1.5 font-normal text-slate-500">· {dep.relationWithCandidate}</span>
                          )}
                        </p>
                        <div className="space-y-1">
                          <Label className="text-xs text-slate-600">RV Payment Date <span className="text-red-500">*</span></Label>
                          <input
                            type="date"
                            value={df.rvPaymentDate}
                            onChange={(e) => setDepField(dep.id, "rvPaymentDate", e.target.value)}
                            disabled={paymentUploading}
                            className="w-full h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-400 disabled:opacity-60"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs flex items-center gap-1.5 text-slate-600">
                            <FileText className="h-3.5 w-3.5 text-emerald-500" />
                            Payment Slip <span className="text-red-500">*</span>
                          </Label>
                          {df.paymentSlip ? (
                            <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                              <span className="truncate flex-1 text-slate-700">{df.paymentSlip.name}</span>
                              <button
                                type="button"
                                onClick={() => setActiveDropzone({ kind: "depPaymentSlip", depId: dep.id, depName: dep.passportFullName ?? "" })}
                                disabled={paymentUploading}
                                className="text-emerald-600 hover:underline disabled:opacity-50 shrink-0"
                              >
                                Replace
                              </button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-5 w-5 shrink-0 text-slate-400 hover:text-red-600"
                                onClick={() => setDepFile(dep.id, "paymentSlip", null)}
                                disabled={paymentUploading}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveDropzone({ kind: "depPaymentSlip", depId: dep.id, depName: dep.passportFullName ?? "" })}
                              disabled={paymentUploading}
                              className="w-full flex items-center gap-2 rounded-lg border border-dashed border-slate-200 px-3 py-2.5 text-xs hover:border-emerald-300 hover:bg-slate-50 transition-all disabled:pointer-events-none disabled:opacity-70"
                            >
                              <FileUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="text-slate-500">Click to open PDF editor</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-6 mt-2">
            <Button variant="outline" onClick={closePaymentModal} disabled={paymentUploading}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitPayment}
              disabled={paymentUploading || !rvPaymentDate || !paymentSlipFile}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {paymentUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Payment
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── PDF dropzone for employee payment slip ─────────────────── */}
      {activeDropzone?.kind === "mainPaymentSlip" && (
        <PDFUploadDropzone
          title="Upload Payment Slip"
          onSave={async (blob) => {
            const target = paymentTarget ?? uploadTarget;
            const name = target ? getName(target).replace(/\s+/g, "-") : "employee";
            setPaymentSlipFile(new File([blob], `payment-slip-${name}.pdf`, { type: "application/pdf" }));
          }}
          onSaveDone={() => setActiveDropzone(null)}
          onClose={() => setActiveDropzone(null)}
        />
      )}

      {/* ── PDF dropzone for dependant payment slip ────────────────── */}
      {activeDropzone?.kind === "depPaymentSlip" && (
        <PDFUploadDropzone
          title={`Payment Slip — ${activeDropzone.depName || "Dependant"}`}
          onSave={async (blob) => {
            const name = (activeDropzone.depName || "dependant").replace(/\s+/g, "-");
            const file = new File([blob], `payment-slip-${name}.pdf`, { type: "application/pdf" });
            setDepFile(activeDropzone.depId, "paymentSlip", file);
          }}
          onSaveDone={() => setActiveDropzone(null)}
          onClose={() => setActiveDropzone(null)}
        />
      )}

      {/* ── Per-dependant Upload Documents dialog ──────────────────── */}
      <Dialog
        open={!!depDocTarget}
        onOpenChange={(open) => {
          if (!open && !depDocUploading) closeDepDocDialog();
        }}
      >
        <DialogContent
          className="sm:max-w-md bg-white rounded-2xl shadow-xl border-0"
          showCloseButton={!depDocUploading}
        >
          <DialogHeader className="pb-4">
            <DialogTitle className="text-lg">Upload Documents</DialogTitle>
            {depDocTarget && (
              <p className="text-sm font-normal text-slate-500 mt-0.5 flex items-center gap-1.5">
                <User className="h-4 w-4 shrink-0" />
                {depDocTarget.passportFullName ?? "Dependant"}
                {depDocTarget.relationWithCandidate && (
                  <span className="text-slate-400">
                    · {depDocTarget.relationWithCandidate}
                  </span>
                )}
              </p>
            )}
          </DialogHeader>
          <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <Label className="text-sm text-slate-700">Application Type</Label>
              <Select value={depDocRvAppType} onValueChange={setDepDocRvAppType}>
                <SelectTrigger className="h-9 border-slate-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FIRST_ISSUANCE">First Issuance</SelectItem>
                  <SelectItem value="EXTENSION">Extension</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm text-slate-700">
                RV Issued Date <span className="text-red-500">*</span>
              </Label>
              <input
                type="date"
                value={depDocIssuedDate}
                onChange={(e) => setDepDocIssuedDate(e.target.value)}
                disabled={depDocUploading}
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm text-slate-700">
                Validity Period <span className="text-red-500">*</span>
              </Label>
              <Select value={depDocValidityPeriod} onValueChange={setDepDocValidityPeriod} disabled={depDocUploading}>
                <SelectTrigger className="h-9 bg-white border-slate-200">
                  <SelectValue placeholder="Select validity period" />
                </SelectTrigger>
                <SelectContent>
                  {RV_VALIDITY_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm text-slate-700">
                Balance Period
              </Label>
              <Select
                value={depDocBalancePeriod}
                onValueChange={(v) => setDepDocBalancePeriod(v as BalancePeriodChoice)}
                disabled={depDocUploading}
              >
                <SelectTrigger className="h-9 bg-white border-slate-200">
                  <SelectValue placeholder="Select balance period" />
                </SelectTrigger>
                <SelectContent>
                  {BALANCE_PERIOD_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500">
                Required when this RV is issued for 6 months and the balance period is stamped after SIS clearance.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm text-slate-700">
                Visa Expiry Date <span className="text-red-500">*</span>
              </Label>
              <input
                type="date"
                value={depDocExpiryDate}
                min={depDocIssuedDate || undefined}
                onChange={(e) => setDepDocExpiryDate(e.target.value)}
                disabled={depDocUploading}
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm text-slate-700">
                Visa Number <span className="text-red-500">*</span>
              </Label>
              <input
                type="text"
                value={depDocVisaNumber}
                onChange={(e) => setDepDocVisaNumber(e.target.value)}
                disabled={depDocUploading}
                placeholder="Enter visa number"
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2 text-slate-700">
                <Stamp className="h-4 w-4 text-violet-600" />
                RV Stamped <span className="text-red-500">*</span>
              </Label>
              <label
                className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-6 cursor-pointer transition-all
                ${depDocStampFile ? "border-violet-300 bg-violet-50/50" : "border-slate-200 hover:border-violet-300 hover:bg-slate-50/50"}
                ${depDocUploading ? "pointer-events-none opacity-70" : ""}`}
              >
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setDepDocStampFile(e.target.files?.[0] ?? null)}
                  disabled={depDocUploading}
                  className="hidden"
                />
                {depDocStampFile ? (
                  <div className="flex items-center gap-3 w-full max-w-full">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-100">
                      <Stamp className="h-5 w-5 text-violet-600" />
                    </div>
                    <span className="text-sm font-medium text-slate-700 truncate flex-1" title={depDocStampFile.name}>
                      {depDocStampFile.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-slate-400 hover:text-red-600"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDepDocStampFile(null);
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <FileUp className="h-10 w-10 text-slate-400" />
                    <span className="text-sm font-medium text-slate-600">Click to browse or drag file</span>
                    <span className="text-xs text-slate-400">PDF, JPG, PNG, WebP</span>
                  </>
                )}
              </label>
            </div>
          </div>
          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-6 mt-2">
            <Button variant="outline" onClick={closeDepDocDialog} disabled={depDocUploading}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitDepDoc}
              disabled={
                depDocUploading ||
                !depDocVisaNumber.trim() ||
                !depDocIssuedDate ||
                !depDocExpiryDate ||
                !depDocValidityPeriod ||
                !depDocStampFile
              }
              className="bg-violet-600 hover:bg-violet-700"
            >
              {depDocUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Documents
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIE submission date dialog ──────────────────────────── */}
      <Dialog open={!!dieTarget} onOpenChange={(open) => { if (!open && !dieSaving) setDieTarget(null); }}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-lg">DIE Submission Date</DialogTitle>
            {dieTarget && (
              <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-1">
                <User className="h-3.5 w-3.5" />
                {dieTarget.name}
              </p>
            )}
          </DialogHeader>
          <div className="space-y-1.5 py-2">
            <Label htmlFor="die-submission-date" className="text-sm text-slate-700">
              Date the passport was submitted to DIE <span className="text-red-500">*</span>
            </Label>
            <input
              id="die-submission-date"
              type="date"
              value={dieDate}
              max={todayDateInput()}
              onChange={(e) => setDieDate(e.target.value)}
              disabled={dieSaving}
              className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
            />
            <p className="text-xs text-slate-500">
              Used to calculate the overstay penalty. Once saved, it cannot be changed.
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDieTarget(null)} disabled={dieSaving}>
              Cancel
            </Button>
            <Button onClick={handleSaveDieDate} disabled={dieSaving || !dieDate} className="gap-2">
              {dieSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Per-dependant Upload Payment dialog ────────────────────── */}
      <Dialog
        open={!!depPayTarget}
        onOpenChange={(open) => {
          if (!open && !depPayUploading) closeDepPayDialog();
        }}
      >
        <DialogContent
          className="sm:max-w-md bg-white rounded-2xl shadow-xl border-0"
          showCloseButton={!depPayUploading}
        >
          <DialogHeader className="pb-4">
            <DialogTitle className="text-lg">Upload Payment</DialogTitle>
            {depPayTarget && (
              <p className="text-sm font-normal text-slate-500 mt-0.5 flex items-center gap-1.5">
                <User className="h-4 w-4 shrink-0" />
                {depPayTarget.passportFullName ?? "Dependant"}
                {depPayTarget.relationWithCandidate && (
                  <span className="text-slate-400">
                    · {depPayTarget.relationWithCandidate}
                  </span>
                )}
              </p>
            )}
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm text-slate-700">
                RV Payment Date <span className="text-red-500">*</span>
              </Label>
              <input
                type="date"
                value={depPayDate}
                onChange={(e) => setDepPayDate(e.target.value)}
                disabled={depPayUploading}
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:opacity-60"
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2 text-slate-700">
                <FileText className="h-4 w-4 text-emerald-600" />
                Payment Slip <span className="text-red-500">*</span>
              </Label>
              {depPaySlipFile ? (
                <div className="flex items-center gap-3 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100">
                    <FileText className="h-5 w-5 text-emerald-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-700 truncate" title={depPaySlipFile.name}>
                      {depPaySlipFile.name}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-slate-400 hover:text-red-600"
                    onClick={() => setDepPaySlipFile(null)}
                    disabled={depPayUploading}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <label
                  className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-6 cursor-pointer transition-all
                  border-slate-200 hover:border-emerald-300 hover:bg-slate-50/50
                  ${depPayUploading ? "pointer-events-none opacity-70" : ""}`}
                >
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => setDepPaySlipFile(e.target.files?.[0] ?? null)}
                    disabled={depPayUploading}
                    className="hidden"
                  />
                  <FileUp className="h-10 w-10 text-slate-400" />
                  <span className="text-sm font-medium text-slate-600">Click to browse or drag file</span>
                  <span className="text-xs text-slate-400">PDF, JPG, PNG, WebP</span>
                </label>
              )}
            </div>
          </div>
          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-6 mt-2">
            <Button variant="outline" onClick={closeDepPayDialog} disabled={depPayUploading}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitDepPay}
              disabled={depPayUploading || !depPayDate || !depPaySlipFile}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {depPayUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Payment
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" asChild className="gap-1.5 -ml-2 text-slate-600 hover:text-violet-700 hover:bg-violet-50/50">
            <Link href={`${basePath}/rv-request-batch`}>
              <ArrowLeft className="h-4 w-4" />
              Back to RV Request Batches
            </Link>
          </Button>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-100 to-violet-50 ring-1 ring-violet-200/50">
            <FileCheck className="h-6 w-6 text-violet-600" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              Employee Details
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Request No: <span className="font-medium text-slate-700">{requestNo}</span>
              <span className="mx-2 text-slate-300">·</span>
              <span>{totalCount} employees</span>
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchCandidates}
          disabled={loading}
          className="gap-2 shrink-0 rounded-lg border-slate-200 hover:border-violet-300 hover:bg-violet-50/50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200/80 bg-gradient-to-r from-slate-50 to-violet-50/30 px-6 py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100">
                <User className="h-4.5 w-4.5 text-violet-600" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-800">
                  Employees in this batch
                </h2>
                {(documentFilter !== "all" || search.trim()) && (
                  <span className="text-xs text-slate-500 mt-0.5 block">
                    Showing {displayCandidates.length} of {searchFiltered.length} employees
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
              <Select
                value={documentFilter}
                onValueChange={(v) => setDocumentFilter(v as DocumentFilter)}
              >
                <SelectTrigger size="sm" className="w-full sm:w-48 h-9 rounded-lg border-slate-200 bg-white">
                  <Filter className="h-4 w-4 text-slate-500 shrink-0" />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All employees</SelectItem>
                  <SelectItem value="pending">Pending upload</SelectItem>
                  <SelectItem value="uploaded">Documents uploaded</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search name, employee ID, email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 rounded-lg border-slate-200 focus-visible:ring-violet-500/30"
                />
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-12 w-12 animate-spin text-violet-500" />
          </div>
        ) : isDependantBatch ? (
          displayCandidates.length === 0 ? (
            <div className="py-16 text-center text-slate-500">
              {search.trim() || documentFilter !== "all"
                ? "No employees match your search or filter."
                : "No employees found."}
            </div>
          ) : (
            renderDependantGroups()
          )
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80 border-b border-slate-200/80">
                  <TableHead className="w-12 py-4 font-semibold text-slate-600">#</TableHead>
                  <TableHead className="py-4 font-semibold text-slate-600">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-slate-500" />
                      Name
                    </div>
                  </TableHead>
                  <TableHead className="py-4 font-semibold text-slate-600">Employee ID</TableHead>
                  <TableHead className="py-4 font-semibold text-slate-600">Contract Period</TableHead>
                  <TableHead className="py-4 font-semibold text-slate-600">Designation</TableHead>
                  <TableHead className="py-4 font-semibold text-slate-600">Email</TableHead>
                  <TableHead className="py-4 font-semibold text-slate-600">Contact</TableHead>
                  <TableHead className="py-4 font-semibold text-slate-600">Nationality</TableHead>
                  <TableHead className="text-center py-4 font-semibold text-slate-600">Docs</TableHead>
                  <TableHead className="text-center py-4 font-semibold text-slate-600">Handover</TableHead>
                  <TableHead className="text-right py-4 font-semibold text-slate-600">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayCandidates.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={11}
                      className="py-16 text-center text-slate-500"
                    >
                      {search.trim() || documentFilter !== "all"
                        ? "No employees match your search or filter."
                        : "No employees found."}
                    </TableCell>
                  </TableRow>
                ) : (
                  displayCandidates.map((item, idx) => {
                    const dependents = isEmployeeBatch
                      ? []
                      : (item.visaImmigration ?? []).filter(
                          (vi) => vi.relationWithCandidate !== "SELF",
                        );
                    return (
                      <React.Fragment key={item.id ?? item.dieRequestCandidateId ?? idx}>
                        <TableRow className="hover:bg-violet-50/30 transition-colors border-b border-slate-100">
                          <TableCell className="text-slate-500 font-medium">
                            {(page - 1) * limit + idx + 1}
                          </TableCell>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-1.5">
                              {getName(item)}
                              {dependents.length > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">
                                  <Users className="h-3 w-3" />
                                  {dependents.length}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {item.employeeId ?? item.candidate?.employeeId ?? "—"}
                          </TableCell>
                          <TableCell>{formatContractPeriodYears(item)}</TableCell>
                          <TableCell>{getDesignation(item)}</TableCell>
                          <TableCell className="text-slate-600">
                            {item.email ?? item.candidate?.email ?? "—"}
                          </TableCell>
                          <TableCell>
                            {item.contactNumber ??
                              item.candidate?.contactNumber ??
                              "—"}
                          </TableCell>
                          <TableCell>
                            {item.nationality ?? item.candidate?.nationality ?? "—"}
                          </TableCell>
                          <TableCell className="text-center py-4">
                            {(item.hasDocumentsUploaded ?? false) ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/60">
                                <FileCheck className="h-3.5 w-3.5 shrink-0" />
                                Uploaded
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200/60">
                                <FileUp className="h-3.5 w-3.5 shrink-0" />
                                Pending
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-center py-4">
                            {(item.isPassportCollected ?? item.isPassportHandOvered ?? false) ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200/60">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                Collected
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200/60">
                                <HandCoins className="h-3.5 w-3.5 shrink-0" />
                                Pending
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right py-4">
                            <div className="flex items-center justify-end gap-2 flex-wrap">
                              {item.isPreviousCycle ? (
                                <span
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200/60"
                                  title="The RV was extended after this request. Continue the renewal from its own RV request batch."
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Previous cycle
                                </span>
                              ) : (
                              <>
                              {readOnly && (
                                <>
                                  {(item.hasDocumentsUploaded ?? false) && (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border border-violet-200 bg-violet-50/50 text-violet-600">
                                      <FileSignature className="h-3.5 w-3.5" />
                                      {item.hasGeneralContract ?? false
                                        ? "Contract Generated"
                                        : "Pending Contract"}
                                    </span>
                                  )}
                                  {(item.isPassportCollected ?? item.isPassportHandOvered ?? false) ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/60">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Collected
                                    </span>
                                  ) : (item.hasDocumentsUploaded ?? false) ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200/60">
                                      <HandCoins className="h-3.5 w-3.5" />
                                      Pending
                                    </span>
                                  ) : (
                                    <span className="text-xs text-slate-500">—</span>
                                  )}
                                </>
                              )}
                              {!readOnly && (item.hasDocumentsUploaded ?? false) && (
                                <>
                                  {(item.hasGeneralContract ?? false) ? (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled
                                        className="gap-1.5 border-violet-200 text-violet-600 bg-violet-50/50 cursor-not-allowed opacity-80"
                                      >
                                        <FileSignature className="h-4 w-4" />
                                        Contract Generated
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50 hover:border-violet-300"
                                        onClick={() => handleViewContract(item)}
                                        disabled={!!viewingContractId}
                                      >
                                        {viewingContractId === getEmployeeId(item) ? (
                                          <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                          <FileCheck className="h-4 w-4" />
                                        )}
                                        View Contract
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50 hover:border-violet-300"
                                      onClick={() => handleGenerateContract(item)}
                                      disabled={!!generatingContractId || (item.hasGeneralContract ?? false)}
                                    >
                                      {generatingContractId === getEmployeeId(item) ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <FileSignature className="h-4 w-4" />
                                      )}
                                      Generate Contract
                                    </Button>
                                  )}
                                  {!(item.isPassportCollected ?? item.isPassportHandOvered ?? false) && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                      onClick={() => handleMarkPassportCollected(item)}
                                      disabled={!!handoverId}
                                    >
                                      {handoverId === getEmployeeId(item) ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <HandCoins className="h-4 w-4" />
                                      )}
                                      Handover
                                    </Button>
                                  )}
                                </>
                              )}
                              {!readOnly && !(item.hasDocumentsUploaded ?? false) && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className={`gap-1.5 ${isUploadEnabled(item)
                                    ? "border-slate-200 hover:border-violet-300 hover:bg-violet-50/50"
                                    : "border-slate-200 bg-slate-50 cursor-not-allowed opacity-70"
                                  }`}
                                  onClick={() => isUploadEnabled(item) && openUploadDialog(item)}
                                  disabled={uploading || !isUploadEnabled(item)}
                                >
                                  {uploading && uploadTarget &&
                                    (uploadTarget.dieRequestCandidateId === item.dieRequestCandidateId ||
                                      uploadTarget.id === item.id) ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <FileUp className="h-4 w-4" />
                                  )}
                                  Upload Documents
                                </Button>
                              )}
                              {!readOnly && !(item.hasPaymentUploaded ?? false) && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300"
                                  onClick={() => openPaymentDialog(item)}
                                  disabled={paymentUploading}
                                >
                                  {paymentUploading && paymentTarget?.id === item.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <HandCoins className="h-4 w-4" />
                                  )}
                                  Upload Payment
                                </Button>
                              )}
                              {isEmployeeBatch &&
                                renderDieButton(
                                  (item.visaImmigration ?? []).find((vi) => vi.relationWithCandidate === "SELF"),
                                  getName(item),
                                )}
                              </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                        {dependents.length > 0 && (
                          <TableRow className="bg-violet-50/20 border-b border-slate-100">
                            <TableCell />
                            <TableCell colSpan={9} className="py-2 pl-6 pr-4">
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
                                    <span className="text-slate-500 shrink-0">
                                      {dep.passportNumber ?? "—"}
                                    </span>
                                    {dep.isPassportCollected ? (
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
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {totalCount > 0 && !loading && (
          <div className="border-t border-slate-200/80 px-6 py-4 bg-slate-50/50">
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
      </div>
    </div>
  );
}