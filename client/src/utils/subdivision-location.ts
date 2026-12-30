/** Normalize API/form location to a string array (supports legacy single string). */
export function normalizeSubdivisionLocations(
  location: string | string[] | undefined | null
): string[] {
  if (location == null) return [""];
  if (Array.isArray(location)) {
    return location.length > 0 ? [...location] : [""];
  }
  const trimmed = String(location).trim();
  return trimmed ? [trimmed] : [""];
}

/** Non-empty trimmed locations for API submission. */
export function getValidSubdivisionLocations(
  locations: string[] | undefined | null
): string[] {
  return (locations ?? [])
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** Location options for onboarding work-location dropdowns. */
export function getSubdivisionLocationOptions(
  location: string | string[] | undefined | null
): string[] {
  if (location == null) return [];
  const arr = Array.isArray(location) ? location : [location];
  return getValidSubdivisionLocations(arr);
}

/** Display label for tables and read-only views. */
export function formatSubdivisionLocations(
  location: string | string[] | undefined | null
): string {
  const parts = getValidSubdivisionLocations(
    Array.isArray(location) ? location : location ? [location] : []
  );
  return parts.length > 0 ? parts.join(", ") : "—";
}
