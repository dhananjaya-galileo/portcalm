"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useBackNavigation } from "@/hooks/useBackNavigation";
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
  Globe,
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
  ClipboardCheck,
  FileCheck,
  ShieldCheck,
  IdCard,
  Plane,
  CreditCard,
  Award,
  Home,
  Flag,
  BookOpen,
  FileSignature,
  ArrowLeft,
  Target,
  Users,
  Eye,
  DollarSign,
} from "lucide-react";
import { downloadFileByKey, viewFileByKey } from "@/utils/download-file";
import { useHrbpHeadStore } from "@/store/hrbp-head/hrbpHeadStore";
import { CandidateBankSalaryPanel } from "@/components/modules/hrbp/ui/CandidateBankSalaryPanel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";
import CancelOrWithdrawSection from "@/components/common/onboarding-role/CancelOrWithdrawSection";
import RestoreApplicationSection from "@/components/common/onboarding-role/RestoreApplicationSection";

// Define proper interfaces based on API response
interface CandidateDocument {
  id: string;
  documentType: string;
  fileName: string;
  uploadedAt: string;
  isApproved?: boolean;
  fileKey?: string;
}

interface VisaImmigration {
  id: string;
  passportNumber: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportNationality: string;
  passportFullName: string;
  landingEndorsementType?: string;
  landingEndorsementIssuedDate?: string;
  entryVisaIssuedDate?: string;
  residenceVisaIssuedDate?: string;
  residenceVisaExpiryDate?: string;
  residenceVisaNumber?: string;
  healthCheckResultStatus?: string;
  arrivalDateToSriLanka?: string;
  documents?: CandidateDocument[];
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

// Expat-specific candidate data interface
interface ExpatCandidateData {
  // Contact, salary and bank details
  permanentAddress?: string;
  residentialAddress?: string;
  countryOfResidence?: string;
  province?: string;
  basicSalary?: string | number | null;
  epfEtfDeduction?: string | number | null;
  otherAllowance?: string | number | null;
  currencyType?: string | null;
  allowances?: { id?: string; allowanceType?: string; amount?: string | number; currencyType?: string }[];
  variablePays?: { id?: string; variableType?: string; amount?: string | number; currencyType?: string }[];
  bankName?: string | null;
  bankAccountNumber?: string | null;
  accountHolderName?: string | null;
  bankBranch?: string | null;
  bankCode?: string | null;
  branchCode?: string | null;
  swiftCode?: string | null;
  policeClearanceCertificate: boolean;
  id: string;
  employeeId: string;
  fullName: string;
  candidateName: string;
  email: string;
  contactNumber: string;
  designation?: string;
  positionAppliedFor?: string;
  divisionCode: string;
  divisionName?: string;
  subdivisionCode?: string;
  subdivisionName?: string;
  commencementDate?: string;
  contractEndDate?: string;
  employmentType: string;
  workLocation?: string;
  location?: string;
  
  // Expat-specific fields
  nationality?: string;
  countryOfOrigin?: string;
  isExpat: boolean;
  nicOrPassport?: string;
  
  // Visa Immigration data
  visaImmigration?: VisaImmigration[];
  
  // Document verification flags
  passportDoc?: boolean;
  visaDoc?: boolean;
  workPermitDoc?: boolean;
  medicalInsuranceDoc?: boolean;
  accommodationDoc?: boolean;
  
  // Status flags
  divisionErMarkJoined?: boolean;
  onBoardingReviewerConfirmed?: boolean;
  documents?: CandidateDocument[];
  
  // Additional fields
  candidateType?: 'LOCAL' | 'EXPAT';
  stage?: string;
  status?: string;
  daysUntilStart?: number;
  currentStepOrder?: number;
}

interface ApiWorkflowData {
  status?: string;
  currentStepOrder?: number;
  timeline?: WorkflowItem[];
}

export default function ExpatOnboardingCandidateDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const {
    selectedCandidate,
    candidateWorkflow,
    loading,
    error,
    fetchCandidateById,
    fetchCandidateWorkflow,
    clearError,
    clearSelectedCandidate
  } = useHrbpHeadStore();

  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // Fetch candidate details and workflow using the new store methods
  useEffect(() => {
    if (id) {
      fetchCandidateById(id);
      fetchCandidateWorkflow(id);
    }
    
    // Cleanup on unmount
    return () => {
      clearSelectedCandidate();
    };
  }, [id, fetchCandidateById, fetchCandidateWorkflow, clearSelectedCandidate]);

