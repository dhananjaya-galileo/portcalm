"use client";

import {
  Clock,
  CheckCircle,
  FileText,
  TrendingUp,
  DollarSign,
  Receipt,
  HandCoins,
  ChevronRight,
  Percent,
  Loader2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { getForexRateLatest } from "@/api/forex-rate";

const financeStats = [
  {
    title: "Total Cash Requested",
    value: 425000,
    icon: DollarSign,
    color: "bg-gradient-to-br from-green-500 to-green-600",
    borderColor: "border-green-100",
    bgColor: "bg-green-50",
    textColor: "text-green-700",
    description: "This month",
    route: "/finance/analytics",
    isCurrency: true,
  },
  {
    title: "Pending Cash Requests",
    value: 18,
    icon: Clock,
    color: "bg-gradient-to-br from-amber-500 to-amber-600",
    borderColor: "border-amber-100",
    bgColor: "bg-amber-50",
    textColor: "text-amber-700",
    description: "Awaiting approval",
    route: "/finance/requests/pending",
  },
  // {
  //   title: "Approved Today",
  //   value: 12,
  //   icon: CheckCircle,
  //   color: "bg-gradient-to-br from-emerald-500 to-emerald-600",
  //   borderColor: "border-emerald-100",
  //   bgColor: "bg-emerald-50",
  //   textColor: "text-emerald-700",
  //   description: "Successful approvals",
  //   route: "/finance/requests/approved",
  // },
  // {
  //   title: "Pending Receipts",
  //   value: 24,
  //   icon: Receipt,
  //   color: "bg-gradient-to-br from-blue-500 to-blue-600",
  //   borderColor: "border-blue-100",
  //   bgColor: "bg-blue-50",
  //   textColor: "text-blue-700",
  //   description: "Awaiting submission",
  //   route: "/finance/receipts/pending",
  // },
  // {
  //   title: "Open Settlements",
  //   value: 8,
  //   icon: HandCoins,
  //   color: "bg-gradient-to-br from-purple-500 to-purple-600",
  //   borderColor: "border-purple-100",
  //   bgColor: "bg-purple-50",
  //   textColor: "text-purple-700",
  //   description: "Pending settlement",
  //   route: "/finance/settlements/open",
  // },

  // {
  //   title: "Avg. Processing Time",
  //   value: 2.5,
  //   icon: TrendingUp,
  //   color: "bg-gradient-to-br from-cyan-500 to-cyan-600",
  //   borderColor: "border-cyan-100",
  //   bgColor: "bg-cyan-50",
  //   textColor: "text-cyan-700",
  //   description: "Days per request",
  //   route: "/finance/analytics",
  //   unit: "days",
  // },
  {
    title: "Rejected Requests",
    value: 3,
    icon: FileText,
    color: "bg-gradient-to-br from-rose-500 to-rose-600",
    borderColor: "border-rose-100",
    bgColor: "bg-rose-50",
    textColor: "text-rose-700",
    description: "Requires resubmission",
    route: "/finance/requests/rejected",
  },
  {
    title: "Completed Requests",
    value: 42,
    icon: CheckCircle,
    color: "bg-gradient-to-br from-indigo-500 to-indigo-600",
    borderColor: "border-indigo-100",
    bgColor: "bg-indigo-50",
    textColor: "text-indigo-700",
    description: "This quarter",
    route: "/finance/settlements/completed",
  },
];

export default function FinanceStats() {
  const router = useRouter();
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [fxRate, setFxRate] = useState<number | null>(null);
  const [fxRateDate, setFxRateDate] = useState<string | null>(null);
  const [fxLoading, setFxLoading] = useState(true);

  useEffect(() => {
    getForexRateLatest()
      .then((res) => {
        if (res?.data) {
          setFxRate(Number(res.data.rate));
          setFxRateDate(res.data.date);
        }
      })
      .catch(() => {})
      .finally(() => setFxLoading(false));
  }, []);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatFxDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-6">
      {/* Latest FX Rate - stat card */}
      <div
        onMouseEnter={() => setHoveredCard("Latest FX Rate")}
        onMouseLeave={() => setHoveredCard(null)}
        onClick={() => router.push("/finance/fx-rate")}
        className={`relative group cursor-pointer transition-all duration-300 ${
          hoveredCard === "Latest FX Rate" ? "scale-[1.02]" : ""
        }`}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-200 shadow-sm group-hover:shadow-xl transition-shadow" />
        <div className="relative p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 shadow-lg">
              <Percent className="h-6 w-6 text-white" />
            </div>
            <ChevronRight
              className={`h-5 w-5 ${
                hoveredCard === "Latest FX Rate"
                  ? "text-blue-600 translate-x-1"
                  : "text-gray-400"
              } transition-all duration-300`}
            />
          </div>
          <p className="text-sm font-medium text-gray-500 mb-1">Latest FX Rate</p>
          {fxLoading ? (
            <div className="flex items-center gap-2 py-3">
              <Loader2 className="h-5 w-5 animate-spin text-cyan-600" />
              <span className="text-gray-500">Loading...</span>
            </div>
          ) : (
            <>
              <div className="flex items-baseline gap-1 mb-2">
                <p className="text-3xl font-bold text-gray-900">
                  {fxRate != null
                    ? `1 USD = ${fxRate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} LKR`
                    : "—"}
                </p>
              </div>
              <p className="text-sm text-gray-600 mb-3">
                {fxRateDate ? `As of ${formatFxDate(fxRateDate)}` : "No rate set"}
              </p>
            </>
          )}
          <div className="flex items-center gap-2">
            <div className="w-full h-2 rounded-full bg-gray-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-teal-600"
                style={{ width: "100%" }}
              />
            </div>
            <span className="text-sm text-gray-500 whitespace-nowrap">100%</span>
          </div>
        </div>
      </div>

      {financeStats.map((stat) => {
        const Icon = stat.icon;
        const percentage = (stat.value / 50) * 100; // For progress bar

        return (
          <div
            key={stat.title}
            onMouseEnter={() => setHoveredCard(stat.title)}
            onMouseLeave={() => setHoveredCard(null)}
            onClick={() => router.push(stat.route)}
            className={`relative group cursor-pointer transition-all duration-300 ${
              hoveredCard === stat.title ? "scale-[1.02]" : ""
            }`}
          >
            {/* Card Background */}
            <div className="absolute inset-0 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-200 shadow-sm group-hover:shadow-xl transition-shadow" />

            <div className="relative p-6">
              {/* Header with Icon and Chevron */}
              <div className="flex items-start justify-between mb-4">
                <div className={`p-3 rounded-xl ${stat.color} shadow-lg`}>
                  <Icon className="h-6 w-6 text-white" />
                </div>
                <ChevronRight
                  className={`h-5 w-5 ${
                    hoveredCard === stat.title
                      ? "text-blue-600 translate-x-1"
                      : "text-gray-400"
                  } transition-all duration-300`}
                />
              </div>

              {/* Main Content */}
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">
                  {stat.title}
                </p>
                <div className="flex items-baseline gap-1 mb-2">
                  <p className="text-3xl font-bold text-gray-900">
                    {stat.isCurrency ? formatCurrency(stat.value) : stat.value}
                  </p>
                  {/* {stat.unit && (
                    <span className={`text-lg font-medium ${stat.textColor}`}>
                      {stat.unit}
                    </span>
                  )} */}
                </div>
                <p className="text-sm text-gray-600 mb-3">{stat.description}</p>

                {/* Progress Bar */}
                <div className="flex items-center gap-2">
                  <div className="w-full h-2 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${stat.color.replace(
                        "bg-gradient-to-br",
                        "bg-gradient-to-r"
                      )}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="text-sm text-gray-500 whitespace-nowrap">
                    {percentage.toFixed(0)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
