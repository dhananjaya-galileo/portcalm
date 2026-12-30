"use client";

import {
  UseFormRegister,
  FieldErrors,
  Controller,
  Control,
  UseFormWatch,
  UseFormSetValue,
} from "react-hook-form";
import {
  Check,
  AlertCircle,
  Calendar,
  ChevronDown,
  Globe,
  Upload,
  X,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { parseLocalDate } from "@/utils/date-format";
import type { Candidate } from "@/types/candidate";
import {
  getCountriesWithPhoneCodes,
  getNationalityOptions,
  COUNTRY_PHONE_DIGIT_LENGTH,
} from "@/utils/countries";
import { Listbox } from "@headlessui/react";
import { parsePhoneNumberFromString, CountryCode } from "libphonenumber-js/max";
import DatePicker from "react-datepicker";
import { validateDateOfBirth } from "@/components/modules/canididate-onboarding/validations/required-fields";
import StructuredAddressFields from "@/components/common/StructuredAddressFields";
import {
  ADDRESS_SUBFIELD_LABELS,
  getMissingAddressSubFields,
  isStructuredAddressJson,
} from "@/utils/address";

interface PersonalInfoStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors<Candidate>;
  control: Control<any>;
  watch: UseFormWatch<any>;
  setValue: UseFormSetValue<any>;
  candidate?: Candidate | null;
}

