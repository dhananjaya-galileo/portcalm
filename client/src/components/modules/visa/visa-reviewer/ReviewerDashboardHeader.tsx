"use client";

interface ReviewerDashboardHeaderProps {
  pageTitle?: string;
  lastUpdated?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export default function ReviewerDashboardHeader({
  pageTitle = "Review Queue",
  onRefresh,
  isRefreshing = false,
}: ReviewerDashboardHeaderProps) {
  return (
    <div className="border-b border-gray-200 bg-white/95 backdrop-blur">
      <div className="px-6 py-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              Visa Reviewer{" "}
              <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                Dashboard
              </span>
            </h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              {pageTitle} – manage and review visa applications
            </p>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700 transition-colors disabled:opacity-60"
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
