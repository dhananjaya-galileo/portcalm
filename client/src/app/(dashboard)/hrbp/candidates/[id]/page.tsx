"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import { policeClearanceLabel } from "@/utils/document-display";
import { formatAddress } from "@/utils/address";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AlertTriangle,
  CheckCircle,
  User,
  Mail,
  Phone,
  FileText,
  Building,
  Calendar,
  Briefcase,
  Clock,
  CheckSquare,
  XSquare,
  Hash,
  Download,
  History,
  MapPin,
  UserPlus,
  ClipboardCheck,
  FileCheck,
  ShieldCheck,
  ArrowLeft,
  Edit,
  Target,
  Eye,
  Globe,
  Home,
  DollarSign,
  MessageSquare
} from "lucide-react";
import { downloadFileByKey, viewFileByKey } from "@/utils/download-file";
import { useHrbpStore } from "@/store/hrbp/hrbpStore";
import { Badge } from "@/components/ui/badge";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { CandidateBankSalaryPanel } from "@/components/modules/hrbp/ui/CandidateBankSalaryPanel";
import { getVisaRecordTitle, getVisaSections } from "@/components/modules/hrbp/utils/candidateVisaSections";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";

// Define interfaces based on API response
interface CandidateDocument {
  id: string;
  documentType: string;
  fileName: string;
  fileKey?: string;
  uploadedAt: string;
}

interface WorkflowItem {
  id: string;
  stepOrder: number;
  role: string;
  action: string;
  comment: string | null;
  actedAt: string;
  actedBy: {
    id: string;
    name: string;
    email: string;
  };
}

// Updated ApiCandidateData interface with all required fields
interface ApiCandidateData {
  isPassport: boolean;
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  contactNumber: string;
  designation?: string;
  positionAppliedFor?: string;
  divisionCode: string;
  subdivisionCode?: string;
  commencementDate?: string;
  contractEndDate?: string;
  employmentType: string;
  workLocation?: string;
  nationality?: string;
  nicOrPassport?: string;
  policeClearanceCertificate?: boolean;
  nicOrPassportDoc?: boolean;
  divisionErMarkJoined?: boolean;
  onBoardingReviewerConfirmed?: boolean;
  documents?: CandidateDocument[];
  status: string;
  stage?: string;
  candidateType?: string;
  currentStepOrder?: number;
  isExpat?: boolean;
  // Address fields
  permanentAddress?: string;
  residentialAddress?: string;
  countryOfResidence?: string;
  province?: string;
  // Salary fields
  basicSalary?: string | number | null;
  epfEtfDeduction?: string | number | null;
  otherAllowance?: string | number | null;
  currencyType?: string | null;
  allowances?: { id?: string; allowanceType?: string; amount?: string | number; currencyType?: string }[];
  variablePays?: { id?: string; variableType?: string; amount?: string | number; currencyType?: string }[];
  // Bank details
  bankName?: string | null;
  bankAccountNumber?: string | null;
  accountHolderName?: string | null;
  bankBranch?: string | null;
  bankCode?: string | null;
  branchCode?: string | null;
  swiftCode?: string | null;
  // Visa & immigration (expat only)
  visaImmigration?: Record<string, unknown>[];
  // Rejoin only — full former-employment record (candidateId === employeeId).
  // HRBP is the role authorized to see this in full.
  previousEmployment?: Record<string, unknown> | null;
}

interface PreviousEmploymentDocument {
  id: string;
  documentType: string;
  fileName: string;
  fileKey: string;
  uploadedAt?: string;
  fileUrl: string | null;
}

// Fields that are either redundant with what's already shown elsewhere on
// this page, rendered separately (documents), or internal bookkeeping — not
// useful in a "previous employment" review grid.
const PREVIOUS_EMPLOYMENT_HIDDEN_FIELDS = new Set([
  "id",
  "candidateId",
  "isDeleted",
  "createdAt",
  "updatedAt",
  "documents",
]);

function formatFieldLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "N/A";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const d = new Date(value);
    return Number.isNaN(d.getTime())
      ? value
      : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

