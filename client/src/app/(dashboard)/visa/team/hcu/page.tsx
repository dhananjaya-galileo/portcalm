import HcuPage from "@/components/modules/visa/shared/pages/HcuPage";

/**
 * Visa Team HCU page – Health Check Unit booking and status.
 * Separate route from team-head so visa team sees "Visa Team" context, not "Visa Team Head".
 */
export default function VisaTeamHcuPage() {
  return <HcuPage />;
}
