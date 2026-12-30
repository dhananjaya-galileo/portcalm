"use client";

import { useStatsCardFilter } from "@/components/common/useStatsCardFilter";

/** Dashboard stat cards that link to the HRBP lists. */
const HRBP_STATS_CARD_LABELS: Record<string, string> = {
  activeEmployees: "Active Employees",
  openOnboarding: "Open Onboarding",
  probation: "Probations Tracking",
  offers: "Offer Management",
};

export const useHrbpStatsCard = () => useStatsCardFilter(HRBP_STATS_CARD_LABELS);