interface ApiWorkflowData {
  status?: string;
  currentStepOrder?: number;
  timeline?: WorkflowItem[];
}

// Separate component for Address Information Card
const AddressInfoCard = ({ candidateData }: { candidateData: ApiCandidateData }) => {
  const hasAddressInfo = candidateData.permanentAddress ||
    candidateData.residentialAddress ||
    candidateData.countryOfResidence ||
    candidateData.province;

  if (!hasAddressInfo) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Home className="h-5 w-5 text-gray-600" />
            Address Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-gray-500">
            <MapPin className="h-12 w-12 mx-auto text-gray-300 mb-3" />
            <p>No address information available</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <Home className="h-5 w-5 text-gray-600" />
          Address Information
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-1">
            <p className="text-sm text-gray-500">Permanent Address</p>
            <div className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
              <p className="font-medium text-gray-900">
                {formatAddress(candidateData.permanentAddress) || "N/A"}
              </p>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-gray-500">Residential Address</p>
            <div className="flex items-start gap-2">
              <Home className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
              <p className="font-medium text-gray-900">
                {formatAddress(candidateData.residentialAddress) || "N/A"}
              </p>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-gray-500">Country of Residence</p>
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-gray-400" />
              <p className="font-medium text-gray-900">
                {candidateData.countryOfResidence || "N/A"}
              </p>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-gray-500">Province</p>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-gray-400" />
              <p className="font-medium text-gray-900">
                {candidateData.province || "N/A"}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default function CandidateDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const handleBack = useBackNavigation("/hrbp/candidates");

  const {
    selectedOnboardingCandidate,
    onboardingWorkflow,
    loading,
    error,
    fetchOnboardingCandidateById,
    fetchOnboardingWorkflow,
    clearError
  } = useHrbpStore();

  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // Fetch candidate details and workflow
  useEffect(() => {
    if (id) {
      fetchOnboardingCandidateById(id);
      fetchOnboardingWorkflow(id);
    }
  }, [id, fetchOnboardingCandidateById, fetchOnboardingWorkflow]);


  const handleRefresh = () => {
    fetchOnboardingCandidateById(id);
    fetchOnboardingWorkflow(id);
  };

  const getExpatBadgeColor = (isExpat?: boolean) => {
    if (isExpat) {
      return "bg-purple-100 text-purple-800 border-purple-200";
    } else {
      return "bg-green-100 text-green-800 border-green-200";
    }
  };

  // Format date
  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Invalid Date";
    }
  };

  const formatDateOnly = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return "Invalid Date";
    }
  };

  // Calculate days until start
  const calculateDaysUntilStart = () => {
    const candidateData = selectedOnboardingCandidate as unknown as ApiCandidateData;
    if (!candidateData?.commencementDate) return undefined;

    const startDate = new Date(candidateData.commencementDate);
    const today = new Date();
    const diffTime = startDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return diffDays;
  };

  // Get stage from workflow status
  const getCandidateStage = () => {
    const workflowData = onboardingWorkflow as unknown as ApiWorkflowData;
    const candidateData = selectedOnboardingCandidate as unknown as ApiCandidateData;

    if (candidateData?.stage) {
      return candidateData.stage;
    }

    if (!workflowData?.status) return "ON HOLD";

    const status = workflowData.status;
    const stepOrder = workflowData.currentStepOrder || 0;

    if (status === "APPROVED" && stepOrder >= 6) {
      return "ONBOARDING COMPLETED";
    } else if (status === "APPROVED" && stepOrder >= 5) {
      return "BACKGROUND CHECK";
    } else if (status === "APPROVED") {
      return "DOCUMENT SUBMISSION";
    } else if (status === "PENDING") {
      return "INTERVIEW SCHEDULED";
    }

    return "ON HOLD";
  };

  // Get status badge color
  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE":
        return "bg-green-100 text-green-800 border-green-200";
      case "INACTIVE":
        return "bg-red-100 text-red-800 border-red-200";
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "APPROVED":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get stage badge color
  const getStageColor = (stage: string) => {
    switch (stage?.toUpperCase()) {
      case "OFFER ACCEPTED":
        return "bg-green-100 text-green-800 border-green-200";
      case "DOCUMENT SUBMISSION":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "BACKGROUND CHECK":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "INTERVIEW SCHEDULED":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "ONBOARDING COMPLETED":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "ON HOLD":
        return "bg-gray-100 text-gray-800 border-gray-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get SLA badge color
  const getSLAColor = (daysUntilStart?: number) => {
    if (daysUntilStart === undefined) return "bg-gray-100 text-gray-800 border-gray-200";

    if (daysUntilStart <= 0) {
      return "bg-red-100 text-red-800 border-red-200";
    } else if (daysUntilStart <= 3) {
      return "bg-amber-100 text-amber-800 border-amber-200";
    } else if (daysUntilStart <= 7) {
      return "bg-blue-100 text-blue-800 border-blue-200";
    } else {
      return "bg-green-100 text-green-800 border-green-200";
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE":
        return <CheckSquare className="h-4 w-4 mr-1" />;
      case "INACTIVE":
        return <XSquare className="h-4 w-4 mr-1" />;
      case "PENDING":
      case "IN_PROGRESS":
        return <Clock className="h-4 w-4 mr-1" />;
      case "APPROVED":
        return <CheckCircle className="h-4 w-4 mr-1" />;
      default:
        return null;
    }
  };

  // Get boolean badge
  const getBooleanBadge = (
    value: unknown,
    trueLabel = "Yes",
    falseLabel = "No"
  ) => {
    const normalizedValue =
      value === true ||
      value === 1 ||
      (typeof value === "string" &&
        value.trim() !== "" &&
        !["false", "0", "no", "pending", "null", "undefined"].includes(
          value.trim().toLowerCase()
        )) ||
      (typeof value === "object" &&
        value !== null &&
        Object.keys(value as Record<string, unknown>).length > 0);

    return normalizedValue ? (
      <Badge className="bg-green-100 text-green-800 border-green-200">
        <CheckCircle className="h-3 w-3 mr-1" />
        {trueLabel}
      </Badge>
    ) : (
      <Badge className="bg-red-100 text-red-800 border-red-200">
        <XSquare className="h-3 w-3 mr-1" />
        {falseLabel}
      </Badge>
    );
  };

  // Get document status badge
  const getDocumentStatusBadge = (doc: CandidateDocument) => {
    const isSubmitted = !!doc.fileName;

    if (isSubmitted) {
      return <Badge className="bg-green-100 text-green-800 border-green-200">Submitted</Badge>;
    } else {
      return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending</Badge>;
    }
  };

  const workflowData = onboardingWorkflow as unknown as ApiWorkflowData;

  // Extract candidate data
  const candidateData = selectedOnboardingCandidate as unknown as ApiCandidateData;
  const daysUntilStart = calculateDaysUntilStart();
  const candidateStage = getCandidateStage();
  const stepOrder = typeof candidateData?.currentStepOrder === 'number' ? candidateData.currentStepOrder : 0;

  if (loading && !candidateData) {
    return (
      <HrPageShell title="Candidate Details" description="Loading candidate information..." roleBadge>
        <div className="space-y-6">
          <Skeleton className="h-64 w-full rounded-xl bg-gray-200" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-96 rounded-xl bg-gray-200" />
            <Skeleton className="h-96 rounded-xl bg-gray-200" />
          </div>
        </div>
      </HrPageShell>
    );
  }

  return (
    <HrPageShell
      title="Candidate Details"
      description={`Viewing details for ${candidateData?.fullName || 'Candidate'}`}
      roleBadge
    >
      {/* Success Alert */}
      <AlertDialog open={showSuccessAlert} onOpenChange={setShowSuccessAlert}>
        <AlertDialogContent className="sm:max-w-md bg-white">
          <AlertDialogHeader>
            <div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
            <AlertDialogTitle className="text-center text-xl font-semibold text-gray-900">
              Success!
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-gray-600">
              {successMessage}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center">
            <AlertDialogAction
              onClick={handleBack}
              className="bg-linear-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
            >
              Go Back to Candidates List
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="space-y-6 pb-32">
        {/* Error State */}
        {error && (
          <Alert variant="destructive" className="bg-red-50 border-red-200">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="text-red-800">Error Loading Data</AlertTitle>
            <AlertDescription className="text-red-700">
              {error}
            </AlertDescription>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="mt-2 text-red-700 border-red-200 hover:bg-red-50"
            >
              Retry
            </Button>
          </Alert>
        )}

        {/* Content */}
        {!loading && !error && candidateData && (
          <>
            {/* Header Section */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleBack}
                    className="h-10 w-10 rounded-full hover:bg-gray-100"
                  >
                    <ArrowLeft className="h-5 w-5 text-gray-600" />
                  </Button>
                  <div className="h-16 w-16 rounded-full bg-linear-to-br from-blue-100 to-blue-50 flex items-center justify-center">
                    <UserPlus className="h-8 w-8 text-blue-600" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                      {candidateData.fullName}
                    </h1>
                    <p className="text-gray-600 text-sm mt-1">
                      {candidateData.positionAppliedFor || candidateData.designation || "N/A"}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2">
                      <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-sm">
                        <Hash className="h-3 w-3" />
                        {candidateData.employeeId || candidateData.id?.slice(0, 8)}
                      </Badge>

                      <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getExpatBadgeColor(
                          candidateData.isExpat
                        )}`}
                      >
                        {candidateData.isExpat ? (
                          <Globe className="h-3 w-3 mr-1" />
                        ) : (
                          <MapPin className="h-3 w-3 mr-1" />
                        )}
                        {candidateData.isExpat ? "Expat" : "Local"}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={handleRefresh}
                    className="border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    Refresh
                  </Button>
                </div>
              </div>
            </div>

            {/* Main Content Tabs */}
            <Tabs defaultValue="personal" className="space-y-4">
              <TabsList className="bg-white border border-gray-200 flex flex-wrap h-auto p-1">
                <TabsTrigger value="personal" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <User className="h-4 w-4 mr-2" />
                  Personal Info
                </TabsTrigger>
                <TabsTrigger value="employment" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <Briefcase className="h-4 w-4 mr-2" />
                  Employment Details
                </TabsTrigger>
                <TabsTrigger value="contact" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <Mail className="h-4 w-4 mr-2" />
                  Contact
                </TabsTrigger>
                <TabsTrigger value="salary" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <DollarSign className="h-4 w-4 mr-2" />
                  Bank & Salary
                </TabsTrigger>
                <TabsTrigger value="documents" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <FileText className="h-4 w-4 mr-2" />
                  Documents
                </TabsTrigger>
                <TabsTrigger value="timeline" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <History className="h-4 w-4 mr-2" />
                  Timeline
                </TabsTrigger>
                {candidateData.isExpat && (
                  <TabsTrigger value="visa" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                    <Globe className="h-4 w-4 mr-2" />
                    Visa
                  </TabsTrigger>
                )}
                <TabsTrigger value="compliance" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Compliance
                </TabsTrigger>
                {candidateData.previousEmployment && (
                  <TabsTrigger value="previous-employment" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                    <Briefcase className="h-4 w-4 mr-2" />
                    Previous Employment
                  </TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="personal" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Personal Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Full Name</p>
                        <p className="font-medium text-gray-900">{candidateData.fullName}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Email Address</p>
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900 break-all">
                            {candidateData.email}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contact Number</p>
                        <div className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.contactNumber || "Not provided"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Nationality</p>
                        <p className="font-medium text-gray-900">
                          {candidateData.nationality || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">NIC/Passport</p>
                        <p className="font-medium text-gray-900">
                          {candidateData.nicOrPassport || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Work Location</p>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.workLocation || "N/A"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Address Information as separate card component */}
                <AddressInfoCard candidateData={candidateData} />
              </TabsContent>

              <TabsContent value="employment" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Employment Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employee ID</p>
                        <p className="font-medium text-gray-900">
                          {candidateData.employeeId || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Position</p>
                        <p className="font-medium text-gray-900">
                          {candidateData.positionAppliedFor || candidateData.designation || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division</p>
                        <div className="flex items-center gap-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.divisionCode || "N/A"}
                          </p>
                        </div>
                      </div>
                      {candidateData.subdivisionCode && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Sub Division</p>
                          <p className="font-medium text-gray-900">
                            {candidateData.subdivisionCode}
                          </p>
                        </div>
                      )}
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employment Type</p>
                        <p className="font-medium text-gray-900">
                          {candidateData.employmentType || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Candidate Type</p>
                        <p className="font-medium text-gray-900">
                          {candidateData.candidateType || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Start Date</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.commencementDate
                              ? formatDateOnly(candidateData.commencementDate)
                              : "TBD"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contract End Date</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.contractEndDate
                              ? formatDateOnly(candidateData.contractEndDate)
                              : "N/A"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Contact Tab */}
              <TabsContent value="contact" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Contact Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contact Number</p>
                        <div className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900 break-words">{candidateData.contactNumber || "N/A"}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Email Address</p>
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900 break-words">{candidateData.email || "N/A"}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Permanent Address</p>
                        <div className="flex items-start gap-2">
                          <MapPin className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                          <p className="font-medium text-gray-900 break-words">{formatAddress(candidateData.permanentAddress) || "N/A"}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Residential Address</p>
                        <div className="flex items-start gap-2">
                          <MapPin className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                          <p className="font-medium text-gray-900 break-words">{formatAddress(candidateData.residentialAddress) || "N/A"}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Country of Residence</p>
                        <div className="flex items-center gap-2">
                          <Globe className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900 break-words">{candidateData.countryOfResidence || "N/A"}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Province</p>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900 break-words">{candidateData.province || "N/A"}</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Bank & Salary Tab */}
              <TabsContent value="salary" className="space-y-4">
                <CandidateBankSalaryPanel candidate={candidateData} />
              </TabsContent>

              <TabsContent value="documents" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Document Status
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {candidateData.documents && candidateData.documents.length > 0 ? (
                        candidateData.documents.map((doc: CandidateDocument, index: number) => (
                          <div key={doc.id || index} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                            <div className="space-y-1">
                              <p className="text-sm font-medium text-gray-900">
                                {doc.documentType || `Document ${index + 1}`}
                              </p>
                              {doc.fileName && (
                                <p className="text-xs text-gray-500">{doc.fileName}</p>
                              )}
                              {doc.uploadedAt && (
                                <p className="text-xs text-gray-400">
                                  Uploaded: {formatDate(doc.uploadedAt)}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                              {getDocumentStatusBadge(doc)}
                              {doc.fileKey && (
                                <div className="flex gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-blue-600 border-blue-200 hover:bg-blue-50"
                                    onClick={() => viewFileByKey(doc.fileKey!)}
                                  >
                                    <Eye className="h-4 w-4 mr-1" />
                                    View
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-green-600 border-green-200 hover:bg-green-50"
                                    onClick={() => downloadFileByKey(doc.fileKey!, doc.fileName)}
                                  >
                                    <Download className="h-4 w-4 mr-1" />
                                    Download
                                  </Button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-8 text-gray-500">
                          <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                          <p>No documents uploaded</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="timeline" className="space-y-4">
                <TimelineTab timeline={workflowData?.timeline ?? []} data={candidateData as any} />
              </TabsContent>

              {/* Visa & Immigration Tab – expat only */}
              {candidateData.isExpat && (
                <TabsContent value="visa" className="space-y-4">
                  {candidateData.visaImmigration && candidateData.visaImmigration.length > 0 ? (
                    candidateData.visaImmigration.map((record, index) => (
                      <Card key={String(record.id ?? index)}>
                        <CardHeader>
                          <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                            <Globe className="h-5 w-5 text-gray-600" />
                            {getVisaRecordTitle(record, index)}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                          {getVisaSections(record).map((section) => (
                            <div key={section.title}>
                              <h4 className="text-sm font-medium text-gray-700 mb-3">{section.title}</h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {section.fields.map((item) => (
                                  <div key={item.label} className="space-y-1">
                                    <p className="text-sm text-gray-500">{item.label}</p>
                                    <p className="font-medium text-gray-900 break-words">{item.value}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    ))
                  ) : (
                    <Card>
                      <CardContent className="py-8 text-center text-gray-500">
                        <Globe className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                        <p>No visa immigration records found</p>
                      </CardContent>
                    </Card>
                  )}
                </TabsContent>
              )}

              <TabsContent value="compliance" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Verification & Compliance
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">{policeClearanceLabel(candidateData.isExpat)}</p>
                        {getBooleanBadge(
                          candidateData.policeClearanceCertificate || false,
                          "Submitted",
                          "Pending"
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">NIC/Passport</p>
                        {getBooleanBadge(
                          candidateData.isPassport || false,
                          "Submitted",
                          "Pending"
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division ER Mark</p>
                        {getBooleanBadge(
                          candidateData.divisionErMarkJoined || false,
                          "Joined",
                          "Pending"
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Onboarding Reviewed</p>
                        {getBooleanBadge(
                          candidateData.onBoardingReviewerConfirmed || false,
                          "Confirmed",
                          "Pending"
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {candidateData.previousEmployment && (
                <TabsContent value="previous-employment" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <Briefcase className="h-5 w-5 text-gray-600" />
                        Previous Employment Record
                      </CardTitle>
                      <p className="text-sm text-gray-500">
                        Full former-employment record for this rejoining candidate — visible only to
                        the assigned HRBP.
                      </p>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {Object.entries(candidateData.previousEmployment)
                          .filter(([key]) => !PREVIOUS_EMPLOYMENT_HIDDEN_FIELDS.has(key))
                          .map(([key, value]) => (
                            <div key={key} className="space-y-1">
                              <p className="text-sm text-gray-500">{formatFieldLabel(key)}</p>
                              <p className="font-medium text-gray-900 break-words">
                                {formatFieldValue(value)}
                              </p>
                            </div>
                          ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <FileText className="h-5 w-5 text-gray-600" />
                        Previous Employment Documents
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {(() => {
                        const docs =
                          (candidateData.previousEmployment as { documents?: PreviousEmploymentDocument[] })
                            .documents ?? [];
                        if (docs.length === 0) {
                          return (
                            <div className="text-center py-8 text-gray-500">
                              <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                              <p>No documents on file for this employee</p>
                            </div>
                          );
                        }
                        return (
                          <div className="space-y-3">
                            {docs.map((doc) => (
                              <div
                                key={doc.id}
                                className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
                              >
                                <div className="space-y-1">
                                  <p className="text-sm font-medium text-gray-900">
                                    {doc.documentType || "Document"}
                                  </p>
                                  <p className="text-xs text-gray-500">{doc.fileName}</p>
                                  {doc.uploadedAt && (
                                    <p className="text-xs text-gray-400">
                                      Uploaded: {formatDate(doc.uploadedAt)}
                                    </p>
                                  )}
                                </div>
                                {doc.fileKey && (
                                  <div className="flex gap-2">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-8 text-blue-600 border-blue-200 hover:bg-blue-50"
                                      onClick={() => viewFileByKey(doc.fileKey)}
                                    >
                                      <Eye className="h-4 w-4 mr-1" />
                                      View
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-8 text-green-600 border-green-200 hover:bg-green-50"
                                      onClick={() => downloadFileByKey(doc.fileKey, doc.fileName)}
                                    >
                                      <Download className="h-4 w-4 mr-1" />
                                      Download
                                    </Button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </CardContent>
                  </Card>
                </TabsContent>
              )}
            </Tabs>
          </>
        )}
      </div>
    </HrPageShell>
  );
}