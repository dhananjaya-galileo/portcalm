"use client";

import React, { useState, useEffect, useCallback } from "react";
import { UseFormRegister, FieldErrors, UseFormSetValue, UseFormWatch } from "react-hook-form";
import type { Candidate } from "@/types/candidate";
import { Plus, Trash2, Check, AlertCircle } from "lucide-react";
import { Listbox } from "@headlessui/react";
import { getCountriesWithPhoneCodes, CountryData, COUNTRY_PHONE_DIGIT_LENGTH } from "@/utils/countries";
import { parsePhoneNumberFromString, CountryCode } from "libphonenumber-js/max";

// Define types for the nested arrays from Candidate
interface EmergencyContact {
  id?: string;
  emergencyContactName: string | null;
  emergencyRelationship: string | null;
  emergencyAddress: string | null;
  emergencyEmail: string | null;
  emergencyOfficeNo: string | null;
  emergencyMobileNo: string | null;
}

interface PersonalReference {
  id?: string;
  name: string | null;
  designation: string | null;
  contactNo: string | null;
  emailAddress: string | null;
  isFormerEmployer: boolean;
}

interface PreviousEmployment {
  id?: string;
  companyName: string | null;
  employmentPeriod: string | null;
  reasonOfLeaving: string | null;
}

// Extend Candidate type for our component
type ExtendedCandidate = Omit<
  Candidate,
  "personalReferences" | "previousEmployments" | "emergencyContacts"
> & {
  personalReferences?: PersonalReference[];
  previousEmployments?: PreviousEmployment[];
  emergencyContacts?: EmergencyContact[];
};


interface OtherInfoEditProps {
  register: UseFormRegister<any>;
  errors: FieldErrors<ExtendedCandidate>;
  watch: UseFormWatch<any>;
  setValue: UseFormSetValue<any>;
  candidate?: Candidate | null;
}