  const handleBack = useBackNavigation("/hrbp-head/onboarding/expat");

  const handleRefresh = () => {
    fetchCandidateById(id);
    fetchCandidateWorkflow(id);
  };

  const handleSuccess = (message: string) => {
    setSuccessMessage(message);
    setShowSuccessAlert(true);
    setTimeout(() => {
      handleBack();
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

  // Calculate days until start
  const calculateDaysUntilStart = () => {
    const candidateData = selectedCandidate as unknown as ExpatCandidateData;
    if (!candidateData?.commencementDate) return undefined;
    
    const startDate = new Date(candidateData.commencementDate);
    const today = new Date();
    const diffTime = startDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Calculate visa validity days
  const calculateVisaValidity = (expiryDate?: string) => {
    if (!expiryDate) return undefined;
    
    const expiry = new Date(expiryDate);
    const today = new Date();
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Get candidate type badge
  const getCandidateTypeBadge = () => {
    const candidateData = selectedCandidate as unknown as ExpatCandidateData;
    if (candidateData?.isExpat) {
      return <Badge className="bg-purple-100 text-purple-800 border-purple-200">EXPAT</Badge>;
    } else {
      return <Badge className="bg-green-100 text-green-800 border-green-200">LOCAL</Badge>;
    }
  };

  // Get stage from workflow status
  const getCandidateStage = () => {
    if (selectedCandidate && 'stage' in selectedCandidate) return (selectedCandidate as any).stage;
    
    const workflowData = candidateWorkflow as unknown as ApiWorkflowData;
    if (!workflowData?.status) return "ON HOLD";
    
    const status = workflowData.status;
    const stepOrder = workflowData.currentStepOrder || 0;
    
    if (status === "APPROVED" && stepOrder >= 6) {
      return "ONBOARDING COMPLETED";
    } else if (status === "APPROVED" && stepOrder >= 5) {
      return "VISA PROCESSING";
    } else if (status === "APPROVED") {
      return "DOCUMENT SUBMISSION";
    } else if (status === "PENDING") {
      return "INTERVIEW SCHEDULED";
    }
    
    return "ON HOLD";
  };

  // Get candidate status
  const getCandidateStatus = () => {
    return (selectedCandidate && 'status' in selectedCandidate) 
      ? (selectedCandidate as any).status 
      : "PENDING";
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
      case "VISA PROCESSING":
        return "bg-indigo-100 text-indigo-800 border-indigo-200";
      case "MOBILIZATION":
        return "bg-amber-100 text-amber-800 border-amber-200";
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

  // Get status badge color
  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE":
        return "bg-green-100 text-green-800 border-green-200";
      case "INACTIVE":
        return "bg-red-100 text-red-800 border-red-200";
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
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

  // Get visa status badge color
  const getVisaStatusColor = (status?: string) => {
    switch (status?.toUpperCase()) {
      case "APPROVED":
        return "bg-green-100 text-green-800 border-green-200";
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "EXPIRED":
        return "bg-red-100 text-red-800 border-red-200";
      case "EXPIRING_SOON":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "VALID":
        return "bg-green-100 text-green-800 border-green-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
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
        return <Clock className="h-4 w-4 mr-1" />;
      default:
        return null;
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
      return doc.isApproved ? (
        <Badge className="bg-green-100 text-green-800 border-green-200">Approved</Badge>
      ) : (
        <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending Review</Badge>
      );
    } else {
      return <Badge className="bg-gray-100 text-gray-800 border-gray-200">Not Uploaded</Badge>;
    }
  };

  const workflowData = candidateWorkflow as unknown as ApiWorkflowData;

  // Extract candidate data
  const candidateData = selectedCandidate as unknown as ExpatCandidateData;
  const visaData = candidateData?.visaImmigration?.[0];
  const daysUntilStart = calculateDaysUntilStart();
  const visaValidityDays = calculateVisaValidity(visaData?.passportDateExpiry);
  const candidateStage = getCandidateStage();
  const candidateStatus = getCandidateStatus();
  const stepOrder = typeof candidateData?.currentStepOrder === 'number' ? candidateData.currentStepOrder : 0;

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

  if (!candidateData && !loading) {
    return (
      <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
        {/* Empty state */}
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
              onClick={handleBack}
              className="bg-linear-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white"
            >
              Go Back to Expat Onboarding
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
                  <div className="h-16 w-16 rounded-full bg-linear-to-br from-indigo-100 to-purple-50 flex items-center justify-center">
                    {candidateData.isExpat ? (
                      <Globe className="h-8 w-8 text-indigo-600" />
                    ) : (
                      <Users className="h-8 w-8 text-green-600" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-2xl font-bold text-gray-900">
                        {candidateData.fullName}
                      </h1>
                      {getCandidateTypeBadge()}
                    </div>
                    <p className="text-gray-600 text-sm mt-1">
                      {candidateData.positionAppliedFor || candidateData.designation || "N/A"}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2">
                      <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-sm">
                        <Hash className="h-3 w-3" />
                        {candidateData.employeeId || candidateData.id?.slice(0, 8)}
                      </Badge>
                      {/* <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getStageColor(
                          candidateStage
                        )}`}
                      >
                        {candidateStage}
                      </Badge> */}
                      {/* <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(
                          candidateStatus
                        )}`}
                      >
                        {getStatusIcon(candidateStatus)}
                        {candidateStatus}
                      </Badge> */}
                      {/* <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border-indigo-200 text-sm">
                        <Target className="h-3 w-3" />
                        Step {stepOrder}
                      </Badge> */}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={handleRefresh}
                    className="border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                  >
                    Refresh
                  </Button>
                  {/* <Button className="bg-indigo-600 hover:bg-indigo-700 text-white">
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
              redirectOnSuccess="/hrbp-head/onboarding/expat"
            />

            <RestoreApplicationSection
              candidateId={id}
              candidateName={candidateData.candidateName || candidateData.fullName}
              status={candidateData.status}
              onSuccess={handleRefresh}
              redirectOnSuccess="/hrbp-head/onboarding/expat"
            />

            {/* Main Content Tabs */}
            <Tabs defaultValue="personal" className="space-y-4">
              <TabsList className="bg-white border border-gray-200 flex flex-wrap h-auto p-1">
                <TabsTrigger value="personal" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
                  <User className="h-4 w-4 mr-2" />
                  Personal Info
                </TabsTrigger>
                <TabsTrigger value="employment" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
                  <Briefcase className="h-4 w-4 mr-2" />
                  Employment
                </TabsTrigger>
                <TabsTrigger value="contact" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
                  <Mail className="h-4 w-4 mr-2" />
                  Contact
                </TabsTrigger>
                <TabsTrigger value="salary" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
                  <DollarSign className="h-4 w-4 mr-2" />
                  Bank & Salary
                </TabsTrigger>
                <TabsTrigger value="visa" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
                  <CreditCard className="h-4 w-4 mr-2" />
                  Visa & Passport
                </TabsTrigger>
                <TabsTrigger value="documents" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
                  <FileText className="h-4 w-4 mr-2" />
                  Documents
                </TabsTrigger>
                <TabsTrigger value="timeline" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
                  <History className="h-4 w-4 mr-2" />
                  Timeline
                </TabsTrigger>
                <TabsTrigger value="compliance" className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700">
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
                        <div className="flex items-center gap-2">
                          <Flag className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.nationality || visaData?.passportNationality || "N/A"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Work Location</p>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.workLocation || candidateData.location || "N/A"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Candidate Type</p>
                        <div className="flex items-center gap-2">
                          {candidateData.isExpat ? (
                            <Globe className="h-4 w-4 text-purple-400" />
                          ) : (
                            <Users className="h-4 w-4 text-green-400" />
                          )}
                          <p className="font-medium text-gray-900">
                            {candidateData.isExpat ? "Expatriate" : "Local"}
                          </p>
                        </div>
                      </div>
                      {candidateData.countryOfOrigin && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Country of Origin</p>
                          <p className="font-medium text-gray-900">{candidateData.countryOfOrigin}</p>
                        </div>
                      )}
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
                        <div className="flex items-center gap-2">
                          <Briefcase className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.positionAppliedFor || candidateData.designation || "N/A"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division</p>
                        <div className="flex items-center gap-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {candidateData.divisionName || candidateData.divisionCode || "N/A"}
                          </p>
                        </div>
                      </div>
                      {candidateData.subdivisionCode && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Sub Division Code</p>
                          <p className="font-medium text-gray-900">{candidateData.subdivisionCode}</p>
                        </div>
                      )}
                      {candidateData.subdivisionName && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Sub Division Name</p>
                          <p className="font-medium text-gray-900">{candidateData.subdivisionName}</p>
                        </div>
                      )}
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employment Type</p>
                        <p className="font-medium text-gray-900">{candidateData.employmentType || "N/A"}</p>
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
                      {visaData?.arrivalDateToSriLanka && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Arrival Date to Sri Lanka</p>
                          <div className="flex items-center gap-2">
                            <Plane className="h-4 w-4 text-gray-400" />
                            <p className="font-medium text-gray-900">
                              {formatDateOnly(visaData.arrivalDateToSriLanka)}
                            </p>
                          </div>
                        </div>
                      )}
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Workflow Status</p>
                        <Badge className={`${getStatusColor(workflowData?.status || "PENDING")}`}>
                          {workflowData?.status || "PENDING"}
                        </Badge>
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

              <TabsContent value="visa" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Passport & Visa Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {visaData ? (
                      <div className="space-y-6">
                        {/* Passport Information */}
                        <div>
                          <h3 className="text-md font-medium text-gray-700 mb-3 flex items-center gap-2">
                            <IdCard className="h-4 w-4 text-indigo-600" />
                            Passport Details
                          </h3>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-1">
                              <p className="text-sm text-gray-500">Passport Number</p>
                              <p className="font-medium text-gray-900">
                                {visaData.passportNumber || candidateData.nicOrPassport || "N/A"}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="text-sm text-gray-500">Passport Full Name</p>
                              <p className="font-medium text-gray-900">
                                {visaData.passportFullName || "N/A"}
                              </p>
            </div>
                            <div className="space-y-1">
                              <p className="text-sm text-gray-500">Place Issued</p>
                              <p className="font-medium text-gray-900">
                                {visaData.passportPlaceIssued || "N/A"}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="text-sm text-gray-500">Date Issued</p>
                              <p className="font-medium text-gray-900">
                                {visaData.passportDateIssued ? formatDateOnly(visaData.passportDateIssued) : "N/A"}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="text-sm text-gray-500">Passport Expiry</p>
                              {visaData.passportDateExpiry ? (
                                <div>
                                  <p className="font-medium text-gray-900">
                                    {formatDateOnly(visaData.passportDateExpiry)}
                                  </p>
                                  <Badge className={`mt-1 ${getVisaStatusColor(
                                    new Date(visaData.passportDateExpiry) < new Date() ? 'EXPIRED' : 'VALID'
                                  )}`}>
                                    {new Date(visaData.passportDateExpiry) < new Date() ? 'Expired' : 'Valid'}
                                  </Badge>
                                </div>
                              ) : (
                                <p className="font-medium text-gray-900">N/A</p>
                              )}
                            </div>
                            <div className="space-y-1">
                              <p className="text-sm text-gray-500">Passport Nationality</p>
                              <p className="font-medium text-gray-900">
                                {visaData.passportNationality || "N/A"}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Landing Endorsement / Entry Visa */}
                        {(visaData.landingEndorsementIssuedDate || visaData.entryVisaIssuedDate) && (
                          <div className="pt-4 border-t border-gray-100">
                            <h3 className="text-md font-medium text-gray-700 mb-3 flex items-center gap-2">
                              <CreditCard className="h-4 w-4 text-indigo-600" />
                              Entry Visa / Landing Endorsement
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              {visaData.landingEndorsementType && (
                                <div className="space-y-1">
                                  <p className="text-sm text-gray-500">Type</p>
                                  <p className="font-medium text-gray-900">{visaData.landingEndorsementType}</p>
                                </div>
                              )}
                              {visaData.landingEndorsementIssuedDate && (
                                <div className="space-y-1">
                                  <p className="text-sm text-gray-500">Issued Date</p>
                                  <p className="font-medium text-gray-900">
                                    {formatDateOnly(visaData.landingEndorsementIssuedDate)}
                                  </p>
                                </div>
                              )}
                              {visaData.entryVisaIssuedDate && (
                                <div className="space-y-1">
                                  <p className="text-sm text-gray-500">Entry Visa Date</p>
                                  <p className="font-medium text-gray-900">
                                    {formatDateOnly(visaData.entryVisaIssuedDate)}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Residence Visa */}
                        {visaData.residenceVisaIssuedDate && (
                          <div className="pt-4 border-t border-gray-100">
                            <h3 className="text-md font-medium text-gray-700 mb-3 flex items-center gap-2">
                              <BookOpen className="h-4 w-4 text-indigo-600" />
                              Residence Visa
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <div className="space-y-1">
                                <p className="text-sm text-gray-500">Visa Number</p>
                                <p className="font-medium text-gray-900">
                                  {visaData.residenceVisaNumber || "N/A"}
                                </p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-sm text-gray-500">Issued Date</p>
                                <p className="font-medium text-gray-900">
                                  {formatDateOnly(visaData.residenceVisaIssuedDate)}
                                </p>
                              </div>
                              {visaData.residenceVisaExpiryDate && (
                                <div className="space-y-1">
                                  <p className="text-sm text-gray-500">Expiry Date</p>
                                  <div>
                                    <p className="font-medium text-gray-900">
                                      {formatDateOnly(visaData.residenceVisaExpiryDate)}
                                    </p>
                                    <Badge className={`mt-1 ${getVisaStatusColor(
                                      new Date(visaData.residenceVisaExpiryDate) < new Date() ? 'EXPIRED' : 'VALID'
                                    )}`}>
                                      {new Date(visaData.residenceVisaExpiryDate) < new Date() ? 'Expired' : 'Valid'}
                                    </Badge>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Health Check */}
                        {visaData.healthCheckResultStatus && (
                          <div className="pt-4 border-t border-gray-100">
                            <h3 className="text-md font-medium text-gray-700 mb-3 flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 text-indigo-600" />
                              Health Check
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-1">
                                <p className="text-sm text-gray-500">Status</p>
                                <Badge className={getVisaStatusColor(visaData.healthCheckResultStatus)}>
                                  {visaData.healthCheckResultStatus}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        <CreditCard className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                        <p>No visa or passport information available</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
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
                      {/* Passport Document */}
                      <div className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                        <div className="flex items-center gap-3">
                          <IdCard className="h-5 w-5 text-gray-500" />
                          <div>
                            <p className="text-sm font-medium text-gray-900">Passport</p>
                            <p className="text-xs text-gray-500">Copy of passport</p>
                          </div>
                        </div>
                        {getBooleanBadge(!!visaData?.passportNumber, "Submitted", "Pending")}
                      </div>

                      {/* Additional Documents from API */}
                      {candidateData.documents?.map((doc: CandidateDocument, index: number) => (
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
                      ))}

                      {!candidateData.documents?.length && !visaData?.passportNumber && (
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
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Passport Verification</p>
                          {getBooleanBadge(!!visaData?.passportNumber, "Verified", "Pending")}
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Visa Verification</p>
                          {getBooleanBadge(!!visaData?.residenceVisaIssuedDate, "Verified", "Pending")}
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Health Check</p>
                          {getBooleanBadge(visaData?.healthCheckResultStatus === "APPROVED", "Cleared", "Pending")}
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Attested Police Clearance</p>
                          {getBooleanBadge(candidateData.policeClearanceCertificate || false, "Verified", "Pending")}
                        </div>
                      </div>
                      
                      {(candidateData.divisionErMarkJoined || candidateData.onBoardingReviewerConfirmed) && (
                        <div className="pt-4 border-t border-gray-100">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {candidateData.divisionErMarkJoined && (
                              <div className="space-y-1">
                                <p className="text-sm text-gray-500">Division ER Mark</p>
                                {getBooleanBadge(true, "Joined", "Pending")}
                              </div>
                            )}
                            {candidateData.onBoardingReviewerConfirmed && (
                              <div className="space-y-1">
                                <p className="text-sm text-gray-500">Onboarding Review</p>
                                {getBooleanBadge(true, "Confirmed", "Pending")}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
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