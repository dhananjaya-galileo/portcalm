"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import { getPoeaCandidateById, updateAirmailNumber } from "@/api/visa-poea";
import { getCandidateDetailsById } from "@/api/onboarding-team";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import PoeaActionButtons from "./PoeaActionButtons";

function toDisplayString(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const key = "title" in value ? "title" : "name" in value ? "name" : null;
    if (
      key &&
      key in value &&
      typeof (value as Record<string, unknown>)[key] === "string"
    ) {
      return (value as Record<string, unknown>)[key] as string;
    }
  }
  return "";
}

function mapToOnboardingData(candidate: Record<string, unknown>): OnboardingCandidateData {
  const str = (v: unknown) =>
    (toDisplayString(v) || (typeof v === "string" ? v : null)) ?? undefined;
  const docs = Array.isArray(candidate.documents) ? candidate.documents : [];
  const timeline = Array.isArray(candidate.timeline) ? candidate.timeline : [];
  return {
    ...candidate,
    id: candidate.id as string,
    fullName: (candidate.fullName || candidate.candidateName) as string | undefined,
    nameWithInitials: str(candidate.nameWithInitials) ?? undefined,
    employeeId: candidate.employeeId as string | undefined,
    email: candidate.email as string | undefined,
    contactNumber: candidate.contactNumber as string | undefined,
    positionAppliedFor:
      str(candidate.positionAppliedFor) ||
      str(candidate.designation) ||
      undefined,
    designation:
      str(candidate.designation) ||
      str(candidate.positionAppliedFor) ||
      undefined,
    divisionCode: str(candidate.divisionCode) ?? undefined,
    subdivisionCode: str(candidate.subdivisionCode) ?? undefined,
    employmentType: str(candidate.employmentType) ?? undefined,
    nationality: str(candidate.nationality) ?? undefined,
    commencementDate: candidate.commencementDate as string | undefined,
    createdAt: candidate.createdAt as string | undefined,
    updatedAt: candidate.updatedAt as string | undefined,
    status: candidate.status as string | undefined,
    documents: docs,
    timeline: timeline,
    entryType: str(candidate.entryType) ?? undefined,
    isExpat: candidate.isExpat as boolean | undefined,
    nicOrPassport: str(candidate.nicOrPassport) ?? undefined,
    gender: str(candidate.gender) ?? undefined,
    dateOfBirth: candidate.dateOfBirth as string | undefined,
    placeOfBirth: str(candidate.placeOfBirth) ?? undefined,
    maritalStatus: str(candidate.maritalStatus) ?? undefined,
    religion: str(candidate.religion) ?? undefined,
    tinNumber: str(candidate.tinNumber) ?? undefined,
    grade: str(candidate.grade) ?? undefined,
    workLocation: str(candidate.workLocation) ?? undefined,
    permanentAddress: str(candidate.permanentAddress) ?? undefined,
    residentialAddress: str(candidate.residentialAddress) ?? undefined,
    countryOfResidence: str(candidate.countryOfResidence) ?? undefined,
    province: str(candidate.province) ?? undefined,
    calledName: str(candidate.calledName) ?? undefined,
    contractEndDate: candidate.contractEndDate as string | undefined,
    probationPeriod: str(candidate.probationPeriod) ?? undefined,
    shiftTime: str(candidate.shiftTime) ?? undefined,
  };
}

function toApplicationData(candidate: Record<string, unknown>) {
  return {
    id: candidate.id,
    fullName: candidate.fullName || candidate.candidateName || "N/A",
    name: candidate.fullName || candidate.candidateName || "N/A",
    designation:
      toDisplayString(candidate.designation) ||
      toDisplayString(candidate.positionAppliedFor) ||
      "N/A",
    nationality: toDisplayString(candidate.nationality) || "N/A",
    email: candidate.email || "N/A",
    contactNumber: candidate.contactNumber || "N/A",
    employeeId: candidate.employeeId || "N/A",
    employmentType: toDisplayString(candidate.employmentType) || "N/A",
    divisionCode: toDisplayString(candidate.divisionCode) || "N/A",
    subdivisionCode: toDisplayString(candidate.subdivisionCode) || "N/A",
    status: candidate.status || "PENDING",
    entryType: toDisplayString(candidate.entryType) || "N/A",
    commencementDate: candidate.commencementDate ?? null,
    createdAt: candidate.createdAt ?? null,
    updatedAt: candidate.updatedAt ?? null,
    isExpat: candidate.isExpat ?? false,
  };
}

