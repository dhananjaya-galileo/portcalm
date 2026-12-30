"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import {
  Clock,
  CheckCircle,
  DollarSign,
  Building,
  Percent,
  ChevronRight,
  RefreshCcw,
  FileText,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LabelList,
} from "recharts";
import {
  getFinanceHeadDashboardSummary,
  type FinanceHeadDashboardSummary,
} from "@/api/finance";
import {
  StatsOverviewSkeleton,
  RecentActivitySkeleton,
} from "@/components/modules/division-head/DashboardSkeletons";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "LKR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatCompactCurrency(amount: number) {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}LKR ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}LKR ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}LKR ${(abs / 1_000).toFixed(1)}K`;
  return formatCurrency(amount);
}

const PETTY_CASH_CHART_COLORS = {
  pending: "#f59e0b",
  issued: "#10b981",
  settled: "#6366f1",
  rejected: "#f43f5e",
  overdue: "#64748b",
};

export default function FinanceHeadDashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<FinanceHeadDashboardSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [refreshLoading, setRefreshLoading] = useState(false);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await getFinanceHeadDashboardSummary();
      if (res?.success && res?.data) {
        setSummary(res.data);
      } else {
        setSummary(null);
      }
    } catch (err) {
      setSummary(null);
      setFetchError(
        err instanceof Error ? err.message : "Failed to load dashboard summary",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshLoading(true);
    try {
      await fetchSummary();
    } finally {
      setRefreshLoading(false);
    }
  }, [fetchSummary]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const lastUpdatedLabel = summary?.lastUpdated
    ? formatDistanceToNow(new Date(summary.lastUpdated), { addSuffix: true })
    : undefined;

  const pc = summary?.pettyCash;
  const statCards = [
    {
      title: "Pending Your Approval",
      value: pc?.pendingForApproval ?? 0,
      icon: Clock,
      color: "bg-amber-500",
      href: "/finance/petty-cash",
      description: "Awaiting finance approval",
    },
    {
      title: "Issued",
      value: pc?.issued ?? 0,
      icon: DollarSign,
      color: "bg-emerald-600",
      href: "/finance/petty-cash?status=ISSUED",
      description: "Cash issued",
    },
    {
      title: "Settled This Month",
      value: pc?.settled ?? 0,
      icon: CheckCircle,
      color: "bg-indigo-600",
      href: "/finance/petty-cash?status=SETTLED",
      description: `LKR ${pc ? formatCurrency(pc.totalSettledThisMonth) : "0"} total`,
    },
    {
      title: "Divisions",
      value: summary?.divisionsCount ?? 0,
      icon: Building,
      color: "bg-blue-600",
      href: "/finance/division",
      description: "Active divisions",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div className="px-6 py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="hidden sm:block h-10 w-1 rounded-full bg-gradient-to-b from-emerald-700 to-emerald-500" />
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Finance Dashboard
                </h1>
                {lastUpdatedLabel && !loading && (
                  <p className="mt-1 text-xs text-slate-500">
                    Last updated: {lastUpdatedLabel}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-sm font-medium text-slate-700 transition-colors disabled:opacity-60"
            >
              <RefreshCcw
                className={`h-4 w-4 ${refreshLoading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {fetchError}. Check that you are logged in as Finance Head and the
            backend is running, then click Refresh.
          </div>
        )}

        {loading ? (
          <StatsOverviewSkeleton />
        ) : (
          <>
            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {statCards.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    onClick={() => router.push(item.href)}
                    className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-lg ${item.color}`}
                      >
                        <Icon className="h-5 w-5 text-white" />
                      </div>
                      <ChevronRight className="h-5 w-5 text-slate-400 transition-colors group-hover:text-slate-600" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-500">
                      {item.title}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {item.value}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Ledger Balance Card */}
            <div
              onClick={() => router.push("/finance/ledger")}
              className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-slate-300 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-600">
                    <FileText className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-500">Ledger Balance</p>
                    <p className="text-sm text-slate-400">Current balance</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-2xl font-bold text-slate-900">
                    {summary?.ledgerBalance != null
                      ? formatCurrency(summary.ledgerBalance)
                      : "—"}
                  </p>
                  <ChevronRight className="h-5 w-5 text-slate-400 transition-colors group-hover:text-slate-600" />
                </div>
              </div>
            </div>

            {/* FX Rate Card */}
            {summary?.fxRate && (
              <div
                onClick={() => router.push("/finance/fx-rate")}
                className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-slate-300 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-cyan-500">
                      <Percent className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-500">
                        Latest FX Rate
                      </p>
                      <p className="text-xl font-bold text-slate-900">
                        1 USD ={" "}
                        {summary.fxRate.rate.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 4,
                        })}{" "}
                        LKR
                      </p>
                      <p className="text-xs text-slate-500">
                        As of{" "}
                        {new Date(summary.fxRate.date).toLocaleDateString(
                          "en-US",
                          { month: "short", day: "numeric", year: "numeric" },
                        )}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-400 group-hover:text-slate-600" />
                </div>
              </div>
            )}

            {/* Main content grid: Recent Activity + Pie Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:items-start">
              {/* Recent Activity */}
              <div className="lg:col-span-2">
                <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                    <h2 className="text-base font-semibold text-slate-900">
                      Recent Approvals
                    </h2>
                  </div>
                  <div className="p-4">
                    {loading ? (
                      <RecentActivitySkeleton />
                    ) : (summary?.recentActivity?.length ?? 0) > 0 ? (
                      <div className="space-y-2">
                        {summary!.recentActivity.slice(0, 5).map((item) => (
                          <div
                            key={item.id}
                            onClick={() => router.push(`/finance/petty-cash`)}
                            className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100">
                                <CheckCircle className="h-4 w-4 text-emerald-600" />
                              </div>
                              <div>
                                <p className="font-medium text-slate-900">
                                  {item.pettyCashRefNo}
                                </p>
                                <p className="text-sm text-slate-500">
                                  {item.actedBy?.name ?? "System"} ·{" "}
                                  {formatDistanceToNow(new Date(item.actedAt), {
                                    addSuffix: true,
                                  })}
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold text-slate-900">
                                {formatCurrency(item.amountLkr)}
                              </p>
                              <p className="text-xs text-slate-500">
                                {item.workOrderType}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="py-8 text-center text-sm text-slate-500">
                        No recent approvals
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Petty Cash by Status - Pie Chart */}
              <div className="lg:col-span-1">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="mb-4 text-base font-semibold text-slate-900">
                    Petty Cash by Status
                  </h2>
                  {(() => {
                    const pcData = pc
                      ? [
                          {
                            name: "Pending",
                            value: pc.pending,
                            color: PETTY_CASH_CHART_COLORS.pending,
                          },
                          {
                            name: "Issued",
                            value: pc.issued,
                            color: PETTY_CASH_CHART_COLORS.issued,
                          },
                          {
                            name: "Settled",
                            value: pc.settled,
                            color: PETTY_CASH_CHART_COLORS.settled,
                          },
                          {
                            name: "Rejected",
                            value: pc.rejected,
                            color: PETTY_CASH_CHART_COLORS.rejected,
                          },
                          {
                            name: "Overdue",
                            value: pc.overdue,
                            color: PETTY_CASH_CHART_COLORS.overdue,
                          },
                        ].filter((d) => d.value > 0)
                      : [];
                    if (pcData.length === 0) {
                      return (
                        <div className="flex h-44 items-center justify-center text-sm text-slate-500">
                          No data to display
                        </div>
                      );
                    }
                    return (
                      <div className="h-75">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={pcData}
                              cx="50%"
                              cy="50%"
                              innerRadius={42}
                              outerRadius={70}
                              paddingAngle={2}
                              dataKey="value"
                              nameKey="name"
                            >
                              {pcData.map((entry, i) => (
                                <Cell key={i} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(v: number | undefined) => [
                                v ?? 0,
                                "",
                              ]}
                            />
                            <Legend
                              layout="horizontal"
                              align="center"
                              verticalAlign="bottom"
                              iconSize={8}
                              iconType="circle"
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Charts grid - proper sizing */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
              {/* Bar Chart 1: Petty Cash Counts by Status */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 text-sm font-semibold text-slate-900">
                  Petty Cash Counts by Status
                </h2>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={
                        pc
                          ? [
                              {
                                name: "Pending",
                                count: pc.pending,
                                fill: PETTY_CASH_CHART_COLORS.pending,
                              },
                              {
                                name: "Issued",
                                count: pc.issued,
                                fill: PETTY_CASH_CHART_COLORS.issued,
                              },
                              {
                                name: "Settled",
                                count: pc.settled,
                                fill: PETTY_CASH_CHART_COLORS.settled,
                              },
                              {
                                name: "Rejected",
                                count: pc.rejected,
                                fill: PETTY_CASH_CHART_COLORS.rejected,
                              },
                              {
                                name: "Overdue",
                                count: pc.overdue,
                                fill: PETTY_CASH_CHART_COLORS.overdue,
                              },
                            ]
                          : []
                      }
                      margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
                      barSize={20}
                      barCategoryGap="12%"
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#e2e8f0"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11 }}
                        allowDecimals={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={60}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip
                        formatter={(v: number | undefined) => [v ?? 0, "Count"]}
                      />
                      <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                        {pc
                          ? [
                              <Cell
                                key="0"
                                fill={PETTY_CASH_CHART_COLORS.pending}
                              />,
                              <Cell
                                key="1"
                                fill={PETTY_CASH_CHART_COLORS.issued}
                              />,
                              <Cell
                                key="2"
                                fill={PETTY_CASH_CHART_COLORS.settled}
                              />,
                              <Cell
                                key="3"
                                fill={PETTY_CASH_CHART_COLORS.rejected}
                              />,
                              <Cell
                                key="4"
                                fill={PETTY_CASH_CHART_COLORS.overdue}
                              />,
                            ]
                          : []}
                        <LabelList
                          dataKey="count"
                          position="right"
                          fontSize={11}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Bar Chart 2: Monthly Amounts (Requested vs Settled) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 text-sm font-semibold text-slate-900">
                  This Month (LKR)
                </h2>
                {pc &&
                (pc.totalRequestedThisMonth > 0 ||
                  pc.totalSettledThisMonth > 0) ? (
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          {
                            name: "Requested",
                            amount: pc.totalRequestedThisMonth,
                            fill: "#10b981",
                          },
                          {
                            name: "Settled",
                            amount: pc.totalSettledThisMonth,
                            fill: "#6366f1",
                          },
                        ]}
                        margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                        barSize={48}
                        barCategoryGap="20%"
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) =>
                            v >= 1000000
                              ? `${(v / 1000000).toFixed(1)}M`
                              : `${(v / 1000).toFixed(0)}K`
                          }
                        />
                        <Tooltip
                          formatter={(v: number | undefined) => [
                            formatCurrency(v ?? 0),
                            "Amount",
                          ]}
                        />
                        <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                          <Cell fill="#10b981" />
                          <Cell fill="#6366f1" />
                          <LabelList
                            dataKey="amount"
                            position="top"
                            formatter={(v) => formatCurrency(Number(v ?? 0))}
                            fontSize={10}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-48 items-center justify-center text-sm text-slate-500">
                    No amounts this month
                  </div>
                )}
              </div>

              {/* Bar Chart 3: Amount by Work Order Type */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 text-sm font-semibold text-slate-900">
                  Amount by Work Order (This Month)
                </h2>
                {pc?.byWorkOrderType && pc.byWorkOrderType.length > 0 ? (
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={pc.byWorkOrderType.map((w) => ({
                          ...w,
                          name: w.workOrderType,
                        }))}
                        margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                        barSize={32}
                        barCategoryGap="25%"
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) =>
                            v >= 1000000
                              ? `${(v / 1000000).toFixed(1)}M`
                              : `${(v / 1000).toFixed(0)}K`
                          }
                        />
                        <Tooltip
                          formatter={(v: number | undefined) => [
                            formatCurrency(v ?? 0),
                            "Amount",
                          ]}
                          content={({ active, payload }) =>
                            active &&
                            payload?.[0] && (
                              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-sm">
                                <p className="font-medium text-slate-900">
                                  {payload[0].payload.name}
                                </p>
                                <p className="text-slate-600">
                                  Amount:{" "}
                                  {formatCurrency(payload[0].value as number)}
                                </p>
                                <p className="text-slate-500">
                                  Count: {payload[0].payload.count}
                                </p>
                              </div>
                            )
                          }
                        />
                        <Bar
                          dataKey="amountLkr"
                          fill="#8b5cf6"
                          radius={[4, 4, 0, 0]}
                          name="Amount (LKR)"
                        >
                          <LabelList
                            dataKey="amountLkr"
                            position="top"
                            formatter={(v) => formatCurrency(Number(v ?? 0))}
                            fontSize={9}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-48 items-center justify-center text-sm text-slate-500">
                    No data this month
                  </div>
                )}
              </div>

              {/* Ledger Balance - Donut with value */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 text-sm font-semibold text-slate-900">
                  Ledger Balance
                </h2>
                <div className="h-48 flex flex-col items-center justify-center gap-2">
                  <div className="relative w-[100px] h-[100px] shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            {
                              name: "Balance",
                              value: 1,
                              fill:
                                summary?.ledgerBalance != null &&
                                summary.ledgerBalance >= 0
                                  ? "#10b981"
                                  : "#94a3b8",
                            },
                          ]}
                          cx="50%"
                          cy="50%"
                          innerRadius={35}
                          outerRadius={45}
                          dataKey="value"
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-center text-sm font-bold text-slate-900 leading-tight break-all px-2">
                    {summary?.ledgerBalance != null
                      ? formatCurrency(summary.ledgerBalance)
                      : "—"}
                  </p>
                </div>
              </div>
            </div>

            {/* Additional summary row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">
                  Total Requested This Month
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {pc ? formatCurrency(pc.totalRequestedThisMonth) : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">
                  Trust Receipts This Month
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {summary?.trustReceiptsThisMonth ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">
                  Rejected / Overdue
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {(pc?.rejected ?? 0) + (pc?.overdue ?? 0)}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
