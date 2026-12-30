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
import { EmployeeOnboardingForm } from "@/types/candidate-onboarding-form";
import {
  getCountriesWithPhoneCodes,
  getNationalityOptions, // Old function - for Country of Residence
  getNationality, // New function - for Nationality
  COUNTRY_PHONE_DIGIT_LENGTH,
} from "@/utils/countries";
import { Listbox } from "@headlessui/react";
import { parsePhoneNumberFromString, CountryCode } from "libphonenumber-js/max";
import DatePicker from "react-datepicker";
import { validateDateOfBirth } from "./validations/required-fields";
import StructuredAddressFields from "@/components/common/StructuredAddressFields";

interface PersonalInfoStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors<EmployeeOnboardingForm>;
  control: Control<any>;
  watch: UseFormWatch<any>;
  setValue: UseFormSetValue<any>;
}

export default function PersonalInfo({
  register,
  errors,
  control,
  watch,
  setValue,
}: PersonalInfoStepProps) {
  // Get country options (for Country of Residence) - using old function
  const countryOptions = getNationalityOptions(); // This returns country names with flags
  // Get nationality options (for Nationality) - using new function
  const nationalityOptions = getNationality(); // This returns nationality names with flags

  // Create maps for easy lookup
  const countryMap = new Map(countryOptions.map((opt) => [opt.value, opt]));
  const nationalityMap = new Map(
    nationalityOptions.map((opt) => [opt.label, opt]),
  );

  const countriesWithPhoneCodes = getCountriesWithPhoneCodes();
  const [searchTerm, setSearchTerm] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [isPhoneValidated, setIsPhoneValidated] = useState(false);
  const [dobError, setDobError] = useState<string | null>(null);
  const [isDobValidated, setIsDobValidated] = useState(false);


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

  const fileInputRef = useRef<HTMLInputElement>(null);

  // State for same address checkbox
  const isSameAddress = watch("isSameAddress");

  // Watch employee type to conditionally require NIC/Passport
  const employeeType = watch("employeeType");
  const isExpat = employeeType === "Expat" || Boolean(watch("isExpat"));

  // Watch NIC/Passport selection
  const nicPassportSelection = watch("nicPassportSelection");

  // Watch phone number and date of birth
  const phoneNumber = watch("phoneNumber");
  const dobValue = watch("dateOfBirth");

  // Watch addresses for same address functionality
  const permanentAddress = watch("permanentAddress");
  const residentialAddress = watch("residentialAddress");

  // Watch values for display
  const selectedNationality = watch("nationality");
  const selectedCountryOfResidence = watch("countryOfResidence");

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
      const parsed = parsePhoneNumberFromString(
        phone,
        selectedCountry.code as CountryCode,
      );

      if (!parsed || !parsed.isValid()) {
        setPhoneError(
          `Please enter a valid ${selectedCountry.name} phone number`,
        );
        setIsPhoneValidated(false);
      } else {
        // Guard against libphonenumber-js silently truncating extra digits:
        // compare what the user typed against the parsed national number length.
        const enteredNationalDigits = phone
          .slice(selectedCountry.phoneCode.length)
          .replace(/\D/g, "");
        const requiredDigits = COUNTRY_PHONE_DIGIT_LENGTH[selectedCountry.code];
        if (
          enteredNationalDigits.length !== parsed.nationalNumber.length ||
          (requiredDigits && enteredNationalDigits.length !== requiredDigits)
        ) {
          setPhoneError(
            `Please enter a valid ${selectedCountry.name} phone number`,
          );
          setIsPhoneValidated(false);
        } else {
          setPhoneError(null);
          setIsPhoneValidated(true);
        }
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

    setValue("phoneNumber", newPhoneNumber);
    validatePhoneNumber(newPhoneNumber);
  };

  // Update residential address when permanent address changes and checkbox is checked
  useEffect(() => {
    if (isSameAddress && residentialAddress !== (permanentAddress || "")) {
      setValue("residentialAddress", permanentAddress || "");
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
      setIsDobValidated(validation.isValid);
    } else {
      setDobError(null);
      setIsDobValidated(false);
    }
  }, [dobValue]);

  // Set default country of residence for local employees
  useEffect(() => {
    if (!isExpat) {
      // Set both Country of Residence and Nationality for Local employees
      setValue("countryOfResidence", "Sri Lanka");
      setValue("nationality", "Sri Lankan");
    }
  }, [isExpat, setValue]);


  // Add this after the existing useEffects
  useEffect(() => {
    if (isExpat && selectedCountryOfResidence) {
      // Comprehensive country to nationality mapping
      const countryToNationalityMap: Record<string, string> = {
        "Afghanistan": "Afghan",
        "Albania": "Albanian",
        "Algeria": "Algerian",
        "American Samoa": "American",
        "Andorra": "Andorran",
        "Angola": "Angolan",
        "Anguilla": "Anguilla",
        "Antarctica": "Antarctica",
        "Antigua and Barbuda": "Antiguan or Barbudan",
        "Argentina": "Argentinean",
        "Armenia": "Armenian",
        "Aruba": "Aruba",
        "Australia": "Australian",
        "Austria": "Austrian",
        "Azerbaijan": "Azerbaijani",
        "Bahamas": "Bahamian",
        "Bahrain": "Bahraini",
        "Bangladesh": "Bangladeshi",
        "Barbados": "Barbadian",
        "Belarus": "Belarusian",
        "Belgium": "Belgian",
        "Belize": "Belizean",
        "Benin": "Beninese",
        "Bermuda": "Bermudian",
        "Bhutan": "Bhutanese",
        "Bolivia": "Bolivian",
        "Bonaire": "Dutch",
        "Bosnia and Herzegovina": "Bosnian or Herzegovinian",
        "Botswana": "Motswana",
        "Bouvet Island": "Norwegian",
        "Brazil": "Brazilian",
        "British Indian Ocean Territory": "British",
        "British Virgin Islands": "British Virgin Islander",
        "Brunei": "Bruneian",
        "Bulgaria": "Bulgarian",
        "Burkina Faso": "Burkinabe",
        "Burundi": "Burundian",
        "Cambodia": "Cambodian",
        "Cameroon": "Cameroonian",
        "Canada": "Canadian",
        "Cape Verde": "Cape Verdean",
        "Cayman Islands": "Caymanian",
        "Central African Republic": "Central African",
        "Chad": "Chadian",
        "Chile": "Chilean",
        "China": "Chinese",
        "Christmas Island": "Christmas Islander",
        "Cocos (Keeling) Islands": "Cocos (Keeling) Islands",
        "Colombia": "Colombian",
        "Comoros": "Comorian",
        "Cook Islands": "Cook Islander",
        "Costa Rica": "Costa Rican",
        "Croatia": "Croatian",
        "Cuba": "Cuban",
        "Curacao": "Curaçaoan",
        "Cyprus": "Cypriot",
        "Czech Republic": "Czech",
        "Democratic Republic of the Congo": "Congolese",
        "Denmark": "Danish",
        "Djibouti": "Djiboutian",
        "Dominica": "Dominican",
        "Dominican Republic": "Dominican",
        "East Timor": "Timorese",
        "Ecuador": "Ecuadorian",
        "Egypt": "Egyptian",
        "El Salvador": "Salvadoran",
        "Equatorial Guinea": "Equatorial Guinean",
        "Eritrea": "Eritrean",
        "Estonia": "Estonian",
        "Eswatini": "Swazi",
        "Ethiopia": "Ethiopian",
        "Falkland Islands": "Falkland Islander",
        "Faroe Islands": "Faroese",
        "Fiji": "Fijian",
        "Finland": "Finnish",
        "France": "French",
        "French Guiana": "French",
        "French Polynesia": "French Polynesian",
        "French Southern Territories": "French",
        "Gabon": "Gabonese",
        "Gambia": "Gambian",
        "Georgia": "Georgian",
        "Germany": "German",
        "Ghana": "Ghanaian",
        "Gibraltar": "Gibraltar",
        "Greece": "Greek",
        "Greenland": "Greenlandic",
        "Grenada": "Grenadian",
        "Guadeloupe": "Guadeloupe",
        "Guam": "Guamanian",
        "Guatemala": "Guatemalan",
        "Guernsey": "Guernsey",
        "Guinea": "Guinean",
        "Guinea-Bissau": "Bissau-Guinean",
        "Guyana": "Guyanese",
        "Haiti": "Haitian",
        "Heard Island and McDonald Islands": "Australian",
        "Honduras": "Honduran",
        "Hong Kong": "Hong Konger",
        "Hungary": "Hungarian",
        "Iceland": "Icelandic",
        "India": "Indian",
        "Indonesia": "Indonesian",
        "Iran": "Iranian",
        "Iraq": "Iraqi",
        "Ireland": "Irish",
        "Isle of Man": "Manx",
        "Israel": "Israeli",
        "Italy": "Italian",
        "Ivory Coast": "Ivorian",
        "Jamaica": "Jamaican",
        "Japan": "Japanese",
        "Jersey": "Channel Islander",
        "Jordan": "Jordanian",
        "Kazakhstan": "Kazakh",
        "Kenya": "Kenyan",
        "Kiribati": "I-Kiribati",
        "Kosovo": "Kosovar",
        "Kuwait": "Kuwaiti",
        "Kyrgyzstan": "Kyrgyz",
        "Laos": "Lao",
        "Latvia": "Latvian",
        "Lebanon": "Lebanese",
        "Lesotho": "Basotho",
        "Liberia": "Liberian",
        "Libya": "Libyan",
        "Liechtenstein": "Liechtensteiner",
        "Lithuania": "Lithuanian",
        "Luxembourg": "Luxembourgish",
        "Macau": "Macanese",
        "Madagascar": "Malagasy",
        "Malawi": "Malawian",
        "Malaysia": "Malaysian",
        "Maldives": "Maldivian",
        "Mali": "Malian",
        "Malta": "Maltese",
        "Marshall Islands": "Marshallese",
        "Martinique": "Martiniquais",
        "Mauritania": "Mauritanian",
        "Mauritius": "Mauritian",
        "Mayotte": "Mahoran",
        "Mexico": "Mexican",
        "Micronesia": "Micronesian",
        "Moldova": "Moldovan",
        "Monaco": "Monégasque",
        "Mongolia": "Mongolian",
        "Montenegro": "Montenegrin",
        "Montserrat": "Montserratian",
        "Morocco": "Moroccan",
        "Mozambique": "Mozambican",
        "Myanmar": "Burmese",
        "Namibia": "Namibian",
        "Nauru": "Nauruan",
        "Nepal": "Nepali",
        "Netherlands": "Dutch",
        "New Caledonia": "New Caledonian",
        "New Zealand": "New Zealander",
        "Nicaragua": "Nicaraguan",
        "Niger": "Nigerien",
        "Nigeria": "Nigerian",
        "Niue": "Niuean",
        "Norfolk Island": "Norfolk Islander",
        "North Korea": "North Korean",
        "North Macedonia": "Macedonian",
        "Northern Mariana Islands": "Northern Marianan",
        "Norway": "Norwegian",
        "Oman": "Omani",
        "Pakistan": "Pakistani",
        "Palau": "Palauan",
        "Palestine": "Palestinian",
        "Panama": "Panamanian",
        "Papua New Guinea": "Papua New Guinean",
        "Paraguay": "Paraguayan",
        "Peru": "Peruvian",
        "Philippines": "Filipino",
        "Pitcairn Islands": "Pitcairn Islander",
        "Poland": "Polish",
        "Portugal": "Portuguese",
        "Puerto Rico": "Puerto Rican",
        "Qatar": "Qatari",
        "Republic of the Congo": "Congolese",
        "Réunion": "Réunionese",
        "Romania": "Romanian",
        "Russia": "Russian",
        "Rwanda": "Rwandan",
        "Saint Barthélemy": "Saint Barthélemy",
        "Saint Helena": "Saint Helenian",
        "Saint Kitts and Nevis": "Kittitian or Nevisian",
        "Saint Lucia": "Saint Lucian",
        "Saint Martin": "Saint Martinois",
        "Saint Pierre and Miquelon": "Saint-Pierrais",
        "Saint Vincent and the Grenadines": "Vincentian",
        "Samoa": "Samoan",
        "San Marino": "Sammarinese",
        "Sao Tome and Principe": "São Toméan",
        "Saudi Arabia": "Saudi",
        "Senegal": "Senegalese",
        "Serbia": "Serbian",
        "Seychelles": "Seychellois",
        "Sierra Leone": "Sierra Leonean",
        "Singapore": "Singaporean",
        "Sint Maarten": "Sint Maartener",
        "Slovakia": "Slovak",
        "Slovenia": "Slovenian",
        "Solomon Islands": "Solomon Islander",
        "Somalia": "Somali",
        "South Africa": "South African",
        "South Georgia and the South Sandwich Islands": "South Georgia Islander",
        "South Korea": "South Korean",
        "South Sudan": "South Sudanese",
        "Spain": "Spanish",
        "Sri Lanka": "Sri Lankan",
        "Sudan": "Sudanese",
        "Suriname": "Surinamese",
        "Svalbard and Jan Mayen": "Norwegian",
        "Sweden": "Swedish",
        "Switzerland": "Swiss",
        "Syria": "Syrian",
        "Taiwan": "Taiwanese",
        "Tajikistan": "Tajik",
        "Tanzania": "Tanzanian",
        "Thailand": "Thai",
        "Togo": "Togolese",
        "Tokelau": "Tokelauan",
        "Tonga": "Tongan",
        "Trinidad and Tobago": "Trinidadian or Tobagonian",
        "Tunisia": "Tunisian",
        "Turkey": "Turkish",
        "Turkmenistan": "Turkmen",
        "Turks and Caicos Islands": "Turks and Caicos Islander",
        "Tuvalu": "Tuvaluan",
        "Uganda": "Ugandan",
        "Ukraine": "Ukrainian",
        "United Arab Emirates": "Emirati",
        "United Kingdom": "British",
        "United States": "American",
        "United States Minor Outlying Islands": "American",
        "Uruguay": "Uruguayan",
        "Uzbekistan": "Uzbek",
        "Vanuatu": "Ni-Vanuatu",
        "Vatican City": "Vatican",
        "Venezuela": "Venezuelan",
        "Vietnam": "Vietnamese",
        "Virgin Islands (US)": "Virgin Islander",
        "Wallis and Futuna": "Wallisian or Futunan",
        "Western Sahara": "Sahrawi",
        "Yemen": "Yemeni",
        "Zambia": "Zambian",
        "Zimbabwe": "Zimbabwean"
      };

      const nationalityToSet = countryToNationalityMap[selectedCountryOfResidence];

      if (nationalityToSet) {
        // Find the option in nationalityOptions that matches this nationality
        const matchingNationality = nationalityOptions.find(
          opt => opt.label === nationalityToSet
        );

        if (matchingNationality) {
          setValue("nationality", matchingNationality.label);
        }
      }
    }
  }, [isExpat, selectedCountryOfResidence, nationalityOptions, setValue]);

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

  // In your PersonalInfo component
  const genderValue = watch("gender");

  // useEffect(() => {
  //   console.log("👤 Gender value in component:", genderValue);
  // }, [genderValue]);

  // Update the NIC/Passport number placeholder based on selection
  const getNicPassportPlaceholder = () => {
    if (isExpat) return "Passport number";

    switch (nicPassportSelection) {
      case "nic":
        return "NIC number";
      case "passport":
        return "Passport number";
      default:
        return "Select document type first";
    }
  };


  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        {/* Employee Type (Expat/Local) */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Employee Type *
          </label>
          <Controller
            name="employeeType"
            control={control}
            render={({ field }) => (
              <div className="flex gap-6 mt-2">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="radio"
                    value="Local"
                    checked={field.value === "Local"}
                    onChange={(e) => {
                      field.onChange(e.target.value);
                      // Reset NIC/Passport selection when employee type changes
                      setValue("nicPassportSelection", "nic");
                      setValue("nicOrPassport", "");
                      // Set country of residence to Sri Lanka for local employees
                      setValue("countryOfResidence", "Sri Lanka");
                    }}
                    className="h-4 w-4 text-blue-600"
                  />
                  <span>Local</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="radio"
                    value="Expat"
                    checked={field.value === "Expat"}
                    onChange={(e) => {
                      field.onChange(e.target.value);
                      // Set passport as default for expats
                      setValue("nicPassportSelection", "passport");
                      setValue("nicOrPassport", "");
                      // Clear country of residence for expats
                      setValue("countryOfResidence", "");
                    }}
                    className="h-4 w-4 text-blue-600"
                  />
                  <span>Expatriate</span>
                </label>
              </div>
            )}
          />
        </div>

        {/* NIC/Passport Selection Dropdown */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Document Type *
          </label>
          <Controller
            name="nicPassportSelection"
            control={control}
            render={({ field }) => (
              <select
                {...field}
                onChange={(e) => {
                  field.onChange(e.target.value);
                }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-100 cursor-not-allowed"

                disabled
              >
                 {isExpat ? (
        <option value="passport">Passport</option>
      ) : (
        <option value="nic">NIC</option>
      )}
              </select>
            )}
          />
          {isExpat && (
            <p className="text-sm text-gray-500">
              Passport is required for expatriates
            </p>
          )}
          {!isExpat && (
            <p className="text-sm text-gray-500">
              Nic is required for locals
            </p>
          )}
        </div>

        {/* Full Name */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Full Name *
          </label>
          <input
            {...register("fullName")}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            placeholder="John Doe"
          />
        </div>

        {/* Name with initials */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Name with initials *
          </label>
          <input
            {...register("nameWithInitials")}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            placeholder="J. Doe"
          />
        </div>

        {/* Preferred Name */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Preferred Name *
          </label>
          <input
            {...register("calledName")}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            placeholder="John"
          />
        </div>

        {/* Email */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Email *
          </label>
          <input
            type="email"
            {...register("email")}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            placeholder="john@example.com"
          />
        </div>

        {/* Contact Number with Country Code */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Contact Number *
          </label>

          <div className="flex gap-2">
            {/* Country Selector with Search */}
            <div className="w-30">
              <Listbox value={selectedCountry} onChange={handleCountryChange}>
                <div className="relative">
                  <Listbox.Button className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white text-left flex items-center justify-between">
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
            {isExpat
              ? "Passport Number *"
              : nicPassportSelection === "nic"
                ? "NIC Number *"
                : nicPassportSelection === "passport"
                  ? "Passport Number *"
                  : "Document Number *"}
          </label>
          <input
            {...register("nicOrPassport")}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            placeholder={getNicPassportPlaceholder()}
            disabled={!isExpat && !nicPassportSelection}
          />
        </div>

        {/* Date of Birth */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Date of Birth *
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
              const dateDigits = digits.slice(0, 4);
              const yearDigits = digits.slice(4).replace(/^0+/, "");
              const formattedDigits = `${dateDigits}${yearDigits}`;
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
            className="w-full pl-10 px-4 py-3 border border-gray-300 rounded-lg"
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
                  {dobError || errors.dateOfBirth?.message}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Gender */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Gender *
          </label>
          <Controller
            name="gender"
            control={control}
            render={({ field }) => (
              <div className="space-y-3">
                <div className="flex gap-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      value="MALE"
                      checked={field.value === "MALE"}
                      onChange={() => {
                        field.onChange("MALE");
                      }}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>Male</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      value="FEMALE"
                      checked={field.value === "FEMALE"}
                      onChange={() => {
                        field.onChange("FEMALE");
                      }}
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
              </div>
            )}
          />
        </div>

        {/* Marital Status */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Marital Status *
          </label>

          <select
            {...register("maritalStatus", {
              required: "Marital status is required",
            })}
            defaultValue=""
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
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
              {errors.maritalStatus.message}
            </p>
          )}
        </div>

        {/* Place of Birth */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Place of Birth *
          </label>
          <input
            {...register("placeOfBirth")}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            placeholder="Colombo, Sri Lanka"
          />
        </div>

        {/* Country of Residence - Using old function getNationalityOptions() */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Country of Residence *
          </label>
          <div className="relative">
            <Globe className="absolute left-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
            <Controller
              name="countryOfResidence"
              control={control}
              render={({ field }) => {
                // Find the selected option based on current value
                const selectedOption = countryOptions.find(
                  (opt) =>
                    opt.value === field.value || opt.value === field.value,
                );

                return (
                  <>
                    {/* Custom display for selected country with flag */}
                    {field.value && selectedOption && (
                      <div className="absolute left-9 top-3.5 flex items-center gap-2 pointer-events-none z-20">
                        {/* <span className="text-lg">{selectedOption.flag}</span> */}
                      </div>
                    )}

                    {isExpat ? (
                      <select
                        value={selectedOption?.value || ""}
                        onChange={(e) => {
                          const selectedValue = e.target.value;
                          field.onChange(selectedValue);
                        }}
                        className="w-full pl-12 pr-8 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-white"
                      >
                        <option value="">Select country of residence</option>
                        {countryOptions.map((option) => (
                          <option key={option.code} value={option.value}>
                            {option.value}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value="Sri Lanka"
                        className="w-full pl-12 pr-8 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-gray-100 cursor-not-allowed"
                        disabled
                      >
                        <option value="Sri Lanka">Sri Lanka 🇱🇰</option>
                      </select>
                    )}
                  </>
                );
              }}
            />
            <ChevronDown className="absolute right-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
          </div>
          {!isExpat && (
            <p className="text-sm text-gray-500 mt-1">
              Country of residence is set to Sri Lanka for local employees
            </p>
          )}
          {/* Display selected country with flag for expats */}
          {isExpat &&
            selectedCountryOfResidence &&
            (() => {
              const selectedOption = countryOptions.find(
                (opt) => opt.value === selectedCountryOfResidence,
              );
              // return selectedOption ? (
              //   <div className="mt-2 p-2 bg-blue-50 rounded-lg flex items-center gap-2">
              //     {/* <span className="text-xl">{selectedOption}</span> */}
              //     <span className="text-sm text-blue-700">
              //       Selected: {selectedOption.value}
              //     </span>
              //   </div>
              // ) : null;
            })()}
        </div>

    
        {/* Province - not applicable for expatriate employees */}
        {!isExpat && (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Province *
            </label>

            <select
              {...register("province")}
              defaultValue=""
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
            >
              <option value="">
                Select Province
              </option>

              {provinceOptions.map((province) => (
                <option key={province} value={province}>
                  {province}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Nationality - Using new function getNationality() */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Nationality *
          </label>
          <div className="relative">
            <Globe className="absolute left-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none z-10" />
            <Controller
              name="nationality"
              control={control}
              render={({ field }) => {
                // Find the selected option based on current value
                const selectedOption = nationalityOptions.find(
                  (option) =>
                    option.label === field.value ||
                    option.value === field.value,
                );

                return (
                  <>
                    {/* Custom display for selected nationality with flag */}
                    {field.value && selectedOption && (
                      <div className="absolute left-9 top-3.5 flex items-center gap-2 pointer-events-none z-20">
                        {/* <span className="text-lg">{selectedOption.flag}</span> */}
                      </div>
                    )}

                    <select
                      value={selectedOption?.value || ""}
                      onChange={(e) => {
                        const selectedValue = e.target.value;
                        const selectedOption = nationalityOptions.find(
                          (opt) => opt.value === selectedValue,
                        );
                        // Store the label (nationality name)
                        field.onChange(
                          selectedOption ? selectedOption.label : selectedValue,
                        );
                      }}
                      className={`w-full pl-12 pr-8 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-white ${field.value ? "text-gray-900" : "text-gray-500"
                        }`}
                    >
                      <option value="">Select your nationality</option>
                      {nationalityOptions.map((option) => (
                        <option key={option.code} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </>
                );
              }}
            />
            <ChevronDown className="absolute right-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
          </div>

          {/* Display selected nationality with flag and proper name */}
          {selectedNationality &&
            (() => {
              const selectedOption = nationalityOptions.find(
                (opt) =>
                  opt.label === selectedNationality ||
                  opt.value === selectedNationality,
              );

              // return selectedOption ? (
              //   <div className="mt-2 p-2 bg-blue-50 rounded-lg flex items-center gap-2">
              //     <span className="text-xl">{selectedOption.flag}</span>
              //     <span className="text-sm text-blue-700">
              //       Selected: {selectedOption.label}
              //     </span>
              //   </div>
              // ) : null;
            })()}
        </div>

        {/* Religion */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Religion *
          </label>
          <Controller
            name="religion"
            control={control}
            render={({ field }) => (
              <>
                <select
                  value={field.value || ""}
                  onChange={(e) => {
                    field.onChange(e.target.value || undefined);
                    if (e.target.value !== "OTHER") {
                      setValue("otherReligion", "");
                    }
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                >
                  <option value="">Select religion</option>
                  <option value="CHRISTIANITY">Christianity</option>
                  <option value="ISLAM">Islam</option>
                  <option value="BUDDHISM">Buddhism</option>
                  <option value="HINDUISM">Hinduism</option>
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
              </>
            )}
          />
        </div>
      </div>

      {/* Permanent Address */}
      <div className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">
          Permanent Address *
        </label>
        <Controller
          name="permanentAddress"
          control={control}
          render={({ field }) => (
            <StructuredAddressFields
              value={field.value}
              onChange={field.onChange}
              required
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
          Residential Address *
        </label>
        <Controller
          name="residentialAddress"
          control={control}
          render={({ field }) => (
            <StructuredAddressFields
              value={field.value}
              onChange={field.onChange}
              disabled={Boolean(isSameAddress)}
              required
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
      </div>
    </div>
  );
}
