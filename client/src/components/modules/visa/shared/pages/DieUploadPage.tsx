"use client";

import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import PaginationComponent from "../ui/PaginationComponent";
import {
  FileUp,
  Loader2,
  Upload,
  X,
  CheckCircle2,
  User,
  FileCheck,
  Clock,
  ArrowRight,
  Search,
  Users,
  UserCheck,
  ChevronsUpDown,
  Check,
  Plus,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getPcecBatches,
  getPcecBatchCandidates,
  getPcecBatchEmployees,
  getDieBatchEmployees,
  getDieBatchCandidates,
  uploadPcecCoverLetter,
  uploadPcecCoverLetterEmployee,
  bulkUploadPcecCoverLetter,
} from "@/api/visa-head";
import type { PcecBatch, PcecCandidate } from "./DiePage";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

type CoverLetterFilter = "all" | "uploaded" | "pending";

const onboardingStatusStyles: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
};

interface DieUploadPageProps {
  batchId: string;
  pcecRefNo?: string;
  readOnly?: boolean;
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  refreshKey?: number;
  onUploadSuccess?: () => void;
}

interface PcecEmployeeDependant {
  id: string;
  passportFullName?: string | null;
  relationWithCandidate?: string | null;
  passportNumber?: string | null;
  passportNationality?: string | null;
  passportDateExpiry?: string | null;
  gender?: string | null;
}

interface PcecEmployee {
  id: string; // employee DB id
  pcecRequestItemId?: string;
  employeeId?: string | null;
  fullName?: string | null;
  nationality?: string | null;
  nicOrPassport?: string | null;
  contractEndDate?: string | null;
  hasCoverLetter?: boolean;
  visaImmigration?: PcecEmployeeDependant[];
}

const CANDIDATE_STEPS = [
  { id: 1, label: "PCEC Batch", icon: CheckCircle2 },
  { id: 2, label: "Select Candidates", icon: User },
];

const EMPLOYEE_STEPS = [
  { id: 1, label: "PCEC Batch", icon: CheckCircle2 },
  { id: 2, label: "Select Employees", icon: Users },
];

const DEPENDANT_STEPS = [
  { id: 1, label: "PCEC Batch", icon: CheckCircle2 },
  { id: 2, label: "Select Dependants", icon: Users },
];

