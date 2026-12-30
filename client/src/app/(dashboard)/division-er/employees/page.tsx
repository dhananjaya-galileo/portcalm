import ExecutiveEmployeesPage from "@/components/modules/executive/ExecutiveEmployeesPage";

export default function DivisionErEmployeesPage() {
  return (
    <ExecutiveEmployeesPage
      viewPathPrefix="/division-er/employees"
      hideDivisionSubdivisionFilters
    />
  );
}