// Separate component for each phone input to maintain its own state
const PhoneInput = ({
  value,
  onChange,
  onValidationChange,
  label,
  required = false,
  placeholder = "Enter phone number"
}: {
  value: string;
  onChange: (value: string) => void;
  onValidationChange?: (isValid: boolean, error?: string) => void;
  label: string;
  required?: boolean;
  placeholder?: string;
}) => {
  const countriesWithCodes = getCountriesWithPhoneCodes();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCountry, setSelectedCountry] = useState<CountryData>(
    countriesWithCodes.find(c => c.code === "LK") || countriesWithCodes[0]
  );
  const [phoneDigits, setPhoneDigits] = useState("");
  const [validationError, setValidationError] = useState<string>("");
  const [isValid, setIsValid] = useState<boolean>(false);

  // Initialize from value
  useEffect(() => {
    if (value) {
      let digits = value.replace(/[^\d]/g, "");
      
      // Try to find and remove country code
      for (const country of countriesWithCodes) {
        if (value.startsWith(country.phoneCode)) {
          digits = value.replace(country.phoneCode, "");
          setSelectedCountry(country);
          break;
        }
      }
      
      setPhoneDigits(digits);
      validatePhoneNumber(digits, selectedCountry);
    } else {
      setPhoneDigits("");
      setValidationError("");
      setIsValid(false);
      onValidationChange?.(false, "");
    }
  }, [value]);

  const filteredCountries = countriesWithCodes.filter(country =>
    country.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    country.phoneCode.includes(searchTerm) ||
    country.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const validatePhoneNumber = (digits: string, country: CountryData) => {
    if (!digits && !required) {
      setValidationError("");
      setIsValid(true);
      onValidationChange?.(true, "");
      return true;
    }
    
    if (!digits && required) {
      setValidationError("Phone number is required");
      setIsValid(false);
      onValidationChange?.(false, "Phone number is required");
      return false;
    }
    
    if (!country) {
      setValidationError("Please select a country");
      setIsValid(false);
      onValidationChange?.(false, "Please select a country");
      return false;
    }

    try {
      const fullPhoneNumber = `${country.phoneCode}${digits}`;
      const phoneNumber = parsePhoneNumberFromString(
        fullPhoneNumber,
        country.code as CountryCode
      );

      const requiredDigits = COUNTRY_PHONE_DIGIT_LENGTH[country.code];

      if (
        !phoneNumber ||
        !phoneNumber.isValid() ||
        (requiredDigits && phoneNumber.nationalNumber.length !== requiredDigits)
      ) {
        const error = `Please enter a valid ${country.name} phone number`;
        setValidationError(error);
        setIsValid(false);
        onValidationChange?.(false, error);
        return false;
      }

      setValidationError("");
      setIsValid(true);
      onValidationChange?.(true, "");
      return true;
    } catch (error) {
      console.error("Phone validation error:", error);
      const errorMsg = "Invalid phone number format";
      setValidationError(errorMsg);
      setIsValid(false);
      onValidationChange?.(false, errorMsg);
      return false;
    }
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let newDigits = e.target.value.replace(/[^\d]/g, "");
    const maxDigits = COUNTRY_PHONE_DIGIT_LENGTH[selectedCountry.code];
    if (maxDigits) {
      newDigits = newDigits.slice(0, maxDigits);
    }
    setPhoneDigits(newDigits);
    
    // Update parent with full phone number
    const fullPhone = `${selectedCountry.phoneCode}${newDigits}`;
    onChange(fullPhone);
    
    // Validate
    validatePhoneNumber(newDigits, selectedCountry);
  };

  const handleCountryChange = (country: CountryData) => {
    setSelectedCountry(country);
    
    // Update parent with new country code
    const fullPhone = `${country.phoneCode}${phoneDigits}`;
    onChange(fullPhone);
    
    // Re-validate with new country
    validatePhoneNumber(phoneDigits, country);
  };

  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-gray-700">
        {label} {required && "*"}
      </label>
      <div className="flex">
        <Listbox value={selectedCountry} onChange={handleCountryChange}>
          <div className="relative">
            <Listbox.Button className="px-3 py-3.5 border border-gray-300 rounded-l-lg bg-gray-50 text-sm flex items-center gap-2 min-w-[100px]">
              <span>{selectedCountry.flag}</span>
              <span>{selectedCountry.phoneCode}</span>
            </Listbox.Button>

            <Listbox.Options className="absolute z-50 mt-1 max-h-64 w-64 overflow-hidden rounded-md bg-white shadow-lg border">
              <div className="p-2 border-b">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search country..."
                  className="w-full px-2 py-1 text-sm border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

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
                        {selected && <Check className="h-4 w-4 text-green-600" />}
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
            value={phoneDigits}
            onChange={handlePhoneChange}
            className={`w-full px-4 py-3 border rounded-r-lg focus:ring-2 focus:border-blue-500 transition ${
              validationError 
                ? "border-red-300 focus:ring-red-500" 
                : isValid && phoneDigits
                ? "border-green-300 focus:ring-green-500"
                : "border-gray-300 focus:ring-blue-500"
            }`}
            placeholder={placeholder}
          />
          {validationError && phoneDigits && (
            <AlertCircle className="absolute right-3 top-3 h-4 w-4 text-red-600" />
          )}
          {isValid && phoneDigits && !validationError && (
            <Check className="absolute right-3 top-3 h-4 w-4 text-green-600" />
          )}
        </div>
      </div>
      {validationError && (
        <p className="text-red-500 text-sm mt-1">{validationError}</p>
      )}
      {isValid && phoneDigits && !validationError && (
        <p className="text-green-600 text-sm mt-1">✓ Valid phone number</p>
      )}
    </div>
  );
};

