import { redirect } from "next/navigation";
import VisaApproverDashboardPage from "@/components/modules/visa/visa-approver/VisaApproverDashboardPage";
import VisaApproverTotal from "@/components/modules/visa/visa-approver/pages/VisaApproverTotal";
import VisaApproverPending from "@/components/modules/visa/visa-approver/pages/VisaApproverPending";
import VisaApproverApproved from "@/components/modules/visa/visa-approver/pages/VisaApproverApproved";
import VisaApproverReverted from "@/components/modules/visa/visa-approver/pages/VisaApproverReverted";

type FilterType = "total" | "pending" | "approved" | "reverted";

export default async function ApproverFilterPage({
  params,
}: {
  params: Promise<{ filter: string }>;
}) {
  const { filter } = await params;
  const normalized = filter.toLowerCase().trim() as FilterType;

  const allowed: FilterType[] = ["total", "pending", "approved", "reverted"];
  if (!allowed.includes(normalized)) {
    redirect("/404");
  }

  const Content =
    normalized === "total"
      ? VisaApproverTotal
      : normalized === "pending"
      ? VisaApproverPending
      : normalized === "approved"
      ? VisaApproverApproved
      : VisaApproverReverted;

  return (
    <VisaApproverDashboardPage filter={normalized}>
      <Content />
    </VisaApproverDashboardPage>
  );
}
