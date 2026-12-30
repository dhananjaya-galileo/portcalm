"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  UserPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  BulkCandidateParsedRow,
  downloadBulkCandidateTemplate,
  parseBulkCandidateExcel,
  triggerBlobDownload,
} from "@/api/onboarding-division/bulkCandidates";
import { candidateOnboarding } from "@/api/onboarding-division";
import { useDepartments } from "@/hooks/useDepartments";
import { useAuthStore } from "@/store/auth/auth.store";
import {
  getBulkRequiredDocuments,
} from "@/lib/bulk-onboarding/documentRequirements";
import { buildBulkCandidateFormData } from "@/lib/bulk-onboarding/buildCandidateFormData";
import CandidateFieldEditor from "@/components/modules/bulk-onboarding/CandidateFieldEditor";
import BulkCandidateDocumentsPanel from "@/components/modules/bulk-onboarding/BulkCandidateDocumentsPanel";
import { getMissingRequiredFields } from "@/lib/bulk-onboarding/fieldConfig";
import { getEmployeeTypeFromRow } from "@/lib/bulk-onboarding/employmentUtils";
import { rowToEditValues } from "@/lib/bulk-onboarding/revalidateRow";
import { useBulkOnboardingDraft } from "@/hooks/useBulkOnboardingDraft";
import {
  bulkDraftFieldName,
  getBulkDraftSummary,
  resolveBulkSubmitFiles,
  restoreBulkStateFromDraft,
  type BulkWizardStep,
} from "@/lib/bulk-onboarding/draftUtils";
import {
  deleteOnboardingDraftDocument,
  uploadOnboardingDraftDocument,
} from "@/api/onboarding-draft";
import { getSubdivisionLocationOptions } from "@/utils/subdivision-location";

type WizardStep = BulkWizardStep;

interface CandidateRowState {
  row: BulkCandidateParsedRow;
  files: Record<string, File>;
  draftDocumentIds: Record<string, string>;
  draftDocumentNames: Record<string, string>;
  policeClearanceWaived: boolean;
  submitStatus: "pending" | "submitting" | "success" | "error";
  submitError?: string;
}

const STEPS: { id: WizardStep; label: string }[] = [
  { id: "upload", label: "Upload Excel" },
  { id: "review", label: "Review Data" },
  { id: "documents", label: "Upload Documents" },
  { id: "submit", label: "Submit" },
];

