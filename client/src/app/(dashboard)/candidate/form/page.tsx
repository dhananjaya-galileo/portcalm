"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Banknote, Briefcase, GraduationCap, Info, Loader2, Languages, Laptop, Save, Users, UserPlus, Heart, FileText } from "lucide-react";
import toast from "react-hot-toast";
import { getCandidateByEmail, updateCandidateForm } from "@/api/candidates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type EmergencyContact = {
  id?: string;
  emergencyContactName?: string;
  emergencyRelationship?: string;
  emergencyAddress?: string;
  emergencyEmail?: string;
  emergencyOfficeNo?: string;
  emergencyMobileNo?: string;
};

type Education = {
  id?: string;
  educationType?: string;
  institution?: string;
  yearFrom?: string;
  yearTo?: string;
};

type LanguageSkill = {
  id?: string;
  language?: string;
  speak?: string;
  speakLevel?: string;
  read?: string;
  readLevel?: string;
  write?: string;
  writeLevel?: string;
};

type ComputerSkill = {
  id?: string;
  skillName?: string;
  proficiency?: string;
};

type PersonalReference = {
  id?: string;
  name?: string;
  designation?: string;
  contactNo?: string;
  emailAddress?: string;
  isFormerEmployer?: boolean;
};

type PreviousEmployment = {
  id?: string;
  companyName?: string;
  employmentPeriod?: string;
  reasonOfLeaving?: string;
};

type CandidateData = {
  id?: string;
  offerStatus?: string;
  isExpat?: boolean;
  generalContractIssued?: boolean;
  generalContractApproved?: boolean;
  bankName?: string;
  bankAccountNumber?: string;
  accountHolderName?: string;
  bankBranch?: string;
  bankCode?: string;
  branchCode?: string;
  swiftCode?: string;
  emergencyContacts?: EmergencyContact[];
  educations?: Education[];
  languageSkills?: LanguageSkill[];
  computerSkills?: ComputerSkill[];
  personalReferences?: PersonalReference[];
  previousEmployments?: PreviousEmployment[];
  physicalDisability?: string;
  majorIllnesses?: string;
  [key: string]: unknown;
};

const EDUCATION_LEVELS = [
  { value: "PRIMARY", label: "Primary" },
  { value: "SECONDARY", label: "Secondary" },
  { value: "ADVANCED_LEVEL", label: "Advanced Level" },
  { value: "ADVANCE_LEVEL", label: "Advance Level" },
  { value: "HIGHER_EDUCATION", label: "Higher Education" },
  { value: "HIGHER", label: "Higher" },
  { value: "PROFESSIONAL", label: "Professional" },
] as const;

const SKILL_LEVELS = [
  { value: "VERY_GOOD", label: "Very Good" },
  { value: "GOOD", label: "Good" },
  { value: "FAIR", label: "Fair" },
] as const;

const PROFICIENCY_LEVELS = [
  { value: "EXCELLENT", label: "Excellent" },
  { value: "GOOD", label: "Good" },
  { value: "FAIR", label: "Fair" },
  { value: "POOR", label: "Poor" },
  { value: "NONE", label: "None" },
] as const;

