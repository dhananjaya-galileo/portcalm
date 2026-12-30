import { format } from "date-fns";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ArrowLeft,
  ChevronRight,
  Globe,
  Printer,
  Share2,
  Copy,
  RefreshCw,
} from "lucide-react";

interface CandidateHeaderProps {
  data: any;
  onRefresh: () => void;
  backPath: string;
  hideEmployeeId?: boolean;
  hideStatus?: boolean;
}

export default function CandidateHeader({
  data,
  onRefresh,
  backPath,
  hideEmployeeId = false,
  hideStatus = false,
}: CandidateHeaderProps) {
  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "APPROVED":
        return "bg-green-100 text-green-800 border-green-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      case "RETURNED":
        return "bg-blue-100 text-blue-800 border-blue-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const documents = Array.isArray(data?.documents) ? data.documents : [];
  const profilePhotoDoc = documents.find(
    (d: { documentType?: string }) =>
      (d.documentType ?? "").toUpperCase().replace(/_/g, "-") === "PROFILE-PHOTO"
  );
  const profilePhotoUrl =
    (profilePhotoDoc?.fileUrl as string) ?? data?.profilePhotoUrl ?? data?.profileImage;

  const getAvatarFallback = () => {
    if (!data?.fullName) return "?";
    return data.fullName
      .split(" ")
      .map((n: string) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // Get safe back path - default to total if invalid
  const getSafeBackPath = () => {
    if (backPath.includes("pending")) return backPath;
    if (backPath.includes("approved")) return backPath;
    if (backPath.includes("reverted")) return backPath;
    if (backPath.includes("corrections")) return backPath;
    if (backPath.includes("total")) return backPath;
    return "/division-head/total"; // Default to total route
  };

  const getBackButtonText = () => {
    if (backPath.includes("pending")) return "Pending List";
    if (backPath.includes("approved")) return "Approved List";
    if (backPath.includes("reverted")) return "Reverted List";
    if (backPath.includes("corrections")) return "Corrections List";
    if (backPath.includes("total")) return "Total List";
    return "Total List"; // Always show "Total List" for invalid paths
  };

  const safeBackPath = getSafeBackPath();
  const backButtonText = getBackButtonText();

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        {/* <Button variant="ghost" size="sm" asChild className="px-2 h-8">
          <Link href={safeBackPath} className="flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            {backButtonText}
          </Link>
        </Button>
        <ChevronRight className="h-4 w-4" />
        <span className="font-medium text-gray-700">Candidate Review</span> */}
        
        {/* <Button
          variant="ghost"
          size="sm"
          onClick={onRefresh}
          className="ml-auto px-2 h-8"
        >
          <RefreshCw className="h-4 w-4" />
        </Button> */}
      </div>

      {/* Header Content */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="flex items-start gap-6 py-6">
          <Avatar className="h-20 w-20 rounded-full border-4 border-white shadow-lg shrink-0">
            {profilePhotoUrl ? (
              <AvatarImage
                src={profilePhotoUrl}
                alt={data?.fullName}
                className="object-cover"
              />
            ) : null}
            <AvatarFallback className="rounded-full text-lg bg-gradient-to-br from-blue-500 to-purple-600 text-white">
              {getAvatarFallback()}
            </AvatarFallback>
          </Avatar>

          <div className="space-y-3">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 leading-tight">
                {data?.fullName || "Candidate"}
              </h1>
              {data?.applicantType && (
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

            <p className="text-sm text-gray-500 flex flex-wrap items-center gap-2">
              {!hideEmployeeId && (
                <>
                  <span>ID: {data?.employeeId}</span>
                  <span>•</span>
                </>
              )}
              <span>{data?.positionAppliedFor}</span>
            </p>

            <span className="text-xs text-gray-700">
              Onboarded On: {data?.createdAt ? format(new Date(data.createdAt), "MMM d, yyyy") : ""}
            </span>

            <div className="flex items-center gap-2 pt-2">
              {!hideStatus && (
                <Badge
                  variant="secondary"
                  className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusColor(
                    data?.status
                  )}`}
                >
                  {data?.status || "PENDING"}
                </Badge>
              )}

              {data?.isExpat && (
                <Badge
                  variant="outline"
                  className="rounded-full px-3 py-1 text-xs flex items-center gap-1"
                >
                  <Globe className="h-3 w-3" />
                  Expat
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        {/* <div className="flex items-center gap-2 lg:self-center self-start">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9">
                  <Printer className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Print</TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9">
                  <Copy className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Copy Link</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div> */}
      </div>
    </div>
  );
}