"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

type FilterType = "total" | "pending" | "approved" | "reverted";

type VisaReviewerDashboardPageProps = {
  filter: FilterType;
  children: React.ReactNode;
};

/**
 * List layout for reviewer sub-pages (total, pending, approved, reverted).
 * No dashboard header here – each section (VisaReviewerTablePage) shows its own title and description.
 */
export default function VisaReviewerDashboardPage({
  filter,
  children,
}: VisaReviewerDashboardPageProps) {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* <div className="sticky top-0 z-10 border-b border-gray-200 bg-white/95 backdrop-blur px-6 py-3">
        <Button variant="ghost" size="sm" asChild className="gap-2 -ml-2">
          <Link href="/visa">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
        </Button>
      </div> */}
      <div className="">{children}</div>
    </div>
  );
}
