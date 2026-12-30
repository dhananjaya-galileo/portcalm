"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import DivisionHrAssignmentPage from "@/components/modules/executive/divisions/DivisionHrAssignmentPage";

function DivisionDetailsContent() {
  const searchParams = useSearchParams();
  const divisionId = searchParams.get("id") ?? "";

  return (
    <div className="p-4 md:p-6">
      <DivisionHrAssignmentPage
        divisionId={divisionId}
        backHref="/super-admin/divisions"
        isSuperAdmin
      />
    </div>
  );
}

export default function SuperAdminDivisionDetailsPage() {
  return (
    <Suspense fallback={<div className="p-4 md:p-6"><div className="h-8 w-48 bg-gray-200 rounded animate-pulse" /></div>}>
      <DivisionDetailsContent />
    </Suspense>
  );
}
