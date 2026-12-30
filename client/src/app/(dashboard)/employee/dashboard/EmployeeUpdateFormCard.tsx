"use client";

import { useState, useEffect, useRef } from "react";
import { Loader2, Plus, Trash2, Save, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { updateEmployeeForm, uploadEmployeeFiles } from "@/api/employee";
import { getAllBanks } from "@/api/super-admin";
import type { Bank } from "@/types/bank";
import toast from "react-hot-toast";

/* ─────────────── Enum options ─────────────── */
const SKILL_LEVELS = ["VERY_GOOD", "GOOD", "FAIR"] as const;
const PROFICIENCY_LEVELS = [
  "EXCELLENT",
  "GOOD",
  "FAIR",
  "POOR",
  "NONE",
] as const;
const EDUCATION_LEVELS = [
  "PRIMARY",
  "SECONDARY",
  "ADVANCED_LEVEL",
  "ADVANCE_LEVEL",
  "HIGHER_EDUCATION",
  "HIGHER",
  "PROFESSIONAL",
] as const;

/* ─────────────── Types ─────────────── */
type EmergencyContact = {
  emergencyContactName: string;
  emergencyRelationship: string;
  emergencyAddress: string;
  emergencyEmail: string;
  emergencyOfficeNo: string;
  emergencyMobileNo: string;
};

type LanguageSkill = {
  language: string;
  speak: string;
  speakLevel: string;
  read: string;
  readLevel: string;
  write: string;
  writeLevel: string;
};

type ComputerSkill = {
  skillName: string;
  proficiency: string;
};

type Education = {
  educationType: string;
  institution: string;
  yearFrom: string;
  yearTo: string;
};

type PersonalReference = {
  name: string;
  designation: string;
  contactNo: string;
  emailAddress: string;
  isFormerEmployer: boolean;
};

type PreviousEmployment = {
  companyName: string;
  employmentPeriod: string;
  reasonOfLeaving: string;
};

/* ─────────────── Helpers ─────────────── */
function emptyContact(): EmergencyContact {
  return {
    emergencyContactName: "",
    emergencyRelationship: "",
    emergencyAddress: "",
    emergencyEmail: "",
    emergencyOfficeNo: "",
    emergencyMobileNo: "",
  };
}
function emptyLanguage(): LanguageSkill {
  return {
    language: "",
    speak: "",
    speakLevel: "",
    read: "",
    readLevel: "",
    write: "",
    writeLevel: "",
  };
}
function emptyComputer(): ComputerSkill {
  return { skillName: "", proficiency: "" };
}
function emptyEducation(): Education {
  return { educationType: "", institution: "", yearFrom: "", yearTo: "" };
}
function emptyReference(): PersonalReference {
  return {
    name: "",
    designation: "",
    contactNo: "",
    emailAddress: "",
    isFormerEmployer: false,
  };
}
function emptyEmployment(): PreviousEmployment {
  return { companyName: "", employmentPeriod: "", reasonOfLeaving: "" };
}

/** Convert ISO date string → "YYYY-MM-DD" for date inputs */
function toDateInput(val: string | null | undefined): string {
  if (!val) return "";
  return val.slice(0, 10);
}

function stripEmpty<T extends Record<string, any>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(
      ([, v]) => v !== "" && v !== false && v !== undefined,
    ),
  ) as Partial<T>;
}

/* ─────────────── Reusable SelectField ─────────────── */
function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = "Select…",
}: {
  label: React.ReactNode;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium text-slate-700">{label}</Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger className="text-sm">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o.replace(/_/g, " ")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/* ─────────────── Section header ─────────────── */
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3 mt-6 first:mt-0">
      {children}
    </p>
  );
}

/* ─────────────── Reusable suggestion input ─────────────── */
type SuggestionItem = { label: string; sublabel?: string; id: string };

