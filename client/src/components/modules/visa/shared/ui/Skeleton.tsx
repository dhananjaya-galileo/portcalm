import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton as UiSkeleton } from "@/components/ui/skeleton";

export default function Skeleton() {
  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50/50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {/* Header skeleton */}
        <Card className="border border-gray-200 bg-white shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UiSkeleton className="h-6 w-6 rounded-full" />
                <div className="space-y-2">
                  <UiSkeleton className="h-6 w-48" />
                  <UiSkeleton className="h-4 w-64" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <UiSkeleton className="h-8 w-32" />
                <UiSkeleton className="h-8 w-24" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0 space-y-4">
            <UiSkeleton className="h-10 w-full" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <UiSkeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Summary cards skeleton */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="border border-gray-200 bg-white">
              <CardContent className="p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <UiSkeleton className="h-4 w-16 mb-2" />
                    <UiSkeleton className="h-6 w-12" />
                  </div>
                  <UiSkeleton className="h-5 w-5 rounded-full" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Table skeleton */}
        <Card className="border border-gray-200 bg-white shadow-sm">
          <CardContent className="p-0">
            {/* Table header */}
            <div className="grid grid-cols-6 gap-4 p-4 border-b border-gray-200">
              {Array.from({ length: 6 }).map((_, i) => (
                <UiSkeleton key={i} className="h-4 w-full" />
              ))}
            </div>

            {/* Table rows */}
            {Array.from({ length: 5 }).map((_, rowIndex) => (
              <div
                key={rowIndex}
                className="grid grid-cols-6 gap-4 p-4 border-b border-gray-200 last:border-0"
              >
                {Array.from({ length: 6 }).map((_, colIndex) => (
                  <div key={colIndex} className="flex items-center">
                    {colIndex === 0 ? (
                      <div className="flex items-center gap-3">
                        <UiSkeleton className="h-10 w-10 rounded-full" />
                        <div className="space-y-2">
                          <UiSkeleton className="h-4 w-24" />
                          <UiSkeleton className="h-3 w-16" />
                        </div>
                      </div>
                    ) : colIndex === 5 ? (
                      <UiSkeleton className="h-8 w-20 ml-auto" />
                    ) : (
                      <UiSkeleton className="h-4 w-full" />
                    )}
                  </div>
                ))}
              </div>
            ))}

            {/* Pagination skeleton */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-gray-200">
              <div className="flex items-center gap-4">
                <UiSkeleton className="h-8 w-32" />
                <UiSkeleton className="h-4 w-48" />
              </div>
              <div className="flex items-center gap-1">
                <UiSkeleton className="h-8 w-8" />
                {Array.from({ length: 3 }).map((_, i) => (
                  <UiSkeleton key={i} className="h-8 w-8" />
                ))}
                <UiSkeleton className="h-8 w-8" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}