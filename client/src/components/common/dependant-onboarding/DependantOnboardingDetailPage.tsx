"use client";

import { useCallback, useEffect, useState } from "react";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Eye,
  FileText,
  Loader2,
  Save,
  User,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import ReactSelect from "react-select";
import toast from "react-hot-toast";
import { getNationalityOptions } from "@/utils/countries";
import OnboardingActionButtons from "@/components/common/onboarding-role/OnboardingActionButtons";
import DependantDocumentSlots from "./DependantDocumentSlots";
import {
  approveDependantOnboarding,
  getDependantOnboardingDetail,
  rejectDependantOnboarding,
  requestDependantOnboardingCorrection,
  resolveDependantOnboardingCorrection,
  updateDependant,
} from "@/api/dependant-onboarding";
import { useAuthStore } from "@/store/auth/auth.store";
import { viewFileByKey } from "@/utils/view-file";
import { parseLocalDate } from "@/utils/date-format";

interface Props {
  formId: string;
  backPath: string;
  allowReject?: boolean;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  IN_PROGRESS: "bg-blue-100 text-blue-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
  CANCELLED: "bg-gray-100 text-gray-800",
};

const RELATION_COLORS: Record<string, string> = {
  SPOUSE: "bg-pink-50 text-pink-700 border-pink-200",
  CHILDREN: "bg-blue-50 text-blue-700 border-blue-200",
  DEPENDENT: "bg-purple-50 text-purple-700 border-purple-200",
};

const RELATION_LABEL: Record<string, string> = {
  SPOUSE: "Spouse",
  CHILDREN: "Child",
  DEPENDENT: "Dependent",
};

const REQUIRED_DOCS: Record<string, { type: string; label: string }[]> = {
  SPOUSE: [
    { type: "PASSPORT", label: "Passport Bio Page" },
    { type: "PASSPORT-PAGES", label: "Passport Pages" },
    { type: "MARRIAGE-CERT", label: "Marriage Certificate" },
    { type: "POL-CLEAR", label: "Police Clearance" },
  ],
  CHILDREN: [
    { type: "PASSPORT", label: "Passport Bio Page" },
    { type: "PASSPORT-PAGES", label: "Passport Pages" },
    { type: "POL-CLEAR", label: "Police Clearance" },
  ],
};

const TX_ACTION_STYLE: Record<string, string> = {
  APPROVED: "text-green-600 bg-green-50 border-green-200",
  REJECTED: "text-red-600 bg-red-50 border-red-200",
  RETURNED: "text-orange-600 bg-orange-50 border-orange-200",
  PENDING: "text-blue-600 bg-blue-50 border-blue-200",
  RESUBMITTED: "text-purple-600 bg-purple-50 border-purple-200",
};

const STEP_ROLE: Record<number, string> = {
  0: "Division ER",
  1: "Division Head",
  2: "Visa Reviewer",
  3: "Visa Approver",
  4: "Visa Team Head",
  5: "Sr. Manager HR / GM HR",
  6: "Visa Team",
};

const countryOptions = getNationalityOptions();

const MIN_PASSPORT_VALIDITY_MONTHS = 15;

type EditableField = {
  field: string;
  label: string;
  type: "text" | "date" | "number" | "gender" | "country";
  required?: boolean;
  wide?: boolean;
};

// Mirrors the fields captured in DependantForm (Add Dependant).
const EDITABLE_FIELDS: EditableField[] = [
  { field: "passportFullName", label: "Full Name (as in passport)", type: "text", required: true, wide: true },
  { field: "gender", label: "Gender", type: "gender", required: true },
  { field: "dateOfBirth", label: "Date of Birth", type: "date", required: true },
  { field: "passportNumber", label: "Passport No.", type: "text", required: true },
  { field: "passportNationality", label: "Nationality", type: "country", required: true },
  { field: "passportPlaceIssued", label: "Place of Issue", type: "text", required: true },
  { field: "passportDateIssued", label: "Date Issued", type: "date", required: true },
  { field: "passportDateExpiry", label: "Date Expiry", type: "date", required: true },
  { field: "departureCountry", label: "Departure Country", type: "country", required: true },
  { field: "applicantHeight", label: "Applicant Height (cm)", type: "number", required: true },
  { field: "identificationMarks", label: "Identification Marks", type: "text" },
  { field: "naturalizationDate", label: "Naturalization Date", type: "date" },
  { field: "naturalizationPlace", label: "Naturalization Place", type: "text" },
  { field: "formerNationality", label: "Former Nationality", type: "text" },
];

