export const GRADE_OPTIONS = [
  "Associate",
  "Executive",
  "Officer",
  "Lead Administration",
  "Administrative Specialist",
] as const;

export const EMPLOYMENT_TYPE_OPTIONS = ["CONTRACT"] as const;

export type GradeOption = (typeof GRADE_OPTIONS)[number];

/** Normalize Excel / form text for lookup comparisons. */
export function normalizeLookupText(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchGrade(raw: string): string | null {
  const normalized = normalizeLookupText(raw);
  if (!normalized) return null;
  const exact = GRADE_OPTIONS.find(
    (g) => g.toLowerCase() === normalized.toLowerCase(),
  );
  return exact ?? null;
}

export function matchEmploymentType(raw: string): string | null {
  const normalized = normalizeLookupText(raw).toUpperCase().replace(/\s+/g, "_");
  if (normalized === "CONTRACT") return "CONTRACT";
  return null;
}

export function matchWorkLocation(
  raw: string,
  allowed: string[],
): string | null {
  const normalized = normalizeLookupText(raw);
  if (!normalized) return null;
  if (allowed.length === 0) return normalized;
  const exact = allowed.find(
    (loc) => loc.toLowerCase() === normalized.toLowerCase(),
  );
  return exact ?? null;
}
