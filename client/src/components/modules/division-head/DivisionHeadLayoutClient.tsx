"use client";

import { DivisionHeadStatsProvider } from "./DivisionHeadStatsContext";

export function DivisionHeadLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DivisionHeadStatsProvider>
      {children}
    </DivisionHeadStatsProvider>
  );
}
