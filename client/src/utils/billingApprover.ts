import type { BillingApprovalFlowStep, BillingApprovalRecord, BillingReport } from "@/api/super-admin";
import type { ApprovalSignatureData } from "@/app/(dashboard)/super-admin/billing-periods/billingExport";
import { formatDateShort } from "@/utils/date-format";

// Friendly designation labels for roles that act as billing approvers — mirrors
// displayName in backend/src/constants/roles.data.ts, used so the approval UI and the
// Excel/PDF sign-off blocks show "General Manager – HR" instead of the raw "GENERAL_HR_MANAGER" role code.
const APPROVER_ROLE_DISPLAY_NAMES: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  HR_DATA_ANALYST: "HR Data Analyst",
  VISA_TEAM_HEAD: "Visa Team Head",
  DIVISION_HEAD: "Division Head",
  DIVISION_ER: "Division ER",
  SENIOR_MANAGER_HR: "Senior Manager – HR",
  GENERAL_HR_MANAGER: "General Manager – HR",
  GM: "General Manager",
  PAYROLL_HEAD: "Payroll Head",
  ONBOARDING_HEAD: "Onboarding Head",
  PAYROLL_ANALYST: "Payroll Analyst",
  FINANCE_HEAD: "Finance Head",
  FINANCE_TEAM: "Finance Team",
};

export function approverDesignation(role?: string | null): string | undefined {
  if (!role) return undefined;
  return APPROVER_ROLE_DISPLAY_NAMES[role] ?? role;
}

// The step order a report is waiting on, or null when fully approved. Mirrors backend
// resolveCurrentStep: SUBMITTED with no currentStepOrder, or REJECTED, waits on the first step.
export function pendingStepOrder(
  report: Pick<BillingReport, "status" | "currentStepOrder">,
  flowSteps: BillingApprovalFlowStep[],
): number | null {
  if (report.status === "APPROVED") return null;
  if (report.status === "REJECTED" && flowSteps.length > 0) return flowSteps[0].order;
  if (report.status === "SUBMITTED" && report.currentStepOrder === null && flowSteps.length > 0)
    return flowSteps[0].order;
  return report.currentStepOrder;
}

// "Step label (Role, Role)" of the step a report is waiting on, or null if unknown
export function pendingStepDescription(
  report: Pick<BillingReport, "status" | "currentStepOrder">,
  flowSteps: BillingApprovalFlowStep[],
): string | null {
  const order = pendingStepOrder(report, flowSteps);
  const step = order === null ? undefined : flowSteps.find((s) => s.order === order);
  if (!step) return null;
  const roles = step.allowedRoles.map((r) => approverDesignation(r) ?? r).join(", ");
  return roles ? `${step.label} (${roles})` : step.label;
}

// Roles that approve steps on behalf of others — mirrors ROLE_APPROVAL_OVERRIDES in
// backend billing.service.ts (General HR Manager stands in for Senior Manager HR and GM).
const STAND_IN_ROLES = new Set(["GENERAL_HR_MANAGER"]);

// Sign-off heading for an approval: the step label, or the stand-in's own designation
// when a stand-in role approved it (optionally noting whose step it was).
export function approvalStepHeading(
  stepLabel: string,
  role?: string | null,
  { onBehalf = false }: { onBehalf?: boolean } = {},
): string {
  if (!role || !STAND_IN_ROLES.has(role)) return stepLabel;
  const designation = approverDesignation(role) ?? role;
  return onBehalf ? `${designation} (on behalf of ${stepLabel})` : designation;
}

// Sign-off block for the middle approvers (steps 2–3), decided by role rather than step
// order — flows can be reordered, and reports approved under an older order keep their
// original stepOrder values.
const CLIENT_APPROVED_ROLES = new Set(["DIVISION_HEAD", "DIVISION_ER"]);
const APPROVED_ROLES = new Set(["PAYROLL_HEAD", "VISA_TEAM_HEAD"]);

// Maps a report's approval history onto the Excel/PDF sign-off blocks (steps 1–4).
// Every invoice shows the Division Head under DIVISION APPROVED and the Payroll Head /
// Visa Team Head under REVIEWED, whichever order they approved in. Approvers with any
// other role (e.g. Super Admin) fall back to step 3 → DIVISION APPROVED, step 2 → REVIEWED.
export function buildApprovalSignatures(approvals: BillingApprovalRecord[]): ApprovalSignatureData {
  // Key by literal stepOrder (not array position) and keep only the latest approval per
  // step — a reject-then-rework cycle can produce more than one APPROVED record for the
  // same step, which would otherwise shift every later step's signature out of place.
  const approvedByStepOrder = new Map<number, BillingApprovalRecord>();
  for (const a of approvals) {
    if (a.action === "APPROVED") approvedByStepOrder.set(a.stepOrder, a);
  }
  const step1 = approvedByStepOrder.get(1);
  const step2 = approvedByStepOrder.get(2);
  const step3 = approvedByStepOrder.get(3);
  const step4 = approvedByStepOrder.get(4);
  const findByRole = (roles: Set<string>) =>
    [step2, step3].find((a) => !!a?.approverRole && roles.has(a.approverRole));
  const clientByRole = findByRole(CLIENT_APPROVED_ROLES);
  const approvedByRole = findByRole(APPROVED_ROLES);
  const clientApproved = clientByRole ?? (approvedByRole === step3 ? step2 : step3);
  const approved = approvedByRole ?? (clientApproved === step2 ? step3 : step2);

  return {
    preparedName: step1?.approverName ?? undefined,
    preparedDesignation: approverDesignation(step1?.approverRole),
    preparedSignature: step1?.signatureData ?? undefined,
    clientApprovedName: clientApproved?.approverName ?? undefined,
    clientApprovedDate: clientApproved ? formatDateShort(clientApproved.approvedAt) : undefined,
    clientApprovedSignature: clientApproved?.signatureData ?? undefined,
    approvedName: approved?.approverName ?? undefined,
    approvedDesignation: approverDesignation(approved?.approverRole),
    approvedSignature: approved?.signatureData ?? undefined,
    seniorMgrName: step4?.approverName ?? undefined,
    seniorMgrDesignation: approverDesignation(step4?.approverRole),
    seniorMgrSignature: step4?.signatureData ?? undefined,
  };
}