function SuggestionInput({
  value,
  placeholder,
  items,
  onChange,
  onSelect,
}: {
  value: string;
  placeholder: string;
  items: SuggestionItem[];
  onChange: (v: string) => void;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);

  const validItems = items.filter((s) => s.label);
  const filtered = value.trim()
    ? validItems.filter((s) =>
        s.label.toLowerCase().includes(value.toLowerCase()),
      )
    : validItems;

  return (
    <div className="relative">
      <Input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="text-sm"
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-md max-h-52 overflow-y-auto">
          {filtered.map((item) => (
            <li
              key={item.id}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onSelect(item.id);
                setOpen(false);
              }}
              className="cursor-pointer px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 flex justify-between items-center gap-2"
            >
              <span>{item.label}</span>
              {item.sublabel && (
                <span className="text-xs text-slate-400 shrink-0">
                  {item.sublabel}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ─────────────── Required asterisk ─────────────── */
function Req() {
  return <span className="text-red-500 ml-0.5">*</span>;
}

/* ─────────────── Add row button ─────────────── */
function AddRowButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      className="mt-2 border-slate-300 bg-white hover:bg-slate-50"
    >
      <Plus className="h-3.5 w-3.5 mr-1.5" />
      {label}
    </Button>
  );
}

/* ─────────────── Locked section notice ─────────────── */
function LockedNotice({ what }: { what: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <p className="text-sm text-amber-800">
        {what} can be filled in once your General Employment Contract has
        been issued and approved.
      </p>
    </div>
  );
}

/* ─────────────── Main Component ─────────────── */
export default function EmployeeUpdateFormCard({
  employeeData,
}: {
  employeeData: any;
}) {
  const [saving, setSaving] = useState(false);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [selectedBank, setSelectedBank] = useState<Bank | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState("");

  //  bank confirmation letter (mandatory whenever bank details change)
  const [bankLetter, setBankLetter] = useState<File | null>(null);
  const [letterInputKey, setLetterInputKey] = useState(0);

  // Bank details, emergency contacts, education, skills, references, and
  // previous employment are collected from expatriate employees only after
  // their General Employment Contract has been issued and approved.
  const locked = !!employeeData?.isExpat && !employeeData?.generalContractApproved;

  useEffect(() => {
    getAllBanks(true)
      .then((res: any) => {
        if (res?.success && Array.isArray(res.data)) setBanks(res.data);
      })
      .catch((e) => console.error("getAllBanks failed", e)); // surface errors instead of swallowing
  }, []);

  // Flat fields
  const [contactNumber, setContactNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [swiftCode, setSwiftCode] = useState("");
  const [physicalDisability, setPhysicalDisability] = useState("");
  const [majorIllnesses, setMajorIllnesses] = useState("");
  const [pcbDateOfAppointment, setPcbDateOfAppointment] = useState("");
  const [pcbPosition, setPcbPosition] = useState("");
  const [pcbDivision, setPcbDivision] = useState("");

  // Arrays
  const [emergencyContacts, setEmergencyContacts] = useState<
    EmergencyContact[]
  >([]);
  const [languageSkills, setLanguageSkills] = useState<LanguageSkill[]>([]);
  const [computerSkills, setComputerSkills] = useState<ComputerSkill[]>([]);
  const [educations, setEducations] = useState<Education[]>([]);
  const [personalReferences, setPersonalReferences] = useState<
    PersonalReference[]
  >([]);
  const [previousEmployments, setPreviousEmployments] = useState<
    PreviousEmployment[]
  >([]);

  // Snapshot of the values when the form was prefilled.
  // We use it to detect which tab/section the user actually modified,
  // so the approval request stays "tab-specific".
  const initialSnapshotRef = useRef<{
    contactNumber: string;
    bankName: string;
    bankAccountNumber: string;
    accountHolderName: string;
    bankBranch: string;
    bankCode: string;
    branchCode: string;
    swiftCode: string;
    physicalDisability: string;
    majorIllnesses: string;
    pcbDateOfAppointment: string;
    pcbPosition: string;
    pcbDivision: string;
    emergencyContacts: EmergencyContact[];
    languageSkills: LanguageSkill[];
    computerSkills: ComputerSkill[];
    educations: Education[];
    personalReferences: PersonalReference[];
    previousEmployments: PreviousEmployment[];
  } | null>(null);

  /* ── Pre-fill from existing data ── */
  useEffect(() => {
    if (!employeeData) return;

    // Flat fields
    setContactNumber(employeeData.contactNumber ?? "");
    setBankName(employeeData.bankName ?? "");
    setBankAccountNumber(employeeData.bankAccountNumber ?? "");
    setAccountHolderName(employeeData.accountHolderName ?? "");
    setBankBranch(employeeData.bankBranch ?? "");
    setBankCode(employeeData.bankCode ?? "");
    setBranchCode(employeeData.branchCode ?? "");
    setSwiftCode(employeeData.swiftCode ?? "");
    setPhysicalDisability(employeeData.physicalDisability ?? "");
    setMajorIllnesses(employeeData.majorIllnesses ?? "");
    setPcbDateOfAppointment(toDateInput(employeeData.pcbDateOfAppointment));
    setPcbPosition(employeeData.pcbPosition ?? "");
    setPcbDivision(employeeData.pcbDivision ?? "");

    // Arrays
    if (Array.isArray(employeeData.emergencyContacts)) {
      setEmergencyContacts(
        employeeData.emergencyContacts.map((c: any) => ({
          emergencyContactName: c.emergencyContactName ?? "",
          emergencyRelationship: c.emergencyRelationship ?? "",
          emergencyAddress: c.emergencyAddress ?? "",
          emergencyEmail: c.emergencyEmail ?? "",
          emergencyOfficeNo: c.emergencyOfficeNo ?? "",
          emergencyMobileNo: c.emergencyMobileNo ?? "",
        })),
      );
    }

    if (Array.isArray(employeeData.languageSkills)) {
      setLanguageSkills(
        employeeData.languageSkills.map((l: any) => ({
          language: l.language ?? "",
          speak: l.speak ?? "",
          speakLevel: l.speakLevel ?? "",
          read: l.read ?? "",
          readLevel: l.readLevel ?? "",
          write: l.write ?? "",
          writeLevel: l.writeLevel ?? "",
        })),
      );
    }

    if (Array.isArray(employeeData.computerSkills)) {
      setComputerSkills(
        employeeData.computerSkills.map((s: any) => ({
          skillName: s.skillName ?? "",
          proficiency: s.proficiency ?? "",
        })),
      );
    }

    if (Array.isArray(employeeData.educations)) {
      setEducations(
        employeeData.educations.map((e: any) => ({
          educationType: e.educationType ?? "",
          institution: e.institution ?? "",
          yearFrom: toDateInput(e.yearFrom),
          yearTo: toDateInput(e.yearTo),
        })),
      );
    }

    if (Array.isArray(employeeData.personalReferences)) {
      setPersonalReferences(
        employeeData.personalReferences.map((r: any) => ({
          name: r.name ?? "",
          designation: r.designation ?? "",
          contactNo: r.contactNo ?? "",
          emailAddress: r.emailAddress ?? "",
          isFormerEmployer: r.isFormerEmployer ?? false,
        })),
      );
    }

    if (Array.isArray(employeeData.previousEmployments)) {
      setPreviousEmployments(
        employeeData.previousEmployments.map((e: any) => ({
          companyName: e.companyName ?? "",
          employmentPeriod: e.employmentPeriod ?? "",
          reasonOfLeaving: e.reasonOfLeaving ?? "",
        })),
      );
    }

    // Keep a snapshot for "dirty" detection (fields changed vs prefilled).
    initialSnapshotRef.current = {
      contactNumber: employeeData.contactNumber ?? "",
      bankName: employeeData.bankName ?? "",
      bankAccountNumber: employeeData.bankAccountNumber ?? "",
      accountHolderName: employeeData.accountHolderName ?? "",
      bankBranch: employeeData.bankBranch ?? "",
      bankCode: employeeData.bankCode ?? "",
      branchCode: employeeData.branchCode ?? "",
      swiftCode: employeeData.swiftCode ?? "",
      physicalDisability: employeeData.physicalDisability ?? "",
      majorIllnesses: employeeData.majorIllnesses ?? "",
      pcbDateOfAppointment: toDateInput(employeeData.pcbDateOfAppointment),
      pcbPosition: employeeData.pcbPosition ?? "",
      pcbDivision: employeeData.pcbDivision ?? "",
      emergencyContacts: Array.isArray(employeeData.emergencyContacts)
        ? employeeData.emergencyContacts.map((c: any) => ({
            emergencyContactName: c.emergencyContactName ?? "",
            emergencyRelationship: c.emergencyRelationship ?? "",
            emergencyAddress: c.emergencyAddress ?? "",
            emergencyEmail: c.emergencyEmail ?? "",
            emergencyOfficeNo: c.emergencyOfficeNo ?? "",
            emergencyMobileNo: c.emergencyMobileNo ?? "",
          }))
        : [],
      languageSkills: Array.isArray(employeeData.languageSkills)
        ? employeeData.languageSkills.map((l: any) => ({
            language: l.language ?? "",
            speak: l.speak ?? "",
            speakLevel: l.speakLevel ?? "",
            read: l.read ?? "",
            readLevel: l.readLevel ?? "",
            write: l.write ?? "",
            writeLevel: l.writeLevel ?? "",
          }))
        : [],
      computerSkills: Array.isArray(employeeData.computerSkills)
        ? employeeData.computerSkills.map((s: any) => ({
            skillName: s.skillName ?? "",
            proficiency: s.proficiency ?? "",
          }))
        : [],
      educations: Array.isArray(employeeData.educations)
        ? employeeData.educations.map((e: any) => ({
            educationType: e.educationType ?? "",
            institution: e.institution ?? "",
            yearFrom: toDateInput(e.yearFrom),
            yearTo: toDateInput(e.yearTo),
          }))
        : [],
      personalReferences: Array.isArray(employeeData.personalReferences)
        ? employeeData.personalReferences.map((r: any) => ({
            name: r.name ?? "",
            designation: r.designation ?? "",
            contactNo: r.contactNo ?? "",
            emailAddress: r.emailAddress ?? "",
            isFormerEmployer: r.isFormerEmployer ?? false,
          }))
        : [],
      previousEmployments: Array.isArray(employeeData.previousEmployments)
        ? employeeData.previousEmployments.map((e: any) => ({
            companyName: e.companyName ?? "",
            employmentPeriod: e.employmentPeriod ?? "",
            reasonOfLeaving: e.reasonOfLeaving ?? "",
          }))
        : [],
    };
  }, [employeeData]);

  // once banks are loaded, preselect the employee's current bank/branch in
  // the dropdowns (they were previously blank even when values existed).
  useEffect(() => {
    if (!banks.length || !employeeData?.bankName) return;
    const match = banks.find(
      (b) =>
        (employeeData.bankCode && b.code === employeeData.bankCode) ||
        b.name === employeeData.bankName,
    );
    if (!match) return;
    setSelectedBank(match);
    const branches = match.branches ?? [];
    const br =
      branches.find(
        (x) =>
          x.code === employeeData.branchCode &&
          x.name === employeeData.bankBranch,
      ) ?? branches.find((x) => x.name === employeeData.bankBranch);
    if (br) setSelectedBranchId(br.id);
  }, [banks, employeeData]);

  // true when any of the seven bank fields differs from the prefilled values.
  const initialBank = initialSnapshotRef.current;
  const bankChanged =
    !!initialBank &&
    (bankName !== initialBank.bankName ||
      bankAccountNumber !== initialBank.bankAccountNumber ||
      accountHolderName !== initialBank.accountHolderName ||
      bankBranch !== initialBank.bankBranch ||
      bankCode !== initialBank.bankCode ||
      branchCode !== initialBank.branchCode ||
      swiftCode !== initialBank.swiftCode);

  // validate + store the chosen bank confirmation letter (PDF, max 5MB)
  const handleLetterChange = (file: File | undefined) => {
    if (!file) {
      setBankLetter(null);
      return;
    }
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      toast.error("Only PDF files are allowed");
      setLetterInputKey((k) => k + 1);
      setBankLetter(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(`"${file.name}" exceeds the 5MB size limit`);
      setLetterInputKey((k) => k + 1);
      setBankLetter(null);
      return;
    }
    setBankLetter(file);
  };

  /* ── Array helpers ── */
  function updateRow<T>(
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    index: number,
    field: keyof T,
    value: T[keyof T],
  ) {
    setter((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function removeRow<T>(
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    index: number,
  ) {
    setter((prev) => prev.filter((_, i) => i !== index));
  }

  /* ── Submit ── */
  const handleSave = async () => {
    const initial = initialSnapshotRef.current;
    if (!initial) {
      toast.error("Form is not ready yet. Please try again.");
      return;
    }

    const payload: Record<string, any> = {};

    // Flat fields: include only what differs from the prefilled snapshot.
    if (contactNumber !== initial.contactNumber)
      payload.contactNumber = contactNumber;
    if (bankName !== initial.bankName) payload.bankName = bankName;
    if (bankAccountNumber !== initial.bankAccountNumber)
      payload.bankAccountNumber = bankAccountNumber;
    if (accountHolderName !== initial.accountHolderName)
      payload.accountHolderName = accountHolderName;
    if (bankBranch !== initial.bankBranch) payload.bankBranch = bankBranch;
    if (bankCode !== initial.bankCode) payload.bankCode = bankCode;
    if (branchCode !== initial.branchCode) payload.branchCode = branchCode;
    if (swiftCode !== initial.swiftCode) payload.swiftCode = swiftCode;
    if (physicalDisability !== initial.physicalDisability)
      payload.physicalDisability = physicalDisability;
    if (majorIllnesses !== initial.majorIllnesses)
      payload.majorIllnesses = majorIllnesses;
    if (pcbDateOfAppointment !== initial.pcbDateOfAppointment)
      payload.pcbDateOfAppointment = pcbDateOfAppointment;
    if (pcbPosition !== initial.pcbPosition) payload.pcbPosition = pcbPosition;
    if (pcbDivision !== initial.pcbDivision) payload.pcbDivision = pcbDivision;

    // bank details are all-or-nothing. If any bank field changed, all
    // seven must be filled in and are sent together, with the confirmation letter.
    if (bankChanged) {
      const bankFields: [string, string][] = [
        ["Bank name", bankName],
        ["Account holder name", accountHolderName],
        ["Branch", bankBranch],
        ["SWIFT code", swiftCode],
        ["Account number", bankAccountNumber],
        ["Bank code", bankCode],
        ["Branch code", branchCode],
      ];
      const missing = bankFields
        .filter(([, v]) => !v || !v.trim())
        .map(([label]) => label);
      if (missing.length > 0) {
        toast.error(`Bank details incomplete: ${missing.join(", ")}`);
        return;
      }
      if (!bankLetter) {
        toast.error(
          "Bank Confirmation Letter is mandatory when updating bank details",
        );
        return;
      }
      payload.bankName = bankName;
      payload.bankAccountNumber = bankAccountNumber;
      payload.accountHolderName = accountHolderName;
      payload.bankBranch = bankBranch;
      payload.bankCode = bankCode;
      payload.branchCode = branchCode;
      payload.swiftCode = swiftCode;
    }

    // Arrays: include only tabs/arrays that changed from the snapshot.
    const stripAndCompare = <T extends Record<string, any>>(
      currentArr: T[],
      initialArr: T[],
    ) => {
      const current = currentArr.map(stripEmpty);
      const initialPayload = initialArr.map(stripEmpty);
      return {
        changed: JSON.stringify(current) !== JSON.stringify(initialPayload),
        current,
      };
    };

    const emergencyCmp = stripAndCompare(emergencyContacts, initial.emergencyContacts);
    if (emergencyCmp.changed && emergencyCmp.current.length > 0)
      payload.emergencyContacts = emergencyCmp.current;

    const languageCmp = stripAndCompare(languageSkills, initial.languageSkills);
    if (languageCmp.changed && languageCmp.current.length > 0)
      payload.languageSkills = languageCmp.current;

    const computerCmp = stripAndCompare(computerSkills, initial.computerSkills);
    if (computerCmp.changed && computerCmp.current.length > 0)
      payload.computerSkills = computerCmp.current;

    const educationCmp = stripAndCompare(educations, initial.educations);
    if (educationCmp.changed && educationCmp.current.length > 0)
      payload.educations = educationCmp.current;

    const referencesCmp = stripAndCompare(
      personalReferences,
      initial.personalReferences,
    );
    if (referencesCmp.changed && referencesCmp.current.length > 0)
      payload.personalReferences = referencesCmp.current;

    const employmentCmp = stripAndCompare(
      previousEmployments,
      initial.previousEmployments,
    );
    if (employmentCmp.changed && employmentCmp.current.length > 0)
      payload.previousEmployments = employmentCmp.current;

    if (Object.keys(payload).length === 0) {
      toast.error("Please fill in at least one field");
      return;
    }

    setSaving(true);
    try {
      // upload the bank confirmation letter first. If it fails, the bank
      // details are not submitted.
      if (bankChanged && bankLetter) {
        try {
          const fd = new FormData();
          fd.append("bankConfirmationLetter", bankLetter);
          await uploadEmployeeFiles(fd);
        } catch {
          toast.error("Failed to upload the Bank Confirmation Letter");
          return;
        }
      }

      await updateEmployeeForm(payload);
      toast.success("Profile updated successfully");

      //  reset the letter picker
      setBankLetter(null);
      setLetterInputKey((k) => k + 1);

      // Update snapshot so the user can submit again without re-sending the same payload.
      initialSnapshotRef.current = {
        ...initialSnapshotRef.current,
        contactNumber,
        bankName,
        bankAccountNumber,
        accountHolderName,
        bankBranch,
        bankCode,
        branchCode,
        swiftCode,
        physicalDisability,
        majorIllnesses,
        pcbDateOfAppointment,
        pcbPosition,
        pcbDivision,
        emergencyContacts,
        languageSkills,
        computerSkills,
        educations,
        personalReferences,
        previousEmployments,
      };
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 p-1.5">
            <Save className="h-4 w-4 text-slate-700" />
          </span>
          Update Profile
        </CardTitle>
        <p className="text-sm text-slate-500">
          Fill in only the sections you want to update.
        </p>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="bank">
          <TabsList className="mb-4 h-auto w-full flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
            <TabsTrigger
              value="bank"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              Bank Details
            </TabsTrigger>
            <TabsTrigger
              value="emergency"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              Emergency Contacts
            </TabsTrigger>
            <TabsTrigger
              value="education"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              Education
            </TabsTrigger>
            <TabsTrigger
              value="language"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              Languages
            </TabsTrigger>
            <TabsTrigger
              value="computer"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              Computer Skills
            </TabsTrigger>
            <TabsTrigger
              value="references"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              References
            </TabsTrigger>
            <TabsTrigger
              value="employment"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              Prev. Employment
            </TabsTrigger>
          </TabsList>

          {/* ── Bank Details + Health + PCB ── */}
          <TabsContent value="bank" className="space-y-1 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <SectionLabel>Contact Information</SectionLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="contactNumber"
                  className="text-sm font-medium text-slate-700"
                >
                  Contact Number
                </Label>
                <Input
                  id="contactNumber"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="Contact Number"
                  className="text-sm"
                />
              </div>
            </div>

            <SectionLabel>Bank Details</SectionLabel>
            {locked ? (
              <LockedNotice what="Bank details" />
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Bank Name */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Bank Name
                  <Req />
                </Label>
                <Select
                  value={selectedBank?.id ?? ""}
                  onValueChange={(id) => {
                    const b = banks.find((x) => x.id === id);
                    if (b) {
                      setBankName(b.name);
                      setBankCode(b.code ?? "");
                      setSelectedBank(b);
                      setBankBranch("");
                      setBranchCode("");
                      setSwiftCode("");
                      setSelectedBranchId("");
                    }
                  }}
                >
                  <SelectTrigger className="text-sm">
                    <SelectValue placeholder="Select bank…" />
                  </SelectTrigger>
                  <SelectContent>
                    {banks.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Account Number */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="bankAccountNumber"
                  className="text-sm font-medium text-slate-700"
                >
                  Account Number
                  <Req />
                </Label>
                <Input
                  id="bankAccountNumber"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="Account Number"
                  className="text-sm"
                />
              </div>

              {/* Account Holder Name */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="accountHolderName"
                  className="text-sm font-medium text-slate-700"
                >
                  Account Holder Name
                  <Req />
                </Label>
                <Input
                  id="accountHolderName"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="Account Holder Name"
                  className="text-sm"
                />
              </div>

              {/* Bank Code — auto-filled from bank selection */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Bank Code
                  <Req />
                </Label>
                <Input
                  value={bankCode}
                  readOnly
                  placeholder="Auto-filled from bank"
                  className="text-sm bg-slate-50 text-slate-500 cursor-not-allowed"
                />
              </div>

              {/* Branch Name */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Branch
                  <Req />
                </Label>
                <Select
                  value={selectedBranchId}
                  onValueChange={(id) => {
                    const allBranches = banks.flatMap((b) => b.branches ?? []);
                    const br = allBranches.find((x) => x.id === id);
                    if (br) {
                      setSelectedBranchId(br.id);
                      setBankBranch(br.name);
                      setBranchCode(br.code ?? "");
                      setSwiftCode(br.swiftCode ?? "");
                    }
                  }}
                >
                  <SelectTrigger className="text-sm">
                    <SelectValue placeholder="Select branch…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      selectedBank?.branches ??
                      banks.flatMap((b) => b.branches ?? [])
                    ).map((br) => (
                      <SelectItem key={br.id} value={br.id}>
                        {br.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Branch Code — auto-filled from branch selection */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Branch Code
                  <Req />
                </Label>
                <Input
                  value={branchCode}
                  readOnly
                  placeholder="Auto-filled from branch"
                  className="text-sm bg-slate-50 text-slate-500 cursor-not-allowed"
                />
              </div>

              {/* SWIFT Code — auto-filled from branch selection */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  SWIFT Code
                  <Req />
                </Label>
                <Input
                  value={swiftCode}
                  readOnly
                  placeholder="Auto-filled from branch"
                  className="text-sm bg-slate-50 text-slate-500 cursor-not-allowed"
                />
              </div>

              {/* Bank Confirmation Letter — mandatory once any bank field changes */}
              {bankChanged && (
                <div className="space-y-1.5 sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                  <Label
                    htmlFor="bankConfirmationLetter"
                    className="text-sm font-medium text-slate-700"
                  >
                    Bank Confirmation Letter
                    <Req />
                  </Label>
                  <Input
                    key={letterInputKey}
                    id="bankConfirmationLetter"
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => handleLetterChange(e.target.files?.[0])}
                    className="text-sm cursor-pointer bg-white border-slate-200"
                  />
                  <p className="text-xs">
                    {bankLetter ? (
                      <span className="text-emerald-600 font-medium">
                        Selected: {bankLetter.name} (
                        {(bankLetter.size / 1024).toFixed(1)} KB)
                      </span>
                    ) : (
                      <span className="text-red-500">
                        Required when updating bank details · PDF only · max 5MB
                      </span>
                    )}
                  </p>
                </div>
              )}
            </div>
            )}

            <SectionLabel>Health Declaration</SectionLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  [
                    "physicalDisability",
                    "Physical Disability",
                    physicalDisability,
                    setPhysicalDisability,
                  ],
                  [
                    "majorIllnesses",
                    "Major Illnesses",
                    majorIllnesses,
                    setMajorIllnesses,
                  ],
                ] as [string, string, string, (v: string) => void][]
              ).map(([id, label, val, setter]) => (
                <div key={id} className="space-y-1.5">
                  <Label
                    htmlFor={id}
                    className="text-sm font-medium text-slate-700"
                  >
                    {label}
                  </Label>
                  <Input
                    id={id}
                    value={val}
                    onChange={(e) => setter(e.target.value)}
                    placeholder={label}
                    className="text-sm"
                  />
                </div>
              ))}
            </div>

            <SectionLabel>Previous Employment with Port City BPO</SectionLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="pcbDate"
                  className="text-sm font-medium text-slate-700"
                >
                  Date of Appointment
                </Label>
                <Input
                  id="pcbDate"
                  type="date"
                  value={pcbDateOfAppointment}
                  onChange={(e) => setPcbDateOfAppointment(e.target.value)}
                  className="text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="pcbPosition"
                  className="text-sm font-medium text-slate-700"
                >
                  Position
                </Label>
                <Input
                  id="pcbPosition"
                  value={pcbPosition}
                  onChange={(e) => setPcbPosition(e.target.value)}
                  placeholder="Position"
                  className="text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="pcbDivision"
                  className="text-sm font-medium text-slate-700"
                >
                  Division
                </Label>
                <Input
                  id="pcbDivision"
                  value={pcbDivision}
                  onChange={(e) => setPcbDivision(e.target.value)}
                  placeholder="Division"
                  className="text-sm"
                />
              </div>
            </div>
          </TabsContent>

          {/* ── Emergency Contacts ── */}
          <TabsContent value="emergency" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            {locked ? (
              <LockedNotice what="Emergency contacts" />
            ) : (
            <>
            <p className="text-sm text-slate-500">
              Up to 5 emergency contacts.
            </p>
            {emergencyContacts.map((c, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 relative shadow-sm"
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 text-slate-400 hover:text-red-500"
                  onClick={() => removeRow(setEmergencyContacts, i)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <p className="text-xs font-semibold text-slate-500">
                  Contact {i + 1}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      ["emergencyContactName", "Full Name"],
                      ["emergencyRelationship", "Relationship"],
                      ["emergencyAddress", "Address"],
                      ["emergencyEmail", "Email"],
                      ["emergencyOfficeNo", "Office No."],
                      ["emergencyMobileNo", "Mobile No."],
                    ] as [keyof EmergencyContact, string][]
                  ).map(([field, label]) => (
                    <div key={field} className="space-y-1.5">
                      <Label className="text-sm font-medium text-slate-700">
                        {label}
                      </Label>
                      <Input
                        value={c[field]}
                        onChange={(e) =>
                          updateRow(
                            setEmergencyContacts,
                            i,
                            field,
                            e.target.value,
                          )
                        }
                        placeholder={label}
                        className="text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {emergencyContacts.length < 5 && (
              <AddRowButton
                onClick={() =>
                  setEmergencyContacts((p) => [...p, emptyContact()])
                }
                label="Add Contact"
              />
            )}
            </>
            )}
          </TabsContent>

          {/* ── Education ── */}
          <TabsContent value="education" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            {locked ? (
              <LockedNotice what="Education" />
            ) : (
            <>
            <p className="text-sm text-slate-500">
              Up to 10 education entries.
            </p>
            {educations.map((e, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 relative shadow-sm"
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 text-slate-400 hover:text-red-500"
                  onClick={() => removeRow(setEducations, i)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <p className="text-xs font-semibold text-slate-500">
                  Entry {i + 1}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SelectField
                    label={
                      <>
                        Education Type
                        <Req />
                      </>
                    }
                    value={e.educationType}
                    options={EDUCATION_LEVELS}
                    onChange={(v) =>
                      updateRow(setEducations, i, "educationType", v)
                    }
                  />
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">
                      Institution
                      <Req />
                    </Label>
                    <Input
                      value={e.institution}
                      onChange={(ev) =>
                        updateRow(
                          setEducations,
                          i,
                          "institution",
                          ev.target.value,
                        )
                      }
                      placeholder="Institution"
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">
                      Year From
                      <Req />
                    </Label>
                    <Input
                      type="date"
                      value={e.yearFrom}
                      onChange={(ev) =>
                        updateRow(setEducations, i, "yearFrom", ev.target.value)
                      }
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">
                      Year To
                    </Label>
                    <Input
                      type="date"
                      value={e.yearTo}
                      onChange={(ev) =>
                        updateRow(setEducations, i, "yearTo", ev.target.value)
                      }
                      className="text-sm"
                    />
                  </div>
                </div>
              </div>
            ))}
            {educations.length < 10 && (
              <AddRowButton
                onClick={() => setEducations((p) => [...p, emptyEducation()])}
                label="Add Education"
              />
            )}
            </>
            )}
          </TabsContent>

          {/* ── Language Skills ── */}
          <TabsContent value="language" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            {locked ? (
              <LockedNotice what="Language skills" />
            ) : (
            <>
            <p className="text-sm text-slate-500">Up to 10 language skills.</p>
            {languageSkills.map((l, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 relative shadow-sm"
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 text-slate-400 hover:text-red-500"
                  onClick={() => removeRow(setLanguageSkills, i)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <p className="text-xs font-semibold text-slate-500">
                  Language {i + 1}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">
                      Language
                      <Req />
                    </Label>
                    <Input
                      value={l.language}
                      onChange={(e) =>
                        updateRow(
                          setLanguageSkills,
                          i,
                          "language",
                          e.target.value,
                        )
                      }
                      placeholder="e.g. English"
                      className="text-sm"
                    />
                  </div>
                  <SelectField
                    label="Speak"
                    value={l.speak}
                    options={SKILL_LEVELS}
                    onChange={(v) =>
                      updateRow(setLanguageSkills, i, "speak", v)
                    }
                  />
                  <SelectField
                    label="Speak Level"
                    value={l.speakLevel}
                    options={PROFICIENCY_LEVELS}
                    onChange={(v) =>
                      updateRow(setLanguageSkills, i, "speakLevel", v)
                    }
                  />
                  <SelectField
                    label="Read"
                    value={l.read}
                    options={SKILL_LEVELS}
                    onChange={(v) => updateRow(setLanguageSkills, i, "read", v)}
                  />
                  <SelectField
                    label="Read Level"
                    value={l.readLevel}
                    options={PROFICIENCY_LEVELS}
                    onChange={(v) =>
                      updateRow(setLanguageSkills, i, "readLevel", v)
                    }
                  />
                  <SelectField
                    label="Write"
                    value={l.write}
                    options={SKILL_LEVELS}
                    onChange={(v) =>
                      updateRow(setLanguageSkills, i, "write", v)
                    }
                  />
                  <SelectField
                    label="Write Level"
                    value={l.writeLevel}
                    options={PROFICIENCY_LEVELS}
                    onChange={(v) =>
                      updateRow(setLanguageSkills, i, "writeLevel", v)
                    }
                  />
                </div>
              </div>
            ))}
            {languageSkills.length < 10 && (
              <AddRowButton
                onClick={() =>
                  setLanguageSkills((p) => [...p, emptyLanguage()])
                }
                label="Add Language"
              />
            )}
            </>
            )}
          </TabsContent>

          {/* ── Computer Skills ── */}
          <TabsContent value="computer" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            {locked ? (
              <LockedNotice what="Computer skills" />
            ) : (
            <>
            <p className="text-sm text-slate-500">Up to 20 computer skills.</p>
            {computerSkills.map((s, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 relative shadow-sm"
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 text-slate-400 hover:text-red-500"
                  onClick={() => removeRow(setComputerSkills, i)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <p className="text-xs font-semibold text-slate-500">
                  Skill {i + 1}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">
                      Skill Name
                      <Req />
                    </Label>
                    <Input
                      value={s.skillName}
                      onChange={(e) =>
                        updateRow(
                          setComputerSkills,
                          i,
                          "skillName",
                          e.target.value,
                        )
                      }
                      placeholder="e.g. Microsoft Excel"
                      className="text-sm"
                    />
                  </div>
                  <SelectField
                    label={
                      <>
                        Proficiency
                        <Req />
                      </>
                    }
                    value={s.proficiency}
                    options={SKILL_LEVELS}
                    onChange={(v) =>
                      updateRow(setComputerSkills, i, "proficiency", v)
                    }
                  />
                </div>
              </div>
            ))}
            {computerSkills.length < 20 && (
              <AddRowButton
                onClick={() =>
                  setComputerSkills((p) => [...p, emptyComputer()])
                }
                label="Add Skill"
              />
            )}
            </>
            )}
          </TabsContent>

          {/* ── Personal References ── */}
          <TabsContent value="references" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            {locked ? (
              <LockedNotice what="Personal references" />
            ) : (
            <>
            <p className="text-sm text-slate-500">
              Up to 5 personal references.
            </p>
            {personalReferences.map((r, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 relative shadow-sm"
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 text-slate-400 hover:text-red-500"
                  onClick={() => removeRow(setPersonalReferences, i)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <p className="text-xs font-semibold text-slate-500">
                  Reference {i + 1}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      ["name", "Full Name", true],
                      ["designation", "Designation", true],
                      ["contactNo", "Contact No.", true],
                      ["emailAddress", "Email", false],
                    ] as [keyof PersonalReference, string, boolean][]
                  ).map(([field, label, required]) => (
                    <div key={field} className="space-y-1.5">
                      <Label className="text-sm font-medium text-slate-700">
                        {label}
                        {required && <Req />}
                      </Label>
                      <Input
                        value={r[field] as string}
                        onChange={(e) =>
                          updateRow(
                            setPersonalReferences,
                            i,
                            field,
                            e.target.value,
                          )
                        }
                        placeholder={label}
                        className="text-sm"
                      />
                    </div>
                  ))}
                  <div className="flex items-center gap-2 pt-4">
                    <input
                      type="checkbox"
                      id={`former-${i}`}
                      checked={r.isFormerEmployer}
                      onChange={(e) =>
                        updateRow(
                          setPersonalReferences,
                          i,
                          "isFormerEmployer",
                          e.target.checked,
                        )
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <Label
                      htmlFor={`former-${i}`}
                      className="text-sm text-slate-700"
                    >
                      Former employer
                    </Label>
                  </div>
                </div>
              </div>
            ))}
            {personalReferences.length < 5 && (
              <AddRowButton
                onClick={() =>
                  setPersonalReferences((p) => [...p, emptyReference()])
                }
                label="Add Reference"
              />
            )}
            </>
            )}
          </TabsContent>

          {/* ── Previous Employments ── */}
          <TabsContent value="employment" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            {locked ? (
              <LockedNotice what="Previous employment" />
            ) : (
            <>
            <p className="text-sm text-slate-500">
              Up to 10 previous employments.
            </p>
            {previousEmployments.map((e, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 relative shadow-sm"
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 text-slate-400 hover:text-red-500"
                  onClick={() => removeRow(setPreviousEmployments, i)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <p className="text-xs font-semibold text-slate-500">
                  Employment {i + 1}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">
                      Company Name
                      <Req />
                    </Label>
                    <Input
                      value={e.companyName}
                      onChange={(ev) =>
                        updateRow(
                          setPreviousEmployments,
                          i,
                          "companyName",
                          ev.target.value,
                        )
                      }
                      placeholder="Company Name"
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">
                      Employment Period
                      <Req />
                    </Label>
                    <Input
                      value={e.employmentPeriod}
                      onChange={(ev) =>
                        updateRow(
                          setPreviousEmployments,
                          i,
                          "employmentPeriod",
                          ev.target.value,
                        )
                      }
                      placeholder="e.g. Jan 2020 – Dec 2022"
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-sm font-medium text-slate-700">
                      Reason of Leaving
                    </Label>
                    <Input
                      value={e.reasonOfLeaving}
                      onChange={(ev) =>
                        updateRow(
                          setPreviousEmployments,
                          i,
                          "reasonOfLeaving",
                          ev.target.value,
                        )
                      }
                      placeholder="Reason of leaving"
                      className="text-sm"
                    />
                  </div>
                </div>
              </div>
            ))}
            {previousEmployments.length < 10 && (
              <AddRowButton
                onClick={() =>
                  setPreviousEmployments((p) => [...p, emptyEmployment()])
                }
                label="Add Employment"
              />
            )}
            </>
            )}
          </TabsContent>
        </Tabs>

        <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-slate-900 hover:bg-slate-800 text-white"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            {saving ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}