export default function BulkOnboardingPage() {
  const pathname = usePathname();
  const basePath = pathname.includes("/division-head")
    ? "/division-head"
    : "/division-er";

  const [step, setStep] = useState<WizardStep>("upload");
  const [downloading, setDownloading] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [candidateStates, setCandidateStates] = useState<CandidateRowState[]>(
    [],
  );
  const [selectedRowIndex, setSelectedRowIndex] = useState(0);
  const [editingRowIndex, setEditingRowIndex] = useState<number | null>(null);
  const { departments } = useDepartments();
  const authUser = useAuthStore((state) => state.auth?.user);
  const subdivisionShiftTimes = useMemo(() => {
    const subdivision = authUser?.getDivisionDetails?.[0]?.subdivisions?.[0];
    if (subdivision?.shiftTime == null) return [];
    if (Array.isArray(subdivision.shiftTime)) {
      return subdivision.shiftTime.filter(Boolean).map(String);
    }
    return subdivision.shiftTime ? [String(subdivision.shiftTime)] : [];
  }, [authUser]);
  const subdivisionWorkLocations = useMemo(
    () =>
      getSubdivisionLocationOptions(
        authUser?.getDivisionDetails?.[0]?.subdivisions?.[0]?.location,
      ),
    [authUser],
  );
  const agreementValidityPeriod =
    authUser?.getDivisionDetails?.[0]?.agreementValidityPeriod ?? null;
  const [submittingAll, setSubmittingAll] = useState(false);
  const [uploadingDocKey, setUploadingDocKey] = useState<string | null>(null);
  const [completionSummary, setCompletionSummary] = useState<{
    count: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    draftId,
    lastSavedAt,
    saveStatus,
    showResumePrompt,
    pendingDraft,
    draftReady,
    resumeDraft,
    startFresh,
    clearDraftAfterSubmit,
    registerDraftId,
  } = useBulkOnboardingDraft({
    step,
    candidateStates,
    selectedRowIndex,
    editingRowIndex,
    enabled: true,
  });

  const handleResumeDraft = useCallback(
    (options?: { goToSavedStep?: boolean; silent?: boolean }) => {
      const draft = resumeDraft();
      if (!draft) return;
      const restored = restoreBulkStateFromDraft(draft);
      setCandidateStates(
        restored.candidateStates.map((c) => ({
          ...c,
          files: {},
        })),
      );
      setSelectedRowIndex(restored.selectedRowIndex);
      setEditingRowIndex(restored.editingRowIndex);
      setStep(
        options?.goToSavedStep === false ? "upload" : restored.step,
      );
      if (!options?.silent) {
        toast.success("Bulk onboarding draft restored");
      }
    },
    [resumeDraft],
  );

  const draftPreview = useMemo(() => {
    if (!pendingDraft || candidateStates.length > 0) return null;
    return getBulkDraftSummary(pendingDraft);
  }, [pendingDraft, candidateStates.length]);

  const autoRestoreAttempted = useRef(false);

  useEffect(() => {
    if (
      autoRestoreAttempted.current ||
      !showResumePrompt ||
      !pendingDraft ||
      candidateStates.length > 0
    ) {
      return;
    }
    autoRestoreAttempted.current = true;
    handleResumeDraft({ goToSavedStep: false, silent: true });
  }, [
    showResumePrompt,
    pendingDraft,
    candidateStates.length,
    handleResumeDraft,
  ]);

  const handleStartFresh = useCallback(async () => {
    await startFresh();
    setCompletionSummary(null);
    setStep("upload");
    setCandidateStates([]);
    setSelectedRowIndex(0);
    setEditingRowIndex(null);
  }, [startFresh]);

  const completeBulkOnboarding = useCallback(
    async (submittedCount: number) => {
      await clearDraftAfterSubmit();
      setCompletionSummary({ count: submittedCount });
      setCandidateStates([]);
      setStep("upload");
      setSelectedRowIndex(0);
      setEditingRowIndex(null);
      autoRestoreAttempted.current = true;
      toast.success(
        `Bulk onboarding complete — ${submittedCount} candidate(s) submitted`,
      );
    },
    [clearDraftAfterSubmit],
  );

  const startNewBulkOnboarding = useCallback(() => {
    setCompletionSummary(null);
    setStep("upload");
    setCandidateStates([]);
    setSelectedRowIndex(0);
    setEditingRowIndex(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const validCandidates = useMemo(
    () => candidateStates.filter((c) => c.row.isValid),
    [candidateStates],
  );

  const pendingValidCandidates = useMemo(
    () => validCandidates.filter((c) => c.submitStatus !== "success"),
    [validCandidates],
  );

  const handleDownloadTemplate = async () => {
    setDownloading(true);
    try {
      const blob = await downloadBulkCandidateTemplate();
      triggerBlobDownload(
        blob,
        `bulk_candidate_template_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
      toast.success("Template downloaded");
    } catch {
      toast.error("Failed to download template");
    } finally {
      setDownloading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (showResumePrompt) {
      await startFresh();
    }
    setParsing(true);
    try {
      const res = await parseBulkCandidateExcel(file);
      if (!res.data.rows?.length) {
        toast.error("No candidate data found in file. Use the downloaded template and keep the header row.");
        return;
      }
      setCandidateStates(
        res.data.rows.map((row) => ({
          row,
          files: {},
          draftDocumentIds: {},
          draftDocumentNames: {},
          policeClearanceWaived: false,
          submitStatus: "pending",
        })),
      );
      setEditingRowIndex(res.data.summary.invalid > 0 ? 0 : null);
      setStep("review");
      toast.success(
        `Parsed ${res.data.summary.total} row(s): ${res.data.summary.valid} valid, ${res.data.summary.invalid} with issues`,
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to parse Excel");
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const updateCandidateFiles = useCallback(
    async (
      index: number,
      backendField: string,
      file: File | null,
      documentType: string,
    ) => {
      if (!file) {
        setCandidateStates((prev) => {
          const candidate = prev[index];
          if (!candidate) return prev;
          const existingDraftId = candidate.draftDocumentIds[backendField];
          if (existingDraftId) {
            void deleteOnboardingDraftDocument(existingDraftId).catch(() => {
              // ignore
            });
          }
          return prev.map((c, i) => {
            if (i !== index) return c;
            const nextFiles = { ...c.files };
            const nextIds = { ...c.draftDocumentIds };
            const nextNames = { ...c.draftDocumentNames };
            delete nextFiles[backendField];
            delete nextIds[backendField];
            delete nextNames[backendField];
            return {
              ...c,
              files: nextFiles,
              draftDocumentIds: nextIds,
              draftDocumentNames: nextNames,
            };
          });
        });
        return;
      }

      const uploadKey = `${index}-${backendField}`;
      setUploadingDocKey(uploadKey);

      let rowNumber = 0;
      let memberName = "";
      setCandidateStates((prev) => {
        const candidate = prev[index];
        if (!candidate) return prev;
        rowNumber = candidate.row.rowNumber;
        memberName = String(candidate.row.payload.fullName ?? "");
        return prev.map((c, i) =>
          i === index
            ? { ...c, files: { ...c.files, [backendField]: file } }
            : c,
        );
      });

      try {
        const fieldName = bulkDraftFieldName(rowNumber, backendField);
        const res = await uploadOnboardingDraftDocument(file, {
          fieldName,
          documentType,
          memberName,
        });

        if (res?.success && res.data?.document) {
          if (res.data.draftId) {
            registerDraftId(res.data.draftId);
          }
          setCandidateStates((prev) =>
            prev.map((c, i) => {
              if (i !== index) return c;
              return {
                ...c,
                draftDocumentIds: {
                  ...c.draftDocumentIds,
                  [backendField]: res.data!.document.id,
                },
                draftDocumentNames: {
                  ...c.draftDocumentNames,
                  [backendField]: res.data!.document.fileName,
                },
              };
            }),
          );
          toast.success("Document saved to draft");
        } else {
          toast.error(
            res.message ??
              "Document attached for this session — draft backup failed",
          );
        }
      } catch {
        toast.error(
          "Document attached for this session — draft upload failed",
        );
      } finally {
        setUploadingDocKey(null);
      }
    },
    [],
  );

  const togglePoliceWaiver = useCallback((index: number, waived: boolean) => {
    setCandidateStates((prev) =>
      prev.map((c, i) =>
        i === index ? { ...c, policeClearanceWaived: waived } : c,
      ),
    );
  }, []);

  const handleSaveRowEdits = useCallback(
    (index: number, updated: BulkCandidateParsedRow) => {
      setCandidateStates((prev) =>
        prev.map((c, i) => (i === index ? { ...c, row: updated } : c)),
      );
      if (updated.isValid) {
        toast.success(`Row ${updated.rowNumber} is now valid`);
      } else {
        toast.error(
          `Row ${updated.rowNumber} still has issues — fix remaining fields`,
        );
      }
    },
    [],
  );

  const handleDeleteCandidate = useCallback((index: number) => {
    setCandidateStates((prev) => {
      const removed = prev[index];
      if (!removed) return prev;
      toast.success(
        `Removed ${String(removed.row.payload.fullName ?? `row ${removed.row.rowNumber}`)} from bulk upload`,
      );
      return prev.filter((_, i) => i !== index);
    });
    setEditingRowIndex((current) => {
      if (current === null) return null;
      if (current === index) return null;
      if (current > index) return current - 1;
      return current;
    });
    setSelectedRowIndex((current) => {
      if (current === index) return Math.max(0, index - 1);
      if (current > index) return current - 1;
      return current;
    });
  }, []);

  const getEmployeeType = getEmployeeTypeFromRow;

  const getMissingRequiredCount = (row: BulkCandidateParsedRow) => {
    const values = rowToEditValues(row, departments);
    const employeeType = getEmployeeType(row);
    return getMissingRequiredFields(values, employeeType).length;
  };

  const getNicSelection = (row: BulkCandidateParsedRow) => {
    const sel = row.fields.find((f) => f.key === "nicPassportSelection")?.value;
    return String(sel ?? "nic");
  };

  const hasUploadedDocument = (
    state: CandidateRowState,
    backendField: string,
  ) => !!(state.files[backendField] || state.draftDocumentIds[backendField]);

  const isDocsReady = (state: CandidateRowState) => {
    const docs = getBulkRequiredDocuments(
      getEmployeeType(state.row),
      getNicSelection(state.row),
    );
    for (const doc of docs) {
      if (!doc.required) continue;
      if (doc.type === "POLICE_CLEARANCE" && state.policeClearanceWaived) {
        continue;
      }
      if (!hasUploadedDocument(state, doc.backendField)) {
        return false;
      }
    }
    return true;
  };

  const resolveFilesForSubmit = async (
    state: CandidateRowState,
  ): Promise<Record<string, File>> => {
    return resolveBulkSubmitFiles(state);
  };

  const parseOnboardingResponse = (res: {
    data?: unknown;
    status?: number;
  }) => {
    const body = (res.data ?? {}) as {
      success?: boolean;
      message?: string;
      error?: string;
      data?: { alert?: boolean; message?: string; id?: string };
      errors?: { fieldErrors?: Record<string, string[]> };
    };

    if ((res.status ?? 0) >= 400 || body.success === false) {
      const fieldErrors = body.errors?.fieldErrors;
      if (fieldErrors) {
        const first = Object.values(fieldErrors).flat()[0];
        if (first) return { ok: false as const, message: first };
      }
      return {
        ok: false as const,
        message:
          body.message ??
          body.error ??
          "Submit failed — check required documents and try again",
      };
    }

    if (body.data?.alert) {
      return {
        ok: false as const,
        message:
          body.data.message ??
          "Rejoin confirmation required — use single onboarding for rejoins",
        rejoin: true,
      };
    }

    if (body.success === true || body.data?.id) {
      return { ok: true as const };
    }

    return {
      ok: false as const,
      message: body.message ?? "Submit failed",
    };
  };

  const readyToSubmitCount = useMemo(
    () => pendingValidCandidates.filter(isDocsReady).length,
    [pendingValidCandidates, candidateStates],
  );

  const handleSubmitAll = async () => {
    const validPending = candidateStates.filter(
      (c) => c.row.isValid && c.submitStatus !== "success",
    );
    const toSubmit = validPending.filter((c) => isDocsReady(c));
    if (!toSubmit.length) {
      toast.error("No candidates ready to submit");
      return;
    }
    setSubmittingAll(true);
    let successCount = 0;
    for (const state of toSubmit) {
      const idx = candidateStates.indexOf(state);
      setCandidateStates((prev) =>
        prev.map((c, i) =>
          i === idx ? { ...c, submitStatus: "submitting" } : c,
        ),
      );
      try {
        const files = await resolveFilesForSubmit(state);
        const formData = buildBulkCandidateFormData(state.row.payload, files);
        const res = await candidateOnboarding(formData);
        const outcome = parseOnboardingResponse(res);
        if (!outcome.ok) {
          setCandidateStates((prev) =>
            prev.map((c, i) =>
              i === idx
                ? {
                    ...c,
                    submitStatus: "error",
                    submitError: outcome.message,
                  }
                : c,
            ),
          );
          continue;
        }
        successCount++;
        const nextSelectedIndexRef = { value: -1 };
        setCandidateStates((prev) => {
          const next = prev.map((c, i) =>
            i === idx ? { ...c, submitStatus: "success" as const } : c,
          );
          const remainingIndex = next.findIndex(
            (c) => c.row.isValid && c.submitStatus !== "success",
          );
          if (remainingIndex >= 0) nextSelectedIndexRef.value = remainingIndex;
          return next;
        });
        if (nextSelectedIndexRef.value >= 0) {
          setSelectedRowIndex(nextSelectedIndexRef.value);
        }
      } catch (err: unknown) {
        setCandidateStates((prev) =>
          prev.map((c, i) =>
            i === idx
              ? {
                  ...c,
                  submitStatus: "error",
                  submitError:
                    err instanceof Error ? err.message : "Submit failed",
                }
              : c,
          ),
        );
      }
    }
    setSubmittingAll(false);

    const allValidSubmitted =
      successCount > 0 &&
      successCount === toSubmit.length &&
      toSubmit.length === validPending.length;

    if (allValidSubmitted) {
      await completeBulkOnboarding(successCount);
    } else if (successCount > 0) {
      toast.success(
        `Successfully submitted ${successCount} candidate(s). View them under Candidates → Onboarding In Progress.`,
      );
    } else if (toSubmit.length > 0) {
      toast.error("No candidates were submitted. Check errors on each row.");
    }
  };

  const allValidSubmitted =
    validCandidates.length > 0 &&
    pendingValidCandidates.length === 0 &&
    validCandidates.every((c) => c.submitStatus === "success");

  useEffect(() => {
    if (completionSummary || !allValidSubmitted || step !== "submit") {
      return;
    }
    void completeBulkOnboarding(validCandidates.length);
  }, [
    allValidSubmitted,
    completionSummary,
    completeBulkOnboarding,
    step,
    validCandidates.length,
  ]);

  const selectedCandidateIndex = useMemo(() => {
    const current = candidateStates[selectedRowIndex];
    if (
      current?.row.isValid &&
      current.submitStatus !== "success"
    ) {
      return selectedRowIndex;
    }
    const firstPending = pendingValidCandidates[0];
    if (!firstPending) return -1;
    return candidateStates.findIndex(
      (c) => c.row.rowNumber === firstPending.row.rowNumber,
    );
  }, [candidateStates, pendingValidCandidates, selectedRowIndex]);

  const selected =
    selectedCandidateIndex >= 0
      ? candidateStates[selectedCandidateIndex]
      : undefined;

  const currentStepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="w-full">
      <div className="max-w-7xl mx-auto">
        {showResumePrompt && pendingDraft && candidateStates.length === 0 && (
          <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-5 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-blue-900">
                  Resume bulk onboarding draft?
                </h2>
                <p className="mt-1 text-sm text-blue-800">
                  You have an in-progress bulk onboarding draft saved on{" "}
                  {new Date(pendingDraft.lastSavedAt).toLocaleString()}.
                  {draftPreview && (
                    <>
                      {" "}
                      ({draftPreview.totalCount} candidate
                      {draftPreview.totalCount !== 1 ? "s" : ""}:{" "}
                      {draftPreview.validCount} valid,{" "}
                      {draftPreview.invalidCount} need fixes)
                    </>
                  )}
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void handleStartFresh()}
                  className="rounded-lg border border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100"
                >
                  Start fresh
                </button>
                <button
                  type="button"
                  onClick={() => handleResumeDraft({ goToSavedStep: true })}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Continue where I left off
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <Link
              href={`${basePath}/employee-onboarding`}
              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline mb-2"
            >
              <ArrowLeft size={16} />
              Single candidate onboarding
            </Link>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <FileSpreadsheet className="text-blue-600" />
              Bulk Candidate Onboarding
            </h1>
            <p className="text-gray-600 mt-1 text-sm">
              Download the Excel template, fill candidate data, upload documents per
              candidate, then submit.
            </p>
            {draftReady && candidateStates.length > 0 && (
              <p className="mt-2 text-sm text-gray-500">
                {saveStatus === "saving" && "Saving draft..."}
                {saveStatus === "saved" &&
                  lastSavedAt &&
                  `Draft saved at ${lastSavedAt.toLocaleTimeString()}`}
                {saveStatus === "error" &&
                  "Draft could not be saved. Your progress is kept on this page until you submit."}
              </p>
            )}
          </div>
        </div>

        {/* Completion */}
        {completionSummary && step === "upload" && (
          <div className="mb-8 rounded-xl border border-green-200 bg-green-50 p-8 shadow-sm text-center">
            <CheckCircle className="mx-auto text-green-600 mb-4" size={56} />
            <h2 className="text-2xl font-bold text-green-900 mb-2">
              Bulk onboarding complete
            </h2>
            <p className="text-green-800 mb-6">
              {completionSummary.count} candidate
              {completionSummary.count !== 1 ? "s were" : " was"} submitted
              successfully. They appear under{" "}
              <Link
                href={`${basePath}/candidates?status=in-progress`}
                className="font-semibold underline hover:text-green-900"
              >
                Candidates → Onboarding In Progress
              </Link>
              .
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href={`${basePath}/candidates?status=in-progress`}
                className="inline-flex items-center gap-2 rounded-lg border border-green-600 bg-white px-6 py-3 font-medium text-green-800 hover:bg-green-100"
              >
                View candidates
              </Link>
              <button
                type="button"
                onClick={startNewBulkOnboarding}
                className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium"
              >
                <UserPlus size={20} />
                Start new bulk onboarding
              </button>
            </div>
          </div>
        )}

        {/* Step indicator */}
        {!completionSummary && (
        <div className="flex flex-wrap gap-2 mb-8">
          {STEPS.map((s, i) => (
            <div
              key={s.id}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium ${
                step === s.id
                  ? "bg-blue-600 text-white"
                  : i < currentStepIndex
                    ? "bg-green-100 text-green-800"
                    : "bg-white text-gray-500 border border-gray-200"
              }`}
            >
              {i < currentStepIndex ? (
                <CheckCircle size={16} />
              ) : (
                <span className="w-5 h-5 rounded-full bg-current/20 flex items-center justify-center text-xs">
                  {i + 1}
                </span>
              )}
              {s.label}
            </div>
          ))}
        </div>
        )}

        {/* Step 1: Upload */}
        {step === "upload" && (
          <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 p-8 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              Step 1 — Excel template & upload
            </h2>
            <p className="text-gray-600 text-sm mb-6">
              Download the template with all required and optional fields. Fill one
              row per candidate, then upload the completed file.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloading}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 className="animate-spin" size={20} />
                ) : (
                  <Download size={20} />
                )}
                Download Excel Template
              </button>
              <label className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-white border-2 border-dashed border-blue-300 text-blue-700 rounded-lg hover:bg-blue-50 cursor-pointer">
                {parsing ? (
                  <Loader2 className="animate-spin" size={20} />
                ) : (
                  <Upload size={20} />
                )}
                Upload Completed Excel
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={handleFileUpload}
                  disabled={parsing}
                />
              </label>
            </div>
          </div>

          {candidateStates.length > 0 && (
            <div className="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-blue-100 bg-blue-50/60 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Saved draft — {candidateStates.length} candidate
                    {candidateStates.length !== 1 ? "s" : ""}
                  </h3>
                  <p className="text-sm text-gray-600 mt-1">
                    {validCandidates.length} valid ·{" "}
                    {candidateStates.length - validCandidates.length} need fixes
                    {lastSavedAt && (
                      <>
                        {" "}
                        · Last saved {lastSavedAt.toLocaleString()}
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleStartFresh()}
                    className="px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-700 hover:bg-white"
                  >
                    Discard draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep("review")}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    Continue to Review
                    <ArrowRight size={16} />
                  </button>
                  {validCandidates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStep("documents")}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700"
                    >
                      Continue to Documents
                      <ArrowRight size={16} />
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">
                        Row
                      </th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">
                        Status
                      </th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">
                        Name
                      </th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">
                        Email
                      </th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600">
                        Type
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {candidateStates.map((c) => (
                      <tr key={c.row.rowNumber} className="hover:bg-gray-50">
                        <td className="px-4 py-3">{c.row.rowNumber}</td>
                        <td className="px-4 py-3">
                          {c.row.isValid ? (
                            <span className="text-green-700 font-medium">
                              Valid
                            </span>
                          ) : (
                            <span className="text-red-600 font-medium">
                              Invalid
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {String(c.row.payload.fullName ?? "—")}
                        </td>
                        <td className="px-4 py-3">
                          {String(c.row.payload.email ?? "—")}
                        </td>
                        <td className="px-4 py-3">
                          {getEmployeeType(c.row)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          </div>
        )}

        {/* Step 2: Review */}
        {step === "review" && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Step 2 — Review parsed data
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  Click a row or <strong>Edit</strong> to fill mandatory fields
                  (marked with <span className="text-red-600 font-bold">*</span>
                  ). Optional fields are collapsed in the editor.
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-green-100 text-green-800 font-medium">
                    {validCandidates.length} valid
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-red-100 text-red-800 font-medium">
                    {candidateStates.length - validCandidates.length} need fixes
                  </span>
                  <span className="text-gray-500">
                    <span className="text-red-600 font-bold">*</span> = mandatory field
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep("upload")}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Re-upload
                </button>
                <button
                  type="button"
                  onClick={() => setStep("documents")}
                  disabled={validCandidates.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  Continue to Documents
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 sticky top-0 z-10">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">
                      Row
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">
                      Status
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">
                      Name
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">
                      Email
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">
                      Type
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-red-700">
                      Required missing
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600 min-w-[160px]">
                      Issues
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-600">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {candidateStates.map((c, i) => (
                    <tr
                      key={c.row.rowNumber}
                      onClick={() => {
                        setEditingRowIndex(i);
                        setSelectedRowIndex(i);
                      }}
                      className={`cursor-pointer transition ${
                        editingRowIndex === i
                          ? "bg-blue-50 ring-1 ring-inset ring-blue-200"
                          : c.row.isValid
                            ? "bg-white hover:bg-gray-50"
                            : "bg-red-50/50 hover:bg-red-50"
                      }`}
                    >
                      <td className="px-4 py-3">{c.row.rowNumber}</td>
                      <td className="px-4 py-3">
                        {c.row.isValid ? (
                          <span className="text-green-700 font-medium">Valid</span>
                        ) : (
                          <span className="text-red-600 font-medium">Invalid</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {String(c.row.payload.fullName ?? "—")}
                      </td>
                      <td className="px-4 py-3">{String(c.row.payload.email ?? "—")}</td>
                      <td className="px-4 py-3">
                        {getEmployeeType(c.row)}
                      </td>
                      <td className="px-4 py-3">
                        {(() => {
                          const missing = getMissingRequiredCount(c.row);
                          if (missing === 0) {
                            return (
                              <span className="text-xs font-medium text-green-700">
                                All filled
                              </span>
                            );
                          }
                          return (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">
                              {missing} required *
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 text-red-600 text-xs">
                        {c.row.errors.length > 0
                          ? c.row.errors.slice(0, 3).join("; ")
                          : c.row.fields
                              .filter((f) => f.missing)
                              .map((f) => f.label)
                              .slice(0, 3)
                              .join(", ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingRowIndex(i);
                              setSelectedRowIndex(i);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                          >
                            <Pencil size={14} />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCandidate(i);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                          >
                            <Trash2 size={14} />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {editingRowIndex !== null && candidateStates[editingRowIndex] && (
              <CandidateFieldEditor
                row={candidateStates[editingRowIndex].row}
                departments={departments}
                subdivisionShiftTimes={subdivisionShiftTimes}
                subdivisionWorkLocations={subdivisionWorkLocations}
                agreementValidityPeriod={agreementValidityPeriod}
                onSave={(updated) => handleSaveRowEdits(editingRowIndex, updated)}
                onCancel={() => setEditingRowIndex(null)}
              />
            )}
          </div>
        )}

        {/* Step 3: Documents */}
        {step === "documents" && !allValidSubmitted && (
          <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
            <div className="flex max-h-[calc(100dvh-11rem)] w-full flex-col self-start overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:sticky lg:top-4">
              <div className="p-4 border-b border-gray-100 font-semibold text-gray-900">
                Candidates ({pendingValidCandidates.length} remaining)
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {pendingValidCandidates.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-gray-500">
                    All valid candidates have been submitted.
                  </p>
                ) : (
                  pendingValidCandidates.map((c) => {
                    const i = candidateStates.findIndex(
                      (s) => s.row.rowNumber === c.row.rowNumber,
                    );
                    const ready = isDocsReady(c);
                    return (
                    <button
                      key={c.row.rowNumber}
                      type="button"
                      onClick={() => setSelectedRowIndex(i)}
                      className={`w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-blue-50 transition ${
                        selected?.row.rowNumber === c.row.rowNumber
                          ? "bg-blue-50 border-l-4 border-l-blue-600"
                          : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-gray-900 text-sm">
                            {String(c.row.payload.fullName)}
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">
                            Row {c.row.rowNumber} · {getEmployeeType(c.row)}
                          </div>
                          <div className="mt-1">
                            {ready ? (
                              <span className="text-xs text-green-700 font-medium">
                                Docs ready
                              </span>
                            ) : (
                              <span className="text-xs text-amber-600 font-medium">
                                Docs incomplete
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCandidate(i);
                          }}
                          className="shrink-0 p-1.5 text-red-600 hover:bg-red-50 rounded"
                          title="Remove candidate"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </button>
                    );
                  })
                )}
              </div>
              <div className="p-4 border-t border-gray-100 flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep("review")}
                  className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep("submit")}
                  className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg"
                >
                  Submit
                </button>
              </div>
            </div>

            {selected && selectedCandidateIndex >= 0 ? (
              <BulkCandidateDocumentsPanel
                candidate={selected}
                candidateIndex={selectedCandidateIndex}
                uploadingDocKey={uploadingDocKey}
                onUpload={updateCandidateFiles}
                onPoliceWaiverChange={togglePoliceWaiver}
              />
            ) : (
              <div className="self-start rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500 shadow-sm">
                No candidates pending document upload.
              </div>
            )}
          </div>
        )}

        {/* Step 4: Submit */}
        {step === "submit" && allValidSubmitted && (
          <div className="bg-white rounded-xl border border-green-200 shadow-sm p-8 text-center">
            <CheckCircle className="mx-auto text-green-600 mb-4" size={48} />
            <h2 className="text-xl font-bold text-gray-900 mb-2">
              All candidates submitted
            </h2>
            <p className="text-gray-600 mb-6">
              {validCandidates.length} candidate
              {validCandidates.length !== 1 ? "s were" : " was"} onboarded
              successfully.
            </p>
            <button
              type="button"
              onClick={() => void completeBulkOnboarding(validCandidates.length)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <UserPlus size={18} />
              Start new bulk onboarding
            </button>
          </div>
        )}

        {step === "submit" && !allValidSubmitted && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              Step 4 — Submit candidates
            </h2>
            <p className="text-sm text-gray-600 mb-6">
              {readyToSubmitCount} of {pendingValidCandidates.length} remaining
              candidate(s) have all required documents and are ready to submit.
            </p>
            <div className="space-y-3 mb-8 max-h-64 overflow-y-auto">
              {pendingValidCandidates.map((c) => {
                  const ready = isDocsReady(c);
                  return (
                    <div
                      key={c.row.rowNumber}
                      className="flex items-center justify-between px-4 py-3 rounded-lg border border-gray-100"
                    >
                      <div>
                        <div className="font-medium text-sm">
                          {String(c.row.payload.fullName)}
                        </div>
                        <div className="text-xs text-gray-500">
                          {String(c.row.payload.email)}
                        </div>
                      </div>
                      <div className="text-sm">
                        {c.submitStatus === "success" && (
                          <span className="text-green-700 flex items-center gap-1">
                            <CheckCircle size={16} /> Submitted
                          </span>
                        )}
                        {c.submitStatus === "submitting" && (
                          <Loader2 className="animate-spin text-blue-600" size={18} />
                        )}
                        {c.submitStatus === "error" && (
                          <span className="text-red-600 text-xs max-w-[200px] truncate">
                            {c.submitError}
                          </span>
                        )}
                        {c.submitStatus === "pending" && !ready && (
                          <span className="text-amber-600 text-xs">
                            Missing documents
                          </span>
                        )}
                        {c.submitStatus === "pending" && ready && (
                          <span className="text-blue-600 text-xs">Ready</span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep("documents")}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700"
              >
                Back to Documents
              </button>
              <button
                type="button"
                onClick={handleSubmitAll}
                disabled={submittingAll || readyToSubmitCount === 0}
                className="inline-flex items-center gap-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {submittingAll ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <UserPlus size={18} />
                )}
                Submit {readyToSubmitCount} Candidate(s)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
