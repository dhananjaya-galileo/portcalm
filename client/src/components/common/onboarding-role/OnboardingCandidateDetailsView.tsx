"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useBackNavigation, canGoBack } from "@/hooks/useBackNavigation";
import { formatAddress } from "@/utils/address";
import {
  ArrowLeft,
  RefreshCw,
  User,
  Briefcase,
  Mail,
  FileText,
  History,
  Calendar,
  MapPin,
  Phone,
  Download,
  Eye,
  CheckCircle2,
  Loader2,
  Plane,
  Globe,
  Banknote,
  Building2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field } from "@/components/modules/executive/DetailsPage/Field";
import {
  formatDocumentTypeDisplay,
  getDocumentTypeLabel,
} from "@/utils/document-display";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { parseLocalDate } from "@/utils/date-format";
import CancelOrWithdrawSection from "./CancelOrWithdrawSection";
import ReOnboardCandidateSection from "./ReOnboardCandidateSection";
import RestoreApplicationSection from "./RestoreApplicationSection";
import DocumentVerificationSideTab from "@/components/common/documents/DocumentVerificationSideTab";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";

/** View-only previous employment of a rejoiner (Reviewer / Approver / GM HR only). */
export type PreviousEmploymentSummary = {
  employeeId?: string | null;
  employeeNo?: string | null;
  designation?: string | null;
  divisionName?: string | null;
  subdivisionName?: string | null;
  commencementDate?: string | null;
  joiningDate?: string | null;
  contractEndDate?: string | null;
  lastWorkingDay?: string | null;
  employmentStatus?: string | null;
  exitReason?: string | null;
  remark?: string | null;
  isBlacklisted?: boolean;
  blacklistReason?: string | null;
  rejoinHistory?: Array<{
    rejoinDate?: string | null;
    previousInactiveDate?: string | null;
    remarks?: string | null;
  }>;
};

/** Onboarding API candidate details (getCandidateDetailsById response). */
export type OnboardingCandidateData = Record<string, unknown> & {
  id?: string;
  previousEmployment?: PreviousEmploymentSummary | null;
  fullName?: string;
  employeeId?: string;
  email?: string;
  contactNumber?: string;
  positionAppliedFor?: string;
  designation?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employmentType?: string;
  nationality?: string;
  commencementDate?: string;
  contractEndDate?: string;
  createdAt?: string;
  updatedAt?: string;
  status?: string;
  inductionCompleted?: boolean;
  inductionDate?: string;
  workLocation?: string;
  gender?: string;
  dateOfBirth?: string;
  placeOfBirth?: string;
  maritalStatus?: string;
  religion?: string;
  nicOrPassport?: string;
  tinNumber?: string;
  grade?: string;
  probationPeriod?: string;
  shiftTime?: string;
  permanentAddress?: string;
  residentialAddress?: string;
  countryOfResidence?: string;
  province?: string;
  calledName?: string;
  nameWithInitials?: string;
  bankName?: string;
  bankAccountNumber?: string;
  accountHolderName?: string;
  bankBranch?: string;
  bankCode?: string;
  branchCode?: string;
  swiftCode?: string;
  basicSalary?: string;
  allowance?: string;
  epfEtfDeduction?: string;
  otherAllowance?: string;
  currencyType?: string;
  allowances?: Array<{
    id?: string;
    allowanceType?: string;
    amount?: string;
    currencyType?: string;
  }>;
  variablePays?: Array<{
    id?: string;
    variableType?: string;
    amount?: string;
    currencyType?: string;
  }>;
  /** Visa-related fields (for visa reviewer detail page) */
  entryType?: string;
  isExpat?: boolean;
  visaType?: string;
  passportNo?: string;
  batchNo?: string;
  country?: string;
  visaApprovalDate?: string;
  visaExpiryDate?: string;
  /** Latest LE batch this candidate is currently assigned to, if any */
  leBatch?: {
    batchNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RESTAMPING" | "LE_REAPPLY";
    status?: "OPEN" | "CLOSED";
    batchDate?: string;
  } | null;
  /** LE cover letter document presence, shown in the LE Batch tab */
  leCoverLetter?: {
    uploaded?: boolean;
  } | null;
  /** Invitation letter document presence + Division approval, shown in the LE Batch tab */
  invitationLetter?: {
    uploaded?: boolean;
    isApproved?: boolean;
  } | null;
  /** PCEC cover letter document presence + Division approval, shown in the LE Batch tab */
  pcecCoverLetter?: {
    uploaded?: boolean;
    isApproved?: boolean;
  } | null;
  /** Latest PCEC batch this candidate is currently assigned to, if any */
  pcecBatch?: {
    requestNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING";
    status?: "OPEN" | "APPROVED";
    createdAt?: string;
  } | null;
  /** Latest DIE batch this candidate is currently assigned to, if any */
  dieBatch?: {
    pcecRefNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    status?: "OPEN" | "CLOSED";
    createdAt?: string;
  } | null;
  /** Latest HCU batch this candidate is currently assigned to, if any */
  hcuBatch?: {
    batchNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL";
    status?: "OPEN" | "CLOSED";
    batchDate?: string;
  } | null;
  /** HCU appointment scheduling/confirmation state for this candidate */
  hcuBooking?: {
    scheduledDate?: string | null;
    scheduledTimeSlots?: string | null;
    confirmedSlot?: string | null;
    visaTeamConfirmed?: boolean;
    slotNotAvailable?: boolean;
    bookingDocumentUploaded?: boolean;
    resultStatus?: "PENDING" | "COMPLETED" | "APPROVED" | "REJECTED" | null;
  } | null;
  /** Latest RV batch this candidate is currently assigned to, if any */
  rvBatch?: {
    batchNo?: string;
    batchType?: "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL";
    status?: "OPEN" | "CLOSED";
    batchDate?: string;
  } | null;
  /** Latest RV request batch this candidate is currently assigned to, if any */
  rvRequestBatch?: {
    requestNo?: string;
    batchType?: "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL";
    status?: "OPEN" | "APPROVED" | "CLOSED";
    createdAt?: string;
  } | null;
  /** Onboarding stage stepper (Timeline tab): computed, not stored. */
  onboardingTimeline?: {
    stages: Array<{
      key: string;
      label: string;
      pendingWith: string;
      status: "done" | "current" | "upcoming";
      internal?: boolean;
      statusLabel?: string | null;
      completedAt?: string | null;
    }>;
    tags: Array<{ key: string; label: string }>;
    exception: {
      key: string;
      label: string;
      pendingWith: string;
      comment?: string | null;
    } | null;
  } | null;
  documents?: Array<{
    id?: string;
    documentType?: string;
    fileName?: string;
    fileUrl?: string;
    fileKey?: string;
    fileSize?: number;
    uploadedAt?: string;
    createdAt?: string;
  }>;
  timeline?: Array<{
    id?: string;
    role?: string;
    action?: string;
    comment?: string | null;
    actedAt?: string;
    stepOrder?: number;
    actedBy?: { name?: string; email?: string };
    pendingWith?: { id?: string; name?: string | null; email?: string }[];
  }>;
};