function isActionableStatus(status: string | undefined): boolean {
  const s = (status ?? "").toUpperCase();
  return [
    "PENDING",
    "UNDER_REVIEW",
    "UNDER REVIEW",
    "REVIEWING",
    "IN_REVIEW",
    "IN REVIEW",
    "IN_PROGRESS",
  ].includes(s);
}

export default function PoeaCandidateDetailPage() {
  const params = useParams<{ id: string; filter?: string }>();
  const id = params?.id;
  const filter = params?.filter || "total";

  const backHref = `/visa/poea/${filter}`;
  const backLabel = `Back to ${filter.charAt(0).toUpperCase() + filter.slice(1)} list`;
  const handleBack = useBackNavigation(backHref);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [application, setApplication] = useState<ReturnType<
    typeof toApplicationData
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [airmailNumber, setAirmailNumber] = useState("");
  const [airmailSaving, setAirmailSaving] = useState(false);
  const [airmailMessage, setAirmailMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchDetails = async () => {
    const candidateId =
      typeof id === "string" ? id : id != null ? String(id) : "";
    if (!candidateId) {
      setError("Application ID is missing");
      setLoading(false);
      setData(null);
      setApplication(null);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      // Prefer POEA review API (includes documents with fileUrl, timeline, approval history)
      try {
        const raw = await getPoeaCandidateById(candidateId);
        if (raw && typeof raw === "object" && "id" in raw) {
          const candidate = raw as Record<string, unknown>;
          setData(mapToOnboardingData(candidate));
          setApplication(toApplicationData(candidate));
          setAirmailNumber((candidate.airMailNumber as string) ?? "");
          setLoading(false);
          return;
        }
      } catch {
        // Fall through to onboarding API
      }
      // Fallback: onboarding API (includes documents + timeline)
      try {
        const res = await getCandidateDetailsById(candidateId);
        const raw =
          res && typeof res === "object" && "data" in res
            ? (res as { data?: unknown }).data
            : res;
        if (raw && typeof raw === "object" && "id" in raw) {
          const candidate = raw as Record<string, unknown>;
          setData(mapToOnboardingData(candidate));
          setApplication(toApplicationData(candidate));
        } else {
          setError("Application not found");
          setData(null);
          setApplication(null);
        }
      } catch {
        setError("Failed to load application details");
        setData(null);
        setApplication(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load application details"
      );
      setData(null);
      setApplication(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id, refreshTrigger]);

  const handleRefresh = () => setRefreshTrigger((p) => p + 1);

  const handleAirmailUpdate = async () => {
    if (!airmailNumber.trim() || !id) return;
    setAirmailSaving(true);
    setAirmailMessage(null);
    const res = await updateAirmailNumber(String(id), airmailNumber.trim());
    setAirmailSaving(false);
    if (res.success) {
      setAirmailMessage({ type: "success", text: "Airmail number updated successfully." });
    } else {
      setAirmailMessage({ type: "error", text: res.message || "Failed to update airmail number." });
    }
  };

  // Don't show action buttons on total or approved pages
  const shouldShowActions = !loading && 
    !error && 
    application && 
    filter !== "total" && 
    filter !== "approved" && 
    isActionableStatus(application.status as string);

  const handleActionSuccess = (message: string) => {
    handleRefresh();
    handleBack();
  };

  return (
    <>
      <OnboardingCandidateDetailsView
        data={data}
        loading={loading}
        error={error}
        backHref={backHref}
        backLabel={backLabel}
        onRefresh={fetchDetails}
        headerActions={null}
        hasFixedActionBar={!!shouldShowActions}
        showVisaSection={true}
      />

      {!loading && !error && filter === "approved" && (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 shadow-lg px-6 py-4">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <label className="text-sm font-medium text-gray-700 whitespace-nowrap">
              Airmail Number
            </label>
            <input
              type="text"
              value={airmailNumber}
              onChange={(e) => setAirmailNumber(e.target.value)}
              placeholder="Enter airmail number"
              className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleAirmailUpdate}
              disabled={airmailSaving || !airmailNumber.trim()}
              className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {airmailSaving ? "Saving..." : "Update Airmail"}
            </button>
            {airmailMessage && (
              <span
                className={`text-sm whitespace-nowrap ${
                  airmailMessage.type === "success" ? "text-green-600" : "text-red-600"
                }`}
              >
                {airmailMessage.text}
              </span>
            )}
          </div>
        </div>
      )}

      {shouldShowActions && application && (
        <PoeaActionButtons
          id={String(application.id)}
          data={application}
          onSuccess={handleActionSuccess}
          onRefresh={handleRefresh}
        />
      )}
    </>
  );
}
