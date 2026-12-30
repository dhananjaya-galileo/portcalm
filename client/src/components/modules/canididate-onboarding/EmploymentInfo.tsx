
"use client";

import { motion } from "framer-motion";
// import { extractLobNumber } from "@/utils/lob-code";
import { useAuthStore } from "../../../store/auth/auth.store";
import { useEffect, useMemo, useState } from "react";
import { getCountriesWithPhoneCodes, CountryData } from "@/utils/countries";
import { parsePhoneNumberFromString, CountryCode } from "libphonenumber-js/max";
import DatePicker from "react-datepicker";
import { useDepartments, type DepartmentOption } from "@/hooks/useDepartments";
import DepartmentDropdown from "@/components/common/DepartmentDropdown";
import { getDepartments } from "@/api/onboarding-division";
import { formatDepartmentName } from "@/utils/slug-id";
import ShiftTimeMultiSelect from "./ShiftTimeMultiSelect";
import WorkLocationSelect from "./WorkLocationSelect";
import { joinShiftTimes, parseShiftTimeValue } from "@/utils/shift-time";
import { getSubdivisionLocationOptions } from "@/utils/subdivision-location";
import {
  getContractPeriodOptions,
  parseAgreementValidityYears,
} from "@/lib/bulk-onboarding/employmentUtils";

export type { DepartmentOption };

