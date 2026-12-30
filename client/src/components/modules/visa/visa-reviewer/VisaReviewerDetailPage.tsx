"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import { getAllCandidatesByVisaReviewer, getCandidatePoliceClearanceStatus } from "@/api/visa-reviewer";
import { canShowOnboardingProceedActions } from "@/utils/onboarding-workflow";
import type { VisaReviewerCandidate } from "@/api/visa-reviewer";
import { getCandidateDetailsById } from "@/api/onboarding-team";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import ActionButtons from "./ActionButtons";
import { slugify } from "@/utils/slug-id";
import CandidatePoliceClearanceStatusBanner from "@/components/modules/visa/shared/CandidatePoliceClearanceStatusBanner";

/** Ensure value is a string for display (API may return objects e.g. designation/department). */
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

function mapToOnboardingData(candidate: any): OnboardingCandidateData {
  const str = (v: unknown) =>
    (toDisplayString(v) || (typeof v === "string" ? v : null)) ?? undefined;
  const docs = Array.isArray(candidate.documents) ? candidate.documents : [];
  const timeline = Array.isArray(candidate.timeline) ? candidate.timeline : [];
  // Spread full API response so all fields (visaImmigration, bank, salary, etc.) are available
  return {
    ...candidate,
    id: candidate.id,
    fullName: candidate.fullName || candidate.candidateName || undefined,
    nameWithInitials: str(candidate.nameWithInitials) ?? undefined,
    employeeId: candidate.employeeId ?? undefined,
    email: candidate.email ?? undefined,
    contactNumber: candidate.contactNumber ?? undefined,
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
    commencementDate: candidate.commencementDate ?? undefined,
    createdAt: candidate.createdAt ?? undefined,
    updatedAt: candidate.updatedAt ?? undefined,
    status: candidate.status ?? undefined,
    documents: docs,
    timeline: timeline,
    entryType: str(candidate.entryType) ?? undefined,
    isExpat: candidate.isExpat ?? undefined,
    nicOrPassport: str(candidate.nicOrPassport) ?? undefined,
    gender: str(candidate.gender) ?? undefined,
    dateOfBirth: candidate.dateOfBirth ?? undefined,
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
    contractEndDate: candidate.contractEndDate ?? undefined,
    probationPeriod: str(candidate.probationPeriod) ?? undefined,
    shiftTime: str(candidate.shiftTime) ?? undefined,
  };
}

/** Raw application shape for ActionButtons (id + display data). */
function toApplicationData(candidate: any) {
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
    currentStep: candidate.currentStep ?? null,
  };
}


export default function VisaReviewerDetailPage() {
  const params = useParams<{ filter: string; id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = params?.id;
  const filter = (params?.filter ?? "total") as string;
  const backHref = `/visa/reviewer/${filter}`;
  const backLabel = filter === "pending" ? "Back to pending" : "Back to list";
  const handleBack = useBackNavigation(backHref);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [application, setApplication] = useState<ReturnType<
    typeof toApplicationData
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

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
      // Prefer full details from onboarding API (includes documents + timeline)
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
          const name =
            (candidate.fullName as string) ||
            (candidate.candidateName as string) ||
            "";
          if (name && !searchParams.get("name")) {
            router.replace(
              `/visa/reviewer/${filter}/${candidateId}?name=${encodeURIComponent(slugify(name))}`,
              { scroll: false }
            );
          }
          setLoading(false);
          return;
        }
      } catch {
        // Fall through to list-based fetch
      }
      // Fallback: fetch from visa reviewer list (same status as current tab)
      const statusParam =
        filter === "pending"
          ? "PENDING"
          : filter === "approved"
          ? "APPROVED"
          : filter === "reverted"
          ? "RETURNED"
          : undefined;
      const res = await getAllCandidatesByVisaReviewer(statusParam, {
        search: candidateId,
        limit: 10,
      });
      if (!res?.success || !Array.isArray(res.data)) {
        setError(res?.message ?? "Failed to load applications");
        setData(null);
        setApplication(null);
        setLoading(false);
        return;
      }
      const candidate = res.data.find(
        (c: VisaReviewerCandidate) => String(c.id) === String(candidateId)
      );
      if (candidate) {
        setData(mapToOnboardingData(candidate));
        setApplication(toApplicationData(candidate));
        const name = candidate.candidateName || candidate.fullName || "";
        if (name && !searchParams.get("name")) {
          router.replace(
            `/visa/reviewer/${filter}/${candidateId}?name=${encodeURIComponent(slugify(name))}`,
            { scroll: false }
          );
        }
      } else {
        setError("Application not found");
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

  // bfcache: when Chrome restores the page from the back/forward cache,
  // useEffect does not re-run — the page snapshots stale React state.
  // e.persisted === true means this is a bfcache restoration, not a normal load.
  useEffect(() => {
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setRefreshTrigger((p) => p + 1);
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const handleRefresh = () => setRefreshTrigger((p) => p + 1);

  // Only show Approve / Request Correction when the candidate is currently at the
  // VISA_REVIEWER workflow step — not just any IN_PROGRESS status.
  const showActionButtons =
    (filter === "pending" || filter === "reverted") &&
    !loading &&
    !error &&
    application &&
    canShowOnboardingProceedActions(application.status as string) &&
    application.currentStep?.role === "VISA_REVIEWER";

  const handleActionSuccess = (_message: string) => {
    handleRefresh();
    // Redirect back to the list for the current section (e.g. pending table after approve)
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
        headerExtra={
          application?.isExpat && application?.id ? (
            <CandidatePoliceClearanceStatusBanner
              candidateId={application.id}
              isExpat={!!application.isExpat}
              fetcher={getCandidatePoliceClearanceStatus}
            />
          ) : null
        }
        headerActions={null}
        hasFixedActionBar={!!showActionButtons}
        showVisaSection={true}
      />

      {showActionButtons && application && (
        <ActionButtons
          id={application.id}
          data={application}
          onSuccess={handleActionSuccess}
          onRefresh={handleRefresh}
        />
      )}
    </>
  );
}
