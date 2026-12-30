export interface AddressParts {
  houseApartment: string;
  streetCity: string;
  country: string;
}

export const EMPTY_ADDRESS_PARTS: AddressParts = {
  houseApartment: "",
  streetCity: "",
  country: "",
};

export const ADDRESS_SUBFIELD_LABELS: Record<keyof AddressParts, string> = {
  houseApartment: "House / Apartment number and details",
  streetCity: "Street / City",
  country: "Country",
};

const ADDRESS_KEYS = [
  "houseApartment",
  "streetCity",
  "country",
  "houseOrApartment",
  "streetOrCity",
] as const;

function tryParseAddressObject(raw?: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      ADDRESS_KEYS.some((k) => k in parsed)
    ) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Plain text that happens to start with "{"
  }
  return null;
}

export function isStructuredAddressJson(raw?: string | null): boolean {
  return tryParseAddressObject(raw) !== null;
}

export function parseAddress(raw?: string | null): AddressParts {
  if (!raw || !raw.trim()) {
    return { ...EMPTY_ADDRESS_PARTS };
  }
  const obj = tryParseAddressObject(raw);
  if (obj) {
    return {
      houseApartment: String(obj.houseApartment ?? obj.houseOrApartment ?? ""),
      streetCity: String(obj.streetCity ?? obj.streetOrCity ?? ""),
      country: String(obj.country ?? ""),
    };
  }
  // Legacy plain-text address fallback
  return {
    houseApartment: raw.trim(),
    streetCity: "",
    country: "",
  };
}

export function serializeAddress(
  parts: Partial<AddressParts>,
  options: { trim?: boolean } = {},
): string {
  const shouldTrim = options.trim !== false;
  const houseApartment = shouldTrim
    ? (parts.houseApartment ?? "").trim()
    : (parts.houseApartment ?? "");
  const streetCity = shouldTrim
    ? (parts.streetCity ?? "").trim()
    : (parts.streetCity ?? "");
  const country = shouldTrim
    ? (parts.country ?? "").trim()
    : (parts.country ?? "");

  if (!houseApartment.trim() && !streetCity.trim() && !country.trim()) {
    return "";
  }

  return JSON.stringify({ houseApartment, streetCity, country });
}

export function normalizeAddressValue(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  if (isStructuredAddressJson(raw)) {
    return serializeAddress(parseAddress(raw), { trim: true });
  }
  return raw.trim();
}

export function formatAddress(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  if (isStructuredAddressJson(raw)) {
    const parts = parseAddress(raw);
    return [parts.houseApartment, parts.streetCity, parts.country]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(", ");
  }
  return raw.trim();
}

export function getMissingAddressSubFields(
  raw?: string | null,
): Array<keyof AddressParts> {
  if (!raw || !raw.trim()) {
    return ["houseApartment", "streetCity", "country"];
  }
  const parts = parseAddress(raw);
  const missing: Array<keyof AddressParts> = [];
  if (!parts.houseApartment.trim()) missing.push("houseApartment");
  if (!parts.streetCity.trim()) missing.push("streetCity");
  if (!parts.country.trim()) missing.push("country");
  return missing;
}

export function isAddressComplete(raw?: string | null): boolean {
  return getMissingAddressSubFields(raw).length === 0;
}
