import ExecutiveEmployeeDetailPage from "@/components/modules/executive/ExecutiveEmployeeDetailPage";

export default async function VisaTeamHeadEmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <ExecutiveEmployeeDetailPage
      id={id}
      backPath="/visa/team/employees"
    />
  );
}