function safe(val: unknown): string {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  return String(val);
}

function dateSafe(val: unknown): string {
  if (val === null || val === undefined || val === "") return "-";
  try {
    const d = parseLocalDate(val);
    return !d ? "-" : format(d, "PPP");
  } catch {
    return "-";
  }
}

function isPassportDocument(docType?: string): boolean {
  if (!docType) return false;
  const type = docType.toUpperCase().replace(/_/g, "-");
  return [
    "PASSPORT-PAGES",
    "PASSPORT-SPOUSE-PAGES",
    "PASSPORT-CHILD-PAGES",
    "PASSPORT-DEPENDENT-PAGES",
    "PASSPORT-DEP-PAGES",
  ].includes(type);
}

export interface OnboardingCandidateDetailsViewProps {
  data: OnboardingCandidateData | null;
  loading: boolean;
  error: string | null;
  backHref: string;
  backLabel?: string;
  onRefresh: () => void;
  headerActions?: React.ReactNode;
  /** Extra content rendered between the candidate header card and the tabs (e.g. status banners). */
  headerExtra?: React.ReactNode;
  /** When true, add extra bottom padding for fixed action bar (Division Head style). */
  hasFixedActionBar?: boolean;
  /** When true, show a Visa tab with entry type, passport, visa dates, etc. */
  showVisaSection?: boolean;
}

