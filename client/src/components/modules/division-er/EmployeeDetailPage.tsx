"use client";

import React from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatAddress } from "@/utils/address";
import {
  ArrowLeft,
  Loader2,
  FileText,
  Eye,
  User,
  Mail,
  Briefcase,
  Banknote,
  Home,
  Stethoscope,
  Plane,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { getEmployeeById } from "@/api/employee";
import { viewDocumentByKey } from "@/api/executives";
import { formatDocumentTypeDisplay, getDocumentTypeLabel } from "@/utils/document-display";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatDepartmentName } from "@/utils/slug-id";
import {
  formatProbationPeriodValue,
  PROBATION_PERIOD_LABEL,
} from "@/utils/probation-period";
import { formatOrgUnitDisplay } from "@/utils/org-unit";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { checkExtendRvEligibility, submitExtendRvRequest, submitRestamping } from "@/api/division-er";
import DependantOnboardingToolbar from "@/components/common/dependant-onboarding/DependantOnboardingToolbar";
import DependantDocumentSlots from "@/components/common/dependant-onboarding/DependantDocumentSlots";
import { format } from "date-fns";
import { parseLocalDate } from "@/utils/date-format";
import toast from "react-hot-toast";
import { Stamp, Upload, X } from "lucide-react";

const CONTRACT_PERIOD_OPTIONS = [
  { value: "1", label: "1 Year" },
  { value: "2", label: "2 Years" },
  { value: "3", label: "3 Years" },
  { value: "4", label: "4 Years" },
];

function calcContractEndDate(years: string, baseDate: string | null | undefined): string {
  if (!years || !baseDate) return "";
  const d = new Date(baseDate);
  if (isNaN(d.getTime())) return "";
  d.setFullYear(d.getFullYear() + parseInt(years));
  return format(d, "yyyy-MM-dd");
}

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

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="py-2 border-b border-slate-100 last:border-0 last:pb-0 first:pt-0">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-900 break-words">{formatValue(value)}</p>
    </div>
  );
}

function DataCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</h3>
      {children}
    </div>
  );
}


