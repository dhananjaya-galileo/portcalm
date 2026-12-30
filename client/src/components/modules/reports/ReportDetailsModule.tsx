"use client";

import { useMemo } from "react";
import HrbpReportDetailsPage from "@/components/modules/hrbp/reports/HrbpReportDetailsPage";
import { Card, CardContent } from "@/components/ui/card";
import type { ReportKey } from "@/components/modules/hrbp/reports/reportCatalog";
import { useAuthStore } from "@/store/auth/auth.store";
import { getReportsFetchers } from "./reportsFetchers";
import { getReportsRoleConfig, getVisibleReportCards, type ReportsRouteKey } from "./reportsRoleConfig";

type Props = {
  routeKey: ReportsRouteKey;
  reportKey: ReportKey;
};

export default function ReportDetailsModule({ routeKey, reportKey }: Props) {
  const config = getReportsRoleConfig(routeKey);
  const role = useAuthStore((s) => s.auth?.user?.role as string | undefined);
  const fetchers = getReportsFetchers(routeKey);
  const reportCards = useMemo(() => getVisibleReportCards(routeKey), [routeKey]);

  if (role && !config.allowedRoles.includes(role as any)) {
    return (
      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardContent className="p-6 text-sm text-slate-600">
          This report is not available for your role.
        </CardContent>
      </Card>
    );
  }

  return (
    <HrbpReportDetailsPage
      reportKey={reportKey}
      routeKey={routeKey}
      basePath={config.basePath}
      reportCards={reportCards}
      fetchers={fetchers}
    />
  );
}

