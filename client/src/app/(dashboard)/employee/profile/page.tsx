"use client";

import { useEffect, useState } from "react";
import { formatDepartmentName } from "@/utils/slug-id";
import { parseLocalDate } from "@/utils/date-format";
import {
  formatProbationPeriodValue,
  PROBATION_PERIOD_LABEL,
} from "@/utils/probation-period";
import { formatOrgUnitDisplay } from "@/utils/org-unit";
import { formatAddress } from "@/utils/address";
import { useAuthMe } from "@/hooks/useAuthMe";
import { useAuthStore } from "@/store/auth/auth.store";
import { getEmployeeByEmail } from "@/api/employee";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  User,
  Mail,
  Phone,
  Loader2,
  Briefcase,
  Building2,
  MapPin,
  IdCard,
  Calendar,
  Landmark,
  CreditCard,
  Globe,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import EmployeeUpdateFormCard from "../dashboard/EmployeeUpdateFormCard";
import UploadDocumentsCard from "./UploadDocumentsCard";

type EmployeeData = {
  fullName?: string;
  nameWithInitials?: string;
  calledName?: string;
  employeeId?: string;
  employeeNo?: string;
  hrNo?: string;
  email?: string;
  contactNumber?: string;
  workEmail?: string;
  positionAppliedFor?: string;
  employmentStatus?: string;
  employmentType?: string;
  workLocation?: string;
  commencementDate?: string;
  contractEndDate?: string;
  probationPeriod?: string;
  shiftTime?: string;
  grade?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  divisionName?: string;
  subdivisionName?: string;
  permanentAddress?: string;
  residentialAddress?: string;
  countryOfResidence?: string;
  province?: string;
  dateOfBirth?: string;
  placeOfBirth?: string;
  gender?: string;
  maritalStatus?: string;
  religion?: string;
  nationality?: string;
  nicOrPassport?: string;
  tinNumber?: string;
  basicSalary?: string;
  currencyType?: string;
  bankName?: string;
  bankAccountNumber?: string;
  accountHolderName?: string;
  bankBranch?: string;
  isExpat?: boolean;
  generalContractApproved?: boolean;
  department?: { id?: string; name?: string };
  designation?: { id?: string; title?: string };
};

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string | undefined;
}) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-3">
      <div className="rounded-lg bg-slate-100 p-1.5">
        <Icon className="h-4 w-4 text-slate-600 shrink-0" />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <p className="text-sm font-semibold text-slate-900 wrap-break-word">{value}</p>
      </div>
    </div>
  );
}

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2.5 text-base">
          <span className="rounded-lg bg-slate-100 p-2">
            <Icon className="h-4 w-4 text-slate-700" />
          </span>
          <span>{title}</span>
        </CardTitle>
        <p className="text-sm text-slate-500">{description}</p>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default function EmployeeProfilePage() {
  const { data, loading } = useAuthMe(true);
  const auth = useAuthStore((s) => s.auth);
  const setAuthFromMe = useAuthStore((s) => s.setAuthFromMe);
  const [employee, setEmployee] = useState<EmployeeData | null>(null);
  const [employeeLoading, setEmployeeLoading] = useState(false);

  useEffect(() => {
    if (data?.success && data?.data) setAuthFromMe(data.data);
  }, [data, setAuthFromMe]);

  useEffect(() => {
    if (!data?.success || !data?.data) return;
    setEmployeeLoading(true);
    getEmployeeByEmail()
      .then((res: { success?: boolean; data?: EmployeeData }) => {
        if (res?.success && res?.data) setEmployee(res.data);
        else setEmployee(null);
      })
      .catch(() => setEmployee(null))
      .finally(() => setEmployeeLoading(false));
  }, [data?.success, data?.data]);

  const user = data?.success ? data.data : auth?.user;
  const isLoading = loading || employeeLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
      </div>
    );
  }

  const displayName = employee?.fullName || user?.name || "—";
  const displayEmail = employee?.email || user?.email || "—";
  const displayPhone = employee?.contactNumber || user?.phone || "—";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0]?.toUpperCase())
    .join("");

  const formatDate = (d: string | undefined) => {
    if (!d) return undefined;
    const parsed = parseLocalDate(d);
    if (!parsed) return undefined;
    return parsed.toLocaleDateString(undefined, { dateStyle: "medium" });
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-10">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-linear-to-r from-slate-900 via-slate-800 to-slate-900 shadow-sm">
        <div className="p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/15 text-lg font-bold text-white">
                {initials || "EP"}
              </div>
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-100">
                  <Sparkles className="h-3.5 w-3.5" />
                  Employee Profile
                </p>
                <h1 className="mt-2 truncate text-2xl font-semibold text-white sm:text-3xl">
                  {displayName}
                </h1>
                <p className="mt-1 truncate text-sm text-slate-200">{displayEmail}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-slate-100">
                #{employee?.employeeNo || "N/A"}
              </span>
              {(employee?.divisionCode || employee?.divisionName) && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-slate-100">
                  {formatOrgUnitDisplay(
                    employee?.divisionCode,
                    employee?.divisionName,
                  )}
                </span>
              )}
              {(employee?.subdivisionCode || employee?.subdivisionName) && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-slate-100">
                  {formatOrgUnitDisplay(
                    employee?.subdivisionCode,
                    employee?.subdivisionName,
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wide text-slate-300">Contact</p>
              <p className="mt-1 text-sm font-medium text-white truncate">{displayPhone}</p>
            </div>
            <div className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wide text-slate-300">
                Department
              </p>
              <p className="mt-1 text-sm font-medium text-white truncate">
                {formatDepartmentName(employee?.department?.name) || "—"}
              </p>
            </div>
            <div className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-3">
              <p className="text-[11px] uppercase tracking-wide text-slate-300">
                Designation
              </p>
              <p className="mt-1 text-sm font-medium text-white truncate">
                {employee?.designation?.title || "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <SectionCard
            icon={User}
            title="Personal Information"
            description="Your personal and contact details."
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <InfoRow icon={User} label="Full Name" value={displayName} />
              <InfoRow
                icon={IdCard}
                label="Employee No"
                value={employee?.employeeNo}
              />
              <InfoRow
                icon={User}
                label="Name with Initials"
                value={employee?.nameWithInitials}
              />
              <InfoRow icon={User} label="Called Name" value={employee?.calledName} />
              <InfoRow icon={Mail} label="Email" value={displayEmail} />
              <InfoRow icon={Mail} label="Work Email" value={employee?.workEmail} />
              <InfoRow icon={Phone} label="Phone" value={displayPhone} />
              <InfoRow
                icon={Calendar}
                label="Date of Birth"
                value={formatDate(employee?.dateOfBirth)}
              />
              <InfoRow icon={MapPin} label="Place of Birth" value={employee?.placeOfBirth} />
              <InfoRow icon={User} label="Gender" value={employee?.gender} />
              <InfoRow
                icon={User}
                label="Marital Status"
                value={employee?.maritalStatus}
              />
              <InfoRow icon={User} label="Religion" value={employee?.religion} />
              <InfoRow icon={Globe} label="Nationality" value={employee?.nationality} />
            </div>
          </SectionCard>

          <SectionCard
            icon={MapPin}
            title="Address"
            description="Residential and contact addresses."
          >
            <div className="grid grid-cols-1 gap-3">
              <InfoRow
                icon={MapPin}
                label="Permanent Address"
                value={formatAddress(employee?.permanentAddress)}
              />
              <InfoRow
                icon={MapPin}
                label="Residential Address"
                value={formatAddress(employee?.residentialAddress)}
              />
              <InfoRow
                icon={Globe}
                label="Country of Residence"
                value={employee?.countryOfResidence}
              />
              <InfoRow icon={MapPin} label="Province" value={employee?.province} />
            </div>
          </SectionCard>
        </div>

        <div className="space-y-6 xl:col-span-5">
          <SectionCard
            icon={Briefcase}
            title="Employment Details"
            description="Position, department, and work information."
          >
            <div className="grid grid-cols-1 gap-3">
              <InfoRow
                icon={Briefcase}
                label="Position Applied For"
                value={employee?.positionAppliedFor}
              />
              <InfoRow icon={Briefcase} label="Designation" value={employee?.designation?.title} />
              <InfoRow
                icon={Building2}
                label="Department"
                value={formatDepartmentName(employee?.department?.name)}
              />
              <InfoRow icon={MapPin} label="Work Location" value={employee?.workLocation} />
              <InfoRow
                icon={User}
                label="Employment Status"
                value={employee?.employmentStatus}
              />
              <InfoRow
                icon={User}
                label="Employment Type"
                value={employee?.employmentType}
              />
              <InfoRow icon={Briefcase} label="Grade" value={employee?.grade} />
              <InfoRow
                icon={Building2}
                label="Division"
                value={formatOrgUnitDisplay(
                  employee?.divisionCode,
                  employee?.divisionName,
                )}
              />
              <InfoRow
                icon={Building2}
                label="Subdivision"
                value={formatOrgUnitDisplay(
                  employee?.subdivisionCode,
                  employee?.subdivisionName,
                )}
              />
              <InfoRow
                icon={Calendar}
                label={PROBATION_PERIOD_LABEL}
                value={formatProbationPeriodValue(employee?.probationPeriod)}
              />
              <InfoRow icon={Calendar} label="Shift Time" value={employee?.shiftTime} />
              <InfoRow
                icon={Calendar}
                label="Commencement Date"
                value={formatDate(employee?.commencementDate)}
              />
              <InfoRow
                icon={Calendar}
                label="Contract End Date"
                value={formatDate(employee?.contractEndDate)}
              />
            </div>
          </SectionCard>

          <SectionCard
            icon={Landmark}
            title="Compensation & Bank"
            description="Salary and bank account information."
          >
            <div className="grid grid-cols-1 gap-3">
              <InfoRow
                icon={CreditCard}
                label="Basic Salary"
                value={
                  employee?.basicSalary
                    ? `${employee.basicSalary} ${employee?.currencyType || ""}`.trim()
                    : undefined
                }
              />
              <InfoRow icon={Landmark} label="Bank Name" value={employee?.bankName} />
              <InfoRow
                icon={CreditCard}
                label="Account Holder Name"
                value={employee?.accountHolderName}
              />
              <InfoRow
                icon={CreditCard}
                label="Account Number"
                value={employee?.bankAccountNumber}
              />
              <InfoRow icon={Landmark} label="Bank Branch" value={employee?.bankBranch} />
            </div>
          </SectionCard>

          <SectionCard
            icon={IdCard}
            title="Identification"
            description="NIC, passport, and tax identifiers."
          >
            <div className="grid grid-cols-1 gap-3">
              <InfoRow
                icon={IdCard}
                label="NIC / Passport"
                value={employee?.nicOrPassport}
              />
              <InfoRow icon={IdCard} label="TIN Number" value={employee?.tinNumber} />
            </div>
          </SectionCard>
        </div>
      </div>

      <Card className="border-emerald-200 bg-emerald-50/50 shadow-sm">
        <CardContent className="flex items-start gap-3 p-4">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-emerald-700 shrink-0" />
          <p className="text-sm text-emerald-900">
            Profile updates and uploaded documents go through the approval workflow
            (Division ER and HRBP) before changes are applied.
          </p>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <UploadDocumentsCard />
        <EmployeeUpdateFormCard employeeData={employee} />
      </div>

      {!employee && (
        <p className="text-sm text-slate-500">
          Your full employee record from the system will appear here when available.
        </p>
      )}
    </div>
  );
}
