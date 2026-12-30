import { HrOpsDashboardView } from "@/components/modules/hrbp/views/HrOpsDashboardView";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";

export default function HrOpsDashboardPage() {
  return (
    <HrGuard allowedRoles={[Role.HR_OPS]}>
      <HrOpsDashboardView />
    </HrGuard>
  );
}
