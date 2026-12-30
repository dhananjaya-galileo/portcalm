"use client";

import { Role } from "@/constants/roles";
import { REPORT_CARDS, type ReportKey } from "@/components/modules/hrbp/reports/reportCatalog";

export type ReportsRouteKey =
  | "hrbp"
  | "hrbp-head"
  | "executive"
  | "super-admin"
  | "hr-data-analyst";

const ALL_REPORT_KEYS = REPORT_CARDS.map((card) => card.key);

type ReportsRoleConfig = {
  routeKey: ReportsRouteKey;
  basePath: string;
  apiBase: "/onboarding/hrbp" | "/onboarding/hrbp-head";
  allowedRoles: Role[];
  visibleReportKeys: ReportKey[];
};

const ROLE_CONFIG: Record<ReportsRouteKey, ReportsRoleConfig> = {
  hrbp: {
    routeKey: "hrbp",
    basePath: "/hrbp/reports",
    apiBase: "/onboarding/hrbp",
    allowedRoles: [Role.HRBP],
    visibleReportKeys: ALL_REPORT_KEYS,
  },
  "hrbp-head": {
    routeKey: "hrbp-head",
    basePath: "/hrbp-head/reports",
    apiBase: "/onboarding/hrbp-head",
    allowedRoles: [Role.HRBP_HEAD],
    visibleReportKeys: ALL_REPORT_KEYS,
  },
  executive: {
    routeKey: "executive",
    basePath: "/executive/reports",
    apiBase: "/onboarding/hrbp",
    allowedRoles: [Role.GM, Role.CEO, Role.SENIOR_MANAGER_HR, Role.COO],
    visibleReportKeys: ALL_REPORT_KEYS,
  },
  "super-admin": {
    routeKey: "super-admin",
    basePath: "/super-admin/reports",
    apiBase: "/onboarding/hrbp",
    allowedRoles: [Role.SUPER_ADMIN],
    visibleReportKeys: ALL_REPORT_KEYS,
  },
  // Same catalog and organisation-wide scope as Super Admin.
  "hr-data-analyst": {
    routeKey: "hr-data-analyst",
    basePath: "/hr-data-analyst/reports",
    apiBase: "/onboarding/hrbp",
    allowedRoles: [Role.HR_DATA_ANALYST],
    visibleReportKeys: ALL_REPORT_KEYS,
  },
};

export function getReportsRoleConfig(routeKey: ReportsRouteKey) {
  return ROLE_CONFIG[routeKey];
}

export function getVisibleReportCards(routeKey: ReportsRouteKey) {
  const config = getReportsRoleConfig(routeKey);
  const visibleSet = new Set(config.visibleReportKeys);
  return REPORT_CARDS.filter((card) => visibleSet.has(card.key));
}

