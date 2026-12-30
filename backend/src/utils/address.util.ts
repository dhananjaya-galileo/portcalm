export interface AddressParts {
  houseApartment: string;
  streetCity: string;
  country: string;
}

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
    // Plain text starting with "{"
  }
  return null;
}

export function isStructuredAddressJson(raw?: string | null): boolean {
  return tryParseAddressObject(raw) !== null;
}

export function parseAddress(raw?: string | null): AddressParts {
  if (!raw || !raw.trim()) {
    return { houseApartment: "", streetCity: "", country: "" };
  }
  const obj = tryParseAddressObject(raw);
  if (obj) {
    return {
      houseApartment: String(obj.houseApartment ?? obj.houseOrApartment ?? "").trim(),
      streetCity: String(obj.streetCity ?? obj.streetOrCity ?? "").trim(),
      country: String(obj.country ?? "").trim(),
    };
  }
  return {
    houseApartment: raw.trim(),
    streetCity: "",
    country: "",
  };
}

export function serializeAddress(parts: Partial<AddressParts>): string {
  const houseApartment = (parts.houseApartment ?? "").trim();
  const streetCity = (parts.streetCity ?? "").trim();
  const country = (parts.country ?? "").trim();

  if (!houseApartment && !streetCity && !country) {
    return "";
  }

  return JSON.stringify({ houseApartment, streetCity, country });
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
