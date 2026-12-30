"use client";

import { useRouter } from "next/navigation";
import {
  ChevronRight,
  FileText,
  FileCheck,
  CalendarCheck2,
  ClipboardCheck,
} from "lucide-react";

const cards = [
  {
    title: "Applications",
    route: "/visa/applications",
    icon: FileText,
    color: "bg-gradient-to-br from-blue-500 to-indigo-600",
  },
  {
    title: "Review Queue",
    route: "/visa/reviewer",
    icon: FileCheck,
    color: "bg-gradient-to-br from-amber-500 to-orange-600",
  },
  {
    title: "HCU",
    route: "/visa/team/hcu",
    icon: CalendarCheck2,
    color: "bg-gradient-to-br from-teal-500 to-cyan-600",
  },
] as const;

export default function VisaTeamStatsCard() {
  const router = useRouter();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.route}
            onClick={() => router.push(c.route)}
            className="relative cursor-pointer transition-all duration-300 hover:scale-[1.02]"
          >
            <div className="absolute inset-0 rounded-2xl border border-gray-200 bg-white shadow-sm hover:shadow-xl transition-shadow" />
            <div className="relative p-6">
              <div className="flex items-start justify-between">
                <div className={`p-3 rounded-2xl ${c.color} shadow-lg`}>
                  <Icon className="h-6 w-6 text-white" />
                </div>
                <ChevronRight className="h-6 w-6 text-gray-400" />
              </div>
              <p className="mt-5 text-sm font-medium text-gray-600">
                {c.title}
              </p>
              <p className="mt-2 text-sm text-gray-500">View and manage</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
