import { HrManagerDashboardView } from "@/components/modules/hrbp/views/HrManagerDashboardView";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";

export default function HrManagerDashboardPage() {
  return (
    <HrGuard allowedRoles={[Role.HR_MANAGER]}>
      <HrManagerDashboardView />
    </HrGuard>
  );
}
