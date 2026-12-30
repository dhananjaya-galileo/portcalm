"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import OfferAcceptedSection from "@/components/modules/role-onboarding/reviewer/OfferAcceptedSection";

export default function OfferAcceptedPage() {
  return (
    <div className="min-h-screen bg-slate-50/80 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/onboarding/reviewer"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Accepted Offers & Confirm
            </h1>
            <p className="text-sm text-slate-500">
              View candidates who accepted the offer and confirm them
            </p>
          </div>
        </div>
        <OfferAcceptedSection />
      </div>
    </div>
  );
}
