"use client";

import { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { getNationalityOptions } from "@/utils/countries";
import {
  AddressParts,
  parseAddress,
  serializeAddress,
} from "@/utils/address";

interface StructuredAddressFieldsProps {
  value?: string | null;
  onChange: (nextSerializedValue: string) => void;
  disabled?: boolean;
  required?: boolean;
  showMissingHighlight?: boolean;
  hasError?: boolean;
  compact?: boolean;
  placeholders?: {
    houseApartment?: string;
    streetCity?: string;
  };
}

export default function StructuredAddressFields({
  value,
  onChange,
  disabled = false,
  required = true,
  showMissingHighlight = false,
  hasError = false,
  compact = false,
  placeholders,
}: StructuredAddressFieldsProps) {
  const countryOptions = useMemo(() => getNationalityOptions(), []);
  const parts = useMemo(() => parseAddress(value), [value]);

  const updatePart = (field: keyof AddressParts, nextVal: string) => {
    const nextParts: AddressParts = {
      ...parts,
      [field]: nextVal,
    };
    onChange(serializeAddress(nextParts, { trim: false }));
  };

  const fieldMissing = (field: keyof AddressParts) =>
    required && !disabled && showMissingHighlight && !parts[field].trim();

  const inputBase = (missing: boolean) => {
    const pad = compact ? "px-3 py-2 text-sm" : "px-4 py-3";
    if (disabled) {
      return `w-full ${pad} border border-gray-300 rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed focus:outline-none`;
    }
    if (missing || hasError) {
      return `w-full ${pad} border-2 border-red-500 rounded-lg bg-red-50/40 focus:outline-none focus:ring-2 focus:ring-red-400 transition`;
    }
    return `w-full ${pad} border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition`;
  };

  const hasCustomCountry =
    Boolean(parts.country.trim()) &&
    !countryOptions.some(
      (opt) => opt.value.toLowerCase() === parts.country.trim().toLowerCase(),
    );

  const matchedCountryValue =
    countryOptions.find(
      (opt) => opt.value.toLowerCase() === parts.country.trim().toLowerCase(),
    )?.value ?? parts.country;

  return (
    <div className={`grid grid-cols-1 md:grid-cols-3 ${compact ? "gap-3" : "gap-4"}`}>
      {/* 1. House / Apartment number and details */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-600">
          House / Apartment number and details {required && "*"}
        </label>
        <input
          type="text"
          value={parts.houseApartment}
          onChange={(e) => updatePart("houseApartment", e.target.value)}
          disabled={disabled}
          placeholder={placeholders?.houseApartment ?? "e.g. No. 1, Apt 4B"}
          className={inputBase(fieldMissing("houseApartment"))}
        />
      </div>

      {/* 2. Street / City */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-600">
          Street / City {required && "*"}
        </label>
        <input
          type="text"
          value={parts.streetCity}
          onChange={(e) => updatePart("streetCity", e.target.value)}
          disabled={disabled}
          placeholder={placeholders?.streetCity ?? "e.g. Vauxhall Street, Colombo 02"}
          className={inputBase(fieldMissing("streetCity"))}
        />
      </div>

      {/* 3. Country */}
      <div className="space-y-1">
        <label className="block text-xs font-medium text-gray-600">
          Country {required && "*"}
        </label>
        <div className="relative">
          <select
            value={matchedCountryValue}
            onChange={(e) => updatePart("country", e.target.value)}
            disabled={disabled}
            className={`${inputBase(fieldMissing("country"))} appearance-none pr-8`}
          >
            <option value="">Select Country</option>
            {hasCustomCountry && (
              <option value={parts.country}>{parts.country}</option>
            )}
            {countryOptions.map((option) => (
              <option key={option.code} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className={`absolute right-3 ${
              compact ? "top-2.5 h-4 w-4" : "top-3.5 h-5 w-5"
            } text-gray-400 pointer-events-none`}
          />
        </div>
      </div>
    </div>
  );
}
