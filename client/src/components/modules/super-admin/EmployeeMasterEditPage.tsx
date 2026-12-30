"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save, Plus, Trash2, UserX } from "lucide-react";
import Link from "next/link";
import toast from "react-hot-toast";
import { getEmployeeById, updateEmployeeById, updateEmployeeBillingData, deleteEmployeeById } from "@/api/employee";
import { getDepartments, getSubdivisionByLobCode } from "@/api/onboarding-division";
import {
  getAllBanks,
  getSuperAdminDivisionById,
  getSuperAdminDivisionsForFilter,
  type SuperAdminDivision,
} from "@/api/super-admin";
import BillingVisaFieldsCard, { buildVisaBillingPayload, findIncompletePreviousRv } from "@/components/modules/billing/BillingVisaFieldsCard";
import ShiftTimeMultiSelect from "@/components/modules/canididate-onboarding/ShiftTimeMultiSelect";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { getNationality, getNationalityOptions } from "@/utils/countries";
import { parseShiftTimeValue } from "@/utils/shift-time";
import { getSubdivisionLocationOptions } from "@/utils/subdivision-location";
import StructuredAddressFields from "@/components/common/StructuredAddressFields";
import { normalizeAddressValue } from "@/utils/address";

/* ─── helpers ─────────────────────────────────────────────────────────────── */

// Display-only: employeeNo may already carry the "<subdivisionCode>-" prefix
// (e.g. "123-207009"); strip it so the ID doesn't become "123-123-207009".
function toEmployeeIdDisplay(subdivisionCode: string | null | undefined, employeeNo: string | null | undefined): string {
  if (!subdivisionCode || !employeeNo) return "";
  const prefix = `${subdivisionCode}-`;
  const plainNo = employeeNo.startsWith(prefix) ? employeeNo.slice(prefix.length) : employeeNo;
  return `${prefix}${plainNo}`;
}

function toDate(val: string | null | undefined): string {
  if (!val) return "";
  try { return new Date(val).toISOString().slice(0, 10); } catch { return ""; }
}
// datetime-local inputs show and return *local* wall-clock time, so convert from the
// stored UTC instant to local here, and back to a UTC ISO string in toIsoDateTime on save.
function toDateTime(val: string | null | undefined): string {
  if (!val) return "";
  try {
    const d = new Date(val);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  } catch { return ""; }
}
function toIsoDateTime(val: string): string {
  const d = new Date(val);
  return isNaN(d.getTime()) ? val : d.toISOString();
}
const RV_VALIDITY_OPTIONS = ["1 Year", "2 Years", "3 Years"];

/* ─── primitive field components ──────────────────────────────────────────── */

const inputCls = "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400";
const roInputCls = "h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 cursor-not-allowed";
const selectCls = "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400";
const textareaCls = "w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400";

/* Payroll Analyst edits only what drives or appears on ONB and HRM billing. */
const BILLING_EDITABLE_FIELDS = new Set(["fullName", "nicOrPassport", "employeeNo", "isExpat", "divisionCode", "subdivisionCode", "commencementDate", "joiningDate", "groupDateOfJoin", "activeCarder", "dateOfInactive"]);
const BillingOnlyContext = createContext(false);
function useFieldLocked(name: string) {
  return useContext(BillingOnlyContext) && !BILLING_EDITABLE_FIELDS.has(name);
}

function FLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <Label className="text-xs text-slate-600 mb-1">
      {children}{required && <span className="text-red-500 ml-0.5">*</span>}
    </Label>
  );
}
function F({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <FLabel required={required}>{label}</FLabel>
      {children}
    </div>
  );
}
function Inp({ name, value, onChange, type = "text", readOnly: readOnlyProp = false, placeholder = "" }: {
  name: string; value: string; onChange?: (n: string, v: string) => void;
  type?: string; readOnly?: boolean; placeholder?: string;
}) {
  const locked = useFieldLocked(name);
  const readOnly = readOnlyProp || locked;
  return (
    <input type={type} name={name} value={value ?? ""} readOnly={readOnly} placeholder={placeholder}
      onChange={e => onChange?.(name, e.target.value)}
      className={readOnly ? roInputCls : inputCls} />
  );
}
function Sel({ name, value, onChange, children, disabled: disabledProp = false }: {
  name: string; value: string; onChange: (n: string, v: string) => void;
  children: React.ReactNode; disabled?: boolean;
}) {
  const locked = useFieldLocked(name);
  const disabled = disabledProp || locked;
  return (
    <select name={name} value={value ?? ""} disabled={disabled}
      onChange={e => onChange(name, e.target.value)}
      className={`${selectCls} ${disabled ? "bg-slate-50 text-slate-400 cursor-not-allowed" : ""}`}>
      {children}
    </select>
  );
}
function Chk({ name, checked, onChange, label, disabled: disabledProp = false }: {
  name: string; checked: boolean; onChange: (n: string, v: boolean) => void; label: string; disabled?: boolean;
}) {
  const locked = useFieldLocked(name);
  const disabled = disabledProp || locked;
  return (
    <label className={`flex items-center gap-2 text-sm text-slate-700 select-none ${disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}>
      <input type="checkbox" name={name} checked={!!checked} disabled={disabled}
        onChange={e => onChange(name, e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 accent-slate-700 disabled:cursor-not-allowed" />
      {label}
    </label>
  );
}
function SectionCard({ title, children, billingEditable = false }: { title: string; children: React.ReactNode; billingEditable?: boolean }) {
  const billingOnly = useContext(BillingOnlyContext);
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-3">
        <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
      </div>
      <fieldset disabled={billingOnly && !billingEditable} className="min-w-0 p-5 disabled:opacity-70">{children}</fieldset>
    </div>
  );
}
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}
function NestedCard({ title, onRemove, children }: { title: string; onRemove?: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 mb-3">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium text-slate-700">{title}</span>
        {onRemove && (
          <button type="button" onClick={onRemove}
            className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800">
            <Trash2 size={13} /> Remove
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
function AddBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 border border-dashed border-slate-300 rounded-md px-3 py-1.5 hover:bg-slate-50">
      <Plus size={14} />{children}
    </button>
  );
}
function SubLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mt-4 mb-2">{children}</p>;
}

/* ─── empty templates ─────────────────────────────────────────────────────── */

const EMPTY_EC = { emergencyContactName: "", emergencyRelationship: "", emergencyMobileNo: "", emergencyAddress: "", emergencyEmail: "", emergencyOfficeNo: "" };
// Every emergency-contact field is optional, and the backend replaces the whole list on
// save, so a row with any value filled must be kept or it gets deleted.
const EC_FIELDS = Object.keys(EMPTY_EC) as (keyof typeof EMPTY_EC)[];
const EMPTY_VISA = { passportNumber: "", passportPlaceIssued: "", passportDateIssued: "", passportDateExpiry: "", passportNationality: "", passportFullName: "", relationWithCandidate: "", departureCountry: "", gender: "", dateOfBirth: "", formerNationality: "", applicantHeight: "", identificationMarks: "", naturalizationDate: "", naturalizationPlace: "", passportComments: "", landingEndorsementType: "", landingEndorsementIssuedDate: "", landingEndorsementReissuedDate: "", entryVisaIssuedDate: "", entryVisaReissuedDate: "", poeaClearanceDate: "", arrivalDateToSriLanka: "", healthCheckAppointment: "", healthCheckAppointmentTime: "", healthCheckResultStatus: "", healthCheckPassedDate: "", residenceVisaApplicationType: "", residenceVisaNumber: "", residenceVisaIssuedDate: "", residenceVisaPaymentDate: "", residenceVisaExpiryDate: "", residenceVisaValidityPeriod: "", previousPassports: [] as any[], previousResidenceVisas: [] as any[], employmentVisaReferences: [] as any[], leHistories: [] as any[] };
const EMPTY_PP = { passportNumber: "", dateIssued: "", dateExpiry: "", placeIssued: "" };
const EMPTY_RV = { visaNumber: "", issuedDate: "", expiryDate: "", visaPaymentDate: "", residenceVisaApplicationType: "", residenceVisaValidityPeriod: "" };
const EMPTY_EVR = { countryOfEmployment: "", visaReferenceNumber: "" };
const EMPTY_LEH = { leIssueDate: "" };
const EMPTY_ALW = { allowanceType: "", amount: "", currencyType: "USD" };
const EMPTY_VP = { variableType: "INCENTIVE", amount: "", currencyType: "USD" };
const EMPTY_LANG = { language: "", speak: "", speakLevel: "", read: "", readLevel: "", write: "", writeLevel: "" };
const EMPTY_COMP = { skillName: "", proficiency: "GOOD" };
const EMPTY_PREV_EMP = { companyName: "", employmentPeriod: "", reasonOfLeaving: "" };
const EMPTY_EDU = { educationType: "SECONDARY", institution: "", yearFrom: "", yearTo: "" };
const EMPTY_REF = { name: "", designation: "", contactNo: "", emailAddress: "", isFormerEmployer: false };

const GRADE_OPTIONS = [
  "Associate",
  "Executive",
  "Officer",
  "Lead Administration",
  "Administrative Specialist",
];

const PROVINCE_OPTIONS = [
  "Central Province (Kandy)",
  "Central Province (Matale)",
  "Central Province (Nuwara Eliya)",
  "Eastern Province (Ampara)",
  "Eastern Province (Batticaloa)",
  "Eastern Province (Trincomalee)",
  "North Central Province (Anuradhapura)",
  "North Central Province (Polonnaruwa)",
  "Northern Province (Jaffna)",
  "Northern Province (Kilinochchi)",
  "Northern Province (Mannar)",
  "Northern Province (Mullaitivu)",
  "Northern Province (Vavuniya)",
  "North Western Province (Kurunegala)",
  "North Western Province (Puttalam)",
  "Sabaragamuwa Province (Kegalle)",
  "Sabaragamuwa Province (Ratnapura)",
  "Southern Province (Galle)",
  "Southern Province (Hambantota)",
  "Southern Province (Matara)",
  "Uva Province (Badulla)",
  "Uva Province (Monaragala)",
  "Western Province (Colombo)",
  "Western Province (Gampaha)",
  "Western Province (Kalutara)",
];

function getSubdivisionShiftOptions(
  shiftTime: string | string[] | undefined | null,
): string[] {
  if (shiftTime == null) return [];
  if (Array.isArray(shiftTime)) return shiftTime.map(String).filter(Boolean);
  const parsed = parseShiftTimeValue(String(shiftTime));
  return parsed.length > 0 ? parsed : [String(shiftTime)];
}

/* ─── component ───────────────────────────────────────────────────────────── */

export default function EmployeeMasterEditPage({
  id,
  backPath = "/super-admin/employees",
  subtitle = "Edit Employee Record (Super Admin)",
  allowDelete = true,
  billingOnly = false,
  visaBillingEditable = false,
}: {
  id: string;
  backPath?: string;
  subtitle?: string;
  /** Super Admin only: shows the Danger Zone delete action. */
  allowDelete?: boolean;
  /** Payroll Analyst: locks everything except the ONB and HRM billing fields, and submits for approval. */
  billingOnly?: boolean;
  /** HR Data Analyst: also edits LEP / RVP visa data, which goes to the Visa Team Head. */
  visaBillingEditable?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [employeeName, setEmployeeName] = useState("");

  /* main form */
  const [form, setForm] = useState<Record<string, any>>({});
  /* lists */
  const [emergencyContacts, setEmergencyContacts] = useState<any[]>([{ ...EMPTY_EC }]);
  const [visaList, setVisaList] = useState<any[]>([]);
  /* ids of saved records explicitly removed via the "Remove" buttons below, so the backend
     deletes exactly those rows instead of ones merely missing from a resubmitted payload */
  const [removedVisaImmigrationIds, setRemovedVisaImmigrationIds] = useState<string[]>([]);
  const [allowances, setAllowances] = useState<any[]>([]);
  const [variablePays, setVariablePays] = useState<any[]>([]);
  const [langSkills, setLangSkills] = useState<any[]>([]);
  const [compSkills, setCompSkills] = useState<any[]>([]);
  const [prevEmployments, setPrevEmployments] = useState<any[]>([]);
  const [educations, setEducations] = useState<any[]>([]);
  const [references, setReferences] = useState<any[]>([]);
  /* dropdown data */
  const [departments, setDepartments] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBankId, setSelectedBankId] = useState("");
  const [shiftOptions, setShiftOptions] = useState<string[]>([]);
  const [workLocationOptions, setWorkLocationOptions] = useState<string[]>([]);
  const [divisions, setDivisions] = useState<SuperAdminDivision[]>([]);
  const [selectedDivisionId, setSelectedDivisionId] = useState("");
  const [subdivisions, setSubdivisions] = useState<
    { lobCode: string; lobName?: string; location?: string | string[]; shiftTime?: string | string[] }[]
  >([]);

  const countryOptions = useMemo(() => getNationalityOptions(), []);
  const nationalityOptions = useMemo(() => getNationality(), []);

  const positionOptions = useMemo(() => {
    const titles = new Set<string>();
    departments.forEach((d: { designations?: { title?: string }[] }) => {
      (d.designations ?? []).forEach((des) => {
        if (des.title?.trim()) titles.add(des.title.trim());
      });
    });
    if (form.positionAppliedFor?.trim()) titles.add(form.positionAppliedFor.trim());
    return [...titles].sort((a, b) => a.localeCompare(b));
  }, [departments, form.positionAppliedFor]);

  const gradeOptions = useMemo(() => {
    const opts = [...GRADE_OPTIONS];
    if (form.grade?.trim() && !opts.includes(form.grade.trim())) {
      opts.unshift(form.grade.trim());
    }
    return opts;
  }, [form.grade]);

  const subdivisionSelectOptions = useMemo(() => {
    const opts = [...subdivisions];
    const current = form.subdivisionCode?.trim();
    if (current && !opts.some((s) => s.lobCode === current)) {
      opts.unshift({ lobCode: current, lobName: "Current value" });
    }
    return opts;
  }, [subdivisions, form.subdivisionCode]);

  const workLocationSelectOptions = useMemo(() => {
    const opts = [...workLocationOptions];
    const current = form.workLocation?.trim();
    if (current && !opts.includes(current)) opts.unshift(current);
    return opts;
  }, [workLocationOptions, form.workLocation]);

  const shiftSelectOptions = useMemo(() => {
    const opts = new Set(shiftOptions);
    parseShiftTimeValue(form.shiftTime).forEach((t) => opts.add(t));
    return [...opts];
  }, [shiftOptions, form.shiftTime]);

  /* ── load employee ─────────────────────────────────────────────────────── */
  useEffect(() => {
    (async () => {
      try {
        const res = await getEmployeeById(id);
        const d = res?.data;
        if (!d) { toast.error("Employee not found"); return; }
        setEmployeeName(d.fullName || d.nameWithInitials || "Employee");

        const commDate = d.commencementDate ? new Date(d.commencementDate) : null;
        const probDays = parseInt(d.probationPeriod ?? "0", 10);
        let probEndDate = "";
        if (commDate && probDays > 0) {
          const pd = new Date(commDate); pd.setDate(pd.getDate() + probDays);
          probEndDate = pd.toISOString().slice(0, 10);
        }

        setForm({
          fullName: d.fullName ?? "",
          nameWithInitials: d.nameWithInitials ?? "",
          calledName: d.calledName ?? "",
          dateOfBirth: toDate(d.dateOfBirth),
          placeOfBirth: d.placeOfBirth ?? "",
          gender: d.gender ?? "",
          maritalStatus: d.maritalStatus ?? "",
          religion: d.religion ?? "",
          otherReligion: d.otherReligion ?? "",
          nationality: d.nationality ?? "",
          nicOrPassport: d.nicOrPassport ?? "",
          isPassport: !!d.isExpat,
          tinNumber: d.tinNumber ?? "",
          employeeId: toEmployeeIdDisplay(d.subdivisionCode, d.employeeNo) || (d.employeeId ?? ""),
          employeeNo: d.employeeNo ?? "",
          contactNumber: d.contactNumber ?? "",
          email: d.email ?? "",
          workEmail: d.workEmail ?? "",
          permanentAddress: d.permanentAddress ?? "",
          residentialAddress: d.residentialAddress ?? "",
          province: d.province ?? "",
          countryOfResidence: d.countryOfResidence ?? "",
          positionAppliedFor: d.positionAppliedFor ?? "",
          divisionCode: d.divisionCode ?? "",
          subdivisionCode: d.subdivisionCode ?? "",
          divisionRepresentator: d.divisionRepresentator ?? "",
          departmentId: d.departmentId ?? "",
          designationId: d.designationId ?? "",
          grade: d.grade ?? "",
          employmentType: d.employmentType ?? "",
          employmentStatus: d.employmentStatus ?? "",
          entryType: d.entryType ?? "",
          commencementDate: toDate(d.commencementDate),
          contractEndDate: toDate(d.contractEndDate),
          joiningDate: toDate(d.joiningDate),
          groupDateOfJoin: toDate(d.groupDateOfJoin),
          probationPeriod: probEndDate,
          shiftTime: d.shiftTime ?? "",
          workLocation: d.workLocation ?? "",
          isExpat: !!d.isExpat,
          activeCarder: d.activeCarder !== false,
          currentCompanyName: d.currentCompanyName ?? "",
          currentHeadOrSupervisor: d.currentHeadOrSupervisor ?? "",
          currentEmploymentPeriod: d.currentEmploymentPeriod ?? "",
          currentTelephoneNumber: d.currentTelephoneNumber ?? "",
          currentPositionHeld: d.currentPositionHeld ?? "",
          currentSalaryDrawn: d.currentSalaryDrawn ?? "",
          currentReasonOfLeaving: d.currentReasonOfLeaving ?? "",
          pcbDateOfAppointment: toDate(d.pcbDateOfAppointment),
          pcbPosition: d.pcbPosition ?? "",
          pcbDivision: d.pcbDivision ?? "",
          reasonForInactive: d.reasonForInactive ?? "",
          dateOfInactive: toDate(d.dateOfInactive),
          remark: d.remark ?? "",
          basicSalary: d.basicSalary ?? "",
          currencyType: "USD",
          epfEtfDeduction: d.epfEtfDeduction ?? "",
          otherAllowance: d.otherAllowance ?? "",
          bankName: d.bankName ?? "",
          bankCode: d.bankCode ?? "",
          bankBranch: d.bankBranch ?? "",
          branchCode: d.branchCode ?? "",
          swiftCode: d.swiftCode ?? "",
          bankAccountNumber: d.bankAccountNumber ?? "",
          accountHolderName: d.accountHolderName ?? "",
          oldAccountNumber: d.oldAccountNumber ?? "",
          oldBankCode: d.oldBankCode ?? "",
          oldBranchCode: d.oldBranchCode ?? "",
          physicalDisability: d.physicalDisability ?? "",
          majorIllnesses: d.majorIllnesses ?? "",
          flightNumber: d.flightNumber ?? "",
          departureDateTime: toDateTime(d.departureDateTime),
          arrivalDateTime: toDateTime(d.arrivalDateTime),
          departureLocation: d.departureLocation ?? "",
          arrivalLocation: d.arrivalLocation ?? "",
        });

        setRemovedVisaImmigrationIds([]);
        if (d.emergencyContacts?.length) setEmergencyContacts(d.emergencyContacts);
        if (d.visaImmigration?.length) {
          setVisaList(d.visaImmigration.map((v: any) => ({
            ...EMPTY_VISA, ...v,
            passportDateIssued: toDate(v.passportDateIssued),
            passportDateExpiry: toDate(v.passportDateExpiry),
            dateOfBirth: toDate(v.dateOfBirth),
            naturalizationDate: toDate(v.naturalizationDate),
            landingEndorsementIssuedDate: toDate(v.landingEndorsementIssuedDate),
            landingEndorsementReissuedDate: toDate(v.landingEndorsementReissuedDate),
            entryVisaIssuedDate: toDate(v.entryVisaIssuedDate),
            entryVisaReissuedDate: toDate(v.entryVisaReissuedDate),
            poeaClearanceDate: toDate(v.poeaClearanceDate),
            arrivalDateToSriLanka: toDate(v.arrivalDateToSriLanka),
            healthCheckAppointment: toDate(v.healthCheckAppointment),
            healthCheckPassedDate: toDate(v.healthCheckPassedDate),
            residenceVisaIssuedDate: toDate(v.residenceVisaIssuedDate),
            residenceVisaPaymentDate: toDate(v.residenceVisaPaymentDate),
            residenceVisaExpiryDate: toDate(v.residenceVisaExpiryDate),
            previousPassports: (v.previousPassports ?? []).map((p: any) => ({ ...EMPTY_PP, ...p, dateIssued: toDate(p.dateIssued), dateExpiry: toDate(p.dateExpiry) })),
            previousResidenceVisas: (v.previousResidenceVisas ?? []).map((rv: any) => ({ ...EMPTY_RV, ...rv, issuedDate: toDate(rv.issuedDate), expiryDate: toDate(rv.expiryDate), visaPaymentDate: toDate(rv.visaPaymentDate) })),
            employmentVisaReferences: (v.employmentVisaReferences ?? []).map((evr: any) => ({ ...EMPTY_EVR, ...evr })),
            leHistories: (v.leHistories ?? []).map((h: any) => ({ ...EMPTY_LEH, ...h, leIssueDate: toDate(h.leIssueDate) })),
          })));
        }
        if (d.allowances?.length) {
          setAllowances(d.allowances.map((a: { currencyType?: string }) => ({ ...a, currencyType: "USD" })));
        }
        if (d.variablePays?.length) {
          setVariablePays(d.variablePays.map((vp: { currencyType?: string }) => ({ ...vp, currencyType: "USD" })));
        }
        if (d.languageSkills?.length) setLangSkills(d.languageSkills);
        if (d.computerSkills?.length) setCompSkills(d.computerSkills);
        if (d.previousEmployments?.length) setPrevEmployments(d.previousEmployments);
        if (d.educations?.length) setEducations(d.educations);
        if (d.personalReferences?.length) setReferences(d.personalReferences);

        /* preload bank for branch cascade */
        const banksRes = await getAllBanks(true);
        const bankList: any[] = banksRes?.data ?? [];
        setBanks(bankList);
        if (d.bankName) {
          const matched = bankList.find((b: any) => b.name === d.bankName);
          if (matched) { setSelectedBankId(matched.id); setBranches(matched.branches ?? []); }
        }
      } catch {
        toast.error("Failed to load employee");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  /* ── load departments & divisions ─────────────────────────────────────── */
  useEffect(() => {
    getDepartments().then((r: any) => setDepartments(r?.data ?? [])).catch(() => { });
    getSuperAdminDivisionsForFilter()
      .then(setDivisions)
      .catch(() => setDivisions([]));
  }, []);

  /* ── match division id when division code is set ────────────────────────── */
  useEffect(() => {
    if (!form.divisionCode || !divisions.length) return;
    const div = divisions.find((d) => d.productCode === form.divisionCode);
    if (div && div.id !== selectedDivisionId) setSelectedDivisionId(div.id);
  }, [form.divisionCode, divisions, selectedDivisionId]);

  /* ── load subdivisions when division is selected ────────────────────────── */
  useEffect(() => {
    if (!selectedDivisionId) {
      setSubdivisions([]);
      return;
    }
    getSuperAdminDivisionById(selectedDivisionId)
      .then((r: any) => {
        const subs =
          r?.data?.subDivisions ?? r?.data?.subdivisions ?? [];
        setSubdivisions(Array.isArray(subs) ? subs : []);
      })
      .catch(() => setSubdivisions([]));
  }, [selectedDivisionId]);

  /* ── cascade: department → designations ────────────────────────────────── */
  useEffect(() => {
    if (form.departmentId) {
      const dept = departments.find((d: any) => d.id === form.departmentId);
      setDesignations(dept?.designations ?? []);
    } else {
      setDesignations([]);
    }
  }, [form.departmentId, departments]);

  /* ── shift & work location options when subdivision is set ──────────────── */
  useEffect(() => {
    const code = form.subdivisionCode?.trim();
    if (!code) {
      setShiftOptions([]);
      setWorkLocationOptions([]);
      return;
    }
    const sub = subdivisions.find((s) => s.lobCode === code);
    if (sub) {
      setShiftOptions(getSubdivisionShiftOptions(sub.shiftTime));
      setWorkLocationOptions(getSubdivisionLocationOptions(sub.location));
      return;
    }
    getSubdivisionByLobCode(code)
      .then((r: any) => {
        const data = r?.data ?? {};
        setShiftOptions(getSubdivisionShiftOptions(data.shiftTime));
        setWorkLocationOptions(getSubdivisionLocationOptions(data.location));
      })
      .catch(() => {
        setShiftOptions([]);
        setWorkLocationOptions([]);
      });
  }, [form.subdivisionCode, subdivisions]);

  /* ── cascade: bank → branches ───────────────────────────────────────────── */
  useEffect(() => {
    if (selectedBankId) {
      const bank = banks.find((b: any) => b.id === selectedBankId);
      setBranches(bank?.branches ?? []);
    } else {
      setBranches([]);
    }
  }, [selectedBankId, banks]);

  /* ── form handlers ──────────────────────────────────────────────────────── */
  const hc = (name: string, value: string | boolean) => {
    if (name === "bankName") {
      const matched = banks.find((b: any) => b.name?.toLowerCase() === (value as string).toLowerCase());
      if (matched) {
        setSelectedBankId(matched.id);
        setForm(p => ({ ...p, bankName: matched.name, bankCode: matched.code ?? "", bankBranch: "", branchCode: "", swiftCode: "" }));
        setBranches(matched.branches ?? []);
      } else {
        setSelectedBankId("");
        setBranches([]);
        setForm(p => ({ ...p, bankName: value }));
      }
    } else if (name === "bankBranch") {
      const matched = branches.find((b: any) => b.name?.toLowerCase() === (value as string).toLowerCase());
      if (matched) {
        setForm(p => ({ ...p, bankBranch: matched.name, branchCode: matched.code ?? "", swiftCode: matched.swiftCode ?? "" }));
      } else {
        setForm(p => ({ ...p, bankBranch: value }));
      }
    } else if (name === "departmentId") {
      setForm(p => ({ ...p, departmentId: value, designationId: "" }));
    } else if (name === "designationId") {
      const desig = designations.find((d: any) => d.id === value);
      setForm(p => ({ ...p, designationId: value as string, positionAppliedFor: desig?.title ?? p.positionAppliedFor }));
    } else if (name === "positionAppliedFor") {
      const title = String(value).trim();
      let designationId = "";
      for (const dept of departments) {
        const match = (dept.designations ?? []).find(
          (d: { id: string; title?: string }) => d.title === title,
        );
        if (match) {
          designationId = match.id;
          setDesignations(dept.designations ?? []);
          setForm(p => ({
            ...p,
            positionAppliedFor: title,
            designationId: match.id,
            departmentId: dept.id,
          }));
          return;
        }
      }
      setForm(p => ({ ...p, positionAppliedFor: title, designationId }));
    } else if (name === "divisionCode") {
      const div = divisions.find((d) => d.productCode === value);
      setSelectedDivisionId(div?.id ?? "");
      setForm(p => ({
        ...p,
        divisionCode: value as string,
        subdivisionCode: "",
        shiftTime: "",
        workLocation: "",
      }));
      setShiftOptions([]);
      setWorkLocationOptions([]);
    } else if (name === "subdivisionCode") {
      const sub = subdivisions.find((s) => s.lobCode === value);
      const shiftOpts = getSubdivisionShiftOptions(sub?.shiftTime);
      const locOpts = getSubdivisionLocationOptions(sub?.location);
      setShiftOptions(shiftOpts);
      setWorkLocationOptions(locOpts);
      const currentShifts = parseShiftTimeValue(form.shiftTime);
      const validShifts = currentShifts.filter((t) => shiftOpts.includes(t));
      setForm(p => ({
        ...p,
        subdivisionCode: value as string,
        employeeId: toEmployeeIdDisplay(value as string, p.employeeNo),
        shiftTime: validShifts.length ? validShifts.join(", ") : "",
        workLocation:
          locOpts.includes(p.workLocation ?? "") ? p.workLocation
            : locOpts.length === 1 ? locOpts[0]
              : "",
      }));
    } else if (name === "religion" && value !== "OTHER") {
      setForm(p => ({ ...p, religion: value, otherReligion: "" }));
    } else if (name === "employeeNo") {
      setForm(p => ({ ...p, employeeNo: value as string, employeeId: toEmployeeIdDisplay(p.subdivisionCode, value as string) }));
    } else if (name === "isExpat") {
      setForm(p => ({ ...p, isExpat: value as boolean, isPassport: value as boolean }));
    } else {
      setForm(p => ({ ...p, [name]: value }));
    }
  };

  /* ── visa handlers ──────────────────────────────────────────────────────── */
  const hvChange = (vi: number, f: string, v: string | number) => {
    setVisaList(p => p.map((vx, i) => {
      if (i !== vi) return vx;
      const updated = { ...vx, [f]: v };
      return updated;
    }));
  };
  const addVisa = () => setVisaList(p => [...p, { ...EMPTY_VISA, previousPassports: [], previousResidenceVisas: [], employmentVisaReferences: [], leHistories: [] }]);
  const removeVisa = (i: number) => {
    const removed = visaList[i];
    if (removed?.id) setRemovedVisaImmigrationIds(ids => [...ids, removed.id]);
    setVisaList(p => p.filter((_, idx) => idx !== i));
  };
  const hPPChange = (vi: number, pi: number, f: string, v: string) =>
    setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, previousPassports: (vx.previousPassports ?? []).map((pp: any, j: number) => j !== pi ? pp : { ...pp, [f]: v }) }));
  const addPP = (vi: number) => setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, previousPassports: [...(vx.previousPassports ?? []), { ...EMPTY_PP }] }));
  const removePP = (vi: number, pi: number) => setVisaList(p => p.map((vx, i) => {
    if (i !== vi) return vx;
    const removed = (vx.previousPassports ?? [])[pi];
    return {
      ...vx,
      removedPreviousPassportIds: removed?.id ? [...(vx.removedPreviousPassportIds ?? []), removed.id] : vx.removedPreviousPassportIds,
      previousPassports: (vx.previousPassports ?? []).filter((_: any, j: number) => j !== pi),
    };
  }));
  const hRVChange = (vi: number, ri: number, f: string, v: string) =>
    setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, previousResidenceVisas: (vx.previousResidenceVisas ?? []).map((rv: any, j: number) => j !== ri ? rv : { ...rv, [f]: v }) }));
  const addRV = (vi: number) => setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, previousResidenceVisas: [...(vx.previousResidenceVisas ?? []), { ...EMPTY_RV }] }));
  const removeRV = (vi: number, ri: number) => setVisaList(p => p.map((vx, i) => {
    if (i !== vi) return vx;
    const removed = (vx.previousResidenceVisas ?? [])[ri];
    return {
      ...vx,
      removedPreviousResidenceVisaIds: removed?.id ? [...(vx.removedPreviousResidenceVisaIds ?? []), removed.id] : vx.removedPreviousResidenceVisaIds,
      previousResidenceVisas: (vx.previousResidenceVisas ?? []).filter((_: any, j: number) => j !== ri),
    };
  }));
  const hLEHChange = (vi: number, hi: number, f: string, v: string) =>
    setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, leHistories: (vx.leHistories ?? []).map((h: any, j: number) => j !== hi ? h : { ...h, [f]: v }) }));
  const addLEH = (vi: number) => setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, leHistories: [...(vx.leHistories ?? []), { ...EMPTY_LEH }] }));
  const removeLEH = (vi: number, hi: number) => setVisaList(p => p.map((vx, i) => {
    if (i !== vi) return vx;
    const removed = (vx.leHistories ?? [])[hi];
    return {
      ...vx,
      removedLeHistoryIds: removed?.id ? [...(vx.removedLeHistoryIds ?? []), removed.id] : vx.removedLeHistoryIds,
      leHistories: (vx.leHistories ?? []).filter((_: any, j: number) => j !== hi),
    };
  }));
  const hEVRChange = (vi: number, ei: number, f: string, v: string) =>
    setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, employmentVisaReferences: (vx.employmentVisaReferences ?? []).map((evr: any, j: number) => j !== ei ? evr : { ...evr, [f]: v }) }));
  const addEVR = (vi: number) => setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, employmentVisaReferences: [...(vx.employmentVisaReferences ?? []), { ...EMPTY_EVR }] }));
  const removeEVR = (vi: number, ei: number) => setVisaList(p => p.map((vx, i) => i !== vi ? vx : { ...vx, employmentVisaReferences: (vx.employmentVisaReferences ?? []).filter((_: any, j: number) => j !== ei) }));

  /* ── save ───────────────────────────────────────────────────────────────── */
  const selfVisaIndex = visaList.findIndex(v => (v.relationWithCandidate || "SELF") === "SELF");

  const handleBillingSave = async () => {
    const missing: string[] = [];
    if (!form.fullName?.trim()) missing.push("Full Name");
    if (!form.nicOrPassport?.trim()) missing.push("NIC / Passport");
    if (!form.divisionCode?.trim()) missing.push("Division Code");
    if (!form.subdivisionCode?.trim()) missing.push("Subdivision Code");
    if (!form.commencementDate) missing.push("Commencement Date");
    if (!form.activeCarder && !form.dateOfInactive) missing.push("Date of Inactive");
    if (visaBillingEditable && form.isExpat) {
      const incomplete = findIncompletePreviousRv(visaList);
      if (incomplete) missing.push(`Previous RV Visa Number, Issued Date and Expiry Date (${incomplete})`);
    }
    if (missing.length > 0) {
      toast.error(`Required: ${missing.join(", ")}`, { duration: 6000 });
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, any> = {
        fullName: form.fullName,
        nicOrPassport: form.nicOrPassport,
        isExpat: !!form.isExpat,
        divisionCode: form.divisionCode,
        subdivisionCode: form.subdivisionCode,
        commencementDate: form.commencementDate,
        joiningDate: form.joiningDate || null,
        groupDateOfJoin: form.groupDateOfJoin || null,
        activeCarder: !!form.activeCarder,
        dateOfInactive: form.activeCarder ? null : form.dateOfInactive,
      };
      if (form.employeeNo?.trim()) payload.employeeNo = form.employeeNo;
      if (form.isExpat && selfVisaIndex >= 0) {
        payload.healthCheckPassedDate = visaList[selfVisaIndex].healthCheckPassedDate || null;
      }
      if (visaBillingEditable && form.isExpat) payload.visas = buildVisaBillingPayload(visaList);
      const res = await updateEmployeeBillingData(id, payload);
      toast.success(res.message);
      router.push(backPath);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to submit billing data");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (billingOnly) return handleBillingSave();
    const missing: string[] = [];
    if (!form.fullName?.trim()) missing.push("Full Name");
    if (!form.email?.trim()) missing.push("Email");
    if (!form.contactNumber?.trim()) missing.push("Contact Number");
    if (!form.nicOrPassport?.trim()) missing.push("NIC / Passport");
    if (!form.commencementDate) missing.push("Commencement Date");
    if (!form.contractEndDate) missing.push("Contract End Date");
    if (!form.divisionCode?.trim()) missing.push("Division Code");
    if (!form.subdivisionCode?.trim()) missing.push("Subdivision Code");
    if (!form.grade?.trim()) missing.push("Grade");
    if (parseShiftTimeValue(form.shiftTime).length === 0) missing.push("Shift Time");
    if (!form.workLocation?.trim()) missing.push("Work Location");
    if (!form.basicSalary?.toString().trim()) missing.push("Basic Salary");
    if (missing.length > 0) {
      toast.error(`Required: ${missing.join(", ")}`, { duration: 6000 });
      return;
    }
    if (form.commencementDate && form.probationPeriod) {
      const cd = new Date(form.commencementDate), pd = new Date(form.probationPeriod);
      if (cd >= pd) { toast.error("Commencement Date must be before Probation End Date"); return; }
    }

    setSaving(true);
    try {
      const payload: Record<string, any> = {};
      for (const [k, v] of Object.entries(form)) {
        if (["emergencyContacts", "visaImmigration", "allowances", "variablePays", "languageSkills", "computerSkills", "previousEmployments", "educations", "personalReferences"].includes(k)) continue;
        if (typeof v === "boolean") { payload[k] = v; continue; }
        if (v !== "" && v !== null && v !== undefined) payload[k] = v;
      }
      if (payload.permanentAddress) payload.permanentAddress = normalizeAddressValue(String(payload.permanentAddress));
      if (payload.residentialAddress) payload.residentialAddress = normalizeAddressValue(String(payload.residentialAddress));
      /* probation end date → days */
      if (payload.probationPeriod && form.commencementDate) {
        const days = Math.round((new Date(payload.probationPeriod as string).getTime() - new Date(form.commencementDate).getTime()) / 86400000);
        payload.probationPeriod = days > 0 ? days.toString() : "0";
      }
      /* lists */
      const validEc = emergencyContacts.filter(ec => EC_FIELDS.some(f => String(ec[f] ?? "").trim())).map(ec => {
        const clean: Record<string, any> = {};
        for (const [k, val] of Object.entries(ec)) { if (val !== "" && val !== null && val !== undefined) clean[k] = val; }
        return clean;
      });
      if (validEc.length) payload.emergencyContacts = validEc;
      if (form.isExpat && visaList.length) {
        const validVisa = visaList.filter(v => v.passportNumber?.trim()).map(v => {
          const { previousPassports, previousResidenceVisas, employmentVisaReferences, leHistories, ...vd } = v;
          const clean: Record<string, any> = {};
          for (const [k, val] of Object.entries(vd)) { if (val !== "" && val !== null && val !== undefined) clean[k] = val; }
          const vPP = (previousPassports ?? []).filter((p: any) => p.passportNumber?.trim());
          if (vPP.length) clean.previousPassports = vPP;
          const vRV = (previousResidenceVisas ?? []).filter((rv: any) => rv.visaNumber?.trim())
            .map(({ visaPaymentDate, residenceVisaApplicationType, residenceVisaValidityPeriod, ...rv }: any) => ({
              ...rv,
              visaPaymentDate: visaPaymentDate || null,
              residenceVisaApplicationType: residenceVisaApplicationType || null,
              residenceVisaValidityPeriod: residenceVisaValidityPeriod || null,
            }));
          if (vRV.length) clean.previousResidenceVisas = vRV;
          const vEVR = (employmentVisaReferences ?? []).filter((evr: any) => evr.countryOfEmployment?.trim() || evr.visaReferenceNumber?.trim());
          if (vEVR.length) clean.employmentVisaReferences = vEVR;
          const vLEH = (leHistories ?? []).filter((h: any) => h.leIssueDate).map((h: any) => ({ ...(h.id ? { id: h.id } : {}), leIssueDate: h.leIssueDate }));
          if (vLEH.length) clean.leHistories = vLEH;
          return clean;
        });
        if (validVisa.length) payload.visaImmigration = validVisa;
      }
      // Sent regardless of isExpat/visaList state so an explicit removal still goes through
      // even if it left the dependant list empty or expatriate status got unchecked.
      if (removedVisaImmigrationIds.length) payload.removedVisaImmigrationIds = removedVisaImmigrationIds;
      if (form.activeCarder) {
        payload.reasonForInactive = null;
        payload.dateOfInactive = null;
        payload.remark = null;
      }
      // Without an explicit offset the server would parse these in its own timezone.
      if (payload.departureDateTime) payload.departureDateTime = toIsoDateTime(payload.departureDateTime);
      if (payload.arrivalDateTime) payload.arrivalDateTime = toIsoDateTime(payload.arrivalDateTime);
      if (form.joiningDate === "") payload.joiningDate = null;
      payload.currencyType = "USD";
      const validAlw = allowances
        .filter(a => a.allowanceType?.trim() && a.amount?.trim())
        .map(a => ({ ...a, currencyType: "USD" }));
      if (validAlw.length) payload.allowances = validAlw;
      const validVp = variablePays
        .filter(a => a.variableType && a.amount?.trim())
        .map(a => ({ ...a, currencyType: "USD" }));
      if (validVp.length) payload.variablePays = validVp;
      const validLang = langSkills.filter(a => a.language?.trim()).map(a => {
        const clean: Record<string, any> = {};
        for (const [k, val] of Object.entries(a)) { if (val !== "" && val !== null && val !== undefined) clean[k] = val; }
        return clean;
      });
      if (validLang.length) payload.languageSkills = validLang;
      const validComp = compSkills.filter(a => a.skillName?.trim());
      if (validComp.length) payload.computerSkills = validComp;
      const validPrevEmp = prevEmployments.filter(a => a.companyName?.trim());
      if (validPrevEmp.length) payload.previousEmployments = validPrevEmp;
      const validEdu = educations.filter(a => a.institution?.trim()).map(a => {
        const clean: Record<string, any> = {};
        for (const [k, val] of Object.entries(a)) { if (val !== "" && val !== null && val !== undefined) clean[k] = val; }
        return clean;
      });
      if (validEdu.length) payload.educations = validEdu;
      const validRef = references.filter(a => a.name?.trim()).map(a => {
        const clean: Record<string, any> = {};
        for (const [k, val] of Object.entries(a)) { if (val !== "" && val !== null && val !== undefined) clean[k] = val; }
        return clean;
      });
      if (validRef.length) payload.personalReferences = validRef;

      await updateEmployeeById(id, payload);
      toast.success("Employee updated successfully");
      router.push(backPath);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to update employee");
    } finally {
      setSaving(false);
    }
  };

  /* ─── render ─────────────────────────────────────────────────────────────── */

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        <span className="text-sm text-slate-500">Loading employee...</span>
      </div>
    );
  }

  return (
    <BillingOnlyContext.Provider value={billingOnly}>
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      {/* Back */}
      <Link href={backPath} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900 transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back to employees
      </Link>

      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{employeeName}</h1>
            <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
          </div>
        </div>
        {billingOnly && (
          <p className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
            You can edit only the fields used for billing. All other fields are read-only. Onboarding and HR Management changes apply after Payroll Head approval{visaBillingEditable ? "; LEP and RVP changes apply after Visa Team Head approval" : ""}.
          </p>
        )}
      </div>

      {/* ── Personal Information ─────────────────────────────────────────── */}
      <SectionCard title="Personal Information" billingEditable>
        <Grid>
          <F label="Full Name" required><Inp name="fullName" value={form.fullName} onChange={hc} placeholder="Full legal name" /></F>
          <F label="Name with Initials" required><Inp name="nameWithInitials" value={form.nameWithInitials} onChange={hc} placeholder="e.g. A.B. Silva" /></F>
          <F label="Called Name" required><Inp name="calledName" value={form.calledName} onChange={hc} placeholder="Preferred name" /></F>
          <F label="Date of Birth" required><Inp name="dateOfBirth" value={form.dateOfBirth} onChange={hc} type="date" /></F>
          <F label="Place of Birth" required><Inp name="placeOfBirth" value={form.placeOfBirth} onChange={hc} placeholder="City, Country" /></F>
          <F label="Gender">
            <Sel name="gender" value={form.gender ?? ""} onChange={hc}>
              <option value="">— Select —</option>
              <option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option>
            </Sel>
          </F>
          <F label="Marital Status">
            <Sel name="maritalStatus" value={form.maritalStatus ?? ""} onChange={hc}>
              <option value="">— Select —</option>
              <option value="SINGLE">Single</option><option value="MARRIED">Married</option><option value="DIVORCED">Divorced</option>
            </Sel>
          </F>
          <F label="Religion">
            <Sel name="religion" value={form.religion ?? ""} onChange={hc}>
              <option value="">— Select —</option>
              <option value="BUDDHISM">Buddhism</option><option value="HINDUISM">Hinduism</option>
              <option value="ISLAM">Islam</option><option value="CHRISTIANITY">Christianity</option><option value="OTHER">Other</option>
            </Sel>
          </F>
          {form.religion === "OTHER" && (
            <F label="Other Religion"><Inp name="otherReligion" value={form.otherReligion ?? ""} onChange={hc} placeholder="Specify religion" /></F>
          )}
          <F label="Nationality" required>
            <Sel name="nationality" value={form.nationality ?? ""} onChange={hc}>
              <option value="">— Select Nationality —</option>
              {nationalityOptions.map((opt) => (
                <option key={opt.code} value={opt.label}>{opt.label}</option>
              ))}
            </Sel>
          </F>
        </Grid>
      </SectionCard>

      {/* ── Identification ───────────────────────────────────────────────── */}
      <SectionCard title="Identification" billingEditable>
        <Grid>
          <F label="NIC / Passport" required><Inp name="nicOrPassport" value={form.nicOrPassport} onChange={hc} placeholder="National ID or Passport No." /></F>
          <F label="TIN Number"><Inp name="tinNumber" value={form.tinNumber ?? ""} onChange={hc} placeholder="Tax Identification Number" /></F>
          <F label="Employee ID"><Inp name="employeeId" value={form.employeeId ?? ""} onChange={hc} placeholder="Employee ID" readOnly /></F>
          <F label="Employee No"><Inp name="employeeNo" value={form.employeeNo ?? ""} onChange={hc} placeholder="Employee No" /></F>
          <div className="flex items-end pb-1">
            <Chk name="isPassport" checked={!!form.isPassport} onChange={hc} label="Is Passport (not NIC)" disabled />
          </div>
        </Grid>
      </SectionCard>

      {/* ── Contact Information ──────────────────────────────────────────── */}
      <SectionCard title="Contact Information">
        <Grid>
          <F label="Contact Number" required><Inp name="contactNumber" value={form.contactNumber} onChange={hc} placeholder="+63 9XX XXX XXXX" /></F>
          <F label="Personal Email" required><Inp name="email" value={form.email} onChange={hc} type="email" placeholder="personal@example.com" readOnly /></F>
          <F label="Work Email"><Inp name="workEmail" value={form.workEmail ?? ""} onChange={hc} type="email" placeholder="work@company.com" readOnly /></F>
          <div className="sm:col-span-2 lg:col-span-3">
            <F label="Permanent Address" required>
              <StructuredAddressFields
                compact
                value={form.permanentAddress}
                onChange={(next) => setForm((prev) => ({ ...prev, permanentAddress: next }))}
              />
            </F>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <F label="Residential Address" required>
              <StructuredAddressFields
                compact
                value={form.residentialAddress}
                onChange={(next) => setForm((prev) => ({ ...prev, residentialAddress: next }))}
              />
            </F>
          </div>
          <F label="Province">
  <Sel
  name="province"
  value={form.province ?? ""}
  onChange={hc}
>
  {!PROVINCE_OPTIONS.includes(form.province ?? "") && form.province && (
    <option value={form.province}>
      {form.province}
    </option>
  )}

  <option value="">— Select Province —</option>

  {PROVINCE_OPTIONS.map((province) => (
    <option key={province} value={province}>
      {province}
    </option>
  ))}
</Sel>
</F>
          <F label="Country of Residence" required>
            <Sel name="countryOfResidence" value={form.countryOfResidence ?? ""} onChange={hc}>
              <option value="">— Select Country —</option>
              {countryOptions.map((opt) => (
                <option key={opt.code} value={opt.value}>{opt.label}</option>
              ))}
            </Sel>
          </F>
        </Grid>
      </SectionCard>

      {/* ── Employment Details ───────────────────────────────────────────── */}
      <SectionCard title="Employment Details" billingEditable>
        <Grid>
          <F label="Position Applied For" required>
            <Sel name="positionAppliedFor" value={form.positionAppliedFor ?? ""} onChange={hc}>
              <option value="">— Select Position —</option>
              {positionOptions.map((title) => (
                <option key={title} value={title}>{title}</option>
              ))}
            </Sel>
          </F>
          <F label="Division Code" required>
            <Sel name="divisionCode" value={form.divisionCode ?? ""} onChange={hc}>
              <option value="">— Select Division —</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.productCode}>
                  {d.productCode}{d.companyName ? ` — ${d.companyName}` : ""}
                </option>
              ))}
            </Sel>
          </F>
          <F label="Subdivision Code" required>
            <Sel
              name="subdivisionCode"
              value={form.subdivisionCode ?? ""}
              onChange={hc}
              disabled={!form.divisionCode}
            >
              <option value="">
                {form.divisionCode ? "— Select Subdivision —" : "— Select Division First —"}
              </option>
              {subdivisionSelectOptions.map((s) => (
                <option key={s.lobCode} value={s.lobCode}>
                  {s.lobCode}{s.lobName && s.lobName !== "Current value" ? ` — ${s.lobName}` : ""}
                </option>
              ))}
            </Sel>
          </F>
          <F label="Division Representator"><Inp name="divisionRepresentator" value={form.divisionRepresentator ?? ""} onChange={hc} /></F>
          <F label="Department">
            <Sel name="departmentId" value={form.departmentId ?? ""} onChange={hc}>
              <option value="">— Select Department —</option>
              {departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Sel>
          </F>
          <F label="Designation" required>
            <Sel name="designationId" value={form.designationId ?? ""} onChange={hc} disabled={!form.departmentId}>
              <option value="">{form.departmentId ? "— Select Designation —" : "— Select Department First —"}</option>
              {designations.map((d: any) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </Sel>
          </F>
          <F label="Grade" required>
            <Sel name="grade" value={form.grade ?? ""} onChange={hc}>
              <option value="">— Select Grade —</option>
              {gradeOptions.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </Sel>
          </F>
          <F label="Employment Type">
            <Sel name="employmentType" value={form.employmentType ?? ""} onChange={hc}>
              <option value="">— Select —</option>
              <option value="PERMANENT">Permanent</option><option value="CONTRACT">Contract</option>
              <option value="TEMPORARY">Temporary</option><option value="INTERN">Intern</option>
            </Sel>
          </F>
          <F label="Employment Status">
            <Sel name="employmentStatus" value={form.employmentStatus ?? ""} onChange={hc}>
              <option value="">— Select —</option>
              <option value="PROBATION">Probation</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="NOT_CONFIRMED">Not Confirmed</option>
              <option value="PIP">PIP</option>
              <option value="RESIGNED">Resigned</option>
              <option value="TERMINATED">Terminated</option>
              <option value="DISCONTINUED">Discontinued</option>
            </Sel>
          </F>
          <F label="Entry Type">
            <Sel name="entryType" value={form.entryType ?? ""} onChange={hc}>
              <option value="">— Select —</option>
              <option value="LE">LE</option><option value="ENTRY_VISA">Entry Visa</option><option value="POEA">POEA</option>
            </Sel>
          </F>
          <F label="Commencement Date" required><Inp name="commencementDate" value={form.commencementDate} onChange={hc} type="date" /></F>
          <F label="Contract End Date" required><Inp name="contractEndDate" value={form.contractEndDate} onChange={hc} type="date" /></F>
          <F label="Joining Date"><Inp name="joiningDate" value={form.joiningDate ?? ""} onChange={hc} type="date" /></F>
          <F label="Group Date of Join"><Inp name="groupDateOfJoin" value={form.groupDateOfJoin ?? ""} onChange={hc} type="date" /></F>
          <F label="Probation End Date" required><Inp name="probationPeriod" value={form.probationPeriod ?? ""} onChange={hc} type="date" /></F>
          <F label="Shift Time" required>
            {form.subdivisionCode && shiftSelectOptions.length > 0 ? (
              <ShiftTimeMultiSelect
                options={shiftSelectOptions}
                value={form.shiftTime ?? ""}
                onChange={(next) => hc("shiftTime", next)}
                disabled={billingOnly || !form.subdivisionCode}
              />
            ) : (
              <div className={`${roInputCls} flex items-center text-slate-400`}>
                {form.subdivisionCode
                  ? "No shift times configured for this subdivision"
                  : "Select a subdivision first"}
              </div>
            )}
          </F>
          <F label="Work Location" required>
            {form.subdivisionCode && workLocationSelectOptions.length > 0 ? (
              <Sel name="workLocation" value={form.workLocation ?? ""} onChange={hc}>
                <option value="">— Select Work Location —</option>
                {workLocationSelectOptions.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </Sel>
            ) : (
              <div className={`${roInputCls} flex items-center text-slate-400`}>
                {form.subdivisionCode
                  ? "No work locations configured for this subdivision"
                  : "Select a subdivision first"}
              </div>
            )}
          </F>
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-6 pt-1">
            <Chk name="isExpat" checked={!!form.isExpat} onChange={hc} label="Expatriate Employee" />
            <Chk name="activeCarder" checked={form.activeCarder !== false} onChange={hc} label="Active Employee" />
          </div>
        </Grid>
      </SectionCard>

      {/* ── Current Employment ───────────────────────────────────────────── */}
      <SectionCard title="Current Employment">
        <Grid>
          <F label="Company Name"><Inp name="currentCompanyName" value={form.currentCompanyName ?? ""} onChange={hc} placeholder="Current employer" /></F>
          <F label="Head / Supervisor"><Inp name="currentHeadOrSupervisor" value={form.currentHeadOrSupervisor ?? ""} onChange={hc} /></F>
          <F label="Employment Period"><Inp name="currentEmploymentPeriod" value={form.currentEmploymentPeriod ?? ""} onChange={hc} placeholder="e.g. 2020–2024" /></F>
          <F label="Telephone Number"><Inp name="currentTelephoneNumber" value={form.currentTelephoneNumber ?? ""} onChange={hc} /></F>
          <F label="Position Held"><Inp name="currentPositionHeld" value={form.currentPositionHeld ?? ""} onChange={hc} /></F>
          <F label="Salary Drawn"><Inp name="currentSalaryDrawn" value={form.currentSalaryDrawn ?? ""} onChange={hc} /></F>
          <div className="sm:col-span-2 lg:col-span-3">
            <F label="Reason of Leaving"><Inp name="currentReasonOfLeaving" value={form.currentReasonOfLeaving ?? ""} onChange={hc} placeholder="Reason for leaving current role" /></F>
          </div>
        </Grid>
      </SectionCard>

      {/* ── PCB Previous Employment ─────────────────────────────────────── */}
      <SectionCard title="PCB Previous Employment">
        <Grid>
          <F label="Date of Appointment"><Inp name="pcbDateOfAppointment" value={form.pcbDateOfAppointment ?? ""} onChange={hc} type="date" /></F>
          <F label="PCB Position"><Inp name="pcbPosition" value={form.pcbPosition ?? ""} onChange={hc} placeholder="Position held at PCB" /></F>
          <F label="PCB Division"><Inp name="pcbDivision" value={form.pcbDivision ?? ""} onChange={hc} placeholder="Division at PCB" /></F>
        </Grid>
      </SectionCard>

      {/* ── Onboarding billing date (expat, billing-only mode) ────────────── */}
      {billingOnly && form.isExpat && selfVisaIndex >= 0 && (
        <SectionCard title="Health Check (Onboarding Billing)" billingEditable>
          <Grid>
            <F label="Health Check Passed Date">
              <input type="date" value={visaList[selfVisaIndex].healthCheckPassedDate ?? ""} onChange={e => hvChange(selfVisaIndex, "healthCheckPassedDate", e.target.value)} className={inputCls} />
            </F>
          </Grid>
        </SectionCard>
      )}

      {visaBillingEditable && form.isExpat && (
        <BillingVisaFieldsCard visas={visaList} setVisas={setVisaList} />
      )}

      {/* ── Visa & Immigration (expat only) ──────────────────────────────── */}
      {form.isExpat && (
        <SectionCard title="Visa &amp; Immigration">
          {visaList.length === 0 && <p className="text-sm text-slate-400 mb-3">No visa records yet.</p>}
          {visaList.map((visa, vi) => (
            <NestedCard key={vi} title={`Visa Record #${vi + 1}`} onRemove={visaList.length > 1 ? () => removeVisa(vi) : undefined}>
              <SubLabel>Passport Information</SubLabel>
              <Grid>
                <F label="Passport Full Name" required><input value={visa.passportFullName ?? ""} onChange={e => hvChange(vi, "passportFullName", e.target.value)} className={inputCls} placeholder="As on passport" /></F>
                <F label="Passport Number" required><input value={visa.passportNumber ?? ""} onChange={e => hvChange(vi, "passportNumber", e.target.value)} className={inputCls} /></F>
                <F label="Place Issued" required><input value={visa.passportPlaceIssued ?? ""} onChange={e => hvChange(vi, "passportPlaceIssued", e.target.value)} className={inputCls} /></F>
                <F label="Date Issued" required><input type="date" value={visa.passportDateIssued ?? ""} onChange={e => hvChange(vi, "passportDateIssued", e.target.value)} className={inputCls} /></F>
                <F label="Date Expiry" required><input type="date" value={visa.passportDateExpiry ?? ""} onChange={e => hvChange(vi, "passportDateExpiry", e.target.value)} className={inputCls} /></F>
                <F label="Nationality" required>
                  <select
                    value={visa.passportNationality ?? ""}
                    onChange={e => hvChange(vi, "passportNationality", e.target.value)}
                    className={selectCls}
                  >
                    <option value="">— Select Nationality —</option>
                    {nationalityOptions.map((opt) => (
                      <option key={opt.code} value={opt.label}>{opt.label}</option>
                    ))}
                  </select>
                </F>
                <F label="Relation with Candidate" required>
                  <select value={visa.relationWithCandidate ?? ""} onChange={e => hvChange(vi, "relationWithCandidate", e.target.value)} className={selectCls}>
                    <option value="">— Select —</option>
                    <option value="SELF">Self</option><option value="SPOUSE">Spouse</option>
                    <option value="CHILDREN">Children</option><option value="DEPENDENT">Dependent</option>
                  </select>
                </F>
                <F label="Departure Country">
                  <select
                    value={visa.departureCountry ?? ""}
                    onChange={e => hvChange(vi, "departureCountry", e.target.value)}
                    className={selectCls}
                  >
                    <option value="">— Select Country —</option>
                    {countryOptions.map((opt) => (
                      <option key={opt.code} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </F>
                <F label="Gender">
                  <select value={visa.gender ?? ""} onChange={e => hvChange(vi, "gender", e.target.value)} className={selectCls}>
                    <option value="">— Select —</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option>
                  </select>
                </F>
                <F label="Date of Birth"><input type="date" value={visa.dateOfBirth ?? ""} onChange={e => hvChange(vi, "dateOfBirth", e.target.value)} className={inputCls} /></F>
                <F label="Former Nationality">
                  <select
                    value={visa.formerNationality ?? ""}
                    onChange={e => hvChange(vi, "formerNationality", e.target.value)}
                    className={selectCls}
                  >
                    <option value="">— Select Nationality —</option>
                    {nationalityOptions.map((opt) => (
                      <option key={opt.code} value={opt.label}>{opt.label}</option>
                    ))}
                  </select>
                </F>
                <F label="Height (cm)"><input type="number" value={visa.applicantHeight ?? ""} onChange={e => hvChange(vi, "applicantHeight", e.target.value)} className={inputCls} /></F>
                <F label="Identification Marks"><input value={visa.identificationMarks ?? ""} onChange={e => hvChange(vi, "identificationMarks", e.target.value)} className={inputCls} /></F>
                <F label="Naturalization Date"><input type="date" value={visa.naturalizationDate ?? ""} onChange={e => hvChange(vi, "naturalizationDate", e.target.value)} className={inputCls} /></F>
                <F label="Naturalization Place"><input value={visa.naturalizationPlace ?? ""} onChange={e => hvChange(vi, "naturalizationPlace", e.target.value)} className={inputCls} /></F>
                <div className="sm:col-span-2 lg:col-span-3">
                  <F label="Passport Comments"><input value={visa.passportComments ?? ""} onChange={e => hvChange(vi, "passportComments", e.target.value)} className={inputCls} /></F>
                </div>
              </Grid>

              <SubLabel>Landing Endorsement</SubLabel>
              <Grid>
                <F label="Endorsement Type">
                  <select value={visa.landingEndorsementType ?? ""} onChange={e => hvChange(vi, "landingEndorsementType", e.target.value)} className={selectCls}>
                    <option value="">— Select —</option><option value="FIRST_ISSUANCE">First Issuance</option><option value="REAPPLY">Reapply</option>
                  </select>
                </F>
                <F label="Issued Date"><input type="date" value={visa.landingEndorsementIssuedDate ?? ""} onChange={e => hvChange(vi, "landingEndorsementIssuedDate", e.target.value)} className={inputCls} /></F>
                <F label="Reissued Date"><input type="date" value={visa.landingEndorsementReissuedDate ?? ""} onChange={e => hvChange(vi, "landingEndorsementReissuedDate", e.target.value)} className={inputCls} /></F>
              </Grid>

              <SubLabel>Entry Visa</SubLabel>
              <Grid>
                <F label="Entry Visa Issued Date"><input type="date" value={visa.entryVisaIssuedDate ?? ""} onChange={e => hvChange(vi, "entryVisaIssuedDate", e.target.value)} className={inputCls} /></F>
                <F label="Entry Visa Reissued Date"><input type="date" value={visa.entryVisaReissuedDate ?? ""} onChange={e => hvChange(vi, "entryVisaReissuedDate", e.target.value)} className={inputCls} /></F>
                <F label="POEA Clearance Date"><input type="date" value={visa.poeaClearanceDate ?? ""} onChange={e => hvChange(vi, "poeaClearanceDate", e.target.value)} className={inputCls} /></F>
                <F label="Arrival Date to Sri Lanka"><input type="date" value={visa.arrivalDateToSriLanka ?? ""} onChange={e => hvChange(vi, "arrivalDateToSriLanka", e.target.value)} className={inputCls} /></F>
              </Grid>

              <SubLabel>Health Check</SubLabel>
              <Grid>
                <F label="Appointment Date"><input type="date" value={visa.healthCheckAppointment ?? ""} onChange={e => hvChange(vi, "healthCheckAppointment", e.target.value)} className={inputCls} /></F>
                <F label="Appointment Time"><input type="time" value={visa.healthCheckAppointmentTime ?? ""} onChange={e => hvChange(vi, "healthCheckAppointmentTime", e.target.value)} className={inputCls} /></F>
                <F label="Result Status">
                  <select value={visa.healthCheckResultStatus ?? ""} onChange={e => hvChange(vi, "healthCheckResultStatus", e.target.value)} className={selectCls}>
                    <option value="">— Select —</option><option value="PENDING">Pending</option><option value="COMPLETED">Completed</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option>
                  </select>
                </F>
                <F label="Passed Date"><input type="date" value={visa.healthCheckPassedDate ?? ""} onChange={e => hvChange(vi, "healthCheckPassedDate", e.target.value)} className={inputCls} /></F>
              </Grid>

              <SubLabel>Residence Visa</SubLabel>
              <Grid>
                <F label="Application Type">
                  <select value={visa.residenceVisaApplicationType ?? ""} onChange={e => hvChange(vi, "residenceVisaApplicationType", e.target.value)} className={selectCls}>
                    <option value="">— Select —</option><option value="FIRST_ISSUANCE">First Issuance</option><option value="EXTENSION">Extension</option>
                  </select>
                </F>
                <F label="Visa Number"><input value={visa.residenceVisaNumber ?? ""} onChange={e => hvChange(vi, "residenceVisaNumber", e.target.value)} className={inputCls} /></F>
                <F label="Issued Date"><input type="date" value={visa.residenceVisaIssuedDate ?? ""} onChange={e => hvChange(vi, "residenceVisaIssuedDate", e.target.value)} className={inputCls} /></F>
                <F label="Payment Date"><input type="date" value={visa.residenceVisaPaymentDate ?? ""} onChange={e => hvChange(vi, "residenceVisaPaymentDate", e.target.value)} className={inputCls} /></F>
                <F label="Expiry Date"><input type="date" value={visa.residenceVisaExpiryDate ?? ""} onChange={e => hvChange(vi, "residenceVisaExpiryDate", e.target.value)} className={inputCls} /></F>
                <F label="Validity Period">
                  <select value={visa.residenceVisaValidityPeriod ?? ""} onChange={e => hvChange(vi, "residenceVisaValidityPeriod", e.target.value)} className={selectCls}>
                    <option value="">— Select —</option>
                    {visa.residenceVisaValidityPeriod && !RV_VALIDITY_OPTIONS.includes(visa.residenceVisaValidityPeriod) && (
                      <option value={visa.residenceVisaValidityPeriod}>{visa.residenceVisaValidityPeriod}</option>
                    )}
                    {RV_VALIDITY_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </F>
              </Grid>

              <SubLabel>Employment Visa References</SubLabel>
              {(visa.employmentVisaReferences ?? []).map((evr: any, ei: number) => (
                <div key={ei} className="grid gap-3 sm:grid-cols-3 mb-2 p-3 rounded-md bg-white border border-slate-200">
                  <F label="Country of Employment">
                    <select
                      value={evr.countryOfEmployment ?? ""}
                      onChange={e => hEVRChange(vi, ei, "countryOfEmployment", e.target.value)}
                      className={selectCls}
                    >
                      <option value="">— Select Country —</option>
                      {countryOptions.map((opt) => (
                        <option key={opt.code} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </F>
                  <F label="Visa Reference Number"><input value={evr.visaReferenceNumber ?? ""} onChange={e => hEVRChange(vi, ei, "visaReferenceNumber", e.target.value)} className={inputCls} /></F>
                  <div className="flex items-end">
                    <button type="button" onClick={() => removeEVR(vi, ei)} className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800"><Trash2 size={13} /> Remove</button>
                  </div>
                </div>
              ))}
              <AddBtn onClick={() => addEVR(vi)}>Add Employment Visa Reference</AddBtn>

              <SubLabel>Previous Passports</SubLabel>
              {(visa.previousPassports ?? []).map((pp: any, pi: number) => (
                <div key={pi} className="grid gap-3 sm:grid-cols-4 mb-2 p-3 rounded-md bg-white border border-slate-200">
                  <F label="Passport No"><input value={pp.passportNumber ?? ""} onChange={e => hPPChange(vi, pi, "passportNumber", e.target.value)} className={inputCls} /></F>
                  <F label="Place Issued"><input value={pp.placeIssued ?? ""} onChange={e => hPPChange(vi, pi, "placeIssued", e.target.value)} className={inputCls} /></F>
                  <F label="Date Issued"><input type="date" value={pp.dateIssued ?? ""} onChange={e => hPPChange(vi, pi, "dateIssued", e.target.value)} className={inputCls} /></F>
                  <F label="Date Expiry"><input type="date" value={pp.dateExpiry ?? ""} onChange={e => hPPChange(vi, pi, "dateExpiry", e.target.value)} className={inputCls} /></F>
                  <div className="flex items-end">
                    <button type="button" onClick={() => removePP(vi, pi)} className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800"><Trash2 size={13} /> Remove</button>
                  </div>
                </div>
              ))}
              <AddBtn onClick={() => addPP(vi)}>Add Previous Passport</AddBtn>

              <SubLabel>Previous Residence Visas</SubLabel>
              {(visa.previousResidenceVisas ?? []).map((rv: any, ri: number) => (
                <div key={ri} className="grid gap-3 sm:grid-cols-4 mb-2 p-3 rounded-md bg-white border border-slate-200">
                  <F label="Visa Number"><input value={rv.visaNumber ?? ""} onChange={e => hRVChange(vi, ri, "visaNumber", e.target.value)} className={inputCls} /></F>
                  <F label="RV Type">
                    <select value={rv.residenceVisaApplicationType ?? ""} onChange={e => hRVChange(vi, ri, "residenceVisaApplicationType", e.target.value)} className={selectCls}>
                      <option value="">— Select —</option><option value="FIRST_ISSUANCE">First Issuance</option><option value="EXTENSION">Extension</option>
                    </select>
                  </F>
                  <F label="Issued Date"><input type="date" value={rv.issuedDate ?? ""} onChange={e => hRVChange(vi, ri, "issuedDate", e.target.value)} className={inputCls} /></F>
                  <F label="Payment Date"><input type="date" value={rv.visaPaymentDate ?? ""} onChange={e => hRVChange(vi, ri, "visaPaymentDate", e.target.value)} className={inputCls} /></F>
                  <F label="Expiry Date"><input type="date" value={rv.expiryDate ?? ""} onChange={e => hRVChange(vi, ri, "expiryDate", e.target.value)} className={inputCls} /></F>
                  <F label="Validity Period">
                    <select value={rv.residenceVisaValidityPeriod ?? ""} onChange={e => hRVChange(vi, ri, "residenceVisaValidityPeriod", e.target.value)} className={selectCls}>
                      <option value="">— Select —</option>
                      {rv.residenceVisaValidityPeriod && !RV_VALIDITY_OPTIONS.includes(rv.residenceVisaValidityPeriod) && (
                        <option value={rv.residenceVisaValidityPeriod}>{rv.residenceVisaValidityPeriod}</option>
                      )}
                      {RV_VALIDITY_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </F>
                  <div className="flex items-end">
                    <button type="button" onClick={() => removeRV(vi, ri)} className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800"><Trash2 size={13} /> Remove</button>
                  </div>
                </div>
              ))}
              <AddBtn onClick={() => addRV(vi)}>Add Previous Residence Visa</AddBtn>

              <SubLabel>LE History</SubLabel>
              {(visa.leHistories ?? []).map((h: any, hi: number) => (
                <div key={h.id ?? hi} className="grid gap-3 sm:grid-cols-4 mb-2 p-3 rounded-md bg-white border border-slate-200">
                  <F label="LE Issue Date"><input type="date" value={h.leIssueDate ?? ""} onChange={e => hLEHChange(vi, hi, "leIssueDate", e.target.value)} className={inputCls} /></F>
                  <div className="flex items-end">
                    <button type="button" onClick={() => removeLEH(vi, hi)} className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800"><Trash2 size={13} /> Remove</button>
                  </div>
                </div>
              ))}
              <AddBtn onClick={() => addLEH(vi)}>Add LE History</AddBtn>
            </NestedCard>
          ))}
          <AddBtn onClick={addVisa}>Add Visa Record</AddBtn>
        </SectionCard>
      )}

      {/* ── Inactive Status (inactive employees only) ─────────────────────── */}
      {!form.activeCarder && (
        <SectionCard title="Inactive Status" billingEditable>
          <Grid>
            <F label="Reason for Inactive"><Inp name="reasonForInactive" value={form.reasonForInactive ?? ""} onChange={hc} /></F>
            <F label="Date of Inactive"><Inp name="dateOfInactive" value={form.dateOfInactive ?? ""} onChange={hc} type="date" /></F>
            <div className="sm:col-span-2 lg:col-span-3">
              <F label="Remark">
                <textarea name="remark" value={form.remark ?? ""} onChange={e => hc("remark", e.target.value)} rows={3} className={textareaCls} disabled={billingOnly} />
              </F>
            </div>
          </Grid>
        </SectionCard>
      )}

      {/* ── Emergency Contacts ───────────────────────────────────────────── */}
      <SectionCard title="Emergency Contacts">
        {emergencyContacts.map((ec, i) => (
          <NestedCard key={i} title={`Contact #${i + 1}`} onRemove={emergencyContacts.length > 1 ? () => setEmergencyContacts(p => p.filter((_, idx) => idx !== i)) : undefined}>
            <Grid>
              <F label="Contact Name"><input value={ec.emergencyContactName ?? ""} onChange={e => setEmergencyContacts(p => p.map((x, idx) => idx === i ? { ...x, emergencyContactName: e.target.value } : x))} className={inputCls} placeholder="Full name" /></F>
              <F label="Relationship"><input value={ec.emergencyRelationship ?? ""} onChange={e => setEmergencyContacts(p => p.map((x, idx) => idx === i ? { ...x, emergencyRelationship: e.target.value } : x))} className={inputCls} placeholder="e.g. Spouse, Parent" /></F>
              <F label="Mobile No"><input value={ec.emergencyMobileNo ?? ""} onChange={e => setEmergencyContacts(p => p.map((x, idx) => idx === i ? { ...x, emergencyMobileNo: e.target.value } : x))} className={inputCls} /></F>
              <F label="Office No"><input value={ec.emergencyOfficeNo ?? ""} onChange={e => setEmergencyContacts(p => p.map((x, idx) => idx === i ? { ...x, emergencyOfficeNo: e.target.value } : x))} className={inputCls} /></F>
              <F label="Email"><input value={ec.emergencyEmail ?? ""} onChange={e => setEmergencyContacts(p => p.map((x, idx) => idx === i ? { ...x, emergencyEmail: e.target.value } : x))} className={inputCls} /></F>
              <div className="sm:col-span-2 lg:col-span-3">
                <F label="Address"><input value={ec.emergencyAddress ?? ""} onChange={e => setEmergencyContacts(p => p.map((x, idx) => idx === i ? { ...x, emergencyAddress: e.target.value } : x))} className={inputCls} /></F>
              </div>
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setEmergencyContacts(p => [...p, { ...EMPTY_EC }])}>Add Emergency Contact</AddBtn>
      </SectionCard>

      {/* ── Compensation & Bank ──────────────────────────────────────────── */}
      <SectionCard title="Compensation &amp; Bank">
        <SubLabel>Salary</SubLabel>
        <Grid>
          <F label="Basic Salary (USD)" required><Inp name="basicSalary" value={form.basicSalary ?? ""} onChange={hc} placeholder="e.g. 50000" /></F>
          <F label="EPF/ETF Deduction"><Inp name="epfEtfDeduction" value={form.epfEtfDeduction ?? ""} onChange={hc} /></F>
          <F label="Other Allowance"><Inp name="otherAllowance" value={form.otherAllowance ?? ""} onChange={hc} placeholder="e.g. 5000" /></F>
        </Grid>
        <SubLabel>Bank Details</SubLabel>
        <Grid>
          <F label="Bank Name">
            <Sel name="bankName" value={form.bankName ?? ""} onChange={hc}>
              <option value="">— Select Bank —</option>
              {banks.map((b: any) => <option key={b.id} value={b.name}>{b.name}</option>)}
            </Sel>
          </F>
          <F label="Bank Code"><Inp name="bankCode" value={form.bankCode ?? ""} onChange={hc} placeholder="e.g. 7278" /></F>
          <F label="Bank Branch">
            <Sel name="bankBranch" value={form.bankBranch ?? ""} onChange={hc} disabled={!selectedBankId}>
              <option value="">— Select Branch —</option>
              {branches.map((b: any) => <option key={b.id} value={b.name}>{b.name}</option>)}
            </Sel>
          </F>
          <F label="Branch Code"><Inp name="branchCode" value={form.branchCode ?? ""} onChange={hc} placeholder="e.g. 001" /></F>
          <F label="SWIFT Code"><Inp name="swiftCode" value={form.swiftCode ?? ""} onChange={hc} placeholder="e.g. BCEYLKLX" /></F>
          <F label="Account Number"><Inp name="bankAccountNumber" value={form.bankAccountNumber ?? ""} onChange={hc} /></F>
          <F label="Account Holder Name"><Inp name="accountHolderName" value={form.accountHolderName ?? ""} onChange={hc} /></F>
        </Grid>
        <SubLabel>Old Bank Details</SubLabel>
        <Grid>
          <F label="Old Account Number"><Inp name="oldAccountNumber" value={form.oldAccountNumber ?? ""} onChange={hc} /></F>
          <F label="Old Bank Code"><Inp name="oldBankCode" value={form.oldBankCode ?? ""} onChange={hc} /></F>
          <F label="Old Branch Code"><Inp name="oldBranchCode" value={form.oldBranchCode ?? ""} onChange={hc} /></F>
        </Grid>
      </SectionCard>

      {/* ── Allowances ───────────────────────────────────────────────────── */}
      <SectionCard title="Allowances">
        {allowances.length === 0 && <p className="text-sm text-slate-400 mb-2">No allowances added.</p>}
        {allowances.map((a, i) => (
          <NestedCard key={i} title={`Allowance #${i + 1}`} onRemove={() => setAllowances(p => p.filter((_, idx) => idx !== i))}>
            <Grid>
              <F label="Allowance Type"><input value={a.allowanceType ?? ""} onChange={e => setAllowances(p => p.map((x, idx) => idx === i ? { ...x, allowanceType: e.target.value } : x))} className={inputCls} placeholder="e.g. Transport, Housing" /></F>
              <F label="Amount (USD)"><input value={a.amount ?? ""} onChange={e => setAllowances(p => p.map((x, idx) => idx === i ? { ...x, amount: e.target.value, currencyType: "USD" } : x))} className={inputCls} /></F>
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setAllowances(p => [...p, { ...EMPTY_ALW }])}>Add Allowance</AddBtn>
      </SectionCard>

      {/* ── Variable Pays ────────────────────────────────────────────────── */}
      <SectionCard title="Variable Pays">
        {variablePays.length === 0 && <p className="text-sm text-slate-400 mb-2">No variable pays added.</p>}
        {variablePays.map((vp, i) => (
          <NestedCard key={i} title={`Variable Pay #${i + 1}`} onRemove={() => setVariablePays(p => p.filter((_, idx) => idx !== i))}>
            <Grid>
              <F label="Variable Type">
                <select value={vp.variableType ?? "INCENTIVE"} onChange={e => setVariablePays(p => p.map((x, idx) => idx === i ? { ...x, variableType: e.target.value } : x))} className={selectCls}>
                  <option value="INCENTIVE">Incentive</option><option value="ATTENDANCE">Attendance</option>
                  <option value="CS_BONUS">CS Bonus</option><option value="POSITION_BONUS">Position Bonus</option>
                </select>
              </F>
              <F label="Amount (USD)"><input value={vp.amount ?? ""} onChange={e => setVariablePays(p => p.map((x, idx) => idx === i ? { ...x, amount: e.target.value, currencyType: "USD" } : x))} className={inputCls} /></F>
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setVariablePays(p => [...p, { ...EMPTY_VP }])}>Add Variable Pay</AddBtn>
      </SectionCard>

      {/* ── Health ───────────────────────────────────────────────────────── */}
      <SectionCard title="Health Information">
        <Grid>
          <F label="Physical Disability"><Inp name="physicalDisability" value={form.physicalDisability ?? ""} onChange={hc} placeholder="None or describe" /></F>
          <F label="Major Illnesses"><Inp name="majorIllnesses" value={form.majorIllnesses ?? ""} onChange={hc} placeholder="None or describe" /></F>
        </Grid>
      </SectionCard>

      {/* ── Education ────────────────────────────────────────────────────── */}
      <SectionCard title="Education">
        {educations.length === 0 && <p className="text-sm text-slate-400 mb-2">No education records.</p>}
        {educations.map((edu, i) => (
          <NestedCard key={i} title={`Education #${i + 1}`} onRemove={() => setEducations(p => p.filter((_, idx) => idx !== i))}>
            <Grid>
              <F label="Education Type">
                <select value={edu.educationType ?? "SECONDARY"} onChange={e => setEducations(p => p.map((x, idx) => idx === i ? { ...x, educationType: e.target.value } : x))} className={selectCls}>
                  <option value="PRIMARY">Primary</option><option value="SECONDARY">Secondary</option>
                  <option value="ADVANCED_LEVEL">Advanced Level</option><option value="HIGHER_EDUCATION">Higher Education</option>
                  <option value="PROFESSIONAL">Professional</option>
                </select>
              </F>
              <F label="Institution"><input value={edu.institution ?? ""} onChange={e => setEducations(p => p.map((x, idx) => idx === i ? { ...x, institution: e.target.value } : x))} className={inputCls} placeholder="School / University" /></F>
              <F label="Year From"><input type="date" value={edu.yearFrom ?? ""} onChange={e => setEducations(p => p.map((x, idx) => idx === i ? { ...x, yearFrom: e.target.value } : x))} className={inputCls} /></F>
              <F label="Year To"><input type="date" value={edu.yearTo ?? ""} onChange={e => setEducations(p => p.map((x, idx) => idx === i ? { ...x, yearTo: e.target.value } : x))} className={inputCls} /></F>
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setEducations(p => [...p, { ...EMPTY_EDU }])}>Add Education</AddBtn>
      </SectionCard>

      {/* ── Language Skills ──────────────────────────────────────────────── */}
      <SectionCard title="Language Skills">
        {langSkills.length === 0 && <p className="text-sm text-slate-400 mb-2">No language skills.</p>}
        {langSkills.map((lang, i) => (
          <NestedCard key={i} title={lang.language || `Language #${i + 1}`} onRemove={() => setLangSkills(p => p.filter((_, idx) => idx !== i))}>
            <Grid>
              <F label="Language"><input value={lang.language ?? ""} onChange={e => setLangSkills(p => p.map((x, idx) => idx === i ? { ...x, language: e.target.value } : x))} className={inputCls} placeholder="e.g. English, Tamil" /></F>
              {(["Speak", "Read", "Write"] as const).map(skill => {
                const k = skill.toLowerCase() as "speak" | "read" | "write";
                const lk = `${k}Level` as "speakLevel" | "readLevel" | "writeLevel";
                return [
                  <F key={k} label={skill}>
                    <select value={(lang as any)[k] ?? ""} onChange={e => setLangSkills(p => p.map((x, idx) => idx === i ? { ...x, [k]: e.target.value } : x))} className={selectCls}>
                      <option value="">— Select —</option><option value="VERY_GOOD">Very Good</option><option value="GOOD">Good</option><option value="FAIR">Fair</option>
                    </select>
                  </F>,
                  <F key={lk} label={`${skill} Level`}>
                    <select value={(lang as any)[lk] ?? ""} onChange={e => setLangSkills(p => p.map((x, idx) => idx === i ? { ...x, [lk]: e.target.value } : x))} className={selectCls}>
                      <option value="">— Select —</option><option value="EXCELLENT">Excellent</option><option value="GOOD">Good</option><option value="FAIR">Fair</option><option value="POOR">Poor</option><option value="NONE">None</option>
                    </select>
                  </F>,
                ];
              })}
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setLangSkills(p => [...p, { ...EMPTY_LANG }])}>Add Language</AddBtn>
      </SectionCard>

      {/* ── Computer Skills ──────────────────────────────────────────────── */}
      <SectionCard title="Computer Skills">
        {compSkills.length === 0 && <p className="text-sm text-slate-400 mb-2">No computer skills.</p>}
        {compSkills.map((cs, i) => (
          <NestedCard key={i} title={cs.skillName || `Skill #${i + 1}`} onRemove={() => setCompSkills(p => p.filter((_, idx) => idx !== i))}>
            <Grid>
              <F label="Skill Name"><input value={cs.skillName ?? ""} onChange={e => setCompSkills(p => p.map((x, idx) => idx === i ? { ...x, skillName: e.target.value } : x))} className={inputCls} placeholder="e.g. Microsoft Excel, SAP" /></F>
              <F label="Proficiency">
                <select value={cs.proficiency ?? "GOOD"} onChange={e => setCompSkills(p => p.map((x, idx) => idx === i ? { ...x, proficiency: e.target.value } : x))} className={selectCls}>
                  <option value="VERY_GOOD">Very Good</option><option value="GOOD">Good</option><option value="FAIR">Fair</option>
                </select>
              </F>
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setCompSkills(p => [...p, { ...EMPTY_COMP }])}>Add Computer Skill</AddBtn>
      </SectionCard>

      {/* ── Previous Employments ─────────────────────────────────────────── */}
      <SectionCard title="Previous Employments">
        {prevEmployments.length === 0 && <p className="text-sm text-slate-400 mb-2">No previous employment records.</p>}
        {prevEmployments.map((pe, i) => (
          <NestedCard key={i} title={pe.companyName || `Employment #${i + 1}`} onRemove={() => setPrevEmployments(p => p.filter((_, idx) => idx !== i))}>
            <Grid>
              <F label="Company Name"><input value={pe.companyName ?? ""} onChange={e => setPrevEmployments(p => p.map((x, idx) => idx === i ? { ...x, companyName: e.target.value } : x))} className={inputCls} placeholder="Employer name" /></F>
              <F label="Employment Period"><input value={pe.employmentPeriod ?? ""} onChange={e => setPrevEmployments(p => p.map((x, idx) => idx === i ? { ...x, employmentPeriod: e.target.value } : x))} className={inputCls} placeholder="e.g. 2018–2022" /></F>
              <div className="sm:col-span-2 lg:col-span-1">
                <F label="Reason of Leaving"><input value={pe.reasonOfLeaving ?? ""} onChange={e => setPrevEmployments(p => p.map((x, idx) => idx === i ? { ...x, reasonOfLeaving: e.target.value } : x))} className={inputCls} /></F>
              </div>
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setPrevEmployments(p => [...p, { ...EMPTY_PREV_EMP }])}>Add Previous Employment</AddBtn>
      </SectionCard>

      {/* ── Personal References ──────────────────────────────────────────── */}
      <SectionCard title="Personal References">
        {references.length === 0 && <p className="text-sm text-slate-400 mb-2">No references.</p>}
        {references.map((ref, i) => (
          <NestedCard key={i} title={ref.name || `Reference #${i + 1}`} onRemove={() => setReferences(p => p.filter((_, idx) => idx !== i))}>
            <Grid>
              <F label="Name"><input value={ref.name ?? ""} onChange={e => setReferences(p => p.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x))} className={inputCls} /></F>
              <F label="Designation"><input value={ref.designation ?? ""} onChange={e => setReferences(p => p.map((x, idx) => idx === i ? { ...x, designation: e.target.value } : x))} className={inputCls} /></F>
              <F label="Contact No"><input value={ref.contactNo ?? ""} onChange={e => setReferences(p => p.map((x, idx) => idx === i ? { ...x, contactNo: e.target.value } : x))} className={inputCls} /></F>
              <F label="Email Address"><input value={ref.emailAddress ?? ""} onChange={e => setReferences(p => p.map((x, idx) => idx === i ? { ...x, emailAddress: e.target.value } : x))} className={inputCls} /></F>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={!!ref.isFormerEmployer} onChange={e => setReferences(p => p.map((x, idx) => idx === i ? { ...x, isFormerEmployer: e.target.checked } : x))} className="h-4 w-4 rounded border-slate-300 accent-slate-700" />
                  Former Employer
                </label>
              </div>
            </Grid>
          </NestedCard>
        ))}
        <AddBtn onClick={() => setReferences(p => [...p, { ...EMPTY_REF }])}>Add Reference</AddBtn>
      </SectionCard>

      {/* ── Flight Details ───────────────────────────────────────────────── */}
      <SectionCard title="Flight Details">
        <Grid>
          <F label="Flight Number"><Inp name="flightNumber" value={form.flightNumber ?? ""} onChange={hc} placeholder="e.g. UL-504" /></F>
          <F label="Departure Date &amp; Time"><Inp name="departureDateTime" value={form.departureDateTime ?? ""} onChange={hc} type="datetime-local" /></F>
          <F label="Arrival Date &amp; Time"><Inp name="arrivalDateTime" value={form.arrivalDateTime ?? ""} onChange={hc} type="datetime-local" /></F>
          <F label="Departure Location"><Inp name="departureLocation" value={form.departureLocation ?? ""} onChange={hc} placeholder="e.g. Manila, Philippines" /></F>
          <F label="Arrival Location"><Inp name="arrivalLocation" value={form.arrivalLocation ?? ""} onChange={hc} placeholder="e.g. Colombo, Sri Lanka" /></F>
        </Grid>
      </SectionCard>

      {/* ── Bottom actions ───────────────────────────────────────────────── */}
      <div className="flex justify-end gap-3 pt-2 pb-8">
        <Button variant="outline" onClick={() => router.push(backPath)}>Cancel</Button>
        <Button onClick={handleSave} disabled={saving} className="gap-2 bg-slate-800 hover:bg-slate-900 text-white px-8">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving..." : billingOnly ? "Submit for Approval" : "Save Changes"}
        </Button>
      </div>

      {/* ── Danger Zone ──────────────────────────────────────────────────── */}
      {allowDelete && (
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-5 mb-8">
          <h3 className="text-sm font-semibold text-red-700 mb-1">Danger Zone</h3>
          <p className="text-xs text-red-500 mb-4">This action is irreversible. The employee record will be permanently removed.</p>
          <Button
            variant="outline"
            onClick={() => setShowDeleteConfirm(true)}
            className="gap-2 border-red-300 text-red-600 hover:bg-red-100 hover:text-red-700 hover:border-red-400 cursor-pointer"
          >
            <UserX className="h-4 w-4" />
            Delete Employee
          </Button>
        </div>
      )}

      {/* ── Delete Confirmation Dialog ────────────────────────────────────── */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Employee</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete <strong>{employeeName}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white cursor-pointer"
              disabled={deleting}
              onClick={async (e) => {
                e.preventDefault();
                setDeleting(true);
                try {
                  await deleteEmployeeById(id);
                  toast.success("Employee deleted successfully");
                  router.push(backPath);
                } catch {
                  toast.error("Failed to delete employee. Please try again.");
                  setDeleting(false);
                }
              }}
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin mr-2 inline" /> : null}
              {deleting ? "Deleting..." : "Yes, Delete Employee"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </BillingOnlyContext.Provider>
  );
}
