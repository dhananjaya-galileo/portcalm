"use client";

import { usePathname } from "next/navigation";
import { CalendarCheck2 } from "lucide-react";
import HcuBookingPage from "./HcuBookingPage";
import HcuStatusPage from "./HcuStatusPage";

export default function HcuPage({
  readOnly = false,
}: {
  readOnly?: boolean;
} = {}) {
  const pathname = usePathname();
  const isStatusPage = pathname?.includes("hcu-status");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/25">
            <CalendarCheck2 className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Health Checkup (HCU)
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Health Check Unit – book appointments and update passed status.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6">
        {isStatusPage ? <HcuStatusPage readOnly={readOnly} /> : <HcuBookingPage readOnly={readOnly} />}
      </div>
    </div>
  );
}
