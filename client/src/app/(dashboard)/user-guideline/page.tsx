"use client";

import Link from "next/link";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";
import { getSidebarItemsForUser } from "@/config/sidebar-config";
import { BookOpen, ClipboardList, Lightbulb, ShieldCheck } from "lucide-react";

type RoleGuide = {
  title: string;
  purpose: string;
  responsibilities: string[];
  bestPractices: string[];
};

type SectionDoc = {
  summary: string;
  actions: string[];
  tips: string[];
};

const DIVISION_ER_SECTION_DOCS: Record<string, SectionDoc> = {
  "Division Dashboard": {
    summary:
      "This is your daily control panel for division operations, pending workload, and quick follow-ups.",
    actions: [
      "Check pending counts before starting transactional work.",
      "Prioritize time-sensitive items (joining, visa, payroll cut-off).",
    ],
    tips: [
      "Use this as your first and last screen each day.",
      "Escalate unresolved blockers early to avoid SLA breaches.",
    ],
  },
  Employees: {
    summary:
      "Manages employee lifecycle tasks such as onboarding progress, offer status, and resignation processing.",
    actions: [
      "Update onboarding records as soon as candidate status changes.",
      "Review and close offer/resignation items with complete remarks.",
    ],
    tips: [
      "Always verify profile and document completeness before final submit.",
      "Avoid keeping records in draft state near joining dates.",
    ],
  },
  Supervisors: {
    summary:
      "Controls supervisor mapping and ensures reporting structure is correct for workflow approvals.",
    actions: [
      "Assign supervisors immediately after employee activation.",
      "Review existing mappings when transfer/team changes happen.",
    ],
    tips: [
      "Incorrect mapping causes approval and attendance flow failures.",
      "Re-check assignments after bulk onboarding updates.",
    ],
  },
  "Visa & Immigration": {
    summary:
      "Handles division-side visa tasks including LE/HCU, entry visa stamp, restamping, and RV renewal.",
    actions: [
      "Process visa queues by urgency and document validity.",
      "Update status at every handover step to keep tracking accurate.",
    ],
    tips: [
      "Missing passport/ID details are common rejection reasons.",
      "Use remarks clearly when returning or holding a case.",
    ],
  },
  Payroll: {
    summary:
      "Prepares division payroll data: cycle setup, attendance, payroll rules, and roster readiness.",
    actions: [
      "Validate attendance and payroll rule changes before cycle close.",
      "Keep roster and cycle dates aligned with payroll timelines.",
    ],
    tips: [
      "Late attendance corrections create downstream payroll exceptions.",
      "Confirm cutoff dates with Payroll team before final actions.",
    ],
  },
  Documents: {
    summary:
      "Supports official letters, transfers, and employee self-service request flow for the division.",
    actions: [
      "Review request completeness before approval routing.",
      "Track document/request status until closure.",
    ],
    tips: [
      "Attach supporting files wherever applicable.",
      "Use standard reason/remarks format for audit clarity.",
    ],
  },
};

const ROLE_GUIDES: Partial<Record<Role, RoleGuide>> = {
  [Role.DIVISION_ER]: {
    title: "Division ER Dashboard Guideline",
    purpose:
      "Manage division-level employee operations, onboarding coordination, visa activities, and payroll preparation.",
    responsibilities: [
      "Maintain employee records and update onboarding progress without delays.",
      "Process offers, resignations, transfer requests, and supervisor mapping in sequence.",
      "Complete visa and payroll tasks with full data validation before submission.",
    ],
    bestPractices: [
      "Start daily with pending queues and clear oldest items first.",
      "Validate mandatory fields and documents before every submit/approve action.",
      "Keep statuses updated immediately to avoid cross-team follow-up issues.",
    ],
  },
  [Role.DIVISION_HEAD]: {
    title: "Division Head Dashboard Guideline",
    purpose:
      "Review and approve division workflows for employees, HR reviews, payroll, and visa decisions.",
    responsibilities: [
      "Review pending approvals and prioritize time-sensitive requests.",
      "Validate attendance, payroll approvals, and HR review outcomes.",
      "Monitor onboarding and resignation decisions for policy compliance.",
    ],
    bestPractices: [
      "Verify request history before approval/rejection.",
      "Use comments/notes clearly for traceable decisions.",
      "Complete high-impact approvals first to prevent operational blockers.",
    ],
  },
};

const DEFAULT_GUIDE: RoleGuide = {
  title: "Dashboard User Guideline",
  purpose:
    "Use this page as a role-specific operating document for your dashboard responsibilities.",
  responsibilities: [
    "Follow the workflow order shown in your available modules.",
    "Ensure each update is complete and supported with required data.",
    "Keep pending tasks moving so downstream teams are not blocked.",
  ],
  bestPractices: [
    "Focus on priority queues first.",
    "Avoid skipping mandatory steps or status updates.",
    "Escalate blocked records early.",
  ],
};

function buildSectionItems(role: Role) {
  const items = getSidebarItemsForUser(role, {});

  return items
    .filter((item) => item.href !== "/user-guideline")
    .map((item) => {
      if (item.items?.length) {
        const validSubItems = item.items.filter((sub: any) => !sub?.disabled);
        return {
          section: item.title,
          links: validSubItems.map((sub: any) => ({
            title: sub.title,
            href: sub.href,
          })),
        };
      }

      return {
        section: item.title,
        links: item.href
          ? [
              {
                title: item.title,
                href: item.href,
              },
            ]
          : [],
      };
    })
    .filter((section) => section.links.length > 0);
}

