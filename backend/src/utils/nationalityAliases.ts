/**
 * Maps standard nationality adjective names (as returned by i18n-nationality)
 * to all known DB variants (country names incorrectly stored at prod level).
 * Used to build an IN query so filters match both correct and dirty data.
 */
const NATIONALITY_ALIASES: Record<string, string[]> = {
  Afghan: ["Afghan", "Afghanistan"],
  Albanian: ["Albanian", "Albania"],
  Algerian: ["Algerian", "Algeria"],
  American: ["American", "United States", "USA", "US"],
  Bangladeshi: ["Bangladeshi", "Bangladesh"],
  Burmese: ["Burmese", "Myanmar", "Burma"],
  Cambodian: ["Cambodian", "Cambodia"],
  Chinese: ["Chinese", "China"],
  Egyptian: ["Egyptian", "Egypt"],
  Ethiopian: ["Ethiopian", "Ethiopia"],
  Filipino: ["Filipino", "Philippines", "Philippine"],
  Ghanaian: ["Ghanaian", "Ghana"],
  Indian: ["Indian", "India"],
  Indonesian: ["Indonesian", "Indonesia"],
  Iranian: ["Iranian", "Iran"],
  Iraqi: ["Iraqi", "Iraq"],
  Japanese: ["Japanese", "Japan"],
  Jordanian: ["Jordanian", "Jordan"],
  Kenyan: ["Kenyan", "Kenya"],
  Korean: ["Korean", "South Korea", "Korea"],
  "South Korean": ["South Korean", "South Korea", "Korean", "Korea"],
  Laotian: ["Laotian", "Laos"],
  Lebanese: ["Lebanese", "Lebanon"],
  Malaysian: ["Malaysian", "Malaysia"],
  Maldivian: ["Maldivian", "Maldives"],
  Mongolian: ["Mongolian", "Mongolia"],
  Moroccan: ["Moroccan", "Morocco"],
  Nepali: ["Nepali", "Nepal", "Nepalese"],
  Nigerian: ["Nigerian", "Nigeria"],
  Pakistani: ["Pakistani", "Pakistan"],
  Singaporean: ["Singaporean", "Singapore"],
  "Sri Lankan": ["Sri Lankan", "Sri Lanka"],
  Sudanese: ["Sudanese", "Sudan"],
  Syrian: ["Syrian", "Syria"],
  Taiwanese: ["Taiwanese", "Taiwan"],
  Thai: ["Thai", "Thailand"],
  Turkish: ["Turkish", "Turkey", "Türkiye"],
  Ugandan: ["Ugandan", "Uganda"],
  Vietnamese: ["Vietnamese", "Vietnam", "Viet Nam"],
  Yemeni: ["Yemeni", "Yemen"],
  Zimbabwean: ["Zimbabwean", "Zimbabwe"],
};

/**
 * Returns all DB-level variants for a given nationality label.
 * Always includes the original value as a fallback.
 */
export function resolveNationalityVariants(nationality: string): string[] {
  return NATIONALITY_ALIASES[nationality] ?? [nationality];
}

/** Lower-cased DB variant → its standard label (first alias entry wins). */
const CANONICAL_BY_VARIANT = new Map<string, string>();
for (const [label, variants] of Object.entries(NATIONALITY_ALIASES)) {
  for (const v of variants) {
    const key = v.toLowerCase();
    if (!CANONICAL_BY_VARIANT.has(key)) CANONICAL_BY_VARIANT.set(key, label);
  }
}

/**
 * Standard label for a stored nationality ("India" → "Indian"), so filter
 * dropdowns list each nationality once. Unknown values are returned trimmed.
 */
export function canonicalNationality(value: string): string {
  const trimmed = value.trim();
  return CANONICAL_BY_VARIANT.get(trimmed.toLowerCase()) ?? trimmed;
}

/**
 * Optional nationality filter → the DB variants to match (case-insensitively),
 * or undefined when no filter is applied.
 */
export function nationalityFilterValues(nationality?: string): string[] | undefined {
  const value = nationality?.trim();
  if (!value || value === "all") return undefined;
  return resolveNationalityVariants(canonicalNationality(value));
}

/**
 * Whether a stored nationality is one of the filter's variants (from
 * nationalityFilterValues). No filter matches everything.
 */
export function matchesNationality(
  value: string | null | undefined,
  nationalities?: string[],
): boolean {
  if (!nationalities?.length) return true;
  const v = value?.trim().toLowerCase();
  return !!v && nationalities.some((n) => n.toLowerCase() === v);
}
