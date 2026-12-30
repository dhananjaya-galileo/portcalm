"use client";

import React, { useEffect, useState } from "react";
import {
  Users,
  Shield,
  Activity,
  Clock,
  Building2,
  Landmark,
  FileCheck,
  FileSpreadsheet,
  Calendar,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  getSuperAdminDashboardSummary,
  type SuperAdminDashboardSummary,
} from "@/api/super-admin";

const formatRelativeTime = (isoDate: string) => {
  const now = new Date();
  const diffMs = now.getTime() - new Date(isoDate).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? "s" : ""} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
  return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
};

const actionLabel = (action: string) => {
  switch (action) {
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "RETURNED":
      return "Returned for correction";
    case "PENDING":
      return "Pending";
    case "CANCELLED":
      return "Cancelled";
    default:
      return action;
  }
};

const DashboardPage = () => {
  const router = useRouter();
  const [summary, setSummary] = useState<SuperAdminDashboardSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await getSuperAdminDashboardSummary();
        if (mounted) setSummary(data ?? null);
      } catch (err) {
        if (mounted)
          setError(
            err instanceof Error ? err.message : "Failed to load dashboard",
          );
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const stats = summary
    ? [
        {
          icon: Users,
          label: "Total Users",
          value: String(summary.counts.users.total),
          sub: `${summary.counts.users.active} active`,
          color: "bg-blue-500",
          href: "/super-admin/users",
        },
        {
          icon: Building2,
          label: "Divisions",
          value: String(summary.counts.divisions),
          sub: "Companies",
          color: "bg-purple-500",
          href: "/super-admin/divisions",
        },
        {
          icon: FileCheck,
          label: "Onboarding",
          value: String(summary.counts.onboarding.total),
          sub: `${summary.counts.onboarding.pending} pending, ${summary.counts.onboarding.approved} approved`,
          color: "bg-teal-500",
          href: "/super-admin/candidates",
        },
        {
          icon: FileSpreadsheet,
          label: "Visa",
          value: String(
            summary.counts.visa.leWorkOrders + summary.counts.visa.pcecBatches,
          ),
          sub: `${summary.counts.visa.leWorkOrders} LE work orders, ${summary.counts.visa.pcecBatches} PCEC batches`,
          color: "bg-indigo-500",
          href: "/super-admin/visa",
        },
      ]
    : [];

  const quickActions = [
    {
      title: "All Candidates",
      description: "View all candidates with division and type filters",
      icon: FileCheck,
      color: "bg-teal-100 text-teal-600",
      onClick: () => router.push("/super-admin/candidates"),
    },
    {
      title: "Manage Roles",
      description: "Create and modify user roles",
      icon: Shield,
      color: "bg-blue-100 text-blue-600",
      onClick: () => router.push("/super-admin/roles"),
    },
    {
      title: "Manage Users",
      description: "Invite and manage platform users",
      icon: Users,
      color: "bg-green-100 text-green-600",
      onClick: () => router.push("/super-admin/users"),
    },
    {
      title: "Banks",
      description: "Configure banks and branches",
      icon: Landmark,
      color: "bg-purple-100 text-purple-600",
      onClick: () => router.push("/super-admin/banks"),
    },
    {
      title: "System",
      description: "Configure system modules",
      icon: Activity,
      color: "bg-orange-100 text-orange-600",
      onClick: () => router.push("/super-admin/system"),
    },
    {
      title: "Billing Periods",
      description: "Manage billing periods for payroll",
      icon: Calendar,
      color: "bg-teal-100 text-teal-600",
      onClick: () => router.push("/super-admin/billing-periods"),
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 p-6">
        <p className="text-red-700 font-medium">Failed to load dashboard</p>
        <p className="text-red-600 text-sm mt-1">{error}</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Super Admin Dashboard
          </h1>
          <p className="text-gray-600 mt-2">
            Welcome back! Here&apos;s what&apos;s happening with your platform.
          </p>
        </div>

        {/* Stats Grid - Clickable cards for full details access */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {stats.map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() => router.push(stat.href)}
              className="text-left bg-white rounded-xl shadow p-6 hover:shadow-lg hover:ring-2 hover:ring-blue-200 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{stat.label}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {stat.value}
                  </p>
                  <p className="text-sm text-gray-600 mt-1">{stat.sub}</p>
                </div>
                <div className={`p-3 ${stat.color} rounded-lg`}>
                  <stat.icon size={24} className="text-white" />
                </div>
              </div>
              <p className="text-xs text-blue-600 mt-3 font-medium">
                View all details →
              </p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Quick Actions */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">
                Quick Actions
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {quickActions.map((action) => (
                  <button
                    key={action.title}
                    onClick={action.onClick}
                    className="text-left p-4 border border-gray-200 rounded-xl hover:shadow-md transition-all hover:border-blue-200"
                  >
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 ${action.color} rounded-lg`}>
                        <action.icon size={20} />
                      </div>
                      <div>
                        <h3 className="font-medium text-gray-900">
                          {action.title}
                        </h3>
                        <p className="text-sm text-gray-500">
                          {action.description}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* System Status */}
          {/* <div className="bg-white rounded-xl shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-6">
              System Status
            </h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                <div className="flex items-center space-x-3">
                  <CheckCircle size={20} className="text-green-600" />
                  <span className="text-gray-700">API Services</span>
                </div>
                <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                  Operational
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                <div className="flex items-center space-x-3">
                  <CheckCircle size={20} className="text-green-600" />
                  <span className="text-gray-700">Database</span>
                </div>
                <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                  Healthy
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-yellow-50 rounded-lg">
                <div className="flex items-center space-x-3">
                  <AlertCircle size={20} className="text-yellow-600" />
                  <span className="text-gray-700">Storage</span>
                </div>
                <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded-full">
                  85% Used
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                <div className="flex items-center space-x-3">
                  <CheckCircle size={20} className="text-green-600" />
                  <span className="text-gray-700">Security</span>
                </div>
                <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                  Protected
                </span>
              </div>
            </div>
          </div> */}
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-xl shadow p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-900">
              Recent Activity
            </h2>
          </div>
          <div className="space-y-4">
            {summary?.recentActivity && summary.recentActivity.length > 0 ? (
              summary.recentActivity.map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-center space-x-4 p-3 hover:bg-gray-50 rounded-lg"
                >
                  <div className="p-2 bg-gray-100 rounded-lg">
                    <Activity size={20} className="text-gray-600" />
                  </div>
                  <div className="flex-1">
                    <p className="text-gray-900">
                      {activity.candidateName
                        ? `${actionLabel(activity.action)} — ${
                            activity.candidateName
                          }`
                        : actionLabel(activity.action)}
                    </p>
                    <p className="text-sm text-gray-500">
                      {activity.actedBy?.name ?? activity.role}
                    </p>
                  </div>
                  <div className="flex items-center text-gray-500 text-sm">
                    <Clock size={14} className="mr-1" />
                    {formatRelativeTime(activity.actedAt)}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-gray-500 py-4 text-center">
                No recent activity
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default DashboardPage;
