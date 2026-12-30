"use client";

import { cn } from "@/lib/utils";

/** Visible pulse skeleton - uses gray so it shows on any background */
function PulseBox({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("bg-gray-200 animate-pulse rounded-md", className)}
      {...props}
    />
  );
}

export function StatsOverviewSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-8">
      {[1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className="relative rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden"
        >
          <div className="p-6">
            <div className="flex items-start justify-between mb-4">
              <PulseBox className="h-12 w-12 rounded-xl" />
              <PulseBox className="h-5 w-5 rounded" />
            </div>
            <PulseBox className="h-4 w-28 mb-2 rounded" />
            <PulseBox className="h-9 w-16 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecentActivitySkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <div className="flex items-center justify-between mb-4">
        <PulseBox className="h-6 w-32 rounded" />
        <PulseBox className="h-5 w-20 rounded-full" />
      </div>
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="p-3 rounded-lg border border-gray-100">
            <div className="flex items-center gap-3">
              <PulseBox className="h-8 w-8 rounded-full shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <PulseBox className="h-4 w-full max-w-[180px] rounded" />
                <PulseBox className="h-3 w-24 rounded" />
              </div>
              <PulseBox className="h-4 w-4 rounded shrink-0" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ApplicationsChartSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <PulseBox className="h-5 w-40 mb-4 rounded" />
      <div className="h-48 max-w-[240px] mx-auto flex items-center justify-center rounded-xl bg-gray-50 border border-gray-100">
        <PulseBox className="h-28 w-28 rounded-full" />
      </div>
    </div>
  );
}

export function OverviewCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <PulseBox className="h-6 w-36 mb-4 rounded" />
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50">
          <PulseBox className="h-10 w-10 rounded-lg shrink-0" />
          <div className="flex-1 space-y-2">
            <PulseBox className="h-4 w-48 rounded" />
            <PulseBox className="h-3 w-32 rounded" />
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50">
          <PulseBox className="h-10 w-10 rounded-lg shrink-0" />
          <div className="flex-1 space-y-2">
            <PulseBox className="h-4 w-40 rounded" />
            <PulseBox className="h-3 w-28 rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}
