import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";
import {
  COUNTRY_PHONE_DIGIT_LENGTH,
  getCountriesWithPhoneCodes,
  type CountryData,
} from "@/utils/countries";

const countriesWithPhoneCodes = getCountriesWithPhoneCodes();

export function getDefaultPhoneCountry(): CountryData {
  return (
    countriesWithPhoneCodes.find((c) => c.phoneCode === "+94") ??
    countriesWithPhoneCodes[0]
  );
}

/** Longest phone-code match first (e.g. +1 vs +12). */
export function detectCountryFromContactNumber(
  phone: string,
): CountryData | null {
  const trimmed = phone.trim();
  if (!trimmed) return null;

  const candidates = [trimmed, trimmed.startsWith("+") ? trimmed : `+${trimmed}`];
  const sorted = [...countriesWithPhoneCodes].sort(
    (a, b) => b.phoneCode.length - a.phoneCode.length,
  );

  for (const candidate of candidates) {
    for (const country of sorted) {
      if (candidate.startsWith(country.phoneCode)) {
        return country;
      }
    }
  }

  return null;
}

export function getNationalDigits(
  phone: string,
  country: CountryData,
): string {
  const trimmed = phone.trim();
  if (!trimmed) return "";

  const withPlus = trimmed.startsWith("+") ? trimmed : `+${trimmed}`;
  if (withPlus.startsWith(country.phoneCode)) {
    return withPlus.slice(country.phoneCode.length).replace(/\D/g, "");
  }

  return trimmed.replace(/\D/g, "");
}

export function buildFullContactNumber(
  country: CountryData,
  nationalDigits: string,
): string {
  let digitsOnly = nationalDigits.replace(/\D/g, "");
  const maxDigits = COUNTRY_PHONE_DIGIT_LENGTH[country.code];
  if (maxDigits) {
    digitsOnly = digitsOnly.slice(0, maxDigits);
  }
  return `${country.phoneCode}${digitsOnly}`;
}

export function validateContactNumber(
  phone: string,
  explicitCountry?: CountryData,
): { isValid: boolean; error?: string; normalized?: string } {
  const trimmed = phone.trim();
  if (!trimmed) {
    return { isValid: false, error: "Contact number is required" };
  }

  const country = explicitCountry ?? detectCountryFromContactNumber(trimmed);
  if (!country) {
    return {
      isValid: false,
      error: "Contact number must include a country code (e.g. +94)",
    };
  }

  const fullNumber = trimmed.startsWith(country.phoneCode)
    ? trimmed.startsWith("+")
      ? trimmed
      : `+${trimmed}`
    : buildFullContactNumber(country, trimmed);

  try {
    const parsed = parsePhoneNumberFromString(
      fullNumber,
      country.code as CountryCode,
    );

    if (!parsed || !parsed.isValid()) {
      return {
        isValid: false,
        error: `Please enter a valid ${country.name} phone number`,
      };
    }

    const enteredNationalDigits = fullNumber
      .slice(country.phoneCode.length)
      .replace(/\D/g, "");
    const requiredDigits = COUNTRY_PHONE_DIGIT_LENGTH[country.code];
    if (
      enteredNationalDigits.length !== parsed.nationalNumber.length ||
      (requiredDigits && enteredNationalDigits.length !== requiredDigits)
    ) {
      return {
        isValid: false,
        error: `Please enter a valid ${country.name} phone number`,
      };
    }

    return { isValid: true, normalized: parsed.number };
  } catch {
    return { isValid: false, error: "Invalid phone number format" };
  }
}
