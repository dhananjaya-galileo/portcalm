"use client";

import { useStatsCardFilter } from "@/components/common/useStatsCardFilter";

/** Dashboard stat cards that link to the HR Manager approval lists. */
const HR_MANAGER_STATS_CARD_LABELS: Record<string, string> = {
  pendingReviews: "Pending Reviews",
  pendingPips: "Pending PIPs",
  pendingConfirmations: "Pending Confirmations",
};

export const useHrManagerStatsCard = () =>
  useStatsCardFilter(HR_MANAGER_STATS_CARD_LABELS);
