import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js/max";
import { countries as countriesData } from "countries-list";

export interface CountryPhoneOption {
  code: string;
  name: string;
  dialCode: string;
}

let cachedOptions: CountryPhoneOption[] | null = null;

/** All countries with their ISO2 code and dial code (e.g. +94), sourced from libphonenumber-js/countries-list — same libraries the frontend country picker uses. */
export function getCountryPhoneOptions(): CountryPhoneOption[] {
  if (cachedOptions) return cachedOptions;

  const options: CountryPhoneOption[] = [];
  for (const code of getCountries()) {
    const info = countriesData[code as keyof typeof countriesData];
    if (!info) continue;
    try {
      options.push({
        code,
        name: info.name,
        dialCode: `+${getCountryCallingCode(code as CountryCode)}`,
      });
    } catch {
      continue;
    }
  }

  options.sort((a, b) => a.name.localeCompare(b.name));
  cachedOptions = options;
  return options;
}

export function getCountryNames(): string[] {
  return [...new Set(getCountryPhoneOptions().map((c) => c.name))];
}

export function formatCountryCodeOption(option: CountryPhoneOption): string {
  return `${option.name} (${option.dialCode})`;
}

export function getCountryCodeDropdownOptions(): string[] {
  return getCountryPhoneOptions().map(formatCountryCodeOption);
}

/** Extracts the leading dial code (e.g. "+94") from a dropdown value like "Sri Lanka (+94)". */
export function extractDialCode(raw: string): string | null {
  const match = raw.match(/\+\d+/);
  return match ? match[0] : null;
}

export function matchCountryCodeOption(raw: string): CountryPhoneOption | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const dialCode = extractDialCode(trimmed);
  const options = getCountryPhoneOptions();
  if (dialCode) {
    const byDialAndName = options.find(
      (o) =>
        o.dialCode === dialCode &&
        trimmed.toLowerCase().includes(o.name.toLowerCase()),
    );
    if (byDialAndName) return byDialAndName;
    const byDial = options.find((o) => o.dialCode === dialCode);
    if (byDial) return byDial;
  }
  const byName = options.find(
    (o) => o.name.toLowerCase() === trimmed.toLowerCase(),
  );
  return byName ?? null;
}

export function matchCountryName(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const names = getCountryNames();
  return names.find((n) => n.toLowerCase() === trimmed.toLowerCase()) ?? null;
}
