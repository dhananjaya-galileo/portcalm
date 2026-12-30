"use client";

import type { ReactNode } from "react";
import { ClientServiceBasePathProvider } from "@/components/modules/client-service/shared";
import HrbpScopeBanner from "./HrbpScopeBanner";

/**
 * HRBP / HRBP Head dashboard reports. The shared report views link within
 * `basePath` and call the HRBP report endpoints, which cover every division
 * (the caller's own sub-divisions stay the only ones they can act on).
 */
export default function HrbpReportsLayout({
  basePath,
  children,
}: {
  basePath: string;
  children: ReactNode;
}) {
  return (
    <ClientServiceBasePathProvider
      basePath={basePath}
      apiBase="/onboarding/hrbp-reports"
      settingsApiBase="/onboarding/hrbp-settings"
    >
      <HrbpScopeBanner />
      {children}
    </ClientServiceBasePathProvider>
  );
}
