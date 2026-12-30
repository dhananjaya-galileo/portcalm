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
  Target,
  Globe,
  CreditCard,
  Heart,
  BookOpen,
  GraduationCap,
  Award,
  Users,
  ChevronRight,
  DollarSign,
  Banknote,
  Landmark,
  FileSignature,
  CheckCircle2,
  AlertCircle,
  Eye,
} from "lucide-react";
import { downloadFileByKey, viewFileByKey } from "@/utils/download-file";
import { useHrbpHeadStore, hrbpHeadFilters, type HrbpHeadStore } from "@/store/hrbp-head/hrbpHeadStore";
import { Badge } from "@/components/ui/badge";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { CandidateBankSalaryPanel } from "@/components/modules/hrbp/ui/CandidateBankSalaryPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";

export interface CandidateDetailViewProps {
  /** Route prefix used for the "back to list" link (e.g. "/hrbp-head" or "/client-service"). */
  basePath?: string;
  /** Store hook providing the candidate-detail slice; swap to reuse this UI for another scope. */
  useStore?: () => Pick<
    HrbpHeadStore,
    | "selectedCandidate"
    | "candidateWorkflow"
    | "loading"
    | "error"
    | "actionLoading"
    | "actionError"
    | "fetchCandidateById"
    | "fetchCandidateWorkflow"
    | "approveStep"
    | "returnStep"
    | "clearError"
    | "clearActionError"
    | "clearSelectedCandidate"
    | "clearCandidateWorkflow"
  >;
}

