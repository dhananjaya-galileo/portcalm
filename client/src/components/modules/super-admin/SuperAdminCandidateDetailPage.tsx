"use client";

import React, { useState, useEffect } from "react";
import { getCandidateById } from "@/api/executives";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useBackNavigation, canGoBack } from "@/hooks/useBackNavigation";
import { CandidateHeader } from "@/components/modules/executive/DetailsPage/CandidateHeader";
import { CandidateTabs } from "@/components/modules/executive/DetailsPage/CandidateTabs";
import { Candidate } from "@/components/modules/executive/DetailsPage/types";
import CancelOrWithdrawSection from "@/components/common/onboarding-role/CancelOrWithdrawSection";
import RestoreApplicationSection from "@/components/common/onboarding-role/RestoreApplicationSection";
import SuperAdminDivisionActions from "./SuperAdminDivisionActions";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";

interface SuperAdminCandidateDetailPageProps {
  id: string;
  backPath: string;
  /** HR Data Analyst: view only, with no status or document actions. */
  readOnly?: boolean;
}

export default function SuperAdminCandidateDetailPage({
  id,
  backPath,
  readOnly = false,
}: SuperAdminCandidateDetailPageProps) {
  const handleBack = useBackNavigation(backPath);
  const isSuperAdmin = useAuthStore((s) => s.auth?.user?.role) === Role.SUPER_ADMIN;
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCandidateDetails();
  }, [id]);

  const fetchCandidateDetails = async () => {
    setIsLoading(true);
    try {
      const response = await getCandidateById(id);
      if (response.success) {
        setCandidate(response.data);
      } else {
        setError("Candidate not found");
      }
    } catch (err) {
      console.error("Error fetching candidate details:", err);
      setError("Failed to load candidate details");
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
          <div className="animate-pulse space-y-6">
            <div className="h-8 w-64 bg-gray-200 rounded" />
            <div className="h-64 w-full bg-gray-200 rounded-xl" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-96 rounded-xl bg-gray-200" />
              <div className="h-96 rounded-xl bg-gray-200" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !candidate) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-4xl mx-auto">
          <div className="mb-6">
            <Link
              href={backPath}
              onClick={(e) => {
                if (canGoBack()) {
                  e.preventDefault();
                  handleBack();
                }
              }}
              className="inline-flex items-center text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Candidates
            </Link>
          </div>
          <Card>
            <CardContent className="py-12 text-center">
              <div className="text-lg font-medium text-gray-900 mb-2">
                {error || "Candidate not found"}
              </div>
              <Button
                variant="outline"
                onClick={handleBack}
                className="mt-4"
              >
                Return to Candidates
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        <CandidateHeader
          candidate={candidate}
          onRefresh={fetchCandidateDetails}
          actions={
            isSuperAdmin && candidate.isExpat ? (
              <SuperAdminDivisionActions
                candidate={candidate}
                onSuccess={fetchCandidateDetails}
              />
            ) : undefined
          }
        />
        {!readOnly && (
          <>
            <CancelOrWithdrawSection
              candidateId={candidate.id}
              candidateName={candidate.fullName}
              status={candidate.status}
              onSuccess={fetchCandidateDetails}
              redirectOnSuccess={backPath}
            />
            <RestoreApplicationSection
              candidateId={candidate.id}
              candidateName={candidate.fullName}
              status={candidate.status}
              onSuccess={fetchCandidateDetails}
              redirectOnSuccess={backPath}
            />
          </>
        )}
        <CandidateTabs
          candidate={candidate}
          showContractLetterTab={false}
          showOfferLetterTab={false}
          allowDocumentReplace={!readOnly}
          onRefresh={fetchCandidateDetails}
        />
      </div>
    </div>
  );
}
