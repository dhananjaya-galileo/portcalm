// app/(dashboard)/hrbp-head/dashboard/page.tsx
// import HrHeadDashboardView from "@/components/modules/hrbp-head/HrHeadDashboardView";

import { HrHeadDashboardView } from "@/components/modules/hrbp-head/HrHeadDashboardView";
import HrbpHeadPeriodStats from "@/components/modules/hrbp-head/HrbpHeadPeriodStats";

export default function Page() {
  return <HrHeadDashboardView statsSection={<HrbpHeadPeriodStats />} />;
}