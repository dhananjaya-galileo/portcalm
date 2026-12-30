"use client";

import { useRouter } from "next/navigation";
import {
  ChevronRight,
  CheckCircle,
  Clock,
  RotateCcw,
  Users,
} from "lucide-react";

export default function PoeaStatsCard({
  total,
  approved,
  pending,
  reverted,
  loading,
  statsDate,
}: {
  total: number;
  approved: number;
  pending: number;
  reverted: number;
  loading?: boolean;
  /** Selected day: cards open the records behind their number on that day. */
  statsDate?: string;
}) {
  const router = useRouter();

  const cards = [
    {
      title: "Total Applications",
      value: total,
      route: "/visa/poea/total",
      statsCard: "received",
      icon: Users,
      color: "bg-gradient-to-br from-blue-500 to-indigo-600",
    },
    {
      title: "Approved",
      value: approved,
      route: "/visa/poea/approved",
      statsCard: "approved",
      icon: CheckCircle,
      color: "bg-gradient-to-br from-emerald-500 to-green-600",
    },
    {
      title: "Pending",
      value: pending,
      route: "/visa/poea/pending",
      statsCard: "pending",
      icon: Clock,
      color: "bg-gradient-to-br from-amber-500 to-orange-600",
    },
    {
      title: "Reverted",
      value: reverted,
      route: "/visa/poea/reverted",
      statsCard: "reverted",
      icon: RotateCcw,
      color: "bg-gradient-to-br from-rose-500 to-pink-600",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
      {cards.map((c) => {
        const Icon = c.icon;

        return (
          <div
            key={c.title}
            onClick={() =>
              router.push(
                statsDate
                  ? `${c.route}?statsCard=${c.statsCard}&statsDate=${statsDate}`
                  : c.route,
              )
            }
            className="relative cursor-pointer transition-all duration-300 hover:scale-[1.02]"
          >
            <div className="absolute inset-0 rounded-2xl border border-gray-200 bg-white shadow-sm hover:shadow-xl transition-shadow" />

            <div className="relative p-6">
              {/* TOP ICON + CHEVRON */}
              <div className="flex items-start justify-between">
                <div className={`p-3 rounded-2xl ${c.color} shadow-lg`}>
                  <Icon className="h-6 w-6 text-white" />
                </div>

                <ChevronRight className="h-6 w-6 text-gray-400" />
              </div>

              {/* TITLE */}
              <p className="mt-5 text-sm font-medium text-gray-600">
                {c.title}
              </p>

              {/* VALUE */}
              <p className="mt-2 text-4xl font-bold text-gray-900">
                {loading ? "—" : c.value}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
