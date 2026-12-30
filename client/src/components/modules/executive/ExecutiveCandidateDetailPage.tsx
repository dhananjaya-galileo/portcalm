"use client";

import React, { useState, useEffect } from "react";
import { getCandidateById } from "@/api/executives";
import { useBackNavigation, canGoBack } from "@/hooks/useBackNavigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { CandidateHeader } from "./DetailsPage/CandidateHeader";
import { CandidateTabs } from "./DetailsPage/CandidateTabs";
import { ActionButtons } from "./DetailsPage/ActionButtons";
import { Candidate } from "./DetailsPage/types";
import CancelOrWithdrawSection from "@/components/common/onboarding-role/CancelOrWithdrawSection";
import RestoreApplicationSection from "@/components/common/onboarding-role/RestoreApplicationSection";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { ModalPortal } from "@/components/ui/modal-portal";

interface ExecutiveCandidateDetailPageProps {
  id: string;
  backPath: string;
  /** Filter context: "total" | "pending" | "approved" | "reverted". Approve button only shown when "pending". */
  filter?: string;
}

export default function ExecutiveCandidateDetailPage({
  id,
  backPath,
  filter,
}: ExecutiveCandidateDetailPageProps) {
  const handleBack = useBackNavigation(backPath);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const role = useAuthStore((s) => s.auth?.user?.role);
  // For GENERAL_HR_MANAGER: show Contract Letter tab unless the candidate is currently
  // at the SM_HR step (where they should use the "OK to Proceed" button instead).
  const showContractLetterTab =
    role === Role.GM ||
    (role === Role.GENERAL_HR_MANAGER &&
      candidate?.currentStep?.role !== "SENIOR_MANAGER_HR");

  // Hide the Approve Contract button for GENERAL_HR_MANAGER on the "total" filter page
  const showContractApprove =
    role === Role.GM ||
    !(role === Role.GENERAL_HR_MANAGER && filter === "total");

  // Hide the "OK to Proceed" action button for GENERAL_HR_MANAGER on the dashboard details page
  const showActionApprove = !(
    role === Role.GENERAL_HR_MANAGER 
  );

  useEffect(() => {
    fetchCandidateDetails();
  }, [id]);

  const fetchCandidateDetails = async (options?: { showLoading?: boolean }) => {
    const showLoading = options?.showLoading ?? true;
    if (showLoading) setIsLoading(true);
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

  const handleSuccess = (message: string) => {
    setSuccessMessage(message);
    setShowSuccess(true);
    setTimeout(() => {
      setShowSuccess(false);
      handleBack();
    }, 2000);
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
      {showSuccess && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-lg p-8 max-w-md mx-4">
              <div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
                <CheckCircle2 className="h-8 w-8 text-green-600" />
              </div>
              <h3 className="text-center text-xl font-semibold text-gray-900 mb-2">
                Success!
              </h3>
              <p className="text-center text-gray-600 mb-6">{successMessage}</p>
              <Button
                onClick={() => setShowSuccess(false)}
                className="w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
              >
                OK
              </Button>
            </div>
          </div>
        </ModalPortal>
      )}

      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6 pb-32">
        <CandidateHeader
          candidate={candidate}
          onRefresh={() => fetchCandidateDetails({ showLoading: false })}
        />
        <CancelOrWithdrawSection
          candidateId={candidate.id}
          candidateName={candidate.fullName}
          status={candidate.status}
          onSuccess={() => fetchCandidateDetails({ showLoading: false })}
          redirectOnSuccess={backPath}
        />
        <RestoreApplicationSection
          candidateId={candidate.id}
          candidateName={candidate.fullName}
          status={candidate.status}
          onSuccess={() => fetchCandidateDetails({ showLoading: false })}
          redirectOnSuccess={backPath}
        />
        <CandidateTabs
          candidate={candidate}
          showContractLetterTab={showContractLetterTab}
          showContractApprove={showContractApprove}
          onSuccess={handleSuccess}
          onRefresh={() => fetchCandidateDetails({ showLoading: false })}
        />
      </div>

      <ActionButtons
        candidate={candidate}
        showApprove={showActionApprove}
        onSuccess={handleSuccess}
        onRefresh={() => fetchCandidateDetails({ showLoading: false })}
      />
    </div>
  );
}
