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
  Users,
  GraduationCap,
  Award,
  Heart,
  Shield,
  FileSignature,
  IdCard,
  UserCircle,
  CalendarDays,
  MapPinned,
  BookOpen,
  Laptop,
  Linkedin,
  Twitter,
  Facebook,
  Github,
  ExternalLink,
  Eye,
  Loader2
} from "lucide-react";
import { useHrbpStore, type EmployeeDetails, type Document } from "@/store/hrbp/hrbpStore";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CandidateBankSalaryPanel } from "@/components/modules/hrbp/ui/CandidateBankSalaryPanel";
import { format } from "date-fns";
import { parseLocalDate } from "@/utils/date-format";
import toast from "react-hot-toast";
import {
  formatProbationPeriodValue,
  PROBATION_PERIOD_LABEL,
} from "@/utils/probation-period";
import { formatOrgUnitDisplay } from "@/utils/org-unit";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchFileBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch file: ${response.statusText}`);
  }
  return response.blob();
}

export default function EmployeeDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const handleBack = useBackNavigation("/hrbp/employees");

  const { 
    selectedEmployeeDetails,
    loadingEmployeeList,
    employeeListError,
    fetchEmployeeDetailsById,
    clearSelectedEmployeeDetails,
    clearEmployeeListError
  } = useHrbpStore();

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);

  // Fetch employee details
  useEffect(() => {
    if (id) {
      fetchEmployeeDetailsById(id);
    }
    
    return () => {
      clearSelectedEmployeeDetails();
    };
  }, [id, fetchEmployeeDetailsById, clearSelectedEmployeeDetails]);

  const handleRefresh = () => {
    fetchEmployeeDetailsById(id);
  };

  // Document handlers
  const handleViewDocument = async (doc: Document) => {
    if (!doc.fileKey && !doc.fileUrl) {
      toast.error("No file available to view");
      return;
    }
    
    setViewingId(doc.id);
    try {
      if (doc.fileKey) {
        const blob = await fetchFileBlob(
          `/file/view?key=${encodeURIComponent(doc.fileKey)}`
        );
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } else if (doc.fileUrl) {
        window.open(doc.fileUrl, "_blank");
      }
    } catch (error) {
      toast.error("Failed to view document");
      console.error("View error:", error);
    } finally {
      setViewingId(null);
    }
  };

  const handleDownloadDocument = async (doc: Document) => {
    if (!doc.fileKey && !doc.fileUrl) {
      toast.error("No file available to download");
      return;
    }
    
    setDownloadingId(doc.id);
    try {
      let blob: Blob;
      const filename = doc.fileName || "document";

      if (doc.fileKey) {
        blob = await fetchFileBlob(
          `/file/download?key=${encodeURIComponent(doc.fileKey)}`
        );
      } else if (doc.fileUrl) {
        const response = await fetch(doc.fileUrl);
        if (!response.ok) throw new Error("Download failed");
        blob = await response.blob();
      } else {
        throw new Error("No file source available");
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
    } catch (error) {
      toast.error("Failed to download document");
      console.error("Download error:", error);
    } finally {
      setDownloadingId(null);
    }
  };

  // Format date
  const formatDate = (dateString: string | null) => {
    if (!dateString) return "N/A";
    try {
      const d = parseLocalDate(dateString);
      return d ? format(d, "dd MMM yyyy") : "N/A";
    } catch {
      return "Invalid Date";
    }
  };

  const formatDateTime = (dateString: string | null) => {
    if (!dateString) return "N/A";
    try {
      return format(new Date(dateString), "dd MMM yyyy, hh:mm a");
    } catch {
      return "Invalid Date";
    }
  };

  // Get status badge color
  const getStatusColor = (status: boolean | string) => {
    if (typeof status === "boolean") {
      return status ? "bg-green-100 text-green-800 border-green-200" : "bg-red-100 text-red-800 border-red-200";
    }
    switch (status?.toUpperCase()) {
      case "ACTIVE":
      case "CONFIRMED":
        return "bg-green-100 text-green-800 border-green-200";
      case "INACTIVE":
      case "TERMINATED":
        return "bg-red-100 text-red-800 border-red-200";
      case "PENDING":
      case "PROBATION":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "CONTRACT":
        return "bg-blue-100 text-blue-800 border-blue-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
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

  // Get document icon based on type
  const getDocumentIcon = (documentType: string) => {
    switch (documentType?.toUpperCase()) {
      case "CV":
        return <FileText className="h-5 w-5 text-blue-500" />;
      case "NIC":
        return <IdCard className="h-5 w-5 text-green-500" />;
      case "OFFER-LOCAL":
      case "OFFER-EXPAT":
        return <FileSignature className="h-5 w-5 text-purple-500" />;
      case "CONTRACT-GEN":
        return <FileCheck className="h-5 w-5 text-amber-500" />;
      case "PROFILE-PHOTO":
        return <UserCircle className="h-5 w-5 text-indigo-500" />;
      default:
        return <FileText className="h-5 w-5 text-gray-500" />;
    }
  };

  // Format file size
  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return "Unknown size";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  if (loadingEmployeeList || (!selectedEmployeeDetails && !employeeListError)) {
    return (
      <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
          <Skeleton className="h-40 w-full rounded-xl bg-gray-200" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Skeleton className="h-96 rounded-xl bg-gray-200" />
            <Skeleton className="h-96 rounded-xl bg-gray-200 md:col-span-2" />
          </div>
        </div>
      </div>
    );
  }

  if (!selectedEmployeeDetails && employeeListError) {
    return (
      <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-7xl p-4 md:p-6">
          <Alert variant="destructive" className="bg-red-50 border-red-200">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="text-red-800">Employee Not Found</AlertTitle>
            <AlertDescription className="text-red-700">
              The employee you're looking for doesn't exist or you don't have permission to view it.
            </AlertDescription>
            <Button
              variant="outline"
              onClick={handleBack}
              className="mt-2 text-red-700 border-red-200 hover:bg-red-50"
            >
              Go Back to Employees List
            </Button>
          </Alert>
        </div>
      </div>
    );
  }

  const employee = selectedEmployeeDetails as EmployeeDetails;

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6 pb-32">
        {/* Error State */}
        {employeeListError && (
          <Alert variant="destructive" className="bg-red-50 border-red-200">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="text-red-800">Error Loading Data</AlertTitle>
            <AlertDescription className="text-red-700">
              {employeeListError}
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
                  {employee.fullName}
                </h1>
                <p className="text-gray-600 text-sm mt-1">
                  {employee.designation?.title || employee.positionAppliedFor}
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-2">
                  <Badge
                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(
                      employee.employmentStatus
                    )}`}
                  >
                    {employee.employmentStatus}
                  </Badge>
                  <Badge
                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(
                      employee.isExpat ? "EXPAT" : "LOCAL"
                    )}`}
                  >
                    <Globe className="h-3 w-3 mr-1" />
                    {employee.isExpat ? "Expat" : "Local"}
                  </Badge>
                  {employee.activeCarder && (
                    <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-green-50 text-green-700 border-green-200 text-sm">
                      <CheckCircle className="h-3 w-3" />
                      Active Carder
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
              Employment
            </TabsTrigger>
            <TabsTrigger value="documents" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
              <FileText className="h-4 w-4 mr-2" />
              Documents
              {employee.documents && employee.documents.length > 0 && (
                <Badge className="ml-2 bg-blue-100 text-blue-800 border-blue-200">
                  {employee.documents.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="banking" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
              <CreditCard className="h-4 w-4 mr-2" />
              Bank & Salary
            </TabsTrigger>
            <TabsTrigger value="education" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
              <GraduationCap className="h-4 w-4 mr-2" />
              Education
            </TabsTrigger>
            <TabsTrigger value="skills" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
              <Award className="h-4 w-4 mr-2" />
              Skills
            </TabsTrigger>
            <TabsTrigger value="emergency" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
              <Heart className="h-4 w-4 mr-2" />
              Emergency
            </TabsTrigger>
            {/* <TabsTrigger value="compliance" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
              <Shield className="h-4 w-4 mr-2" />
              Compliance
            </TabsTrigger> */}
          </TabsList>

          {/* Personal Information Tab */}
          <TabsContent value="personal" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <User className="h-5 w-5 text-blue-500" />
                  Personal Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Full Name</p>
                    <p className="font-medium text-gray-900">{employee.fullName}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Name with Initials</p>
                    <p className="font-medium text-gray-900">{employee.nameWithInitials}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Called Name</p>
                    <p className="font-medium text-gray-900">{employee.calledName}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Date of Birth</p>
                    <p className="font-medium text-gray-900">{formatDate(employee.dateOfBirth)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Place of Birth</p>
                    <p className="font-medium text-gray-900">{employee.placeOfBirth}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Gender</p>
                    <p className="font-medium text-gray-900">{employee.gender}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Marital Status</p>
                    <p className="font-medium text-gray-900">{employee.maritalStatus}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Religion</p>
                    <p className="font-medium text-gray-900">{employee.religion} {employee.otherReligion && `(${employee.otherReligion})`}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Nationality</p>
                    <p className="font-medium text-gray-900">{employee.nationality}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">NIC/Passport</p>
                    <p className="font-medium text-gray-900">{employee.nicOrPassport}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">TIN Number</p>
                    <p className="font-medium text-gray-900">{employee.tinNumber || "N/A"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Is Passport</p>
                    {getBooleanBadge(employee.isPassport)}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-blue-500" />
                  Address Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Permanent Address</p>
                    <p className="font-medium text-gray-900">{formatAddress(employee.permanentAddress)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Residential Address</p>
                    <p className="font-medium text-gray-900">{formatAddress(employee.residentialAddress)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Country of Residence</p>
                    <p className="font-medium text-gray-900">{employee.countryOfResidence}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Province</p>
                    <p className="font-medium text-gray-900">{employee.province}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Phone className="h-5 w-5 text-blue-500" />
                  Contact Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Email Address</p>
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900 break-all">{employee.email}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Contact Number</p>
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900">{employee.contactNumber || "N/A"}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Work Email</p>
                    <p className="font-medium text-gray-900">{employee.workEmail || "N/A"}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Employment Tab */}
          <TabsContent value="employment" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-blue-500" />
                  Employment Details
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Employee ID</p>
                    <p className="font-medium text-gray-900">{employee.employeeId || "—"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Employee No</p>
                    <p className="font-medium text-gray-900">{employee.employeeNo || "—"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">HR No</p>
                    <p className="font-medium text-gray-900">{employee.hrNo || "N/A"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Position Applied For</p>
                    <p className="font-medium text-gray-900">{employee.positionAppliedFor}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Designation</p>
                    <p className="font-medium text-gray-900">{employee.designation?.title}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Designation Level</p>
                    <p className="font-medium text-gray-900">{employee.designation?.level}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Department</p>
                    <p className="font-medium text-gray-900">{employee.department?.name}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Division</p>
                    <p className="font-medium text-gray-900">
                      {formatOrgUnitDisplay(
                        employee.divisionCode,
                        employee.divisionName,
                      )}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Subdivision</p>
                    <p className="font-medium text-gray-900">
                      {formatOrgUnitDisplay(
                        employee.subdivisionCode,
                        employee.subdivisionName,
                      )}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Grade</p>
                    <p className="font-medium text-gray-900">{employee.grade}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Employment Type</p>
                    <Badge className={`${getStatusColor(employee.employmentType)}`}>
                      {employee.employmentType}
                    </Badge>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Employment Status</p>
                    <Badge className={`${getStatusColor(employee.employmentStatus)}`}>
                      {employee.employmentStatus}
                    </Badge>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Is Expat</p>
                    {getBooleanBadge(employee.isExpat)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Is Supervisor</p>
                    {getBooleanBadge(employee.isSupervisor)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Active Carder</p>
                    {getBooleanBadge(employee.activeCarder)}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-blue-500" />
                  Dates & Schedule
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Commencement Date</p>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900">{formatDate(employee.commencementDate)}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Contract End Date</p>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900">{formatDate(employee.contractEndDate)}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">{PROBATION_PERIOD_LABEL}</p>
                    <p className="font-medium text-gray-900">
                      {formatProbationPeriodValue(employee.probationPeriod)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Shift Time</p>
                    <p className="font-medium text-gray-900">{employee.shiftTime}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Work Location</p>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900">{employee.workLocation}</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Documents Tab - UPDATED with proper view/download functionality */}
          <TabsContent value="documents" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <FileText className="h-5 w-5 text-blue-500" />
                  Employee Documents
                </CardTitle>
              </CardHeader>
              <CardContent>
                {employee.documents && employee.documents.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {employee.documents.map((doc: Document) => (
                      <div
                        key={doc.id}
                        className="flex items-start gap-3 p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                      >
                        <div className="shrink-0">
                          {getDocumentIcon(doc.documentType)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="text-sm font-medium text-gray-900">
                                {doc.documentType}
                              </p>
                              <p className="text-xs text-gray-500 mt-0.5 truncate" title={doc.fileName}>
                                {doc.fileName}
                              </p>
                            </div>
                            <Badge className="bg-green-100 text-green-800 border-green-200 text-xs">
                              {doc.mimeType ? "PDF" : "Document"}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3 mt-2">
                            <p className="text-xs text-gray-400">
                              Uploaded: {formatDate(doc.uploadedAt)}
                            </p>
                            {doc.fileSize && (
                              <p className="text-xs text-gray-400">
                                Size: {formatFileSize(doc.fileSize)}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mt-3">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleViewDocument(doc)}
                              disabled={viewingId === doc.id}
                              className="text-xs h-7 px-2 border-blue-200 text-blue-700 hover:bg-blue-50 w-full sm:w-auto"
                            >
                              {viewingId === doc.id ? (
                                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                              ) : (
                                <Eye className="h-3 w-3 mr-1" />
                              )}
                              View
                            </Button>
                            {/* <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDownloadDocument(doc)}
                              disabled={downloadingId === doc.id}
                              className="text-xs h-7 px-2 border-gray-200 text-gray-700 hover:bg-gray-50 w-full sm:w-auto"
                            >
                              {downloadingId === doc.id ? (
                                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                              ) : (
                                <Download className="h-3 w-3 mr-1" />
                              )}
                              Download
                            </Button> */}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                    <p>No documents uploaded</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Bank & Salary Tab */}
          <TabsContent value="banking" className="space-y-4">
            <CandidateBankSalaryPanel candidate={employee} />
          </TabsContent>

          {/* Education Tab */}
          <TabsContent value="education" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-blue-500" />
                  Education History
                </CardTitle>
              </CardHeader>
              <CardContent>
                {employee.educations && employee.educations.length > 0 ? (
                  <div className="space-y-4">
                    {employee.educations.map((edu: any, index: number) => (
                      <div key={index} className="p-4 border border-gray-200 rounded-lg">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-gray-900">{edu.degree || edu.qualification}</p>
                            <p className="text-sm text-gray-600">{edu.institution}</p>
                          </div>
                          <Badge className="bg-blue-100 text-blue-800 border-blue-200">
                            {edu.yearOfPassing || edu.completionYear}
                          </Badge>
                        </div>
                        {edu.field && (
                          <p className="text-sm text-gray-500 mt-2">Field: {edu.field}</p>
                        )}
                        {edu.grade && (
                          <p className="text-sm text-gray-500">Grade: {edu.grade}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <GraduationCap className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                    <p>No education history available</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Skills Tab */}
          <TabsContent value="skills" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-blue-500" />
                    Language Skills
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {employee.languageSkills && employee.languageSkills.length > 0 ? (
                    <div className="space-y-3">
                      {employee.languageSkills.map((lang: any, index: number) => (
                        <div key={index} className="flex items-center justify-between p-2 border-b border-gray-100 last:border-0">
                          <span className="font-medium text-gray-900">{lang.language}</span>
                          <div className="flex gap-2">
                            {lang.proficiency && (
                              <Badge className="bg-green-100 text-green-800 border-green-200">
                                {lang.proficiency}
                              </Badge>
                            )}
                            {lang.isNative && (
                              <Badge className="bg-blue-100 text-blue-800 border-blue-200">
                                Native
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500 text-center py-4">No language skills</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Laptop className="h-5 w-5 text-blue-500" />
                    Computer Skills
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {employee.computerSkills && employee.computerSkills.length > 0 ? (
                    <div className="space-y-3">
                      {employee.computerSkills.map((skill: any, index: number) => (
                        <div key={index} className="flex items-center justify-between p-2 border-b border-gray-100 last:border-0">
                          <span className="font-medium text-gray-900">{skill.skill}</span>
                          {skill.proficiency && (
                            <Badge className="bg-purple-100 text-purple-800 border-purple-200">
                              {skill.proficiency}
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500 text-center py-4">No computer skills</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Emergency Contacts Tab */}
          <TabsContent value="emergency" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Heart className="h-5 w-5 text-blue-500" />
                  Emergency Contacts
                </CardTitle>
              </CardHeader>
              <CardContent>
                {employee.emergencyContacts && employee.emergencyContacts.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {employee.emergencyContacts.map((contact: any, index: number) => (
                      <div key={index} className="p-4 border border-gray-200 rounded-lg">
                        <p className="font-medium text-gray-900">{contact.name}</p>
                        <p className="text-sm text-gray-600">{contact.relationship}</p>
                        <div className="flex items-center gap-2 mt-2">
                          <Phone className="h-3 w-3 text-gray-400" />
                          <p className="text-sm text-gray-700">{contact.contactNumber}</p>
                        </div>
                        {contact.address && (
                          <div className="flex items-start gap-2 mt-1">
                            <MapPin className="h-3 w-3 text-gray-400 mt-0.5" />
                            <p className="text-sm text-gray-600">{contact.address}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Heart className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                    <p>No emergency contacts</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Compliance Tab */}
          <TabsContent value="compliance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Shield className="h-5 w-5 text-blue-500" />
                  Verification & Compliance Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">{policeClearanceLabel(employee.isExpat)}</p>
                    {getBooleanBadge(employee.policeClearanceCertificate, "Submitted", "Pending")}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">NIC/Passport Document</p>
                    {getBooleanBadge(employee.nicOrPassportDoc, "Submitted", "Pending")}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Division ER Mark Joined</p>
                    {getBooleanBadge(employee.divisionErMarkJoined)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Onboarding Reviewed</p>
                    {getBooleanBadge(employee.onBoardingReviewerConfirmed)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">LE Visa Issued</p>
                    {getBooleanBadge(employee.isLeVisaIssued)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Entry Visa Issued</p>
                    {getBooleanBadge(employee.isEntryVisaIssued)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">POEA Approval</p>
                    {getBooleanBadge(employee.hasPoeaApproval)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">PCEC Cleared</p>
                    {getBooleanBadge(employee.isPcecCleared)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">Passport Handed Over</p>
                    {getBooleanBadge(employee.isPassportHandOvered)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-gray-500">HCU Cleared</p>
                    {getBooleanBadge(employee.isHcuCleared)}
                  </div>
                </div>

                {(employee.pcecReferenceNumber || employee.flightNumber) && (
                  <div className="mt-6 pt-6 border-t border-gray-200">
                    <h3 className="text-md font-medium text-gray-700 mb-3">Additional Information</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {employee.pcecReferenceNumber && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">PCEC Reference Number</p>
                          <p className="font-medium text-gray-900">{employee.pcecReferenceNumber}</p>
                        </div>
                      )}
                      {employee.flightNumber && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Flight Number</p>
                          <p className="font-medium text-gray-900">{employee.flightNumber}</p>
                        </div>
                      )}
                      {employee.departureDateTime && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Departure</p>
                          <p className="font-medium text-gray-900">
                            {formatDateTime(employee.departureDateTime)} from {employee.departureLocation || "N/A"}
                          </p>
                        </div>
                      )}
                      {employee.arrivalDateTime && (
                        <div className="space-y-1">
                          <p className="text-sm text-gray-500">Arrival</p>
                          <p className="font-medium text-gray-900">
                            {formatDateTime(employee.arrivalDateTime)} at {employee.arrivalLocation || "N/A"}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}