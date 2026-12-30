export type CandidateSummaryRow = {
  status?: string | null;
  currentRole?: string | null;
  currentStepOrder?: number | null;
  commencementDate?: Date | string | null;
  offerAccepted?: boolean;
};

export type CandidateSummary = {
  total: number;
  byStatus: Record<string, number>;
  byCurrentRole: Record<string, number>;
  byCurrentStepOrder: Record<string, number>;
  // Counts restricted to forms still moving through the workflow
  // (PENDING / IN_PROGRESS) — rejected/cancelled forms keep their last
  // step and role, so the maps above over-count "who is it waiting on".
  activeCount: number;
  openByCurrentRole: Record<string, number>;
  openByCurrentStepOrder: Record<string, number>;
  urgentSlaCount: number;
  // Candidates whose most recent own (CANDIDATE role) action is APPROVED
  offerAcceptedCount: number;
};

// Statuses that mean the onboarding form is still in the workflow.
const ACTIVE_ONBOARDING_STATUSES = ["PENDING", "IN_PROGRESS"];

function isActiveOnboardingStatus(status?: string | null): boolean {
  return !!status && ACTIVE_ONBOARDING_STATUSES.includes(status);
}

// Mirrors the export "urgent" slaFilter (start date 0–3 days away) so
// summary counts and export filters never drift apart.
function isUrgentSla(commencementDate?: Date | string | null): boolean {
  if (!commencementDate) return false;
  const start = new Date(commencementDate);
  const today = new Date();
  const daysUntilStart = Math.ceil(
    (start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
  return daysUntilStart >= 0 && daysUntilStart <= 3;
}

export function computeCandidateSummary(
  rows: CandidateSummaryRow[],
): CandidateSummary {
  const byStatus: Record<string, number> = {};
  const byCurrentRole: Record<string, number> = {};
  const byCurrentStepOrder: Record<string, number> = {};
  const openByCurrentRole: Record<string, number> = {};
  const openByCurrentStepOrder: Record<string, number> = {};
  let activeCount = 0;
  let urgentSlaCount = 0;
  let offerAcceptedCount = 0;

  for (const row of rows) {
    const isOpen = isActiveOnboardingStatus(row.status);
    if (row.offerAccepted) {
      offerAcceptedCount += 1;
    }
    if (row.status) {
      byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    }
    if (row.currentRole) {
      byCurrentRole[row.currentRole] = (byCurrentRole[row.currentRole] ?? 0) + 1;
    }
    if (row.currentStepOrder !== undefined && row.currentStepOrder !== null) {
      const key = String(row.currentStepOrder);
      byCurrentStepOrder[key] = (byCurrentStepOrder[key] ?? 0) + 1;
    }
    if (isOpen) {
      activeCount += 1;
      if (row.currentRole) {
        openByCurrentRole[row.currentRole] = (openByCurrentRole[row.currentRole] ?? 0) + 1;
      }
      if (row.currentStepOrder !== undefined && row.currentStepOrder !== null) {
        const key = String(row.currentStepOrder);
        openByCurrentStepOrder[key] = (openByCurrentStepOrder[key] ?? 0) + 1;
      }
      if (isUrgentSla(row.commencementDate)) {
        urgentSlaCount += 1;
      }
    }
  }

  return {
    total: rows.length,
    byStatus,
    byCurrentRole,
    byCurrentStepOrder,
    activeCount,
    openByCurrentRole,
    openByCurrentStepOrder,
    urgentSlaCount,
    offerAcceptedCount,
  };
}