function toInputValue(type: EditableField["type"], raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (type === "date") {
    const d = new Date(raw as string);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString().split("T")[0];
  }
  return String(raw);
}

/** Same rules as the Add Dependant form, applied to the dependant's values after edits. */
function validateDependantEdits(
  dep: Record<string, unknown> | undefined,
  overrides: Record<string, string>,
): string | null {
  if (!dep) return null;
  const value = (f: EditableField) => overrides[f.field] ?? toInputValue(f.type, dep[f.field]);
  const name = dep.passportFullName || "dependant";

  const missing = EDITABLE_FIELDS.filter((f) => f.required && !value(f));
  if (missing.length > 0) {
    return `${name}: ${missing.map((f) => f.label).join(", ")} required`;
  }

  const byField = (field: string) => value(EDITABLE_FIELDS.find((f) => f.field === field)!);
  const height = Number(byField("applicantHeight"));
  if (!Number.isInteger(height) || height <= 0) {
    return `${name}: applicant height must be a whole number (cm)`;
  }

  const minAgeDate = new Date();
  minAgeDate.setFullYear(minAgeDate.getFullYear() - 18);
  const dob = parseLocalDate(byField("dateOfBirth"));
if (dob && dob > minAgeDate) {
    return `${name}: dependant must be at least 18 years old`;
  }

  const minExpiry = new Date(byField("passportDateIssued"));
  minExpiry.setMonth(minExpiry.getMonth() + MIN_PASSPORT_VALIDITY_MONTHS);
  if (new Date(byField("passportDateExpiry")) < minExpiry) {
    return `${name}: passport must have at least ${MIN_PASSPORT_VALIDITY_MONTHS} months validity remaining to process a one-year visa`;
  }
  return null;
}

function toUpdatePayload(overrides: Record<string, string>) {
  const payload: Record<string, string | number> = { ...overrides };
  if (payload.applicantHeight !== undefined) payload.applicantHeight = Number(payload.applicantHeight);
  return payload;
}

function fmt(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-gray-400 font-medium">{label}</p>
      <p className="text-sm text-gray-800 mt-0.5">{value || "—"}</p>
    </div>
  );
}

