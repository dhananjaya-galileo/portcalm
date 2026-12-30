"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ShieldAlert } from "lucide-react";

import DashboardHeader from "@/components/modules/division-head/DashboardHeader";
import DivisionHeadPeriodStats from "@/components/modules/division-head/DivisionHeadPeriodStats";
import RecentActivity from "@/components/modules/division-head/RecentActivity";
import OverviewCard from "@/components/modules/division-head/OverviewCard";
import ApplicationsChart from "@/components/modules/division-head/ApplicationsChart";
import {
  RecentActivitySkeleton,
  OverviewCardSkeleton,
  ApplicationsChartSkeleton,
} from "@/components/modules/division-head/DashboardSkeletons";
import { useDivisionHeadStats } from "@/components/modules/division-head/DivisionHeadStatsContext";

import { DashboardStats } from "@/types/division-head";
import { getAllCandidateByDivision } from "@/api/onboarding-division";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

type FilterType = "total" | "pending" | "approved" | "reverted" | "onboarding";

type ApiCandidate = {
  id: string;
  employeeId: string;
  employeeNo: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  employmentType: string;
  nationality: string;
  isExpat: boolean;
  commencementDate: string;
  createdAt: string;
  updatedAt: string;
};

export default function DivisionHeadDashboardPage({
  filter = "total",
}: {
  filter?: FilterType;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [candidates, setCandidates] = useState<ApiCandidate[]>([]);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  const { stats, summary, loading: summaryLoading, refetch: refetchSummary } = useDivisionHeadStats();

  // map route filter -> backend query param
  const filterToApiStatus: Record<
    FilterType,
    CandidateOnboardingStatus | undefined
  > = {
    total: undefined,
    pending: CandidateOnboardingStatus.PENDING,
    approved: CandidateOnboardingStatus.APPROVED,
    reverted: CandidateOnboardingStatus.REVERTED,
    onboarding: undefined,
  };

  const pageTitle = useMemo(() => {
    switch (filter) {
      case "total":
        return "All Applications";
      case "pending":
        return "Pending Applications";
      case "approved":
        return "Approved Applications";
      case "reverted":
        return "Reverted Applications";
      case "onboarding":
        return "Onboarding Applications";
      default:
        return "All Applications";
    }
  }, [filter]);

  const fetchCandidates = async () => {
    try {
      setLoading(true);
      setError("");

      const apiStatus = filterToApiStatus[filter]; // ✅ use mapping here

      const res = await getAllCandidateByDivision(apiStatus as unknown as CandidateOnboardingStatus);

      if (res?.success) {
        setCandidates(res.data || []);
      } else {
        setCandidates([]);
        setError("Failed to fetch candidates");
      }
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCandidates();
  }, [filter]);

  useEffect(() => {
    refetchSummary();
  }, [refetchSummary]);

  const lastUpdatedLabel = summary?.lastUpdated
    ? formatDistanceToNow(new Date(summary.lastUpdated), { addSuffix: true })
    : undefined;

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <DashboardHeader
        onRefresh={() => {
          fetchCandidates();
          refetchSummary();
          setStatsRefreshKey((k) => k + 1);
        }}
        onExport={() => {}}
        lastUpdated={summaryLoading ? undefined : lastUpdatedLabel}
      />

      <div className="p-6 space-y-6">
        {/* Police Clearance quick action */}
        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-50 rounded-lg">
                <ShieldAlert className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <h3 className="font-medium text-gray-900">Police Clearance</h3>
                <p className="text-sm text-gray-500">
                  Candidates missing police clearance certificate
                </p>
              </div>
            </div>
            <button
              onClick={() => router.push("/division-head/police-clearance")}
              className="flex items-center gap-2 border border-red-200 bg-red-50 px-5 py-3 rounded-xl font-medium text-red-700 hover:bg-red-100 transition-all duration-200"
            >
              <ShieldAlert className="h-5 w-5 text-red-600" />
              View Missing Clearance
            </button>
          </div>
        </div>

        <DivisionHeadPeriodStats refreshKey={statsRefreshKey} />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:items-start">
          <div className="lg:row-span-2 lg:min-h-0 flex flex-col">
            {summaryLoading ? (
              <ApplicationsChartSkeleton />
            ) : (
              <ApplicationsChart
                pending={stats.pending}
                approved={stats.approved}
                reverted={stats.reverted}
                inProgress={stats.inOnboarding}
              />
            )}
          </div>
          <div className="lg:col-span-2">
            {summaryLoading ? (
              <OverviewCardSkeleton />
            ) : (
              <OverviewCard
                total={stats.total}
                pending={stats.pending}
                approved={stats.approved}
                reverted={stats.reverted}
                correctionRequested={stats.correctionRequested}
              />
            )}
          </div>
          <div className="lg:col-span-2">
            {summaryLoading ? (
              <RecentActivitySkeleton />
            ) : (
              <RecentActivity
                items={summary?.recentActivity ?? []}
                maxItems={5}
              />
            )}
          </div>
        </div>

        {/* {loading && (
          <div className="p-4 bg-white border rounded-xl">Loading...</div>
        )}

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
            {error}
          </div>
        )} */}

        {/* {!loading && !error && (
          <div className="bg-white border rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="p-3 text-left">Employee ID</th>
                  <th className="p-3 text-left">Full Name</th>
                  <th className="p-3 text-left">Email</th>
                  <th className="p-3 text-left">Contact</th>
                  <th className="p-3 text-left">Position</th>
                  <th className="p-3 text-left">Division</th>
                  <th className="p-3 text-left">Type</th>
                </tr>
              </thead>

              <tbody>
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-4 text-center text-gray-500">
                      No candidates found
                    </td>
                  </tr>
                ) : (
                  candidates.map((c) => (
                    <tr key={c.id} className="border-b last:border-none">
                      <td className="p-3">{c.employeeId}</td>
                      <td className="p-3">{c.fullName}</td>
                      <td className="p-3">{c.email}</td>
                      <td className="p-3">{c.contactNumber}</td>
                      <td className="p-3">{c.positionAppliedFor}</td>
                      <td className="p-3">{c.divisionCode}</td>
                      <td className="p-3">{c.employmentType}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )} */}
      </div>
    </div>
  );
}
