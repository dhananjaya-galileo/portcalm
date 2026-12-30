"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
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
  Target,
} from "lucide-react";
import { useHrbpStore } from "@/store/hrbp/hrbpStore";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";

// Define proper interfaces based on API response
interface CandidateDocument {
  id: string;
  documentType: string;
  fileName: string;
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

// Type assertion for the API response
interface ApiCandidateData {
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
    router.push("/hrbp/onboarding");
  };

  const handleRefresh = () => {
    fetchOnboardingCandidateById(id);
    fetchOnboardingWorkflow(id);
  };

  const handleSuccess = (message: string) => {
    setSuccessMessage(message);
    setShowSuccessAlert(true);
    setTimeout(() => {
      router.push("/hrbp/onboarding");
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

  // Get stage from workflow status - use type assertion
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

  // Get candidate status
  const getCandidateStatus = () => {
    if (!selectedOnboardingCandidate) return "PENDING";
    return "ACTIVE";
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
              onClick={() => router.push("/hrbp/onboarding")}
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
                      <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getStageColor(
                          candidateStage
                        )}`}
                      >
                        {candidateStage}
                      </Badge>
                      <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(
                          candidateStatus
                        )}`}
                      >
                        {getStatusIcon(candidateStatus)}
                        {candidateStatus}
                      </Badge>
                      <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 border-purple-200 text-sm">
                        <Target className="h-3 w-3" />
                        Step {stepOrder}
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
                  {/* <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                    <Download className="h-4 w-4 mr-2" />
                    Export Details
                  </Button> */}
                </div>
              </div>
            </div>

            {/* Main Content Tabs */}
            <Tabs defaultValue="personal" className="space-y-4">
              <TabsList className="bg-white border border-gray-200">
                <TabsTrigger value="personal" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <User className="h-4 w-4 mr-2" />
                  Personal Info
                </TabsTrigger>
                <TabsTrigger value="employment" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <Briefcase className="h-4 w-4 mr-2" />
                  Employment Details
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
                        <p className="text-sm text-gray-500">Current Step</p>
                        <Badge className="bg-blue-100 text-blue-800 border-blue-200">
                          Step {stepOrder}
                        </Badge>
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
                        <p className="text-sm text-gray-500">Workflow Status</p>
                        <Badge className={`${getStatusColor(workflowData?.status || "PENDING")}`}>
                          {workflowData?.status || "PENDING"}
                        </Badge>
                      </div>
                    </div>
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
                            {getDocumentStatusBadge(doc)}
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