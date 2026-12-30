"use client";

import Link from "next/link";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";
import ExecutiveEmployeesPage from "@/components/modules/executive/ExecutiveEmployeesPage";
import ExecutiveEmployeeDetailPage from "@/components/modules/executive/ExecutiveEmployeeDetailPage";
import EmployeeMasterEditPage from "@/components/modules/super-admin/EmployeeMasterEditPage";

type DashboardBase = "/payroll" | "/hr-data-analyst";

function useEmployeeEditAccess() {
  const role = useAuthStore((s) => s.auth?.user?.role);
  return {
    // Analysts edit, subject to approval; the Payroll Head reviews those edits instead.
    canEdit: role === Role.PAYROLL_ANALYST || role === Role.HR_DATA_ANALYST,
    canEditVisaBilling: role === Role.HR_DATA_ANALYST,
  };
}

export function PayrollEmployeesList({ basePath = "/payroll" }: { basePath?: DashboardBase }) {
  const { canEdit } = useEmployeeEditAccess();
  return (
    <ExecutiveEmployeesPage
      viewPathPrefix={`${basePath}/employees`}
      editPathPrefix={canEdit ? `${basePath}/employee-master` : undefined}
      showMovementHistoryFilter
    />
  );
}

export function PayrollEmployeeDetail({ id, basePath = "/payroll" }: { id: string; basePath?: DashboardBase }) {
  const { canEdit } = useEmployeeEditAccess();
  return (
    <ExecutiveEmployeeDetailPage
      id={id}
      backPath={`${basePath}/employees`}
      showEmploymentHistory
      allowDependantActions={false}
      allowMovementRecords={canEdit}
      allowHealthCheckHistory
      healthCheckHistoryReadOnly={!canEdit}
    />
  );
}

export function PayrollEmployeeEdit({ id, basePath = "/payroll" }: { id: string; basePath?: DashboardBase }) {
  const { canEdit, canEditVisaBilling } = useEmployeeEditAccess();
  if (!canEdit) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        <p>Only an analyst can edit employee data. Review submitted edits under Employee Change Requests.</p>
        <Link href={`${basePath}/employee-change-requests`} className="mt-3 inline-block font-medium text-slate-900 underline">
          Go to Employee Change Requests
        </Link>
      </div>
    );
  }
  return (
    <EmployeeMasterEditPage
      id={id}
      backPath={`${basePath}/employees`}
      subtitle="Edit Billing Data"
      allowDelete={false}
      billingOnly
      visaBillingEditable={canEditVisaBilling}
    />
  );
}
