import ExecutiveEmployeesPage from "@/components/modules/executive/ExecutiveEmployeesPage";

export default function DivisionHeadEmployeesPage() {
  return (
    <ExecutiveEmployeesPage
      viewPathPrefix="/division-head/employees"
      hideDivisionSubdivisionFilters
    />
  );
}

