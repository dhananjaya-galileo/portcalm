"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { canGoBack } from "@/hooks/useBackNavigation";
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
  FileCheck,
  ShieldCheck,
  ArrowLeft,
  Target,
  Globe,
  Home,
  ChevronRight,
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

// Define proper interfaces based on HRBP Head store
interface CandidateDocument {
  id: string;
  documentType: string;
  fileName: string;
  uploadedAt: string;
  status?: string;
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
  id: string;
  employeeId: string;
  candidateName: string;
  fullName?: string;
  email: string;
  contactNumber: string;
  designation?: string;
  positionAppliedFor?: string;
  division: string;
  divisionCode?: string;
  subdivisionCode?: string;
  subdivisionName?: string;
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
  currentRole: string;
  candidateType: string;
  currentStepOrder: number;
  createdAt?: string;
  updatedAt?: string;
  isExpat?: boolean; // Add isExpat field
}

interface ApiWorkflowData {
  status?: string;
  currentStepOrder?: number;
  timeline?: WorkflowItem[];
}

export default function OnboardingCandidateDetailsPage() {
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
    clearError 
  } = useHrbpHeadStore();

  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // Fetch candidate details and workflow
  useEffect(() => {
    if (id) {
      fetchCandidateById(id);
      fetchCandidateWorkflow(id);
    }
  }, [id, fetchCandidateById, fetchCandidateWorkflow]);

  const handleBack = () => {
    // Prefer browser history (preserves the list's URL-backed filters);
    // fall back to the correct type-specific list for a direct/deep link.
    if (canGoBack()) {
      router.back();
      return;
    }
    const candidateData = selectedCandidate as unknown as ApiCandidateData;
    if (candidateData?.isExpat) {
      router.push("/hrbp-head/onboarding/expat");
    } else {
      router.push("/hrbp-head/onboarding/local");
    }
  };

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

  // Get stage badge color based on HRBP Head status
  const getStageColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "COMPLETED":
        return "bg-green-100 text-green-800 border-green-200";
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      case "APPROVED":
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
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "COMPLETED":
        return "bg-green-100 text-green-800 border-green-200";
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      case "APPROVED":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get role badge color
  const getRoleColor = (role: string) => {
    switch (role?.toUpperCase()) {
      case "DIVISION_ER":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "HRBP_HEAD":
        return "bg-indigo-100 text-indigo-800 border-indigo-200";
      case "HRBP":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "CANDIDATE":
        return "bg-green-100 text-green-800 border-green-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "IN_PROGRESS":
        return <Clock className="h-4 w-4 mr-1" />;
      case "COMPLETED":
        return <CheckCircle className="h-4 w-4 mr-1" />;
      case "PENDING":
        return <Clock className="h-4 w-4 mr-1" />;
      case "REJECTED":
        return <XSquare className="h-4 w-4 mr-1" />;
      case "APPROVED":
        return <CheckCircle className="h-4 w-4 mr-1" />;
      default:
        return null;
    }
  };

  // Get candidate type based on isExpat flag
  const getCandidateTypeFromIsExpat = (isExpat?: boolean): string => {
    return isExpat ? "EXPAT" : "LOCAL";
  };

  // Get candidate type icon and color based on isExpat flag
  const getCandidateTypeInfo = (isExpat?: boolean) => {
    if (isExpat) {
      return {
        icon: <Globe className="h-8 w-8 text-indigo-600" />,
        bg: "bg-indigo-100",
        color: "text-indigo-600",
        badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
        label: "Expat"
      };
    } else {
      return {
        icon: <Home className="h-8 w-8 text-green-600" />,
        bg: "bg-green-100",
        color: "text-green-600",
        badge: "bg-green-100 text-green-800 border-green-200",
        label: "Local"
      };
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
    const isSubmitted = !!doc.fileName && doc.status !== "PENDING";
    
    if (isSubmitted) {
      return <Badge className="bg-green-100 text-green-800 border-green-200">Submitted</Badge>;
    } else {
      return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending</Badge>;
    }
  };

  const workflowData = candidateWorkflow as unknown as ApiWorkflowData;

  // Extract candidate data
  const candidateData = selectedCandidate as unknown as ApiCandidateData;
  const stepOrder = typeof candidateData?.currentStepOrder === 'number' ? candidateData.currentStepOrder : 0;
  const candidateTypeInfo = getCandidateTypeInfo(candidateData?.isExpat);
  const candidateTypeDisplay = getCandidateTypeFromIsExpat(candidateData?.isExpat);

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
                  <div className={`h-16 w-16 rounded-full ${candidateTypeInfo.bg} flex items-center justify-center`}>
                    {candidateTypeInfo.icon}
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                      {candidateData.candidateName || candidateData.fullName}
                    </h1>
                    <p className="text-gray-600 text-sm mt-1">
                      {candidateData.positionAppliedFor || candidateData.designation || "N/A"}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2">
                      <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-sm">
                        <Hash className="h-3 w-3" />
                        {candidateData.employeeId || candidateData.id?.slice(0, 8)}
                      </Badge>
                      
                      {/* Show candidate type badge based on isExpat flag */}
                      <Badge className={candidateTypeInfo.badge}>
                        {candidateTypeInfo.label}
                      </Badge>
                      
                      {/* Commented out badges as in original */}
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
              redirectOnSuccess={
                candidateData?.isExpat
                  ? "/hrbp-head/onboarding/expat"
                  : "/hrbp-head/onboarding/local"
              }
            />

            <RestoreApplicationSection
              candidateId={id}
              candidateName={candidateData.candidateName || candidateData.fullName}
              status={candidateData.status}
              onSuccess={handleRefresh}
              redirectOnSuccess={
                candidateData?.isExpat
                  ? "/hrbp-head/onboarding/expat"
                  : "/hrbp-head/onboarding/local"
              }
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
                        <p className="font-medium text-gray-900">{candidateData.candidateName || candidateData.fullName}</p>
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
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Candidate Type</p>
                        <Badge className={candidateTypeInfo.badge}>
                          {candidateTypeInfo.label}
                        </Badge>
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
                            {candidateData.division || candidateData.divisionCode || "N/A"}
                          </p>
                        </div>
                      </div>
                      {candidateData.subdivisionCode && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Sub Division Code</p>
                          <p className="font-medium text-gray-900">
                            {candidateData.subdivisionCode}
                          </p>
                        </div>
                      )}

                       {candidateData.subdivisionName && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Sub Division Name</p>
                          <p className="font-medium text-gray-900">
                            {candidateData.subdivisionName}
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
                        <Badge className={candidateTypeInfo.badge}>
                          {candidateTypeInfo.label}
                        </Badge>
                      </div>
                      {/* <div className="space-y-1">
                        <p className="text-sm text-gray-500">Current Role</p>
                        <Badge className={getRoleColor(candidateData.currentRole)}>
                          {candidateData.currentRole?.replace('_', ' ')}
                        </Badge>
                      </div> */}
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
                      {/* <div className="space-y-1">
                        <p className="text-sm text-gray-500">Current Step</p>
                        <Badge className="bg-blue-100 text-blue-800 border-blue-200">
                          Step {stepOrder}
                        </Badge>
                      </div> */}
                      {/* <div className="space-y-1">
                        <p className="text-sm text-gray-500">Workflow Status</p>
                        <Badge className={getStatusColor(candidateData.status)}>
                          {candidateData.status?.replace('_', ' ')}
                        </Badge>
                      </div> */}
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