export default function EmploymentInfoStep({
  register,
  errors,
  watch,
  setValue,
  employeeType,
}: any) {
  const user = useAuthStore((state) => state.auth?.user);
  const divisionData = user?.getDivisionDetails ?? [];
  const { departments: allDepartments } = useDepartments();

  const EXPAT_HIDDEN_DEPARTMENTS = ["Security_&_Safety", "Facilities", "General"];
  const departments =
    employeeType === "Expat"
      ? allDepartments.filter((d) => !EXPAT_HIDDEN_DEPARTMENTS.includes(d.name))
      : allDepartments;

  // Get countries data
  const countriesWithCodes = getCountriesWithPhoneCodes();

  // State for phone validation
  const [personalPhoneError, setPersonalPhoneError] = useState<string | null>(
    null
  );
  const [isPersonalPhoneValidated, setIsPersonalPhoneValidated] =
    useState(false);
  const [selectedPersonalCountry, setSelectedPersonalCountry] =
    useState<CountryData>(
      countriesWithCodes.find((c) => c.code === "LK") || countriesWithCodes[0]
    );

  const [emergencyPhoneError, setEmergencyPhoneError] = useState<string | null>(
    null
  );
  const [isEmergencyPhoneValidated, setIsEmergencyPhoneValidated] =
    useState(false);
  const [selectedEmergencyCountry, setSelectedEmergencyCountry] =
    useState<CountryData>(
      countriesWithCodes.find((c) => c.code === "LK") || countriesWithCodes[0]
    );

  // Get the single division and subdivision (assuming there's always 1)
  const division = divisionData[0];
  const subdivision = division?.subdivisions?.[0];

  // Subdivision shift time: may be string or array from API – keep all options for the dropdown
  const subdivisionShiftTimes = useMemo<string[]>(() => {
    if (subdivision?.shiftTime == null) return [];
    if (Array.isArray(subdivision.shiftTime)) return subdivision.shiftTime.filter(Boolean);
    return subdivision.shiftTime ? [String(subdivision.shiftTime)] : [];
  }, [subdivision?.shiftTime]);
  const subdivisionLocations = useMemo(
    () => getSubdivisionLocationOptions(subdivision?.location),
    [subdivision?.location]
  );
  const agreementValidityPeriod = division?.agreementValidityPeriod ?? null;
  const contractPeriodOptions = useMemo(
    () => getContractPeriodOptions(employeeType, agreementValidityPeriod),
    [employeeType, agreementValidityPeriod],
  );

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
  const personalPhoneNumber = watch("personalPhoneNumber");
  const emergencyPhoneNumber = watch("emergencyPhoneNumber");
  const personalEmail = watch("personalEmail");
  const workEmail = watch("workEmail");
  const workLocation = watch("workLocation");
  const shiftTimeValue = watch("shiftTime");
  const grade = watch("grade");
  const commencementDate = watch("commencementDate");
  const contractPeriod = watch("contractPeriod");

  // Phone validation function
  const validatePhoneNumber = (
    value: string,
    countryCode: CountryCode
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
        countryCode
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

  // Email validation function
  const validateEmail = (value: string): string | true => {
    if (!value || value.trim() === "") return true; // Make it optional

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(value)) {
      return "Please enter a valid email address";
    }

    return true;
  };

  // Required field validation
  const validateRequired = (value: string): string | true => {
    if (!value || value.trim() === "") return "This field is required";
    return true;
  };

  // Optional field validation - no validation for optional fields
  const validateOptional = (value: string): string | true => {
    return true; // Always pass validation
  };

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
        selectedPersonalCountry.code as CountryCode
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
        selectedEmergencyCountry.code as CountryCode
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

      // Auto-select when only one shift option exists
      if (subdivisionShiftTimes.length === 1) {
        setValue("shiftTime", joinShiftTimes(subdivisionShiftTimes), {
          shouldValidate: true,
        });
      }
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
    }
  }, [
    division,
    subdivision,
    subdivisionShiftTimes,
    subdivisionLocations,
    workLocation,
    setValue,
  ]);

  // Calculate and set contract end date based on commencement date and contract period
  useEffect(() => {
    if (commencementDate && contractPeriod) {
      const commencement = new Date(commencementDate);

      if (isNaN(commencement.getTime())) return;

      let endDate = new Date(commencement);

      // Calculate end date based on selected period
      switch (contractPeriod) {
        case "6":
          endDate.setMonth(endDate.getMonth() + 6);
          break;
        case "12":
          endDate.setFullYear(endDate.getFullYear() + 1);
          break;
        case "24":
          endDate.setFullYear(endDate.getFullYear() + 2);
          break;
        case "36":
          endDate.setFullYear(endDate.getFullYear() + 3);
          break;
        case "48":
          endDate.setFullYear(endDate.getFullYear() + 4);
          break;
        default:
          // Handle other cases if needed
          break;
      }

      // Format date as YYYY-MM-DD for input[type="date"]
      const formattedEndDate = endDate.toISOString().split("T")[0];
      setValue("contractEndDate", formattedEndDate, {
        shouldValidate: true,
      });
    }
  }, [commencementDate, contractPeriod, setValue]);

  // Contract period validation
  const validateContractPeriod = (value: string): string | true => {
    if (!value || value.trim() === "") return "Contract period is required";
    const allowed = contractPeriodOptions.map((o) => o.value);
    if (!allowed.includes(value)) {
      const maxYears = parseAgreementValidityYears(agreementValidityPeriod);
      if (maxYears) {
        return `Contract period must be up to ${maxYears} year${maxYears > 1 ? "s" : ""} for your division`;
      }
      return "Invalid contract period for this employee type";
    }
    return true;
  };

  // Function to handle department change
  const handleDepartmentChange = (id: string) => {
    const dept = departments.find((d) => d.id === id);
    setValue("departmentId", id, { shouldValidate: true });
    if (dept) {
      setValue("department", dept.name, { shouldValidate: true });
    }
    // Clear designation and position when department changes
    setValue("designationId", "", { shouldValidate: true });
    setValue("designation", "", { shouldValidate: true });
    setValue("positionAppliedFor", "", { shouldValidate: true });
  };

  // Function to handle designation change
  const handleDesignationChange = (id: string) => {
    if (!departmentId) return;

    const dept = departments.find((d) => d.id === departmentId);
    const designation = dept?.designations?.find((d) => d.id === id);
    setValue("designationId", id, { shouldValidate: true });
    if (designation) {
      setValue("designation", designation.title, { shouldValidate: true });
      setValue("positionAppliedFor", designation.title, { shouldValidate: true });
    }
  };

  // Get selected department's designations
  const getDesignationsForSelectedDepartment = () => {
    if (!departmentId) return [];
    const dept = departments.find((d) => d.id === departmentId);
    return dept?.designations || [];
  };

