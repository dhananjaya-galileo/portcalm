"use client";

import ExecutiveDivisionsListPage from "@/components/modules/executive/divisions/ExecutiveDivisionsListPage";

export default function SuperAdminDivisionsPage() {
  return (
    <div className="p-4 md:p-6">
      <ExecutiveDivisionsListPage basePath="/super-admin" showPayrollCycle />
    </div>
  );
}
