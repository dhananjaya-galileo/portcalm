import { LayoutList } from "lucide-react";
import RenewalTracker from "@/components/common/rv-renewal-tracker/RenewalTracker";

export default function VisaTeamHeadRvRenewalTrackerPage() {
  return (
    <div className="bg-gray-50 px-7 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-teal-100 rounded-xl">
          <LayoutList className="w-6 h-6 text-teal-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">RV Renewal Tracker</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Upcoming and in-progress RV renewals across all divisions — expiry, approval status and processing stage.
          </p>
        </div>
      </div>
      <RenewalTracker />
    </div>
  );
}
