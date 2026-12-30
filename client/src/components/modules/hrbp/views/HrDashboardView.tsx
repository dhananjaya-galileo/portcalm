"use client";

import {
  ClipboardClock,
  FileText,
  LayoutDashboard,
  TrendingUp,
  UserPlus,
  Users,
  Loader2,
  FileCheck,
  AlertTriangle,
} from "lucide-react";
import { format } from "date-fns";
import { HrStatCard } from "../HrStatCard";
import { useAuthStore } from "@/store/auth/auth.store";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getHrbpContractEnding,
  getHrbpEmployeesList,
  getHrbpJoinedEmployees,
  getHrbpOnboardingCandidates,
  getHrbpProbationEmployees,
  getRejoinPendingCandidates,
  type Contract,
  type EmployeeListStats,
} from "@/api/hrbp";
import { HrisEmployeeApprovalsSection } from "../HrisEmployeeApprovalsSection";
import { scopeParams } from "@/components/common/DivisionScopeFilter";
import {
  HrbpDateFilterBar,
  HrbpPeriodTables,
  useHrbpPeriodStats,
} from "../HrbpPeriodStats";
import type { HrbpPeriodCounts } from "@/api/hrbp";

type OfferStats = {
  totalOffers: number;
  pendingOffers: number;
  acceptedOffers: number;
  expiringSoon: number;
  expired: number;
};

type DashboardMetrics = {
  employeeTotal: number;
  employeeStats: EmployeeListStats | null;
  openOnboarding: number;
  totalOnboarding: number;
  localOnboarding: number;
  expatOnboarding: number;
  probationTotal: number;
  offerStats: OfferStats;
  contractEndingCount: number;
  contractsEndingSoon: Contract[];
  joinedTotal: number;
  rejoinPending: number;
};

function extractTotal(response: { data?: unknown } | null | undefined): number {
  const data = response?.data;
  if (!data) return 0;
  if (Array.isArray(data)) return data.length;
  if (typeof data === "object" && data !== null && "total" in data) {
    return Number((data as { total?: number }).total) || 0;
  }
  return 0;
}

function extractItems<T>(response: { data?: unknown } | null | undefined): T[] {
  const data = response?.data;
  if (!data) return [];
  if (Array.isArray(data)) return data as T[];
  if (typeof data === "object" && data !== null && "items" in data) {
    return ((data as { items?: T[] }).items ?? []) as T[];
  }
  return [];
}

const EMPTY_OFFER_STATS: OfferStats = {
  totalOffers: 0,
  pendingOffers: 0,
  acceptedOffers: 0,
  expiringSoon: 0,
  expired: 0,
};

/**
 * HRBP role view – live stats and quick links for own division scope.
 */
/** The four top cards, which are the ones that follow the division filter in
 *  All time. */
type ScopedCardTotals = Pick<
  HrbpPeriodCounts,
  "activeEmployees" | "openOnboarding" | "probation" | "offers"
>;

