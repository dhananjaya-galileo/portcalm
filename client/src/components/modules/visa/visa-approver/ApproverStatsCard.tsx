"use client";

import { useRouter } from "next/navigation";
import {
  ChevronRight,
  CheckCircle,
  Clock,
  RotateCcw,
  FileText,
  AlertCircle,
} from "lucide-react";

export type VisaApproverStats = {
  total: number;
  pending: number;
  approved: number;
  reverted: number;
};

const cards: {
  title: string;
  key: keyof VisaApproverStats;
  route: string;
  icon: React.ElementType;
  color: string;
}[] = [
  {
    title: "Total",
    key: "total",
    route: "/visa/approver/total",
    icon: FileText,
    color: "bg-linear-to-br from-blue-500 to-indigo-600",
  },
  {
    title: "Pending Review",
    key: "pending",
    route: "/visa/approver/pending",
    icon: Clock,
    color: "bg-linear-to-br from-amber-500 to-orange-600",
  },
  {
    title: "Approved",
    key: "approved",
    route: "/visa/approver/approved",
    icon: CheckCircle,
    color: "bg-linear-to-br from-emerald-500 to-green-600",
  },
  {
    title: "Reverted",
    key: "reverted",
    route: "/visa/approver/reverted",
    icon: AlertCircle,
    color: "bg-linear-to-br from-rose-500 to-pink-600",
  },
];

const defaultStats: VisaApproverStats = {
  total: 0,
  pending: 0,
  approved: 0,
  reverted: 0,
};

/** Dashboard card key → the list's stats card name. */
const STATS_CARD_BY_KEY: Record<string, string> = {
  total: "received",
  pending: "pending",
  approved: "approved",
  reverted: "reverted",
};

export default function ApproverStatsCard({
  stats,
  statsDate,
}: {
  stats?: VisaApproverStats;
  /** Selected day: cards open the records behind their number on that day. */
  statsDate?: string;
}) {
  const router = useRouter();
  const s = stats ?? defaultStats;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.key}
            onClick={() =>
              router.push(
                statsDate && STATS_CARD_BY_KEY[c.key]
                  ? `${c.route}?statsCard=${STATS_CARD_BY_KEY[c.key]}&statsDate=${statsDate}`
                  : c.route,
              )
            }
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
              <p className="mt-2 text-4xl font-bold text-gray-900">
                {s[c.key]}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
