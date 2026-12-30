"use client";

import { motion } from "framer-motion";
import { useAuthStore } from "@/store/auth/auth.store";
// import { extractLobNumber } from "@/utils/lob-code";
import { useEffect, useMemo, useState } from "react";
import { getCountriesWithPhoneCodes, CountryData } from "@/utils/countries";
import { parsePhoneNumberFromString, CountryCode } from "libphonenumber-js/max";
import DatePicker from "react-datepicker";
import { useDepartments, type DepartmentOption } from "@/hooks/useDepartments";
import DepartmentDropdown from "@/components/common/DepartmentDropdown";
import { getDepartments } from "@/api/onboarding-division";
import { formatDepartmentName } from "@/utils/slug-id";
import ShiftTimeMultiSelect from "@/components/modules/canididate-onboarding/ShiftTimeMultiSelect";
import WorkLocationSelect from "@/components/modules/canididate-onboarding/WorkLocationSelect";
import { joinShiftTimes, parseShiftTimeValue } from "@/utils/shift-time";
import { getSubdivisionLocationOptions } from "@/utils/subdivision-location";
import {
  calculateContractEndDate,
  getContractPeriodOptions,
  inferContractPeriodFromDates,
  parseAgreementValidityYears,
} from "@/lib/bulk-onboarding/employmentUtils";
import type { Candidate } from "@/types/candidate";
import {
  UseFormRegister,
  FieldErrors,
  Controller,
  Control,
  UseFormWatch,
  UseFormSetValue,
} from "react-hook-form";
import { Check, AlertCircle, ChevronDown, Globe } from "lucide-react";
import { Listbox } from "@headlessui/react";

/** Form may include departmentId, designationId, workEmail beyond Candidate */
type EditFormErrors = FieldErrors<Candidate> & {
  departmentId?: { message?: string };
  designationId?: { message?: string };
  workEmail?: { message?: string };
};
type EditFormCandidate = Candidate & {
  departmentId?: string;
  designationId?: string;
  workEmail?: string;
};

interface EmploymentInfoEditProps {
  register: UseFormRegister<any>;
  errors: EditFormErrors;
  control: Control<any>;
  watch: UseFormWatch<any>;
  setValue: UseFormSetValue<any>;
  candidate?: EditFormCandidate | null;
}

