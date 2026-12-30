import EmployeeMasterEditPage from "@/components/modules/super-admin/EmployeeMasterEditPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <EmployeeMasterEditPage
      id={id}
      backPath="/super-admin/employees"
    />
  );
}