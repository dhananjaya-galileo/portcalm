"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useBackNavigation } from "@/hooks/useBackNavigation";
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
  Edit,
  Hash,
  Download,
  MapPin,
  UserPlus,
  DollarSign,
  FileCheck,
  ShieldCheck,
  Send,
  Eye,
  RefreshCw,
  ArrowLeft,
  Target,
  History,
} from "lucide-react";
import { useHrbpStore } from "@/store/hrbp/hrbpStore";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";

// Define proper interfaces based on API response
interface OfferDocument {
  id: string;
  documentType: string;
  fileName: string;
  uploadedAt: string;
  fileUrl?: string;
}

interface OfferWorkflowItem {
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

interface ApiOfferData {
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
  offerLetterStatus?: string;
  offerLetterSentDate?: string;
  offerLetterExpiryDate?: string;
  daysUntilExpiry?: number;
  salaryOffered?: number;
  expectedJoiningDate?: string;
  assignedHrbp?: string;
  remarks?: string;
  documents?: OfferDocument[];
  policeClearanceCertificate?: boolean;
  nicOrPassportDoc?: boolean;
  divisionErMarkJoined?: boolean;
  onBoardingReviewerConfirmed?: boolean;
  status: string;
  stage?: string;
  candidateType?: string;
  currentStepOrder?: number;
}

interface ApiWorkflowData {
  status?: string;
  currentStepOrder?: number;
  timeline?: OfferWorkflowItem[];
}

export default function PendingOfferDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const handleBack = useBackNavigation("/hrbp/offers");