export default function CandidateFormPage() {
  const [candidate, setCandidate] = useState<CandidateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isExpat, setIsExpat] = useState(false);
  const [generalContractIssued, setGeneralContractIssued] = useState(false);

  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [swiftCode, setSwiftCode] = useState("");
  const [emergencyContacts, setEmergencyContacts] = useState<
    EmergencyContact[]
  >([]);
  const [educations, setEducations] = useState<Education[]>([]);
  const [languageSkills, setLanguageSkills] = useState<LanguageSkill[]>([]);
  const [computerSkills, setComputerSkills] = useState<ComputerSkill[]>([]);
  const [personalReferences, setPersonalReferences] = useState<
    PersonalReference[]
  >([]);
  const [previousEmployments, setPreviousEmployments] = useState<
    PreviousEmployment[]
  >([]);
  const [physicalDisability, setPhysicalDisability] = useState("");
  const [majorIllnesses, setMajorIllnesses] = useState("");

  const fetchCandidate = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCandidateByEmail();
      if (res?.success && res?.data) {
        const c = res.data as CandidateData;
        setCandidate(c);
        setIsExpat(!!c.isExpat);
        setGeneralContractIssued(!!c.generalContractIssued);
        setBankName(c.bankName ?? "");
        setBankAccountNumber(c.bankAccountNumber ?? "");
        setAccountHolderName(c.accountHolderName ?? "");
        setBankBranch(c.bankBranch ?? "");
        setBankCode(c.bankCode ?? "");
        setBranchCode(c.branchCode ?? "");
        setSwiftCode(c.swiftCode ?? "");
        setEmergencyContacts(
          Array.isArray(c.emergencyContacts) && c.emergencyContacts.length > 0
            ? c.emergencyContacts.map((ec) => ({
                id: (ec as EmergencyContact & { id?: string }).id,
                emergencyContactName: ec.emergencyContactName ?? "",
                emergencyRelationship: ec.emergencyRelationship ?? "",
                emergencyAddress: ec.emergencyAddress ?? "",
                emergencyEmail: ec.emergencyEmail ?? "",
                emergencyOfficeNo: ec.emergencyOfficeNo ?? "",
                emergencyMobileNo: ec.emergencyMobileNo ?? "",
              }))
            : [
                {
                  emergencyContactName: "",
                  emergencyRelationship: "",
                  emergencyAddress: "",
                  emergencyEmail: "",
                  emergencyOfficeNo: "",
                  emergencyMobileNo: "",
                },
              ],
        );
        const toDateStr = (d: string | Date | undefined) =>
          d ? new Date(d).toISOString().slice(0, 10) : "";
        setEducations(
          Array.isArray(c.educations) && c.educations.length > 0
            ? c.educations.map((e) => ({
                id: (e as Education & { id?: string }).id,
                educationType: e.educationType ?? "",
                institution: e.institution ?? "",
                yearFrom: toDateStr(
                  (e as { yearFrom?: string | Date }).yearFrom,
                ),
                yearTo: toDateStr((e as { yearTo?: string | Date }).yearTo),
              }))
            : [
                {
                  educationType: "",
                  institution: "",
                  yearFrom: "",
                  yearTo: "",
                },
              ],
        );
        setLanguageSkills(
          Array.isArray(c.languageSkills) && c.languageSkills.length > 0
            ? c.languageSkills.map((s) => ({
                id: (s as LanguageSkill & { id?: string }).id,
                language: s.language ?? "",
                speak: s.speak ?? "",
                speakLevel: s.speakLevel ?? "",
                read: s.read ?? "",
                readLevel: s.readLevel ?? "",
                write: s.write ?? "",
                writeLevel: s.writeLevel ?? "",
              }))
            : [
                {
                  language: "",
                  speak: "",
                  speakLevel: "",
                  read: "",
                  readLevel: "",
                  write: "",
                  writeLevel: "",
                },
              ],
        );
        setComputerSkills(
          Array.isArray(c.computerSkills) && c.computerSkills.length > 0
            ? c.computerSkills.map((s) => ({
                id: (s as ComputerSkill & { id?: string }).id,
                skillName: s.skillName ?? "",
                proficiency: s.proficiency ?? "GOOD",
              }))
            : [{ skillName: "", proficiency: "GOOD" }],
        );
        setPersonalReferences(
          Array.isArray(c.personalReferences) && c.personalReferences.length > 0
            ? c.personalReferences.map((pr) => ({
                id: (pr as PersonalReference & { id?: string }).id,
                name: pr.name ?? "",
                designation: pr.designation ?? "",
                contactNo: pr.contactNo ?? "",
                emailAddress: pr.emailAddress ?? "",
                isFormerEmployer: pr.isFormerEmployer ?? false,
              }))
            : [
                {
                  name: "",
                  designation: "",
                  contactNo: "",
                  emailAddress: "",
                  isFormerEmployer: false,
                },
              ],
        );
        setPreviousEmployments(
          Array.isArray(c.previousEmployments) &&
          c.previousEmployments.length > 0
            ? c.previousEmployments.map((pe) => ({
                id: (pe as PreviousEmployment & { id?: string }).id,
                companyName: pe.companyName ?? "",
                employmentPeriod: pe.employmentPeriod ?? "",
                reasonOfLeaving: pe.reasonOfLeaving ?? "",
              }))
            : [
                {
                  companyName: "",
                  employmentPeriod: "",
                  reasonOfLeaving: "",
                },
              ],
        );
        setPhysicalDisability(c.physicalDisability ?? "");
        setMajorIllnesses(c.majorIllnesses ?? "");
      } else {
        setCandidate(null);
      }
    } catch {
      toast.error("Failed to load your profile");
      setCandidate(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCandidate();
  }, [fetchCandidate]);

  const addEmergencyContact = () => {
    if (emergencyContacts.length >= 5) return;
    setEmergencyContacts((prev) => [
      ...prev,
      {
        emergencyContactName: "",
        emergencyRelationship: "",
        emergencyAddress: "",
        emergencyEmail: "",
        emergencyOfficeNo: "",
        emergencyMobileNo: "",
      },
    ]);
  };

  const removeEmergencyContact = (index: number) => {
    setEmergencyContacts((prev) => prev.filter((_, i) => i !== index));
  };

  const updateEmergencyContact = (
    index: number,
    field: keyof EmergencyContact,
    value: string,
  ) => {
    setEmergencyContacts((prev) =>
      prev.map((ec, i) => (i === index ? { ...ec, [field]: value } : ec)),
    );
  };

  const addEducation = () => {
    if (educations.length >= 10) return;
    setEducations((prev) => [
      ...prev,
      { educationType: "", institution: "", yearFrom: "", yearTo: "" },
    ]);
  };
  const removeEducation = (i: number) =>
    setEducations((prev) => prev.filter((_, idx) => idx !== i));
  const updateEducation = (i: number, field: keyof Education, value: string) =>
    setEducations((prev) =>
      prev.map((e, idx) => (idx === i ? { ...e, [field]: value } : e)),
    );

  const addLanguageSkill = () => {
    if (languageSkills.length >= 10) return;
    setLanguageSkills((prev) => [
      ...prev,
      {
        language: "",
        speak: "",
        speakLevel: "",
        read: "",
        readLevel: "",
        write: "",
        writeLevel: "",
      },
    ]);
  };
  const removeLanguageSkill = (i: number) =>
    setLanguageSkills((prev) => prev.filter((_, idx) => idx !== i));
  const updateLanguageSkill = (
    i: number,
    field: keyof LanguageSkill,
    value: string,
  ) =>
    setLanguageSkills((prev) =>
      prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)),
    );

  const addComputerSkill = () => {
    if (computerSkills.length >= 20) return;
    setComputerSkills((prev) => [
      ...prev,
      { skillName: "", proficiency: "GOOD" },
    ]);
  };
  const removeComputerSkill = (i: number) =>
    setComputerSkills((prev) => prev.filter((_, idx) => idx !== i));
  const updateComputerSkill = (
    i: number,
    field: keyof ComputerSkill,
    value: string,
  ) =>
    setComputerSkills((prev) =>
      prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)),
    );

  const addPersonalReference = () => {
    if (personalReferences.length >= 5) return;
    setPersonalReferences((prev) => [
      ...prev,
      { name: "", designation: "", contactNo: "", emailAddress: "", isFormerEmployer: false },
    ]);
  };
  const removePersonalReference = (i: number) =>
    setPersonalReferences((prev) => prev.filter((_, idx) => idx !== i));
  const updatePersonalReference = (
    i: number,
    field: keyof PersonalReference,
    value: string | boolean,
  ) =>
    setPersonalReferences((prev) =>
      prev.map((pr, idx) => (idx === i ? { ...pr, [field]: value } : pr)),
    );

  const addPreviousEmployment = () => {
    if (previousEmployments.length >= 10) return;
    setPreviousEmployments((prev) => [
      ...prev,
      { companyName: "", employmentPeriod: "", reasonOfLeaving: "" },
    ]);
  };
  const removePreviousEmployment = (i: number) =>
    setPreviousEmployments((prev) => prev.filter((_, idx) => idx !== i));
  const updatePreviousEmployment = (
    i: number,
    field: keyof PreviousEmployment,
    value: string,
  ) =>
    setPreviousEmployments((prev) =>
      prev.map((pe, idx) => (idx === i ? { ...pe, [field]: value } : pe)),
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        bankName: bankName || undefined,
        bankAccountNumber: bankAccountNumber || undefined,
        accountHolderName: accountHolderName || undefined,
        bankBranch: bankBranch || undefined,
        bankCode: bankCode || undefined,
        branchCode: branchCode || undefined,
        swiftCode: swiftCode || undefined,
      };

      const validContacts = emergencyContacts
        .filter(
          (ec) =>
            ec.emergencyContactName?.trim() || ec.emergencyMobileNo?.trim(),
        )
        .map(
          ({
            emergencyContactName,
            emergencyRelationship,
            emergencyAddress,
            emergencyEmail,
            emergencyOfficeNo,
            emergencyMobileNo,
          }) => ({
            emergencyContactName: emergencyContactName?.trim() || undefined,
            emergencyRelationship: emergencyRelationship?.trim() || undefined,
            emergencyAddress: emergencyAddress?.trim() || undefined,
            emergencyEmail: emergencyEmail?.trim() || undefined,
            emergencyOfficeNo: emergencyOfficeNo?.trim() || undefined,
            emergencyMobileNo: emergencyMobileNo?.trim() || undefined,
          }),
        );

      payload.emergencyContacts = validContacts;

      const validEducations = educations
        .filter((e) => e.institution?.trim() && e.educationType && e.yearFrom)
        .map((e) => ({
          educationType: e.educationType,
          institution: e.institution!.trim(),
          yearFrom: e.yearFrom!,
          yearTo: e.yearTo?.trim() || undefined,
        }));
      payload.educations = validEducations;

      const validLangSkills = languageSkills
        .filter((s) => s.language?.trim())
        .map((s) => ({
          language: s.language!.trim(),
          speak: s.speak || undefined,
          speakLevel: s.speakLevel || undefined,
          read: s.read || undefined,
          readLevel: s.readLevel || undefined,
          write: s.write || undefined,
          writeLevel: s.writeLevel || undefined,
        }));
      payload.languageSkills = validLangSkills;

      const validCompSkills = computerSkills
        .filter((s) => s.skillName?.trim())
        .map((s) => ({
          skillName: s.skillName!.trim(),
          proficiency: (s.proficiency || "GOOD") as
            | "VERY_GOOD"
            | "GOOD"
            | "FAIR",
        }));
      payload.computerSkills = validCompSkills;

      const validPersonalReferences = personalReferences
        .filter((pr) => pr.name?.trim() || pr.designation?.trim())
        .map((pr) => ({
          name: pr.name?.trim() || undefined,
          designation: pr.designation?.trim() || undefined,
          contactNo: pr.contactNo?.trim() || undefined,
          emailAddress: pr.emailAddress?.trim() || undefined,
          isFormerEmployer: pr.isFormerEmployer ?? false,
        }));
      payload.personalReferences = validPersonalReferences;

      const validPreviousEmployments = previousEmployments
        .filter((pe) => pe.companyName?.trim() || pe.employmentPeriod?.trim())
        .map((pe) => ({
          companyName: pe.companyName?.trim() || undefined,
          employmentPeriod: pe.employmentPeriod?.trim() || undefined,
          reasonOfLeaving: pe.reasonOfLeaving?.trim() || undefined,
        }));
      payload.previousEmployments = validPreviousEmployments;

      payload.physicalDisability = physicalDisability || undefined;
      payload.majorIllnesses = majorIllnesses || undefined;

      const res = await updateCandidateForm(payload);
      if (res?.success) {
        toast.success("Profile form updated successfully");
        fetchCandidate();
      } else {
        toast.error((res as { message?: string })?.message ?? "Update failed");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-50 p-6">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
          </div>
          <p className="text-slate-600">Loading your details…</p>
        </div>
      </div>
    );
  }

  if (!candidate || candidate.offerStatus !== "ACCEPTED") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-50 p-6">
        <div className="max-w-md text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100">
            <FileText className="h-8 w-8 text-amber-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">Offer not accepted</h2>
          <p className="text-slate-600">
            Please accept your offer letter first. You can update your profile details after
            acceptance.
          </p>
          <Button asChild className="rounded-xl">
            <Link href="/candidate/offers">View offer letter</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (isExpat && !generalContractIssued) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-50 p-6">
        <div className="max-w-lg text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100">
            <Info className="h-8 w-8 text-indigo-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">Contract pending</h2>
          <p className="text-slate-600">
            Your bank details, emergency contacts, education, language &amp; computer skills,
            personal references, and previous employment details will be available to fill in
            once your General Employment Contract has been issued.
          </p>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/candidate/profile">Back to profile</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 p-6 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <Button variant="ghost" size="sm" asChild>
          <Link
            href="/candidate/profile"
            className="mb-6 inline-flex items-center gap-2 text-slate-600 hover:text-indigo-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to profile
          </Link>
        </Button>
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Update profile</h1>
          <p className="mt-2 text-slate-600">
            Update your bank details, education, skills, and emergency contacts. Changes appear in your profile.
          </p>
        </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Banknote className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Bank details</h2>
                <p className="text-sm text-slate-500">Your bank account information for payroll</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="bankName">Bank name</Label>
                <Input
                  id="bankName"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. Commercial Bank"
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="accountHolderName">Account holder name</Label>
                <Input
                  id="accountHolderName"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="Full name on account"
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bankAccountNumber">Account number</Label>
                <Input
                  id="bankAccountNumber"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="Account number"
                  maxLength={50}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bankBranch">Branch</Label>
                <Input
                  id="bankBranch"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  placeholder="Branch name"
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bankCode">Bank code</Label>
                <Input
                  id="bankCode"
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  placeholder="Bank code"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branchCode">Branch code</Label>
                <Input
                  id="branchCode"
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  placeholder="Branch code"
                  maxLength={20}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="swiftCode">SWIFT code</Label>
                <Input
                  id="swiftCode"
                  value={swiftCode}
                  onChange={(e) => setSwiftCode(e.target.value)}
                  placeholder="SWIFT/BIC code"
                  maxLength={20}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Emergency contacts</h2>
                  <p className="text-sm text-slate-500">Up to 5 emergency contacts</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addEmergencyContact}
                disabled={emergencyContacts.length >= 5}
                className="rounded-xl border-indigo-200 bg-indigo-600 text-white hover:bg-indigo-700"
              >
                Add contact
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-6 p-6">
            {emergencyContacts.map((ec, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">
                    Contact {index + 1}
                  </span>
                  {emergencyContacts.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:text-red-700"
                      onClick={() => removeEmergencyContact(index)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Name</Label>
                    <Input
                      value={ec.emergencyContactName ?? ""}
                      onChange={(e) =>
                        updateEmergencyContact(
                          index,
                          "emergencyContactName",
                          e.target.value,
                        )
                      }
                      placeholder="Full name"
                      maxLength={100}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Relationship</Label>
                    <Input
                      value={ec.emergencyRelationship ?? ""}
                      onChange={(e) =>
                        updateEmergencyContact(
                          index,
                          "emergencyRelationship",
                          e.target.value,
                        )
                      }
                      placeholder="e.g. Spouse, Parent"
                      maxLength={50}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Address</Label>
                    <Input
                      value={ec.emergencyAddress ?? ""}
                      onChange={(e) =>
                        updateEmergencyContact(
                          index,
                          "emergencyAddress",
                          e.target.value,
                        )
                      }
                      placeholder="Full address"
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={ec.emergencyEmail ?? ""}
                      onChange={(e) =>
                        updateEmergencyContact(
                          index,
                          "emergencyEmail",
                          e.target.value,
                        )
                      }
                      placeholder="email@example.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Mobile</Label>
                    <Input
                      value={ec.emergencyMobileNo ?? ""}
                      onChange={(e) =>
                        updateEmergencyContact(
                          index,
                          "emergencyMobileNo",
                          e.target.value,
                        )
                      }
                      placeholder="Phone number"
                      maxLength={20}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Office number</Label>
                    <Input
                      value={ec.emergencyOfficeNo ?? ""}
                      onChange={(e) =>
                        updateEmergencyContact(
                          index,
                          "emergencyOfficeNo",
                          e.target.value,
                        )
                      }
                      placeholder="Office phone"
                      maxLength={20}
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Education</h2>
                  <p className="text-sm text-slate-500">Up to 10 education qualifications</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addEducation}
                disabled={educations.length >= 10}
                className="rounded-xl border-indigo-200 text-indigo-600 hover:bg-indigo-50"
              >
                Add education
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {educations.map((ed, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">
                    Entry {idx + 1}
                  </span>
                  {educations.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-600"
                      onClick={() => removeEducation(idx)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Level</Label>
                    <Select
                      value={ed.educationType || ""}
                      onValueChange={(v) =>
                        updateEducation(idx, "educationType", v)
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select level" />
                      </SelectTrigger>
                      <SelectContent>
                        {EDUCATION_LEVELS.map((l) => (
                          <SelectItem key={l.value} value={l.value}>
                            {l.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Institution</Label>
                    <Input
                      value={ed.institution ?? ""}
                      onChange={(e) =>
                        updateEducation(idx, "institution", e.target.value)
                      }
                      placeholder="School or university name"
                      maxLength={100}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Year from</Label>
                    <Input
                      type="date"
                      value={ed.yearFrom ?? ""}
                      onChange={(e) =>
                        updateEducation(idx, "yearFrom", e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Year to (optional)</Label>
                    <Input
                      type="date"
                      value={ed.yearTo ?? ""}
                      onChange={(e) =>
                        updateEducation(idx, "yearTo", e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Languages className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Language skills</h2>
                  <p className="text-sm text-slate-500">Up to 10 languages</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addLanguageSkill}
                disabled={languageSkills.length >= 10}
                className="rounded-xl border-indigo-200 text-indigo-600 hover:bg-indigo-50"
              >
                Add language
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {languageSkills.map((ls, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">
                    Language {idx + 1}
                  </span>
                  {languageSkills.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-600"
                      onClick={() => removeLanguageSkill(idx)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label>Language</Label>
                    <Input
                      value={ls.language ?? ""}
                      onChange={(e) =>
                        updateLanguageSkill(idx, "language", e.target.value)
                      }
                      placeholder="e.g. English, Sinhala"
                      maxLength={50}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Speak</Label>
                    <Select
                      value={ls.speak || ""}
                      onValueChange={(v) =>
                        updateLanguageSkill(idx, "speak", v)
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Level" />
                      </SelectTrigger>
                      <SelectContent>
                        {SKILL_LEVELS.map((l) => (
                          <SelectItem key={l.value} value={l.value}>
                            {l.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Read</Label>
                    <Select
                      value={ls.read || ""}
                      onValueChange={(v) => updateLanguageSkill(idx, "read", v)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Level" />
                      </SelectTrigger>
                      <SelectContent>
                        {SKILL_LEVELS.map((l) => (
                          <SelectItem key={l.value} value={l.value}>
                            {l.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Write</Label>
                    <Select
                      value={ls.write || ""}
                      onValueChange={(v) =>
                        updateLanguageSkill(idx, "write", v)
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Level" />
                      </SelectTrigger>
                      <SelectContent>
                        {SKILL_LEVELS.map((l) => (
                          <SelectItem key={l.value} value={l.value}>
                            {l.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Laptop className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Computer skills</h2>
                  <p className="text-sm text-slate-500">Up to 20 skills</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addComputerSkill}
                disabled={computerSkills.length >= 20}
                className="rounded-xl border-indigo-200 text-indigo-600 hover:bg-indigo-50"
              >
                Add skill
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {computerSkills.map((cs, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-5 sm:flex-row sm:items-end"
              >
                <div className="flex-1 space-y-2">
                  <Label>Skill name</Label>
                  <Input
                    value={cs.skillName ?? ""}
                    onChange={(e) =>
                      updateComputerSkill(idx, "skillName", e.target.value)
                    }
                    placeholder="e.g. Microsoft Excel, Java"
                    maxLength={100}
                  />
                </div>
                <div className="sm:w-40 space-y-2">
                  <Label>Proficiency</Label>
                  <Select
                    value={cs.proficiency || "GOOD"}
                    onValueChange={(v) =>
                      updateComputerSkill(idx, "proficiency", v)
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SKILL_LEVELS.map((l) => (
                        <SelectItem key={l.value} value={l.value}>
                          {l.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {computerSkills.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-600 shrink-0"
                    onClick={() => removeComputerSkill(idx)}
                  >
                    Remove
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Personal references</h2>
                  <p className="text-sm text-slate-500">Up to 5 references</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addPersonalReference}
                disabled={personalReferences.length >= 5}
                className="rounded-xl border-indigo-200 text-indigo-600 hover:bg-indigo-50"
              >
                Add reference
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {personalReferences.map((pr, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">
                    Reference {idx + 1}
                  </span>
                  {personalReferences.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-600"
                      onClick={() => removePersonalReference(idx)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Name</Label>
                    <Input
                      value={pr.name ?? ""}
                      onChange={(e) =>
                        updatePersonalReference(idx, "name", e.target.value)
                      }
                      placeholder="Full name"
                      maxLength={100}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Designation</Label>
                    <Input
                      value={pr.designation ?? ""}
                      onChange={(e) =>
                        updatePersonalReference(idx, "designation", e.target.value)
                      }
                      placeholder="e.g. Manager, Supervisor"
                      maxLength={100}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Contact number</Label>
                    <Input
                      value={pr.contactNo ?? ""}
                      onChange={(e) =>
                        updatePersonalReference(idx, "contactNo", e.target.value)
                      }
                      placeholder="Phone number"
                      maxLength={20}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={pr.emailAddress ?? ""}
                      onChange={(e) =>
                        updatePersonalReference(idx, "emailAddress", e.target.value)
                      }
                      placeholder="email@example.com"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={pr.isFormerEmployer ?? false}
                        onChange={(e) =>
                          updatePersonalReference(idx, "isFormerEmployer", e.target.checked)
                        }
                        className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-sm text-gray-700">Former employer</span>
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Briefcase className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Previous employments</h2>
                  <p className="text-sm text-slate-500">Up to 10 previous employments</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addPreviousEmployment}
                disabled={previousEmployments.length >= 10}
                className="rounded-xl border-indigo-200 text-indigo-600 hover:bg-indigo-50"
              >
                Add employment
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {previousEmployments.map((pe, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">
                    Employment {idx + 1}
                  </span>
                  {previousEmployments.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-600"
                      onClick={() => removePreviousEmployment(idx)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Company name</Label>
                    <Input
                      value={pe.companyName ?? ""}
                      onChange={(e) =>
                        updatePreviousEmployment(idx, "companyName", e.target.value)
                      }
                      placeholder="Company name"
                      maxLength={100}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Employment period</Label>
                    <Input
                      value={pe.employmentPeriod ?? ""}
                      onChange={(e) =>
                        updatePreviousEmployment(idx, "employmentPeriod", e.target.value)
                      }
                      placeholder="e.g. 2020 - 2023"
                      maxLength={50}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Reason for leaving</Label>
                    <Input
                      value={pe.reasonOfLeaving ?? ""}
                      onChange={(e) =>
                        updatePreviousEmployment(idx, "reasonOfLeaving", e.target.value)
                      }
                      placeholder="Reason for leaving"
                      maxLength={200}
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-0 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
          <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/80 to-white px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Heart className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Health information</h2>
                <p className="text-sm text-slate-500">Declare any health conditions</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            <div className="space-y-2">
              <Label htmlFor="physicalDisability">Physical disability</Label>
              <Input
                id="physicalDisability"
                value={physicalDisability}
                onChange={(e) => setPhysicalDisability(e.target.value)}
                placeholder="Describe any physical disability (if none, leave blank)"
                maxLength={200}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="majorIllnesses">Major illnesses</Label>
              <Input
                id="majorIllnesses"
                value={majorIllnesses}
                onChange={(e) => setMajorIllnesses(e.target.value)}
                placeholder="Describe any major illnesses (if none, leave blank)"
                maxLength={200}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" asChild className="rounded-xl">
            <Link href="/candidate/profile">Cancel</Link>
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="gap-2 rounded-xl bg-indigo-600 px-6 hover:bg-indigo-700"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save changes
          </Button>
        </div>
      </form>
      </div>
    </div>
  );
}