export default function EmploymentInfoEdit({
  register,
  errors,
  control,
  watch,
  setValue,
  candidate,
}: EmploymentInfoEditProps) {
  const user = useAuthStore((state) => state.auth?.user);
  const divisionData = user?.getDivisionDetails ?? [];
  const { departments } = useDepartments();

  // State for contract period selection (not sent to form)
  const [selectedContractPeriod, setSelectedContractPeriod] =
    useState<string>("");

  // Get countries data
  const countriesWithCodes = getCountriesWithPhoneCodes();

  // State for phone validation
  const [personalPhoneError, setPersonalPhoneError] = useState<string | null>(
    null,
  );
  const [isPersonalPhoneValidated, setIsPersonalPhoneValidated] =
    useState(false);
  const [selectedPersonalCountry, setSelectedPersonalCountry] =
    useState<CountryData>(
      countriesWithCodes.find((c) => c.code === "LK") || countriesWithCodes[0],
    );

  const [emergencyPhoneError, setEmergencyPhoneError] = useState<string | null>(
    null,
  );
  const [isEmergencyPhoneValidated, setIsEmergencyPhoneValidated] =
    useState(false);
  const [selectedEmergencyCountry, setSelectedEmergencyCountry] =
    useState<CountryData>(
      countriesWithCodes.find((c) => c.code === "LK") || countriesWithCodes[0],
    );

  // Get the single division and subdivision (assuming there's always 1)
  const division = divisionData[0];
  const subdivision = division?.subdivisions?.[0];

  const subdivisionShiftTimes = useMemo<string[]>(() => {
    if (subdivision?.shiftTime == null) return [];
    if (Array.isArray(subdivision.shiftTime))
      return subdivision.shiftTime.filter(Boolean);
    return subdivision.shiftTime ? [String(subdivision.shiftTime)] : [];
  }, [subdivision?.shiftTime]);
  const subdivisionLocations = useMemo(
    () => getSubdivisionLocationOptions(subdivision?.location),
    [subdivision?.location]
  );
  const employeeType = candidate?.isExpat ? "Expat" : "Local";
  const agreementValidityPeriod = division?.agreementValidityPeriod ?? null;
  const agreementValidityYears = parseAgreementValidityYears(
    agreementValidityPeriod,
  );
  const contractPeriodOptions = useMemo(
    () => getContractPeriodOptions(employeeType, agreementValidityPeriod),
    [employeeType, agreementValidityPeriod],
  );

  const validateWorkLocation = (value: string): string | true => {
    if (!value || value.trim() === "") return "Work location is required";
    if (
      subdivisionLocations.length > 0 &&
      !subdivisionLocations.includes(value.trim())
    ) {
      return "Please select a valid work location";
    }
    if (value.trim().length < 2)
      return "Work location must be at least 2 characters";
    return true;
  };

  // Watch departmentId and designationId to use in the component
  const departmentId = watch("departmentId");
  const designationId = watch("designationId");

  const { productCodes, subdivisionMap } = useMemo(() => {
    const map: Record<string, string[]> = {};
    const codes: string[] = [];

    divisionData.forEach((division: any) => {
      if (!division?.productCode) return;

      codes.push(division.productCode);
      map[division.productCode] =
        division.subdivisions?.map((sub: any) => sub.lobCode) || [];
    });

    return { productCodes: codes, subdivisionMap: map };
  }, [divisionData]);

  // Watch form values for validation
  const personalPhoneNumber =
    watch("personalPhoneNumber") || watch("contactNumber");
  const emergencyPhoneNumber = watch("emergencyPhoneNumber");
  const personalEmail = watch("personalEmail") || watch("email");
  const workEmail = watch("workEmail");
  const shiftTime = watch("shiftTime");
  const workLocation = watch("workLocation");
  const grade = watch("grade");
  const commencementDate = watch("commencementDate");
  const contractEndDate = watch("contractEndDate");

  // Initialize contract period from existing data if available
  useEffect(() => {
    if (commencementDate && contractEndDate && !selectedContractPeriod) {
      const inferred = inferContractPeriodFromDates(
        commencementDate,
        contractEndDate,
      );
      if (inferred) setSelectedContractPeriod(inferred);
    }
  }, [commencementDate, contractEndDate, selectedContractPeriod]);

  useEffect(() => {
    if (
      selectedContractPeriod &&
      !contractPeriodOptions.some((o) => o.value === selectedContractPeriod)
    ) {
      setSelectedContractPeriod("");
    }
  }, [selectedContractPeriod, contractPeriodOptions]);

  // Phone validation function
  const validatePhoneNumber = (
    value: string,
    countryCode: CountryCode,
  ): string | true => {
    if (!value || value.trim() === "") return "Phone number is required";

    if (!countryCode) {
      return "Please select a country first";
    }

    try {
      // Clean the phone number
      const cleanedValue = value.replace(/[^\d+]/g, "");
      const phoneWithPlus = cleanedValue.startsWith("+")
        ? cleanedValue
        : `+${cleanedValue}`;

      const phoneNumber = parsePhoneNumberFromString(
        phoneWithPlus,
        countryCode,
      );

      if (!phoneNumber || !phoneNumber.isValid()) {
        return "Please enter a valid phone number for the selected country";
      }

      return true;
    } catch (error) {
      console.error("Phone validation error:", error);
      return "Invalid phone number format";
    }
  };

  // Initialize countries based on existing phone numbers
  useEffect(() => {
    if (personalPhoneNumber) {
      for (const country of countriesWithCodes) {
        if (personalPhoneNumber.startsWith(country.phoneCode)) {
          setSelectedPersonalCountry(country);
          break;
        }
      }
    }

    if (emergencyPhoneNumber) {
      for (const country of countriesWithCodes) {
        if (emergencyPhoneNumber.startsWith(country.phoneCode)) {
          setSelectedEmergencyCountry(country);
          break;
        }
      }
    }
  }, [personalPhoneNumber, emergencyPhoneNumber]);

  // Validate on component mount
  useEffect(() => {
    if (personalPhoneNumber) {
      const validationResult = validatePhoneNumber(
        personalPhoneNumber,
        selectedPersonalCountry.code as CountryCode,
      );
      if (validationResult === true) {
        setPersonalPhoneError(null);
        setIsPersonalPhoneValidated(true);
      } else {
        setPersonalPhoneError(validationResult);
        setIsPersonalPhoneValidated(false);
      }
    }

    if (emergencyPhoneNumber) {
      const validationResult = validatePhoneNumber(
        emergencyPhoneNumber,
        selectedEmergencyCountry.code as CountryCode,
      );
      if (validationResult === true) {
        setEmergencyPhoneError(null);
        setIsEmergencyPhoneValidated(true);
      } else {
        setEmergencyPhoneError(validationResult);
        setIsEmergencyPhoneValidated(false);
      }
    }
  }, []);

  // Auto-set division, subdivision, shift time and work location from subdivision (read-only source)
  useEffect(() => {
    if (division?.productCode) {
      setValue("divisionCode", division.productCode, {
        shouldValidate: true,
      });
    }

    if (subdivision?.lobCode) {
      setValue("subdivisionCode", subdivision.lobCode, {
        shouldValidate: true,
      });

      if (subdivisionLocations.length === 1) {
        const current = workLocation?.trim() ?? "";
        if (!current || !subdivisionLocations.includes(current)) {
          setValue("workLocation", subdivisionLocations[0], {
            shouldValidate: true,
          });
        }
      } else if (
        workLocation?.trim() &&
        subdivisionLocations.length > 0 &&
        !subdivisionLocations.includes(workLocation.trim())
      ) {
        setValue("workLocation", "", { shouldValidate: true });
      }

      // Auto-select only when a single option and nothing saved yet
      if (
        subdivisionShiftTimes.length === 1 &&
        parseShiftTimeValue(shiftTime).length === 0
      ) {
        setValue("shiftTime", joinShiftTimes(subdivisionShiftTimes), {
          shouldValidate: true,
        });
      }
    }
  }, [
    division,
    subdivision,
    subdivisionShiftTimes,
    subdivisionLocations,
    workLocation,
    shiftTime,
    setValue,
  ]);

  // Calculate and set contract end date based on commencement date and selected contract period
  useEffect(() => {
    if (!commencementDate || !selectedContractPeriod) return;

    const formattedEndDate = calculateContractEndDate(
      commencementDate,
      selectedContractPeriod,
    );
    if (!formattedEndDate) return;

    // Compare date-only, since contractEndDate as loaded from the API may be
    // a full ISO datetime string — comparing that directly against a
    // YYYY-MM-DD value would never match and would set on every render.
    const existingDateOnly = contractEndDate
      ? new Date(contractEndDate).toISOString().split("T")[0]
      : null;
    if (formattedEndDate !== existingDateOnly) {
      setValue("contractEndDate", formattedEndDate, {
        shouldValidate: true,
      });
    }
  }, [commencementDate, selectedContractPeriod, contractEndDate, setValue]);

  // Function to handle contract period change
  const handleContractPeriodChange = (
    e: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const period = e.target.value;
    setSelectedContractPeriod(period);
    // Note: We don't set any form value for contractPeriod
  };

  // Function to handle department change
  const handleDepartmentChange = (id: string) => {
    const dept = departments.find((d: DepartmentOption) => d.id === id);
    setValue("departmentId", id, { shouldValidate: true });
    if (dept) {
      setValue("department", dept.name, { shouldValidate: true });
    }
    // Clear designation when department changes
    setValue("designationId", "", { shouldValidate: true });
    setValue("designation", "", { shouldValidate: true });
  };

  // Function to handle designation change
  const handleDesignationChange = (id: string) => {
    if (!departmentId) return;
    const dept = departments.find(
      (d: DepartmentOption) => d.id === departmentId,
    );
    const designation = dept?.designations?.find(
      (d: { id: string }) => d.id === id,
    );
    setValue("designationId", id, { shouldValidate: true });
    if (designation) {
      setValue("designation", designation.title, { shouldValidate: true });
      setValue("positionAppliedFor", designation.title, {
        shouldValidate: true,
      });
    }
  };

  // Get selected department's designations
  const getDesignationsForSelectedDepartment = () => {
    if (!departmentId) return [];
    const dept = departments.find(
      (d: DepartmentOption) => d.id === departmentId,
    );
    return dept?.designations || [];
  };

  // Get phone digits for personal phone
  const getPersonalPhoneDigits = () => {
    if (!personalPhoneNumber) return "";
    if (
      selectedPersonalCountry &&
      personalPhoneNumber.startsWith(selectedPersonalCountry.phoneCode)
    ) {
      return personalPhoneNumber.replace(selectedPersonalCountry.phoneCode, "");
    }
    return personalPhoneNumber;
  };

  // Get phone digits for emergency phone
  const getEmergencyPhoneDigits = () => {
    if (!emergencyPhoneNumber) return "";
    if (
      selectedEmergencyCountry &&
      emergencyPhoneNumber.startsWith(selectedEmergencyCountry.phoneCode)
    ) {
      return emergencyPhoneNumber.replace(
        selectedEmergencyCountry.phoneCode,
        "",
      );
    }
    return emergencyPhoneNumber;
  };

  return (
    <div className="space-y-8">
      {/* ================= ORGANIZATIONAL DETAILS ================= */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          Organizational Details
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* -------- DIVISION CODE (READ-ONLY) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Division Code <span className="  text-gray-700">*</span>
            </label>
            <div className="relative">
              <div className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
                {division?.productCode ||
                  candidate?.divisionCode ||
                  "Not available"}
              </div>
              {/* Hidden input for form submission */}
              <input
                type="hidden"
                {...register("divisionCode")}
                value={division?.productCode || candidate?.divisionCode || ""}
              />
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Auto-assigned based on your role
            </p>
          </div>

          {/* -------- SUBDIVISION CODE (READ-ONLY) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Subdivision Code <span className="  text-gray-700">*</span>
            </label>
            <div className="relative">
              <div className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
                {subdivision?.lobCode
                  ? subdivision.lobCode
                  : candidate?.subdivisionCode || "Not available"}
              </div>
              {/* Hidden input for form submission */}
              <input
                type="hidden"
                {...register("subdivisionCode")}
                value={subdivision?.lobCode || candidate?.subdivisionCode || ""}
              />
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Auto-assigned based on your role
            </p>
          </div>

          {/* -------- DEPARTMENT (dropdown from API) -------- */}
          <DepartmentDropdown
            departments={departments}
            value={departmentId || candidate?.departmentId || ""}
            onChange={handleDepartmentChange}
            label="Department"
            placeholder="Select department"
            required
            error={errors.departmentId?.message as string}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
            selectProps={register("departmentId", {
              required: "Department is required",
            })}
          />

          {/* -------- DESIGNATION (dropdown from API, filtered by department) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Designation <span className="  text-gray-700">*</span>
            </label>
            <select
              {...register("designationId", {
                required: "Designation is required",
              })}
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white ${
                errors.designationId ? "border-red-500" : "border-gray-300"
              }`}
              value={designationId || candidate?.designationId || ""}
              onChange={(e) => handleDesignationChange(e.target.value)}
              disabled={!departmentId && !candidate?.departmentId}
            >
              <option value="">Select designation</option>
              {getDesignationsForSelectedDepartment().map(
                (des: { id: string; title: string; level?: string }) => (
                  <option key={des.id} value={des.id}>
                    {des.title} {des.level ? `(${des.level})` : ""}
                  </option>
                ),
              )}
            </select>
            {errors.designationId && (
              <p className="text-red-500 text-sm mt-1">
                {errors.designationId.message as string}
              </p>
            )}
            {!departmentId && !candidate?.departmentId && (
              <p className="text-sm text-gray-500 mt-1">
                Please select a department first
              </p>
            )}
          </div>

          {/* -------- GRADE -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Grade <span className="  text-gray-700">*</span>
            </label>

            <select
              {...register("grade", {
                required: "Grade is required",
              })}
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white ${
                errors.grade ? "border-red-500" : "border-gray-300"
              }`}
            >
              <option value="">Select grade</option>
              <option value="Associate">Associate</option>
              <option value="Executive">Executive</option>
              <option value="Officer">Officer</option>
              <option value="Lead Administration">Lead Administration</option>
              <option value="Administrative Specialist">
                Administrative Specialist
              </option>
            </select>

            {errors.grade && (
              <p className="text-red-500 text-sm mt-1">
                {errors.grade.message as string}
              </p>
            )}
          </div>

          {/* -------- WORK EMAIL (OPTIONAL) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Work Email
            </label>
            <input
              type="email"
              {...register("workEmail")}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="Enter work email (optional)"
            />
            {errors.workEmail && (
              <p className="text-red-500 text-sm mt-1">
                {errors.workEmail.message as string}
              </p>
            )}
          </div>
        </div>
      </motion.div>

      {/* ================= EMPLOYMENT TYPE ================= */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
      >
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          Employment Details
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Employment Type <span className="  text-gray-700">*</span>
            </label>
            <select
              {...register("employmentType", {
                required: "Employment type is required",
              })}
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${
                errors.employmentType ? "border-red-500" : "border-gray-300"
              }`}
            >
              <option value="CONTRACT">Contract</option>
            </select>
            {errors.employmentType && (
              <p className="text-red-500 text-sm mt-1">
                {errors.employmentType.message as string}
              </p>
            )}
          </div>

          {/* -------- POSITION APPLIED FOR (READ-ONLY) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Position Applied For <span className="  text-gray-700">*</span>
            </label>
            <div className="relative">
              <div className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
                {watch("positionAppliedFor") ||
                  candidate?.positionAppliedFor ||
                  "Not available"}
              </div>
              {/* Hidden input for form submission */}
              <input
                type="hidden"
                {...register("positionAppliedFor", {
                  required: "Position applied for is required",
                })}
              />
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Auto-assigned based on the selected designation
            </p>
            {errors.positionAppliedFor && (
              <p className="text-red-500 text-sm mt-1">
                {errors.positionAppliedFor.message as string}
              </p>
            )}
          </div>
        </div>
      </motion.div>

      {/* ================= EMPLOYMENT DATES ================= */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.2 }}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Commencement Date <span className="  text-gray-700">*</span>
            </label>
            <DatePicker
              selected={
                commencementDate && !isNaN(new Date(commencementDate).getTime())
                  ? new Date(commencementDate)
                  : null
              }
              onChange={(date: Date | null) => {
                if (!date || isNaN(date.getTime())) return;

                const yyyy = date.getFullYear();
                const mm = String(date.getMonth() + 1).padStart(2, "0");
                const dd = String(date.getDate()).padStart(2, "0");

                setValue("commencementDate", `${yyyy}-${mm}-${dd}`, {
                  shouldValidate: true,
                });
              }}
              onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                if (!e) return;

                const input = e.target as HTMLInputElement | null;
                if (!input) return;

                const value = input.value;
                if (!value) return;

                const parts = value.split("/");
                if (parts.length !== 3) return;

                const [dd, mm, yyyy] = parts;

                if (dd.length === 2 && mm.length === 2 && yyyy.length === 4) {
                  const iso = `${yyyy}-${mm}-${dd}`;
                  const parsed = new Date(iso);

                  if (!isNaN(parsed.getTime())) {
                    setValue("commencementDate", iso, { shouldValidate: true });
                  }
                }
              }}
              minDate={new Date()}
              showYearDropdown
              showMonthDropdown
              dropdownMode="select"
              dateFormat="dd/MM/yyyy"
              placeholderText="Select commencement date"
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${
                errors.commencementDate ? "border-red-500" : "border-gray-300"
              }`}
            />

            {errors.commencementDate && (
              <p className="text-red-500 text-sm mt-1">
                {errors.commencementDate.message as string}
              </p>
            )}
          </div>

          {/* -------- CONTRACT PERIOD (Dropdown - not sent in form) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Contract Period <span className="  text-gray-700">*</span>
            </label>
            <select
              value={selectedContractPeriod}
              onChange={handleContractPeriodChange}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
              disabled={!commencementDate}
            >
              <option value="">Select contract period</option>
              {contractPeriodOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {agreementValidityYears && (
              <p className="text-xs text-gray-500 mt-1">
                Options are limited to your division agreement of{" "}
                {agreementValidityYears} year
                {agreementValidityYears > 1 ? "s" : ""}.
              </p>
            )}
            {!commencementDate && (
              <p className="text-xs text-gray-500 mt-1">
                Please select commencement date first
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Probation Period <span className="  text-gray-700">*</span>
            </label>

            <select
              {...register("probationPeriod", {
                required: "Probation period is required",
              })}
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white ${
                errors.probationPeriod ? "border-red-500" : "border-gray-300"
              }`}
            >
              <option value="">Select probation period</option>
              <option value="90">3 Months (90 days)</option>
              <option value="180">6 Months (180 days)</option>
              <option value="270">9 Months (270 days)</option>
            </select>

            {errors.probationPeriod && (
              <p className="text-red-500 text-sm mt-1">
                {errors.probationPeriod.message as string}
              </p>
            )}
          </div>
        </div>

        {/* Contract End Date - Read Only, calculated from contract period */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Contract End Date <span className="  text-gray-700">*</span>
            </label>
            <div className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
             {contractEndDate
  ? (() => {
      const date = new Date(contractEndDate);
      date.setDate(date.getDate() - 1);

      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    })()
  : "—"}
            </div>
            {/* Hidden input to store contractEndDate in form */}
            <input
              type="hidden"
              {...register("contractEndDate", {
                required: "Contract end date is required",
              })}
            />
            {errors.contractEndDate && (
              <p className="text-red-500 text-sm mt-1">
                {errors.contractEndDate.message as string}
              </p>
            )}
          </div>
        </div>
      </motion.div>

      {/* ================= WORK DETAILS (from subdivision – read-only) ================= */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.3 }}
      >
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          Work Schedule <span className="  text-gray-700">*</span>
        </h3>
        <p className="text-sm text-gray-500 mb-3">
          Select your work location and one or more shift times from the options
          configured for your subdivision.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2 md:col-span-2">
            <label className="block text-sm font-medium text-gray-700">
              Shift Time <span className="  text-gray-700">*</span>
            </label>
            <input
              type="hidden"
              {...register("shiftTime", {
                validate: (v) =>
                  parseShiftTimeValue(v).length > 0
                    ? true
                    : "Select at least one shift time",
              })}
            />
            <ShiftTimeMultiSelect
              options={subdivisionShiftTimes}
              value={shiftTime ?? ""}
              onChange={(next) =>
                setValue("shiftTime", next, { shouldValidate: true })
              }
              error={errors.shiftTime?.message as string | undefined}
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Work Location <span className="  text-gray-700">*</span>
            </label>
            <WorkLocationSelect
              options={subdivisionLocations}
              register={register}
              validate={validateWorkLocation}
              error={errors.workLocation?.message as string | undefined}
            />
          </div>
        </div>
      </motion.div>

      {/* Personal References, Previous Employments and Emergency Contacts are
          filled by the candidate (local: after offer letter acceptance, expat:
          after the General Contract is issued). */}
    </div>
  );
}
