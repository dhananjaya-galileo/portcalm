"use client";

import React, { useState, useMemo, useEffect } from "react";
import toast from "react-hot-toast";
import { X, User, Mail, Phone, Shield, Loader2, Check, AlertCircle, ChevronDown, Search } from "lucide-react";
import { getCountriesWithPhoneCodes, COUNTRY_PHONE_DIGIT_LENGTH } from "@/utils/countries";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Listbox } from "@headlessui/react";
import { parsePhoneNumberFromString, CountryCode } from "libphonenumber-js/max";

type Props = {
  roles: { id: string; name: string; displayName?: string }[];
  loadingRoles: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    email: string;
    role: string;
    phone: string;
    tags: string[];
  }) => void;
};

export default function AddEmployeeModal({
  roles,
  loadingRoles,
  onClose,
  onSubmit,
}: Props) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "",
    phoneNumber: "",
  });
  const [isTestAccount, setIsTestAccount] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [isPhoneValidated, setIsPhoneValidated] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  
  const countryOptions = useMemo(() => getCountriesWithPhoneCodes(), []);

  // Get initial country from phone number or default to +94
  const getInitialCountry = () => {
    if (form.phoneNumber) {
      for (const country of countryOptions) {
        if (form.phoneNumber.startsWith(country.phoneCode)) {
          return country;
        }
      }
    }
    return (
      countryOptions.find((c) => c.phoneCode === "+94") ||
      countryOptions[0]
    );
  };

  const [selectedCountry, setSelectedCountry] = useState(getInitialCountry());

  // Get phone digits from full phone number
  const getPhoneDigits = () => {
    if (!form.phoneNumber) return "";

    if (selectedCountry && form.phoneNumber.startsWith(selectedCountry.phoneCode)) {
      return form.phoneNumber.replace(selectedCountry.phoneCode, "");
    }

    // Try to find matching country code
    for (const country of countryOptions) {
      if (form.phoneNumber.startsWith(country.phoneCode)) {
        return form.phoneNumber.replace(country.phoneCode, "");
      }
    }

    return form.phoneNumber;
  };

  // Update phone number when country changes or digits change
  const updatePhoneNumber = (digits: string) => {
    let digitsOnly = digits.replace(/[^\d]/g, "");
    const maxDigits = COUNTRY_PHONE_DIGIT_LENGTH[selectedCountry.code];
    if (maxDigits) {
      digitsOnly = digitsOnly.slice(0, maxDigits);
    }
    const fullPhoneNumber = `${selectedCountry.phoneCode}${digitsOnly}`;

    setForm((prev) => ({ ...prev, phoneNumber: fullPhoneNumber }));
    validatePhoneNumber(fullPhoneNumber);
  };

  // Validate phone number
  const validatePhoneNumber = (phone: string) => {
    if (!phone) {
      setPhoneError(null);
      setIsPhoneValidated(false);
      return;
    }

    try {
      const phoneNumber = parsePhoneNumberFromString(
        phone,
        selectedCountry.code as CountryCode
      );

      const requiredDigits = COUNTRY_PHONE_DIGIT_LENGTH[selectedCountry.code];

      if (
        !phoneNumber ||
        !phoneNumber.isValid() ||
        (requiredDigits && phoneNumber.nationalNumber.length !== requiredDigits)
      ) {
        setPhoneError(
          `Please enter a valid ${selectedCountry.name} phone number`
        );
        setIsPhoneValidated(false);
      } else {
        setPhoneError(null);
        setIsPhoneValidated(true);
      }
    } catch (error) {
      console.error("Phone validation error:", error);
      setPhoneError("Invalid phone number format");
      setIsPhoneValidated(false);
    }
  };

  // Handle country change
  const handleCountryChange = (
    country: (typeof countryOptions)[0]
  ) => {
    setSelectedCountry(country);
    setSearchTerm(""); // Clear search when country is selected

    // Update phone number with new country code
    const currentDigits = getPhoneDigits();
    const newPhoneNumber = `${country.phoneCode}${currentDigits}`;

    setForm((prev) => ({ ...prev, phoneNumber: newPhoneNumber }));
    validatePhoneNumber(newPhoneNumber);
  };

  // Validate phone number when component mounts or phone number changes
  useEffect(() => {
    if (form.phoneNumber) {
      validatePhoneNumber(form.phoneNumber);
    }
  }, [form.phoneNumber]);

  // Filter countries based on search
  const filteredCountries = countryOptions.filter(
    (country) =>
      country.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      country.phoneCode.includes(searchTerm) ||
      country.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Get placeholder based on selected country
  const getPlaceholder = (countryCode: string | undefined): string => {
    if (!countryCode) return "Phone number";

    const examples: Record<string, string> = {
      US: "2015550123",
      GB: "7911123456",
      LK: "771234567",
      IN: "9876543210",
      AU: "412345678",
    };

    return examples[countryCode] || "Enter phone number";
  };

  const handleChange = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    if (!form.name || !form.email || !form.role || !form.phoneNumber) {
      toast.error("Please fill all required fields");
      setSubmitting(false);
      return;
    }

    if (phoneError || !isPhoneValidated) {
      toast.error("Please enter a valid phone number");
      setSubmitting(false);
      return;
    }

    try {
      await onSubmit({
        name: form.name,
        email: form.email,
        role: form.role,
        phone: form.phoneNumber,
        tags: isTestAccount ? ["TEST"] : [],
      });
      setSubmitting(false);
    } catch (error) {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md transform transition-all animate-slideUp">
          {/* Header */}
          <div className="p-6 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-800">
                Add New Employee
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Fill in the details below to add a new team member
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              aria-label="Close"
            >
              <X size={20} className="text-gray-500" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {/* Name Field */}
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <User size={16} />
                Full Name *
              </label>
              <div className="relative">
                <input
                  value={form.name}
                  onChange={(e) => handleChange("name", e.target.value)}
                  className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none"
                  placeholder="John Doe"
                />
                <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                  <User size={18} className="text-gray-400" />
                </div>
              </div>
            </div>

            {/* Email Field */}
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <Mail size={16} />
                Email Address *
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none"
                  placeholder="john.doe@company.com"
                />
                <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                  <Mail size={18} className="text-gray-400" />
                </div>
              </div>
            </div>

            {/* Phone Field with Country Code Dropdown */}
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <Phone size={16} />
                Phone Number *
              </label>

              <div className="flex gap-2">
                {/* Country Selector with improved dropdown */}
                <div className="relative">
                  <Listbox value={selectedCountry} onChange={handleCountryChange}>
                    {({ open }) => (
                      <>
                        <Listbox.Button className="w-[120px] px-3 py-3 border border-gray-300 rounded-xl bg-white text-left flex items-center justify-between hover:border-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none">
                          <div className="flex items-center gap-2">
                            <span className="text-lg">{selectedCountry.flag}</span>
                            <span className="text-sm font-medium">{selectedCountry.phoneCode}</span>
                          </div>
                          <ChevronDown 
                            size={16} 
                            className={`text-gray-400 transition-transform duration-200 ${
                              open ? "transform rotate-180" : ""
                            }`} 
                          />
                        </Listbox.Button>

                        <Listbox.Options className="absolute z-50 mt-1 w-[320px] max-h-80 overflow-auto rounded-xl bg-white py-2 shadow-xl border border-gray-200 focus:outline-none">
                          {/* Search header */}
                          {/* <div className="sticky top-0 bg-white px-3 pb-2 border-b border-gray-100">
                            <div className="relative">
                              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
                              <input
                                type="text"
                                placeholder="Search country..."
                                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                              />
                            </div>
                          </div> */}

                          {/* Country list */}
                          <div className="py-1">
                            {filteredCountries.length === 0 ? (
                              <div className="px-3 py-2 text-sm text-gray-500 text-center">
                                No countries found
                              </div>
                            ) : (
                              filteredCountries.map((country) => (
                                <Listbox.Option
                                  key={country.code}
                                  value={country}
                                  className={({ active, selected }) =>
                                    `px-3 py-2.5 cursor-pointer flex items-center gap-3 ${
                                      active ? "bg-blue-50" : ""
                                    } ${
                                      selected ? "bg-blue-50/50" : ""
                                    } transition-colors duration-150`
                                  }
                                >
                                  {({ selected }) => (
                                    <>
                                      <span className="text-xl">{country.flag}</span>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between">
                                          <span className="text-sm font-medium text-gray-900 truncate">
                                            {country.name}
                                          </span>
                                          <span className="text-sm text-gray-500 ml-2">
                                            {country.phoneCode}
                                          </span>
                                        </div>
                                        <span className="text-xs text-gray-400">
                                          {country.code}
                                        </span>
                                      </div>
                                      {selected && (
                                        <Check className="h-4 w-4 text-blue-600 flex-shrink-0" />
                                      )}
                                    </>
                                  )}
                                </Listbox.Option>
                              ))
                            )}
                          </div>

                          {/* Footer with count */}
                          <div className="sticky bottom-0 bg-gray-50 px-3 py-2 border-t border-gray-100 text-xs text-gray-500">
                            {filteredCountries.length} countries
                          </div>
                        </Listbox.Options>
                      </>
                    )}
                  </Listbox>
                </div>

                {/* Phone Number Input */}
                <div className="flex-1">
                  <div className="relative">
                    <input
                      type="tel"
                      inputMode="tel"
                      value={getPhoneDigits()}
                      onChange={(e) => updatePhoneNumber(e.target.value)}
                      className={`w-full px-4 py-3 pl-10 border rounded-xl focus:ring-2 focus:border-blue-500 transition-all outline-none ${
                        phoneError
                          ? "border-red-300 focus:ring-red-500"
                          : isPhoneValidated && getPhoneDigits()
                            ? "border-green-300 focus:ring-green-500"
                            : "border-gray-300 focus:ring-blue-500"
                      }`}
                      placeholder={getPlaceholder(selectedCountry?.code)}
                    />
                    <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                      <Phone size={18} className="text-gray-400" />
                    </div>

                    {/* Validation Icons */}
                    {isPhoneValidated && getPhoneDigits() && (
                      <Check className="absolute right-3 top-3.5 h-5 w-5 text-green-600" />
                    )}
                    {phoneError && getPhoneDigits() && (
                      <AlertCircle className="absolute right-3 top-3.5 h-5 w-5 text-red-600" />
                    )}
                  </div>

                  {/* Error Message */}
                  {phoneError && (
                    <p className="mt-1 text-sm text-red-600 flex items-center gap-1">
                      <AlertCircle className="h-4 w-4" />
                      {phoneError}
                    </p>
                  )}

                  {/* Valid Phone Message */}
                  {isPhoneValidated && getPhoneDigits() && (
                    <p className="mt-1 text-sm text-green-600 flex items-center gap-1">
                      <Check className="h-4 w-4" />
                      Valid phone number
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Role Field */}
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <Shield size={16} />
                Role *
              </label>
              <div className="relative">
                <select
                  value={form.role}
                  onChange={(e) => handleChange("role", e.target.value)}
                  className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none appearance-none bg-white"
                  disabled={loadingRoles}
                >
                  <option value="" className="text-gray-400">
                    {loadingRoles ? "Loading roles..." : "Select a role"}
                  </option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.name} className="py-2">
                      {role.displayName}
                    </option>
                  ))}
                </select>
                <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                  <Shield size={18} className="text-gray-400" />
                </div>
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                  <ChevronDown size={18} className="text-gray-400" />
                </div>
              </div>
            </div>

            {/* Tags */}
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isTestAccount}
                onChange={(e) => setIsTestAccount(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              Mark as Test Account
            </label>

            {/* Footer */}
            <div className="flex justify-end gap-3 pt-6 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium"
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all font-medium shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Invite Employee"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}