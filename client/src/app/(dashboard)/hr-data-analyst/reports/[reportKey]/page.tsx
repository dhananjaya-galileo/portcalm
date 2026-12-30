"use client";

import { useParams } from "next/navigation";
import ReportDetailsModule from "@/components/modules/reports/ReportDetailsModule";
import type { ReportKey } from "@/components/modules/hrbp/reports/reportCatalog";

export default function HrDataAnalystReportDetailsRoutePage() {
  const params = useParams<{ reportKey: string }>();
  return <ReportDetailsModule routeKey="hr-data-analyst" reportKey={params.reportKey as ReportKey} />;
}
