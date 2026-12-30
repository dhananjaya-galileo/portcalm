import { PayrollEmployeeDetail } from "@/components/modules/payroll/PayrollEmployeeRoutes";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PayrollEmployeeDetail id={id} basePath="/hr-data-analyst" />;
}
