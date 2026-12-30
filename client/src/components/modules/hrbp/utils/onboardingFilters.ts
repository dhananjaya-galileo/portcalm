import type { OnboardingCandidate } from "@/store/hrbp/hrbpStore";

/** Resolve subdivision code from API / legacy field names. */
export function getOnboardingSubdivisionCode(
  candidate: OnboardingCandidate,
): string | undefined {
  const raw =
    candidate.subDivisionCode ??
    (candidate as { subdivisionCode?: string | null }).subdivisionCode ??
    candidate.subDivision;
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed || undefined;
}

/** Build subdivision dropdown values; optionally scoped to selected division. */
export function buildSubdivisionFilterOptions(
  candidates: OnboardingCandidate[],
  divisionFilter: string,
): string[] {
  const pool =
    divisionFilter === "all"
      ? candidates
      : candidates.filter((c) => c.divisionCode === divisionFilter);

  const unique = Array.from(
    new Set(
      pool
        .map(getOnboardingSubdivisionCode)
        .filter((code): code is string => Boolean(code)),
    ),
  );

  return ["all", ...unique.sort()];
}
