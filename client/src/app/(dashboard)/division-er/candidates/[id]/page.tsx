"use client";

import { useState, useEffect, Fragment } from "react";
import { useParams } from "next/navigation";
import { useBackNavigation, canGoBack } from "@/hooks/useBackNavigation";
import Link from "next/link";
import { getCandidateIdByDivision } from "@/api/onboarding-division";
import { formatShiftTimeDisplay } from "@/utils/shift-time";
import { formatAddress } from "@/utils/address";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
import {
  ArrowLeft,
  RefreshCw,
  Pencil,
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
  Loader2,
  Edit,
  Globe,
  DollarSign,
  Building2,
} from "lucide-react";
import { Field } from "@/components/modules/executive/DetailsPage/Field";
import VisaTab from "@/components/modules/division-head/details/VisaTab";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";
import { formatDocumentTypeDisplay, getDocumentTypeLabel } from "@/utils/document-display";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { downloadFileByKey } from "@/utils/download-file";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { parseLocalDate } from "@/utils/date-format";
import CancelOrWithdrawSection from "@/components/common/onboarding-role/CancelOrWithdrawSection";
import ReOnboardCandidateSection from "@/components/common/onboarding-role/ReOnboardCandidateSection";
import RestoreApplicationSection from "@/components/common/onboarding-role/RestoreApplicationSection";
import { slugify } from "@/utils/slug-id";
import {
  checkExtendRvEligibility,
  submitExtendRvRequest,
  submitCandidateRestamping,
} from "@/api/division-er";
import { Stamp, Upload, X } from "lucide-react";

type VisaImmigrationRecord = {
  id?: string;
  candidateId?: string;
  relationWithCandidate?: string;
  departureCountry?: string;
  gender?: string;
  dateOfBirth?: string;
  passportNumber?: string;
  passportPlaceIssued?: string;
  passportDateIssued?: string;
  passportDateExpiry?: string;
  passportNationality?: string;
  passportFullName?: string;
  passportComments?: string;
  naturalizationDate?: string | null;
  naturalizationPlace?: string | null;
  formerNationality?: string | null;
  applicantHeight?: number | null;
  identificationMarks?: string | null;
  employmentVisaReferences?: Array<{
    countryOfEmployment?: string;
    visaReferenceNumber?: string;
  }> | null;
  landingEndorsementType?: string | null;
  landingEndorsementIssuedDate?: string | null;
  landingEndorsementReissuedDate?: string | null;
  entryVisaIssuedDate?: string | null;
  entryVisaReissuedDate?: string | null;
  poeaClearanceDate?: string | null;
  arrivalDateToSriLanka?: string | null;
  healthCheckAppointment?: string | null;
  healthCheckResultStatus?: string | null;
  residenceVisaApplicationType?: string | null;
  residenceVisaIssuedDate?: string | null;
  residenceVisaValidityPeriod?: string | null;
  residenceVisaExpiryDate?: string | null;
  residenceVisaNumber?: string | null;
  requestNumber?: string | null;
  isLeVisaIssued?: boolean;
  isEntryVisaIssued?: boolean;
  isRvIssued?: boolean;
  hasPoeaApproval?: boolean;
  pcecReferenceNumber?: string | null;
  isPcecCleared?: boolean;
  isPassportHandOvered?: boolean;
  isPassportCollected?: boolean;
  isHcuCleared?: boolean;
  hcuAppointmentConfirm?: boolean;
};

