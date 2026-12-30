import CandidateMasterEditPage from "@/components/modules/super-admin/CandidateMasterEditPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <CandidateMasterEditPage
      id={id}
      backPath="/hr-data-analyst/candidates"
      lepOnly
      employeeEditBasePath="/hr-data-analyst/employee-master"
    />
  );
}
