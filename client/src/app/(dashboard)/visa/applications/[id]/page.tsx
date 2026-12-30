import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Role } from "@/constants/roles";

/**
 * Application detail is shown under role-specific routes.
 * Redirect based on user role so each role stays in their own dashboard.
 */
export default async function ApplicationDetailRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const role = cookieStore.get("role")?.value as Role | undefined;

  if (role === Role.POEA_VISA_PROCESSOR) {
    redirect(`/visa/poea/${id}`);
  }
  if (role === Role.VISA_APPROVER) {
    redirect(`/visa/approver/total/${id}`);
  }
  if (role === Role.VISA_TEAM_HEAD) {
    redirect(`/visa/team-head/total/${id}`);
  }
  if (role === Role.VISA_TEAM) {
    redirect(`/visa/team/total/${id}`);
  }
  // Default: visa reviewer goes to reviewer
  redirect(`/visa/reviewer/total/${id}`);
}
