"use client";

import { useParams } from "next/navigation";
import ReportDetailsModule from "@/components/modules/reports/ReportDetailsModule";
import type { ReportKey } from "@/components/modules/hrbp/reports/reportCatalog";

export default function HrbpHeadReportDetailsRoutePage() {
  const params = useParams<{ reportKey: string }>();
  const reportKey = params.reportKey as ReportKey;

  return <ReportDetailsModule routeKey="hrbp-head" reportKey={reportKey} />;
}

