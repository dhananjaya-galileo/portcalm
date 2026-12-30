"use client";

import { useState } from "react";
import { CalendarSearch, ClipboardCheck } from "lucide-react";
import BillingApprovalTracker from "@/components/modules/billing/BillingApprovalTracker";
import { fixedBillingWindowLabel } from "@/utils/date-format";

export default function BillingApprovalTrackerPage() {
  const [month, setMonth] = useState("");

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          <ClipboardCheck size={20} className="text-blue-500" />
          Billing Approval Tracker
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">Sign-off progress for each division in a billing month.</p>
      </div>

      <div className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
        <div className="px-6 py-5">
          <div className="mb-5">
            <label htmlFor="tracker-month" className="block text-xs font-medium text-gray-600 mb-1">Billing Month &amp; Year</label>
            <input
              id="tracker-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full md:w-80 h-[38px] rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:outline-none focus:ring-1 focus:ring-ring"
            />
            {month && (
              <p className="text-xs text-gray-500 mt-2">
                LEP, RVP and ONB: {fixedBillingWindowLabel(month)} &nbsp;·&nbsp; HRM: each sub-division&apos;s payroll cycle for this month
              </p>
            )}
          </div>

          {month ? (
            // Keyed so filters and the page number don't carry over to another month.
            <BillingApprovalTracker key={month} billingMonth={month} />
          ) : (
            <div className="text-center py-12 border-t border-gray-100">
              <CalendarSearch size={40} className="mx-auto text-gray-200 mb-3" />
              <p className="text-gray-500">Select a billing month and year to continue.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
