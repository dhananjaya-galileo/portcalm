import CustomReportBuilder from "@/components/modules/custom-reports/CustomReportBuilder";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ run?: string }>;
}) {
  const [{ id }, { run }] = await Promise.all([params, searchParams]);
  return (
    <CustomReportBuilder
      // Remount when the URL switches to a newly saved report.
      key={id}
      basePath="/hr-data-analyst/custom-reports"
      reportId={id}
      autoRun={run === "1"}
    />
  );
}