export default function CandidateDetailView({
  basePath = "/hrbp-head",
  useStore = useHrbpHeadStore,
}: CandidateDetailViewProps = {}) {
  const params = useParams();
  const id = params.id as string;
  const handleBack = useBackNavigation(`${basePath}/candidates`);

  const {
    selectedCandidate,
    candidateWorkflow,
    loading,
    error,
    actionLoading,
    actionError,
    fetchCandidateById,
    fetchCandidateWorkflow,
    approveStep,
    returnStep,
    clearError,
    clearActionError,
    clearSelectedCandidate,
    clearCandidateWorkflow
  } = useStore();

  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // Action dialogs
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showReturnDialog, setShowReturnDialog] = useState(false);
  const [comment, setComment] = useState("");
  const [returnStepOrder, setReturnStepOrder] = useState<number>(0);
  const [activeTab, setActiveTab] = useState("personal");

  // Fetch candidate details and workflow
  useEffect(() => {
    if (id) {
      fetchCandidateById(id);
      fetchCandidateWorkflow(id);
    }

    // Cleanup on unmount
    return () => {
      clearSelectedCandidate();
      clearCandidateWorkflow();
    };
  }, [id, fetchCandidateById, fetchCandidateWorkflow, clearSelectedCandidate, clearCandidateWorkflow]);


  const handleRefresh = () => {
    fetchCandidateById(id);
    fetchCandidateWorkflow(id);
  };

  const handleApprove = async () => {
    const success = await approveStep(id, comment);
    if (success) {
      setSuccessMessage("Step approved successfully!");
      setShowSuccessAlert(true);
      setShowApproveDialog(false);
      setComment("");
    }
  };

  const handleReturn = async () => {
    const success = await returnStep(id, comment, returnStepOrder);
    if (success) {
      setSuccessMessage("Step returned for revision successfully!");
      setShowSuccessAlert(true);
      setShowReturnDialog(false);
      setComment("");
      setReturnStepOrder(0);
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
    const match = dateString?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return dateString || "Invalid Date";
    const [, year, month, day] = match;
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${months[parseInt(month,10)-1]} ${parseInt(day,10)}, ${year}`;
  };

  const formatCurrency = (amount: number, currency: string = "LKR") => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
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
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get role badge color
  const getRoleColor = (role: string) => {
    switch (role) {
      case 'DIVISION_ER':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'DIVISION_HEAD':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'HRBP':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'HRBP_HEAD':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "IN_PROGRESS":
        return <Clock className="h-4 w-4 mr-1" />;
      case "COMPLETED":
        return <CheckCircle2 className="h-4 w-4 mr-1" />;
      case "PENDING":
        return <AlertCircle className="h-4 w-4 mr-1" />;
      case "REJECTED":
        return <AlertTriangle className="h-4 w-4 mr-1" />;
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
  const getDocumentStatusBadge = (isApproved: boolean) => {
    if (isApproved) {
      return <Badge className="bg-green-100 text-green-800 border-green-200">Approved</Badge>;
    } else {
      return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending</Badge>;
    }
  };

  // Get proficiency badge
  const getProficiencyBadge = (proficiency: string) => {
    switch (proficiency?.toUpperCase()) {
      case 'BEGINNER':
        return <Badge className="bg-blue-100 text-blue-800 border-blue-200">Beginner</Badge>;
      case 'INTERMEDIATE':
        return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Intermediate</Badge>;
      case 'ADVANCED':
        return <Badge className="bg-green-100 text-green-800 border-green-200">Advanced</Badge>;
      case 'FLUENT':
        return <Badge className="bg-purple-100 text-purple-800 border-purple-200">Fluent</Badge>;
      default:
        return <Badge className="bg-gray-100 text-gray-800 border-gray-200">{proficiency}</Badge>;
    }
  };

  if (loading && !selectedCandidate) {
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
      description={`Viewing details for ${selectedCandidate?.fullName || 'Candidate'}`}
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
              onClick={() => setShowSuccessAlert(false)}
              className="bg-linear-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
            >
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Approve Dialog */}
      <Dialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-gray-900">Approve Step</DialogTitle>
            <DialogDescription className="text-gray-600">
              Add any comments for this approval (optional)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="comment">Comment</Label>
              <Textarea
                id="comment"
                placeholder="Enter your comments here..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={4}
                className="resize-none"
              />
            </div>
            {actionError && (
              <Alert variant="destructive" className="bg-red-50 border-red-200">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="text-red-700 text-sm">
                  {actionError}
                </AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setShowApproveDialog(false);
                setComment("");
                clearActionError();
              }}
              className="border-gray-300"
            >
              Cancel
            </Button>
            <Button
              onClick={handleApprove}
              disabled={actionLoading}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              {actionLoading ? (
                <>
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Confirm Approval
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Return Dialog */}
      <Dialog open={showReturnDialog} onOpenChange={setShowReturnDialog}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-gray-900">Return for Revision</DialogTitle>
            <DialogDescription className="text-gray-600">
              Select the step to return to and add comments
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="returnStep">Return to Step</Label>
              <Select
                value={returnStepOrder.toString()}
                onValueChange={(value) => setReturnStepOrder(parseInt(value))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select step" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Step 0 - Division ER</SelectItem>
                  <SelectItem value="1">Step 1 - Division Head</SelectItem>
                  <SelectItem value="2">Step 2 - HRBP</SelectItem>
                  <SelectItem value="3">Step 3 - Document Verification</SelectItem>
                  <SelectItem value="4">Step 4 - Background Check</SelectItem>
                  <SelectItem value="5">Step 5 - Offer Management</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="returnComment">Comments <span className="text-red-500">*</span></Label>
              <Textarea
                id="returnComment"
                placeholder="Enter reason for returning..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={4}
                className="resize-none"
                required
              />
            </div>
            {actionError && (
              <Alert variant="destructive" className="bg-red-50 border-red-200">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="text-red-700 text-sm">
                  {actionError}
                </AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setShowReturnDialog(false);
                setComment("");
                setReturnStepOrder(0);
                clearActionError();
              }}
              className="border-gray-300"
            >
              Cancel
            </Button>
            <Button
              onClick={handleReturn}
              disabled={actionLoading || !comment.trim()}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {actionLoading ? (
                <>
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Return for Revision
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
        {!loading && !error && selectedCandidate && (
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
                      {selectedCandidate.fullName}
                    </h1>
                    <p className="text-gray-600 text-sm mt-1">
                      {selectedCandidate.positionAppliedFor || "N/A"}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2">
                      <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${hrbpHeadFilters.getCandidateTypeColor(selectedCandidate.isExpat ? 'EXPAT' : 'LOCAL')}`}
                      >
                        {selectedCandidate.isExpat ? 'EXPAT' : 'LOCAL'}
                      </Badge>
                      <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(
                          candidateWorkflow?.status || 'PENDING' // Remove selectedCandidate.status reference
                        )}`}
                      >
                        {getStatusIcon(candidateWorkflow?.status || 'PENDING')}
                        {(candidateWorkflow?.status || 'PENDING')?.replace('_', ' ')}
                      </Badge>
                      {/* {candidateWorkflow?.currentRole && (
                        <Badge
                          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getRoleColor(candidateWorkflow.currentRole)}`}
                        >
                          {candidateWorkflow.currentRole.replace('_', ' ')}
                        </Badge>
                      )} */}
                      {/* <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 border-purple-200 text-sm">
                        <Target className="h-3 w-3" />
                        Step {candidateWorkflow?.currentStepOrder || 0}
                      </Badge> */}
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

              {/* Action Buttons */}
              {/* <div className="flex items-center gap-3 mt-6 pt-4 border-t border-gray-100">
                <Button
                  onClick={() => setShowApproveDialog(true)}
                  disabled={actionLoading}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Approve
                </Button>
                <Button
                  onClick={() => setShowReturnDialog(true)}
                  disabled={actionLoading}
                  variant="outline"
                  className="border-amber-200 text-amber-700 hover:bg-amber-50"
                >
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Return for Revision
                </Button>
              </div> */}
            </div>

            {/* Main Content Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <TabsList className="bg-white border border-gray-200 flex flex-wrap h-auto p-1">
                <TabsTrigger value="personal" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <User className="h-4 w-4 mr-2" />
                  Personal Info
                </TabsTrigger>
                <TabsTrigger value="employment" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <Briefcase className="h-4 w-4 mr-2" />
                  Employment
                </TabsTrigger>
                <TabsTrigger value="banking" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <Landmark className="h-4 w-4 mr-2" />
                  Bank & Salary
                </TabsTrigger>
                <TabsTrigger value="documents" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <FileText className="h-4 w-4 mr-2" />
                  Documents
                </TabsTrigger>
                <TabsTrigger value="skills" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <Award className="h-4 w-4 mr-2" />
                  Skills & Education
                </TabsTrigger>
                <TabsTrigger value="previous" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <History className="h-4 w-4 mr-2" />
                  Previous Employment
                </TabsTrigger>
                <TabsTrigger value="emergency" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <Heart className="h-4 w-4 mr-2" />
                  Emergency Contacts
                </TabsTrigger>
                <TabsTrigger value="timeline" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <History className="h-4 w-4 mr-2" />
                  Timeline
                </TabsTrigger>
                {/* <TabsTrigger value="compliance" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Compliance
                </TabsTrigger> */}
              </TabsList>

              {/* Personal Info Tab */}
              <TabsContent value="personal" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Personal Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Full Name</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.fullName}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Name with Initials</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.nameWithInitials}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Called Name</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.calledName}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Email Address</p>
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900 break-all">
                            {selectedCandidate.email}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contact Number</p>
                        <div className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {selectedCandidate.contactNumber || "Not provided"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Alternative Contact</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.emergencyContacts[0]?.contactNumber || "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Date of Birth</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {formatDateOnly(selectedCandidate.dateOfBirth)}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Place of Birth</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.placeOfBirth}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Gender</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.gender}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Marital Status</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.maritalStatus}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Religion</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.religion}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Nationality</p>
                        <div className="flex items-center gap-2">
                          <Globe className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">{selectedCandidate.nationality}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">NIC/Passport</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.nicOrPassport}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Is Passport?</p>
                        {getBooleanBadge(selectedCandidate.isPassport)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">TIN Number</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.tinNumber || "N/A"}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Address Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Permanent Address</p>
                        <div className="flex items-start gap-2">
                          <MapPin className="h-4 w-4 text-gray-400 mt-0.5" />
                          <p className="font-medium text-gray-900">{formatAddress(selectedCandidate.permanentAddress)}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Residential Address</p>
                        <div className="flex items-start gap-2">
                          <MapPin className="h-4 w-4 text-gray-400 mt-0.5" />
                          <p className="font-medium text-gray-900">{formatAddress(selectedCandidate.residentialAddress)}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Country of Residence</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.countryOfResidence}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Province</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.province}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Employment Tab */}
              <TabsContent value="employment" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Employment Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employee ID</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.employeeId || selectedCandidate.employeeNo || "N/A"}
                        </p>
                      </div>
                      {/* <div className="space-y-1">
                        <p className="text-sm text-gray-500">HR No</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.hrNo || "N/A"}
                        </p>
                      </div> */}
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Position Applied For</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.positionAppliedFor}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division</p>
                        <div className="flex items-center gap-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {selectedCandidate.divisionCode}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Sub Division Code</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.subdivisionCode}
                        </p>
                      </div>
                       <div className="space-y-1">
                        <p className="text-sm text-gray-500">Sub Division Name</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.subdivisionName}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Department ID</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.departmentId}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Designation ID</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.designationId}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Grade</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.grade}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employment Type</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.employmentType}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Commencement Date</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {formatDateOnly(selectedCandidate.commencementDate)}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contract End Date</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.contractEndDate
                            ? formatDateOnly(selectedCandidate.contractEndDate)
                            : "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Probation Period</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.probationPeriod}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Shift Time</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.shiftTime}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Work Location</p>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {selectedCandidate.workLocation}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Work Email</p>
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">
                            {selectedCandidate.workEmail || "N/A"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">How Did You Hear</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.howDidYouHear || "N/A"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Bank & Salary Tab */}
              <TabsContent value="banking" className="space-y-4">
                <CandidateBankSalaryPanel candidate={selectedCandidate} />
              </TabsContent>

              {/* Documents Tab */}
              <TabsContent value="documents" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Uploaded Documents
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.documents && selectedCandidate.documents.length > 0 ? (
                      <div className="space-y-4">
                        {selectedCandidate.documents.map((doc) => (
                          <div key={doc.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                                <FileText className="h-5 w-5 text-blue-600" />
                              </div>
                              <div>
                                <p className="text-sm font-medium text-gray-900">
                                  {doc.documentType}
                                </p>
                                <p className="text-xs text-gray-500 mt-0.5">
                                  {doc.fileName} • {(doc.fileSize / 1024).toFixed(2)} KB
                                </p>
                                <p className="text-xs text-gray-400">
                                  Uploaded: {formatDate(doc.uploadedAt)}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                              {getDocumentStatusBadge(doc.isApproved)}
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
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500">
                        <FileText className="h-16 w-16 mx-auto text-gray-300 mb-4" />
                        <p className="text-lg font-medium text-gray-700">No documents uploaded</p>
                        <p className="text-sm text-gray-500 mt-1">Documents will appear here once uploaded</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Skills & Education Tab */}
              <TabsContent value="skills" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Education
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.educations && selectedCandidate.educations.length > 0 ? (
                      <div className="space-y-4">
                        {selectedCandidate.educations.map((edu) => (
                          <div key={edu.id} className="p-4 border border-gray-200 rounded-lg">
                            <div className="flex items-start gap-3">
                              <div className="h-10 w-10 rounded-lg bg-purple-100 flex items-center justify-center shrink-0">
                                <GraduationCap className="h-5 w-5 text-purple-600" />
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center justify-between">
                                  <h4 className="font-medium text-gray-900">{edu.institution}</h4>
                                  <Badge className="bg-gray-100 text-gray-800">{edu.yearOfCompletion}</Badge>
                                </div>
                                <p className="text-sm text-gray-600 mt-1">{edu.qualification}</p>
                                <p className="text-xs text-gray-500 mt-1">Field: {edu.fieldOfStudy}</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center py-8 text-gray-500">No education records added</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Language Skills
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.languageSkills && selectedCandidate.languageSkills.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {selectedCandidate.languageSkills.map((lang) => (
                          <div key={lang.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center gap-2">
                              <BookOpen className="h-4 w-4 text-gray-400" />
                              <span className="font-medium text-gray-900">{lang.language}</span>
                            </div>
                            {getProficiencyBadge(lang.proficiency)}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center py-8 text-gray-500">No language skills added</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Computer Skills
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.computerSkills && selectedCandidate.computerSkills.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {selectedCandidate.computerSkills.map((skill) => (
                          <div key={skill.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center gap-2">
                              <Award className="h-4 w-4 text-gray-400" />
                              <span className="font-medium text-gray-900">{skill.skill}</span>
                            </div>
                            {getProficiencyBadge(skill.proficiency)}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center py-8 text-gray-500">No computer skills added</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Personal References
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.personalReferences && selectedCandidate.personalReferences.length > 0 ? (
                      <div className="space-y-4">
                        {selectedCandidate.personalReferences.map((ref) => (
                          <div key={ref.id} className="p-4 border border-gray-200 rounded-lg">
                            <div className="flex items-start gap-3">
                              <div className="h-10 w-10 rounded-lg bg-green-100 flex items-center justify-center shrink-0">
                                <Users className="h-5 w-5 text-green-600" />
                              </div>
                              <div className="flex-1">
                                <h4 className="font-medium text-gray-900">{ref.name}</h4>
                                <p className="text-sm text-gray-600">{ref.position} at {ref.company}</p>
                                <div className="flex items-center gap-4 mt-2">
                                  <div className="flex items-center gap-1">
                                    <Phone className="h-3 w-3 text-gray-400" />
                                    <span className="text-xs text-gray-500">{ref.contactNumber}</span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <Mail className="h-3 w-3 text-gray-400" />
                                    <span className="text-xs text-gray-500">{ref.email}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center py-8 text-gray-500">No personal references added</p>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Previous Employment Tab */}
              <TabsContent value="previous" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Previous Employment History
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.previousEmployments && selectedCandidate.previousEmployments.length > 0 ? (
                      <div className="space-y-4">
                        {selectedCandidate.previousEmployments.map((emp) => (
                          <div key={emp.id} className="p-4 border border-gray-200 rounded-lg">
                            <div className="flex items-start gap-3">
                              <div className="h-10 w-10 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                                <Briefcase className="h-5 w-5 text-amber-600" />
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center justify-between">
                                  <h4 className="font-medium text-gray-900">{emp.companyName}</h4>
                                  <Badge className="bg-gray-100 text-gray-800">{emp.period}</Badge>
                                </div>
                                <p className="text-sm text-gray-600 mt-1">{emp.position}</p>
                                <p className="text-xs text-gray-500 mt-2">
                                  <span className="font-medium">Reason for leaving:</span> {emp.reasonForLeaving}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500">
                        <History className="h-16 w-16 mx-auto text-gray-300 mb-4" />
                        <p className="text-lg font-medium text-gray-700">No previous employment</p>
                        <p className="text-sm text-gray-500 mt-1">This candidate has no previous employment records</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Current Employment Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.currentCompanyName ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Company Name</p>
                          <p className="font-medium text-gray-900">{selectedCandidate.currentCompanyName}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Position Held</p>
                          <p className="font-medium text-gray-900">{selectedCandidate.currentPositionHeld}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Supervisor</p>
                          <p className="font-medium text-gray-900">{selectedCandidate.currentHeadOrSupervisor}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Employment Period</p>
                          <p className="font-medium text-gray-900">{selectedCandidate.currentEmploymentPeriod}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Telephone</p>
                          <p className="font-medium text-gray-900">{selectedCandidate.currentTelephoneNumber}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Salary Drawn</p>
                          <p className="font-medium text-gray-900">
                            {selectedCandidate.currentSalaryDrawn
                              ? formatCurrency(parseFloat(selectedCandidate.currentSalaryDrawn))
                              : "N/A"}
                          </p>
                        </div>
                        <div className="space-y-1 md:col-span-2">
                          <p className="text-sm text-gray-500">Reason for Leaving</p>
                          <p className="font-medium text-gray-900">{selectedCandidate.currentReasonOfLeaving}</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-center py-8 text-gray-500">No current employment details provided</p>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Emergency Contacts Tab */}
              <TabsContent value="emergency" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Emergency Contacts
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedCandidate.emergencyContacts && selectedCandidate.emergencyContacts.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {selectedCandidate.emergencyContacts.map((contact) => (
                          <div key={contact.id} className="p-4 border border-gray-200 rounded-lg">
                            <div className="flex items-start gap-3">
                              <div className="h-10 w-10 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                                <Heart className="h-5 w-5 text-red-600" />
                              </div>
                              <div className="flex-1">
                                <h4 className="font-medium text-gray-900">{contact.name}</h4>
                                <p className="text-sm text-gray-600">{contact.relationship}</p>
                                <div className="flex items-center gap-2 mt-2">
                                  <Phone className="h-3 w-3 text-gray-400" />
                                  <span className="text-sm text-gray-700">{contact.contactNumber}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500">
                        <Heart className="h-16 w-16 mx-auto text-gray-300 mb-4" />
                        <p className="text-lg font-medium text-gray-700">No emergency contacts</p>
                        <p className="text-sm text-gray-500 mt-1">Emergency contacts will appear here once added</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Medical Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Physical Disability</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.physicalDisability || "None"}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Major Illnesses</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.majorIllnesses || "None"}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Timeline Tab */}
              <TabsContent value="timeline" className="space-y-4">
                <TimelineTab timeline={candidateWorkflow?.timeline ?? []} data={selectedCandidate as any} />

                {/* Workflow Summary */}
                {candidateWorkflow && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg font-semibold text-gray-900">
                        Workflow Summary
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="p-4 bg-blue-50 rounded-lg">
                          <p className="text-sm text-blue-600 font-medium">Current Step</p>
                          <p className="text-2xl font-bold text-blue-700 mt-1">
                            Step {candidateWorkflow.currentStepOrder}
                          </p>
                          <p className="text-xs text-blue-600 mt-1">
                            {hrbpHeadFilters.getStepOrderLabel(candidateWorkflow.currentStepOrder)}
                          </p>
                        </div>
                        <div className="p-4 bg-purple-50 rounded-lg">
                          <p className="text-sm text-purple-600 font-medium">Current Role</p>
                          <p className="text-lg font-bold text-purple-700 mt-1">
                            {candidateWorkflow.currentRole?.replace('_', ' ')}
                          </p>
                        </div>
                        <div className="p-4 bg-green-50 rounded-lg">
                          <p className="text-sm text-green-600 font-medium">Total Actions</p>
                          <p className="text-2xl font-bold text-green-700 mt-1">
                            {candidateWorkflow.timeline?.length || 0}
                          </p>
                          <p className="text-xs text-green-600 mt-1">actions recorded</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Compliance Tab */}
              <TabsContent value="compliance" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Verification Status
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">{policeClearanceLabel(selectedCandidate.isExpat)}</p>
                        {getBooleanBadge(selectedCandidate.policeClearanceCertificate)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">NIC/Passport Document</p>
                        {getBooleanBadge(selectedCandidate.nicOrPassportDoc)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division ER Mark Joined</p>
                        {getBooleanBadge(selectedCandidate.divisionErMarkJoined)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Onboarding Reviewer Confirmed</p>
                        {getBooleanBadge(selectedCandidate.onBoardingReviewerConfirmed)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Active Carder</p>
                        {getBooleanBadge(selectedCandidate.activeCarder)}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Visa & Immigration
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Is Expat</p>
                        {getBooleanBadge(selectedCandidate.isExpat)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">LE Visa Issued</p>
                        {getBooleanBadge(selectedCandidate.isLeVisaIssued)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Entry Visa Issued</p>
                        {getBooleanBadge(selectedCandidate.isEntryVisaIssued)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">RV Issued</p>
                        {getBooleanBadge(selectedCandidate.isRvIssued)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">POEA Approval</p>
                        {getBooleanBadge(selectedCandidate.hasPoeaApproval)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">PCEC Reference</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.pcecReferenceNumber || "N/A"}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">PCEC Cleared</p>
                        {getBooleanBadge(selectedCandidate.isPcecCleared)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Passport Handovered</p>
                        {getBooleanBadge(selectedCandidate.isPassportHandOvered)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Passport Collected</p>
                        {getBooleanBadge(selectedCandidate.isPassportCollected)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">HCU Cleared</p>
                        {getBooleanBadge(selectedCandidate.isHcuCleared)}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">HCU Appointment Confirmed</p>
                        {getBooleanBadge(selectedCandidate.hcuAppointmentConfirm)}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      Travel Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Flight Number</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.flightNumber || "N/A"}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Departure Date/Time</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.departureDateTime
                            ? formatDate(selectedCandidate.departureDateTime)
                            : "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Arrival Date/Time</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.arrivalDateTime
                            ? formatDate(selectedCandidate.arrivalDateTime)
                            : "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Departure Location</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.departureLocation || "N/A"}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Arrival Location</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.arrivalLocation || "N/A"}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900">
                      PCB Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Date of Appointment</p>
                        <p className="font-medium text-gray-900">
                          {selectedCandidate.pcbDateOfAppointment
                            ? formatDateOnly(selectedCandidate.pcbDateOfAppointment)
                            : "N/A"}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Position</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.pcbPosition || "N/A"}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Division</p>
                        <p className="font-medium text-gray-900">{selectedCandidate.pcbDivision || "N/A"}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>
    </HrPageShell>
  );
}