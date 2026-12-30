export const TERMINAL_ONBOARDING_STATUSES = new Set([
  "CANCELLED",
  "APPROVED",
  "REJECTED",
]);

export const CANCELLED_ONBOARDING_MESSAGE =
  "This onboarding application has been cancelled or withdrawn and cannot be processed further.";

export function isTerminalOnboardingStatus(
  status?: string | null,
): boolean {
  if (!status) return false;
  return TERMINAL_ONBOARDING_STATUSES.has(status.toUpperCase());
}

export function canShowOnboardingProceedActions(
  status?: string | null,
): boolean {
  return !isTerminalOnboardingStatus(status);
}
