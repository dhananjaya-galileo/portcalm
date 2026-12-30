"use client";

import { useEffect, useMemo, useState } from "react";
import { Listbox } from "@headlessui/react";
import { Check, ChevronDown } from "lucide-react";
import {
  buildFullContactNumber,
  detectCountryFromContactNumber,
  getDefaultPhoneCountry,
  getNationalDigits,
  validateContactNumber,
} from "@/lib/bulk-onboarding/phoneValidation";
import {
  getCountriesWithPhoneCodes,
  type CountryData,
} from "@/utils/countries";

interface Props {
  value: string;
  onChange: (fullNumber: string) => void;
  onValidationChange?: (error: string | null) => void;
  className?: string;
  error?: boolean;
  required?: boolean;
}

function getPlaceholder(countryCode: string): string {
  const examples: Record<string, string> = {
    US: "2015550123",
    GB: "7911123456",
    LK: "771234567",
    IN: "9876543210",
    AU: "412345678",
  };
  return examples[countryCode] || "Enter phone number";
}

export default function BulkContactNumberInput({
  value,
  onChange,
  onValidationChange,
  className = "",
  error = false,
  required = false,
}: Props) {
  const countriesWithPhoneCodes = useMemo(
    () => getCountriesWithPhoneCodes(),
    [],
  );

  const [selectedCountry, setSelectedCountry] = useState<CountryData>(() => {
    return detectCountryFromContactNumber(value) ?? getDefaultPhoneCountry();
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const detected = detectCountryFromContactNumber(value);
    if (detected) {
      setSelectedCountry(detected);
    }
  }, [value]);

  const nationalDigits = getNationalDigits(value, selectedCountry);

  const filteredCountries = countriesWithPhoneCodes.filter(
    (country) =>
      country.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      country.phoneCode.includes(searchTerm) ||
      country.code.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const applyNumber = (country: CountryData, digits: string) => {
    const fullNumber = buildFullContactNumber(country, digits);
    onChange(fullNumber);
    const result = validateContactNumber(fullNumber, country);
    const message = result.isValid ? null : result.error ?? "Invalid phone number";
    setLocalError(message);
    onValidationChange?.(message);
    if (result.isValid && result.normalized && result.normalized !== fullNumber) {
      onChange(result.normalized);
    }
  };

  const handleCountryChange = (country: CountryData) => {
    setSelectedCountry(country);
    applyNumber(country, nationalDigits);
  };

  const handleDigitsChange = (digits: string) => {
    applyNumber(selectedCountry, digits);
  };

  const showError = error || !!localError;

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <div className="w-32 shrink-0">
          <Listbox value={selectedCountry} onChange={handleCountryChange}>
            <div className="relative">
              <Listbox.Button
                className={`w-full px-3 py-2 text-sm border rounded-lg bg-white text-left flex items-center justify-between ${
                  showError ? "border-red-500 bg-red-50" : "border-gray-300"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span>{selectedCountry.flag}</span>
                  <span className="truncate">{selectedCountry.phoneCode}</span>
                </div>
                <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />
              </Listbox.Button>
              <Listbox.Options className="absolute z-50 mt-1 max-h-60 w-64 overflow-auto rounded-md bg-white py-1 shadow-lg border">
                <div className="p-2 border-b">
                  <input
                    type="text"
                    placeholder="Search country..."
                    className="w-full px-2 py-1 text-sm border rounded"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                {filteredCountries.map((country) => (
                  <Listbox.Option
                    key={country.code}
                    value={country}
                    className={({ active }) =>
                      `px-3 py-2 cursor-pointer flex items-center gap-2 ${
                        active ? "bg-blue-50" : ""
                      }`
                    }
                  >
                    {({ selected }) => (
                      <>
                        <span>{country.flag}</span>
                        <span className="flex-1 truncate">{country.name}</span>
                        <span className="text-gray-500">{country.phoneCode}</span>
                        {selected && (
                          <Check className="h-4 w-4 text-blue-600 shrink-0" />
                        )}
                      </>
                    )}
                  </Listbox.Option>
                ))}
              </Listbox.Options>
            </div>
          </Listbox>
        </div>
        <input
          type="tel"
          value={nationalDigits}
          onChange={(e) => handleDigitsChange(e.target.value)}
          className={`flex-1 min-w-0 px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            showError
              ? "border-red-500 bg-red-50 ring-2 ring-red-200"
              : className || "border-gray-300 bg-white"
          }`}
          placeholder={getPlaceholder(selectedCountry.code)}
          required={required}
        />
      </div>
      {localError && (
        <p className="text-xs text-red-600">{localError}</p>
      )}
    </div>
  );
}
