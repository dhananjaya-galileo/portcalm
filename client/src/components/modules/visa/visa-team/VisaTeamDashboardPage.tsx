"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import VisaTeamDashboardHeader from "./VisaTeamDashboardHeader";
import VisaTeamStatsCard from "./VisaTeamStatsCard";

/**
 * Visa Team role dashboard – onboarding style.
 * Header + stat cards (Applications, Review Queue). No list; cards link to /visa/applications and /visa/reviewer.
 */
export default function VisaTeamDashboardPage() {
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onRefresh = async () => {
    setIsRefreshing(true);
    setLastUpdated(new Date());
    setIsRefreshing(false);
  };

  const lastUpdatedLabel = lastUpdated
    ? formatDistanceToNow(lastUpdated, { addSuffix: true })
    : undefined;

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <VisaTeamDashboardHeader
        lastUpdated={lastUpdatedLabel}
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
      />

      <div className="p-6 space-y-6">
        <VisaTeamStatsCard />
      </div>
    </div>
  );
}
