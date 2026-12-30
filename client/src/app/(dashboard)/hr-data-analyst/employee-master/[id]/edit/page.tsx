import { PayrollEmployeeEdit } from "@/components/modules/payroll/PayrollEmployeeRoutes";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PayrollEmployeeEdit id={id} basePath="/hr-data-analyst" />;
}
