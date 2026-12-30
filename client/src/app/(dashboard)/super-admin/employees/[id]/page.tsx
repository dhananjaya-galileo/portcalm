import ExecutiveEmployeeDetailPage from "@/components/modules/executive/ExecutiveEmployeeDetailPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <ExecutiveEmployeeDetailPage
      id={id}
      backPath="/super-admin/employees"
      showEmploymentHistory
      allowDocumentReplace
      allowMovementRecords
      allowHealthCheckHistory
    />
  );
}