export function HrDashboardView() {
  const auth = useAuthStore((s) => s.auth);
  const router = useRouter();
  const period = useHrbpPeriodStats();
  const { divisionCode, subdivisionCode } = scopeParams(
    period.scope.divisionCode,
    period.scope.subdivisionCode,
  );
  const scopeKey =
    divisionCode || subdivisionCode
      ? `${divisionCode ?? ""}|${subdivisionCode ?? ""}`
      : null;
  // All time with a division selected: the four cards for that division only.
  const [scopedTotals, setScopedTotals] = useState<{
    key: string;
    values: ScopedCardTotals;
  } | null>(null);

  useEffect(() => {
    if (!scopeKey) return;
    let stale = false;
    const scope = { divisionCode, subDivisionCode: subdivisionCode };
    const candidates = (extra: { status?: string; stepOrders?: number[] } = {}) =>
      getHrbpOnboardingCandidates({ page: 1, limit: 1, ...scope, ...extra });
    Promise.all([
      getHrbpEmployeesList({ page: 1, limit: 1, ...scope }),
      candidates(),
      candidates({ status: "APPROVED" }),
      getHrbpProbationEmployees(1, 1, undefined, undefined, undefined, scope),
      candidates({ stepOrders: [5] }),
      candidates({ stepOrders: [6] }),
    ])
      .then(([employees, total, approved, probation, sent, accepted]) => {
        if (stale) return;
        setScopedTotals({
          key: scopeKey,
          values: {
            activeEmployees: extractTotal(employees),
            openOnboarding: Math.max(0, extractTotal(total) - extractTotal(approved)),
            probation: extractTotal(probation),
            offers: extractTotal(sent) + extractTotal(accepted),
          },
        });
      })
      .catch((error) => {
        console.error("Error loading HRBP division totals:", error);
      });
    return () => {
      stale = true;
    };
  }, [scopeKey, divisionCode, subdivisionCode]);

  /** Selected day's figure while the date filter is on, else the live figure. */
  const cardValue = (live: number, key: keyof HrbpPeriodCounts) => {
    if (!period.dateFilterOn) {
      if (!scopeKey) return live.toString();
      if (scopedTotals?.key !== scopeKey) return "…";
      return (scopedTotals.values[key as keyof ScopedCardTotals] ?? 0).toString();
    }
    if (!period.loaded) return "…";
    return (period.stats?.day[key] ?? 0).toString();
  };

  // Approval boxes. Date view: the selected day's numbers (in the selected
  // division), opening the HRBP lists with that card's requests. All time: the
  // live numbers and lists as before (those lists cannot filter by division).
  const approvalCounts =
    period.dateFilterOn && period.stats
      ? {
          reviewCount: period.stats.day.pendingReviews,
          pipCount: period.stats.day.pendingPips,
          confirmationCount: period.stats.day.pendingConfirmations,
        }
      : undefined;
  const approvalHref = (path: string, card: keyof HrbpPeriodCounts) => {
    const query = new URLSearchParams({ statsCard: card, statsDate: period.date });
    if (divisionCode) query.set("statsDivisionCode", divisionCode);
    if (subdivisionCode) query.set("statsSubdivisionCode", subdivisionCode);
    return `${path}?${query.toString()}`;
  };
  const approvalHrefs = period.dateFilterOn
    ? {
        reviewsHref: approvalHref("/hrbp/reviews", "pendingReviews"),
        pipsHref: approvalHref("/hrbp/pips", "pendingPips"),
        confirmationsHref: approvalHref(
          "/hrbp/confirmations",
          "pendingConfirmations",
        ),
      }
    : {};

  /** Date view: the list of exactly this card on the selected date. All time:
   *  the card's usual list. Both keep the selected division. */
  const cardRoute = (
    href: string,
    card: keyof ScopedCardTotals,
    allTimeParams: { division: string; subDivision: string },
  ) => {
    const query = new URLSearchParams();
    if (period.dateFilterOn) {
      query.set("statsCard", card);
      query.set("statsDate", period.date);
      if (divisionCode) query.set("statsDivisionCode", divisionCode);
      if (subdivisionCode) query.set("statsSubdivisionCode", subdivisionCode);
    } else {
      if (divisionCode) query.set(allTimeParams.division, divisionCode);
      if (subdivisionCode) query.set(allTimeParams.subDivision, subdivisionCode);
    }
    const qs = query.toString();
    return qs ? `${href}?${qs}` : href;
  };
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    employeeTotal: 0,
    employeeStats: null,
    openOnboarding: 0,
    totalOnboarding: 0,
    localOnboarding: 0,
    expatOnboarding: 0,
    probationTotal: 0,
    offerStats: EMPTY_OFFER_STATS,
    contractEndingCount: 0,
    contractsEndingSoon: [],
    joinedTotal: 0,
    rejoinPending: 0,
  });

  useEffect(() => {
    let cancelled = false;

    const loadDashboard = async () => {
      setLoading(true);
      try {
        const [
          employeesRes,
          onboardingTotalRes,
          onboardingApprovedRes,
          localRes,
          expatRes,
          offersSentRes,
          offersAcceptedRes,
          probationRes,
          contractsRes,
          joinedRes,
          rejoinRes,
        ] = await Promise.all([
          getHrbpEmployeesList({ page: 1, limit: 1 }),
          getHrbpOnboardingCandidates({ page: 1, limit: 1 }),
          getHrbpOnboardingCandidates({ page: 1, limit: 1, status: "APPROVED" }),
          getHrbpOnboardingCandidates({ page: 1, limit: 1, candidateType: "LOCAL" }),
          getHrbpOnboardingCandidates({ page: 1, limit: 1, candidateType: "EXPAT" }),
          getHrbpOnboardingCandidates({ page: 1, limit: 1, stepOrders: [5] }),
          getHrbpOnboardingCandidates({ page: 1, limit: 1, stepOrders: [6] }),
          getHrbpProbationEmployees(1, 1),
          getHrbpContractEnding({ page: 1, limit: 5, days: 90, sort: "endDate_asc" }),
          getHrbpJoinedEmployees({ page: 1, limit: 1 }),
          getRejoinPendingCandidates("pending"),
        ]);

        if (cancelled) return;

        const employeeData = employeesRes?.data;
        const employeeStats =
          employeeData &&
          !Array.isArray(employeeData) &&
          employeeData.stats
            ? employeeData.stats
            : null;

        const totalOnboarding = extractTotal(onboardingTotalRes);
        const approvedOnboarding = extractTotal(onboardingApprovedRes);
        const pendingOffers = extractTotal(offersSentRes);
        const acceptedOffers = extractTotal(offersAcceptedRes);

        setMetrics({
          employeeTotal: extractTotal(employeesRes),
          employeeStats,
          totalOnboarding,
          openOnboarding: Math.max(0, totalOnboarding - approvedOnboarding),
          localOnboarding: extractTotal(localRes),
          expatOnboarding: extractTotal(expatRes),
          probationTotal: extractTotal(probationRes),
          offerStats: {
            totalOffers: pendingOffers + acceptedOffers,
            pendingOffers,
            acceptedOffers,
            expiringSoon: 0,
            expired: 0,
          },
          contractEndingCount: extractTotal(contractsRes),
          contractsEndingSoon: extractItems<Contract>(contractsRes),
          joinedTotal: extractTotal(joinedRes),
          rejoinPending: Array.isArray(rejoinRes?.data) ? rejoinRes.data.length : 0,
        });
      } catch (error) {
        console.error("Error loading HRBP dashboard:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  const offerAcceptanceRate = useMemo(() => {
    const { totalOffers, acceptedOffers } = metrics.offerStats;
    if (!totalOffers) return "N/A";
    return `${Math.round((acceptedOffers / totalOffers) * 100)}%`;
  }, [metrics.offerStats]);

  const quickLinks = [
    {
      href: "/hrbp/employees",
      title: "Employee Directory",
      desc: "Search and manage employee records.",
    },
    {
      href: "/hrbp/onboarding",
      title: "Onboarding Management",
      desc: "Track candidates entering your divisions.",
    },
    {
      href: "/hrbp/candidates",
      title: "Candidate Management",
      desc: "View and follow up on the candidate pipeline.",
    },
    {
      href: "/hrbp/offers",
      title: "Offer Management",
      desc: "Monitor offers sent, accepted, and pending.",
    },
    {
      href: "/hrbp/probation",
      title: "Probation Tracking",
      desc: "Monitor employees on probation and review dates.",
    },
    {
      href: "/hrbp/marked-joined",
      title: "Division Marked Joined",
      desc: "Candidates marked as joined by division ER.",
    },
    {
      href: "/hrbp/contracts",
      title: "Contract Renewals",
      desc: "Track contracts nearing end date.",
    },
    {
      href: "/hrbp/offboarding",
      title: "Offboarding",
      desc: "Confirm EPF claims and manage exit formalities.",
    },
    {
      href: "/hrbp/reports",
      title: "Reports",
      desc: "Division reports and Excel exports.",
    },
  ];

  const formatDisplayDate = (value?: string) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return format(date, "dd-MMM-yyyy");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 flex items-center justify-center">
        <div className="flex items-center gap-2 text-gray-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading dashboard...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium border border-blue-100 mb-2">
            <LayoutDashboard className="h-3 w-3" />
            HRBP Dashboard
          </span>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome, {auth?.user?.name || "HR User"}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Your division overview and quick actions.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-4">
      <HrbpDateFilterBar period={period} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <HrStatCard
          title="Active Employees"
          description="Employees in your division scope."
          value={cardValue(metrics.employeeTotal, "activeEmployees")}
          icon={Users}
          highlight
          onClick={() =>
            router.push(
              cardRoute("/hrbp/employees", "activeEmployees", {
                division: "divisionFilter",
                subDivision: "subDivisionFilter",
              }),
            )
          }
          clickable
        />
        <HrStatCard
          title="Open Onboarding"
          description="Candidates still in onboarding workflows."
          value={cardValue(metrics.openOnboarding, "openOnboarding")}
          icon={UserPlus}
          onClick={() =>
            router.push(
              cardRoute("/hrbp/onboarding", "openOnboarding", {
                division: "division",
                subDivision: "subDivision",
              }),
            )
          }
          clickable
        />
        <HrStatCard
          title="Probations Tracking"
          description="Employees whose probation decisions are upcoming."
          value={cardValue(metrics.probationTotal, "probation")}
          icon={ClipboardClock}
          onClick={() =>
            router.push(
              cardRoute("/hrbp/probation", "probation", {
                division: "division",
                subDivision: "subDivision",
              }),
            )
          }
          clickable
        />
        <HrStatCard
          title="Offer Management"
          description="Offers sent or accepted in your scope."
          value={cardValue(metrics.offerStats.totalOffers, "offers")}
          icon={FileText}
          onClick={() =>
            router.push(
              cardRoute("/hrbp/offers", "offers", {
                division: "divisionFilter",
                subDivision: "subDivision",
              }),
            )
          }
          clickable
        />
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
        <HrisEmployeeApprovalsSection
          countsOverride={approvalCounts}
          {...approvalHrefs}
        />
      </div>
      </div>

      <HrbpPeriodTables period={period} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-4 lg:col-span-2">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
            <h2 className="text-base font-semibold text-gray-900">Quick links</h2>
            <p className="text-sm text-gray-600 mt-1">
              Jump directly into key HRBP workflows.
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {quickLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="p-3 rounded-xl border border-gray-200 hover:bg-gray-50 transition"
                >
                  <p className="font-medium text-gray-900">{link.title}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{link.desc}</p>
                </a>
              ))}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
            <h2 className="text-base font-semibold text-gray-900">Upcoming focus</h2>
            <p className="text-sm text-gray-600 mt-1">
              Contracts ending soon, probation reviews, and pending rejoin approvals.
            </p>
            <div className="mt-4 space-y-3 text-sm">
              {metrics.contractEndingCount > 0 ? (
                <div>
                  <p className="font-medium text-amber-700 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" />
                    {metrics.contractEndingCount} contract(s) ending in the next 90 days
                  </p>
                  <ul className="mt-2 space-y-1.5 text-gray-700 pl-5">
                    {metrics.contractsEndingSoon.map((contract) => (
                      <li key={`${contract.employeeId}-${contract.endDate}`}>
                        {contract.employeeName}
                        {contract.employeeNo ? ` (${contract.employeeNo})` : ""} — ends{" "}
                        {formatDisplayDate(contract.endDate)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-gray-500">No contracts ending in the next 90 days.</p>
              )}

              {metrics.probationTotal > 0 ? (
                <p className="text-amber-700">
                  {metrics.probationTotal} employee(s) on probation need review.
                </p>
              ) : (
                <p className="text-gray-500">No probation reviews pending.</p>
              )}

              {metrics.rejoinPending > 0 ? (
                <p className="text-blue-700">
                  {metrics.rejoinPending} rejoin approval(s) awaiting your action.
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-gray-900">HR Summary</h2>
              <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              Live counts from your division scope.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-gray-700">
              <li>• Total employees: {metrics.employeeTotal}</li>
              <li>
                • Confirmed employees:{" "}
                {metrics.employeeStats?.confirmed ?? "—"}
              </li>
              <li>
                • Employees on probation: {metrics.probationTotal}
              </li>
              <li>• Open onboarding cases: {metrics.openOnboarding}</li>
              <li>
                • Local candidates in pipeline: {metrics.localOnboarding}
              </li>
              <li>
                • Expat candidates in pipeline: {metrics.expatOnboarding}
              </li>
              <li>• Division marked joined: {metrics.joinedTotal}</li>
              <li>
                • Pending offers: {metrics.offerStats.pendingOffers} | Accepted:{" "}
                {metrics.offerStats.acceptedOffers}
              </li>
              <li>• Offer acceptance rate: {offerAcceptanceRate}</li>
            </ul>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-gray-900">
                Pipeline snapshot
              </h2>
              <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
                <FileCheck className="h-4 w-4" />
              </div>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-gray-700">
              <li>• Total onboarding records: {metrics.totalOnboarding}</li>
              <li>• Completed onboarding: {metrics.totalOnboarding - metrics.openOnboarding}</li>
              <li>• Contracts ending soon: {metrics.contractEndingCount}</li>
              <li>• Rejoin approvals pending: {metrics.rejoinPending}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
