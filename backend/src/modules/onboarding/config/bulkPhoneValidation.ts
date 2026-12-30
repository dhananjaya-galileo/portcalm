import { normalizeLookupText } from "./bulkEmploymentFieldOptions";

export function validateBulkContactNumber(raw: string): {
  valid: boolean;
  error?: string;
  normalized?: string;
} {
  const trimmed = normalizeLookupText(raw);
  if (!trimmed) {
    return { valid: false, error: "Contact number is required" };
  }

  if (!/^[0-9+\-\s()]+$/.test(trimmed)) {
    return {
      valid: false,
      error:
        "Contact number can only contain numbers, +, -, spaces, and parentheses",
    };
  }

  const compact = trimmed.replace(/[\s\-()]/g, "");
  const normalized = compact.startsWith("+") ? compact : `+${compact}`;

  if (!normalized.startsWith("+")) {
    return {
      valid: false,
      error: "Contact number must include country code (e.g. +94771234567)",
    };
  }

  const digits = normalized.slice(1);
  if (digits.length < 7) {
    return {
      valid: false,
      error: "Contact number must be at least 7 digits including country code",
    };
  }
  if (digits.length > 20) {
    return {
      valid: false,
      error: "Contact number cannot exceed 20 digits",
    };
  }

  if (!/^\d+$/.test(digits)) {
    return { valid: false, error: "Invalid contact number format" };
  }

  return { valid: true, normalized };
}
