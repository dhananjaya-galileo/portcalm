"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useBackNavigation, canGoBack } from "@/hooks/useBackNavigation";
import { formatAddress } from "@/utils/address";
import {
  ArrowLeft,
  Loader2,
  FileText,
  Eye,
  Download,
  RefreshCw,
  Upload,
  Check,
  AlertCircle,
  User,
  Mail,
  Briefcase,
  Banknote,
  Home,
  Stethoscope,
  Plane,
  History,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { getEmployeeById, replaceEmployeeDocument } from "@/api/employee";
import { viewDocumentByKey } from "@/api/executives";
import { downloadFileByKey } from "@/utils/download-file";
import { getReplaceFileRule } from "@/utils/document-file-rules";
import { formatDepartmentName } from "@/utils/slug-id";
import { parseLocalDate } from "@/utils/date-format";
import { formatDocumentTypeDisplay, getDocumentTypeLabel } from "@/utils/document-display";
import {
  formatProbationPeriodValue,
  PROBATION_PERIOD_LABEL,
} from "@/utils/probation-period";
import { formatOrgUnitDisplay } from "@/utils/org-unit";
import DependantOnboardingToolbar from "@/components/common/dependant-onboarding/DependantOnboardingToolbar";
import DependantDocumentSlots from "@/components/common/dependant-onboarding/DependantDocumentSlots";
import EmployeeMovementActions, {
  type EmployeeMovementActionsHandle,
} from "@/components/modules/super-admin/EmployeeMovementActions";
import EmployeeHealthCheckHistory from "@/components/modules/super-admin/EmployeeHealthCheckHistory";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MAX_REPLACE_FILE_SIZE = 5 * 1024 * 1024; // 5MB

function formatDate(val: string | null | undefined) {
  if (!val) return null;
  try {
    const d = parseLocalDate(val);
    return d ? d.toLocaleDateString() : null;
  } catch {
    return null;
  }
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object" && value !== null && "name" in value)
    return (value as { name?: string }).name ?? "—";
  return String(value);
}

function isTruthyLike(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return (
      normalized !== "" &&
      !["false", "0", "no", "pending", "null", "undefined"].includes(normalized)
    );
  }
  if (typeof value === "object" && value !== null) {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return false;
}

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="py-2 border-b border-slate-100 last:border-0 last:pb-0 first:pt-0">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-900 break-words">
        {formatValue(value)}
      </p>
    </div>
  );
}

function DataCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </h3>
      {children}
    </div>
  );
}

function formatSubdivisionLabel(
  code: string | null | undefined,
  name: string | null | undefined,
) {
  if (name) return name;
  if (!code) return "—";
  return String(code).match(/^\d+/)?.[0] ?? code;
}

