"use client";

import { useStatsCardFilter } from "@/components/common/useStatsCardFilter";

/** HRBP dashboard approval boxes that link to the HRBP approval lists. */
const HRBP_APPROVAL_CARD_LABELS: Record<string, string> = {
  pendingReviews: "Pending Reviews",
  pendingPips: "Pending PIPs",
  pendingConfirmations: "Pending Confirmations",
};

export const useHrbpApprovalsStatsCard = () =>
  useStatsCardFilter(HRBP_APPROVAL_CARD_LABELS);
