import EmployeeChangeRequestsPage from "@/components/modules/payroll/EmployeeChangeRequestsPage";

export default function Page() {
  return (
    <EmployeeChangeRequestsPage
      employeeBasePath="/hr-data-analyst/employees"
      candidateBasePath="/hr-data-analyst/candidates"
    />
  );
}
