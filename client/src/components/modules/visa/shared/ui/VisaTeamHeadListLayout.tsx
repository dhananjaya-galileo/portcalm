"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type FilterType =
  | "total"
  | "pending"
  | "approved"
  | "reverted"
  | "le-workorder"
  | "pcec"
  | "die"
  | "hcu";

type VisaTeamHeadListLayoutProps = {
  filter: FilterType;
  children: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  pageTitle?: string;
};

const PAGE_TITLES: Record<FilterType, string> = {
  total: "All Applications",
  pending: "Pending Visa Applications",
  approved: "Approved Visa Applications",
  reverted: "Returned Visa Applications",
  "le-workorder": "Landing Endorsement (LE) Workorder",
  pcec: "Port City Economic Commission (PCEC)",
  die: "Department of Immigration (DIE)",
  hcu: "Health Checkup (HCU)",
};

const PAGE_DESCRIPTIONS: Record<FilterType, string> = {
  total: "Manage visa applications",
  pending: "Applications awaiting review",
  approved: "Approved applications",
  reverted: "Returned applications",
  "le-workorder": "Candidates and LE batches – request PCEC",
  pcec: "All PCEC request batches",
  die: "DIE request batches – create from PCEC",
  hcu: "Book HCU appointments and update passed status",
};

export default function VisaTeamHeadListLayout({
  filter,
  children,
  pageTitle: pageTitleOverride,
  backHref,
  backLabel,
}: VisaTeamHeadListLayoutProps) {
  const pageTitle = pageTitleOverride ?? PAGE_TITLES[filter] ?? "Applications";
  const description = PAGE_DESCRIPTIONS[filter];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="px-6 py-6 border-b border-gray-100 bg-white/80 backdrop-blur-sm">
        {backHref && (
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-4 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            {backLabel ?? "Back"}
          </Link>
        )}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">
            {pageTitle}
          </h1>
          <p className="text-gray-600 mt-2 text-sm">{description}</p>
        </div>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}
