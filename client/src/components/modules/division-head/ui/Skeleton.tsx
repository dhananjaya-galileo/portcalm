// components/modules/division-head/pages/TotalPageSkeleton.tsx
"use client";

import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";

export default function Skeleton() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        

        {/* Summary Cards Skeleton */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="border border-gray-200 bg-white rounded-lg p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="h-4 w-16 bg-gray-200 rounded animate-pulse mb-2" />
                  <div className="h-7 w-12 bg-gray-200 rounded animate-pulse" />
                </div>
                <div className="h-5 w-5 bg-gray-200 rounded-full animate-pulse" />
              </div>
            </div>
          ))}
        </div>

        {/* Table Skeleton */}
        <Card className="border border-gray-200 bg-white shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="h-6 w-40 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-4 w-56 bg-gray-200 rounded animate-pulse" />
              </div>
              <div className="h-9 w-24 bg-gray-200 rounded-lg animate-pulse" />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {/* Table Header Skeleton */}
            <div className="overflow-hidden border-b border-gray-100 bg-gradient-to-r from-gray-50/30 to-gray-50/10">
              <div className="flex">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <div
                    key={i}
                    className="flex-1 py-4 px-6 border-r border-gray-100 last:border-r-0"
                  >
                    <div className="h-4 w-24 bg-gray-200 rounded animate-pulse mx-auto" />
                  </div>
                ))}
              </div>
            </div>

            {/* Table Rows Skeleton */}
            <div className="space-y-0.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((rowIndex) => (
                <div
                  key={rowIndex}
                  className="flex items-center border-b border-gray-100 last:border-b-0 py-3 px-6 hover:bg-gray-50/30"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((colIndex) => (
                    <div key={colIndex} className="flex-1">
                      <div className="h-4 w-20 bg-gray-200 rounded animate-pulse mx-auto" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Pagination Skeleton */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-6 border-t border-gray-100">
          <div className="h-4 w-48 bg-gray-200 rounded animate-pulse" />
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 bg-gray-200 rounded-lg animate-pulse" />
            <div className="h-9 w-9 bg-gray-200 rounded-lg animate-pulse" />
            <div className="h-9 w-9 bg-gray-200 rounded-lg animate-pulse" />
            <div className="h-9 w-9 bg-gray-200 rounded-lg animate-pulse" />
            <div className="h-9 w-9 bg-gray-200 rounded-lg animate-pulse" />
            <div className="h-9 w-9 bg-gray-200 rounded-lg animate-pulse" />
            <div className="h-9 w-24 bg-gray-200 rounded-lg animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}