  const { 
    selectedOfferCandidate,
    onboardingWorkflow,
    loading, 
    error, 
    fetchOfferCandidateById,
    fetchOnboardingWorkflow,
    clearError 
  } = useHrbpStore();

  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Fetch candidate details and workflow
  useEffect(() => {
    if (id) {
      fetchOfferCandidateById(id);
      fetchOnboardingWorkflow(id);
    }
  }, [id, fetchOfferCandidateById, fetchOnboardingWorkflow]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([
      fetchOfferCandidateById(id),
      fetchOnboardingWorkflow(id)
    ]);
    setIsRefreshing(false);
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

  // Calculate days until expiry
  const calculateDaysUntilExpiry = () => {
    const offerData = selectedOfferCandidate as unknown as ApiOfferData;
    if (!offerData?.offerLetterExpiryDate) return undefined;
    
    const expiryDate = new Date(offerData.offerLetterExpiryDate);
    const today = new Date();
    const diffTime = expiryDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return diffDays;
  };

  // Get offer status
  const getOfferStatus = () => {
    const offerData = selectedOfferCandidate as unknown as ApiOfferData;
    return offerData?.offerLetterStatus || "PENDING";
  };

  // Get offer status badge color
  const getOfferStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "SENT":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "VIEWED":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "ACCEPTED":
        return "bg-green-100 text-green-800 border-green-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      case "EXPIRED":
        return "bg-gray-100 text-gray-800 border-gray-200";
      case "COUNTER_OFFER":
        return "bg-amber-100 text-amber-800 border-amber-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get expiry badge color
  const getExpiryColor = (daysUntilExpiry?: number) => {
    if (!daysUntilExpiry) return "bg-gray-100 text-gray-800 border-gray-200";
    
    if (daysUntilExpiry < 0) {
      return "bg-red-100 text-red-800 border-red-200";
    } else if (daysUntilExpiry <= 3) {
      return "bg-amber-100 text-amber-800 border-amber-200";
    } else if (daysUntilExpiry <= 7) {
      return "bg-blue-100 text-blue-800 border-blue-200";
    } else {
      return "bg-green-100 text-green-800 border-green-200";
    }
  };

  // Get expiry text
  const getExpiryText = (daysUntilExpiry?: number) => {
    if (daysUntilExpiry === undefined) return "No expiry date set";
    if (daysUntilExpiry < 0) {
      return `Expired ${Math.abs(daysUntilExpiry)} days ago`;
    }
    return `Expires in ${daysUntilExpiry} days`;
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACCEPTED":
        return <CheckSquare className="h-4 w-4 mr-1" />;
      case "REJECTED":
        return <XSquare className="h-4 w-4 mr-1" />;
      case "SENT":
        return <Send className="h-4 w-4 mr-1" />;
      case "VIEWED":
        return <Eye className="h-4 w-4 mr-1" />;
      case "EXPIRED":
        return <AlertTriangle className="h-4 w-4 mr-1" />;
      case "COUNTER_OFFER":
        return <RefreshCw className="h-4 w-4 mr-1" />;
      default:
        return <Clock className="h-4 w-4 mr-1" />;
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
  const getDocumentStatusBadge = (doc: OfferDocument) => {
    const isSubmitted = !!doc.fileName;
    
    if (isSubmitted) {
      return <Badge className="bg-green-100 text-green-800 border-green-200">Uploaded</Badge>;
    } else {
      return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending</Badge>;
    }
  };

  // Format currency
  const formatCurrency = (amount?: number) => {
    if (!amount) return "Not specified";
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'LKR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const workflowData = onboardingWorkflow as unknown as ApiWorkflowData;

  // Extract offer data
  const offerData = selectedOfferCandidate as unknown as ApiOfferData;
  const daysUntilExpiry = calculateDaysUntilExpiry();
  const offerStatus = getOfferStatus();
  const stepOrder = typeof offerData?.currentStepOrder === 'number' ? offerData.currentStepOrder : 0;

  if (loading && !offerData) {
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
              onClick={handleBack}
              className="bg-linear-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
            >
              Go Back to Offers List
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
              disabled={isRefreshing}
            >
              {isRefreshing ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Refreshing...
                </>
              ) : (
                'Retry'
              )}
            </Button>
          </Alert>
        )}

        {/* Content */}
        {!loading && !error && offerData && (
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
                  <div className="h-16 w-16 rounded-full bg-linear-to-br from-purple-100 to-purple-50 flex items-center justify-center">
                    <FileText className="h-8 w-8 text-purple-600" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                      {offerData.fullName}
                    </h1>
                    <p className="text-gray-600 text-sm mt-1">
                      {offerData.positionAppliedFor || offerData.designation || "N/A"}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2">
                      <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-sm">
                        <Hash className="h-3 w-3" />
                        {offerData.employeeId || offerData.id?.slice(0, 8)}
                      </Badge>
                      <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getOfferStatusColor(
                          offerStatus
                        )}`}
                      >
                        {getStatusIcon(offerStatus)}
                        {offerStatus}
                      </Badge>
                      {daysUntilExpiry !== undefined && (
                        <Badge
                          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getExpiryColor(
                            daysUntilExpiry
                          )}`}
                        >
                          <Clock className="h-3 w-3" />
                          {getExpiryText(daysUntilExpiry)}
                        </Badge>
                      )}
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
                    className="border-purple-200 text-purple-700 hover:bg-purple-50"
                    disabled={isRefreshing}
                  >
                    {isRefreshing ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        Refreshing...
                      </>
                    ) : (
                      'Refresh'
                    )}
                  </Button>
                  <Button className="bg-purple-600 hover:bg-purple-700 text-white">
                    <Download className="h-4 w-4 mr-2" />
                    Download Offer
                  </Button>
                </div>
              </div>
            </div>

            {/* Main Content Tabs */}
            <Tabs defaultValue="personal" className="space-y-4">
              <TabsList className="bg-white border border-gray-200">
                <TabsTrigger value="personal" className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700">
                  <User className="h-4 w-4 mr-2" />
                  Personal Info
                </TabsTrigger>
                <TabsTrigger value="employment" className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700">
                  <Briefcase className="h-4 w-4 mr-2" />
                  Employment Details
                </TabsTrigger>
                <TabsTrigger value="offer" className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700">
                  <DollarSign className="h-4 w-4 mr-2" />
                  Offer Details
                </TabsTrigger>
                <TabsTrigger value="documents" className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700">
                  <FileText className="h-4 w-4 mr-2" />
                  Documents
                </TabsTrigger>
                <TabsTrigger value="timeline" className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700">
                  <History className="h-4 w-4 mr-2" />
                  Timeline
                </TabsTrigger>
                <TabsTrigger value="compliance" className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700">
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
                        <p className="font-medium text-gray-900">{offerData.fullName}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employee ID</p>
                        <p className="font-medium text-gray-900">
                          {offerData.employeeId || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Email Address</p>
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900 break-all">
                            {offerData.email}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contact Number</p>
                        <div className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.contactNumber || "Not provided"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Nationality</p>
                        <p className="font-medium text-gray-900">
                          {offerData.nationality || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">NIC/Passport</p>
                        <p className="font-medium text-gray-900">
                          {offerData.nicOrPassport || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Work Location</p>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.workLocation || "N/A"}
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
                          {offerData.positionAppliedFor || offerData.designation || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division</p>
                        <div className="flex items-center gap-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.divisionCode || "N/A"}
                          </p>
                        </div>
                      </div>
                      {offerData.subdivisionCode && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Sub Division</p>
                          <p className="font-medium text-gray-900">
                            {offerData.subdivisionCode}
                          </p>
                        </div>
                      )}
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employment Type</p>
                        <p className="font-medium text-gray-900">
                          {offerData.employmentType || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Candidate Type</p>
                        <p className="font-medium text-gray-900">
                          {offerData.candidateType || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Commencement Date</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.commencementDate 
                              ? formatDateOnly(offerData.commencementDate)
                              : "TBD"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contract End Date</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.contractEndDate 
                              ? formatDateOnly(offerData.contractEndDate)
                              : "N/A"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Current Step</p>
                        <Badge className="bg-purple-100 text-purple-800 border-purple-200">
                          Step {stepOrder}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="offer" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Offer Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Offered Salary</p>
                        <p className="text-xl font-bold text-purple-700">
                          {formatCurrency(offerData.salaryOffered)}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Expected Joining Date</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.expectedJoiningDate 
                              ? formatDateOnly(offerData.expectedJoiningDate)
                              : "TBD"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Offer Sent Date</p>
                        <p className="font-medium text-gray-900">
                          {offerData.offerLetterSentDate 
                            ? formatDateOnly(offerData.offerLetterSentDate)
                            : "Not sent"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Offer Expiry Date</p>
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.offerLetterExpiryDate 
                              ? formatDateOnly(offerData.offerLetterExpiryDate)
                              : "No expiry"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Assigned HRBP</p>
                        <div className="flex items-center gap-2">
                          <UserPlus className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {offerData.assignedHrbp || "Not assigned"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1 col-span-2">
                        <p className="text-sm text-gray-500">Remarks</p>
                        <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">
                          {offerData.remarks || "No remarks provided"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="documents" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Offer Documents
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {offerData.documents && offerData.documents.length > 0 ? (
                        offerData.documents.map((doc: OfferDocument, index: number) => (
                          <div key={doc.id || index} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                            <div className="space-y-1">
                              <p className="text-sm font-medium text-gray-900">
                                {doc.documentType || `Offer Document ${index + 1}`}
                              </p>
                              {doc.fileName && (
                                <div className="flex items-center gap-2">
                                  <FileText className="h-3.5 w-3.5 text-gray-400" />
                                  <p className="text-xs text-gray-600">{doc.fileName}</p>
                                </div>
                              )}
                              {doc.uploadedAt && (
                                <p className="text-xs text-gray-400">
                                  Uploaded: {formatDate(doc.uploadedAt)}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {getDocumentStatusBadge(doc)}
                              {doc.fileUrl && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0"
                                  onClick={() => window.open(doc.fileUrl, '_blank')}
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-8 text-gray-500">
                          <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                          <p>No offer documents uploaded</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="timeline" className="space-y-4">
                <TimelineTab timeline={workflowData?.timeline ?? []} data={offerData as any} />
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
                          offerData.policeClearanceCertificate || false,
                          "Submitted",
                          "Pending"
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">NIC/Passport</p>
                        {getBooleanBadge(
                          offerData.nicOrPassportDoc || false,
                          "Submitted",
                          "Pending"
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division ER Mark</p>
                        {getBooleanBadge(
                          offerData.divisionErMarkJoined || false,
                          "Joined",
                          "Pending"
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Onboarding Reviewed</p>
                        {getBooleanBadge(
                          offerData.onBoardingReviewerConfirmed || false,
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