"use client";

import { useParams } from "next/navigation";
import ReportDetailsModule from "@/components/modules/reports/ReportDetailsModule";
import type { ReportKey } from "@/components/modules/hrbp/reports/reportCatalog";

export default function SuperAdminReportDetailsRoutePage() {
  const params = useParams<{ reportKey: string }>();
  const reportKey = params.reportKey as ReportKey;

  return <ReportDetailsModule routeKey="super-admin" reportKey={reportKey} />;
}
