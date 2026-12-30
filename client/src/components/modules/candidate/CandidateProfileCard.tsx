"use client";

import Link from "next/link";
import { formatAddress } from "@/utils/address";
import {
  Banknote,
  Briefcase,
  Calendar,
  GraduationCap,
  Home,
  Languages,
  Laptop,
  Mail,
  Phone,
  Pencil,
  Shield,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type EmergencyContact = {
  emergencyContactName?: string;
  emergencyRelationship?: string;
  emergencyAddress?: string;
  emergencyEmail?: string;
  emergencyOfficeNo?: string;
  emergencyMobileNo?: string;
};

type Education = {
  educationType?: string;
  institution?: string;
  yearFrom?: string;
  yearTo?: string;
};

type LanguageSkill = {
  language?: string;
  speak?: string;
  read?: string;
  write?: string;
};

type ComputerSkill = {
  skillName?: string;
  proficiency?: string;
};

type CandidateProfileCardProps =
  | { user: any; candidate?: null; showEditButton?: boolean }
  | { user?: null; candidate: any; showEditButton?: boolean };

function InfoItem({
  icon: Icon,
  label,
  value,
  className = "",
  showWhenEmpty = false,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string | null;
  className?: string;
  showWhenEmpty?: boolean;
}) {
  const display = value?.trim() || (showWhenEmpty ? "—" : null);
  if (display === null) return null;
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-xl bg-white/80 p-4 backdrop-blur-sm transition-all duration-200",
        "border border-slate-200/80 hover:border-indigo-200/60 hover:shadow-md hover:shadow-indigo-500/5",
        className,
      )}
    >
      <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
        {Icon && <Icon className="h-4 w-4 text-indigo-500/70" />}
        {label}
      </p>
      <p className="mt-1.5 text-sm font-semibold text-slate-800">{display}</p>
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  title,
  className = "",
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-center gap-3", className)}>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-lg shadow-indigo-500/25">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-base font-bold tracking-tight text-slate-800">
        {title}
      </h3>
    </div>
  );
}

