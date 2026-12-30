import {
  getCountries,
  getCountryCallingCode,
  CountryCode,
} from "libphonenumber-js/max";
import { countries } from "countries-list";
import nationalities from 'i18n-nationality';
import 'i18n-nationality/langs/en'; // Import the English locale

export interface CountryData {
  code: string;
  name: string;
  phoneCode: string;
  flag: string;
}

// Overrides libphonenumber-js's default validation for countries where we
// require an exact national number length (e.g. Pakistan mobile numbers are
// always 10 digits after +92).
export const COUNTRY_PHONE_DIGIT_LENGTH: Record<string, number> = {
  PK: 10,
  NP: 10,
};

export interface NationalityOption {
  value: string;
  label: string;
  code: string;
  flag: string;
}

// Initialize with English locale
try {
  nationalities.registerLocale(require('i18n-nationality/langs/en.json'));
} catch (e) {
  console.warn('Could not load English locale for nationalities');
}

// Get flag emoji from country code
const getFlagEmoji = (countryCode: string): string => {
  if (!countryCode || countryCode.length !== 2) return "🏳️";

  const codePoints = Array.from(countryCode.toUpperCase()).map(
    (char) => 127397 + char.charCodeAt(0)
  );

  try {
    return String.fromCodePoint(...codePoints);
  } catch {
    return "🏳️";
  }
};

// Get all countries with phone codes
export const getCountriesWithPhoneCodes = (): CountryData[] => {
  const result: CountryData[] = [];

  // Get all country codes from libphonenumber
  const countryCodes = getCountries();

  countryCodes.forEach((code) => {
    const upperCode = code.toUpperCase();
    const countryInfo = countries[upperCode as keyof typeof countries];

    if (countryInfo) {
      try {
        const phoneCode = getCountryCallingCode(code as CountryCode);

        result.push({
          code: upperCode,
          name: countryInfo.name,
          phoneCode: `+${phoneCode}`,
          flag: getFlagEmoji(upperCode),
        });
      } catch (error) {
        // Skip countries without valid phone codes
      }
    }
  });

  return result.sort((a, b) => a.name.localeCompare(b.name));
};

// Get nationality options for dropdown with localized nationality names
export const getNationalityOptions = () => {
  return Object.entries(countries)
    .map(([code, country]) => ({
      value: country.name,
      label: `${country.name} ${getFlagEmoji(code)}`,
      code,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
};



  export const getNationality = (locale: string = 'en'): NationalityOption[] => {
  // Ensure locale is registered
  if (locale !== 'en') {
    try {
      nationalities.registerLocale(require(`i18n-nationality/langs/${locale}.json`));
    } catch (e) {
      console.warn(`Locale ${locale} not available, falling back to English`);
    }
  }

  const options = Object.entries(countries)
    .map(([code, country]) => {
      // Get nationality name using getName() method
      let nationalityName;
      try {
        // Use the correct API: nationalities.getName(countryCode, locale)
        nationalityName = nationalities.getName(code, locale);
      } catch (error) {
        // Fallback to country name if nationality not found
        nationalityName = country.name;
      }

      // Ensure we have a valid string for sorting
      const safeLabel = nationalityName || country.name || code || 'Unknown';
      
      return {
        value: code, // Using country code as value
        label: safeLabel,
        code,
        flag: getFlagEmoji(code),
      };
    })
    .filter(option => option.label && option.label.trim() !== '') // Remove empty labels
    .sort((a, b) => {
      // Safe sorting with fallbacks
      const labelA = a.label || '';
      const labelB = b.label || '';
      return labelA.localeCompare(labelB);
    });

  return options;
};

// Version that includes both nationality and country name
export const getNationalityOptionsWithCountryName = (locale: string = 'en'): NationalityOption[] => {
  if (locale !== 'en') {
    try {
      nationalities.registerLocale(require(`i18n-nationality/langs/${locale}.json`));
    } catch (e) {
      console.warn(`Locale ${locale} not available, falling back to English`);
    }
  }

  const options = Object.entries(countries)
    .map(([code, country]) => {
      let nationalityName;
      try {
        nationalityName = nationalities.getName(code, locale);
      } catch (error) {
        nationalityName = country.name;
      }

      // Ensure we have valid strings
      const safeNationality = nationalityName || '';
      const safeCountryName = country.name || code || 'Unknown';
      const label = safeNationality ? `${safeNationality} (${safeCountryName})` : safeCountryName;

      return {
        value: code,
        label,
        code,
        flag: getFlagEmoji(code),
      };
    })
    .filter(option => option.label && option.label.trim() !== '') // Remove empty labels
    .sort((a, b) => {
      // Safe sorting with fallbacks
      const labelA = a.label || '';
      const labelB = b.label || '';
      return labelA.localeCompare(labelB);
    });

  return options;
};



// In your countries utility file
