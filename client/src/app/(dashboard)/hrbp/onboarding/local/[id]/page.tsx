"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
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
  XSquare,
  Hash,
  Download,
  History,
  MapPin,
  UserPlus,
  ShieldCheck,
  ArrowLeft,
  Target,
  Eye,
  Globe,
  DollarSign,
} from "lucide-react";
import { downloadFileByKey, viewFileByKey } from "@/utils/download-file";
import { useHrbpStore } from "@/store/hrbp/hrbpStore";
import { CandidateBankSalaryPanel } from "@/components/modules/hrbp/ui/CandidateBankSalaryPanel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";
import { StatusColumnBadge } from "@/components/modules/hrbp/utils/onboardingStatusColumns";
import CancelOrWithdrawSection from "@/components/common/onboarding-role/CancelOrWithdrawSection";
import RestoreApplicationSection from "@/components/common/onboarding-role/RestoreApplicationSection";

// Define proper interfaces based on API response
interface CandidateDocument {
  id: string;
  documentType: string;
  fileName: string;
  uploadedAt: string;
  fileKey?: string;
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

// Type assertion for the API response
interface ApiCandidateData {
  id: string;
  // Contact / address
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
  employeeId: string;
  fullName: string;
  candidateName?: string;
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
  joiningDate?: string;
  onBoardingReviewerConfirmed?: boolean;
  documents?: CandidateDocument[];
  status: string;
  stage?: string;
  candidateType?: string;
  currentStepOrder?: number;
}

interface ApiWorkflowData {
  status?: string;
  currentStepOrder?: number;
  currentRole?: string | null;
  // Same values as the Local / Expat list table and Excel export
  offerLetterStatus?: string | null;
  onboardingStatus?: string | null;
  timeline?: WorkflowItem[];
}

export default function OnboardingCandidateDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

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

  const handleBack = () => {
    router.push("/hrbp/onboarding/local");
  };

  const handleRefresh = () => {
    fetchOnboardingCandidateById(id);
    fetchOnboardingWorkflow(id);
  };

  const handleSuccess = (message: string) => {
    setSuccessMessage(message);
    setShowSuccessAlert(true);
    setTimeout(() => {
      router.push("/hrbp/onboarding/local");
      router.refresh();
    }, 2000);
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

  // Calculate days until start - use type assertion
  const calculateDaysUntilStart = () => {
    const candidateData = selectedOnboardingCandidate as unknown as ApiCandidateData;
    if (!candidateData?.commencementDate) return undefined;

    const startDate = new Date(candidateData.commencementDate);
    const today = new Date();
    const diffTime = startDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return diffDays;
  };

  // Get candidate status from the onboarding form status
  const getCandidateStatus = () => {
    const workflowData = onboardingWorkflow as unknown as ApiWorkflowData;
    return workflowData?.status || "PENDING";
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


  // Get boolean badge
  const getBooleanBadge = (
    value: boolean,
    trueLabel = "Yes",
    falseLabel = "No"
  ) => {
    return value ? (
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

  // Extract candidate data - use type assertion
  const candidateData = selectedOnboardingCandidate as unknown as ApiCandidateData;
  const daysUntilStart = calculateDaysUntilStart();
  const candidateStatus = getCandidateStatus();
  // Role the onboarding form is currently waiting on (only while still in the workflow)
  const isWorkflowOpen = candidateStatus === "PENDING" || candidateStatus === "IN_PROGRESS";
  const pendingAtRole = isWorkflowOpen && workflowData?.currentRole
    ? workflowData.currentRole.replace(/_/g, " ")
    : null;

  if (loading && !candidateData) {
    return (
      <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
          <Skeleton className="h-64 w-full rounded-xl bg-gray-200" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-96 rounded-xl bg-gray-200" />
            <Skeleton className="h-96 rounded-xl bg-gray-200" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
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
              onClick={() => router.push("/hrbp/onboarding/local")}
              className="bg-linear-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
            >
              Go Back to Onboarding List
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6 pb-32">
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
                      <StatusColumnBadge size="lg" label="Offer Letter" value={workflowData?.offerLetterStatus} />
                      <StatusColumnBadge size="lg" label="Onboarding" value={workflowData?.onboardingStatus} />
                      {pendingAtRole && (
                        <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 border-purple-200 text-sm">
                          <Target className="h-3 w-3" />
                          Pending at: {pendingAtRole}
                        </Badge>
                      )}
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
                  {/* <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                    <Download className="h-4 w-4 mr-2" />
                    Export Details
                  </Button> */}
                </div>
              </div>
            </div>

            <CancelOrWithdrawSection
              candidateId={id}
              candidateName={candidateData.candidateName || candidateData.fullName}
              status={candidateData.status}
              onSuccess={handleRefresh}
              redirectOnSuccess="/hrbp/onboarding/local"
            />

            <RestoreApplicationSection
              candidateId={id}
              candidateName={candidateData.candidateName || candidateData.fullName}
              status={candidateData.status}
              onSuccess={handleRefresh}
              redirectOnSuccess="/hrbp/onboarding/local"
            />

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
                <TabsTrigger value="compliance" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Compliance
                </TabsTrigger>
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
                        <p className="text-sm text-gray-500">Employee ID</p>
                        <p className="font-medium text-gray-900">
                          {candidateData.employeeId || "N/A"}
                        </p>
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
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Pending At</p>
                        {pendingAtRole ? (
                          <Badge className="bg-blue-100 text-blue-800 border-blue-200">
                            {pendingAtRole}
                          </Badge>
                        ) : (
                          <p className="font-medium text-gray-900">—</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">SLA Status</p>
                        <Badge className={`${getSLAColor(daysUntilStart)}`}>
                          {daysUntilStart !== undefined
                            ? daysUntilStart <= 0
                              ? `Overdue by ${Math.abs(daysUntilStart)} days`
                              : `${daysUntilStart} days left`
                            : "Not set"}
                        </Badge>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Offer Letter Status</p>
                        <StatusColumnBadge value={workflowData?.offerLetterStatus} />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Onboarding Status</p>
                        <StatusColumnBadge value={workflowData?.onboardingStatus} />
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
                        <p className="text-sm text-gray-500">Police Clearance</p>
                        {getBooleanBadge(
                          candidateData.policeClearanceCertificate || false,
                          "Submitted",
                          "Pending"
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">NIC/Passport</p>
                        {getBooleanBadge(
                          candidateData.nicOrPassportDoc || false,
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
            </Tabs>
          </>
        )}
      </div>
    </div>
  );
}