export default function CandidateProfileCard({
  user,
  candidate,
  showEditButton = false,
}: CandidateProfileCardProps) {
  const hasCandidate = candidate && (candidate.fullName ?? candidate.email);

  if (hasCandidate) {
    const c = candidate as {
      fullName?: string;
      nameWithInitials?: string;
      email?: string;
      contactNumber?: string;
      employeeId?: string;
      employeeNo?: string;
      positionAppliedFor?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      nationality?: string;
      employmentType?: string;
      commencementDate?: string;
      permanentAddress?: string;
      designation?: { id: string; title: string };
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
      educations?: {
        educationType?: string;
        institution?: string;
        yearFrom?: string;
        yearTo?: string;
      }[];
      languageSkills?: {
        language?: string;
        speak?: string;
        read?: string;
        write?: string;
      }[];
      computerSkills?: { skillName?: string; proficiency?: string }[];
    };
    const formatDate = (d: string | undefined) =>
      d
        ? new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" })
        : "—";
    const initial = (c.fullName ?? c.nameWithInitials ?? "?")[0].toUpperCase();

    const hasBankDetails =
      c.bankName ||
      c.bankAccountNumber ||
      c.accountHolderName ||
      c.bankBranch ||
      c.swiftCode;
    const hasEmergencyContacts =
      Array.isArray(c.emergencyContacts) &&
      c.emergencyContacts.some(
        (ec) => ec.emergencyContactName?.trim() || ec.emergencyMobileNo?.trim(),
      );
    const hasEducations =
      Array.isArray(c.educations) && c.educations.length > 0;
    const hasLanguageSkills =
      Array.isArray(c.languageSkills) && c.languageSkills.length > 0;
    const hasComputerSkills =
      Array.isArray(c.computerSkills) && c.computerSkills.length > 0;
    // For expat candidates, gated sections are only shown after the General Contract is issued
    const contractUnlocked = !c.isExpat || !!c.generalContractIssued;
    const eduLabels: Record<string, string> = {
      PRIMARY: "Primary",
      SECONDARY: "Secondary",
      ADVANCED_LEVEL: "Advanced Level",
      ADVANCE_LEVEL: "Advance Level",
      HIGHER_EDUCATION: "Higher Education",
      HIGHER: "Higher",
      PROFESSIONAL: "Professional",
    };

    return (
      <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
        {/* Hero header */}
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-600 px-6 py-8">
          <div className="absolute -right-20 -top-20 h-60 w-60 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 h-60 w-60 rounded-full bg-violet-400/20 blur-3xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm text-2xl font-bold text-white shadow-lg">
                {initial}
              </div>
              <div>
                <h2 className="text-xl font-bold text-white drop-shadow-sm">
                  {c.fullName ?? c.nameWithInitials ?? "—"}
                </h2>
                <p className="mt-0.5 text-sm text-indigo-100">
                  Profile Information
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
                <Shield className="h-3.5 w-3.5" />
                Candidate
              </span>
              {showEditButton && contractUnlocked && (
                <Button
                  asChild
                  size="sm"
                  className="gap-2 rounded-xl bg-white font-semibold text-indigo-600 shadow-lg shadow-indigo-900/20 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Link href="/candidate/form">
                    <Pencil className="h-4 w-4" />
                    Edit profile
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-8 p-6 sm:p-8">
          {/* Basic info */}
          <section>
            <SectionHeader icon={User} title="Basic information" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <InfoItem
                icon={Mail}
                label="Email"
                value={c.email}
                showWhenEmpty
              />
              <InfoItem
                icon={Phone}
                label="Contact"
                value={c.contactNumber}
                showWhenEmpty
              />
              <InfoItem
                label="Employee No"
                value={c.employeeNo}
                showWhenEmpty
              />
              <InfoItem
                icon={Briefcase}
                label="Position"
                value={c.designation?.title ?? c.positionAppliedFor}
                showWhenEmpty
              />
              <InfoItem
                label="Division"
                value={[c.divisionCode, c.subdivisionCode]
                  .filter(Boolean)
                  .join(" / ")}
                showWhenEmpty
              />
              <InfoItem
                label="Nationality"
                value={c.nationality}
                showWhenEmpty
              />
              <InfoItem
                label="Employment type"
                value={c.employmentType}
                showWhenEmpty
              />
              <InfoItem
                icon={Calendar}
                label="Commencement"
                value={formatDate(c.commencementDate)}
                showWhenEmpty
              />
              <InfoItem
                icon={Home}
                label="Address"
                value={formatAddress(c.permanentAddress)}
                className="sm:col-span-2 lg:col-span-3"
                showWhenEmpty
              />
            </div>
          </section>

          {/* Expat contract-pending notice */}
          {c.isExpat && !c.generalContractIssued && showEditButton && (
            <section>
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 p-5">
                <p className="text-sm font-medium text-amber-800">
                  Your bank details, emergency contacts, education, skills, personal
                  references, and previous employment details will be available once your
                  General Employment Contract has been issued.
                </p>
              </div>
            </section>
          )}

          {/* Bank details — gated for expats until contract issued */}
          {(hasBankDetails || showEditButton) && contractUnlocked && (
            <section>
              <SectionHeader icon={Banknote} title="Bank details" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <InfoItem label="Bank name" value={c.bankName} />
                <InfoItem label="Account holder" value={c.accountHolderName} />
                <InfoItem label="Account number" value={c.bankAccountNumber} />
                <InfoItem label="Branch" value={c.bankBranch} />
                <InfoItem label="Bank code" value={c.bankCode} />
                <InfoItem label="Branch code" value={c.branchCode} />
                <InfoItem
                  label="SWIFT code"
                  value={c.swiftCode}
                  className="sm:col-span-2 lg:col-span-1"
                />
              </div>
              {!hasBankDetails && showEditButton && (
                <p className="mt-3 text-sm text-slate-500">
                  Add your bank details using the edit form above.
                </p>
              )}
            </section>
          )}

          {/* Emergency contacts — gated for expats until contract issued */}
          {(hasEmergencyContacts || showEditButton) && contractUnlocked && (
            <section>
              <SectionHeader icon={Users} title="Emergency contacts" />
              {hasEmergencyContacts ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {c.emergencyContacts!.map((ec, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-5"
                    >
                      <p className="font-semibold text-slate-800">
                        {ec.emergencyContactName ?? "—"}
                        {ec.emergencyRelationship && (
                          <span className="ml-2 font-normal text-slate-500">
                            · {ec.emergencyRelationship}
                          </span>
                        )}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                        {ec.emergencyMobileNo && (
                          <span>{ec.emergencyMobileNo}</span>
                        )}
                        {ec.emergencyEmail && <span>{ec.emergencyEmail}</span>}
                        {ec.emergencyAddress && (
                          <span className="mt-1 block w-full">
                            {ec.emergencyAddress}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Add emergency contacts using the edit form above.
                </p>
              )}
            </section>
          )}

          {/* Education — gated for expats until contract issued */}
          {(hasEducations || showEditButton) && contractUnlocked && (
            <section>
              <SectionHeader icon={GraduationCap} title="Education" />
              {hasEducations ? (
                <div className="space-y-4">
                  {c.educations!.map((ed, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-1 rounded-xl border border-slate-200/80 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">
                          {eduLabels[ed.educationType ?? ""] ??
                            ed.educationType}{" "}
                          · {ed.institution ?? "—"}
                        </p>
                        <p className="text-sm text-slate-500">
                          {ed.yearFrom
                            ? new Date(ed.yearFrom).getFullYear()
                            : ""}
                          {ed.yearTo
                            ? ` – ${new Date(ed.yearTo).getFullYear()}`
                            : ""}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Add education details using the edit form above.
                </p>
              )}
            </section>
          )}

          {/* Language skills — gated for expats until contract issued */}
          {(hasLanguageSkills || showEditButton) && contractUnlocked && (
            <section>
              <SectionHeader icon={Languages} title="Language skills" />
              {hasLanguageSkills ? (
                <div className="flex flex-wrap gap-2">
                  {c.languageSkills!.map((ls, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-4 py-2 text-sm font-medium text-indigo-800"
                    >
                      {ls.language}
                      {(ls.speak || ls.read || ls.write) && (
                        <span className="text-indigo-600/80 text-xs">
                          ·{" "}
                          {[ls.speak, ls.read, ls.write]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Add language skills using the edit form above.
                </p>
              )}
            </section>
          )}

          {/* Computer skills — gated for expats until contract issued */}
          {(hasComputerSkills || showEditButton) && contractUnlocked && (
            <section>
              <SectionHeader icon={Laptop} title="Computer skills" />
              {hasComputerSkills ? (
                <div className="flex flex-wrap gap-2">
                  {c.computerSkills!.map((cs, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800"
                    >
                      {cs.skillName}
                      {cs.proficiency && (
                        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs text-slate-600">
                          {cs.proficiency}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Add computer skills using the edit form above.
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl bg-white p-8 shadow-xl shadow-slate-200/50 ring-1 ring-slate-200/60">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <User className="h-6 w-6 text-indigo-500" />
            {user?.name || "-"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">Candidate profile</p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-700">
          <Shield className="h-3.5 w-3.5" />
          {user?.role || "CANDIDATE"}
        </span>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Email
          </p>
          <p className="mt-1 font-semibold text-slate-800 flex items-center gap-2">
            <Mail className="h-4 w-4 text-indigo-500" />
            {user?.email || "-"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Phone
          </p>
          <p className="mt-1 font-semibold text-slate-800 flex items-center gap-2">
            <Phone className="h-4 w-4 text-indigo-500" />
            {user?.phone || "-"}
          </p>
        </div>
      </div>
    </div>
  );
}