export default function DieUploadPage({
  batchId,
  pcecRefNo = "—",
  readOnly = false,
  batchType = "CANDIDATE",
  refreshKey,
  onUploadSuccess,
}: DieUploadPageProps) {
  const basePath = useVisaBasePath();
  const isEmployee = batchType === "EMPLOYEE" || batchType === "DEPENDANT";
  const [pcecBatchOpen, setPcecBatchOpen] = useState(false);
  const [pcecBatchSearch, setPcecBatchSearch] = useState("");

  // ── shared state ────────────────────────────────────────────────
  const [pcecBatches, setPcecBatches] = useState<PcecBatch[]>([]);
  const [selectedPcecBatchId, setSelectedPcecBatchId] = useState("");
  const [loadingPcec, setLoadingPcec] = useState(true);
  const [searchingPcec, setSearchingPcec] = useState(false);

  // ── CANDIDATE-mode state ─────────────────────────────────────────
  const [pcecCandidates, setPcecCandidates] = useState<PcecCandidate[]>([]);
  const [candidatesTotalCount, setCandidatesTotalCount] = useState(0);
  const [candidatesPage, setCandidatesPage] = useState(1);
  const [candidatesLimit, setCandidatesLimit] = useState(10);
  const [coverLetterFilter, setCoverLetterFilter] =
    useState<CoverLetterFilter>("pending");
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<Set<string>>(
    new Set(),
  );
  const [addingCandidates, setAddingCandidates] = useState(false);

  // ── common cover letter file state ────────────────────────────────
  const [commonCandidateFile, setCommonCandidateFile] = useState<File | null>(null);
  const [commonEmployeeFile, setCommonEmployeeFile] = useState<File | null>(null);
  const candidateFileInputRef = useRef<HTMLInputElement>(null);
  const employeeFileInputRef = useRef<HTMLInputElement>(null);

  // ── EMPLOYEE-mode state ──────────────────────────────────────────
  const [pcecEmployees, setPcecEmployees] = useState<PcecEmployee[]>([]);
  const [employeesTotalCount, setEmployeesTotalCount] = useState(0);
  const [employeesPage, setEmployeesPage] = useState(1);
  const [employeesLimit, setEmployeesLimit] = useState(10);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<Set<string>>(
    new Set(),
  );
  const [addingEmployees, setAddingEmployees] = useState(false);
  const [loadingEmployees, setLoadingEmployees] = useState(false);

  // Hide the add section once the DIE batch is closed or its request letter is
  // generated (members added after that would be missing from the letter).
  // null = still checking.
  const [batchLocked, setBatchLocked] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res =
          batchType === "CANDIDATE"
            ? await getDieBatchCandidates(batchId, 1, 1)
            : await getDieBatchEmployees(batchId, 1, 1);
        const data =
          res && typeof res === "object" && "data" in res
            ? (
                res as {
                  data?: {
                    batchStatus?: string | null;
                    isRequestLetterGenerated?: boolean;
                  };
                }
              ).data
            : undefined;
        if (!cancelled)
          setBatchLocked(
            data?.batchStatus === "CLOSED" || !!data?.isRequestLetterGenerated,
          );
      } catch {
        if (!cancelled) setBatchLocked(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batchId, batchType]);

  // ── filter PCEC batches by exact batchType (server already excludes restamping for EMPLOYEE) ──
  const filteredPcecBatches = useMemo(() => {
    const targetType = batchType ?? "CANDIDATE";
    return pcecBatches.filter((b) => (b.batchType ?? "CANDIDATE") === targetType);
  }, [pcecBatches, batchType]);

  const searchedPcecBatches = filteredPcecBatches;

  // ── fetch PCEC batches ───────────────────────────────────────────
  const fetchPcecBatches = useCallback(async (search?: string) => {
    const isInitial = !search;
    if (isInitial) setLoadingPcec(true);
    else setSearchingPcec(true);
    try {
      const res = await getPcecBatches({
        page: 1,
        limit: 200,
        search,
        status: "APPROVED",
        batchType,
        excludePurpose: batchType === "EMPLOYEE" ? "RESTAMPING" : undefined,
      });
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: PcecBatch[] }).data
          : null;
      const list = raw ?? [];
      setPcecBatches(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("Failed to fetch PCEC batches:", err);
      toast.error("Failed to load PCEC batches");
      setPcecBatches([]);
    } finally {
      if (isInitial) setLoadingPcec(false);
      else setSearchingPcec(false);
    }
  }, [batchType]);

  // ── fetch PCEC candidates (CANDIDATE mode) ───────────────────────
  const fetchPcecCandidates = useCallback(async () => {
    if (!selectedPcecBatchId) {
      setPcecCandidates([]);
      setCandidatesTotalCount(0);
      return;
    }
    try {
      const res = await getPcecBatchCandidates(
        selectedPcecBatchId,
        candidatesPage,
        candidatesLimit,
        undefined,
        coverLetterFilter,
      );
      const data = res?.data;
      if (data?.candidates) {
        setPcecCandidates(data.candidates);
        setCandidatesTotalCount(data.totalCount ?? 0);
      } else {
        setPcecCandidates([]);
        setCandidatesTotalCount(0);
      }
    } catch (err) {
      console.error("Failed to fetch PCEC candidates:", err);
      toast.error("Failed to load candidates");
      setPcecCandidates([]);
      setCandidatesTotalCount(0);
    }
  }, [selectedPcecBatchId, candidatesPage, candidatesLimit, coverLetterFilter]);

  // ── fetch PCEC employees (EMPLOYEE mode) ─────────────────────────
  const fetchPcecEmployees = useCallback(async () => {
    if (!selectedPcecBatchId) {
      setPcecEmployees([]);
      setEmployeesTotalCount(0);
      return;
    }
    setLoadingEmployees(true);
    try {
      const res = await getPcecBatchEmployees(
        selectedPcecBatchId,
        employeesPage,
        employeesLimit,
        employeeSearch || undefined,
        true,
      );
      const data = res?.data;
      if (data?.employees) {
        setPcecEmployees(data.employees);
        setEmployeesTotalCount(data.totalCount ?? 0);
      } else {
        setPcecEmployees([]);
        setEmployeesTotalCount(0);
      }
    } catch (err) {
      console.error("Failed to fetch PCEC employees:", err);
      toast.error("Failed to load employees");
      setPcecEmployees([]);
      setEmployeesTotalCount(0);
    } finally {
      setLoadingEmployees(false);
    }
  }, [selectedPcecBatchId, employeesPage, employeesLimit, employeeSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPcecBatches(pcecBatchSearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchPcecBatches, pcecBatchSearch]);

  // CANDIDATE mode: fetch candidates on batch/page/filter change
  useEffect(() => {
    if (!isEmployee) {
      if (selectedPcecBatchId) {
        fetchPcecCandidates();
      } else {
        setPcecCandidates([]);
        setCandidatesTotalCount(0);
      }
    }
  }, [
    isEmployee,
    selectedPcecBatchId,
    candidatesPage,
    candidatesLimit,
    coverLetterFilter,
    fetchPcecCandidates,
    refreshKey,
  ]);

  // EMPLOYEE mode: fetch employees on batch/page/search change
  useEffect(() => {
    if (isEmployee) {
      if (selectedPcecBatchId) {
        fetchPcecEmployees();
      } else {
        setPcecEmployees([]);
        setEmployeesTotalCount(0);
      }
    }
  }, [
    isEmployee,
    selectedPcecBatchId,
    employeesPage,
    employeesLimit,
    employeeSearch,
    fetchPcecEmployees,
    refreshKey,
  ]);

  // ── pagination totals ────────────────────────────────────────────
  const candidatesTotalPages = Math.max(
    1,
    Math.ceil(candidatesTotalCount / candidatesLimit),
  );
  const employeesTotalPages = Math.max(
    1,
    Math.ceil(employeesTotalCount / employeesLimit),
  );

  // ── candidate selection helpers ──────────────────────────────────
  const pendingCandidates = pcecCandidates.filter((c) => !c.hasCoverLetter);

  const handleSelectAllCandidates = (checked: boolean) => {
    if (checked) {
      setSelectedCandidateIds((prev) => {
        const next = new Set(prev);
        pendingCandidates.forEach((c) => c.id && next.add(c.id));
        return next;
      });
    } else {
      setSelectedCandidateIds((prev) => {
        const next = new Set(prev);
        pendingCandidates.forEach((c) => c.id && next.delete(c.id));
        return next;
      });
    }
  };

  const handleSelectCandidate = (candidateId: string, checked: boolean) => {
    const candidate = pcecCandidates.find((c) => c.id === candidateId);
    if (candidate?.hasCoverLetter) return;
    setSelectedCandidateIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(candidateId);
      else next.delete(candidateId);
      return next;
    });
  };

  // ── employee selection helpers ────────────────────────────────────
  const handleSelectAllEmployees = (checked: boolean) => {
    if (checked) {
      setSelectedEmployeeIds((prev) => {
        const next = new Set(prev);
        pcecEmployees.forEach((e) => e.id && next.add(e.id));
        return next;
      });
    } else {
      setSelectedEmployeeIds((prev) => {
        const next = new Set(prev);
        pcecEmployees.forEach((e) => e.id && next.delete(e.id));
        return next;
      });
    }
  };

  const handleSelectEmployee = (employeeDbId: string, checked: boolean) => {
    setSelectedEmployeeIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(employeeDbId);
      else next.delete(employeeDbId);
      return next;
    });
  };

  const allEmployeesSelected =
    pcecEmployees.length > 0 &&
    pcecEmployees.every((e) => selectedEmployeeIds.has(e.id));

  // ── submit: CANDIDATE mode ────────────────────────────────────────
  const handleUploadCoverLetter = async () => {
    if (selectedCandidateIds.size === 0) {
      toast.error("Please select at least one candidate");
      return;
    }
    setAddingCandidates(true);
    const candidateIds = Array.from(selectedCandidateIds);
    try {
      const res = await bulkUploadPcecCoverLetter(batchId, null, {
        candidateIds,
      });

      if (res?.success) {
        toast.success(
          `Added ${candidateIds.length} candidate(s) to DIE batch.`,
        );
        setSelectedCandidateIds(new Set());
        setCommonCandidateFile(null);
        fetchPcecCandidates();
        onUploadSuccess?.();
      } else {
        toast.error(res?.message || "Failed to add selected candidates");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to add candidates",
      );
    } finally {
      setAddingCandidates(false);
    }
  };

  // ── submit: EMPLOYEE mode ─────────────────────────────────────────
  const handleUploadEmployeeCoverLetter = async () => {
    if (selectedEmployeeIds.size === 0) {
      toast.error("Please select at least one employee");
      return;
    }
    setAddingEmployees(true);
    const employeeIds = Array.from(selectedEmployeeIds);
    try {
      const res = await bulkUploadPcecCoverLetter(batchId, null, {
        employeeIds,
        dependantOnly: batchType === "DEPENDANT",
      });

      if (res?.success) {
        toast.success(
          `Added ${employeeIds.length} employee(s) to DIE batch.`,
        );
        setSelectedEmployeeIds(new Set());
        setCommonEmployeeFile(null);
        fetchPcecEmployees();
        onUploadSuccess?.();
      } else {
        toast.error(res?.message || "Failed to add selected employees");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to add employees",
      );
    } finally {
      setAddingEmployees(false);
    }
  };

  // ── step indicators ───────────────────────────────────────────────
  const steps = batchType === "DEPENDANT" ? DEPENDANT_STEPS : isEmployee ? EMPLOYEE_STEPS : CANDIDATE_STEPS;

  const currentStep = isEmployee
    ? !selectedPcecBatchId ? 1 : 2
    : !selectedPcecBatchId ? 1 : 2;

  const allCandidatesSelected =
    pendingCandidates.length > 0 &&
    pendingCandidates.every((c) => selectedCandidateIds.has(c.id));

  // Batch closed / request letter generated (or still being checked): show
  // only the batch list below.
  if (batchLocked !== false) return null;

  return (
    <div className="space-y-6">
      {/* Step indicator */}
      <div className="flex items-center gap-2 rounded-2xl bg-slate-50/80 p-2 border border-slate-200/80">
        {steps.map((step, idx) => (
          <div key={step.id} className="flex items-center flex-1">
            <div
              className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 transition-all ${
                currentStep >= step.id
                  ? "bg-white shadow-sm border border-slate-200 text-slate-800"
                  : "text-slate-400"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  currentStep >= step.id
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-200 text-slate-500"
                }`}
              >
                {currentStep > step.id ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  step.id
                )}
              </span>
              <step.icon
                className={`h-4 w-4 ${
                  currentStep >= step.id ? "text-emerald-600" : ""
                }`}
              />
              <span className="text-sm font-medium hidden sm:inline">
                {step.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <ArrowRight className="h-4 w-4 text-slate-300 mx-1 shrink-0" />
            )}
          </div>
        ))}
      </div>

      {/* Main card */}
      <Card className="overflow-hidden border-0 shadow-lg rounded-2xl bg-white">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-br from-slate-50 via-white to-emerald-50/30 px-8 py-7">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-inner ${
                isEmployee
                  ? "bg-amber-100 text-amber-600"
                  : "bg-emerald-100 text-emerald-600"
              }`}
            >
              {isEmployee ? (
                <Users className="h-7 w-7" />
              ) : (
                <FileUp className="h-7 w-7" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                {batchType === "DEPENDANT"
                  ? "Add Dependants to DIE Batch"
                  : isEmployee
                  ? "Add Employees to DIE Batch"
                  : "Add Candidates to DIE Batch"}
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 max-w-xl">
                DIE batch{" "}
                <span
                  className={`font-semibold ${isEmployee ? "text-amber-700" : "text-emerald-700"}`}
                >
                  {pcecRefNo}
                </span>
                {" · "}
                {isEmployee
                  ? "Select an Employee-type PCEC batch, choose employees to add to this DIE batch."
                  : "Select a PCEC batch, choose candidates to add to this DIE batch."}
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-8 space-y-10">

          {/* ── Step: PCEC Batch selection ───────────────────────────── */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                  isEmployee
                    ? "bg-amber-100 text-amber-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                1
              </span>
              <Label className="text-base font-medium text-slate-800">
                PCEC Batch
              </Label>
            </div>
            <Popover open={pcecBatchOpen && !loadingPcec && !readOnly} onOpenChange={(o) => { if (!loadingPcec && !readOnly) { setPcecBatchOpen(o); if (!o) setPcecBatchSearch(""); } }}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  disabled={loadingPcec || readOnly}
                  className="w-full max-w-md h-11 rounded-xl border-slate-200 justify-between font-normal"
                  onClick={() => { if (!loadingPcec && !readOnly) setPcecBatchOpen((o) => !o); }}
                >
                  <span className={selectedPcecBatchId ? "text-slate-900" : "text-slate-400"}>
                    {selectedPcecBatchId
                      ? (filteredPcecBatches.find((b) => b.id === selectedPcecBatchId)?.requestNo ?? "Select batch")
                      : isEmployee
                        ? `Select ${batchType === "DEPENDANT" ? "Dependant" : "Employee"}-type PCEC batch`
                        : "Select PCEC batch"}
                  </span>
                  <ChevronsUpDown className="h-4 w-4 text-slate-400 shrink-0" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 rounded-xl" align="start">
                <div className="p-2 border-b border-slate-100">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      placeholder="Search batches..."
                      value={pcecBatchSearch}
                      onChange={(e) => setPcecBatchSearch(e.target.value)}
                      className="pl-8 h-8 rounded-lg border-slate-200 text-sm"
                    />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto py-1">
                  {searchingPcec ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                    </div>
                  ) : searchedPcecBatches.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-4">No batches found</p>
                  ) : (
                    searchedPcecBatches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-slate-50 text-slate-800"
                        onClick={() => {
                          setSelectedPcecBatchId(b.id);
                          setCandidatesPage(1);
                          setEmployeesPage(1);
                          setSelectedCandidateIds(new Set());
                          setSelectedEmployeeIds(new Set());
                          setPcecBatchOpen(false);
                          setPcecBatchSearch("");
                        }}
                      >
                        {b.requestNo}
                        {b.id === selectedPcecBatchId && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* ── EMPLOYEE mode: Step 2 — Select Employees ────────────── */}
          {isEmployee && selectedPcecBatchId && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-semibold text-amber-700">
                    2
                  </span>
                  <Label className="text-base font-medium text-slate-800">
                    Select Employees
                    {selectedEmployeeIds.size > 0 && (
                      <span className="ml-2 text-sm font-normal text-amber-600">
                        ({selectedEmployeeIds.size} selected)
                      </span>
                    )}
                  </Label>
                </div>
                {/* Search */}
                <div className="relative pl-9 sm:pl-0 max-w-xs w-full">
                  <Search className="absolute left-12 sm:left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    type="search"
                    placeholder="Search employees..."
                    value={employeeSearch}
                    onChange={(e) => {
                      setEmployeeSearch(e.target.value);
                      setEmployeesPage(1);
                    }}
                    className="pl-9 rounded-lg border-slate-200 h-9 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
                {loadingEmployees ? (
                  <div className="p-20 flex flex-col items-center justify-center gap-4">
                    <Loader2 className="h-12 w-12 animate-spin text-amber-500" />
                    <p className="text-sm text-slate-500">
                      Loading employees...
                    </p>
                  </div>
                ) : pcecEmployees.length === 0 ? (
                  <div className="p-20 flex flex-col items-center justify-center gap-4">
                    <Users className="h-14 w-14 text-slate-200" />
                    <p className="text-slate-600 font-medium">
                      No employees found
                      {employeeSearch ? " for your search" : ""}.
                    </p>
                    <p className="text-sm text-slate-500">
                      Try a different batch or clear the search.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-slate-50/80 hover:bg-slate-50/80 border-b border-slate-200">
                            <TableHead className="w-12 pl-6">
                              {!readOnly && (
                                <Checkbox
                                  checked={allEmployeesSelected}
                                  onCheckedChange={handleSelectAllEmployees}
                                  className="rounded"
                                  disabled={pcecEmployees.length === 0}
                                />
                              )}
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Employee ID
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Name
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              NIC / Passport
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Nationality
                            </TableHead>
                            {batchType === "DEPENDANT" && (
                              <TableHead className="font-semibold text-slate-700">
                                Dependants
                              </TableHead>
                            )}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pcecEmployees.map((emp) => (
                            <React.Fragment key={emp.id}>
                              <TableRow
                                key={emp.id}
                                className={`border-b border-slate-100 ${
                                  selectedEmployeeIds.has(emp.id)
                                    ? "bg-amber-50/40"
                                    : "hover:bg-slate-50/50"
                                }`}
                              >
                                <TableCell className="pl-6">
                                  {readOnly ? (
                                    <span className="text-slate-400">—</span>
                                  ) : (
                                    <Checkbox
                                      checked={selectedEmployeeIds.has(emp.id)}
                                      onCheckedChange={(checked) =>
                                        handleSelectEmployee(emp.id, !!checked)
                                      }
                                      className="rounded"
                                    />
                                  )}
                                </TableCell>
                                <TableCell className="text-sm text-slate-700 font-mono">
                                  {emp.employeeId ?? "—"}
                                </TableCell>
                                <TableCell className="font-medium text-slate-900">
                                  <div className="flex items-center gap-2">
                                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100">
                                      <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                                    </div>
                                    {emp.fullName ?? "—"}
                                  </div>
                                </TableCell>
                                <TableCell className="text-sm text-slate-600">
                                  {emp.nicOrPassport ?? "—"}
                                </TableCell>
                                <TableCell className="text-sm text-slate-600">
                                  {emp.nationality ?? "—"}
                                </TableCell>
                                {batchType === "DEPENDANT" && (
                                  <TableCell className="text-sm text-slate-600">
                                    <span className="text-xs text-slate-400">
                                      {emp.visaImmigration?.length ?? 0} dependant{(emp.visaImmigration?.length ?? 0) !== 1 ? "s" : ""}
                                    </span>
                                  </TableCell>
                                )}
                              </TableRow>
                              {batchType === "DEPENDANT" && (emp.visaImmigration ?? []).map((dep, di) => (
                                <TableRow key={dep.id ?? `${emp.id}-dep-${di}`} className="bg-purple-50/30 border-b border-purple-100/50">
                                  <TableCell className="pl-10">
                                    <span className="text-purple-300 text-xs">└</span>
                                  </TableCell>
                                  <TableCell className="text-xs text-slate-500 font-mono">
                                    #{di + 1}
                                  </TableCell>
                                  <TableCell className="text-sm text-slate-800 font-medium">
                                    <div className="flex items-center gap-2">
                                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-100">
                                        <Users className="h-3 w-3 text-purple-600" />
                                      </div>
                                      {dep.passportFullName ?? "—"}
                                      {dep.relationWithCandidate && (
                                        <span className="text-xs text-purple-600 bg-purple-50 border border-purple-200 rounded-full px-2 py-0.5">
                                          {dep.relationWithCandidate}
                                        </span>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-xs text-slate-500 font-mono">
                                    {dep.passportNumber ?? "—"}
                                  </TableCell>
                                  <TableCell className="text-xs text-slate-500">
                                    {dep.passportNationality ?? "—"}
                                  </TableCell>
                                  <TableCell className="text-xs text-slate-400">
                                    {dep.gender ?? "—"}{dep.passportDateExpiry ? ` · exp ${new Date(dep.passportDateExpiry).toLocaleDateString()}` : ""}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </React.Fragment>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="border-t border-slate-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/30">
                      <PaginationComponent
                        currentPage={employeesPage}
                        totalPages={employeesTotalPages}
                        itemsPerPage={employeesLimit}
                        totalItems={employeesTotalCount}
                        onPageChange={setEmployeesPage}
                        onItemsPerPageChange={(limit) => {
                          setEmployeesLimit(limit);
                          setEmployeesPage(1);
                        }}
                        itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                        showItemsPerPage={true}
                        showInfo={true}
                      />
                      {selectedEmployeeIds.size > 0 && (
                        <p className="text-sm font-semibold text-amber-700">
                          {selectedEmployeeIds.size} employee(s) selected
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ── CANDIDATE mode: Step 2 — Select Candidates ──────────── */}
          {!isEmployee && selectedPcecBatchId && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-700">
                    2
                  </span>
                  <Label className="text-base font-medium text-slate-800">
                    Select Candidates
                    {selectedCandidateIds.size > 0 && (
                      <span className="ml-2 text-sm font-normal text-emerald-600">
                        ({selectedCandidateIds.size} selected)
                      </span>
                    )}
                  </Label>
                </div>
                <div className="flex items-center gap-2 pl-9">
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Show:
                  </span>
                  <div className="flex rounded-lg border border-slate-200 overflow-hidden">
                    {(["pending", "uploaded", "all"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => {
                          setCoverLetterFilter(f);
                          setCandidatesPage(1);
                          setSelectedCandidateIds(new Set());
                        }}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          coverLetterFilter === f
                            ? "bg-emerald-600 text-white"
                            : "bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {f === "pending"
                          ? "Pending only"
                          : f === "uploaded"
                            ? "Uploaded"
                            : "All"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
                {pcecCandidates.length === 0 ? (
                  <div className="p-20 flex flex-col items-center justify-center gap-4">
                    <User className="h-14 w-14 text-slate-200" />
                    <p className="text-slate-600 font-medium">
                      No candidates
                      {coverLetterFilter === "pending"
                        ? " pending upload"
                        : coverLetterFilter === "uploaded"
                          ? " with cover letter"
                          : ""}
                      .
                    </p>
                    <p className="text-sm text-slate-500">
                      Try a different filter or batch.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-slate-50/80 hover:bg-slate-50/80 border-b border-slate-200">
                            <TableHead className="w-12 pl-6">
                              {!readOnly && (
                                <Checkbox
                                  checked={allCandidatesSelected}
                                  onCheckedChange={handleSelectAllCandidates}
                                  className="rounded"
                                  disabled={pendingCandidates.length === 0}
                                />
                              )}
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Status
                            </TableHead>
                            {batchType === "CANDIDATE" && (
                              <TableHead className="font-semibold text-slate-700">
                                Onboarding Status
                              </TableHead>
                            )}
                            <TableHead className="font-semibold text-slate-700">
                              Employee ID
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Name
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Passport
                            </TableHead>
                            <TableHead className="font-semibold text-slate-700">
                              Designation
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pcecCandidates.map((c) => (
                            <TableRow
                              key={c.id}
                              className={`border-b border-slate-100 ${
                                c.hasCoverLetter
                                  ? "bg-emerald-50/30"
                                  : selectedCandidateIds.has(c.id)
                                    ? "bg-emerald-50/20"
                                    : "hover:bg-slate-50/50"
                              }`}
                            >
                              <TableCell className="pl-6">
                                {readOnly ? (
                                  <span className="text-slate-400">—</span>
                                ) : (
                                  <Checkbox
                                    checked={selectedCandidateIds.has(c.id)}
                                    onCheckedChange={(checked) =>
                                      handleSelectCandidate(c.id, !!checked)
                                    }
                                    className="rounded"
                                    disabled={c.hasCoverLetter}
                                  />
                                )}
                              </TableCell>
                              <TableCell>
                                {c.hasCoverLetter ? (
                                  <Badge
                                    variant="outline"
                                    className="gap-1 bg-emerald-50 text-emerald-700 border-emerald-200"
                                  >
                                    <FileCheck className="h-3 w-3" />
                                    Uploaded
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="gap-1 bg-amber-50 text-amber-700 border-amber-200"
                                  >
                                    <Clock className="h-3 w-3" />
                                    Pending
                                  </Badge>
                                )}
                              </TableCell>
                              {batchType === "CANDIDATE" && (
                                <TableCell>
                                  {(() => {
                                    const status = c.onboardingFormStatus;
                                    if (!status) return <span className="text-sm text-gray-400">—</span>;
                                    return (
                                      <Badge
                                        variant="outline"
                                        className={`text-xs font-medium capitalize ${
                                          onboardingStatusStyles[status] || "bg-gray-50 text-gray-700 border-gray-200"
                                        }`}
                                      >
                                        {status.toLowerCase().replace(/_/g, " ")}
                                      </Badge>
                                    );
                                  })()}
                                </TableCell>
                              )}
                              <TableCell className="text-sm text-slate-700 font-mono">
                                {c.employeeId ?? "—"}
                              </TableCell>
                              <TableCell className="font-medium text-slate-900">
                                {c.fullName ?? "—"}
                              </TableCell>
                              <TableCell className="text-sm text-slate-600">
                                {c.nicOrPassport ?? "—"}
                              </TableCell>
                              <TableCell className="text-sm text-slate-600">
                                {c.designation?.title ?? "—"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="border-t border-slate-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/30">
                      <PaginationComponent
                        currentPage={candidatesPage}
                        totalPages={candidatesTotalPages}
                        itemsPerPage={candidatesLimit}
                        totalItems={candidatesTotalCount}
                        onPageChange={setCandidatesPage}
                        onItemsPerPageChange={(limit) => {
                          setCandidatesLimit(limit);
                          setCandidatesPage(1);
                        }}
                        itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                        showItemsPerPage={true}
                        showInfo={true}
                      />
                      {selectedCandidateIds.size > 0 && (
                        <p className="text-sm font-semibold text-emerald-700">
                          {selectedCandidateIds.size} candidate(s) selected for
                          upload
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ── Footer actions ────────────────────────────────────────── */}
          <div className="flex flex-wrap gap-3 pt-6 border-t border-slate-200">
            <Button variant="outline" asChild className="rounded-xl">
              <Link href={`${basePath}/die`}>
                {readOnly ? "Back" : "Cancel"}
              </Link>
            </Button>

            {!readOnly && isEmployee && (
              <Button
                onClick={handleUploadEmployeeCoverLetter}
                disabled={
                  addingEmployees ||
                  selectedEmployeeIds.size === 0
                }
                className="gap-2 bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm"
              >
                {addingEmployees ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Adding...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Add to DIE Batch ({selectedEmployeeIds.size})
                  </>
                )}
              </Button>
            )}

            {!readOnly && !isEmployee && (
              <Button
                onClick={handleUploadCoverLetter}
                disabled={
                  addingCandidates ||
                  selectedCandidateIds.size === 0
                }
                className="gap-2 bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm"
              >
                {addingCandidates ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Adding...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 text-white" />
                    <span className="text-white">
                      Add to DIE Batch ({selectedCandidateIds.size})
                    </span>
                  </>
                )}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

    </div>
  );
}
