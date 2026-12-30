import VisaTeamHeadDashboardPage from "@/components/modules/visa/visa-team-head/ui/VisaTeamHeadDashboardPage";

export default function SuperAdminVisaPage() {
  return (
    <VisaTeamHeadDashboardPage
      filter="total"
      variant="super-admin"
      basePath="/super-admin/visa"
    />
  );
}
