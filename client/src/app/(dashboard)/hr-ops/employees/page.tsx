import ExecutiveEmployeesPage from "@/components/modules/executive/ExecutiveEmployeesPage";

export default function HrOpsEmployeesPage() {
  return (
    <ExecutiveEmployeesPage
      viewPathPrefix="/hr-ops/employees"
      hideDivisionSubdivisionFilters
    />
  );
}
