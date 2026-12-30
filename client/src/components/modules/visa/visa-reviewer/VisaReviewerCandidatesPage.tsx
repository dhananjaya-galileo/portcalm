"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import ReviewerStatsCard from "./ReviewerStatsCard";

type FilterType = "total" | "pending" | "approved" | "reverted";

export default function VisaReviewerCandidatesPage({
  filter = "total",
}: {
  filter?: string;
}) {
  const router = useRouter();
  const normalized = (filter || "total").toLowerCase().trim() as FilterType;

  const allowed: FilterType[] = ["total", "pending", "approved", "reverted"];

  useEffect(() => {
    if (!allowed.includes(normalized)) {
      router.replace("/404");
    }
  }, [normalized, router]);

  if (!allowed.includes(normalized)) {
    return null;
  }

  return (
    <div className="p-6 space-y-6">
      <CompactStatsCards />

      <div className="bg-white border rounded-xl p-5">
        <h2 className="text-lg font-semibold capitalize">{normalized} Page</h2>
        <p className="text-sm text-gray-500 mt-1">
          This is the {normalized} candidates page.
        </p>
      </div>
    </div>
  );
}