function getSectionDoc(role: Role, sectionTitle: string): SectionDoc | null {
  if (role === Role.DIVISION_ER) {
    return DIVISION_ER_SECTION_DOCS[sectionTitle] ?? null;
  }

  return null;
}

export default function UserGuidelinePage() {
  const auth = useAuthStore((s) => s.auth);
  const role = auth?.user?.role as Role | undefined;

  if (!role) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-gray-900">User Guideline</h1>
        <p className="mt-2 text-sm text-gray-600">Loading your role-based guide...</p>
      </div>
    );
  }

  const guide = ROLE_GUIDES[role] ?? DEFAULT_GUIDE;
  const moduleSections = buildSectionItems(role);
  const sectionDocMap = new Map(
    moduleSections.map((section) => [section.section, getSectionDoc(role, section.section)]),
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="relative overflow-hidden rounded-3xl border border-white/60 bg-linear-to-br from-slate-900 via-indigo-900 to-blue-900 text-white shadow-[0_20px_60px_-20px_rgba(30,64,175,0.55)]">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-20 h-64 w-64 rounded-full bg-cyan-300/20 blur-3xl" />
        <div className="flex items-start justify-between gap-4 p-6">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100 ring-1 ring-white/30 backdrop-blur">
              <BookOpen className="h-3.5 w-3.5" />
              User Guideline Document
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">{guide.title}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-blue-50/90">{guide.purpose}</p>
          </div>
          <p className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/35 backdrop-blur">
            Role: {role}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-white/70 bg-white/80 p-4 shadow-[0_10px_30px_-15px_rgba(15,23,42,0.35)] backdrop-blur lg:sticky lg:top-24">
          <h2 className="text-sm font-semibold text-slate-900">Quick Navigation</h2>
          <nav className="mt-3 space-y-1 text-sm">
            <a href="#responsibilities" className="block rounded-lg px-2 py-1.5 text-gray-700 transition hover:bg-slate-100">
              Core Responsibilities
            </a>
            <a href="#sections" className="block rounded-lg px-2 py-1.5 text-gray-700 transition hover:bg-slate-100">
              Sections & Functions
            </a>
            <a href="#best-practices" className="block rounded-lg px-2 py-1.5 text-gray-700 transition hover:bg-slate-100">
              Best Practices
            </a>
            <hr className="my-2" />
            {moduleSections.map((section) => (
              <a
                key={`toc-${section.section}`}
                href={`#section-${section.section.toLowerCase().replace(/\s+/g, "-")}`}
                className="block rounded-lg px-2 py-1.5 text-xs text-slate-600 transition hover:bg-slate-100"
              >
                {section.section}
              </a>
            ))}
          </nav>
        </aside>

        <main className="space-y-6">
          <section id="responsibilities" className="rounded-2xl border border-white/70 bg-white p-6 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)]">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
              <ClipboardList className="h-5 w-5 text-blue-600" />
              Core Responsibilities
            </h2>
            <ul className="mt-4 space-y-3">
              {guide.responsibilities.map((point) => (
                <li key={point} className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-700">
                  <span className="mt-1 h-2 w-2 rounded-full bg-blue-500" />
                  <span className="leading-6">{point}</span>
                </li>
              ))}
            </ul>
          </section>

          <section id="sections" className="rounded-2xl border border-white/70 bg-white p-6 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)]">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              Dashboard Sections and Functionalities
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Each section below explains what it is used for and links directly to the related screens.
            </p>
            <div className="mt-4 space-y-4">
              {moduleSections.map((section) => {
                const doc = sectionDocMap.get(section.section);
                const sectionId = `section-${section.section.toLowerCase().replace(/\s+/g, "-")}`;
                return (
                  <article id={sectionId} key={section.section} className="rounded-2xl border border-slate-200/80 bg-linear-to-br from-white to-slate-50 p-4 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.4)]">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-base font-semibold text-gray-900">{section.section}</h3>
                      <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                        Section
                      </span>
                    </div>
                    {doc && (
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                        <div className="rounded-xl border border-blue-100 bg-linear-to-r from-blue-50 to-indigo-50 p-3 md:col-span-3">
                          <p className="text-xs uppercase tracking-wide text-blue-700">Purpose</p>
                          <p className="mt-1 text-sm text-gray-700">{doc.summary}</p>
                        </div>
                        <div className="rounded-xl border border-gray-200 bg-white p-3">
                          <p className="text-xs font-semibold text-gray-900">Key actions</p>
                          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-gray-700">
                            {doc.actions.map((action) => (
                              <li key={action}>{action}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-xl border border-gray-200 bg-white p-3 md:col-span-2">
                          <p className="text-xs font-semibold text-gray-900">Operational tips</p>
                          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-gray-700">
                            {doc.tips.map((tip) => (
                              <li key={tip}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                    <div className="mt-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Available pages</p>
                      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {section.links.map((link) => (
                          <li key={`${section.section}-${link.href}`}>
                            <Link
                              href={link.href}
                              className="inline-flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-blue-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-900 hover:shadow-sm"
                            >
                              {link.title}
                              <span className="text-xs text-gray-400">Open</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section id="best-practices" className="rounded-2xl border border-white/70 bg-white p-6 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)]">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
              <Lightbulb className="h-5 w-5 text-amber-500" />
              Operational Best Practices
            </h2>
            <ul className="mt-4 space-y-3">
              {guide.bestPractices.map((point) => (
                <li key={point} className="rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2.5 text-sm leading-6 text-slate-700">
                  {point}
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}
