"use client";

import { useStatsCardFilter as useCardFilter } from "@/components/common/useStatsCardFilter";

export {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
} from "@/components/common/useStatsCardFilter";

/** Dashboard stat cards that link to the Division Head lists. */
const STATS_CARD_LABELS: Record<string, string> = {
  received: "Total Applications",
  pending: "Pending Review",
  approved: "Approved",
  reverted: "Reverted",
  correctionRequested: "Request for Correction",
};

export const useStatsCardFilter = () => useCardFilter(STATS_CARD_LABELS);
