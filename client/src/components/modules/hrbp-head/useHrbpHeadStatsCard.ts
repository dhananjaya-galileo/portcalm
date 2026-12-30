"use client";

import { useStatsCardFilter } from "@/components/common/useStatsCardFilter";

/** HRBP Head dashboard cards that link to its candidate / employee lists. */
const HRBP_HEAD_STATS_CARD_LABELS: Record<string, string> = {
  received: "Total Candidates",
  employees: "Total Employees",
};

export const useHrbpHeadStatsCard = () =>
  useStatsCardFilter(HRBP_HEAD_STATS_CARD_LABELS);