const OtherInfoEdit: React.FC<OtherInfoEditProps> = ({
  register,
  errors,
  watch,
  setValue,
  candidate,
}) => {
  // Get current arrays from form
  const personalReferences = watch("personalReferences") || [];
  const previousEmployments = watch("previousEmployments") || [];
  const emergencyContacts = watch("emergencyContacts") || [];

  // State to track validation errors for phone fields
  const [phoneValidationErrors, setPhoneValidationErrors] = useState<{
    personalReferences: Record<number, string>;
    emergencyContacts: Record<number, Record<string, string>>;
  }>({
    personalReferences: {},
    emergencyContacts: {},
  });

  // Add new personal reference
  const addPersonalReference = () => {
    const newReference: PersonalReference = {
      name: "",
      designation: "",
      contactNo: "",
      emailAddress: "",
      isFormerEmployer: false,
    };
    setValue("personalReferences", [...personalReferences, newReference], {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  // Remove personal reference
  const removePersonalReference = (index: number) => {
    const updated = personalReferences.filter((_: any, i: number) => i !== index);
    setValue("personalReferences", updated, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    
    // Remove validation error for this reference
    setPhoneValidationErrors(prev => ({
      ...prev,
      personalReferences: Object.fromEntries(
        Object.entries(prev.personalReferences).filter(([i]) => parseInt(i) !== index)
      )
    }));
  };

  // Update reference phone number with validation
  const updateReferencePhone = useCallback((index: number, phoneNumber: string, isValid?: boolean, error?: string) => {
    // Update using setValue with options to trigger React Hook Form updates
    setValue(`personalReferences.${index}.contactNo`, phoneNumber, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    
    // Update validation errors
    if (error) {
      setPhoneValidationErrors(prev => ({
        ...prev,
        personalReferences: {
          ...prev.personalReferences,
          [index]: error
        }
      }));
    } else if (isValid) {
      setPhoneValidationErrors(prev => ({
        ...prev,
        personalReferences: Object.fromEntries(
          Object.entries(prev.personalReferences).filter(([i]) => parseInt(i) !== index)
        )
      }));
    }
  }, [setValue]);

  // Add new previous employment
  const addPreviousEmployment = () => {
    const newEmployment: PreviousEmployment = {
      companyName: "",
      employmentPeriod: "",
      reasonOfLeaving: "",
    };
    setValue("previousEmployments", [...previousEmployments, newEmployment], {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  // Remove previous employment
  const removePreviousEmployment = (index: number) => {
    const updated = previousEmployments.filter((_: any, i: number) => i !== index);
    setValue("previousEmployments", updated, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  // Add new emergency contact
  const addEmergencyContact = () => {
    const newContact: EmergencyContact = {
      emergencyContactName: "",
      emergencyRelationship: "",
      emergencyAddress: "",
      emergencyEmail: "",
      emergencyMobileNo: "",
      emergencyOfficeNo: "",
    };
    setValue("emergencyContacts", [...emergencyContacts, newContact], {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  // Remove emergency contact
  const removeEmergencyContact = (index: number) => {
    const updated = emergencyContacts.filter((_: any, i: number) => i !== index);
    setValue("emergencyContacts", updated, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    
    // Remove validation errors for this contact
    setPhoneValidationErrors(prev => ({
      ...prev,
      emergencyContacts: Object.fromEntries(
        Object.entries(prev.emergencyContacts).filter(([i]) => parseInt(i) !== index)
      )
    }));
  };

  // Update emergency contact phone number with validation
  const updateEmergencyPhone = useCallback((index: number, field: string, phoneNumber: string, isValid?: boolean, error?: string) => {
    // Update the specific field using React Hook Form's setValue
    setValue(`emergencyContacts.${index}.${field}`, phoneNumber, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    
    // Update validation errors
    if (error) {
      setPhoneValidationErrors(prev => ({
        ...prev,
        emergencyContacts: {
          ...prev.emergencyContacts,
          [index]: {
            ...(prev.emergencyContacts[index] || {}),
            [field]: error
          }
        }
      }));
    } else if (isValid) {
      setPhoneValidationErrors(prev => ({
        ...prev,
        emergencyContacts: {
          ...prev.emergencyContacts,
          [index]: {
            ...(prev.emergencyContacts[index] || {}),
            [field]: ""
          }
        }
      }));
    }
  }, [setValue]);

  // Get error message for a specific field
  const getPhoneError = (arrayType: 'personalReferences' | 'emergencyContacts', index: number, field?: string) => {
    if (arrayType === 'personalReferences') {
      return phoneValidationErrors.personalReferences[index] || 
             errors.personalReferences?.[index]?.contactNo?.message;
    } else if (arrayType === 'emergencyContacts' && field) {
      return phoneValidationErrors.emergencyContacts[index]?.[field] || 
             errors.emergencyContacts?.[index]?.[field as keyof EmergencyContact]?.message;
    }
    return "";
  };

  return (
    <div className="space-y-8">
      {/* ================= PERSONAL REFERENCES ================= */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-800">
            Personal References
          </h3>
          <button
            type="button"
            onClick={addPersonalReference}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
          >
            <Plus size={18} />
            Add Reference
          </button>
        </div>

        <div className="space-y-4">
          {personalReferences.map((reference: any, index: number) => (
            <div key={reference.id || index} className="border border-gray-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-4">
                <h4 className="font-medium text-gray-700">
                  Reference #{index + 1}
                </h4>
                <button
                  type="button"
                  onClick={() => removePersonalReference(index)}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                  title="Remove reference"
                >
                  <Trash2 size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Name *
                  </label>
                  <input
                    {...register(`personalReferences.${index}.name`, {
                      required: "Reference name is required",
                    })}
                    defaultValue={reference.name || ""}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                    placeholder="John Doe"
                  />
                  {errors.personalReferences?.[index]?.name && (
                    <p className="text-red-500 text-sm">
                      {errors.personalReferences[index]?.name?.message as string}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Designation *
                  </label>
                  <input
                    {...register(`personalReferences.${index}.designation`, {
                      required: "Designation is required",
                    })}
                    defaultValue={reference.designation || ""}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                    placeholder="Senior Manager"
                  />
                  {errors.personalReferences?.[index]?.designation && (
                    <p className="text-red-500 text-sm">
                      {errors.personalReferences[index]?.designation?.message as string}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <PhoneInput
                    value={reference.contactNo || ""}
                    onChange={(phone) => updateReferencePhone(index, phone)}
                    onValidationChange={(isValid, error) => updateReferencePhone(index, reference.contactNo || "", isValid, error)}
                    label="Contact Number"
                    required={true}
                    placeholder="Enter phone number"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    {...register(`personalReferences.${index}.emailAddress`, {
                      required: "Email is required",
                      pattern: {
                        value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                        message: "Invalid email address",
                      },
                    })}
                    defaultValue={reference.emailAddress || ""}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                    placeholder="john.doe@company.com"
                  />
                  {errors.personalReferences?.[index]?.emailAddress && (
                    <p className="text-red-500 text-sm">
                      {errors.personalReferences[index]?.emailAddress?.message as string}
                    </p>
                  )}
                </div>

                <div className="space-y-2 md:col-span-2">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      {...register(`personalReferences.${index}.isFormerEmployer`)}
                      defaultChecked={reference.isFormerEmployer || false}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span className="text-sm font-medium text-gray-700">
                      Is Former Employer
                    </span>
                  </label>
                </div>
              </div>
            </div>
          ))}

          {personalReferences.length === 0 && (
            <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
              <p className="text-gray-500">No personal references added yet.</p>
              <button
                type="button"
                onClick={addPersonalReference}
                className="mt-3 px-4 py-2 text-blue-600 hover:text-blue-800 font-medium"
              >
                + Add your first reference
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ================= PREVIOUS EMPLOYMENTS ================= */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-800">
            Previous Employments
          </h3>
          <button
            type="button"
            onClick={addPreviousEmployment}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
          >
            <Plus size={18} />
            Add Employment
          </button>
        </div>

        <div className="space-y-4">
          {previousEmployments.map((employment: any, index: number) => (
            <div key={employment.id || index} className="border border-gray-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-4">
                <h4 className="font-medium text-gray-700">
                  Employment #{index + 1}
                </h4>
                <button
                  type="button"
                  onClick={() => removePreviousEmployment(index)}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                  title="Remove employment"
                >
                  <Trash2 size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Company Name *
                  </label>
                  <input
                    {...register(`previousEmployments.${index}.companyName`, {
                      required: "Company name is required",
                    })}
                    defaultValue={employment.companyName || ""}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                    placeholder="Tech Solutions Inc"
                  />
                  {errors.previousEmployments?.[index]?.companyName && (
                    <p className="text-red-500 text-sm">
                      {errors.previousEmployments[index]?.companyName?.message as string}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Employment Period *
                  </label>
                  <input
                    {...register(`previousEmployments.${index}.employmentPeriod`, {
                      required: "Employment period is required",
                    })}
                    defaultValue={employment.employmentPeriod || ""}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                    placeholder="2018-2024"
                  />
                  {errors.previousEmployments?.[index]?.employmentPeriod && (
                    <p className="text-red-500 text-sm">
                      {errors.previousEmployments[index]?.employmentPeriod?.message as string}
                    </p>
                  )}
                </div>

                <div className="space-y-2 md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Reason for Leaving *
                  </label>
                  <textarea
                    {...register(`previousEmployments.${index}.reasonOfLeaving`, {
                      required: "Reason for leaving is required",
                    })}
                    defaultValue={employment.reasonOfLeaving || ""}
                    rows={2}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                    placeholder="Career growth, relocation, etc."
                  />
                  {errors.previousEmployments?.[index]?.reasonOfLeaving && (
                    <p className="text-red-500 text-sm">
                      {errors.previousEmployments[index]?.reasonOfLeaving?.message as string}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}

          {previousEmployments.length === 0 && (
            <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
              <p className="text-gray-500">No previous employments added yet.</p>
              <button
                type="button"
                onClick={addPreviousEmployment}
                className="mt-3 px-4 py-2 text-blue-600 hover:text-blue-800 font-medium"
              >
                + Add your first employment
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ================= EMERGENCY CONTACTS ================= */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-800">
            Emergency Contacts
          </h3>
          <button
            type="button"
            onClick={addEmergencyContact}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
          >
            <Plus size={18} />
            Add Contact
          </button>
        </div>

        <div className="space-y-4">
          {emergencyContacts.map((contact: any, index: number) => (
            <div key={contact.id || index} className="border border-gray-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-6">
                <h4 className="font-medium text-gray-700">
                  Emergency Contact #{index + 1}
                </h4>
                <button
                  type="button"
                  onClick={() => removeEmergencyContact(index)}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                  title="Remove contact"
                >
                  <Trash2 size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-6">
                {/* Emergency Contact Information */}
                <div className="space-y-4">
                  <h5 className="font-medium text-gray-700 border-b pb-2">
                    Emergency Information
                  </h5>
                  
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Emergency Contact Name *
                    </label>
                    <input
                      {...register(`emergencyContacts.${index}.emergencyContactName`, {
                        required: "Emergency contact name is required",
                      })}
                      defaultValue={contact.emergencyContactName || ""}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="Sarah Anderson"
                    />
                    {errors.emergencyContacts?.[index]?.emergencyContactName && (
                      <p className="text-red-500 text-sm">
                        {errors.emergencyContacts[index]?.emergencyContactName?.message as string}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Emergency Relationship *
                    </label>
                    <input
                      {...register(`emergencyContacts.${index}.emergencyRelationship`, {
                        required: "Emergency relationship is required",
                      })}
                      defaultValue={contact.emergencyRelationship || ""}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="e.g., Spouse, Parent, Sibling, Friend"
                    />
                    {errors.emergencyContacts?.[index]?.emergencyRelationship && (
                      <p className="text-red-500 text-sm">
                        {errors.emergencyContacts[index]?.emergencyRelationship?.message as string}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Emergency Address *
                    </label>
                    <textarea
                      {...register(`emergencyContacts.${index}.emergencyAddress`, {
                        required: "Emergency address is required",
                      })}
                      defaultValue={contact.emergencyAddress || ""}
                      rows={2}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="123 Fifth Avenue, Apartment 5B, New York, NY 10001, USA"
                    />
                    {errors.emergencyContacts?.[index]?.emergencyAddress && (
                      <p className="text-red-500 text-sm">
                        {errors.emergencyContacts[index]?.emergencyAddress?.message as string}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Emergency Email
                    </label>
                    <input
                      type="email"
                      {...register(`emergencyContacts.${index}.emergencyEmail`)}
                      defaultValue={contact.emergencyEmail || ""}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="sarah.anderson@example.com"
                    />
                  </div>

                  <div className="space-y-4">
                    <PhoneInput
                      value={contact.emergencyMobileNo || ""}
                      onChange={(phone) => updateEmergencyPhone(index, 'emergencyMobileNo', phone)}
                      onValidationChange={(isValid, error) => updateEmergencyPhone(index, 'emergencyMobileNo', contact.emergencyMobileNo || "", isValid, error)}
                      label="Emergency Mobile No"
                      required={true}
                      placeholder="Enter emergency mobile number"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}

          {emergencyContacts.length === 0 && (
            <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
              <p className="text-gray-500">No emergency contacts added yet.</p>
              <button
                type="button"
                onClick={addEmergencyContact}
                className="mt-3 px-4 py-2 text-blue-600 hover:text-blue-800 font-medium"
              >
                + Add your first emergency contact
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OtherInfoEdit;