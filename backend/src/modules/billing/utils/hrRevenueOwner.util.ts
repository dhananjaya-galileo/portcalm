import { Role } from "../../../config/roles";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

/**
 * The HR Revenue report belongs to the role picked on the flow's first step: only that
 * role (or Super Admin) may submit it.
 */
export function ensureHRRevenueOwner(
  steps: { label: string; allowedRoles: string[] }[],
  userRole: string,
) {
  const firstStep = steps[0];
  if (!firstStep) {
    throw new ErrorHandler("No approval flow configured for HR_REVENUE reports. Ask the super admin to set it up.", 400);
  }
  if (userRole === Role.SUPER_ADMIN || firstStep.allowedRoles.includes(userRole)) return;
  throw new ErrorHandler(`Only ${firstStep.label} can submit this report`, 403);
}
