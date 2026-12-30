"use client";

import { AlertTriangle } from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";
import ComplianceReportsPage from "./ComplianceReportsPage";

export default function DivisionComplianceReportsPage() {
  const auth = useAuthStore((s) => s.auth);

  const divisionDetails = auth?.user?.getDivisionDetails?.[0];
  const subdivision = divisionDetails?.subdivisions?.[0];

  if (!subdivision) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6 flex items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-amber-400" />
          <h2 className="text-lg font-semibold text-slate-700 mb-1">Not Assigned to a Sub Division</h2>
          <p className="text-sm text-slate-500">You are not assigned to any sub division. Please contact your administrator.</p>
        </div>
      </div>
    );
  }

  return (
    <ComplianceReportsPage
      lockedDivisionId={divisionDetails?.id ? String(divisionDetails.id) : undefined}
      lockedDivisionName={divisionDetails?.name}
      lockedSubdivisionCode={subdivision.lobCode}
      lockedSubdivisionName={subdivision.lobName}
    />
  );
}
