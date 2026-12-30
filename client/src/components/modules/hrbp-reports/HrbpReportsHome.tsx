"use client";

import Link from "next/link";
import {
  AlarmClock,
  BellRing,
  FileSearch,
  HeartPulse,
  IdCard,
  Landmark,
  ListChecks,
  Plane,
  RefreshCcw,
  ShieldCheck,
  Stamp,
  UserRoundSearch,
  Users,
  XCircle,
} from "lucide-react";
import { PageHeader, useClientServiceBasePath } from "@/components/modules/client-service/shared";

const SECTIONS: {
  title: string;
  items: { href: string; label: string; description: string; icon: typeof Users }[];
}[] = [
  {
    title: "People",
    items: [
      { href: "/employees", label: "Employees", description: "All divisions, full details", icon: Users },
      { href: "/candidates", label: "Candidates", description: "All divisions, full details", icon: UserRoundSearch },
    ],
  },
  {
    title: "Visa",
    items: [
      { href: "/reports/visa-applications", label: "New Visa Applications", description: "Approvals, PCEC, DIE, WO, LE / EV", icon: Stamp },
      { href: "/reports/police-clearance", label: "Police Clearance", description: "Missing police clearance letters", icon: ShieldCheck },
      { href: "/reports/health-checks", label: "Health Checks", description: "To conduct, completed, booked forward", icon: HeartPulse },
      { href: "/reports/rv-applications", label: "RV Applications", description: "With Visa Team / DIE, passports, issued", icon: IdCard },
      { href: "/reports/renewals", label: "Renewals", description: "Expiring / expired RVs and renewal pipeline", icon: RefreshCcw },
      { href: "/reports/cancellations", label: "Cancelled / Rejected", description: "By Division, Visa Team, PCEC, DIE", icon: XCircle },
      { href: "/reports/visa-cancellations", label: "Visa Cancellation & LE Reapply", description: "To cancel, with Visa Team, DIE", icon: Plane },
    ],
  },
  {
    title: "Other Requests & Lifecycle",
    items: [
      { href: "/reports/other-requests", label: "Other Requests", description: "Local onboarding, re-stamp, exits, offers, passports, letters, transfers", icon: ListChecks },
      { href: "/reports/lifecycle", label: "Lifecycle & Statutory", description: "Rejoins, offer changes, documents, EPF / ETF, air tickets, other requests", icon: FileSearch },
      { href: "/epf-tracking", label: "EPF / ETF Tracking", description: "EPF form, registration and B Card of new joiners", icon: Landmark },
    ],
  },
  {
    title: "Aging",
    items: [
      { href: "/reports/aging", label: "Pending Aging", description: "Daily / weekly / monthly, by division", icon: AlarmClock },
      { href: "/settings/aging-alerts", label: "Aging Alerts", description: "Your own alert thresholds", icon: BellRing },
    ],
  },
];

/** Landing page of the HRBP dashboard reports. */
export default function HrbpReportsHome() {
  const basePath = useClientServiceBasePath();

  return (
    <div>
      <PageHeader
        title="Division Reports"
        description="Status of every employee, candidate and dependant across all divisions. Use Refresh on any report for the latest data."
      />
      {SECTIONS.map((section) => (
        <section key={section.title} className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            {section.title}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {section.items.map((item) => (
              <Link
                key={item.href}
                href={`${basePath}${item.href}`}
                className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow-md"
              >
                <item.icon className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                <div>
                  <div className="font-medium text-gray-900">{item.label}</div>
                  <div className="text-xs text-gray-500">{item.description}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
