// Country matching for embassies (PP-1373). The Departure Country list in the client says
// "Turkey" while the old hard-coded table used the key "Turky"; both spellings are treated
// as the same country so neither the dropdown nor the old fallback misses it.
const COUNTRY_ALIASES: Record<string, string> = { turky: "turkey" };

export function normalizeCountry(country: string | null | undefined): string {
  const key = (country ?? "").trim().toLowerCase();
  return COUNTRY_ALIASES[key] ?? key;
}

export function sameCountry(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const x = normalizeCountry(a);
  return x !== "" && x === normalizeCountry(b);
}

/** Spellings to search for when listing the embassies of a country. */
export function countryVariants(country: string): string[] {
  const clean = country.trim();
  const norm = normalizeCountry(clean);
  const variants = new Set<string>([clean, norm]);
  for (const [alias, canonical] of Object.entries(COUNTRY_ALIASES)) {
    if (canonical === norm) variants.add(alias);
  }
  return [...variants];
}

export interface SelectableEmbassy {
  country: string;
  isActive: boolean;
}

/** Why an embassy cannot be saved on an application, or null when it can. */
export function getEmbassySelectionError(
  embassy: SelectableEmbassy | null | undefined,
  departureCountry: string | null | undefined,
): string | null {
  if (!embassy) return "The selected embassy does not exist.";
  if (!embassy.isActive) return "The selected embassy is no longer active. Please choose another.";
  if (!sameCountry(embassy.country, departureCountry)) {
    return "The selected embassy does not belong to the Departure Country.";
  }
  return null;
}

/** First line printed when a country has no embassy and no old address. */
export const DEFAULT_EMBASSY_LINE_1 = "Embassy of Sri Lanka";

export interface EmbassyAddress {
  addressLine1: string;
  addressLine2: string;
}

/**
 * Address lines for the DIE Request Letter. The embassy chosen on the application wins when
 * it still belongs to the person's Departure Country. Otherwise (nothing chosen, an old
 * application, or the country was changed afterwards) the original hard-coded address for
 * the country is used, so existing applications print exactly as before. A country with no
 * embassy and no old address gets a default (the Embassy of Sri Lanka and the country name)
 * instead of a blank address.
 */
export function resolveEmbassyAddress(
  selected: { country?: string | null; addressLine1: string; addressLine2?: string | null } | null | undefined,
  departureCountry: string | null | undefined,
  fallbackTable: Record<string, { addressLine1: string; addressLine2?: string }>,
): EmbassyAddress {
  if (selected && (!selected.country || sameCountry(selected.country, departureCountry))) {
    return { addressLine1: selected.addressLine1, addressLine2: selected.addressLine2 ?? "" };
  }
  const key = Object.keys(fallbackTable).find((k) => sameCountry(k, departureCountry));
  const entry = key ? fallbackTable[key] : undefined;
  if (entry) return { addressLine1: entry.addressLine1, addressLine2: entry.addressLine2 ?? "" };
  const country = (departureCountry ?? "").trim();
  return { addressLine1: DEFAULT_EMBASSY_LINE_1, addressLine2: country };
}
