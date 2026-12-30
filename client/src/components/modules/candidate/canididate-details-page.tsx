"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Globe,
  Briefcase,
  User,
  FileText,
  Download,
  Edit,
  MoreVertical,
  CheckCircle,
  Clock,
  AlertCircle,
  Award,
  Upload,
  Eye,
  Share2,
  UserCheck,
  FileBadge,
  Building,
  DollarSign,
  XCircle,
  MessageSquare,
  FolderOpen,
  Loader2,
  Search,
  Check,
  TrendingUp,
} from "lucide-react";

import type { Candidate } from "@/types/candidate";
import { getCandidateIdByDivision } from "@/api/onboarding-division";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { formatDocumentTypeDisplay, getDocumentTypeLabel } from "@/utils/document-display";
import { downloadFileFromUrl } from "@/utils/download-file";
import toast from "react-hot-toast";
import { slugify } from "@/utils/slug-id";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";

function safeText(v: any) {
  if (v === null || v === undefined || v === "") return "-";
  return String(v);
}

function formatDate(date?: string | null, withYear = true) {
  if (!date) return "-";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

function initials(name: string) {
  if (!name) return "NA";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("");
}

export default function CandidateDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("overview");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);

  const handleDownload = async (doc: { id?: string; fileUrl?: string; fileName?: string }) => {
    if (!doc.fileUrl) return;
    setDownloadingId(doc.id ?? "");
    try {
      await downloadFileFromUrl(doc.fileUrl, doc.fileName || "document");
      toast.success("Download started");
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingId(null);
    }
  };
  const [candidate, setCandidate] = useState<Candidate | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await getCandidateIdByDivision(params.id);
        const data = res?.data ?? res;
        setCandidate(data ?? null);
      } catch (error) {
        console.error("Failed to load candidate:", error);
        setCandidate(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [params.id]);

  const computed = useMemo(() => {
    if (!candidate) return null;

    const status =
      candidate.contractEndDate &&
      new Date(candidate.contractEndDate) < new Date()
        ? "Inactive"
        : "Active";

    const hrStatus = candidate.hrNo ? "HR Verified" : "Pending HR";
    const appliedDate = candidate.createdAt;
    const location =
      candidate.workLocation ||
      [candidate.province, candidate.countryOfResidence]
        .filter(Boolean)
        .map((x) => safeText(x))
        .join(", ") ||
      "-";

    return {
      ...candidate,
      __ui: {
        status,
        hrStatus,
        appliedDate,
        location,
      },
    };
  }, [candidate]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Active":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Pending":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Inactive":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-gray-50 text-gray-700 border-gray-200";
    }
  };

  const getStageColor = (stage: string) => {
    switch (stage) {
      case "HR Verified":
        return "bg-emerald-50 text-emerald-700";
      case "Pending HR":
        return "bg-amber-50 text-amber-700";
      default:
        return "bg-gray-50 text-gray-700";
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white p-6">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-200 rounded w-48"></div>
          <div className="h-64 bg-gray-200 rounded-lg"></div>
        </div>
      </div>
    );
  }

  if (!computed) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white p-6 space-y-6">
        <div className="text-center py-12">
          <div className="mx-auto w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-6">
            <AlertCircle className="h-12 w-12 text-gray-400" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Candidate Not Found
          </h2>
          <p className="text-gray-600 mb-6">
            The candidate you're looking for doesn't exist or has been removed.
          </p>
          <Button
            onClick={() => router.push("/division-er/candidates")}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Candidates
          </Button>
        </div>
      </div>
    );
  }

  const documents = computed.documents ?? [];
  const profilePhotoDoc = documents.find(
    (d: { documentType?: string }) =>
      (d.documentType ?? "").toUpperCase().replace(/_/g, "-") === "PROFILE-PHOTO"
  );
  const profilePhotoUrl = profilePhotoDoc?.fileUrl as string | undefined;

  const timeline = [
    {
      date: computed.createdAt,
      event: "Profile Created",
      status: "completed",
      description: "Candidate profile was created in the system",
    },
    {
      date: computed.updatedAt,
      event: "Profile Updated",
      status: "completed",
      description: "Last profile update",
    },
    {
      date: computed.commencementDate,
      event: "Commencement Date",
      status: computed.commencementDate ? "completed" : "pending",
      description: "Employment start date",
    },
    {
      date: computed.contractEndDate,
      event: "Contract End Date",
      status: computed.contractEndDate ? "upcoming" : "pending",
      description: "Contract expiration date",
    },
  ];

  const completedTimelineSteps = [
    computed.createdAt,
    computed.updatedAt,
    computed.commencementDate,
    computed.contractEndDate,
  ].filter(Boolean).length;
  const progressPercent =
    completedTimelineSteps === 0 ? 0 : (completedTimelineSteps / 4) * 100;

  const stats = [
    {
      label: "Documents",
      value: documents.length.toString(),
      icon: FileBadge,
      color: "text-violet-600",
      bgColor: "bg-violet-50",
    },
    {
      label: "Employee ID",
      value: safeText(computed.employeeId),
      icon: UserCheck,
      color: "text-blue-600",
      bgColor: "bg-blue-50",
    },
    {
      label: "Applied",
      value: formatDate(computed.__ui.appliedDate, false),
      icon: Calendar,
      color: "text-amber-600",
      bgColor: "bg-amber-50",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      {/* Header */}
      <div className="bg-white/80 backdrop-blur-sm border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push("/division-er/candidates")}
                className="rounded-full hover:bg-gray-100"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Candidate Details
                </h1>
                <p className="text-gray-600 text-sm">
                  Manage and review candidate information
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                className="gap-2 border-gray-300"
              >
                <Share2 className="h-4 w-4" />
                Share
              </Button>
              <Button
                size="sm"
                className="gap-2 bg-gradient-to-r from-blue-600 to-blue-700"
                onClick={() =>
                  router.push(
                    `/division-er/candidates/${params.id}/edit?name=${encodeURIComponent(
                      slugify(candidate?.fullName || "")
                    )}`
                  )
                }
              >
                <Edit className="h-4 w-4" />
                Edit Profile
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-6">
        {/* Candidate Header */}
        <div className="mb-8">
          <div className="flex flex-col lg:flex-row gap-8">
            {/* Profile Card */}
            <Card className="lg:w-2/3 border-0 shadow-lg rounded-2xl overflow-hidden bg-gradient-to-br from-white to-blue-50">
              <CardContent className="p-8">
                <div className="flex flex-col md:flex-row gap-8">
                  <div className="flex-shrink-0">
                    <div className="relative">
                      <Avatar className="h-32 w-32 rounded-full border-4 border-white shadow-xl">
                        {profilePhotoUrl ? (
                          <AvatarImage
                            src={profilePhotoUrl}
                            alt={computed.fullName}
                            className="object-cover"
                          />
                        ) : null}
                        <AvatarFallback className="rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-3xl">
                          {initials(computed.fullName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="absolute -bottom-2 -right-2">
                        <Badge
                          className={`${getStatusColor(
                            computed.__ui.status,
                          )} px-3 py-1.5 rounded-full border-2 border-white shadow-md`}
                        >
                          {computed.__ui.status === "Active" ? (
                            <div className="flex items-center gap-1.5">
                              <div className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse"></div>
                              {computed.__ui.status}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <XCircle className="h-3.5 w-3.5" />
                              {computed.__ui.status}
                            </div>
                          )}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex-1">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div>
                        <h2 className="text-3xl font-bold text-gray-900 mb-2">
                          {computed.fullName}
                        </h2>

                        <div className="flex flex-wrap items-center gap-4 mb-6">
                          <div className="flex items-center gap-2">
                            <Briefcase className="h-4 w-4 text-gray-500" />
                            <span className="font-medium">
                              {safeText(computed.positionAppliedFor)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Building className="h-4 w-4 text-gray-500" />
                            <span>{safeText(computed.designation)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-gray-500" />
                            <span>{computed.__ui.location}</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                          {stats.map((stat, index) => (
                            <div
                              key={index}
                              className="bg-white p-4 rounded-xl border shadow-sm"
                            >
                              <div className="flex items-center justify-between mb-2">
                                <stat.icon
                                  className={`h-5 w-5 ${stat.color}`}
                                />
                                <span className="text-xs font-medium text-gray-500">
                                  {stat.label}
                                </span>
                              </div>
                              <p className="text-2xl font-bold text-gray-900">
                                {stat.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Content Area */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content - 2/3 width */}
          <div className="lg:col-span-2 space-y-6">
            {/* Progress and Status */}
            <Card className="border-0 shadow-lg rounded-2xl">
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      HR Status
                    </h3>
                    <Badge
                      className={`${getStageColor(
                        computed.__ui.hrStatus,
                      )} px-3 py-1.5 rounded-full`}
                    >
                      {computed.__ui.hrStatus}
                    </Badge>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600">Employee ID</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {safeText(computed.employeeId)}
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-700">Key dates</span>
                    <span className="font-semibold text-blue-600">
                      {Math.round(progressPercent)}% complete
                    </span>
                  </div>
                  <Progress
                    value={progressPercent}
                    className="h-3 rounded-full"
                  />

                  <div className="grid grid-cols-4 gap-4 pt-6">
                    {timeline.map((item, index) => (
                      <div
                        key={index}
                        className="relative text-center group cursor-pointer"
                      >
                        <div className="relative z-10">
                          <div
                            className={`mx-auto w-12 h-12 rounded-2xl flex items-center justify-center mb-3 transition-all duration-300 ${
                              item.status === "completed"
                                ? "bg-emerald-100 text-emerald-600 group-hover:bg-emerald-200"
                                : item.status === "upcoming"
                                  ? "bg-blue-100 text-blue-600 group-hover:bg-blue-200"
                                  : "bg-gray-100 text-gray-400 group-hover:bg-gray-200"
                            }`}
                          >
                            {item.status === "completed" ? (
                              <CheckCircle className="h-6 w-6" />
                            ) : item.status === "upcoming" ? (
                              <Clock className="h-6 w-6" />
                            ) : (
                              <Calendar className="h-6 w-6" />
                            )}
                          </div>
                          <p className="font-medium text-gray-900 mb-1">
                            {item.event}
                          </p>
                          <p className="text-xs text-gray-500">
                            {formatDate(item.date, false)}
                          </p>
                        </div>
                        {index < timeline.length - 1 && (
                          <div className="absolute top-6 left-3/4 w-1/2 h-0.5 bg-gray-200"></div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Tabs Section */}
            <Card className="border-0 shadow-lg rounded-2xl">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <CardHeader className="pb-0">
                  <TabsList className="grid grid-cols-4 w-full bg-gray-100 p-1 rounded-xl">
                    <TabsTrigger
                      value="overview"
                      className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-lg"
                    >
                      <User className="h-4 w-4 mr-2" />
                      Overview
                    </TabsTrigger>
                    <TabsTrigger
                      value="documents"
                      className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-lg"
                    >
                      <FolderOpen className="h-4 w-4 mr-2" />
                      Documents
                      {documents.length > 0 && (
                        <Badge className="ml-2 bg-blue-100 text-blue-700 hover:bg-blue-100">
                          {documents.length}
                        </Badge>
                      )}
                    </TabsTrigger>
                    <TabsTrigger
                      value="timeline"
                      className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-lg"
                    >
                      <TrendingUp className="h-4 w-4 mr-2" />
                      Timeline
                    </TabsTrigger>
                    <TabsTrigger
                      value="notes"
                      className="data-[state=active]:bg-white data-[state=active]:shadow-sm rounded-lg"
                    >
                      <MessageSquare className="h-4 w-4 mr-2" />
                      Notes
                    </TabsTrigger>
                  </TabsList>
                </CardHeader>

                <CardContent className="pt-6">
                  {/* Overview Tab */}
                  <TabsContent value="overview" className="space-y-6">
                    <div className="grid md:grid-cols-2 gap-6">
                      {/* Personal Information */}
                      <Card className="border-0 shadow-sm bg-gradient-to-b from-white to-gray-50">
                        <CardHeader>
                          <CardTitle className="flex items-center gap-2">
                            <div className="p-2 bg-blue-100 rounded-lg">
                              <User className="h-5 w-5 text-blue-600" />
                            </div>
                            Personal Information
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {[
                            {
                              icon: Mail,
                              label: "Email",
                              value: computed.email,
                              color: "text-blue-600",
                              bg: "bg-blue-50",
                            },
                            {
                              icon: Phone,
                              label: "Phone",
                              value: computed.contactNumber,
                              color: "text-emerald-600",
                              bg: "bg-emerald-50",
                            },
                            {
                              icon: Globe,
                              label: "Nationality",
                              value: computed.nationality,
                              color: "text-violet-600",
                              bg: "bg-violet-50",
                            },
                            {
                              icon: Award,
                              label: "Employment Type",
                              value: computed.employmentType,
                              color: "text-amber-600",
                              bg: "bg-amber-50",
                            },
                            {
                              icon: Calendar,
                              label: "Applied Date",
                              value: computed.__ui.appliedDate,
                              color: "text-rose-600",
                              bg: "bg-rose-50",
                            },
                          ].map((item, idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-4 p-3 hover:bg-white rounded-lg transition-colors"
                            >
                              <div className={`p-2 rounded-lg ${item.bg}`}>
                                <item.icon
                                  className={`h-4 w-4 ${item.color}`}
                                />
                              </div>
                              <div className="flex-1">
                                <p className="text-sm text-gray-500">
                                  {item.label}
                                </p>
                                <p className="font-medium">
                                  {safeText(item.value)}
                                </p>
                              </div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>

                      {/* Professional Details */}
                      <Card className="border-0 shadow-sm bg-gradient-to-b from-white to-gray-50">
                        <CardHeader>
                          <CardTitle className="flex items-center gap-2">
                            <div className="p-2 bg-emerald-100 rounded-lg">
                              <Briefcase className="h-5 w-5 text-emerald-600" />
                            </div>
                            Professional Details
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <p className="text-sm text-gray-500">
                                Basic Salary
                              </p>
                              <div className="flex items-center gap-2">
                                <DollarSign className="h-4 w-4 text-gray-500" />
                                <p className="font-semibold text-lg">
                                  {safeText(computed.basicSalary)}
                                </p>
                              </div>
                            </div>
                            <div className="space-y-2">
                              <p className="text-sm text-gray-500">Allowance</p>
                              <p className="font-semibold text-lg">
                                {safeText(computed.allowance)}
                              </p>
                            </div>
                          </div>

                          <Separator />

                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-sm text-gray-500">
                                Education Records
                              </p>
                              <Badge variant="outline">
                                {computed.educations?.length ?? 0}
                              </Badge>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  </TabsContent>

                  {/* Documents Tab */}
                  <TabsContent value="documents" className="space-y-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                      <div>
                        <h3 className="text-lg font-semibold">
                          Documents & Files
                        </h3>
                        <p className="text-gray-600 text-sm">
                          Manage candidate documents and attachments
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                          <Input
                            placeholder="Search documents..."
                            className="pl-10 w-64"
                          />
                        </div>
                        <Button className="gap-2 bg-gradient-to-r from-blue-600 to-blue-700">
                          <Upload className="h-4 w-4" />
                          Upload
                        </Button>
                      </div>
                    </div>

                    <div className="border rounded-2xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="text-left p-4 font-medium text-gray-700">
                                <div className="flex items-center gap-2">
                                  <FileText className="h-4 w-4" />
                                  Document
                                </div>
                              </th>
                              <th className="text-left p-4 font-medium text-gray-700">
                                Status
                              </th>
                              <th className="text-left p-4 font-medium text-gray-700">
                                Uploaded
                              </th>
                              <th className="text-left p-4 font-medium text-gray-700">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {documents.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="p-8 text-center">
                                  <div className="max-w-md mx-auto">
                                    <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                                      <FolderOpen className="h-8 w-8 text-gray-400" />
                                    </div>
                                    <h4 className="font-medium text-gray-900 mb-2">
                                      No documents uploaded
                                    </h4>
                                    <p className="text-gray-600 text-sm mb-4">
                                      Upload documents to keep candidate records
                                      organized
                                    </p>
                                    <Button className="gap-2">
                                      <Upload className="h-4 w-4" />
                                      Upload First Document
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            ) : (
                              documents.map((doc: any, index: number) => (
                                <tr
                                  key={index}
                                  className="hover:bg-gray-50 transition-colors"
                                >
                                  <td className="p-4">
                                    <div className="flex items-center gap-3">
                                      <div className="p-2.5 bg-blue-50 rounded-xl">
                                        <FileText className="h-5 w-5 text-blue-600" />
                                      </div>
                                      <div>
                                        <p className="font-medium">
                                          {formatDocumentTypeDisplay(doc.documentType || "", {
                                            candidateName: candidate?.fullName,
                                            fileName: doc.fileName,
                                          })}
                                        </p>
                                        <p className="text-sm text-gray-500">
                                          {doc.fileName?.toUpperCase() === (doc.documentType || "").toUpperCase()
                                            ? getDocumentTypeLabel(doc.documentType || "")
                                            : safeText(doc.fileName)}
                                        </p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="p-4">
                                    <Badge
                                      variant="outline"
                                      className="bg-emerald-50 text-emerald-700 border-emerald-200"
                                    >
                                      <Check className="h-3 w-3 mr-1" />
                                      Verified
                                    </Badge>
                                  </td>
                                  <td className="p-4">
                                    <div className="space-y-1">
                                      <p className="font-medium">
                                        {formatDate(doc.createdAt, false)}
                                      </p>
                                      <p className="text-sm text-gray-500">
                                        {doc.fileSize || "N/A"}
                                      </p>
                                    </div>
                                  </td>
                                  <td className="p-4">
                                    <div className="flex items-center gap-2">
                                      {doc.fileUrl ? (
                                        <>
                                          <Button asChild variant="ghost" size="icon" className="hover:bg-blue-50 hover:text-blue-600">
                                            <a href={doc.fileUrl} target="_blank" rel="noreferrer" title="View">
                                              <Eye className="h-4 w-4" />
                                            </a>
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="hover:bg-emerald-50 hover:text-emerald-600"
                                            onClick={() => handleDownload(doc)}
                                            disabled={downloadingId === (doc.id ?? "")}
                                            title="Download"
                                          >
                                            {downloadingId === (doc.id ?? "") ? (
                                              <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                              <Download className="h-4 w-4" />
                                            )}
                                          </Button>
                                        </>
                                      ) : (
                                        <>
                                          <Button variant="ghost" size="icon" disabled className="opacity-50">
                                            <Eye className="h-4 w-4" />
                                          </Button>
                                          <Button variant="ghost" size="icon" disabled className="opacity-50">
                                            <Download className="h-4 w-4" />
                                          </Button>
                                        </>
                                      )}
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="hover:bg-gray-100"
                                          >
                                            <MoreVertical className="h-4 w-4" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                          <DropdownMenuItem>
                                            Rename
                                          </DropdownMenuItem>
                                          <DropdownMenuItem>
                                            Move to Folder
                                          </DropdownMenuItem>
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem className="text-rose-600">
                                            Delete
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </TabsContent>

                  {/* Timeline Tab */}
                  <TabsContent value="timeline">
                    <TimelineTab timeline={candidate?.timeline ?? []} data={candidate as any} />
                  </TabsContent>

                  {/* Notes Tab */}
                  <TabsContent value="notes">
                    <div className="space-y-6">
                      <div className="flex justify-between items-center">
                        <div>
                          <h3 className="text-lg font-semibold">Notes</h3>
                          <p className="text-gray-600 text-sm">
                            Add private notes about this candidate
                          </p>
                        </div>
                        <Button className="gap-2">
                          <Edit className="h-4 w-4" />
                          Add Note
                        </Button>
                      </div>

                      <div className="p-6 bg-white border rounded-2xl">
                        <div className="text-center">
                          <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                            <MessageSquare className="h-8 w-8 text-gray-400" />
                          </div>
                          <h4 className="font-medium text-gray-900 mb-2">
                            No notes yet
                          </h4>
                          <p className="text-gray-600 text-sm mb-4">
                            Add your first note to track important details about
                            this candidate
                          </p>
                          <Button variant="outline" className="gap-2">
                            <Edit className="h-4 w-4" />
                            Write First Note
                          </Button>
                        </div>
                      </div>
                    </div>
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>
          </div>

          {/* Sidebar - 1/3 width */}
          <div className="space-y-6">
            {/* Contact Info */}
            <Card className="border-0 shadow-lg rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className="p-2 bg-emerald-100 rounded-lg">
                    <Phone className="h-5 w-5 text-emerald-600" />
                  </div>
                  Contact Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  {
                    icon: Mail,
                    label: "Primary Email",
                    value: computed.email,
                    action: "Send Email",
                  },
                  {
                    icon: Phone,
                    label: "Phone Number",
                    value: computed.contactNumber,
                    action: "Call",
                  },
                  {
                    icon: MapPin,
                    label: "Current Location",
                    value: computed.__ui.location,
                    action: "View Map",
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between p-3 hover:bg-gray-50 rounded-lg transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-gray-100 rounded-lg">
                        <item.icon className="h-4 w-4 text-gray-600" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">{item.label}</p>
                        <p className="font-medium">{safeText(item.value)}</p>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="text-blue-600">
                      {item.action}
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