export default function DependantOnboardingDetailPage({ formId, backPath, allowReject }: Props) {
  const handleBack = useBackNavigation(backPath);
  const currentUserRole = useAuthStore((state) => state.auth?.user?.role);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<any>(null);
  const [employee, setEmployee] = useState<any>(null);
  const [editData, setEditData] = useState<Record<string, Record<string, string>>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [submittingCorrection, setSubmittingCorrection] = useState(false);
  const [viewingKey, setViewingKey] = useState<string | null>(null);

  const handleView = async (fileKey: string) => {
    setViewingKey(fileKey);
    try { await viewFileByKey(fileKey); } finally { setViewingKey(null); }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDependantOnboardingDetail(formId);
      setForm(res?.data?.form ?? null);
      setEmployee(res?.data?.employee ?? null);
    } finally {
      setLoading(false);
    }
  }, [formId]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!form) {
    return <div className="p-6 text-gray-500">Dependant onboarding form not found.</div>;
  }

  const dependants: any[] = employee?.visaImmigration ?? [];
  const steps: any[] = form.workflow?.steps ?? [];
  const transactions: any[] = form.transactions ?? [];

  const isTerminal = ["APPROVED", "REJECTED", "CANCELLED"].includes(form.status);
  const currentStepRole = steps.find((s: any) => s.stepOrder === form.currentStepOrder)?.role;
  const effectiveRole = currentUserRole === "GENERAL_HR_MANAGER" ? "SENIOR_MANAGER_HR" : currentUserRole;
  const latestCurrentStepTx = [...transactions]
    .filter((tx: any) => tx.stepOrder === form.currentStepOrder)
    .sort((a: any, b: any) => new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime())[0];
  const isMyTurn = !isTerminal && currentStepRole === effectiveRole && latestCurrentStepTx?.action === "PENDING";
  const lastReturnedTx = [...transactions].reverse().find((tx: any) => tx.action === "RETURNED");
  const isCorrection = isMyTurn && !!lastReturnedTx && form.currentStepOrder < lastReturnedTx.stepOrder;
  const lastReturnComment = lastReturnedTx?.comment;

  const setDepField = (depId: string, field: string, value: string) => {
    setEditData((prev) => ({
      ...prev,
      [depId]: { ...(prev[depId] ?? {}), [field]: value },
    }));
  };

  const handleSaveDependant = async (depId: string) => {
    const data = editData[depId];
    if (!data || Object.keys(data).length === 0) return;
    const dep = dependants.find((d) => d.id === depId);
    const validationError = validateDependantEdits(dep, data);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setSavingId(depId);
    try {
      await updateDependant(depId, toUpdatePayload(data));
      setEditData((prev) => { const n = { ...prev }; delete n[depId]; return n; });
      toast.success("Dependant updated");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update dependant");
    } finally {
      setSavingId(null);
    }
  };

  // Persist any unsaved field edits before sending the form back for re-review,
  // so the reviewer sees the corrected details.
  const handleSubmitCorrection = async () => {
    const pending = Object.entries(editData).filter(([, data]) => Object.keys(data).length > 0);
    for (const [depId, data] of pending) {
      const validationError = validateDependantEdits(dependants.find((d) => d.id === depId), data);
      if (validationError) {
        toast.error(validationError);
        return;
      }
    }

    setSubmittingCorrection(true);
    try {
      for (const [depId, data] of pending) {
        await updateDependant(depId, toUpdatePayload(data));
        setEditData((prev) => { const n = { ...prev }; delete n[depId]; return n; });
      }
      await resolveDependantOnboardingCorrection(formId);
      toast.success("Correction submitted");
      handleBack();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit correction");
      await load();
    } finally {
      setSubmittingCorrection(false);
    }
  };

  return (
    <div className="pb-28 space-y-6">
      {/* ── Header ── */}
      <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" className="mt-0.5 shrink-0" onClick={handleBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-semibold text-gray-900">{form.candidateName}</h1>
            <Badge className={STATUS_COLORS[form.status] ?? "bg-gray-100 text-gray-800"}>
              {form.status.replace("_", " ")}
            </Badge>
          </div>
          <p className="text-sm text-gray-500 mt-0.5">
            Dependant Onboarding · {dependants.length} dependant{dependants.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {/* ── Workflow progress ── */}
      {steps.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-3">Approval Progress</p>
          <div className="flex items-center gap-0 overflow-x-auto pb-1">
            {steps.map((step: any, i: number) => {
              const approved = transactions.some(
                (tx) => tx.role === step.role && tx.action === "APPROVED"
              );
              const isCurrent = step.stepOrder === form.currentStepOrder;
              const isLast = i === steps.length - 1;
              return (
                <div key={step.id} className="flex items-center">
                  <div className="flex flex-col items-center min-w-[72px]">
                    <div className={`h-7 w-7 rounded-full flex items-center justify-center border-2 transition-colors ${
                      approved
                        ? "bg-green-500 border-green-500 text-white"
                        : isCurrent
                        ? "bg-blue-500 border-blue-500 text-white"
                        : "bg-white border-gray-300 text-gray-400"
                    }`}>
                      {approved ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <span className="text-[10px] font-bold">{step.stepOrder}</span>
                      )}
                    </div>
                    <span className={`text-[10px] mt-1 text-center leading-tight font-medium ${
                      isCurrent ? "text-blue-600" : approved ? "text-green-600" : "text-gray-400"
                    }`}>
                      {STEP_ROLE[step.stepOrder] ?? step.role}
                    </span>
                  </div>
                  {!isLast && (
                    <div className={`h-0.5 w-8 mb-4 shrink-0 ${approved ? "bg-green-400" : "bg-gray-200"}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Correction banner ── */}
      {isCorrection && lastReturnComment && (
        <div className="flex items-start gap-3 bg-orange-50 border border-orange-200 rounded-xl px-4 py-3">
          <AlertCircle className="h-4 w-4 text-orange-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-orange-800">Correction Requested</p>
            <p className="text-sm text-orange-700 mt-0.5 italic">"{lastReturnComment}"</p>
            <p className="text-xs text-orange-600 mt-1">Update the dependant information or replace documents below, then submit.</p>
          </div>
        </div>
      )}

      {/* ── Dependants ── */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500 flex items-center gap-2">
          <User className="h-4 w-4" /> Dependants
        </h2>
        {dependants.length === 0 && (
          <p className="text-sm text-gray-400">No dependants found.</p>
        )}
        {dependants.map((dep: any) => {
          const relColor = RELATION_COLORS[dep.relationWithCandidate] ?? "bg-gray-50 text-gray-700 border-gray-200";
          const requiredDocs = REQUIRED_DOCS[dep.relationWithCandidate] ?? [];
          const uploadedTypes = new Set((dep.documents ?? []).map((d: any) => d.documentType));
          const allUploaded = requiredDocs.every((d) => uploadedTypes.has(d.type));
          const overrides = editData[dep.id] ?? {};
          const hasEdits = Object.keys(overrides).length > 0;

          return (
            <div key={dep.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              {/* Dependant header */}
              <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-gray-100 bg-gray-50/50">
                <div className="flex items-center gap-2.5">
                  <span className="font-semibold text-gray-900">{dep.passportFullName}</span>
                  <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${relColor}`}>
                    {RELATION_LABEL[dep.relationWithCandidate] ?? dep.relationWithCandidate}
                  </span>
                </div>
                <span className={`text-[11px] font-medium ${allUploaded ? "text-green-600" : "text-amber-600"}`}>
                  {allUploaded ? "✓ All docs uploaded" : "Docs incomplete"}
                </span>
              </div>

              {/* Passport details — editable in correction mode */}
              {isCorrection ? (
                <div className="px-5 py-4 border-b border-gray-100 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {EDITABLE_FIELDS.map(({ field, label, type, required, wide }) => {
                      const value = overrides[field] ?? toInputValue(type, dep[field]);
                      const onValue = (v: string) => setDepField(dep.id, field, v);
                      return (
                        <div key={field} className={`space-y-1 ${wide ? "col-span-2 sm:col-span-3" : ""}`}>
                          <Label className="text-xs text-gray-500">
                            {label}{required ? " *" : " (Optional)"}
                          </Label>
                          {type === "gender" ? (
                            <Select value={value} onValueChange={onValue}>
                              <SelectTrigger className="h-8 text-sm">
                                <SelectValue placeholder="Select gender" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="MALE">Male</SelectItem>
                                <SelectItem value="FEMALE">Female</SelectItem>
                                <SelectItem value="OTHER">Other</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : type === "country" ? (
                            <ReactSelect
                              options={countryOptions}
                              value={countryOptions.find((o) => o.value === value) ?? null}
                              onChange={(opt) => onValue(opt?.value ?? "")}
                              placeholder="Search country..."
                              isClearable={!required}
                            />
                          ) : (
                            <Input
                              type={type}
                              value={value}
                              onChange={(e) => onValue(e.target.value)}
                              className="h-8 text-sm"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {hasEdits && (
                    <Button
                      size="sm"
                      className="gap-1.5"
                      disabled={savingId === dep.id}
                      onClick={() => handleSaveDependant(dep.id)}
                    >
                      {savingId === dep.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Save Changes
                    </Button>
                  )}
                </div>
              ) : (
                <div className="px-5 py-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 border-b border-gray-100">
                  <Field label="Passport No." value={dep.passportNumber} />
                  <Field label="Nationality" value={dep.passportNationality} />
                  <Field label="Date of Birth" value={fmt(dep.dateOfBirth)} />
                  <Field label="Gender" value={dep.gender} />
                  <Field label="Issued" value={fmt(dep.passportDateIssued)} />
                  <Field label="Expiry" value={fmt(dep.passportDateExpiry)} />
                  <Field label="Place of Issue" value={dep.passportPlaceIssued} />
                </div>
              )}

              {/* Documents */}
              <div className="px-5 py-4">
                <p className="text-[11px] uppercase tracking-wide text-gray-400 font-medium mb-2.5 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> Documents
                </p>
                {isCorrection ? (
                  <DependantDocumentSlots
                    visaImmigrationId={dep.id}
                    relationWithCandidate={dep.relationWithCandidate}
                    existingDocuments={dep.documents ?? []}
                    allowReplace
                    onUploaded={load}
                  />
                ) : (
                  <div className="space-y-1.5">
                    {requiredDocs.map((rd) => {
                      const uploaded = uploadedTypes.has(rd.type);
                      const doc = (dep.documents ?? []).find((d: any) => d.documentType === rd.type);
                      return (
                        <div key={rd.type} className="flex items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-2">
                            {uploaded ? (
                              <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                            ) : (
                              <XCircle className="h-4 w-4 text-gray-300 shrink-0" />
                            )}
                            <span className={uploaded ? "text-gray-800" : "text-gray-400"}>{rd.label}</span>
                          </div>
                          {doc?.fileKey && (
                            <button
                              type="button"
                              onClick={() => handleView(doc.fileKey)}
                              disabled={viewingKey === doc.fileKey}
                              className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 disabled:opacity-50 shrink-0"
                            >
                              {viewingKey === doc.fileKey ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                              View
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {requiredDocs.length === 0 && (
                      <p className="text-xs text-gray-400">No required documents defined.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Approval timeline ── */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Timeline</h2>
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100">
          {transactions.length === 0 && (
            <p className="text-sm text-gray-400 px-5 py-4">No transactions yet.</p>
          )}
          {transactions.map((tx: any) => (
            <div key={tx.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {tx.action === "APPROVED" ? (
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                  ) : tx.action === "REJECTED" ? (
                    <XCircle className="h-4 w-4 text-red-500" />
                  ) : (
                    <Circle className="h-4 w-4 text-gray-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-gray-800">
                      {tx.user?.name ?? tx.role.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs text-gray-400">{tx.role.replace(/_/g, " ")}</span>
                    <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${TX_ACTION_STYLE[tx.action] ?? "text-gray-600 bg-gray-50 border-gray-200"}`}>
                      {tx.action}
                    </span>
                  </div>
                  {tx.comment && (
                    <p className="text-xs text-gray-500 mt-1 italic">"{tx.comment}"</p>
                  )}
                </div>
              </div>
              <span className="text-xs text-gray-400 whitespace-nowrap shrink-0 pt-0.5">{fmt(tx.actedAt)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Correction submit — shown only to Division ER when correction is in progress */}
      {isCorrection && (
        <div
          className="fixed bottom-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg px-6 py-4"
          style={{ left: "var(--sidebar-width, 0px)" }}
        >
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-gray-600">
              Update the info / documents above, then submit the correction.
            </p>
            <Button
              disabled={submittingCorrection}
              onClick={handleSubmitCorrection}
              variant="outline"
              className="gap-2 shrink-0 cursor-pointer"
            >
              {submittingCorrection && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Correction
            </Button>
          </div>
        </div>
      )}

      {/* Standard approve/reject — shown only when it's this user's turn and NOT in correction mode */}
      {isMyTurn && !isCorrection && (
        <OnboardingActionButtons
          id={form.id}
          fullName={form.candidateName}
          status={form.status}
          onApprove={async (comment) => {
            await approveDependantOnboarding(form.id, comment);
            handleBack();
          }}
          onRequestCorrection={async (comment) => {
            await requestDependantOnboardingCorrection(form.id, comment);
            handleBack();
          }}
          onReject={
            allowReject
              ? async (comment) => {
                  await rejectDependantOnboarding(form.id, comment);
                  handleBack();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