/** API response shape – only what getCandidateById returns. */
type ApiCandidate = Record<string, unknown> & {
  id?: string;
  fullName?: string;
  employeeId?: string;
  email?: string;
  contactNumber?: string;
  positionAppliedFor?: string;
  designation?: { title?: string } | string;
  divisionCode?: string;
  subdivisionCode?: string;
  employmentType?: string;
  nationality?: string;
  commencementDate?: string;
  joiningDate?: string;
  contractEndDate?: string;
  createdAt?: string;
  updatedAt?: string;
  isExpat?: boolean;
  status?: string;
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
  basicSalary?: string;
  epfEtfDeduction?: string;
  otherAllowance?: string;
  currencyType?: string;
  bankName?: string;
  bankAccountNumber?: string;
  accountHolderName?: string;
  bankBranch?: string;
  bankCode?: string;
  branchCode?: string;
  swiftCode?: string;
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
  visaImmigration?: VisaImmigrationRecord[];
  documents?: Array<{
    id?: string;
    documentType?: string;
    fileName?: string;
    fileUrl?: string;
    fileKey?: string;
    fileSize?: number;
    uploadedAt?: string;
    createdAt?: string;
    visaImmigrationId?: string | null;
  }>;
  timeline?: Array<{
    id?: string;
    role?: string;
    action?: string;
    comment?: string | null;
    actedAt?: string;
    actedBy?: { name?: string; email?: string };
  }>;
  applicantType?: string;
  currentStep?: { role?: string; stepOrder?: number } | null;
  isHcuCleared?: boolean;
  isPassportHandOvered?: boolean;
  isPassportCollected?: boolean;
  arrivalDateTime?: string | null;
  pcecBatch?: { requestNo?: string; status?: string } | null;
  pcecCoverLetter?: { uploaded?: boolean; isApproved?: boolean } | null;
  leCoverLetter?: { uploaded?: boolean } | null;
  invitationLetter?: { uploaded?: boolean; isApproved?: boolean } | null;
  hcuBooking?: {
    scheduledDate?: string | null;
    scheduledTimeSlots?: string | null;
    confirmedSlot?: string | null;
    visaTeamConfirmed?: boolean;
    bookingDocumentUploaded?: boolean;
    resultStatus?: string | null;
  } | null;
  rvBatch?: { batchNo?: string; status?: string } | null;
  employees?: {
    id?: string;
    candidateId?: string;
    employeeId?: string;
    employeeNo?: string;
    hrNo?: string | null;
    positionAppliedFor?: string;
    howDidYouHear?: string | null;
    employmentStatus?: string;
    fullName?: string;
    nameWithInitials?: string;
    calledName?: string;
    dateOfBirth?: string;
    placeOfBirth?: string;
    gender?: string;
    maritalStatus?: string;
    religion?: string;
    otherReligion?: string | null;
    nationality?: string;
    nicOrPassport?: string;
    isPassport?: boolean;
    tinNumber?: string | null;
    contactNumber?: string;
    email?: string;
    permanentAddress?: string;
    residentialAddress?: string;
    countryOfResidence?: string;
    province?: string;
    isExpat?: boolean;
    entryType?: string;
    activeCarder?: boolean;
    reasonForInactive?: string | null;
    dateOfInactive?: string | null;
    groupDateOfJoin?: string | null;
    divisionRepresentator?: string | null;
    remark?: string | null;
    isSupervisor?: boolean;
    divisionCode?: string;
    subdivisionCode?: string;
    departmentId?: string;
    designationId?: string;
    grade?: string;
    employmentType?: string;
    commencementDate?: string;
    contractEndDate?: string;
    probationPeriod?: string;
    shiftTime?: string;
    workLocation?: string;
    workEmail?: string | null;
    basicSalary?: string;
    epfEtfDeduction?: string | null;
    otherAllowance?: string | null;
    currencyType?: string;
    bankName?: string | null;
    bankAccountNumber?: string | null;
    accountHolderName?: string | null;
    bankBranch?: string | null;
    bankCode?: string | null;
    branchCode?: string | null;
    swiftCode?: string | null;
    oldAccountNumber?: string | null;
    oldBankCode?: string | null;
    oldBranchCode?: string | null;
    currentCompanyName?: string | null;
    currentHeadOrSupervisor?: string | null;
    currentEmploymentPeriod?: string | null;
    currentTelephoneNumber?: string | null;
    currentPositionHeld?: string | null;
    currentSalaryDrawn?: string | null;
    currentReasonOfLeaving?: string | null;
    physicalDisability?: string;
    majorIllnesses?: string;
    pcbDateOfAppointment?: string | null;
    pcbPosition?: string | null;
    pcbDivision?: string | null;
    policeClearanceCertificate?: boolean;
    nicOrPassportDoc?: boolean;
    divisionErMarkJoined?: boolean;
    onBoardingReviewerConfirmed?: boolean;
    requestNumber?: string | null;
    isLeVisaIssued?: boolean;
    isEntryVisaIssued?: boolean;
    hasPoeaApproval?: boolean;
    pcecReferenceNumber?: string | null;
    isPcecCleared?: boolean;
    isPassportHandOvered?: boolean;
    isPassportCollected?: boolean;
    isHcuCleared?: boolean;
    hcuAppointmentConfirm?: boolean;
    flightNumber?: string | null;
    departureDateTime?: string | null;
    arrivalDateTime?: string | null;
    departureLocation?: string | null;
    arrivalLocation?: string | null;
    createdAt?: string;
    updatedAt?: string;
    documents?: Array<{
      id?: string;
      documentType?: string;
      isApproved?: boolean;
    }>;
  } | null;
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

export default function DivisionErCandidateDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const handleBack = useBackNavigation("/division-er/candidates");
  const [data, setData] = useState<ApiCandidate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [isCheckingRvEligibility, setIsCheckingRvEligibility] = useState(false);
  const [showExtendRvModal, setShowExtendRvModal] = useState(false);
  const [extendRvContractPeriod, setExtendRvContractPeriod] =
    useState<string>("");
  const [submittingRv, setSubmittingRv] = useState(false);

  // Restamp state
  const [showRestampModal, setShowRestampModal] = useState(false);
  const [restampTargetVisa, setRestampTargetVisa] = useState<VisaImmigrationRecord | null>(null);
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

  const openRestampModal = (vi: VisaImmigrationRecord) => {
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
    if (!data?.id || !restampTargetVisa?.id) return;
    if (!restampFile) {
      toast.error("Passport document is required");
      return;
    }
    setSubmittingRestamp(true);
    try {
      const res = await submitCandidateRestamping(
        data.id,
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
        await fetchDetails();
      } else {
        toast.error(res?.message ?? "Failed to submit restamping");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit restamping");
    } finally {
      setSubmittingRestamp(false);
    }
  };

  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const fetchFileBlob = async (endpoint: string): Promise<Blob> => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: "GET",
      credentials: "include",
    });

    if (!response.ok) {
      // Try to get error message from response body
      try {
        const errorData = await response.json();
        const error = new Error(
          errorData.message || `Failed to fetch file: ${response.statusText}`,
        );
        // Attach the response to the error object for access in catch block
        (error as any).response = response;
        throw error;
      } catch {
        // If can't parse JSON, throw with status text
        const error = new Error(`Failed to fetch file: ${response.statusText}`);
        (error as any).response = response;
        throw error;
      }
    }

    return response.blob();
  };

  const handleView = async (doc: {
    id?: string;
    fileKey?: string;
    fileUrl?: string;
  }) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setViewingId(doc.id ?? "");
    try {
      if (doc.fileKey) {
        const response = await fetch(
          `${BASE_URL}/file/view?key=${encodeURIComponent(doc.fileKey)}`,
          {
            method: "GET",
            credentials: "include",
          },
        );

        if (!response.ok) {
          let errorMessage = `Failed to view document: ${response.statusText}`;
          try {
            const errorData = await response.json();
            errorMessage = errorData.message || errorMessage;
          } catch {
            // Use default error message
          }
          throw new Error(errorMessage);
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } else {
        window.open(doc.fileUrl, "_blank");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to view document");
    } finally {
      setViewingId(null);
    }
  };

  const handleDownload = async (
    doc: { id?: string; fileKey?: string; fileUrl?: string },
    downloadName: string,
  ) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setDownloadingId(doc.id ?? "");
    try {
      if (doc.fileKey) {
        await downloadFileByKey(doc.fileKey, downloadName);
      } else {
        const response = await fetch(doc.fileUrl!);
        if (!response.ok) throw new Error("Download failed");
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = downloadName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      toast.success("Download started");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to download document",
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const fetchDetails = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getCandidateIdByDivision(id);
      const raw =
        (res as { success?: boolean; data?: ApiCandidate })?.data ??
        (res as ApiCandidate);
      if (raw && typeof raw === "object" && "id" in raw) {
        setData(raw as ApiCandidate);
      } else {
        setError("Candidate not found");
      }
    } catch (err) {
      console.error(err);
      setError("Failed to load candidate details");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id]);

  const CONTRACT_PERIOD_OPTIONS = [
    { value: "1", label: "1 Year" },
    { value: "2", label: "2 Years" },
    { value: "3", label: "3 Years" },
    { value: "4", label: "4 Years" },
  ];

  const calcContractEndDate = (date: string | Date | undefined, years: string): string => {
    if (!years || !date) return "";
    const d = new Date(date);
    d.setFullYear(d.getFullYear() + parseInt(years));
    return format(d, "yyyy-MM-dd");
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
            href="/division-er/candidates"
            onClick={(e) => {
              if (canGoBack()) {
                e.preventDefault();
                handleBack();
              }
            }}
            className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-6"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Candidates
          </Link>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-lg font-medium text-gray-900 mb-2">
                {error || "Candidate not found"}
              </p>
              <Button
                variant="outline"
                onClick={handleBack}
                className="mt-4"
              >
                Return to Candidates
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const documents = Array.isArray(data.documents) ? data.documents : [];
  // Document types hidden from this list until isApproved is true on the document.
  const APPROVAL_GATED_DOC_TYPES = new Set(["CONTRACT-GEN"]);
  const visibleDocuments = documents.filter(
    (doc) =>
      !APPROVAL_GATED_DOC_TYPES.has(doc.documentType ?? "") ||
      (doc as { isApproved?: boolean }).isApproved === true,
  );
  const visa = (data.visaImmigration ?? [])[0] as
    | Record<string, unknown>
    | undefined;
  // Edit enabled only when: form is at Division ER step AND was returned for correction. Disabled again after Division ER resubmits.
  const timeline = Array.isArray(data.timeline) ? data.timeline : [];
  // Division ER marking the candidate joined isn't itself an approval-transaction
  // row, so surface the resulting "induction pending" state explicitly until
  // induction is recorded as completed.
  const divisionErMarkJoined = Boolean(
    (data as Record<string, unknown>).divisionErMarkJoined,
  );
  const inductionCompleted = Boolean(
    (data as Record<string, unknown>).inductionCompleted,
  );
  const displayTimeline =
    divisionErMarkJoined && !inductionCompleted
      ? [
          ...timeline,
          {
            id: "induction-pending",
            role: "Induction",
            action: "Induction Pending",
            comment:
              "Candidate marked as joined by Division ER. Induction is pending.",
            actedAt: data.joiningDate ?? new Date().toISOString(),
          },
        ]
      : timeline;
  const isAtDivisionErStep =
    String(data.currentStep?.role ?? "").toUpperCase() === "DIVISION_ER";
  const hasReturnedInTimeline = timeline.some(
    (t) => String(t.action ?? "").toUpperCase() === "RETURNED",
  );
  const isCorrectionRequested =
    isAtDivisionErStep &&
    hasReturnedInTimeline &&
    !data.correctionForDivisionHead;
  const canExtendRv =
    data.isExpat === true &&
    data.employees?.activeCarder === true &&
    !!data.employees?.employeeNo;
  const profilePhotoDoc = documents.find(
    (d) =>
      (d.documentType ?? "").toUpperCase().replace(/_/g, "-") ===
      "PROFILE-PHOTO",
  );
  const profilePhotoUrl = profilePhotoDoc?.fileUrl as string | undefined;
  const initials =
    (data.fullName ?? "")
      .split(" ")
      .map((n) => (n as string)[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?";

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6 pb-12">
        {/* Header – from API only */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-6">
            <Avatar className="h-20 w-20 rounded-full border-4 border-white shadow-lg">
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
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
                  {safe(data.fullName)}
                </h1>
                {data.applicantType && (
                  <Badge
                    variant="secondary"
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      data.applicantType === "DEPENDANT"
                        ? "bg-purple-100 text-purple-800 border-purple-200"
                        : "bg-blue-100 text-blue-800 border-blue-200"
                    }`}
                  >
                    {String(data.applicantType).replace(/_/g, " ")}
                  </Badge>
                )}
              </div>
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
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchDetails}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            {canExtendRv && (
              <Button
                size="sm"
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                disabled={isCheckingRvEligibility}
                onClick={async () => {
                  setIsCheckingRvEligibility(true);
                  try {
                    await checkExtendRvEligibility(data.employees!.id!);
                    setExtendRvContractPeriod("");
                    setShowExtendRvModal(true);
                  } catch (err: any) {
                    toast.error(
                      err.message || "Failed to check RV eligibility",
                    );
                  } finally {
                    setIsCheckingRvEligibility(false);
                  }
                }}
              >
                {isCheckingRvEligibility ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                Extend RV Request
              </Button>
            )}
            <Button
              asChild={isCorrectionRequested}
              size="sm"
              className="gap-2"
              disabled={!isCorrectionRequested}
              title={
                !isCorrectionRequested
                  ? "Edit profile is only available when a correction request is received from division head"
                  : undefined
              }
            >
              {isCorrectionRequested ? (
                <Link
                  href={`/division-er/candidates/${id}/edit?name=${encodeURIComponent(
                    slugify(data.fullName || ""),
                  )}`}
                >
                  <Pencil className="h-4 w-4" />
                  Edit Profile
                </Link>
              ) : (
                <>
                  <Pencil className="h-4 w-4" />
                  Edit Profile
                </>
              )}
            </Button>
            <Button
              asChild={isCorrectionRequested}
              size="sm"
              className="gap-2"
              disabled={!isCorrectionRequested}
              title={
                !isCorrectionRequested
                  ? "Update documents is only available after a correction request is received from division head"
                  : undefined
              }
            >
              {isCorrectionRequested ? (
                <Link
                  href={`/division-er/candidates/${id}/document-edit?name=${encodeURIComponent(
                    slugify(data.fullName || ""),
                  )}`}
                >
                  <Edit className="h-4 w-4" />
                  Update Documents
                </Link>
              ) : (
                <>
                  <Edit className="h-4 w-4" />
                  Update Documents
                </>
              )}
            </Button>
          </div>
        </div>

        {data && (
          <CancelOrWithdrawSection
            candidateId={id}
            candidateName={data.fullName}
            status={data.status}
            onSuccess={fetchDetails}
            redirectOnSuccess="/division-er/candidates"
          />
        )}

        {data && (
          <RestoreApplicationSection
            candidateId={id}
            candidateName={data.fullName}
            status={data.status}
            isExpat={Boolean(data.isExpat ?? data.passportNumber)}
            pendingRequest={data.pendingCancelWithdrawRequest as any}
            onSuccess={fetchDetails}
          />
        )}

        {data && (
          <ReOnboardCandidateSection
            candidateId={id}
            candidateName={data.fullName}
            status={data.status}
            onSuccess={fetchDetails}
          />
        )}

        {/* Tabs – only sections that use API data */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList
            className={`grid grid-cols-2 h-auto bg-gray-100 p-1 rounded-xl ${data.isExpat ? "md:grid-cols-7" : "md:grid-cols-6"}`}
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
            <TabsTrigger
              value="salary"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <DollarSign className="h-4 w-4 mr-2" />
              Salary
            </TabsTrigger>
            {data.isExpat && (
              <TabsTrigger
                value="visa"
                className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
              >
                <Globe className="h-4 w-4 mr-2" />
                Visa
              </TabsTrigger>
            )}
            <TabsTrigger
              value="documents"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <FileText className="h-4 w-4 mr-2" />
              Documents {visibleDocuments.length > 0 && `(${visibleDocuments.length})`}
            </TabsTrigger>
            <TabsTrigger
              value="timeline"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <History className="h-4 w-4 mr-2" />
              {(() => {
                const stages =
                  (data?.onboardingTimeline as { stages?: { status?: string }[] } | undefined)
                    ?.stages ?? [];
                const completed = stages.filter((s) => s.status === "done").length;
                return <>Timeline{completed > 0 && ` (${completed})`}</>;
              })()}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="personal" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Employee No"
                value={data.employees?.employeeNo}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Full Name"
                value={data.fullName}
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
                label="TIN Number"
                value={data.tinNumber}
                icon={<User className="h-4 w-4" />}
              />
            </div>
          </TabsContent>

          <TabsContent value="employment" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Position Applied For"
                value={data.positionAppliedFor}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Designation"
                value={typeof data.designation === "object" ? data.designation?.title : data.designation}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Division Code"
                value={data.divisionCode}
                icon={<Briefcase className="h-4 w-4" />}
              />
              <Field
                label="Subdivision Code"
                value={data.subdivisionCode ? String(data.subdivisionCode).match(/^\d+/)?.[0] ?? data.subdivisionCode : data.subdivisionCode}
                icon={<Briefcase className="h-4 w-4" />}
              />

              <Field
                label="Subdivision Name"
                value={data.subdivisionName ? String(data.subdivisionName).match(/^\d+/)?.[0] ?? data.subdivisionName : data.subdivisionName}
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
                label="Joining Date"
                value={data.joiningDate ? dateSafe(data.joiningDate) : "-"}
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
                value={data.probationPeriod}
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Shift Time"
                value={formatShiftTimeDisplay(data.shiftTime)}
                icon={<Calendar className="h-4 w-4" />}
              />
              <Field
                label="Work Location"
                value={data.workLocation}
                icon={<MapPin className="h-4 w-4" />}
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
            </div>
          </TabsContent>

          {data.isExpat ? (
            <TabsContent value="visa" className="space-y-6">
              {(() => {
                const visaRecords = Array.isArray(data.visaImmigration)
                  ? data.visaImmigration
                  : [];
                const visa =
                  visaRecords.find((v) => v.relationWithCandidate === "SELF") ??
                  visaRecords[0];
                if (!visa) {
                  return (
                    <div className="text-center py-12 bg-white rounded-lg border">
                      <Globe className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">
                        No visa / immigration data found.
                      </p>
                    </div>
                  );
                }
                return (
                  <div className="space-y-6">
                    {/* Passport */}
                    <Card>
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
                            Passport Information
                          </h3>
                          {visa.id && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-2"
                              onClick={() => openRestampModal(visa as VisaImmigrationRecord)}
                            >
                              <Stamp className="h-4 w-4" />
                              Restamp Passport
                            </Button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          <Field
                            label="Passport Full Name"
                            value={visa.passportFullName}
                            icon={<User className="h-4 w-4" />}
                          />
                          <Field
                            label="Passport Number"
                            value={visa.passportNumber}
                            icon={<FileText className="h-4 w-4" />}
                          />
                          <Field
                            label="Passport Nationality"
                            value={visa.passportNationality}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="Passport Place Issued"
                            value={visa.passportPlaceIssued}
                            icon={<MapPin className="h-4 w-4" />}
                          />
                          <Field
                            label="Passport Date Issued"
                            value={dateSafe(visa.passportDateIssued)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Passport Date Expiry"
                            value={dateSafe(visa.passportDateExpiry)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Departure Country"
                            value={visa.departureCountry}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="Former Nationality"
                            value={visa.formerNationality}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="Applicant Height (cm)"
                            value={
                              visa.applicantHeight != null
                                ? String(visa.applicantHeight)
                                : undefined
                            }
                            icon={<User className="h-4 w-4" />}
                          />
                          <Field
                            label="Identification Marks"
                            value={visa.identificationMarks}
                            icon={<User className="h-4 w-4" />}
                          />
                          {(() => {
                            const employmentVisaReferences =
                              visa.employmentVisaReferences;
                            if (!Array.isArray(employmentVisaReferences))
                              return null;
                            return employmentVisaReferences.map(
                              (ref, idx) => (
                                <Fragment key={idx}>
                                  <Field
                                    label={`Country of Employment${employmentVisaReferences.length > 1 ? ` (${idx + 1})` : ""}`}
                                    value={ref.countryOfEmployment}
                                    icon={<Globe className="h-4 w-4" />}
                                  />
                                  <Field
                                    label={`Visa Reference Number${employmentVisaReferences.length > 1 ? ` (${idx + 1})` : ""}`}
                                    value={ref.visaReferenceNumber}
                                    icon={<FileText className="h-4 w-4" />}
                                  />
                                </Fragment>
                              ),
                            );
                          })()}
                          {visa.passportComments && (
                            <Field
                              label="Passport Comments"
                              value={visa.passportComments}
                              icon={<FileText className="h-4 w-4" />}
                            />
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Visa Status */}
                    <Card>
                      <CardContent className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                          Visa Status
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          <Field
                            label="LE Visa Issued"
                            value={visa.isLeVisaIssued ? "Yes" : "No"}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="Entry Visa Issued"
                            value={visa.isEntryVisaIssued ? "Yes" : "No"}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="RV Issued"
                            value={visa.isRvIssued ? "Yes" : "No"}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="POEA Approval"
                            value={visa.hasPoeaApproval ? "Yes" : "No"}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="PCEC Cleared"
                            value={visa.isPcecCleared ? "Yes" : "No"}
                            icon={<Globe className="h-4 w-4" />}
                          />
                          <Field
                            label="PCEC Reference Number"
                            value={visa.pcecReferenceNumber}
                            icon={<FileText className="h-4 w-4" />}
                          />
                          <Field
                            label="Passport Handed Over"
                            value={visa.isPassportHandOvered ? "Yes" : "No"}
                            icon={<FileText className="h-4 w-4" />}
                          />
                          <Field
                            label="Passport Collected"
                            value={visa.isPassportCollected ? "Yes" : "No"}
                            icon={<FileText className="h-4 w-4" />}
                          />
                          <Field
                            label="HCU Cleared"
                            value={visa.isHcuCleared ? "Yes" : "No"}
                            icon={<Globe className="h-4 w-4" />}
                          />
                        </div>
                      </CardContent>
                    </Card>

                    {/* Landing Endorsement */}
                    <Card>
                      <CardContent className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                          Landing Endorsement
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          <Field
                            label="Endorsement Type"
                            value={visa.landingEndorsementType}
                            icon={<FileText className="h-4 w-4" />}
                          />
                          <Field
                            label="Issued Date"
                            value={dateSafe(visa.landingEndorsementIssuedDate)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Reissued Date"
                            value={dateSafe(
                              visa.landingEndorsementReissuedDate,
                            )}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Entry Visa Issued Date"
                            value={dateSafe(visa.entryVisaIssuedDate)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Entry Visa Reissued Date"
                            value={dateSafe(visa.entryVisaReissuedDate)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="POEA Clearance Date"
                            value={dateSafe(visa.poeaClearanceDate)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Arrival Date to Sri Lanka"
                            value={dateSafe(visa.arrivalDateToSriLanka)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Request Number"
                            value={visa.requestNumber}
                            icon={<FileText className="h-4 w-4" />}
                          />
                        </div>
                      </CardContent>
                    </Card>

                    {/* Residence Visa */}
                    <Card>
                      <CardContent className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                          Residence Visa
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          <Field
                            label="Application Type"
                            value={visa.residenceVisaApplicationType}
                            icon={<FileText className="h-4 w-4" />}
                          />
                          <Field
                            label="Issued Date"
                            value={dateSafe(visa.residenceVisaIssuedDate)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Validity Period"
                            value={visa.residenceVisaValidityPeriod}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Expiry Date"
                            value={dateSafe(visa.residenceVisaExpiryDate)}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                          <Field
                            label="Visa Number"
                            value={visa.residenceVisaNumber}
                            icon={<FileText className="h-4 w-4" />}
                          />
                        </div>
                      </CardContent>
                    </Card>

                    {/* Dependants */}
                    {visaRecords.filter(
                      (v) => v.relationWithCandidate !== "SELF",
                    ).length > 0 && (
                        <Card>
                          <CardContent className="p-6">
                            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                              Dependants
                            </h3>
                            <div className="space-y-4">
                              {visaRecords
                                .filter((v) => v.relationWithCandidate !== "SELF")
                                .map((dep, idx) => (
                                  <div
                                    key={dep.id ?? idx}
                                    className="p-4 bg-gray-50 rounded-lg border"
                                  >
                                    <div className="flex items-center justify-between mb-3">
                                      <p className="text-xs font-semibold text-gray-500 uppercase">
                                        {dep.relationWithCandidate}
                                      </p>
                                      {dep.id && (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="gap-1 h-7 text-xs"
                                          onClick={() => openRestampModal(dep)}
                                        >
                                          <Stamp className="h-3 w-3" />
                                          Restamp
                                        </Button>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                      <Field
                                        label="Full Name"
                                        value={dep.passportFullName}
                                        icon={<User className="h-4 w-4" />}
                                      />
                                      <Field
                                        label="Passport Number"
                                        value={dep.passportNumber}
                                        icon={<FileText className="h-4 w-4" />}
                                      />
                                      <Field
                                        label="Nationality"
                                        value={dep.passportNationality}
                                        icon={<Globe className="h-4 w-4" />}
                                      />
                                      <Field
                                        label="Date of Birth"
                                        value={dateSafe(dep.dateOfBirth)}
                                        icon={<Calendar className="h-4 w-4" />}
                                      />
                                      <Field
                                        label="Passport Expiry"
                                        value={dateSafe(dep.passportDateExpiry)}
                                        icon={<Calendar className="h-4 w-4" />}
                                      />
                                      {(() => {
                                        const employmentVisaReferences =
                                          dep.employmentVisaReferences;
                                        if (
                                          !Array.isArray(
                                            employmentVisaReferences,
                                          )
                                        )
                                          return null;
                                        return employmentVisaReferences.map(
                                          (ref, refIdx) => (
                                            <Fragment key={refIdx}>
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
                                            </Fragment>
                                          ),
                                        );
                                      })()}
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </CardContent>
                        </Card>
                      )}
                  </div>
                );
              })()}
              <VisaTab visa={visa} />
            </TabsContent>
          ) : null}

          <TabsContent value="salary" className="space-y-6">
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
                        ? `${data.basicSalary} ${safe(data.currencyType)}`
                        : "-"
                    }
                    icon={<DollarSign className="h-4 w-4" />}
                  />
                  <Field
                    label="EPF/ETF Deduction"
                    value={
                      data.epfEtfDeduction
                        ? `${data.epfEtfDeduction} ${safe(data.currencyType)}`
                        : "-"
                    }
                    icon={<DollarSign className="h-4 w-4" />}
                  />
                  <Field
                    label="Other Allowance"
                    value={
                      data.otherAllowance
                        ? `${data.otherAllowance} ${safe(data.currencyType)}`
                        : "-"
                    }
                    icon={<DollarSign className="h-4 w-4" />}
                  />
                  <Field
                    label="Currency"
                    value={data.currencyType}
                    icon={<DollarSign className="h-4 w-4" />}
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
                            ? `${allowance.amount} ${safe(allowance.currencyType)}`
                            : "-"
                        }
                        icon={<DollarSign className="h-4 w-4" />}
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
                              ? `${vp.amount} ${safe(vp.currencyType)}`
                              : "-"
                          }
                          icon={<DollarSign className="h-4 w-4" />}
                        />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
          </TabsContent>

          <TabsContent value="documents" className="space-y-6">
            {visibleDocuments.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-lg border">
                <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600">No documents in response.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(() => {
                  // Build lookup: visaImmigrationId → { dependentName, dependentRelation }
                  const depMap = new Map<string, { dependentName: string; dependentRelation: string }>();
                  for (const vi of (data.visaImmigration ?? [])) {
                    if (vi.id && vi.relationWithCandidate && vi.relationWithCandidate !== "SELF") {
                      depMap.set(vi.id, {
                        dependentRelation: String(vi.relationWithCandidate).toUpperCase(),
                        dependentName: vi.passportFullName ?? "",
                      });
                    }
                  }
                  return [...visibleDocuments]
                    .sort((a, b) => {
                      const dateA = new Date(
                        (a.uploadedAt ?? a.createdAt ?? "") as string,
                      ).getTime();
                      const dateB = new Date(
                        (b.uploadedAt ?? b.createdAt ?? "") as string,
                      ).getTime();
                      return dateB - dateA;
                    })
                    .map((doc, idx) => {
                      const depInfo = doc.visaImmigrationId ? depMap.get(doc.visaImmigrationId) : undefined;
                      const displayName = formatDocumentTypeDisplay(
                        doc.documentType || "",
                        depInfo
                          ? { ...depInfo, fileName: doc.fileName }
                          : { candidateName: data?.fullName, fileName: doc.fileName },
                      );
                      return (
                    <Card key={doc.id ?? idx} className="overflow-hidden">
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-blue-50 shrink-0">
                            <FileText className="h-5 w-5 text-blue-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <p className="font-semibold text-gray-900 truncate cursor-default">
                                  {displayName}
                                </p>
                              </TooltipTrigger>
                              <TooltipContent>{displayName}</TooltipContent>
                            </Tooltip>
                            <p className="text-sm text-gray-500 truncate mt-0.5">
                              {getDocumentTypeLabel(doc.documentType ?? "")}
                            </p>
                            <p className="text-xs text-gray-400 mt-1">
                              {dateSafe(doc.uploadedAt ?? doc.createdAt)}
                              {doc.fileSize != null &&
                                ` · ${(Number(doc.fileSize) / 1024).toFixed(
                                  1,
                                )} KB`}
                            </p>
                            {(doc.fileKey || doc.fileUrl) && (
                              <div className="flex gap-2 mt-3">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleView(doc)}
                                  disabled={viewingId === (doc.id ?? "")}
                                  title="View document"
                                >
                                  {viewingId === (doc.id ?? "") ? (
                                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                  ) : (
                                    <Eye className="h-3 w-3 mr-1" />
                                  )}
                                  View
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => handleDownload(doc, displayName)}
                                  disabled={downloadingId === (doc.id ?? "")}
                                  title="Download document"
                                >
                                  {downloadingId === (doc.id ?? "") ? (
                                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                  ) : (
                                    <Download className="h-3 w-3 mr-1" />
                                  )}{" "}
                                  Download
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                      );
                    });
                })()}
              </div>
            )}
          </TabsContent>

          <TabsContent value="timeline" className="space-y-6">
            <TimelineTab timeline={displayTimeline} data={data} />
          </TabsContent>
        </Tabs>
      </div>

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
              {data?.employees?.fullName ?? data?.fullName ?? "—"}
            </p>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* RV Type — locked to EXTENSION */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-slate-700">
                RV Type
              </Label>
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
              <Label className="text-sm font-medium text-slate-700">
                Contract Period
              </Label>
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
              <Label className="text-sm font-medium text-slate-700">
                Contract End Date
              </Label>
              <input
                type="text"
                readOnly
                disabled
                value={calcContractEndDate(data?.employees?.contractEndDate, extendRvContractPeriod)}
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
                if (!data?.employees?.employeeId) return;
                setSubmittingRv(true);
                try {
                  await submitExtendRvRequest({
                    employeeId: data.employees.id ?? "",
                    contractEndDate: calcContractEndDate(
                      data.employees.contractEndDate,
                      extendRvContractPeriod,
                    ),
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

      {/* ── Restamp Passport Modal ─────────────────────────────────────── */}
      <Dialog
        open={showRestampModal}
        onOpenChange={(open) => {
          if (!open && !submittingRestamp) setShowRestampModal(false);
        }}
      >
        <DialogContent className="sm:max-w-lg bg-white max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Stamp className="h-5 w-5" />
              Restamp Passport
            </DialogTitle>
            <p className="text-sm text-slate-500 mt-0.5">
              {restampTargetVisa?.passportFullName ?? "—"}{" "}
              {restampTargetVisa?.relationWithCandidate &&
                restampTargetVisa.relationWithCandidate !== "SELF" && (
                  <span className="text-xs text-slate-400">
                    ({restampTargetVisa.relationWithCandidate})
                  </span>
                )}
            </p>
          </DialogHeader>

          <form onSubmit={handleRestampSubmit} className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Passport Number <span className="text-red-500">*</span>
                </Label>
                <input
                  type="text"
                  required
                  value={restampForm.passportNumber}
                  onChange={(e) =>
                    setRestampForm((f) => ({ ...f, passportNumber: e.target.value }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Full Name <span className="text-red-500">*</span>
                </Label>
                <input
                  type="text"
                  required
                  value={restampForm.passportFullName}
                  onChange={(e) =>
                    setRestampForm((f) => ({ ...f, passportFullName: e.target.value }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Nationality <span className="text-red-500">*</span>
                </Label>
                <input
                  type="text"
                  required
                  value={restampForm.passportNationality}
                  onChange={(e) =>
                    setRestampForm((f) => ({ ...f, passportNationality: e.target.value }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Place Issued <span className="text-red-500">*</span>
                </Label>
                <input
                  type="text"
                  required
                  value={restampForm.passportPlaceIssued}
                  onChange={(e) =>
                    setRestampForm((f) => ({ ...f, passportPlaceIssued: e.target.value }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Date Issued <span className="text-red-500">*</span>
                </Label>
                <input
                  type="date"
                  required
                  value={restampForm.passportDateIssued}
                  onChange={(e) =>
                    setRestampForm((f) => ({ ...f, passportDateIssued: e.target.value }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">
                  Date Expiry <span className="text-red-500">*</span>
                </Label>
                <input
                  type="date"
                  required
                  value={restampForm.passportDateExpiry}
                  onChange={(e) =>
                    setRestampForm((f) => ({ ...f, passportDateExpiry: e.target.value }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-slate-700">Comments</Label>
              <textarea
                rows={2}
                value={restampForm.passportComments}
                onChange={(e) =>
                  setRestampForm((f) => ({ ...f, passportComments: e.target.value }))
                }
                className="flex w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
              />
            </div>

            {/* File upload */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-slate-700">
                Passport Document <span className="text-red-500">*</span>
              </Label>
              {restampFile ? (
                <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-md text-sm text-green-700">
                  <Upload className="h-4 w-4 flex-shrink-0" />
                  <span className="truncate flex-1">{restampFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setRestampFile(null)}
                    className="flex-shrink-0 text-green-600 hover:text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed border-gray-300 rounded-md cursor-pointer hover:border-gray-400 transition-colors bg-gray-50">
                  <Upload className="h-6 w-6 text-gray-400 mb-1" />
                  <span className="text-xs text-gray-500">Click to upload passport document</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={(e) => setRestampFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRestampModal(false)}
                disabled={submittingRestamp}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingRestamp}
                className="bg-gray-900 hover:bg-gray-800 text-white"
              >
                {submittingRestamp && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Submit Restamping
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