export default function PersonalInfoEdit({
  register,
  errors,
  control,
  watch,
  setValue,
  candidate,
}: PersonalInfoStepProps) {
  // Get nationality options
  const nationalityOptions = getNationalityOptions();
  const countriesWithPhoneCodes = getCountriesWithPhoneCodes();
  const provinceOptions = [
    "Central Province (Kandy)",
    "Central Province (Matale)",
    "Central Province (Nuwara Eliya)",
    "Eastern Province (Ampara)",
    "Eastern Province (Batticaloa)",
    "Eastern Province (Trincomalee)",
    "North Central Province (Anuradhapura)",
    "North Central Province (Polonnaruwa)",
    "Northern Province (Jaffna)",
    "Northern Province (Kilinochchi)",
    "Northern Province (Mannar)",
    "Northern Province (Mullaitivu)",
    "Northern Province (Vavuniya)",
    "North Western Province (Kurunegala)",
    "North Western Province (Puttalam)",
    "Sabaragamuwa Province (Kegalle)",
    "Sabaragamuwa Province (Ratnapura)",
    "Southern Province (Galle)",
    "Southern Province (Hambantota)",
    "Southern Province (Matara)",
    "Uva Province (Badulla)",
    "Uva Province (Monaragala)",
    "Western Province (Colombo)",
    "Western Province (Gampaha)",
    "Western Province (Kalutara)",
  ];
  const [searchTerm, setSearchTerm] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [isPhoneValidated, setIsPhoneValidated] = useState(false);
  const [dobError, setDobError] = useState<string | null>(null);
   const [isDobValidated, setIsDobValidatedated] = useState(false);

   const fileInputRef = useRef<HTMLInputElement>(null);

  // State for same address checkbox
  const isSameAddress = watch("isSameAddress") || false;

  // Watch employee type to conditionally require NIC/Passport
  // Note: In the API, this might be represented by isExpat field
  const isExpat =
    watch("isExpat") || watch("employeeType") === "Expat" || false;

  // Watch NIC/Passport selection and isPassport flag
  const nicPassportSelection = watch("nicPassportSelection");
  const isPassport = watch("isPassport") || false;

  // Auto-set document type based on isPassport
  useEffect(() => {
    if (isPassport) {
      setValue("nicPassportSelection", "passport");
    } else {
      setValue("nicPassportSelection", "nic");
    }
  }, [isPassport, setValue]);

  // Watch phone number and date of birth
  const phoneNumber = watch("contactNumber") || watch("phoneNumber");
  const dobValue = watch("dateOfBirth");

  // Watch addresses for same address functionality
  const permanentAddress = watch("permanentAddress");
  const residentialAddress = watch("residentialAddress");

  // Initialize selected country from stored phone number or default to +94
  const getInitialCountry = () => {
    if (phoneNumber) {
      for (const country of countriesWithPhoneCodes) {
        if (phoneNumber.startsWith(country.phoneCode)) {
          return country;
        }
      }
    }
    return (
      countriesWithPhoneCodes.find((c) => c.phoneCode === "+94") ||
      countriesWithPhoneCodes[0]
    );
  };

  const [selectedCountry, setSelectedCountry] = useState(getInitialCountry());

  // Get phone digits from full phone number
  const getPhoneDigits = () => {
    if (!phoneNumber) return "";

    if (selectedCountry && phoneNumber.startsWith(selectedCountry.phoneCode)) {
      return phoneNumber.replace(selectedCountry.phoneCode, "");
    }

    // Try to find matching country code
    for (const country of countriesWithPhoneCodes) {
      if (phoneNumber.startsWith(country.phoneCode)) {
        return phoneNumber.replace(country.phoneCode, "");
      }
    }

    return phoneNumber;
  };

  // Update phone number when country changes or digits change
  const updatePhoneNumber = (digits: string) => {
    let digitsOnly = digits.replace(/[^\d]/g, "");
    const maxDigits = COUNTRY_PHONE_DIGIT_LENGTH[selectedCountry.code];
    if (maxDigits) {
      digitsOnly = digitsOnly.slice(0, maxDigits);
    }
    const fullPhoneNumber = `${selectedCountry.phoneCode}${digitsOnly}`;

    setValue("contactNumber", fullPhoneNumber);
    setValue("phoneNumber", fullPhoneNumber);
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
        selectedCountry.code as CountryCode,
      );

      const requiredDigits = COUNTRY_PHONE_DIGIT_LENGTH[selectedCountry.code];

      if (
        !phoneNumber ||
        !phoneNumber.isValid() ||
        (requiredDigits && phoneNumber.nationalNumber.length !== requiredDigits)
      ) {
        setPhoneError(
          `Please enter a valid ${selectedCountry.name} phone number`,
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
    country: (typeof countriesWithPhoneCodes)[0],
  ) => {
    setSelectedCountry(country);

    // Update phone number with new country code
    const currentDigits = getPhoneDigits();
    const newPhoneNumber = `${country.phoneCode}${currentDigits}`;

    setValue("contactNumber", newPhoneNumber);
    setValue("phoneNumber", newPhoneNumber);
    validatePhoneNumber(newPhoneNumber);
  };

  // Update residential address when permanent address changes and checkbox is checked
  useEffect(() => {
    if (isSameAddress && residentialAddress !== (permanentAddress || "")) {
      setValue("residentialAddress", permanentAddress || "", {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  }, [permanentAddress, residentialAddress, isSameAddress, setValue]);

  // Validate phone number when component mounts or phone number changes
  useEffect(() => {
    if (phoneNumber) {
      validatePhoneNumber(phoneNumber);
    }
  }, [phoneNumber]);

  // Validate DOB when it changes
  useEffect(() => {
    if (dobValue) {
      const validation = validateDateOfBirth(dobValue);
      setDobError(validation.error || null);
      setIsDobValidatedated(validation.isValid);
    } else {
      setDobError(null);
      setIsDobValidatedated(false);
    }
  }, [dobValue]);

  // Filter countries based on search
  const filteredCountries = countriesWithPhoneCodes.filter(
    (country) =>
      country.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      country.phoneCode.includes(searchTerm) ||
      country.code.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  // Fixed getPlaceholder function
  function getPlaceholder(countryCode: string | undefined): string {
    if (!countryCode) return "Phone number";

    const examples: Record<string, string> = {
      US: "2015550123",
      GB: "7911123456",
      LK: "771234567",
      IN: "9876543210",
      AU: "412345678",
    };

    return examples[countryCode] || "Enter phone number";
  }

  // Watch values
  const genderValue = watch("gender");
  const religionValue = watch("religion");

  // Update the NIC/Passport number placeholder based on selection
  const getNicPassportPlaceholder = () => {
    if (isExpat || isPassport) return "Passport number";
    return "NIC number";
  };

   return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        {/* Employee Type (Expat/Local) - READ ONLY */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Employee Type <span className="text-gray-700">*</span>
          </label>
          <div className="flex gap-6 mt-2">
            <div className="flex items-center space-x-2">
              <input
                type="radio"
                checked={!isExpat}
                readOnly
                disabled
                className="h-4 w-4 text-blue-600 opacity-50"
              />
              <span className="text-gray-500">Local</span>
            </div>
            <div className="flex items-center space-x-2">
              <input
                type="radio"
                checked={isExpat}
                readOnly
                disabled
                className="h-4 w-4 text-blue-600 opacity-50"
              />
              <span className="text-gray-500">Expatriate</span>
            </div>
          </div>
          <input type="hidden" {...register("isExpat")} />
          <p className="text-xs text-gray-500 mt-1">
            Employee type cannot be changed
          </p>
        </div>

        {/* Document Type - READ ONLY (auto-set from isPassport) */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Document Type <span className="text-gray-700">*</span>
          </label>
          <div className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
            {isPassport ? "Passport" : "NIC"}
          </div>
          <input
            type="hidden"
            {...register("nicPassportSelection")}
            value={isPassport ? "passport" : "nic"}
          />
          <input type="hidden" {...register("isPassport")} />
          <p className="text-xs text-gray-500 mt-1">
            Document type is determined by the isPassport flag
          </p>
        </div>

        {/* Full Name */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Full Name <span className="text-gray-700">*</span>
          </label>
          <input
            {...register("fullName", {
              required: "Full name is required",
            })}
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.fullName ? "border-red-500" : "border-gray-300"
              }`}
            placeholder="John Doe"
          />
          {errors.fullName && (
            <p className="text-red-500 text-sm mt-1">
              {errors.fullName?.message as string}
            </p>
          )}
        </div>

        {/* Name with initials */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Name with initials <span className="text-gray-700">*</span>
          </label>
          <input
            {...register("nameWithInitials", {
              required: "Name with initials is required",
            })}
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.nameWithInitials ? "border-red-500" : "border-gray-300"
              }`}
            placeholder="J. Doe"
          />
          {errors.nameWithInitials && (
            <p className="text-red-500 text-sm mt-1">
              {errors.nameWithInitials?.message as string}
            </p>
          )}
        </div>

        {/* Preferred Name */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Preferred Name <span className="text-gray-700">*</span>
          </label>
          <input
            {...register("calledName", {
              required: "Preferred name is required",
            })}
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.calledName ? "border-red-500" : "border-gray-300"
              }`}
            placeholder="John"
          />
          {errors.calledName && (
            <p className="text-red-500 text-sm mt-1">
              {errors.calledName?.message as string}
            </p>
          )}
        </div>

        {/* Email */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Email <span className="text-gray-700">*</span>
          </label>
          <input
            type="email"
            {...register("email", {
              required: "Email is required",
              pattern: {
                value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                message: "Invalid email address",
              },
            })}
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.email ? "border-red-500" : "border-gray-300"
              }`}
            placeholder="john@example.com"
          />
          {errors.email && (
            <p className="text-red-500 text-sm mt-1">
              {errors.email?.message as string}
            </p>
          )}
        </div>

        {/* Contact Number with Country Code */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Contact Number <span className="text-gray-700">*</span>
          </label>

          <div className="flex gap-2">
            {/* Country Selector with Search */}
            <div className="w-30">
              <Listbox value={selectedCountry} onChange={handleCountryChange}>
                <div className="relative">
                  <Listbox.Button
                    className={`w-full px-4 py-3 border rounded-lg bg-white text-left flex items-center justify-between ${phoneError ? "border-red-300" : "border-gray-300"
                      }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{selectedCountry.flag}</span>
                      <span>{selectedCountry.phoneCode}</span>
                    </div>
                    <ChevronDown className="h-4 w-4 text-gray-400" />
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
                          `px-3 py-2 cursor-pointer flex items-center gap-2 ${active ? "bg-blue-50" : ""
                          }`
                        }
                      >
                        {({ selected }) => (
                          <>
                            <span className="text-lg">{country.flag}</span>
                            <span className="flex-1">{country.name}</span>
                            <span className="text-gray-500">
                              {country.phoneCode}
                            </span>
                            {selected && (
                              <Check className="h-4 w-4 text-blue-600" />
                            )}
                          </>
                        )}
                      </Listbox.Option>
                    ))}
                  </Listbox.Options>
                </div>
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
                  className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:border-blue-500 transition ${phoneError
                      ? "border-red-300 focus:ring-red-500"
                      : isPhoneValidated && getPhoneDigits()
                        ? "border-green-300 focus:ring-green-500"
                        : "border-gray-300 focus:ring-blue-500"
                    }`}
                  placeholder={getPlaceholder(selectedCountry?.code)}
                />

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

        {/* TIN Number */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            TIN Number
          </label>
          <Controller
            name="tinNumber"
            control={control}
            render={({ field }) => (
              <input
                {...field}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase();
                  field.onChange(value);
                }}
                onBlur={field.onBlur}
                value={field.value || ""}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition uppercase"
                placeholder="FEN89123A"
              />
            )}
          />
        </div>

        {/* NIC/Passport Number - Text Input */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            {isPassport ? "Passport Number" : "NIC Number"}{" "}
            <span className="text-gray-700">*</span>
          </label>
          <input
            {...register("nicOrPassport", {
              required: `${isPassport ? "Passport number" : "NIC number"} is required`,
            })}
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.nicOrPassport ? "border-red-500" : "border-gray-300"
              }`}
            placeholder={getNicPassportPlaceholder()}
          />
          {errors.nicOrPassport && (
            <p className="text-red-500 text-sm mt-1">
              {errors.nicOrPassport?.message as string}
            </p>
          )}
        </div>

        {/* Date of Birth */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Date of Birth <span className="text-gray-700">*</span>
          </label>
          <DatePicker
            selected={dobValue ? parseLocalDate(dobValue) : null}
            onChange={(date: Date | null) => {
              if (!date || isNaN(date.getTime())) return;

              const yyyy = date.getFullYear();
              const mm = String(date.getMonth() + 1).padStart(2, "0");
              const dd = String(date.getDate()).padStart(2, "0");

              setValue("dateOfBirth", `${yyyy}-${mm}-${dd}`, {
                shouldValidate: true,
              });
            }}
            onChangeRaw={(e?: React.SyntheticEvent<any>) => {
              if (!e) return;

              if (!(e.target instanceof HTMLInputElement)) return;
              const input = e.target;
              const digits = input.value.replace(/\D/g, "").slice(0, 8);
              const formattedDigits = `${digits.slice(0, 4)}${digits
                .slice(4)
                .replace(/^0+/, "")}`;
              const formatted =
                formattedDigits.length > 4
                  ? `${formattedDigits.slice(0, 2)}/${formattedDigits.slice(2, 4)}/${formattedDigits.slice(4)}`
                  : formattedDigits.length > 2
                    ? `${formattedDigits.slice(0, 2)}/${formattedDigits.slice(2)}`
                    : formattedDigits;
              input.value = formatted;

              if (!formatted) {
                setValue("dateOfBirth", "", { shouldValidate: true });
                return;
              }

              const parts = formatted.split("/");
              const [dd, mm, yyyy] = parts;
              if (
                parts.length === 3 &&
                dd.length === 2 &&
                mm.length === 2 &&
                yyyy.length === 4
              ) {
                setValue("dateOfBirth", `${yyyy}-${mm}-${dd}`, {
                  shouldValidate: true,
                });
              } else {
                setValue("dateOfBirth", formatted, { shouldValidate: true });
              }
            }}
            minDate={new Date(1901, 0, 1)}
            maxDate={
              new Date(
                new Date().getFullYear() - 18,
                new Date().getMonth(),
                new Date().getDate(),
              )
            }
            showYearDropdown
            showMonthDropdown
            dropdownMode="select"
            dateFormat="dd/MM/yyyy"
            placeholderText="DD/MM/YYYY"
            className={`w-full pl-10 px-4 py-3 border rounded-lg ${dobError || errors.dateOfBirth
                ? "border-red-500"
                : "border-gray-300"
              }`}
          />

          {/* Show validation icons and messages BELOW the input */}
          <div className="space-y-1">
            {isDobValidated && dobValue && (
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-4 w-4" />
                <span className="text-sm">
                  Valid date of birth (at least 18 years old)
                </span>
              </div>
            )}

            {(dobError || errors.dateOfBirth) && (
              <div className="flex items-center gap-2 text-red-600">
                <AlertCircle className="h-4 w-4" />
                <span className="text-sm">
                  {dobError || (errors.dateOfBirth?.message as string)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Gender */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Gender <span className="text-gray-700">*</span>
          </label>
          <Controller
            name="gender"
            control={control}
            rules={{
              required: "Gender is required",
            }}
            render={({ field, fieldState }) => (
              <>
                <div className="flex gap-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      value="MALE"
                      checked={field.value === "MALE"}
                      onChange={() => field.onChange("MALE")}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>Male</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      value="FEMALE"
                      checked={field.value === "FEMALE"}
                      onChange={() => field.onChange("FEMALE")}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>Female</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      value="OTHER"
                      checked={field.value === "OTHER"}
                      onChange={() => field.onChange("OTHER")}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>Other</span>
                  </label>
                </div>
                {fieldState.error && (
                  <p className="text-red-500 text-sm mt-1">
                    {fieldState.error.message}
                  </p>
                )}
              </>
            )}
          />
        </div>

        {/* Marital Status */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Marital Status <span className="text-gray-700">*</span>
          </label>

          <select
            {...register("maritalStatus", {
              required: "Marital status is required",
            })}
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white ${errors.maritalStatus ? "border-red-500" : "border-gray-300"
              }`}
          >
            <option value="" disabled>
              Choose marital status
            </option>
            <option value="SINGLE">Single</option>
            <option value="MARRIED">Married</option>
            <option value="DIVORCED">Divorced</option>
          </select>

          {errors.maritalStatus && (
            <p className="text-red-500 text-sm mt-1">
              {errors.maritalStatus.message as string}
            </p>
          )}
        </div>

        {/* Place of Birth */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Place of Birth <span className="text-gray-700">*</span>
          </label>
          <input
            {...register("placeOfBirth", {
              required: "Place of birth is required",
            })}
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.placeOfBirth ? "border-red-500" : "border-gray-300"
              }`}
            placeholder="Colombo, Sri Lanka"
          />
          {errors.placeOfBirth && (
            <p className="text-red-500 text-sm mt-1">
              {errors.placeOfBirth?.message as string}
            </p>
          )}
        </div>

        {/* Country of Residence */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Country of Residence <span className="text-gray-700">*</span>
          </label>
          <div className="relative">
            <Globe className="absolute left-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
            <Controller
              name="countryOfResidence"
              control={control}
              rules={{
                required: "Country of residence is required",
              }}
              render={({ field, fieldState }) => (
                <>
                  <select
                    {...field}
                    value={field.value || ""}
                    className={`w-full pl-12 pr-8 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-white ${fieldState.error ? "border-red-500" : "border-gray-300"
                      }`}
                  >
                    <option value="">Select country of residence</option>
                    {nationalityOptions.map((option) => (
                      <option key={option.code} value={option.value}>
                        {option.value}
                      </option>
                    ))}
                  </select>
                  {fieldState.error && (
                    <p className="text-red-500 text-sm mt-1">
                      {fieldState.error.message}
                    </p>
                  )}
                </>
              )}
            />
            <ChevronDown className="absolute right-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
          </div>
        </div>

        {/* Province - not applicable for expatriate employees */}
        {!isExpat && (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Province <span className="text-gray-700">*</span>
            </label>
            <select
              {...register("province")}
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white ${errors.province ? "border-red-500" : "border-gray-300"
                }`}
            >
              <option value="">Select Province</option>
              {provinceOptions.map((province) => (
                <option key={province} value={province}>
                  {province}
                </option>
              ))}
            </select>
            {errors.province && (
              <p className="text-red-500 text-sm mt-1">
                {errors.province.message as string}
              </p>
            )}
          </div>
        )}

        {/* Nationality */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Nationality <span className="text-gray-700">*</span>
          </label>
          <div className="relative">
            <Globe className="absolute left-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
            <Controller
              name="nationality"
              control={control}
              rules={{
                required: "Nationality is required",
              }}
              render={({ field, fieldState }) => (
                <>
                  <select
                    {...field}
                    value={field.value || ""}
                    className={`w-full pl-12 pr-8 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-white ${fieldState.error ? "border-red-500" : "border-gray-300"
                      }`}
                  >
                    <option value={field.value ? field.value : ""}>{field.value ? field.value : "Select your nationality"}</option>
                    {nationalityOptions.map((option) => (
                      <option key={option.code} value={option.value}>
                        {option.value}
                      </option>
                    ))}
                  </select>
                  {fieldState.error && (
                    <p className="text-red-500 text-sm mt-1">
                      {fieldState.error.message}
                    </p>
                  )}
                </>
              )}
            />
            <ChevronDown className="absolute right-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
          </div>
        </div>

        {/* Religion */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Religion <span className="text-gray-700">*</span>
          </label>
          <Controller
            name="religion"
            control={control}
            rules={{
              required: "Religion is required",
            }}
            render={({ field, fieldState }) => (
              <>
                <select
                  value={field.value || ""}
                  onChange={(e) => {
                    field.onChange(e.target.value || undefined);
                    if (e.target.value !== "OTHER") {
                      setValue("otherReligion", "");
                    }
                  }}
                  className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${fieldState.error ? "border-red-500" : "border-gray-300"
                    }`}
                >
                  <option value="">Select religion</option>
                  <option value="BUDDHISM">Buddhism</option>
                  <option value="HINDUISM">Hinduism</option>
                  <option value="ISLAM">Islam</option>
                  <option value="CHRISTIANITY">Christianity</option>
                  <option value="OTHER">Other</option>
                </select>

                {field.value === "OTHER" && (
                  <div className="mt-3">
                    <input
                      {...register("otherReligion", {
                        required: "Please specify your religion",
                      })}
                      type="text"
                      placeholder="Please specify your religion"
                      className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.otherReligion
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                    />
                    {errors.otherReligion && (
                      <p className="text-red-500 text-sm mt-1">
                        {errors.otherReligion.message as string}
                      </p>
                    )}
                  </div>
                )}
                {fieldState.error && (
                  <p className="text-red-500 text-sm mt-1">
                    {fieldState.error.message}
                  </p>
                )}
              </>
            )}
          />
        </div>
      </div>

      {/* Permanent Address */}
      <div className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">
          Permanent Address <span className="text-gray-700">*</span>
        </label>
        <Controller
          name="permanentAddress"
          control={control}
          rules={{
            validate: (val: string) => {
              if (!val || !val.trim()) return "Permanent address is required";
              if (!isStructuredAddressJson(val)) return true;
              const missing = getMissingAddressSubFields(val);
              return (
                missing.length === 0 ||
                `Please complete: ${missing.map((k) => ADDRESS_SUBFIELD_LABELS[k]).join(", ")}`
              );
            },
          }}
          render={({ field }) => (
            <StructuredAddressFields
              value={field.value}
              onChange={(nextVal) =>
                setValue("permanentAddress", nextVal, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              required
              hasError={Boolean(errors.permanentAddress)}
              placeholders={
                isExpat
                  ? {
                      houseApartment: "e.g. No. 25",
                      streetCity: "e.g. Park Road, Mumbai, Maharashtra",
                    }
                  : {
                      houseApartment: "e.g. No. 1",
                      streetCity: "e.g. Vauxhall Street, Colombo 02",
                    }
              }
            />
          )}
        />
        {isExpat && (
          <p className="text-sm text-gray-500 mt-1">
            Permanent Address example: No. 25 | Park Road, Mumbai, Maharashtra | India.
          </p>
        )}
        {errors.permanentAddress && (
          <p className="text-red-500 text-sm mt-1">
            {errors.permanentAddress?.message as string}
          </p>
        )}
      </div>

      {/* Same Address Checkbox */}
      <div className="flex items-center space-x-2">
        <input
          type="checkbox"
          id="sameAddress"
          {...register("isSameAddress")}
          className="h-4 w-4 text-blue-600 rounded"
        />

        <label
          htmlFor="sameAddress"
          className="text-sm text-gray-700 cursor-pointer"
        >
          Same as permanent address
        </label>
      </div>

      {/* Residential Address */}
      <div className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">
          Residential Address <span className="text-gray-700">*</span>
        </label>
        <Controller
          name="residentialAddress"
          control={control}
          rules={{
            validate: (val: string) => {
              const target = isSameAddress ? permanentAddress : val;
              if (!target || !String(target).trim()) {
                return "Residential address is required";
              }
              if (!isStructuredAddressJson(String(target))) return true;
              const missing = getMissingAddressSubFields(String(target));
              return (
                missing.length === 0 ||
                `Please complete: ${missing.map((k) => ADDRESS_SUBFIELD_LABELS[k]).join(", ")}`
              );
            },
          }}
          render={({ field }) => (
            <StructuredAddressFields
              value={field.value}
              onChange={(nextVal) =>
                setValue("residentialAddress", nextVal, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              disabled={Boolean(isSameAddress)}
              required
              hasError={!isSameAddress && Boolean(errors.residentialAddress)}
              placeholders={
                isSameAddress
                  ? isExpat
                    ? {
                        houseApartment: "e.g. No. 25",
                        streetCity: "e.g. Park Road, Mumbai, Maharashtra",
                      }
                    : {
                        houseApartment: "e.g. No. 1",
                        streetCity: "e.g. Vauxhall Street, Colombo 02",
                      }
                  : isExpat
                    ? {
                        houseApartment: "e.g. No. 15",
                        streetCity: "e.g. Flower Road, Colombo 07",
                      }
                    : {
                        houseApartment: "e.g. No. 1",
                        streetCity: "e.g. Vauxhall Street, Colombo 02",
                      }
              }
            />
          )}
        />
        {isSameAddress && (
          <p className="text-sm text-gray-500">
            Residential address is automatically set to match permanent address
          </p>
        )}
        {!isSameAddress && errors.residentialAddress && (
          <p className="text-red-500 text-sm mt-1">
            {errors.residentialAddress?.message as string}
          </p>
        )}
      </div>
    </div>
  );
}
