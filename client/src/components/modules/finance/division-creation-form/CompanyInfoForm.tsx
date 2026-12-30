"use client";

import { useState, useEffect, useMemo } from "react";
import { Building2, Check, AlertCircle, ChevronDown } from "lucide-react";
import { Listbox } from "@headlessui/react";
import { DivisionForm } from "@/types/division-create-form";
import { toast } from "sonner";
import { getCountriesWithPhoneCodes, CountryData, COUNTRY_PHONE_DIGIT_LENGTH } from "@/utils/countries";
import { parsePhoneNumberFromString, CountryCode } from "libphonenumber-js/max";

interface CompanyInfoFormProps {
  form: DivisionForm;
  setForm: React.Dispatch<React.SetStateAction<DivisionForm>>;
}

export default function CompanyInfoForm({
  form,
  setForm,
}: CompanyInfoFormProps) {
  const countriesWithCodes = getCountriesWithPhoneCodes();

  const [selectedCountry, setSelectedCountry] = useState<CountryData>(
    countriesWithCodes.find((c) => c.code === "LK") || countriesWithCodes[0]
  );
  const defaultCompanyCountry =
    countriesWithCodes.find((c) => c.code === "LK") || countriesWithCodes[0];
  const [selectedCompanyCountry, setSelectedCompanyCountry] =
    useState<CountryData>(defaultCompanyCountry);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [isPhoneValidated, setIsPhoneValidated] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [countrySearchTerm, setCountrySearchTerm] = useState("");

  const filteredCountries = countriesWithCodes.filter((country) => {
    const search = searchTerm.toLowerCase();

    return (
      country.name.toLowerCase().includes(search) ||
      country.phoneCode.includes(search) ||
      country.code.toLowerCase().includes(search)
    );
  });
  const filteredCompanyCountries = countriesWithCodes.filter((country) => {
    const search = countrySearchTerm.toLowerCase();
    return (
      country.name.toLowerCase().includes(search) ||
      country.code.toLowerCase().includes(search)
    );
  });

  const validatePhoneNumber = (value: string): string | true => {
    if (!value) return "Phone number is required";

    // Get country code from selected country
    const countryCode = selectedCountry?.code as CountryCode;

    if (!countryCode) {
      return "Please select a country first";
    }

    try {
      // Remove any spaces and special characters except digits and +
      const cleanedValue = value.replace(/[^\d+]/g, "");

      // If it doesn't start with +, add it
      const phoneWithPlus = cleanedValue.startsWith("+")
        ? cleanedValue
        : `+${cleanedValue}`;

      const phoneNumber = parsePhoneNumberFromString(
        phoneWithPlus,
        countryCode
      );

      const requiredDigits = COUNTRY_PHONE_DIGIT_LENGTH[countryCode];

      if (
        !phoneNumber ||
        !phoneNumber.isValid() ||
        (requiredDigits && phoneNumber.nationalNumber.length !== requiredDigits)
      ) {
        return "Please enter a valid phone number for the selected country";
      }

      return true; // Validation passed
    } catch (error) {
      console.error("Phone validation error:", error);
      return "Invalid phone number format";
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const getPhoneDigits = () => {
    if (!form.companyPhoneNumber) return "";

    for (const country of countriesWithCodes) {
      if (form.companyPhoneNumber.startsWith(country.phoneCode)) {
        return form.companyPhoneNumber.replace(country.phoneCode, "");
      }
    }

    return form.companyPhoneNumber.replace(/[^\d]/g, "");
  };

  const updatePhoneNumber = (rawDigits: string) => {
    let digitsOnly = rawDigits.replace(/[^\d]/g, "");
    const maxDigits = COUNTRY_PHONE_DIGIT_LENGTH[selectedCountry.code];
    if (maxDigits) {
      digitsOnly = digitsOnly.slice(0, maxDigits);
    }
    const fullPhoneNumber = `${selectedCountry.phoneCode}${digitsOnly}`;

    setForm((prev) => ({
      ...prev,
      companyPhoneNumber: fullPhoneNumber,
    }));

    // Validate phone number in real-time
    if (digitsOnly) {
      const validationResult = validatePhoneNumber(fullPhoneNumber);
      if (validationResult === true) {
        setPhoneError(null);
        setIsPhoneValidated(true);
      } else {
        setPhoneError(validationResult);
        setIsPhoneValidated(false);
      }
    } else {
      setPhoneError(null);
      setIsPhoneValidated(false);
    }
  };

  const handleCountryChange = (country: CountryData) => {
    const currentDigits = getPhoneDigits();
    const newPhoneNumber = `${country.phoneCode}${currentDigits}`;

    setSelectedCountry(country);
    setForm((prev) => ({
      ...prev,
      companyPhoneNumber: newPhoneNumber,
    }));

    // Re-validate with new country
    if (currentDigits) {
      const validationResult = validatePhoneNumber(newPhoneNumber);
      if (validationResult === true) {
        setPhoneError(null);
        setIsPhoneValidated(true);
      } else {
        setPhoneError(validationResult);
        setIsPhoneValidated(false);
      }
    }
  };

  // Validate phone number on component mount if phone number exists
  useEffect(() => {
    if (form.companyPhoneNumber) {
      const validationResult = validatePhoneNumber(form.companyPhoneNumber);
      if (validationResult === true) {
        setPhoneError(null);
        setIsPhoneValidated(true);
      } else {
        setPhoneError(validationResult);
        setIsPhoneValidated(false);
      }
    }
  }, []);

  // Find matching country based on phone number
  useEffect(() => {
    if (form.companyPhoneNumber) {
      for (const country of countriesWithCodes) {
        if (form.companyPhoneNumber.startsWith(country.phoneCode)) {
          setSelectedCountry(country);
          break;
        }
      }
    }
  }, [form.companyPhoneNumber]);

  // Sync company country from form when form has value (e.g. when editing or returning to step)
  useEffect(() => {
    if (form.companyCountryName?.trim()) {
      const found = countriesWithCodes.find(
        (c) =>
          c.name === form.companyCountryName ||
          c.name.toLowerCase() === form.companyCountryName?.toLowerCase()
      );
      if (found) setSelectedCompanyCountry(found);
    }
  }, [form.companyCountryName]);

  // Set default country name in form on mount so validation passes if user doesn't change it
  useEffect(() => {
    if (!form.companyCountryName?.trim()) {
      setForm((prev) => ({
        ...prev,
        companyCountryName: defaultCompanyCountry.name,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const validateAllFields = (): boolean => {
    const missingFields: string[] = [];

    if (!form.companyName.trim()) missingFields.push("Company Name");
    if (!form.companyRegistrationNumber.trim())
      missingFields.push("Registration Number");
    if (!form.companyOwnerName.trim()) missingFields.push("Owner Name");
    if (!form.companyPhoneNumber.trim()) missingFields.push("Phone Number");

    // Validate phone number specifically
    if (form.companyPhoneNumber.trim()) {
      const phoneValidation = validatePhoneNumber(form.companyPhoneNumber);
      if (phoneValidation !== true) {
        toast.error("Invalid Phone Number", {
          description: phoneValidation,
        });
        return false;
      }
    } else {
      missingFields.push("Phone Number");
    }

    if (!form.companyEmail.trim()) {
      missingFields.push("Email Address");
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.companyEmail)) {
      toast.error("Invalid Email", {
        description: "Please enter a valid email address",
      });
      return false;
    }
    if (!form.companyAddress.trim()) missingFields.push("Company Address");
    if (!form.companyProductCode.trim()) missingFields.push("Product Code");
    if (!form.companyCountryName?.trim()) missingFields.push("Country Name");

    if (missingFields.length > 0) {
      toast.error("Incomplete Company Information", {
        description:
          missingFields.length === 1
            ? `${missingFields[0]} is required`
            : `${missingFields.length} required fields are missing`,
      });
      return false;
    }

    return true;
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg">
            <Building2 className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Company Information
            </h2>
            <p className="text-gray-500 text-sm">
              Basic company details and registration
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Company Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="companyName"
            value={form.companyName}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg"
            placeholder="Enter company name"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Registration Number <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="companyRegistrationNumber"
            value={form.companyRegistrationNumber}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg"
            placeholder="Enter registration number"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Owner Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="companyOwnerName"
            value={form.companyOwnerName}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg"
            placeholder="Enter owner name"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Phone Number <span className="text-red-500">*</span>
          </label>

          <div className="relative">
            <div className="flex">
              <Listbox value={selectedCountry} onChange={handleCountryChange}>
                <div className="relative">
                  {/* Button */}
                  <Listbox.Button className="px-3 py-[10px] border border-gray-300 rounded-l-lg bg-gray-50 text-sm flex items-center gap-2">
                    <span>{selectedCountry.flag}</span>
                    <span>{selectedCountry.phoneCode}</span>
                  </Listbox.Button>

                  {/* Options MUST stay inside Listbox */}
                  <Listbox.Options className="absolute z-50 mt-1 max-h-64 w-64 overflow-hidden rounded-md bg-white shadow-lg border">
                    {/* Search */}
                    <div className="p-2 border-b">
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search country or code..."
                        className="w-full px-2 py-1 text-sm border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* List */}
                    <div className="max-h-52 overflow-auto">
                      {filteredCountries.map((country) => (
                        <Listbox.Option
                          key={country.code}
                          value={country}
                          className={({ active }) =>
                            `px-3 py-2 text-sm flex items-center gap-2 cursor-pointer ${
                              active ? "bg-gray-100" : ""
                            }`
                          }
                        >
                          {({ selected }) => (
                            <>
                              <span>{country.flag}</span>
                              <span className="flex-1">
                                {country.name} ({country.phoneCode})
                              </span>
                              {selected && (
                                <Check className="h-4 w-4 text-green-600" />
                              )}
                            </>
                          )}
                        </Listbox.Option>
                      ))}
                    </div>
                  </Listbox.Options>
                </div>
              </Listbox>

              <div className="relative flex-1">
                <input
                  type="tel"
                  inputMode="tel"
                  value={getPhoneDigits()}
                  onChange={(e) => updatePhoneNumber(e.target.value)}
                  className={`w-full px-3 py-2 border border-gray-300 rounded-r-lg ${
                    phoneError
                      ? "border-red-300"
                      : isPhoneValidated
                      ? "border-green-300"
                      : ""
                  }`}
                  placeholder="Enter phone number"
                />
                {isPhoneValidated && (
                  <Check className="absolute right-3 top-2.5 h-4 w-4 text-green-600" />
                )}
              </div>
            </div>

            {phoneError && (
              <div className="mt-1 flex items-center gap-1 text-sm text-red-600">
                <AlertCircle className="h-4 w-4" />
                <span>{phoneError}</span>
              </div>
            )}

            {isPhoneValidated && (
              <div className="mt-1 text-sm text-green-600">
                ✓ Valid phone number
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            type="email"
            name="companyEmail"
            value={form.companyEmail}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg"
            placeholder="Enter email address"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Product Code <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="companyProductCode"
            value={form.companyProductCode}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg"
            placeholder="Enter product code"
          />
        </div>

        <div className="md:col-span-2">
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Company Address <span className="text-red-500">*</span>
          </label>
          <textarea
            name="companyAddress"
            value={form.companyAddress}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg resize-none h-28"
            placeholder="Enter company address"
          />
        </div>

        <div className="md:col-span-2">
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Country Name <span className="text-red-500">*</span>
          </label>
          <Listbox
            value={selectedCompanyCountry}
            onChange={(country) => {
              setSelectedCompanyCountry(country);
              setForm((prev) => ({
                ...prev,
                companyCountryName: country.name,
              }));
            }}
          >
            <div className="relative">
              <Listbox.Button className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-left flex items-center justify-between">
                <span
                  className={
                    form.companyCountryName ? "text-gray-900" : "text-gray-500"
                  }
                >
                  {selectedCompanyCountry
                    ? `${selectedCompanyCountry.flag} ${selectedCompanyCountry.name}`
                    : "Select country"}
                </span>
                <ChevronDown className="h-4 w-4 text-gray-400" />
              </Listbox.Button>
              <Listbox.Options className="absolute z-50 mt-1 w-full max-h-56 overflow-auto rounded-md bg-white shadow-lg border">
                <div className="p-2 border-b sticky top-0 bg-white">
                  <input
                    type="text"
                    value={countrySearchTerm}
                    onChange={(e) => setCountrySearchTerm(e.target.value)}
                    placeholder="Search country..."
                    className="w-full px-2 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                {filteredCompanyCountries.map((country) => (
                  <Listbox.Option
                    key={country.code}
                    value={country}
                    className={({ active }) =>
                      `px-3 py-2 text-sm flex items-center gap-2 cursor-pointer ${
                        active ? "bg-gray-100" : ""
                      }`
                    }
                  >
                    {({ selected }) => (
                      <>
                        <span>{country.flag}</span>
                        <span className="flex-1">{country.name}</span>
                        {selected && (
                          <Check className="h-4 w-4 text-green-600" />
                        )}
                      </>
                    )}
                  </Listbox.Option>
                ))}
              </Listbox.Options>
            </div>
          </Listbox>
        </div>
      </div>

        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Signed Date
          </label>
          <input
            type="date"
            name="companySignedDate"
            value={form.companySignedDate}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Agreement Validity Period
          </label>
          <select
            name="companyAgreementValidityPeriod"
            value={form.companyAgreementValidityPeriod}
            onChange={handleChange}
            className="w-full px-3 py-2 border rounded-lg bg-white"
          >
            <option value="">Select validity period</option>
            <option value="1">1 Year</option>
            <option value="2">2 Years</option>
            <option value="3">3 Years</option>
            <option value="4">4 Years</option>
          </select>
        </div>

      <div className="text-xs text-gray-500 mt-5">
        All fields marked with * are mandatory
      </div>
    </div>
  );
}
