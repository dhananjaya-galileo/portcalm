"use client";

import { useAuthStore } from "@/store/auth/auth.store";
import { getMySubdivisionRange } from "@/api/division-er";
import { FileCheck, Loader2, Plus, ShieldAlert, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";

type Props = {
  onNewCandidate?: () => void;
};

export default function QuickActionBar(_props: Props) {
  const auth = useAuthStore((state) => state.auth);
  const router = useRouter();
  const [checking, setChecking] = useState(false);

  const handleNewCandidate = async () => {
    if (!auth?.userExistInDivision) {
      toast.error(
        "You are not assigned to any division. Please contact admin.",
      );
      return;
    }

    setChecking(true);
    try {
      const res = await getMySubdivisionRange();
      if (!res?.data?.hasRange) {
        toast.error(
          `Employee ID range is not set for subdivision "${res?.data?.lobName ?? "your subdivision"}". Please contact the super admin to configure it before onboarding candidates.`,
          { duration: 5000 },
        );
        return;
      }
      router.push("/division-er/employee-onboarding");
    } catch {
      toast.error(
        "Could not verify your subdivision configuration. Please try again.",
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm mb-9">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-50 rounded-lg">
            <Users className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <h3 className="font-medium text-gray-900">Candidate Management</h3>
            <p className="text-sm text-gray-500">
              Manage all candidate activities from one place
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => router.push("/division-er/police-clearance")}
            className="flex items-center gap-2 border border-red-200 bg-red-50 px-5 py-3 rounded-xl font-medium text-red-700 hover:bg-red-100 transition-all duration-200"
          >
            <ShieldAlert className="h-5 w-5 text-red-600" />
            Police Clearance
          </button>
          <button
            onClick={() => router.push("/division-er/offer-candidates")}
            className="flex items-center gap-2 border border-slate-200 bg-white px-5 py-3 rounded-xl font-medium text-slate-700 hover:bg-slate-50 transition-all duration-200"
          >
            <FileCheck className="h-5 w-5 text-slate-600" />
            Offer status
          </button>
          <button
            onClick={handleNewCandidate}
            disabled={checking}
            className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-5 py-3 rounded-xl font-medium hover:from-blue-700 hover:to-indigo-700 transition-all duration-300 shadow-lg hover:shadow-xl active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {checking ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Plus className="h-5 w-5" />
            )}
            New Candidate
          </button>
        </div>
      </div>
    </div>
  );
}