function formatDocType(type: string) {
  return (type ?? "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function ExecutiveEmployeeDetailPage({
  id,
  backPath = "/executive/employees",
  showEmploymentHistory = false,
  gateUnapprovedOfferLetters = false,
  allowDocumentReplace = false,
  allowMovementRecords = false,
  allowDependantActions = false,
  allowHealthCheckHistory = false,
  healthCheckHistoryReadOnly = false,
}: {
  id: string;
  backPath?: string;
  showEmploymentHistory?: boolean;
  /** Division ER/Head only see offer letters etc. once Sr. Manager HR has signed them. */
  gateUnapprovedOfferLetters?: boolean;
  /** Super Admin only: lets the user re-upload a file for an existing document. */
  allowDocumentReplace?: boolean;
  /** Super Admin / Payroll: shows Rejoin / Internal Transfer actions in the header. */
  allowMovementRecords?: boolean;
  /** Super Admin / Payroll: shows the health check history card on the visa tab. */
  allowHealthCheckHistory?: boolean;
  /** Payroll Head: the health check history card is view-only. */
  healthCheckHistoryReadOnly?: boolean;
  /** Shows the add-dependant toolbar and dependant document uploads on the visa tab. */
  allowDependantActions?: boolean;
}) {
  const handleBack = useBackNavigation(backPath);
  const [employee, setEmployee] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<Set<string>>(new Set());
  const [downloadingDoc, setDownloadingDoc] = useState<Set<string>>(new Set());
  const [replaceDialogDoc, setReplaceDialogDoc] = useState<{
    id: string;
    displayName: string;
    documentType?: string;
  } | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceError, setReplaceError] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const movementActionsRef = useRef<EmployeeMovementActionsHandle>(null);

  const handleViewDoc = async (docId: string, fileKey: string) => {
    setViewingDoc((prev) => new Set(prev).add(docId));
    try {
      const url = await viewDocumentByKey(fileKey);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error("Failed to open document");
    } finally {
      setViewingDoc((prev) => {
        const next = new Set(prev);
        next.delete(docId);
        return next;
      });
    }
  };

  const handleDownloadDoc = async (
    docId: string,
    fileKey: string,
    downloadName: string,
  ) => {
    setDownloadingDoc((prev) => new Set(prev).add(docId));
    try {
      await downloadFileByKey(fileKey, downloadName);
      toast.success("Download started");
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingDoc((prev) => {
        const next = new Set(prev);
        next.delete(docId);
        return next;
      });
    }
  };

  const handleReplaceClick = (docId: string, displayName: string, documentType?: string) => {
    setReplaceDialogDoc({ id: docId, displayName, documentType });
    setReplaceFile(null);
    setReplaceError(null);
  };

  const handleReplaceDialogOpenChange = (open: boolean) => {
    if (open || replacing) return;
    setReplaceDialogDoc(null);
    setReplaceFile(null);
    setReplaceError(null);
    if (replaceInputRef.current) replaceInputRef.current.value = "";
  };

  const handleReplaceFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const rule = getReplaceFileRule(replaceDialogDoc?.documentType);
    if (!rule.mimeTypes.includes(file.type)) {
      setReplaceError(rule.typeError);
      setReplaceFile(null);
      return;
    }
    if (file.size > MAX_REPLACE_FILE_SIZE) {
      setReplaceError("File size must be 5MB or less");
      setReplaceFile(null);
      return;
    }

    setReplaceError(null);
    setReplaceFile(file);
  };

  const handleViewReplaceFile = () => {
    if (!replaceFile) return;
    const url = URL.createObjectURL(replaceFile);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleReplaceConfirm = async () => {
    if (!replaceFile || !replaceDialogDoc || !employee?.id) return;

    setReplacing(true);
    try {
      const formData = new FormData();
      formData.append("file", replaceFile);
      await replaceEmployeeDocument(employee.id, replaceDialogDoc.id, formData);
      toast.success("Document replaced successfully");
      await refreshEmployee();
      setReplaceDialogDoc(null);
      setReplaceFile(null);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    } catch {
      setReplaceError("Failed to replace document. Please try again.");
      toast.error("Failed to replace document");
    } finally {
      setReplacing(false);
    }
  };

  useEffect(() => {
    const fetchEmployee = async () => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const res = await getEmployeeById(id);
        setEmployee(res?.data ?? null);
      } catch {
        setError("Failed to load employee details");
        setEmployee(null);
      } finally {
        setLoading(false);
      }
    };
    fetchEmployee();
  }, [id]);

  const refreshEmployee = async () => {
    if (!employee?.id) return;
    const updated = await getEmployeeById(employee.id);
    setEmployee(updated?.data ?? employee);
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
        <div className="rounded-full bg-slate-100 p-4">
          <Loader2 className="h-8 w-8 animate-spin text-slate-600" />
        </div>
        <p className="text-sm text-slate-500">Loading employee details...</p>
      </div>
    );
  }

  if (error || !employee) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <Button
          variant="ghost"
          size="sm"
          className="gap-2"
          onClick={handleBack}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to employees
        </Button>
        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-8 text-center">
          <p className="text-sm font-medium text-red-700">
            {error ?? "Employee not found"}
          </p>
        </div>
      </div>
    );
  }

  const documents = employee.documents ?? [];
  const emergencyContacts = employee.emergencyContacts ?? [];
  const languageSkills = employee.languageSkills ?? [];
  const computerSkills = employee.computerSkills ?? [];
  const previousEmployments = employee.previousEmployments ?? [];
  const educations = employee.educations ?? [];
  const personalReferences = employee.personalReferences ?? [];
  const allowances = employee.allowances ?? [];
  const variablePays = employee.variablePays ?? [];
  const visaImmigration = employee.visaImmigration ?? [];
  const rejoins = employee.rejoins ?? [];
  const internalTransfers = employee.internalTransfers ?? [];
  const profilePhotoUrl = employee.profilePhotoUrl ?? null;
  const hasNicOrPassportUpload = documents.some(
    (doc: {
      documentType?: string;
      fileName?: string;
      fileKey?: string;
      fileUrl?: string;
    }) =>
      ["NIC", "PASSPORT", "PASSPORT-PAGES"].includes(doc.documentType ?? "") &&
      Boolean(doc.fileKey || doc.fileName || doc.fileUrl),
  );

  const APPROVAL_GATED_TYPES = new Set([
    "OFFER-LOCAL",
    "OFFER-EXPAT",
    "VISA-PROC-CON",
    "INVITE-LETTER",
    "CONTRACT-GEN",
  ]);
  const visibleDocs = gateUnapprovedOfferLetters
    ? documents.filter(
      (doc: { documentType?: string; isApproved?: boolean }) =>
        !APPROVAL_GATED_TYPES.has(doc.documentType ?? "") ||
        doc.isApproved === true,
    )
    : documents;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Back */}
      <Link
        href={backPath}
        onClick={(e) => {
          // Prefer browser-history back so the list page's filters (kept in
          // its URL query string) are restored instead of reset; keep the
          // plain href as a fallback for direct links / new-tab opens.
          if (canGoBack()) {
            e.preventDefault();
            handleBack();
          }
        }}
        className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to employees
      </Link>

      {/* Header card */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-white p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <Avatar className="h-24 w-24 shrink-0 ring-4 ring-white shadow-lg">
            {profilePhotoUrl ? (
              <AvatarImage
                src={profilePhotoUrl}
                alt=""
                className="object-cover"
              />
            ) : null}
            <AvatarFallback className="bg-gradient-to-br from-slate-200 to-slate-300 text-xl font-semibold text-slate-700">
              {(employee.fullName ?? "E")
                .split(" ")
                .map((n: string) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {employee.fullName ?? employee.nameWithInitials ?? "Employee"}
            </h1>
            <p className="mt-1 text-slate-600">
              {employee.employeeNo ?? employee.employeeId ?? "—"}
              {employee.department && (
                <> · {formatDepartmentName(employee.department.name)}</>
              )}
            </p>
            {employee.activeCarder && (
              <span
                className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${employee.employmentStatus === "CONFIRMED"
                  ? "bg-emerald-100 text-emerald-800"
                  : employee.employmentStatus === "PROBATION"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-700"
                  }`}
              >
                {employee.employmentStatus ?? "—"}
              </span>
            )}
          </div>
          {allowMovementRecords && (
            <div className="sm:self-start">
              <EmployeeMovementActions
                ref={movementActionsRef}
                employee={employee}
                onSaved={refreshEmployee}
              />
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="personal" className="w-full">
        <TabsList className="w-full sm:w-auto justify-start flex-wrap sm:flex-nowrap gap-2 p-1.5 bg-slate-100/80 rounded-xl h-auto overflow-x-auto">
          <TabsTrigger
            value="personal"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <User className="h-4 w-4 mr-2 shrink-0" />
            Personal
          </TabsTrigger>
          <TabsTrigger
            value="contact"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Mail className="h-4 w-4 mr-2 shrink-0" />
            Contact
          </TabsTrigger>
          <TabsTrigger
            value="employment"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Briefcase className="h-4 w-4 mr-2 shrink-0" />
            Employment
          </TabsTrigger>
          <TabsTrigger
            value="compensation"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Banknote className="h-4 w-4 mr-2 shrink-0" />
            Compensation
          </TabsTrigger>
          <TabsTrigger
            value="residency"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Home className="h-4 w-4 mr-2 shrink-0" />
            Residency
          </TabsTrigger>
          <TabsTrigger
            value="health"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Stethoscope className="h-4 w-4 mr-2 shrink-0" />
            Health & PCB
          </TabsTrigger>
          <TabsTrigger
            value="visa"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Plane className="h-4 w-4 mr-2 shrink-0" />
            Visa & Travel
          </TabsTrigger>
          <TabsTrigger
            value="documents"
            className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <FileText className="h-4 w-4 mr-2 shrink-0" />
            Documents ({visibleDocs.length})
          </TabsTrigger>
          {showEmploymentHistory &&
            (rejoins.length > 0 || internalTransfers.length > 0) && (
              <TabsTrigger
                value="history"
                className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
              >
                <History className="h-4 w-4 mr-2 shrink-0" />
                Employment History ({rejoins.length + internalTransfers.length})
              </TabsTrigger>
            )}
        </TabsList>

        <TabsContent value="personal" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Basic info">
              <Field label="Full name" value={employee.fullName} />
              <Field
                label="Name with initials"
                value={employee.nameWithInitials}
              />
              <Field label="Called name" value={employee.calledName} />
              <Field
                label="Date of birth"
                value={formatDate(employee.dateOfBirth)}
              />
              <Field label="Place of birth" value={employee.placeOfBirth} />
              <Field label="Gender" value={employee.gender} />
            </DataCard>
            <DataCard title="Family & identity">
              <Field label="Marital status" value={employee.maritalStatus} />
              <Field label="Religion" value={employee.religion} />
              <Field label="Other religion" value={employee.otherReligion} />
              <Field label="Nationality" value={employee.nationality} />
              <Field label="NIC/Passport" value={employee.nicOrPassport} />
              <Field label="Is passport" value={employee.isPassport} />
              <Field label="TIN number" value={employee.tinNumber} />
            </DataCard>
            {languageSkills.length > 0 && (
              <DataCard title="Language skills">
                {languageSkills.map((ls: any, i: number) => (
                  <div
                    key={ls.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-xs text-slate-500">
                      {formatValue(ls.language)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-700">
                      Speak: {formatValue(ls.speak ?? ls.speakLevel)} · Read:{" "}
                      {formatValue(ls.read ?? ls.readLevel)} · Write:{" "}
                      {formatValue(ls.write ?? ls.writeLevel)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
          </div>
        </TabsContent>

        <TabsContent value="contact" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Contact details">
              <Field label="Email" value={employee.email} />
              <Field label="Phone" value={employee.contactNumber} />
              <Field label="Work email" value={employee.workEmail} />
            </DataCard>
            <DataCard title="Address">
              <Field
                label="Permanent address"
                value={formatAddress(employee.permanentAddress)}
              />
              <Field
                label="Residential address"
                value={formatAddress(employee.residentialAddress)}
              />
              <Field
                label="Country of residence"
                value={employee.countryOfResidence}
              />
              <Field label="Province" value={employee.province} />
            </DataCard>
            {personalReferences.length > 0 && (
              <DataCard title="Personal references">
                {personalReferences.map((pr: any, i: number) => (
                  <div
                    key={pr.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {formatValue(pr.name)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatValue(pr.designation)} ·{" "}
                      {formatValue(pr.contactNo)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
            {emergencyContacts.length > 0 && (
              <DataCard title="Emergency contacts">
                {emergencyContacts.map((ec: any, i: number) => (
                  <div
                    key={ec.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {formatValue(ec.emergencyContactName)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatValue(ec.emergencyRelationship)} ·{" "}
                      {formatValue(ec.emergencyMobileNo)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
          </div>
        </TabsContent>

        <TabsContent value="employment" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Employment info">
              <Field label="Employee ID" value={employee.employeeId} />
              <Field label="Employee no" value={employee.employeeNo} />
              <Field label="HR no" value={employee.hrNo} />
              <Field
                label="Department"
                value={
                  employee.department
                    ? formatDepartmentName(employee.department.name)
                    : null
                }
              />
              <Field label="Designation" value={employee.designation?.title} />
              <Field
                label="Division"
                value={formatOrgUnitDisplay(
                  employee.divisionCode,
                  employee.divisionName,
                )}
              />
              <Field
                label="Subdivision"
                value={formatOrgUnitDisplay(
                  employee.subdivisionCode,
                  employee.subdivisionName,
                )}
              />
            </DataCard>
            <DataCard title="Position & dates">
              <Field label="Status" value={employee.employmentStatus} />
              <Field label="Type" value={employee.employmentType} />
              <Field label="Grade" value={employee.grade} />
              <Field
                label="Position applied for"
                value={employee.positionAppliedFor}
              />
              <Field
                label="Commencement date"
                value={formatDate(employee.commencementDate)}
              />
              <Field
                label="Contract end date"
                value={formatDate(employee.contractEndDate)}
              />
              <Field
                label="Previous contract end date"
                value={formatDate(employee.previousContractEndDate)}
              />
              <Field
                label="Joining date"
                value={formatDate(employee.joiningDate)}
              />
              <Field
                label={PROBATION_PERIOD_LABEL}
                value={formatProbationPeriodValue(employee.probationPeriod)}
              />
            </DataCard>
            <DataCard title="Work details">
              <Field label="Shift time" value={employee.shiftTime} />
              <Field label="Work location" value={employee.workLocation} />
              <Field label="Is supervisor" value={employee.isSupervisor} />
              <Field label="How did you hear" value={employee.howDidYouHear} />
            </DataCard>
            {previousEmployments.length > 0 && (
              <DataCard title="Previous employment">
                {previousEmployments.map((pe: any, i: number) => (
                  <div
                    key={pe.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {formatValue(pe.companyName)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatValue(pe.employmentPeriod)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
            {computerSkills.length > 0 && (
              <DataCard title="Computer skills">
                {computerSkills.map((cs: any, i: number) => (
                  <div
                    key={cs.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {formatValue(cs.skillName)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatValue(cs.proficiency)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
          </div>
        </TabsContent>

        <TabsContent value="compensation" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Salary">
              <Field label="Basic salary" value={employee.basicSalary} />
              <Field
                label="EPF/ETF deduction"
                value={employee.epfEtfDeduction}
              />
              <Field label="Other allowance" value={employee.otherAllowance} />
              <Field label="Currency" value={employee.currencyType} />
            </DataCard>
            <DataCard title="Bank details">
              <Field label="Bank name" value={employee.bankName} />
              <Field
                label="Account holder"
                value={employee.accountHolderName}
              />
              <Field
                label="Account number"
                value={employee.bankAccountNumber}
              />
              <Field label="Bank branch" value={employee.bankBranch} />
              <Field label="Swift code" value={employee.swiftCode} />
            </DataCard>
            <DataCard title="Old account">
              <Field
                label="Old account number"
                value={employee.oldAccountNumber}
              />
              <Field label="Old bank code" value={employee.oldBankCode} />
              <Field label="Old branch code" value={employee.oldBranchCode} />
            </DataCard>
            {allowances.length > 0 && (
              <DataCard title="Allowances">
                {allowances.map((a: any, i: number) => (
                  <div
                    key={a.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {formatValue(a.allowanceType)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatValue(a.amount)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
            {variablePays.length > 0 && (
              <DataCard title="Variable pay">
                {variablePays.map((vp: any, i: number) => (
                  <div
                    key={vp.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {formatValue(vp.variableType)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatValue(vp.amount)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
          </div>
        </TabsContent>

        <TabsContent value="residency" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Residency status">
              <Field label="Is expat" value={employee.isExpat} />
              <Field label="Entry type" value={employee.entryType} />
              <Field label="Active carder" value={employee.activeCarder} />
              <Field
                label="Division representator"
                value={employee.divisionRepresentator}
              />
            </DataCard>
            <DataCard title="Inactive details">
              <Field
                label="Reason for inactive"
                value={employee.reasonForInactive}
              />
              <Field
                label="Date of inactive"
                value={formatDate(employee.dateOfInactive)}
              />
              <Field
                label="Group date of join"
                value={formatDate(employee.groupDateOfJoin)}
              />
              <Field label="Remark" value={employee.remark} />
            </DataCard>
            <DataCard title="Blacklist / rehire compliance">
              <Field label="Is blacklisted" value={employee.isBlacklisted} />
              <Field label="Blacklist reason" value={employee.blacklistReason} />
              <Field
                label="Blacklisted at"
                value={formatDate(employee.blacklistedAt)}
              />
            </DataCard>
          </div>
        </TabsContent>

        <TabsContent value="health" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Health">
              <Field
                label="Physical disability"
                value={employee.physicalDisability}
              />
              <Field label="Major illnesses" value={employee.majorIllnesses} />
            </DataCard>
            <DataCard title="Current employment (applicant)">
              <Field label="Company name" value={employee.currentCompanyName} />
              <Field
                label="Head/supervisor"
                value={employee.currentHeadOrSupervisor}
              />
              <Field
                label="Employment period"
                value={employee.currentEmploymentPeriod}
              />
              <Field
                label="Position held"
                value={employee.currentPositionHeld}
              />
              <Field label="Salary drawn" value={employee.currentSalaryDrawn} />
              <Field
                label="Reason of leaving"
                value={employee.currentReasonOfLeaving}
              />
            </DataCard>
            <DataCard title="Previous PCB employment">
              <Field
                label="Date of appointment"
                value={formatDate(employee.pcbDateOfAppointment)}
              />
              <Field label="Position" value={employee.pcbPosition} />
              <Field label="Division" value={employee.pcbDivision} />
            </DataCard>
            {educations.length > 0 && (
              <DataCard title="Education">
                {educations.map((ed: any, i: number) => (
                  <div
                    key={ed.id ?? i}
                    className="py-2 border-b border-slate-100 last:border-0"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {formatValue(ed.institution)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatValue(ed.educationType)} ·{" "}
                      {formatDate(ed.yearFrom)} – {formatDate(ed.yearTo)}
                    </p>
                  </div>
                ))}
              </DataCard>
            )}
          </div>
        </TabsContent>

        <TabsContent value="visa" className="mt-6">
          {allowDependantActions && employee.isExpat && (
            <DependantOnboardingToolbar
              employeeId={employee.id}
              visaImmigration={visaImmigration}
              onChanged={refreshEmployee}
            />
          )}
          {allowHealthCheckHistory && employee.isExpat && (
            <EmployeeHealthCheckHistory
              employeeId={employee.id}
              readOnly={healthCheckHistoryReadOnly}
              hasSelfVisa={visaImmigration.some(
                (v: any) => (v.relationWithCandidate ?? "SELF") === "SELF",
              )}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Join & document flags">
              <Field
                label="Division ER mark joined"
                value={employee.divisionErMarkJoined}
              />
              <Field
                label="Onboarding reviewer confirmed"
                value={employee.onBoardingReviewerConfirmed}
              />
              <Field label="Request number" value={employee.requestNumber} />
              <Field
                label="Police clearance certificate"
                value={employee.policeClearanceCertificate}
              />
              <Field
                label="NIC/Passport doc"
                value={isTruthyLike(employee.nicOrPassportDoc) || hasNicOrPassportUpload}
              />
            </DataCard>
            <DataCard title="Induction">
              <Field
                label="Induction completed"
                value={employee.inductionCompleted}
              />
              <Field
                label="Induction date"
                value={formatDate(employee.inductionDate)}
              />
              <Field label="Induction booked" value={employee.inductionBooked} />
              <Field
                label="Induction booked date"
                value={formatDate(employee.inductionBookedDate)}
              />
              <Field
                label="Induction booking notes"
                value={employee.inductionBookingNotes}
              />
            </DataCard>
            <DataCard title="Visa status">
              <Field label="LE visa issued" value={employee.isLeVisaIssued} />
              <Field
                label="Entry visa issued"
                value={employee.isEntryVisaIssued}
              />
              <Field label="RV issued" value={employee.isRvIssued} />
              <Field
                label="Has POEA approval"
                value={employee.hasPoeaApproval}
              />
              <Field
                label="PCEC reference number"
                value={employee.pcecReferenceNumber}
              />
              <Field label="PCEC cleared" value={employee.isPcecCleared} />
              <Field
                label="Passport handed over"
                value={employee.isPassportHandOvered}
              />
              <Field
                label="Passport collected"
                value={employee.isPassportCollected}
              />
              <Field label="HCU cleared" value={employee.isHcuCleared} />
              <Field
                label="HCU appointment confirmed"
                value={employee.hcuAppointmentConfirm}
              />
              <Field
                label="HCU slot not available"
                value={employee.hcuSlotNotAvailable}
              />
            </DataCard>
            <DataCard title="Flight details">
              <Field label="Flight number" value={employee.flightNumber} />
              <Field
                label="Departure"
                value={
                  employee.departureDateTime
                    ? new Date(employee.departureDateTime).toLocaleString()
                    : null
                }
              />
              <Field
                label="Arrival"
                value={
                  employee.arrivalDateTime
                    ? new Date(employee.arrivalDateTime).toLocaleString()
                    : null
                }
              />
              <Field
                label="Departure location"
                value={employee.departureLocation}
              />
              <Field
                label="Arrival location"
                value={employee.arrivalLocation}
              />
              <Field label="Air mail number" value={employee.airMailNumber} />
            </DataCard>
            {visaImmigration.length > 0 &&
              visaImmigration.flatMap((vi: any, i: number) => {
                const visaTitle =
                  visaImmigration.length > 1
                    ? `Visa / Immigration ${i + 1}`
                    : "Visa / Immigration";
                return [
                <DataCard key={vi.id ?? i} title={`${visaTitle} — Passport`}>
                  <Field label="Relation" value={vi.relationWithCandidate} />
                  <Field label="Passport number" value={vi.passportNumber} />
                  <Field label="Passport name" value={vi.passportFullName} />
                  <Field label="Nationality" value={vi.passportNationality} />
                  <Field label="Place issued" value={vi.passportPlaceIssued} />
                  <Field
                    label="Passport issued"
                    value={formatDate(vi.passportDateIssued)}
                  />
                  <Field
                    label="Passport expiry"
                    value={formatDate(vi.passportDateExpiry)}
                  />
                  <Field label="Departure country" value={vi.departureCountry} />
                  <Field label="Gender" value={vi.gender} />
                  <Field label="Date of birth" value={formatDate(vi.dateOfBirth)} />
                  <Field label="Former nationality" value={vi.formerNationality} />
                  <Field label="Height (cm)" value={vi.applicantHeight} />
                  <Field label="Identification marks" value={vi.identificationMarks} />
                  <Field
                    label="Naturalization date"
                    value={formatDate(vi.naturalizationDate)}
                  />
                  <Field label="Naturalization place" value={vi.naturalizationPlace} />
                  <Field label="Passport comments" value={vi.passportComments} />
                  {allowDependantActions && (vi.relationWithCandidate === "SPOUSE" || vi.relationWithCandidate === "CHILDREN") && (
                    <div className="pt-3">
                      <DependantDocumentSlots
                        visaImmigrationId={vi.id}
                        relationWithCandidate={vi.relationWithCandidate}
                        existingDocuments={vi.documents ?? []}
                        onUploaded={refreshEmployee}
                      />
                    </div>
                  )}
                  {Array.isArray(vi.employmentVisaReferences) &&
                    vi.employmentVisaReferences.map((ref: any, j: number) => (
                      <Fragment key={j}>
                        <Field
                          label={`Country of employment${vi.employmentVisaReferences.length > 1 ? ` (${j + 1})` : ""}`}
                          value={ref.countryOfEmployment}
                        />
                        <Field
                          label={`Visa reference number${vi.employmentVisaReferences.length > 1 ? ` (${j + 1})` : ""}`}
                          value={ref.visaReferenceNumber}
                        />
                      </Fragment>
                    ))}
                </DataCard>,
                <DataCard key={`le-${vi.id ?? i}`} title={`${visaTitle} — Landing & entry`}>
                  <Field label="Endorsement type" value={vi.landingEndorsementType} />
                  <Field
                    label="LE issued date"
                    value={formatDate(vi.landingEndorsementIssuedDate)}
                  />
                  <Field
                    label="LE reissued date"
                    value={formatDate(vi.landingEndorsementReissuedDate)}
                  />
                  <Field
                    label="Entry visa issued date"
                    value={formatDate(vi.entryVisaIssuedDate)}
                  />
                  <Field
                    label="Entry visa reissued date"
                    value={formatDate(vi.entryVisaReissuedDate)}
                  />
                  <Field
                    label="POEA clearance date"
                    value={formatDate(vi.poeaClearanceDate)}
                  />
                  <Field
                    label="Arrival date to Sri Lanka"
                    value={formatDate(vi.arrivalDateToSriLanka)}
                  />
                </DataCard>,
                <DataCard key={`hc-${vi.id ?? i}`} title={`${visaTitle} — Health check`}>
                  <Field
                    label="Appointment date"
                    value={formatDate(vi.healthCheckAppointment)}
                  />
                  <Field label="Appointment time" value={vi.healthCheckAppointmentTime} />
                  <Field label="Result status" value={vi.healthCheckResultStatus} />
                  <Field
                    label="Passed date"
                    value={formatDate(vi.healthCheckPassedDate)}
                  />
                </DataCard>,
                <DataCard key={`rvc-${vi.id ?? i}`} title={`${visaTitle} — Residence visa`}>
                  <Field label="Application type" value={vi.residenceVisaApplicationType} />
                  <Field label="Visa number" value={vi.residenceVisaNumber} />
                  <Field
                    label="Issued date"
                    value={formatDate(vi.residenceVisaIssuedDate)}
                  />
                  <Field
                    label="Payment date"
                    value={formatDate(vi.residenceVisaPaymentDate)}
                  />
                  <Field
                    label="Expiry date"
                    value={formatDate(vi.residenceVisaExpiryDate)}
                  />
                  <Field label="Validity period" value={vi.residenceVisaValidityPeriod} />
                </DataCard>,
                ...(vi.previousPassports ?? []).map((pp: any, j: number) => (
                  <DataCard
                    key={`pp-${vi.id ?? i}-${j}`}
                    title={
                      vi.previousPassports.length > 1
                        ? `Previous Passport ${j + 1}`
                        : "Previous Passport"
                    }
                  >
                    <Field label="Passport number" value={pp.passportNumber} />
                    <Field label="Place issued" value={pp.placeIssued} />
                    <Field label="Date issued" value={formatDate(pp.dateIssued)} />
                    <Field label="Date expiry" value={formatDate(pp.dateExpiry)} />
                  </DataCard>
                )),
                ...(vi.previousResidenceVisas ?? []).map((rv: any, j: number) => (
                  <DataCard
                    key={`rv-${vi.id ?? i}-${j}`}
                    title={
                      vi.previousResidenceVisas.length > 1
                        ? `Previous RV ${j + 1}`
                        : "Previous RV"
                    }
                  >
                    <Field label="Application type" value={rv.residenceVisaApplicationType} />
                    <Field label="Visa number" value={rv.visaNumber} />
                    <Field label="Issued date" value={formatDate(rv.issuedDate)} />
                    <Field label="Payment date" value={formatDate(rv.visaPaymentDate)} />
                    <Field label="Expiry date" value={formatDate(rv.expiryDate)} />
                    <Field label="Validity period" value={rv.residenceVisaValidityPeriod} />
                  </DataCard>
                )),
                ...((vi.leHistories ?? []).length
                  ? [
                    <DataCard key={`leh-${vi.id ?? i}`} title={`${visaTitle} — LE history`}>
                      {vi.leHistories.map((h: any, j: number) => (
                        <Field
                          key={h.id ?? j}
                          label={vi.leHistories.length > 1 ? `LE issue date ${j + 1}` : "LE issue date"}
                          value={formatDate(h.leIssueDate)}
                        />
                      ))}
                    </DataCard>,
                  ]
                  : []),
              ];
              })}
          </div>
        </TabsContent>

        {showEmploymentHistory && (
          <TabsContent value="history" className="mt-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <DataCard title={`Rejoin history (${rejoins.length})`}>
                {rejoins.length === 0 ? (
                  <p className="text-sm text-slate-500">No rejoin records</p>
                ) : (
                  rejoins.map((rejoin: any, i: number) => (
                    <div
                      key={rejoin.id ?? i}
                      className="py-3 border-b border-slate-100 last:border-0 last:pb-0 first:pt-0"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900">
                          Rejoined on {formatDate(rejoin.rejoinDate) ?? "—"}
                        </p>
                        {allowMovementRecords && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 px-2 text-xs text-slate-600"
                            onClick={() => movementActionsRef.current?.editRejoin(rejoin)}
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </Button>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Employee no: {formatValue(rejoin.employeeNo)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Previous subdivision:{" "}
                        {formatSubdivisionLabel(
                          rejoin.previousSubdivisionCode,
                          rejoin.previousSubdivisionName,
                        )}
                      </p>
                      {rejoin.previousDesignationTitle && (
                        <p className="mt-1 text-xs text-slate-500">
                          Previous designation:{" "}
                          {formatValue(rejoin.previousDesignationTitle)}
                        </p>
                      )}
                      {rejoin.previousInactiveDate && (
                        <p className="mt-1 text-xs text-slate-500">
                          Previous inactive date:{" "}
                          {formatDate(rejoin.previousInactiveDate)}
                        </p>
                      )}
                      {rejoin.remarks && (
                        <p className="mt-1 text-xs text-slate-500">
                          Remarks: {formatValue(rejoin.remarks)}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </DataCard>

              <DataCard title={`Internal transfer history (${internalTransfers.length})`}>
                {internalTransfers.length === 0 ? (
                  <p className="text-sm text-slate-500">No internal transfer records</p>
                ) : (
                  internalTransfers.map((transfer: any, i: number) => (
                    <div
                      key={transfer.id ?? i}
                      className="py-3 border-b border-slate-100 last:border-0 last:pb-0 first:pt-0"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900">
                          Transferred on {formatDate(transfer.transferDate) ?? "—"}
                        </p>
                        {allowMovementRecords && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 px-2 text-xs text-slate-600"
                            onClick={() => movementActionsRef.current?.editTransfer(transfer)}
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </Button>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Employee no: {formatValue(transfer.employeeNo)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        From:{" "}
                        {formatSubdivisionLabel(
                          transfer.fromSubdivisionCode,
                          transfer.fromSubdivisionName,
                        )}
                        {transfer.fromDesignationTitle
                          ? ` · ${transfer.fromDesignationTitle}`
                          : ""}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        To:{" "}
                        {formatSubdivisionLabel(
                          transfer.toSubdivisionCode,
                          transfer.toSubdivisionName,
                        )}
                        {transfer.toDesignationTitle
                          ? ` · ${transfer.toDesignationTitle}`
                          : ""}
                      </p>
                      {transfer.groupDateOfJoin && (
                        <p className="mt-1 text-xs text-slate-500">
                          Group date of join: {formatDate(transfer.groupDateOfJoin)}
                        </p>
                      )}
                      {transfer.remarks && (
                        <p className="mt-1 text-xs text-slate-500">
                          Remarks: {formatValue(transfer.remarks)}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </DataCard>
            </div>
          </TabsContent>
        )}

        <TabsContent value="documents" className="mt-6">
          {(() => {
            return visibleDocs.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-16 text-center shadow-sm">
                <FileText className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">No documents</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(() => {
                  const depMap = new Map<string, { dependentName: string; dependentRelation: string }>();
                  for (const vi of visaImmigration) {
                    if (vi.id && vi.relationWithCandidate && vi.relationWithCandidate !== "SELF") {
                      depMap.set(vi.id, {
                        dependentRelation: String(vi.relationWithCandidate).toUpperCase(),
                        dependentName: vi.passportFullName ?? "",
                      });
                    }
                  }
                  return visibleDocs.map(
                    (doc: {
                      id: string;
                      documentType?: string;
                      fileName?: string;
                      fileKey?: string;
                      isApproved?: boolean;
                      visaImmigrationId?: string | null;
                    }) => {
                      const depInfo = doc.visaImmigrationId ? depMap.get(doc.visaImmigrationId) : undefined;
                      const displayName = formatDocumentTypeDisplay(
                        doc.documentType ?? "",
                        depInfo
                          ? { ...depInfo, fileName: doc.fileName }
                          : { candidateName: employee.fullName, fileName: doc.fileName },
                      );
                      return (
                        <div
                          key={doc.id}
                          className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-100">
                            <FileText className="h-5 w-5 text-slate-500" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <p className="text-sm font-medium text-slate-900 truncate cursor-default">
                                  {displayName}
                                </p>
                              </TooltipTrigger>
                              <TooltipContent>{displayName}</TooltipContent>
                            </Tooltip>
                            <p className="truncate text-xs text-slate-500">
                              {getDocumentTypeLabel(doc.documentType ?? "")}
                            </p>
                          </div>
                          {doc.fileKey && (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                onClick={() => handleViewDoc(doc.id, doc.fileKey!)}
                                disabled={viewingDoc.has(doc.id)}
                                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors disabled:opacity-50"
                                title="View"
                              >
                                {viewingDoc.has(doc.id) ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                onClick={() =>
                                  handleDownloadDoc(
                                    doc.id,
                                    doc.fileKey!,
                                    displayName,
                                  )
                                }
                                disabled={downloadingDoc.has(doc.id)}
                                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors disabled:opacity-50"
                                title="Download"
                              >
                                {downloadingDoc.has(doc.id) ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Download className="h-4 w-4" />
                                )}
                              </button>
                              {allowDocumentReplace && (
                                <button
                                  onClick={() =>
                                    handleReplaceClick(doc.id, displayName, doc.documentType)
                                  }
                                  disabled={
                                    replacing && replaceDialogDoc?.id === doc.id
                                  }
                                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors disabled:opacity-50"
                                  title="Replace"
                                >
                                  {replacing && replaceDialogDoc?.id === doc.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <RefreshCw className="h-4 w-4" />
                                  )}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                })()}
              </div>
            );
          })()}
        </TabsContent>
      </Tabs>

      {allowDocumentReplace && (
        <Dialog
          open={!!replaceDialogDoc}
          onOpenChange={handleReplaceDialogOpenChange}
        >
          <DialogContent className="sm:max-w-md bg-white">
            <DialogHeader>
              <DialogTitle>Replace Document</DialogTitle>
              <DialogDescription>
                Upload a new file to replace this document. {getReplaceFileRule(replaceDialogDoc?.documentType).hint}, max 5MB.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              {replaceDialogDoc && (
                <div className="rounded-lg bg-blue-50 p-3">
                  <p className="text-sm font-medium text-blue-700">
                    Replacing:
                  </p>
                  <p className="truncate text-sm text-blue-600">
                    {replaceDialogDoc.displayName}
                  </p>
                </div>
              )}

              <div
                className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition ${
                  replaceFile
                    ? "border-green-500 bg-green-50"
                    : "border-slate-300 hover:border-blue-500"
                }`}
                onClick={() => replaceInputRef.current?.click()}
              >
                <input
                  ref={replaceInputRef}
                  type="file"
                  className="hidden"
                  accept={getReplaceFileRule(replaceDialogDoc?.documentType).accept}
                  onChange={handleReplaceFileChange}
                />
                {replaceFile ? (
                  <div className="space-y-2">
                    <Check className="mx-auto h-8 w-8 text-green-600" />
                    <p className="max-w-full truncate font-medium text-slate-900">
                      {replaceFile.name}
                    </p>
                    <p className="text-sm text-slate-500">
                      {(replaceFile.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="font-medium text-slate-900">
                      Click to select a new file
                    </p>
                    <p className="text-sm text-slate-500">{getReplaceFileRule(replaceDialogDoc?.documentType).hint} (max 5MB)</p>
                  </div>
                )}
              </div>

              {replaceError && (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-red-600">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <p className="text-sm">{replaceError}</p>
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              {replaceFile && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleViewReplaceFile}
                  disabled={replacing}
                  className="mr-auto gap-2"
                >
                  <Eye className="h-4 w-4" />
                  View
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => handleReplaceDialogOpenChange(false)}
                disabled={replacing}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleReplaceConfirm}
                disabled={!replaceFile || replacing}
                className="gap-2"
              >
                {replacing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Replacing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Replace
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