export default function OnboardingCandidateDetailsView({
  data,
  loading,
  error,
  backHref,
  backLabel = "Back to list",
  onRefresh,
  headerActions,
  headerExtra,
  hasFixedActionBar = false,
  showVisaSection = false,
}: OnboardingCandidateDetailsViewProps) {
  const handleBack = useBackNavigation(backHref);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [viewingDocId, setViewingDocId] = useState<string | null>(null);
  const [selectedVerifyDocId, setSelectedVerifyDocId] = useState<string | null>(
    null,
  );
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const fetchFileBlob = async (endpoint: string): Promise<Blob> => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: "GET",
      credentials: "include",
    });
    if (!response.ok)
      throw new Error(`Failed to fetch file: ${response.statusText}`);
    return response.blob();
  };

  const handleViewDoc = async (
    doc: { id?: string; fileKey?: string; fileUrl?: string },
    compress = false,
  ) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setViewingDocId(compress ? `${doc.id}_compress` : (doc.id ?? ""));
    try {
      if (doc.fileKey) {
        const blob = await fetchFileBlob(
          `/file/view?key=${encodeURIComponent(doc.fileKey)}${compress ? "&compress=true" : ""}`,
        );
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } else {
        window.open(doc.fileUrl, "_blank");
      }
    } catch {
      toast.error("Failed to view document");
    } finally {
      setViewingDocId(null);
    }
  };

  const handleDownloadDoc = async (
    doc: { id?: string; fileKey?: string; fileUrl?: string; fileName?: string },
    compress = false,
  ) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setDownloadingDocId(compress ? `${doc.id}_compress` : (doc.id ?? ""));
    try {
      let blob: Blob;
      const filename = doc.fileName || "document";
      if (doc.fileKey) {
        blob = await fetchFileBlob(
          `/file/download?key=${encodeURIComponent(doc.fileKey)}${compress ? "&compress=true" : ""}`,
        );
      } else {
        const response = await fetch(doc.fileUrl!);
        if (!response.ok) throw new Error("Download failed");
        blob = await response.blob();
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Download started");
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingDocId(null);
    }
  };

  const getStatusColor = (s: string) => {
    switch (String(s).toUpperCase()) {
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "APPROVED":
        return "bg-green-100 text-green-800 border-green-200";
      case "RETURNED":
        return "bg-rose-100 text-rose-800 border-rose-200";
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "CANCELLED":
        return "bg-gray-100 text-gray-700 border-gray-300";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
          <div className="animate-pulse space-y-6">
            <div className="h-8 w-64 bg-gray-200 rounded" />
            <div className="h-48 bg-gray-200 rounded-xl" />
            <div className="h-64 bg-gray-200 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-4xl mx-auto">
          <Link
            href={backHref}
            onClick={(e) => {
              if (canGoBack()) {
                e.preventDefault();
                handleBack();
              }
            }}
            className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-6"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            {backLabel}
          </Link>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-lg font-medium text-gray-900 mb-2">
                {error || "Candidate not found"}
              </p>
              <Button variant="outline" onClick={handleBack} className="mt-4">
                Return to list
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const documents = Array.isArray(data.documents) ? data.documents : [];
  const profilePhotoDoc = documents.find(
    (d) =>
      (d.documentType ?? "").toUpperCase().replace(/_/g, "-") ===
      "PROFILE-PHOTO",
  );
  const profilePhotoUrl = profilePhotoDoc?.fileUrl as string | undefined;
  const rawTimeline = Array.isArray(data.timeline) ? data.timeline : [];
  // Division ER marking the candidate joined isn't itself an approval-transaction
  // row, so surface the resulting "induction pending" state explicitly until
  // induction is recorded as completed.
  const divisionErMarkJoined = Boolean(
    (data as Record<string, unknown>).divisionErMarkJoined,
  );
  const inductionCompleted = Boolean(
    (data as Record<string, unknown>).inductionCompleted,
  );
  const timeline =
    divisionErMarkJoined && !inductionCompleted
      ? [
          ...rawTimeline,
          {
            id: "induction-pending",
            role: "Induction",
            action: "Induction Pending",
            comment:
              "Candidate marked as joined by Division ER. Induction is pending.",
            actedAt:
              ((data as Record<string, unknown>).joiningDate as
                | string
                | undefined) ?? new Date().toISOString(),
          },
        ]
      : rawTimeline;
  const visaImmigration = Array.isArray(data.visaImmigration)
    ? data.visaImmigration
    : [];
  const initials =
    (data.fullName ?? "")
      .split(" ")
      .map((n) => (n as string)[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?";

  return (
    <div className="min-h-screen bg-gray-50">
      <div
        className={`mx-auto max-w-7xl p-4 md:p-6 space-y-6 ${
          hasFixedActionBar ? "pb-28" : "pb-12"
        }`}
      >
        {/* Header – Division ER style */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-6">
            <Avatar className="h-20 w-20 rounded-full border-4 border-white shadow-lg shrink-0">
              {profilePhotoUrl ? (
                <AvatarImage
                  src={profilePhotoUrl}
                  alt={safe(data.fullName)}
                  className="object-cover"
                />
              ) : null}
              <AvatarFallback className="rounded-full text-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-2">
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
                {safe(data.fullName)}
              </h1>
              <p className="text-sm text-gray-500">
                ID: {safe(data.employeeId)}
                {data.positionAppliedFor != null &&
                  data.positionAppliedFor !== "" && (
                    <> · {safe(data.positionAppliedFor)}</>
                  )}
              </p>
              {data.createdAt != null && (
                <p className="text-xs text-gray-600">
                  Created: {dateSafe(data.createdAt)}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {data.isExpat === true && (
                  <Badge
                    variant="secondary"
                    className="rounded-full border-blue-200 bg-blue-50 px-3 py-1 text-xs text-blue-700"
                  >
                    Expat
                  </Badge>
                )}
                {data.status != null && data.status !== "" && (
                  <Badge
                    variant="secondary"
                    className={`rounded-full px-3 py-1 text-xs ${getStatusColor(
                      data.status,
                    )}`}
                  >
                    {String(data.status).replace(/_/g, " ")}
                  </Badge>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="gap-2 border-gray-300"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            {headerActions}
          </div>
        </div>

        {headerExtra}

        <CancelOrWithdrawSection
          candidateId={String(data.id ?? "")}
          candidateName={String(data.fullName ?? "")}
          status={String(data.status ?? "")}
          onSuccess={onRefresh}
          redirectOnSuccess={backHref}
        />

        <RestoreApplicationSection
          candidateId={String(data.id ?? "")}
          candidateName={String(data.fullName ?? "")}
          status={String(data.status ?? "")}
          isExpat={Boolean(data.isExpat ?? (data as any).passportNumber)}
          pendingRequest={(data as any).pendingCancelWithdrawRequest}
          onSuccess={onRefresh}
        />

        <ReOnboardCandidateSection
          candidateId={String(data.id ?? "")}
          candidateName={String(data.fullName ?? "")}
          status={String(data.status ?? "")}
          onSuccess={onRefresh}
        />

        {/* Tabs – Division ER style */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList
            className={`grid h-auto bg-gray-100 p-1 rounded-xl ${
              showVisaSection
                ? "grid-cols-2 md:grid-cols-7"
                : "grid-cols-2 md:grid-cols-6"
            }`}
          >
            <TabsTrigger
              value="personal"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <User className="h-4 w-4 mr-2" />
              Personal
            </TabsTrigger>
            <TabsTrigger
              value="employment"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <Briefcase className="h-4 w-4 mr-2" />
              Employment
            </TabsTrigger>
            <TabsTrigger
              value="contact"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <Mail className="h-4 w-4 mr-2" />
              Contact
            </TabsTrigger>
            {showVisaSection && (
              <TabsTrigger
                value="visa"
                className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
              >
                <Plane className="h-4 w-4 mr-2" />
                Visa
              </TabsTrigger>
            )}
            <TabsTrigger
              value="bank"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <Banknote className="h-4 w-4 mr-2" />
              Salary
            </TabsTrigger>
            <TabsTrigger
              value="documents"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <FileText className="h-4 w-4 mr-2" />
              Documents {documents.length > 0 && `(${documents.length})`}
            </TabsTrigger>
            <TabsTrigger
              value="timeline"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <History className="h-4 w-4 mr-2" />
              {(() => {
                const completed =
                  data?.onboardingTimeline?.stages?.filter((s) => s.status === "done")
                    .length ?? 0;
                return <>Timeline{completed > 0 && ` (${completed})`}</>;
              })()}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="personal" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Employee ID"
                value={data.employeeId}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Employee No"
                value={(data as Record<string, unknown>).employeeNo as string}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="HR No"
                value={(data as Record<string, unknown>).hrNo as string}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Full Name"
                value={data.fullName}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Name with Initials"
                value={data.nameWithInitials}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Called Name"
                value={data.calledName}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Date of Birth"
                value={data.dateOfBirth ? dateSafe(data.dateOfBirth) : "-"}
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Place of Birth"
                value={data.placeOfBirth}
                icon={<MapPin className="h-4 w-4" />}
              />
              <Field
                label="Gender"
                value={data.gender}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Marital Status"
                value={data.maritalStatus}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Religion"
                value={data.religion}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Nationality"
                value={data.nationality}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="NIC/Passport"
                value={data.nicOrPassport}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Is Passport"
                value={
                  (data as Record<string, unknown>).isPassport != null
                    ? safe((data as Record<string, unknown>).isPassport)
                    : undefined
                }
                icon={<FileText className="h-4 w-4" />}
              />
              <Field
                label="TIN Number"
                value={data.tinNumber}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="How did you hear"
                value={
                  (data as Record<string, unknown>).howDidYouHear as string
                }
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Physical Disability"
                value={
                  (data as Record<string, unknown>).physicalDisability as string
                }
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Major Illnesses"
                value={
                  (data as Record<string, unknown>).majorIllnesses as string
                }
                icon={<User className="h-4 w-4" />}
              />
            </div>
          </TabsContent>

          <TabsContent value="employment" className="space-y-6">
            {data.previousEmployment && (
              <Card className="border-amber-300">
                <CardContent className="space-y-4 pt-6">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4" />
                    <h3 className="text-sm font-semibold">
                      Previous Employment (view only)
                    </h3>
                    {data.previousEmployment.isBlacklisted && (
                      <Badge className="bg-red-600 text-white">
                        Blacklisted
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field label="Employee ID" value={data.previousEmployment.employeeId ?? data.previousEmployment.employeeNo} />
                    <Field label="Designation" value={data.previousEmployment.designation} />
                    <Field label="Division" value={data.previousEmployment.divisionName} />
                    <Field label="Subdivision" value={data.previousEmployment.subdivisionName} />
                    <Field label="Joining Date" value={dateSafe(data.previousEmployment.joiningDate ?? data.previousEmployment.commencementDate)} />
                    <Field label="Last Working Day" value={dateSafe(data.previousEmployment.lastWorkingDay)} />
                    <Field label="Employment Status" value={data.previousEmployment.employmentStatus} />
                    <Field label="Exit Reason" value={data.previousEmployment.exitReason} />
                    <Field label="Remarks" value={data.previousEmployment.remark} />
                    {data.previousEmployment.isBlacklisted && (
                      <Field label="Blacklist Reason" value={data.previousEmployment.blacklistReason} />
                    )}
                  </div>
                  {!!data.previousEmployment.rejoinHistory?.length && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Rejoin History
                      </p>
                      {data.previousEmployment.rejoinHistory.map((r, i) => (
                        <div key={i} className="text-sm text-gray-700">
                          Rejoined {dateSafe(r.rejoinDate)}; previously left {dateSafe(r.previousInactiveDate)}
                          {r.remarks ? ` (${r.remarks})` : ""}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Position Applied For"
                value={data.positionAppliedFor}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Designation"
                value={data.designation}
                icon={<Briefcase className="h-4 w-4" />}
              />
              {/* <Field
                label="Department ID"
                value={(data as Record<string, unknown>).departmentId as string}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Designation ID"
                value={
                  (data as Record<string, unknown>).designationId as string
                }
                icon={<Briefcase className="h-4 w-4" />}
              /> */}
              <Field
                label="Division Code"
                value={data.divisionCode}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Subdivision Code"
                value={data.subdivisionCode}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Subdivision Name"
                value={data.subdivisionName}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Employment Type"
                value={data.employmentType}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Grade"
                value={data.grade}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Commencement Date"
                value={
                  data.commencementDate ? dateSafe(data.commencementDate) : "-"
                }
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Induction Completed"
                value={safe(data.inductionCompleted)}
                icon={<CheckCircle2 className="h-4 w-4" />}
              />
              <Field
                label="Induction Completed Date"
                value={data.inductionDate ? dateSafe(data.inductionDate) : "-"}
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Contract End Date"
                value={
                  data.contractEndDate ? dateSafe(data.contractEndDate) : "-"
                }
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Probation Period"
                value={
                  data.probationPeriod && !isNaN(Number(data.probationPeriod))
                    ? `${Math.round(Number(data.probationPeriod) / 30)} Months (${data.probationPeriod} days)`
                    : data.probationPeriod
                }
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Shift Time"
                value={data.shiftTime}
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Work Location"
                value={data.workLocation}
                icon={<MapPin className="h-4 w-4" />}
              />
              <Field
                label="Request Number"
                value={
                  (data as Record<string, unknown>).requestNumber as string
                }
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Current Company Name"
                value={
                  (data as Record<string, unknown>).currentCompanyName as string
                }
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Current Head/Supervisor"
                value={
                  (data as Record<string, unknown>)
                    .currentHeadOrSupervisor as string
                }
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Current Employment Period"
                value={
                  (data as Record<string, unknown>)
                    .currentEmploymentPeriod as string
                }
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Current Telephone"
                value={
                  (data as Record<string, unknown>)
                    .currentTelephoneNumber as string
                }
                icon={<Phone className="h-4 w-4" />}
              />
              <Field
                label="Current Position Held"
                value={
                  (data as Record<string, unknown>)
                    .currentPositionHeld as string
                }
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Current Salary Drawn"
                value={
                  (data as Record<string, unknown>).currentSalaryDrawn as string
                }
                icon={<Banknote className="h-4 w-4" />}
              />
              <Field
                label="Current Reason of Leaving"
                value={
                  (data as Record<string, unknown>)
                    .currentReasonOfLeaving as string
                }
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="PCB Date of Appointment"
                value={
                  (data as Record<string, unknown>).pcbDateOfAppointment
                    ? dateSafe(
                        (data as Record<string, unknown>).pcbDateOfAppointment,
                      )
                    : undefined
                }
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="PCB Position"
                value={(data as Record<string, unknown>).pcbPosition as string}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="PCB Division"
                value={(data as Record<string, unknown>).pcbDivision as string}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Police Clearance Certificate"
                value={
                  (data as Record<string, unknown>)
                    .policeClearanceCertificate != null
                    ? safe(
                        (data as Record<string, unknown>)
                          .policeClearanceCertificate,
                      )
                    : undefined
                }
                icon={<FileText className="h-4 w-4" />}
              />
              <Field
                label="NIC/Passport Doc"
                value={
                  (data as Record<string, unknown>).isPassport !== true
                    ? "Nic"
                    : "Passport"
                }
                icon={<FileText className="h-4 w-4" />}
              />
              <Field
                label="Division ER Mark Joined"
                value={
                  (data as Record<string, unknown>).divisionErMarkJoined != null
                    ? safe(
                        (data as Record<string, unknown>).divisionErMarkJoined,
                      )
                    : undefined
                }
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Onboarding Reviewer Confirmed"
                value={
                  (data as Record<string, unknown>)
                    .onBoardingReviewerConfirmed != null
                    ? safe(
                        (data as Record<string, unknown>)
                          .onBoardingReviewerConfirmed,
                      )
                    : undefined
                }
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="LE or Entry Visa Issued"
                value={
                  (data as Record<string, unknown>).leOrEntryVisaIssued != null
                    ? safe(
                        (data as Record<string, unknown>).leOrEntryVisaIssued,
                      )
                    : undefined
                }
                icon={<Plane className="h-4 w-4" />}
              />
            </div>
          </TabsContent>

          <TabsContent value="contact" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="Contact Number"
                value={data.contactNumber}
                icon={<Phone className="h-4 w-4" />}
              />
              <Field
                label="Email"
                value={data.email}
                icon={<Mail className="h-4 w-4" />}
              />
              <Field
                label="Permanent Address"
                value={formatAddress(data.permanentAddress)}
                icon={<MapPin className="h-4 w-4" />}
                className="md:col-span-2"
              />
              <Field
                label="Residential Address"
                value={formatAddress(data.residentialAddress)}
                icon={<MapPin className="h-4 w-4" />}
                className="md:col-span-2"
              />
              <Field
                label="Country of Residence"
                value={data.countryOfResidence}
                icon={<MapPin className="h-4 w-4" />}
              />
              <Field
                label="Province"
                value={data.province}
                icon={<MapPin className="h-4 w-4" />}
              />
            </div>
          </TabsContent>

          {showVisaSection && (
            <TabsContent value="visa" className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <Field
                  label="Entry Type"
                  value={data.entryType}
                  icon={<Plane className="h-4 w-4" />}
                />
                <Field
                  label="Employee Type"
                  value={
                    data.isExpat != null
                      ? data.isExpat
                        ? "Expat"
                        : "Local"
                      : undefined
                  }
                  icon={<Globe className="h-4 w-4" />}
                />
                <Field
                  label="Visa Type"
                  value={data.visaType}
                  icon={<FileText className="h-4 w-4" />}
                />
                <Field
                  label="Passport Number"
                  value={data.passportNo ?? data.nicOrPassport}
                  icon={<FileText className="h-4 w-4" />}
                />
                <Field
                  label="Batch Number"
                  value={data.batchNo}
                  icon={<Briefcase className="h-4 w-4" />}
                />
                <Field
                  label="Country"
                  value={data.country ?? data.nationality}
                  icon={<MapPin className="h-4 w-4" />}
                />
                <Field
                  label="Visa Approval Date"
                  value={
                    data.visaApprovalDate
                      ? dateSafe(data.visaApprovalDate)
                      : undefined
                  }
                  icon={<Calendar className="h-4 w-4" />}
                />
                <Field
                  label="Visa Expiry Date"
                  value={
                    data.visaExpiryDate
                      ? dateSafe(data.visaExpiryDate)
                      : undefined
                  }
                  icon={<Calendar className="h-4 w-4" />}
                />
              </div>
              {visaImmigration.map((visaPrimary, idx) => (
                <React.Fragment key={idx}>
                  <h3 className="text-sm font-semibold text-gray-700 mt-6 mb-2 flex items-center gap-2">
                    <Plane className="h-4 w-4" />
                    Visa & Immigration Details
                    {visaImmigration.length > 1 ? ` (Record ${idx + 1})` : ""}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field
                      label="Relation with Candidate"
                      value={visaPrimary.relationWithCandidate as string}
                      icon={<User className="h-4 w-4" />}
                    />
                    <Field
                      label="Passport Number"
                      value={visaPrimary.passportNumber as string}
                      icon={<FileText className="h-4 w-4" />}
                    />
                    <Field
                      label="Passport Place Issued"
                      value={visaPrimary.passportPlaceIssued as string}
                      icon={<MapPin className="h-4 w-4" />}
                    />
                    <Field
                      label="Passport Date Issued"
                      value={
                        visaPrimary.passportDateIssued
                          ? dateSafe(visaPrimary.passportDateIssued)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Passport Date Expiry"
                      value={
                        visaPrimary.passportDateExpiry
                          ? dateSafe(visaPrimary.passportDateExpiry)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Passport Nationality"
                      value={visaPrimary.passportNationality as string}
                      icon={<Globe className="h-4 w-4" />}
                    />
                    <Field
                      label="Passport Full Name"
                      value={visaPrimary.passportFullName as string}
                      icon={<User className="h-4 w-4" />}
                    />
                    <Field
                      label="Passport Comments"
                      value={visaPrimary.passportComments as string}
                      icon={<FileText className="h-4 w-4" />}
                    />
                    <Field
                      label="Naturalization Date"
                      value={
                        visaPrimary.naturalizationDate
                          ? dateSafe(visaPrimary.naturalizationDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Naturalization Place"
                      value={visaPrimary.naturalizationPlace as string}
                      icon={<MapPin className="h-4 w-4" />}
                    />
                    <Field
                      label="Former Nationality"
                      value={visaPrimary.formerNationality as string}
                      icon={<Globe className="h-4 w-4" />}
                    />
                    <Field
                      label="Applicant Height"
                      value={
                        visaPrimary.applicantHeight != null
                          ? String(visaPrimary.applicantHeight)
                          : undefined
                      }
                      icon={<User className="h-4 w-4" />}
                    />
                    <Field
                      label="Identification Marks"
                      value={visaPrimary.identificationMarks as string}
                      icon={<User className="h-4 w-4" />}
                    />
                    <Field
                      label="Departure Country"
                      value={visaPrimary.departureCountry as string}
                      icon={<MapPin className="h-4 w-4" />}
                    />
                    {(() => {
                      const employmentVisaReferences =
                        visaPrimary.employmentVisaReferences as
                          | Array<{
                              countryOfEmployment?: string;
                              visaReferenceNumber?: string;
                            }>
                          | undefined;
                      if (!Array.isArray(employmentVisaReferences)) return null;
                      return employmentVisaReferences.map((ref, refIdx) => (
                        <React.Fragment key={refIdx}>
                          <Field
                            label={`Country of Employment${employmentVisaReferences.length > 1 ? ` (${refIdx + 1})` : ""}`}
                            value={ref.countryOfEmployment}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label={`Visa Reference Number${employmentVisaReferences.length > 1 ? ` (${refIdx + 1})` : ""}`}
                            value={ref.visaReferenceNumber}
                            icon={<FileText className="h-4 w-4" />}
                          />
                        </React.Fragment>
                      ));
                    })()}
                    <Field
                      label="Landing Endorsement Type"
                      value={visaPrimary.landingEndorsementType as string}
                      icon={<Plane className="h-4 w-4" />}
                    />
                    <Field
                      label="Landing Endorsement Issued Date"
                      value={
                        visaPrimary.landingEndorsementIssuedDate
                          ? dateSafe(visaPrimary.landingEndorsementIssuedDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Landing Endorsement Reissued Date"
                      value={
                        visaPrimary.landingEndorsementReissuedDate
                          ? dateSafe(visaPrimary.landingEndorsementReissuedDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Entry Visa Issued Date"
                      value={
                        visaPrimary.entryVisaIssuedDate
                          ? dateSafe(visaPrimary.entryVisaIssuedDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Entry Visa Reissued Date"
                      value={
                        visaPrimary.entryVisaReissuedDate
                          ? dateSafe(visaPrimary.entryVisaReissuedDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="POEA Clearance Date"
                      value={
                        visaPrimary.poeaClearanceDate
                          ? dateSafe(visaPrimary.poeaClearanceDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Arrival Date to Sri Lanka"
                      value={
                        visaPrimary.arrivalDateToSriLanka
                          ? dateSafe(visaPrimary.arrivalDateToSriLanka)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Health Check Appointment"
                      value={
                        visaPrimary.healthCheckAppointment
                          ? dateSafe(visaPrimary.healthCheckAppointment)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Health Check Result Status"
                      value={visaPrimary.healthCheckResultStatus as string}
                      icon={<User className="h-4 w-4" />}
                    />
                    <Field
                      label="Residence Visa Application Type"
                      value={visaPrimary.residenceVisaApplicationType as string}
                      icon={<Plane className="h-4 w-4" />}
                    />
                    <Field
                      label="Residence Visa Issued Date"
                      value={
                        visaPrimary.residenceVisaIssuedDate
                          ? dateSafe(visaPrimary.residenceVisaIssuedDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Residence Visa Validity Period"
                      value={
                        visaPrimary.residenceVisaValidityPeriod != null
                          ? String(visaPrimary.residenceVisaValidityPeriod)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Residence Visa Expiry Date"
                      value={
                        visaPrimary.residenceVisaExpiryDate
                          ? dateSafe(visaPrimary.residenceVisaExpiryDate)
                          : undefined
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                    <Field
                      label="Residence Visa Number"
                      value={visaPrimary.residenceVisaNumber as string}
                      icon={<FileText className="h-4 w-4" />}
                    />
                  </div>
                </React.Fragment>
              ))}
              {/* {(data as Record<string, unknown>).workflow != null && (
                <>
                  <h3 className="text-sm font-semibold text-gray-700 mt-6 mb-2 flex items-center gap-2">
                    <Briefcase className="h-4 w-4" />
                    Workflow
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field
                      label="Workflow Name"
                      value={
                        (
                          (data as Record<string, unknown>).workflow as Record<
                            string,
                            unknown
                          >
                        ).name as string
                      }
                      icon={<Briefcase className="h-4 w-4" />}
                    />
                    <Field
                      label="Workflow Code"
                      value={
                        (
                          (data as Record<string, unknown>).workflow as Record<
                            string,
                            unknown
                          >
                        ).code as string
                      }
                      icon={<FileText className="h-4 w-4" />}
                    />
                  </div>
                </>
              )} */}
              {/* {(data as Record<string, unknown>).currentStep != null && (
                <>
                  <h3 className="text-sm font-semibold text-gray-700 mt-6 mb-2 flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Current Step
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field
                      label="Step Order"
                      value={String(
                        (
                          (data as Record<string, unknown>)
                            .currentStep as Record<string, unknown>
                        ).stepOrder ?? ""
                      )}
                      icon={<Clock className="h-4 w-4" />}
                    />
                    <Field
                      label="Role"
                      value={
                        (
                          (data as Record<string, unknown>)
                            .currentStep as Record<string, unknown>
                        ).role as string
                      }
                      icon={<User className="h-4 w-4" />}
                    />
                  </div>
                </>
              )} */}
            </TabsContent>
          )}

          <TabsContent value="bank" className="space-y-6">
            {/* Basic Salary & Deductions */}
            <Card>
              <CardContent className="p-6">
                <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                  Basic Salary &amp; Deductions
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <Field
                    label="Basic Salary"
                    value={
                      data.basicSalary
                        ? `${data.basicSalary} ${data.currencyType ?? ""}`.trim()
                        : "-"
                    }
                    icon={<Banknote className="h-4 w-4" />}
                  />
                  <Field
                    label="EPF/ETF Deduction"
                    value={
                      data.epfEtfDeduction
                        ? `${data.epfEtfDeduction} ${data.currencyType ?? ""}`.trim()
                        : "-"
                    }
                    icon={<Banknote className="h-4 w-4" />}
                  />
                  <Field
                    label="Other Allowance"
                    value={
                      data.otherAllowance
                        ? `${data.otherAllowance} ${data.currencyType ?? ""}`.trim()
                        : "-"
                    }
                    icon={<Banknote className="h-4 w-4" />}
                  />
                  <Field
                    label="Currency"
                    value={data.currencyType}
                    icon={<Banknote className="h-4 w-4" />}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Bank Details */}
            <Card>
              <CardContent className="p-6">
                <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                  Bank Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <Field
                    label="Bank Name"
                    value={data.bankName}
                    icon={<Building2 className="h-4 w-4" />}
                  />
                  <Field
                    label="Account Holder Name"
                    value={data.accountHolderName}
                    icon={<User className="h-4 w-4" />}
                  />
                  <Field
                    label="Account Number"
                    value={data.bankAccountNumber}
                    icon={<Building2 className="h-4 w-4" />}
                  />
                  <Field
                    label="Bank Branch"
                    value={data.bankBranch}
                    icon={<Building2 className="h-4 w-4" />}
                  />
                  <Field
                    label="Bank Code"
                    value={data.bankCode}
                    icon={<Building2 className="h-4 w-4" />}
                  />
                  <Field
                    label="Branch Code"
                    value={data.branchCode}
                    icon={<Building2 className="h-4 w-4" />}
                  />
                  <Field
                    label="SWIFT Code"
                    value={data.swiftCode}
                    icon={<Banknote className="h-4 w-4" />}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Allowances */}
            {Array.isArray(data.allowances) && data.allowances.length > 0 && (
              <Card>
                <CardContent className="p-6">
                  <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                    Allowances
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {data.allowances.map((allowance, idx) => (
                      <Field
                        key={allowance.id ?? idx}
                        label={String(allowance.allowanceType ?? "").replace(
                          /_/g,
                          " ",
                        )}
                        value={
                          allowance.amount
                            ? `${allowance.amount} ${allowance.currencyType ?? ""}`.trim()
                            : "-"
                        }
                        icon={<Banknote className="h-4 w-4" />}
                      />
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Variable Pays */}
            {Array.isArray(data.variablePays) &&
              data.variablePays.length > 0 && (
                <Card>
                  <CardContent className="p-6">
                    <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                      Variable Pay
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {data.variablePays.map((vp, idx) => (
                        <Field
                          key={vp.id ?? idx}
                          label={String(vp.variableType ?? "").replace(
                            /_/g,
                            " ",
                          )}
                          value={
                            vp.amount
                              ? `${vp.amount} ${vp.currencyType ?? ""}`.trim()
                              : "-"
                          }
                          icon={<Banknote className="h-4 w-4" />}
                        />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
          </TabsContent>

          <TabsContent value="documents" className="space-y-6">
            {documents.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-lg border">
                <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600">No documents uploaded.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {documents.map((doc, idx) => (
                  <Card
                    key={doc.id ?? idx}
                    className="overflow-hidden bg-white hover:shadow-md transition-shadow"
                  >
                    <CardContent className="p-6">
                      <div className="flex items-start gap-4">
                        <div className="p-3 rounded-lg bg-gradient-to-br from-blue-50 to-blue-100 shrink-0">
                          <FileText className="h-6 w-6 text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-gray-900 truncate">
                            {formatDocumentTypeDisplay(doc.documentType || "", {
                              candidateName: data?.fullName,
                              fileName: doc.fileName,
                            })}
                          </h4>
                          <p className="text-sm text-gray-500 truncate mt-1">
                            {doc.fileName?.toUpperCase() ===
                            (doc.documentType || "").toUpperCase()
                              ? getDocumentTypeLabel(doc.documentType || "")
                              : safe(doc.fileName)}
                          </p>
                          <p className="text-xs text-gray-400 mt-1">
                            {dateSafe(doc.uploadedAt ?? doc.createdAt)}
                            {doc.fileSize != null &&
                              ` · ${(Number(doc.fileSize) / 1024).toFixed(
                                1,
                              )} KB`}
                          </p>
                          {(doc.fileKey || doc.fileUrl) && (
                            <div className="flex items-center gap-2 mt-4 flex-wrap">
                              <Button
                                variant="outline"
                                size="sm"
                                className="border-blue-300 text-blue-700 hover:bg-blue-50 cursor-pointer"
                                title="Verify document against data"
                                onClick={() =>
                                  setSelectedVerifyDocId(doc.id ?? null)
                                }
                              >
                                <Eye className="h-4 w-4 mr-1.5" />
                                Verify
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="border-gray-300 cursor-pointer"
                                title="View document"
                                onClick={() =>
                                  handleViewDoc(
                                    doc,
                                    Boolean(
                                      isPassportDocument(doc.documentType) &&
                                      doc.fileKey &&
                                      doc.fileName
                                        ?.toLowerCase()
                                        .endsWith(".pdf"),
                                    ),
                                  )
                                }
                                disabled={
                                  viewingDocId ===
                                  (isPassportDocument(doc.documentType) &&
                                  doc.fileKey &&
                                  doc.fileName?.toLowerCase().endsWith(".pdf")
                                    ? `${doc.id}_compress`
                                    : (doc.id ?? ""))
                                }
                              >
                                {viewingDocId ===
                                (isPassportDocument(doc.documentType) &&
                                doc.fileKey &&
                                doc.fileName?.toLowerCase().endsWith(".pdf")
                                  ? `${doc.id}_compress`
                                  : (doc.id ?? "")) ? (
                                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                ) : (
                                  <Eye className="h-4 w-4 mr-1.5" />
                                )}
                                View
                              </Button>
                              <Button
                                size="sm"
                                onClick={() =>
                                  handleDownloadDoc(
                                    doc,
                                    Boolean(
                                      isPassportDocument(doc.documentType) &&
                                      doc.fileKey &&
                                      doc.fileName
                                        ?.toLowerCase()
                                        .endsWith(".pdf"),
                                    ),
                                  )
                                }
                                disabled={
                                  downloadingDocId ===
                                  (isPassportDocument(doc.documentType) &&
                                  doc.fileKey &&
                                  doc.fileName?.toLowerCase().endsWith(".pdf")
                                    ? `${doc.id}_compress`
                                    : (doc.id ?? ""))
                                }
                                title="Download document"
                              >
                                {downloadingDocId ===
                                (isPassportDocument(doc.documentType) &&
                                doc.fileKey &&
                                doc.fileName?.toLowerCase().endsWith(".pdf")
                                  ? `${doc.id}_compress`
                                  : (doc.id ?? "")) ? (
                                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                ) : (
                                  <Download className="h-4 w-4 mr-1.5" />
                                )}
                                Download
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="timeline" className="space-y-6">
            <TimelineTab timeline={timeline} data={data} />
          </TabsContent>
        </Tabs>
      </div>

      {data && (
        <DocumentVerificationSideTab
          open={selectedVerifyDocId !== null}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedVerifyDocId(null);
            }
          }}
          documents={documents}
          candidateData={data}
          candidateName={data.fullName}
          selectedDocumentId={selectedVerifyDocId}
          onSelectedDocumentChange={setSelectedVerifyDocId}
        />
      )}

    </div>
  );
}