export default function DivisionErEmployeeDetailPage({
  id,
  backPath = "/division-er/employees",
}: {
  id: string;
  backPath?: string;
}) {
  const router = useRouter();
  const [employee, setEmployee] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<Set<string>>(new Set());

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

  // Extend RV state
  const [isCheckingRvEligibility, setIsCheckingRvEligibility] = useState(false);
  const [showExtendRvModal, setShowExtendRvModal] = useState(false);
  const [extendRvContractPeriod, setExtendRvContractPeriod] = useState<string>("");
  const [submittingRv, setSubmittingRv] = useState(false);

  // Restamp state
  const [showRestampModal, setShowRestampModal] = useState(false);
  const [restampTargetVisa, setRestampTargetVisa] = useState<any | null>(null);
  const [restampForm, setRestampForm] = useState({
    passportNumber: "",
    passportFullName: "",
    passportNationality: "",
    passportPlaceIssued: "",
    passportDateIssued: "",
    passportDateExpiry: "",
    passportComments: "",
  });
  const [restampFile, setRestampFile] = useState<File | null>(null);
  const [submittingRestamp, setSubmittingRestamp] = useState(false);

  const openRestampModal = (vi: any) => {
    setRestampTargetVisa(vi);
    setRestampForm({
      passportNumber: "",
      passportFullName: vi.passportFullName ?? "",
      passportNationality: vi.passportNationality ?? "",
      passportPlaceIssued: "",
      passportDateIssued: "",
      passportDateExpiry: "",
      passportComments: "",
    });
    setRestampFile(null);
    setShowRestampModal(true);
  };

  const handleRestampSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !restampTargetVisa?.id) return;
    if (!restampFile) {
      toast.error("Passport document is required");
      return;
    }
    setSubmittingRestamp(true);
    try {
      const res = await submitRestamping(
        employee.id,
        restampTargetVisa.id,
        {
          passportNumber: restampForm.passportNumber,
          passportFullName: restampForm.passportFullName,
          passportNationality: restampForm.passportNationality,
          passportPlaceIssued: restampForm.passportPlaceIssued,
          passportDateIssued: restampForm.passportDateIssued,
          passportDateExpiry: restampForm.passportDateExpiry,
          passportComments: restampForm.passportComments || null,
        },
        restampFile,
      );
      if (res?.success) {
        toast.success(res.message ?? "Restamping submitted successfully");
        setShowRestampModal(false);
        // Refresh employee data
        const updated = await import("@/api/employee").then(m => m.getEmployeeById(employee.id));
        setEmployee(updated?.data ?? employee);
      } else {
        toast.error(res?.message ?? "Failed to submit restamping");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit restamping");
    } finally {
      setSubmittingRestamp(false);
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
        <Button variant="ghost" size="sm" className="gap-2" onClick={() => router.push(backPath)}>
          <ArrowLeft className="h-4 w-4" />
          Back to employees
        </Button>
        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-8 text-center">
          <p className="text-sm font-medium text-red-700">{error ?? "Employee not found"}</p>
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
  const profilePhotoUrl = employee.profilePhotoUrl ?? null;
  const canExtendRv = employee.activeCarder === true && !!employee.employeeNo && employee.isExpat === true;

  const APPROVAL_GATED_TYPES = new Set([
    "OFFER-LOCAL",
    "OFFER-EXPAT",
    "VISA-PROC-CON",
    "INVITE-LETTER",
    "CONTRACT-GEN",
  ]);
  const visibleDocs = documents.filter(
    (doc: { documentType?: string; isApproved?: boolean }) =>
      !APPROVAL_GATED_TYPES.has(doc.documentType ?? "") ||
      doc.isApproved === true,
  );

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Back */}
      <Link
        href={backPath}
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
              <AvatarImage src={profilePhotoUrl} alt="" className="object-cover" />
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
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${employee.employmentStatus === "CONFIRMED"
                    ? "bg-emerald-100 text-emerald-800"
                    : employee.employmentStatus === "PROBATION"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-700"
                  }`}
              >
                {employee.employmentStatus ?? "—"}
              </span>
              {canExtendRv && (
                <Button
                  size="sm"
                  className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                  disabled={isCheckingRvEligibility}
                  onClick={async () => {
                    setIsCheckingRvEligibility(true);
                    try {
                      await checkExtendRvEligibility(employee.id);
                      setExtendRvContractPeriod("");
                      setShowExtendRvModal(true);
                    } catch (err: any) {
                      toast.error(err.message || "Not eligible for RV extension");
                    } finally {
                      setIsCheckingRvEligibility(false);
                    }
                  }}
                >
                  {isCheckingRvEligibility ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Extend RV
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="personal" className="w-full">
        <TabsList className="w-full sm:w-auto justify-start flex-wrap sm:flex-nowrap gap-2 p-1.5 bg-slate-100/80 rounded-xl h-auto overflow-x-auto">
          <TabsTrigger value="personal" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <User className="h-4 w-4 mr-2 shrink-0" />
            Personal
          </TabsTrigger>
          <TabsTrigger value="contact" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Mail className="h-4 w-4 mr-2 shrink-0" />
            Contact
          </TabsTrigger>
          <TabsTrigger value="employment" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Briefcase className="h-4 w-4 mr-2 shrink-0" />
            Employment
          </TabsTrigger>
          <TabsTrigger value="compensation" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Banknote className="h-4 w-4 mr-2 shrink-0" />
            Compensation
          </TabsTrigger>
          <TabsTrigger value="residency" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Home className="h-4 w-4 mr-2 shrink-0" />
            Residency
          </TabsTrigger>
          <TabsTrigger value="health" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Stethoscope className="h-4 w-4 mr-2 shrink-0" />
            Health & PCB
          </TabsTrigger>
          <TabsTrigger value="visa" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Plane className="h-4 w-4 mr-2 shrink-0" />
            Visa & Travel
          </TabsTrigger>
          <TabsTrigger value="documents" className="rounded-lg px-4 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <FileText className="h-4 w-4 mr-2 shrink-0" />
            Documents ({visibleDocs.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="personal" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Basic info">
              <Field label="Full name" value={employee.fullName} />
              <Field label="Name with initials" value={employee.nameWithInitials} />
              <Field label="Called name" value={employee.calledName} />
              <Field label="Date of birth" value={formatDate(employee.dateOfBirth)} />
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
                  <div key={ls.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-xs text-slate-500">{formatValue(ls.language)}</p>
                    <p className="mt-0.5 text-xs text-slate-700">
                      Speak: {formatValue(ls.speak ?? ls.speakLevel)} · Read: {formatValue(ls.read ?? ls.readLevel)} · Write: {formatValue(ls.write ?? ls.writeLevel)}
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
              <Field label="Permanent address" value={formatAddress(employee.permanentAddress)} />
              <Field label="Residential address" value={formatAddress(employee.residentialAddress)} />
              <Field label="Country of residence" value={employee.countryOfResidence} />
              <Field label="Province" value={employee.province} />
            </DataCard>
            {personalReferences.length > 0 && (
              <DataCard title="Personal references">
                {personalReferences.map((pr: any, i: number) => (
                  <div key={pr.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-medium text-slate-900">{formatValue(pr.name)}</p>
                    <p className="text-xs text-slate-500">{formatValue(pr.designation)} · {formatValue(pr.contactNo)}</p>
                  </div>
                ))}
              </DataCard>
            )}
            {emergencyContacts.length > 0 && (
              <DataCard title="Emergency contacts">
                {emergencyContacts.map((ec: any, i: number) => (
                  <div key={ec.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-medium text-slate-900">{formatValue(ec.emergencyContactName)}</p>
                    <p className="text-xs text-slate-500">{formatValue(ec.emergencyRelationship)} · {formatValue(ec.emergencyMobileNo)}</p>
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
              <Field label="Department" value={employee.department ? formatDepartmentName(employee.department.name) : null} />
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
              <Field label="Position applied for" value={employee.positionAppliedFor} />
              <Field label="Joining date" value={formatDate(employee.joiningDate)} />
              <Field label="Commencement date" value={formatDate(employee.commencementDate)} />
              <Field label="Contract end date" value={formatDate(employee.contractEndDate)} />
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
                  <div key={pe.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-medium text-slate-900">{formatValue(pe.companyName)}</p>
                    <p className="text-xs text-slate-500">{formatValue(pe.employmentPeriod)}</p>
                  </div>
                ))}
              </DataCard>
            )}
            {computerSkills.length > 0 && (
              <DataCard title="Computer skills">
                {computerSkills.map((cs: any, i: number) => (
                  <div key={cs.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-medium text-slate-900">{formatValue(cs.skillName)}</p>
                    <p className="text-xs text-slate-500">{formatValue(cs.proficiency)}</p>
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
              <Field label="EPF/ETF deduction" value={employee.epfEtfDeduction} />
              <Field label="Other allowance" value={employee.otherAllowance} />
              <Field label="Currency" value={employee.currencyType} />
            </DataCard>
            <DataCard title="Bank details">
              <Field label="Bank name" value={employee.bankName} />
              <Field label="Account holder" value={employee.accountHolderName} />
              <Field label="Account number" value={employee.bankAccountNumber} />
              <Field label="Bank branch" value={employee.bankBranch} />
              <Field label="Swift code" value={employee.swiftCode} />
            </DataCard>
            <DataCard title="Old account">
              <Field label="Old account number" value={employee.oldAccountNumber} />
              <Field label="Old bank code" value={employee.oldBankCode} />
              <Field label="Old branch code" value={employee.oldBranchCode} />
            </DataCard>
            {allowances.length > 0 && (
              <DataCard title="Allowances">
                {allowances.map((a: any, i: number) => (
                  <div key={a.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-medium text-slate-900">{formatValue(a.allowanceType)}</p>
                    <p className="text-xs text-slate-500">{formatValue(a.amount)}</p>
                  </div>
                ))}
              </DataCard>
            )}
            {variablePays.length > 0 && (
              <DataCard title="Variable pay">
                {variablePays.map((vp: any, i: number) => (
                  <div key={vp.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-medium text-slate-900">{formatValue(vp.variableType)}</p>
                    <p className="text-xs text-slate-500">{formatValue(vp.amount)}</p>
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
              <Field label="Division representator" value={employee.divisionRepresentator} />
            </DataCard>
            <DataCard title="Inactive details">
              <Field label="Reason for inactive" value={employee.reasonForInactive} />
              <Field label="Date of inactive" value={formatDate(employee.dateOfInactive)} />
              <Field label="Group date of join" value={formatDate(employee.groupDateOfJoin)} />
              <Field label="Remark" value={employee.remark} />
            </DataCard>
          </div>
        </TabsContent>

        <TabsContent value="health" className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Health">
              <Field label="Physical disability" value={employee.physicalDisability} />
              <Field label="Major illnesses" value={employee.majorIllnesses} />
            </DataCard>
            <DataCard title="Current employment (applicant)">
              <Field label="Company name" value={employee.currentCompanyName} />
              <Field label="Head/supervisor" value={employee.currentHeadOrSupervisor} />
              <Field label="Employment period" value={employee.currentEmploymentPeriod} />
              <Field label="Position held" value={employee.currentPositionHeld} />
              <Field label="Salary drawn" value={employee.currentSalaryDrawn} />
              <Field label="Reason of leaving" value={employee.currentReasonOfLeaving} />
            </DataCard>
            <DataCard title="Previous PCB employment">
              <Field label="Date of appointment" value={formatDate(employee.pcbDateOfAppointment)} />
              <Field label="Position" value={employee.pcbPosition} />
              <Field label="Division" value={employee.pcbDivision} />
            </DataCard>
            {educations.length > 0 && (
              <DataCard title="Education">
                {educations.map((ed: any, i: number) => (
                  <div key={ed.id ?? i} className="py-2 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-medium text-slate-900">{formatValue(ed.institution)}</p>
                    <p className="text-xs text-slate-500">{formatValue(ed.educationType)} · {formatDate(ed.yearFrom)} – {formatDate(ed.yearTo)}</p>
                  </div>
                ))}
              </DataCard>
            )}
          </div>
        </TabsContent>

        <TabsContent value="visa" className="mt-6">
          {employee.isExpat && (
            <DependantOnboardingToolbar
              employeeId={employee.id}
              visaImmigration={visaImmigration}
              onChanged={refreshEmployee}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DataCard title="Join & document flags">
              <Field label="Division ER mark joined" value={employee.divisionErMarkJoined} />
              <Field label="Onboarding reviewer confirmed" value={employee.onBoardingReviewerConfirmed} />
              <Field label="Request number" value={employee.requestNumber} />
              <Field label="Police clearance certificate" value={employee.policeClearanceCertificate} />
              <Field label="NIC/Passport doc" value={employee.nicOrPassportDoc} />
            </DataCard>
            <DataCard title="Visa status">
              <Field label="LE visa issued" value={employee.isLeVisaIssued} />
              <Field label="Entry visa issued" value={employee.isEntryVisaIssued} />
              <Field label="Has POEA approval" value={employee.hasPoeaApproval} />
              <Field label="PCEC reference number" value={employee.pcecReferenceNumber} />
              <Field label="PCEC cleared" value={employee.isPcecCleared} />
              <Field label="Passport handed over" value={employee.isPassportHandOvered} />
              <Field label="Passport collected" value={employee.isPassportCollected} />
              <Field label="HCU cleared" value={employee.isHcuCleared} />
            </DataCard>
            <DataCard title="Flight details">
              <Field label="Flight number" value={employee.flightNumber} />
              <Field label="Departure" value={employee.departureDateTime ? new Date(employee.departureDateTime).toLocaleString() : null} />
              <Field label="Arrival" value={employee.arrivalDateTime ? new Date(employee.arrivalDateTime).toLocaleString() : null} />
              <Field label="Departure location" value={employee.departureLocation} />
              <Field label="Arrival location" value={employee.arrivalLocation} />
            </DataCard>
            {visaImmigration.length > 0 && visaImmigration.map((vi: any, i: number) => (
              <React.Fragment key={vi.id ?? i}>
                <DataCard title={visaImmigration.length > 1 ? `Visa / Immigration ${i + 1}` : "Visa / Immigration"}>
                  <Field label="Relation" value={vi.relationWithCandidate} />
                  <Field label="Passport number" value={vi.passportNumber} />
                  <Field label="Passport name" value={vi.passportFullName} />
                  <Field label="Nationality" value={vi.passportNationality} />
                  <Field label="Passport issued" value={formatDate(vi.passportDateIssued)} />
                  <Field label="Passport expiry" value={formatDate(vi.passportDateExpiry)} />
                  <Field label="Health check status" value={vi.healthCheckResultStatus} />
                  {Array.isArray(vi.employmentVisaReferences) &&
                    vi.employmentVisaReferences.map((ref: any, j: number) => (
                      <React.Fragment key={j}>
                        <Field
                          label={`Country of employment${vi.employmentVisaReferences.length > 1 ? ` (${j + 1})` : ""}`}
                          value={ref.countryOfEmployment}
                        />
                        <Field
                          label={`Visa reference number${vi.employmentVisaReferences.length > 1 ? ` (${j + 1})` : ""}`}
                          value={ref.visaReferenceNumber}
                        />
                      </React.Fragment>
                    ))}
                  {vi.relationWithCandidate === "SELF" && (
                    <div className="pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-2 w-full border-amber-300 text-amber-700 hover:bg-amber-50"
                        onClick={() => openRestampModal(vi)}
                      >
                        <Stamp className="h-4 w-4" />
                        Restamp Passport
                      </Button>
                    </div>
                  )}
                  {(vi.relationWithCandidate === "SPOUSE" || vi.relationWithCandidate === "CHILDREN") && (
                    <div className="pt-3">
                      <DependantDocumentSlots
                        visaImmigrationId={vi.id}
                        relationWithCandidate={vi.relationWithCandidate}
                        existingDocuments={vi.documents ?? []}
                        onUploaded={refreshEmployee}
                      />
                    </div>
                  )}
                </DataCard>
                {vi.previousResidenceVisas?.length > 0 && (
                  <DataCard title={visaImmigration.length > 1 ? `Previous Resident Visa ${i + 1}` : "Previous Resident Visa"}>
                    {vi.previousResidenceVisas.map((rv: any, j: number) => (
                      <div key={rv.id ?? j} className="py-2 border-b border-slate-100 last:border-0">
                        <p className="text-xs text-slate-500 mb-1">Entry {j + 1}</p>
                        <Field label="Visa number" value={rv.visaNumber} />
                        <Field label="Issued date" value={formatDate(rv.issuedDate)} />
                        <Field label="Expiry date" value={formatDate(rv.expiryDate)} />
                      </div>
                    ))}
                  </DataCard>
                )}
                {vi.previousPassports?.length > 0 && (
                  <DataCard title={visaImmigration.length > 1 ? `Previous Passport ${i + 1}` : "Previous Passport"}>
                    {vi.previousPassports.map((pp: any, j: number) => (
                      <div key={pp.id ?? j} className="py-2 border-b border-slate-100 last:border-0">
                        <p className="text-xs text-slate-500 mb-1">Entry {j + 1}</p>
                        <Field label="Passport number" value={pp.passportNumber} />
                        <Field label="Place issued" value={pp.placeIssued} />
                        <Field label="Date issued" value={formatDate(pp.dateIssued)} />
                        <Field label="Date expiry" value={formatDate(pp.dateExpiry)} />
                      </div>
                    ))}
                  </DataCard>
                )}
              </React.Fragment>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="documents" className="mt-6">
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
            return visibleDocs.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-16 text-center shadow-sm">
                <FileText className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">No documents</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleDocs.map((doc: { id: string; documentType?: string; fileName?: string; fileKey?: string; isApproved?: boolean; visaImmigrationId?: string | null }) => {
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
                        <p className="truncate text-xs text-slate-500">{getDocumentTypeLabel(doc.documentType ?? "")}</p>
                      </div>
                      {doc.fileKey && (
                        <button
                          onClick={() => handleViewDoc(doc.id, doc.fileKey!)}
                          disabled={viewingDoc.has(doc.id)}
                          className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors disabled:opacity-50"
                          title="View"
                        >
                          {viewingDoc.has(doc.id) ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </TabsContent>
      </Tabs>

      {/* ── Restamp Passport Modal ─────────────────────────────────────────── */}
      <Dialog
        open={showRestampModal}
        onOpenChange={(open) => {
          if (!open && !submittingRestamp) setShowRestampModal(false);
        }}
      >
        <DialogContent className="sm:max-w-lg bg-white max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Stamp className="h-5 w-5 text-amber-600" />
              Restamp Passport
            </DialogTitle>
            <p className="text-sm text-slate-500 mt-0.5">
              {restampTargetVisa?.passportFullName ?? employee?.fullName ?? "—"}
              {restampTargetVisa?.relationWithCandidate
                ? ` · ${restampTargetVisa.relationWithCandidate}`
                : ""}
            </p>
          </DialogHeader>

          <form onSubmit={handleRestampSubmit} className="space-y-4 py-2">
            {/* Current passport banner */}
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-0.5">
              <p className="font-semibold text-slate-700 mb-1">Current Passport (will be archived)</p>
              <p>Number: <span className="font-medium">{restampTargetVisa?.passportNumber ?? "—"}</span></p>
              <p>Issued: <span className="font-medium">{formatDate(restampTargetVisa?.passportDateIssued) ?? "—"}</span></p>
              <p>Expiry: <span className="font-medium">{formatDate(restampTargetVisa?.passportDateExpiry) ?? "—"}</span></p>
            </div>

            {/* New passport fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-sm font-medium text-slate-700">
                  New Passport Number <span className="text-red-500">*</span>
                </Label>
                <input
                  required
                  type="text"
                  value={restampForm.passportNumber}
                  onChange={(e) => setRestampForm(f => ({ ...f, passportNumber: e.target.value }))}
                  placeholder="e.g. A12345678"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <Label className="text-sm font-medium text-slate-700">
                  Full Name on Passport <span className="text-red-500">*</span>
                </Label>
                <input
                  required
                  type="text"
                  value={restampForm.passportFullName}
                  onChange={(e) => setRestampForm(f => ({ ...f, passportFullName: e.target.value }))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-sm font-medium text-slate-700">
                  Nationality <span className="text-red-500">*</span>
                </Label>
                <input
                  required
                  type="text"
                  value={restampForm.passportNationality}
                  onChange={(e) => setRestampForm(f => ({ ...f, passportNationality: e.target.value }))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-sm font-medium text-slate-700">
                  Place Issued <span className="text-red-500">*</span>
                </Label>
                <input
                  required
                  type="text"
                  value={restampForm.passportPlaceIssued}
                  onChange={(e) => setRestampForm(f => ({ ...f, passportPlaceIssued: e.target.value }))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-sm font-medium text-slate-700">
                  Date Issued <span className="text-red-500">*</span>
                </Label>
                <input
                  required
                  type="date"
                  value={restampForm.passportDateIssued}
                  onChange={(e) => setRestampForm(f => ({ ...f, passportDateIssued: e.target.value }))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-sm font-medium text-slate-700">
                  Date Expiry <span className="text-red-500">*</span>
                </Label>
                <input
                  required
                  type="date"
                  value={restampForm.passportDateExpiry}
                  min={(() => {
                    if (!restampForm.passportDateIssued) return undefined;
                    const d = new Date(restampForm.passportDateIssued);
                    d.setMonth(d.getMonth() + 15);
                    return d.toISOString().split("T")[0];
                  })()}
                  onChange={(e) => setRestampForm(f => ({ ...f, passportDateExpiry: e.target.value }))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="sm:col-span-2 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                Expiry date must be at least 15 months after the issue date. It is auto-filled when you select the issue date.
              </div>

              <div className="sm:col-span-2 space-y-1">
                <Label className="text-sm font-medium text-slate-700">Comments</Label>
                <textarea
                  rows={2}
                  value={restampForm.passportComments}
                  onChange={(e) => setRestampForm(f => ({ ...f, passportComments: e.target.value }))}
                  placeholder="Optional comments…"
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                />
              </div>
            </div>

            {/* Passport document upload */}
            <div className="space-y-1">
              <Label className="text-sm font-medium text-slate-700">
                Passport Document (PDF / Image) <span className="text-red-500">*</span>
              </Label>
              {restampFile ? (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                  <Upload className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="truncate flex-1 text-slate-700">{restampFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setRestampFile(null)}
                    className="shrink-0 text-slate-400 hover:text-red-500 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-500 hover:border-slate-400 hover:bg-slate-50 transition-colors">
                  <Upload className="h-4 w-4 shrink-0" />
                  <span>Click to upload passport pages (PDF, JPEG, PNG)</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setRestampFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submittingRestamp}
                onClick={() => setShowRestampModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingRestamp}
                className="bg-amber-600 hover:bg-amber-700 text-white"
              >
                {submittingRestamp ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Stamp className="h-4 w-4 mr-2" />
                )}
                Submit Restamp
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Extend RV Request Modal */}
      <Dialog
        open={showExtendRvModal}
        onOpenChange={(open) => {
          if (!open && !submittingRv) {
            setShowExtendRvModal(false);
            setExtendRvContractPeriod("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-slate-800">
              Extend RV Request
            </DialogTitle>
            <p className="text-sm text-slate-500 mt-0.5">
              {employee?.fullName ?? "—"}
            </p>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* RV Type — locked to EXTENSION */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-slate-700">RV Type</Label>
              <Select value="EXTENSION" disabled>
                <SelectTrigger className="w-full bg-slate-50 text-slate-500 cursor-not-allowed">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EXTENSION">Extension</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Contract Period */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-slate-700">Contract Period</Label>
              <Select
                value={extendRvContractPeriod}
                onValueChange={setExtendRvContractPeriod}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select contract period" />
                </SelectTrigger>
                <SelectContent>
                  {CONTRACT_PERIOD_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Contract End Date — auto-calculated, read-only */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-slate-700">Contract End Date</Label>
              <input
                type="text"
                readOnly
                disabled
                value={calcContractEndDate(extendRvContractPeriod, employee?.contractEndDate)}
                placeholder="Calculated from selected period"
                className="flex h-10 w-full rounded-md border border-input bg-slate-50 px-3 py-2 text-sm text-slate-500 cursor-not-allowed disabled:opacity-70"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowExtendRvModal(false);
                setExtendRvContractPeriod("");
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={!extendRvContractPeriod || submittingRv}
              className="bg-blue-600 hover:bg-blue-700 text-white"
              onClick={async () => {
                if (!employee?.id) return;
                setSubmittingRv(true);
                try {
                  await submitExtendRvRequest({
                    employeeId: employee.id,
                    contractEndDate: calcContractEndDate(extendRvContractPeriod, employee?.contractEndDate),
                    contractYears: Number(extendRvContractPeriod),
                  });
                  toast.success("RV extension request submitted successfully");
                  setShowExtendRvModal(false);
                  setExtendRvContractPeriod("");
                } catch (err: any) {
                  toast.error(err.message || "Failed to submit request");
                } finally {
                  setSubmittingRv(false);
                }
              }}
            >
              {submittingRv ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
