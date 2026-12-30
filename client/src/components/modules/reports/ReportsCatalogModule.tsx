"use client";

import { useMemo } from "react";
import HrbpReportsCatalog from "@/components/modules/hrbp/reports/HrbpReportsCatalog";
import { Card, CardContent } from "@/components/ui/card";
import { useAuthStore } from "@/store/auth/auth.store";
import { getReportsRoleConfig, getVisibleReportCards, type ReportsRouteKey } from "./reportsRoleConfig";

type Props = {
  routeKey: ReportsRouteKey;
};

export default function ReportsCatalogModule({ routeKey }: Props) {
  const config = getReportsRoleConfig(routeKey);
  const role = useAuthStore((s) => s.auth?.user?.role as string | undefined);
  const reportCards = useMemo(() => getVisibleReportCards(routeKey), [routeKey]);

  if (role && !config.allowedRoles.includes(role as any)) {
    return (
      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardContent className="p-6 text-sm text-slate-600">
          Reports are not available for your role in this section.
        </CardContent>
      </Card>
    );
  }

  return (
    <HrbpReportsCatalog
      basePath={config.basePath}
      apiBase={config.apiBase}
      reportCards={reportCards}
    />
  );
}