//show contract end date 1 day before
  const contractEndDate = watch("contractEndDate");

const displayContractEndDate = contractEndDate
  ? (() => {
      const date = new Date(contractEndDate);
      date.setDate(date.getDate() - 1);
      return date.toISOString().split("T")[0]; // YYYY-MM-DD
    })()
  : "";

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
              Division Code *
            </label>
            <div className="relative">
              <div className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
                {division?.productCode || "Not available"}
              </div>
              {/* Hidden input for form submission */}
              <input
                type="hidden"
                {...register("divisionCode")}
                value={division?.productCode || ""}
              />
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Auto-assigned based on your role
            </p>
          </div>

          {/* -------- SUBDIVISION CODE (READ-ONLY) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Subdivision Code *
            </label>
            <div className="relative">
              <div className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
                {subdivision?.lobCode
                  ? subdivision.lobCode
                  : "Not available"}
              </div>
              {/* Hidden input for form submission */}
              <input
                type="hidden"
                {...register("subdivisionCode")}
                value={subdivision?.lobCode || ""}
              />
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Auto-assigned based on your role
            </p>
          </div>

          {/* -------- DEPARTMENT (dropdown from API) -------- */}
          <DepartmentDropdown
            departments={departments}
            value={departmentId || ""}
            onChange={handleDepartmentChange}
            label="Department"
            placeholder="Select department"
            required
            error={errors.departmentId?.message as string}
            selectProps={register("departmentId", {
              required: "Department is required",
            })}
          />

          {/* -------- DESIGNATION (dropdown from API, filtered by department) -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Designation *
            </label>
            <select
              {...register("designationId", {
                required: "Designation is required",
              })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
              value={designationId || ""}
              onChange={(e) => handleDesignationChange(e.target.value)}
              disabled={!departmentId}
            >
              <option value="">Select designation</option>
              {getDesignationsForSelectedDepartment().map((des) => (
                <option key={des.id} value={des.id}>
                  {des.title} {des.level ? `(${des.level})` : ""}
                </option>
              ))}
            </select>
            {errors.designationId && (
              <p className="text-red-500 text-sm mt-1">
                {errors.designationId.message}
              </p>
            )}
            {!departmentId && (
              <p className="text-sm text-gray-500 mt-1">
                Please select a department first
              </p>
            )}
          </div>

          {/* -------- GRADE -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Grade *
            </label>

            <select
              {...register("grade", {
                required: "Grade is required",
              })}
              defaultValue=""
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
            >
              <option value="" disabled>
                Select grade
              </option>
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
                {errors.grade.message}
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
              {...register("workEmail", {
                validate: validateEmail,
              })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="Enter work email (optional)"
            />
            {errors.workEmail && (
              <p className="text-red-500 text-sm mt-1">
                {errors.workEmail.message}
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
              Employment Type *
            </label>
            <select
              {...register("employmentType", {
                required: "Employment type is required",
                validate: validateRequired,
              })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            >
              <option value="CONTRACT">Contract</option>
            </select>
            {errors.employmentType && (
              <p className="text-red-500 text-sm mt-1">
                {errors.employmentType.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Position Applied For *
            </label>
            <input
              {...register("positionAppliedFor", {
                required: "Position applied for is required",
                validate: validateRequired,
              })}
              readOnly={!!designationId}
              className={`w-full px-4 py-3 border border-gray-300 rounded-lg transition ${
                designationId
                  ? "bg-gray-50 text-gray-700 cursor-not-allowed"
                  : "focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              }`}
              placeholder="e.g. Software Engineer"
            />
            {designationId && (
              <p className="text-sm text-gray-500 mt-1">
                Auto-filled from designation
              </p>
            )}
            {errors.positionAppliedFor && (
              <p className="text-red-500 text-sm mt-1">
                {errors.positionAppliedFor.message}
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
              Commencement Date *
            </label>
            <DatePicker
              selected={
                watch("commencementDate") &&
                  !isNaN(new Date(watch("commencementDate")).getTime())
                  ? new Date(watch("commencementDate"))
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
                    const minDate = new Date();
                    minDate.setHours(0, 0, 0, 0);
                    minDate.setDate(minDate.getDate() + (employeeType === "Expat" ? 14 : 0));

                    if (parsed < minDate) {
                      input.value = "";
                      setValue("commencementDate", "", { shouldValidate: true });
                      return;
                    }

                    setValue("commencementDate", iso, { shouldValidate: true });
                  }
                }
              }}
              minDate={(() => { const d = new Date(); d.setDate(d.getDate() + (employeeType === "Expat" ? 14 : 0)); return d; })()}
              showYearDropdown
              showMonthDropdown
              dropdownMode="select"
              dateFormat="dd/MM/yyyy"
              placeholderText="Select commencement date"
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.commencementDate ? "border-red-300" : "border-gray-300"
                }`}
            />

            {errors.commencementDate && (
              <p className="text-red-500 text-sm mt-1">
                {errors.commencementDate.message}
              </p>
            )}
          </div>

          {/* -------- CONTRACT PERIOD -------- */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Contract Period *
            </label>
            <select
              {...register("contractPeriod", {
                required: "Contract period is required",
                validate: validateContractPeriod,
              })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
              defaultValue=""
            >
              <option value="" disabled>
                Select contract period
              </option>
              {contractPeriodOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {agreementValidityPeriod && (
              <p className="text-xs text-gray-500 mt-1">
                Options are limited to your division agreement of{" "}
                {parseAgreementValidityYears(agreementValidityPeriod)} year
                {(parseAgreementValidityYears(agreementValidityPeriod) ?? 0) > 1
                  ? "s"
                  : ""}
                .
              </p>
            )}
            {errors.contractPeriod && (
              <p className="text-red-500 text-sm mt-1">
                {errors.contractPeriod.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Probation Period *
            </label>

            <select
              {...register("probationPeriod")}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
              defaultValue=""
            >
              <option value="">Select probation period</option>
              <option value="90">3 Months (90 days)</option>
              <option value="180">6 Months (180 days)</option>
              <option value="270">9 Months (270 days)</option>
            </select>

            {errors.probationPeriod && (
              <p className="text-red-500 text-sm mt-1">
                {errors.probationPeriod.message}
              </p>
            )}
          </div>
        </div>

        {/* Hidden input for Contract End Date (calculated) */}
        <input type="hidden" {...register("contractEndDate")} />

        {/* Display calculated contract end date (optional) */}
        {contractEndDate && (
  <div className="mt-4 p-3 bg-blue-50 rounded-lg">
    <p className="text-sm text-blue-700">
      Contract End Date:{" "}
      <span className="font-medium">{displayContractEndDate}</span>
    </p>
  </div>
)}
      </motion.div>

      {/* ================= WORK DETAILS (from subdivision – read-only) ================= */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.3 }}
      >
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          Work Schedule *
        </h3>
        <p className="text-sm text-gray-500 mb-3">
          Select your work location and one or more shift times from the options
          configured for your subdivision.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2 md:col-span-2">
            <label className="block text-sm font-medium text-gray-700">
              Shift Time *
            </label>
            <input
              type="hidden"
              {...register("shiftTime", {
                validate: (v: string) =>
                  parseShiftTimeValue(v).length > 0
                    ? true
                    : "Select at least one shift time",
              })}
            />
            <ShiftTimeMultiSelect
              options={subdivisionShiftTimes}
              value={shiftTimeValue ?? ""}
              onChange={(next) =>
                setValue("shiftTime", next, { shouldValidate: true })
              }
              error={errors.shiftTime?.message as string | undefined}
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Work Location *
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
