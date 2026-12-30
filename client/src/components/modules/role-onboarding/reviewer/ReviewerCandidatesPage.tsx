"use client";

import { useMemo } from "react";
import ReviewerStatsCards from "./ReviewerStatsCard";

type Candidate = {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  divisionCode: string;
  employmentType: string;
  currentStep: string | null;
};

type PageType = "total" | "pending" | "approved" | "reverted";

export default function ReviewerCandidatesPage({
  page,
  candidates,
  loading,
  error,
  onRefresh,
}: {
  page: PageType;
  candidates: Candidate[];
  loading: boolean;
  error: string;
  onRefresh?: () => void;
}) {
  const total = candidates.length;
  const approved = candidates.filter(
    (c) => c.currentStep === "approved",
  ).length;
  const pending = candidates.filter((c) => c.currentStep === null).length;
  const reverted = candidates.filter(
    (c) => c.currentStep === "reverted",
  ).length;

  const filteredCandidates = useMemo(() => {
    if (page === "total") return candidates;
    if (page === "pending")
      return candidates.filter((c) => c.currentStep === null);
    if (page === "approved")
      return candidates.filter((c) => c.currentStep === "approved");
    if (page === "reverted")
      return candidates.filter((c) => c.currentStep === "reverted");
    return candidates;
  }, [candidates, page]);

  const pageTitle = useMemo(() => {
    if (page === "total") return "Total Candidates";
    if (page === "pending") return "Pending Candidates";
    if (page === "approved") return "Approved Candidates";
    if (page === "reverted") return "Reverted Candidates";
    return "Candidates";
  }, [page]);

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Onboarding Reviewer Dashboard</h1>
          <p className="text-sm text-gray-600 mt-1">{pageTitle}</p>
        </div>

        <button
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 text-sm"
        >
          Refresh
        </button>
      </div>

      {/* ✅ Stats Cards */}
      <ReviewerStatsCards
        total={total}
        approved={approved}
        pending={pending}
        reverted={reverted}
      />

      {/* Optional: You can render table here using filteredCandidates */}

      {loading && (
        <div className="p-4 bg-white border rounded-xl">Loading...</div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
          {error}
        </div>
      )}
    </div>
  );
}
