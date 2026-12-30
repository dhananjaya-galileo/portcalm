// app/(dashboard)/executive/candidate-details/[id]/components/CandidateHeader.tsx
import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ChevronRight,
  Globe,
  RefreshCw,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { Candidate } from "./types";

interface CandidateHeaderProps {
  candidate: Candidate;
  onRefresh: () => void;
  /** Optional link for "Edit Profile" (e.g. Division ER). */
  editHref?: string;
  editLabel?: string;
  /** Extra action buttons rendered next to Refresh (e.g. Super Admin Division Actions). */
  actions?: React.ReactNode;
}

export function CandidateHeader({
  candidate,
  onRefresh,
  editHref,
  editLabel,
  actions,
}: CandidateHeaderProps) {
  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "APPROVED":
        return "bg-green-100 text-green-800 border-green-200";
      case "REVERTED":
        return "bg-rose-100 text-rose-800 border-rose-200";
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "IN_REVIEW":
        return "bg-purple-100 text-purple-800 border-purple-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const documents = Array.isArray(candidate.documents) ? candidate.documents : [];
  const profilePhotoDoc = documents.find(
    (d) =>
      (d.documentType ?? "").toUpperCase().replace(/_/g, "-") === "PROFILE-PHOTO"
  );
  const profilePhotoUrl =
    candidate.profilePhotoUrl ?? (profilePhotoDoc?.fileUrl as string | undefined);

  const getAvatarFallback = () => {
    return candidate.fullName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}

      {/* Header Content */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="flex items-start gap-6 py-6">
          <Avatar className="h-20 w-20 rounded-full border-4 border-white shadow-lg shrink-0">
            {profilePhotoUrl ? (
              <AvatarImage
                src={profilePhotoUrl}
                alt={candidate.fullName}
                className="object-cover"
              />
            ) : null}
            <AvatarFallback className="rounded-full text-lg bg-gradient-to-br from-blue-500 to-purple-600 text-white">
              {getAvatarFallback()}
            </AvatarFallback>
          </Avatar>

          <div className="space-y-3">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 leading-tight">
              {candidate.fullName}
            </h1>

            <p className="text-sm text-gray-500 flex flex-wrap items-center gap-2">
              <span>ID: {candidate.employeeId}</span>
              <span>•</span>
              <span>{candidate.positionAppliedFor}</span>
            </p>

            <span className="text-xs text-gray-700">
              Created At: {new Date(candidate.createdAt).toLocaleDateString()}
            </span>

            <div className="flex items-center gap-2 pt-2">
              <Badge
                variant="secondary"
                className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusColor(
                  candidate.status
                )}`}
              >
                {candidate.status?.replace(/_/g, " ") || "Unknown"}
              </Badge>

              {candidate.isExpat && (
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
        <div className="flex items-center gap-2 lg:self-center self-start">
          <Button variant="outline" onClick={onRefresh} className="h-9">
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          {actions}
          {editHref && (
            <Button asChild className="h-9" variant="default">
              <Link href={editHref} className="gap-2">
                <Pencil className="h-4 w-4" />
                {editLabel ?? "Edit Profile"}
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
