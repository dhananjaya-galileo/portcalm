"use client";

interface ApproverDashboardHeaderProps {
  lastUpdated?: string;
  onRefresh?: () => void;
}

export default function ApproverDashboardHeader({
  lastUpdated,
  onRefresh,
}: ApproverDashboardHeaderProps) {
  return (
    <div className="bg-gray-50/95 backdrop-blur-sm">
      <div className="px-6 py-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              Onboarding Approver{" "}
              <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                Dashboard
              </span>
            </h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              Approve or revert applications at the approver step
              {lastUpdated && (
                <span className="block mt-1 text-xs text-gray-500">
                  Last updated: {lastUpdated}
                </span>
              )}
            </p>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 text-sm font-medium text-gray-700 transition-colors"
            >
              Refresh
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
