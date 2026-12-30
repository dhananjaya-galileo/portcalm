import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { REPORT_CARDS } from "./reportCatalog";

/** Full-page skeleton for `/…/reports` (catalog grid). Shown via `loading.tsx` while the route loads. */
export function ReportsCatalogRouteSkeleton() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-gray-200 bg-linear-to-r from-blue-700 to-indigo-700 p-6 text-white shadow-sm overflow-hidden">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl bg-white/20 border-0" />
          <div className="space-y-2 flex-1 min-w-0">
            <Skeleton className="h-7 w-48 max-w-[70%] rounded-lg bg-white/25 border-0" />
            <Skeleton className="h-4 w-full max-w-xl rounded-lg bg-white/20 border-0" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {REPORT_CARDS.map((card) => (
          <div
            key={`route-skel-${card.key}`}
            className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-3 w-full min-w-0">
                <Skeleton className="h-3 w-24 rounded-md" />
                <Skeleton className="h-5 w-[88%] rounded-md" />
                <Skeleton className="h-4 w-full rounded-md" />
                <Skeleton className="h-4 w-[80%] rounded-md" />
              </div>
              <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
            </div>
            <div className="mt-5 pt-4 border-t border-gray-100 flex items-end justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3 w-28 rounded-md" />
                <Skeleton className="h-8 w-20 rounded-md" />
              </div>
              <Skeleton className="h-4 w-24 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Full-page skeleton for `/…/reports/[reportKey]`. Shown via `loading.tsx` while the route loads. */
export function ReportsDetailRouteSkeleton() {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="bg-linear-to-r from-blue-700 to-indigo-700 px-5 py-4 md:px-6">
          <Skeleton className="h-9 w-36 rounded-md bg-white/25 border-0" />
        </div>
        <div className="p-5 md:p-6 space-y-6">
          <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
            <div className="space-y-3 flex-1 min-w-0">
              <Skeleton className="h-8 w-[min(100%,28rem)] rounded-lg" />
              <Skeleton className="h-4 w-full max-w-2xl rounded-lg" />
              <Skeleton className="h-4 w-full max-w-xl rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-3 xl:min-w-75 w-full xl:w-auto">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <Skeleton className="h-3 w-24 rounded-md" />
                <Skeleton className="h-7 w-16 rounded-md" />
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <Skeleton className="h-3 w-14 rounded-md" />
                <Skeleton className="h-7 w-20 rounded-md" />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-36 rounded-md" />
            <Skeleton className="h-9 w-32 rounded-md" />
          </div>
        </div>
      </div>

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardContent className="p-4 md:p-6 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Skeleton className="h-4 w-4 rounded-md" />
              <Skeleton className="h-4 w-20 rounded-md" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              <div className="xl:col-span-2 space-y-2">
                <Skeleton className="h-3 w-16 rounded-md" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3 w-20 rounded-md" />
                  <Skeleton className="h-10 w-full rounded-lg" />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <Skeleton className="h-4 w-28 rounded-md" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-10 w-24 rounded-lg" />
              <Skeleton className="h-9 w-32 rounded-md" />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-0 bg-white border-b border-slate-200">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-10 px-3 sm:px-4 flex items-center">
                  <Skeleton className="h-3 w-[70%] max-w-20 rounded-md" />
                </div>
              ))}
            </div>
            {Array.from({ length: 10 }).map((_, r) => (
              <div
                key={r}
                className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-0 border-b border-slate-100 last:border-b-0 bg-white"
              >
                {Array.from({ length: 8 }).map((__, c) => (
                  <div key={c} className="h-12 px-3 sm:px-4 flex items-center">
                    <Skeleton className="h-3 w-[75%] rounded-md" />
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Skeleton className="h-9 w-20 rounded-md" />
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-9 w-16 rounded-md" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
