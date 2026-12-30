import DivisionErEmployeeDetailPage from "@/components/modules/division-er/EmployeeDetailPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <DivisionErEmployeeDetailPage
      id={id}
      backPath="/division-er/employees"
    />
  );
}
