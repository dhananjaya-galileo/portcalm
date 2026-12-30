"use client";

import { useEffect } from "react";
import {
  UseFormRegister,
  FieldErrors,
  UseFormSetValue,
  UseFormWatch,
} from "react-hook-form";
import type { Candidate } from "@/types/candidate";

interface CompensationInfoEditProps {
  register: UseFormRegister<any>;
  errors: FieldErrors<Candidate>;
  setValue?: UseFormSetValue<any>;
  watch?: UseFormWatch<any>;
}

type AllowanceType = "CONVEYANCE" | "ATTENDANCE" | "NIGHT_SHIFT" | "LANGUAGE";
type VariableType = "INCENTIVE" | "ATTENDANCE" | "CS_BONUS" | "POSITION_BONUS";

export default function CompensationInfoEdit({
  register,
  errors,
  setValue,
  watch,
}: CompensationInfoEditProps) {
  const isExpat =
    watch?.("employeeType") === "Expat" || Boolean(watch?.("isExpat"));

  // Clear EPF/ETF deduction
  useEffect(() => {
    if (setValue) {
      setValue("epfEtfDeduction", "");
    }
  }, [setValue]);
  // Get the current allowance types from form state
  const allowanceTypes = watch?.("allowanceTypes") || {};

  // Get selected allowance types from form state
  const selectedAllowances: AllowanceType[] = [];
  if (allowanceTypes.CONVEYANCE) selectedAllowances.push("CONVEYANCE");
  if (allowanceTypes.ATTENDANCE) selectedAllowances.push("ATTENDANCE");
  if (allowanceTypes.NIGHT_SHIFT) selectedAllowances.push("NIGHT_SHIFT");
  if (allowanceTypes.LANGUAGE) selectedAllowances.push("LANGUAGE");

  // Handle checkbox change
  const handleAllowanceChange = (type: AllowanceType, checked: boolean) => {
    if (!setValue) return;

    // Update the allowanceTypes in form state
    setValue(`allowanceTypes.${type}`, checked, { shouldValidate: true });

    // Clear the amount field when unchecking
    if (!checked) {
      setValue(`allowanceAmounts.${type}`, "", { shouldValidate: true });
    }
  };

  // Variable Types state
  const variableTypes = watch?.("variableTypes") || {};

  const selectedVariables: VariableType[] = [];
  if (variableTypes.INCENTIVE) selectedVariables.push("INCENTIVE");
  if (variableTypes.ATTENDANCE) selectedVariables.push("ATTENDANCE");
  if (variableTypes.CS_BONUS) selectedVariables.push("CS_BONUS");
  if (variableTypes.POSITION_BONUS) selectedVariables.push("POSITION_BONUS");

  const handleVariableChange = (type: VariableType, checked: boolean) => {
    if (!setValue) return;

    setValue(`variableTypes.${type}`, checked, { shouldValidate: true });

    if (!checked) {
      setValue(`variableAmounts.${type}`, "", { shouldValidate: true });
    }
  };


  // Validation function to prevent negative numbers
  const validateNonNegative = (value: string) => {
    if (!value) return true;
    const num = Number(value);
    if (isNaN(num)) return "Please enter a valid number";
    if (num < 0) return "Value cannot be negative";
    return true;
  };

  // Required field validation
  const validateRequired = (value: string) => {
    if (!value || value.trim() === "") {
      return "This field is required";
    }
    return true;
  };

  // Handle input change to prevent negative values at the input level
  const handleNumberInput = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: string,
  ) => {
    const value = e.target.value;
    if (value === "" || value === "-") {
      setValue?.(field, "");
      return;
    }
    const num = Number(value);
    if (!isNaN(num) && num >= 0) {
      setValue?.(field, value);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        {/* Basic Salary - Required */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Basic Salary <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-3.5 text-gray-500">USD</span>
            <input
              type="text"
              inputMode="numeric"
              {...register("basicSalary", {
                required: "Basic salary is required",
                pattern: {
                  value: /^[0-9,]*$/,
                  message: "Enter a valid amount",
                },
                validate: validateNonNegative,
              })}
              onKeyDown={(e) => {
                if (e.key === "-" || e.key === "e") {
                  e.preventDefault();
                }
              }}
              onChange={(e) => handleNumberInput(e, "basicSalary")}
              className={`w-full pl-12 px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.basicSalary ? "border-red-500" : "border-gray-300"
                }`}
              placeholder="50,000"
            />
          </div>
          {errors.basicSalary && (
            <p className="text-red-500 text-sm mt-1">
              {errors.basicSalary?.message as string}
            </p>
          )}
        </div>
        {/* Allowance Type Checkboxes */}
        <div className="space-y-3 col-span-full">
          <label className="block text-sm font-medium text-gray-700">
            Allowance Types
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("allowanceTypes.CONVEYANCE")}
                onChange={(e) =>
                  handleAllowanceChange("CONVEYANCE", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">Conveyance</span>
            </label>
            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("allowanceTypes.ATTENDANCE")}
                onChange={(e) =>
                  handleAllowanceChange("ATTENDANCE", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">Attendance</span>
            </label>
            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("allowanceTypes.NIGHT_SHIFT")}
                onChange={(e) =>
                  handleAllowanceChange("NIGHT_SHIFT", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">Night Shift</span>
            </label>
            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("allowanceTypes.LANGUAGE")}
                onChange={(e) =>
                  handleAllowanceChange("LANGUAGE", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">Language</span>
            </label>
          </div>
        </div>
        {/* Dynamic Allowance Input Fields */}
        {selectedAllowances.length > 0 && (
          <div className="col-span-full space-y-4">
            <h4 className="text-sm font-medium text-gray-700">
              Allowance Amounts
            </h4>
            <div className="grid md:grid-cols-2 gap-4">
              {selectedAllowances.includes("CONVEYANCE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Conveyance Allowance (USD){" "}
                    <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("allowanceAmounts.CONVEYANCE", {
                        required:
                          "Conveyance allowance amount is required when selected",
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "allowanceAmounts.CONVEYANCE")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.allowanceAmounts?.CONVEYANCE
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="5,000"
                    />
                  </div>
                  {errors.allowanceAmounts?.CONVEYANCE && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.allowanceAmounts?.CONVEYANCE?.message as string}
                    </p>
                  )}
                </div>
              )}

              {selectedAllowances.includes("ATTENDANCE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Attendance Allowance (USD){" "}
                    <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("allowanceAmounts.ATTENDANCE", {
                        required:
                          "Attendance allowance amount is required when selected",
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "allowanceAmounts.ATTENDANCE")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.allowanceAmounts?.ATTENDANCE
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="3,000"
                    />
                  </div>
                  {errors.allowanceAmounts?.ATTENDANCE && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.allowanceAmounts?.ATTENDANCE?.message as string}
                    </p>
                  )}
                </div>
              )}

              {selectedAllowances.includes("NIGHT_SHIFT") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Night Shift Allowance (USD){" "}
                    <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("allowanceAmounts.NIGHT_SHIFT", {
                        required:
                          "Night shift allowance amount is required when selected",
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "allowanceAmounts.NIGHT_SHIFT")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.allowanceAmounts?.NIGHT_SHIFT
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="8,000"
                    />
                  </div>
                  {errors.allowanceAmounts?.NIGHT_SHIFT && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.allowanceAmounts?.NIGHT_SHIFT?.message as string}
                    </p>
                  )}
                </div>
              )}

              {selectedAllowances.includes("LANGUAGE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Language Allowance (USD){" "}
                    <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("allowanceAmounts.LANGUAGE", {
                        required:
                          "Language allowance amount is required when selected",
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "allowanceAmounts.LANGUAGE")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition ${errors.allowanceAmounts?.LANGUAGE
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="4,000"
                    />
                  </div>
                  {errors.allowanceAmounts?.LANGUAGE && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.allowanceAmounts?.LANGUAGE?.message as string}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
        {/* Variable Type Checkboxes */}
        <div className="space-y-3 col-span-full">
          <label className="block text-sm font-medium text-gray-700">
            Variable
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("variableTypes.INCENTIVE")}
                onChange={(e) =>
                  handleVariableChange("INCENTIVE", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">Incentive</span>
            </label>

            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("variableTypes.ATTENDANCE")}
                onChange={(e) =>
                  handleVariableChange("ATTENDANCE", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">Attendance</span>
            </label>

            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("variableTypes.CS_BONUS")}
                onChange={(e) =>
                  handleVariableChange("CS_BONUS", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">CS Bonus</span>
            </label>

            <label className="inline-flex items-center">
              <input
                type="checkbox"
                {...register("variableTypes.POSITION_BONUS")}
                onChange={(e) =>
                  handleVariableChange("POSITION_BONUS", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span className="ml-2 text-gray-700">Position Bonus</span>
            </label>
          </div>
        </div>
        {/* Dynamic Variable Amount Fields */}
        {selectedVariables.length > 0 && (
          <div className="col-span-full space-y-4">
            <h4 className="text-sm font-medium text-gray-700">
              Variable Amounts
            </h4>
            <div className="grid md:grid-cols-2 gap-4">
              {selectedVariables.includes("INCENTIVE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Incentive (USD) <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("variableAmounts.INCENTIVE", {
                        required: "Incentive amount is required when selected",
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "variableAmounts.INCENTIVE")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg ${errors.variableAmounts?.INCENTIVE
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="5,000"
                    />
                  </div>
                  {errors.variableAmounts?.INCENTIVE && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.variableAmounts?.INCENTIVE?.message as string}
                    </p>
                  )}
                </div>
              )}

              {selectedVariables.includes("ATTENDANCE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Attendance (USD) <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("variableAmounts.ATTENDANCE", {
                        required: "Attendance amount is required when selected",
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "variableAmounts.ATTENDANCE")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg ${errors.variableAmounts?.ATTENDANCE
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="3,000"
                    />
                  </div>
                  {errors.variableAmounts?.ATTENDANCE && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.variableAmounts?.ATTENDANCE?.message as string}
                    </p>
                  )}
                </div>
              )}

              {selectedVariables.includes("CS_BONUS") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    CS Bonus (USD) <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("variableAmounts.CS_BONUS", {
                        required: "CS Bonus amount is required when selected",
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "variableAmounts.CS_BONUS")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg ${errors.variableAmounts?.CS_BONUS
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="4,000"
                    />
                  </div>
                  {errors.variableAmounts?.CS_BONUS && (
                    <p className="text-red-500 text-sm mt-1">
                      {errors.variableAmounts?.CS_BONUS?.message as string}
                    </p>
                  )}
                </div>
              )}

              {selectedVariables.includes("POSITION_BONUS") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Position Bonus (USD){" "}
                    <span className="text-gray-700">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      {...register("variableAmounts.POSITION_BONUS", {
                        required:
                          "Position Bonus amount is required when selected",
                        validate: validateNonNegative,
                      })}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) =>
                        handleNumberInput(e, "variableAmounts.POSITION_BONUS")
                      }
                      className={`w-full pl-12 px-4 py-3 border rounded-lg ${errors.variableAmounts?.POSITION_BONUS
                          ? "border-red-500"
                          : "border-gray-300"
                        }`}
                      placeholder="6,000"
                    />
                  </div>
                  {errors.variableAmounts?.POSITION_BONUS && (
                    <p className="text-red-500 text-sm mt-1">
                      {
                        errors.variableAmounts?.POSITION_BONUS
                          ?.message as string
                      }
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
        {/* Currency Type - Optional */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Currency Type
          </label>
          <input
            type="text"
            {...register("currencyType")}
            value="USD"
            disabled
            className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700 cursor-not-allowed"
          />
          {errors.currencyType && (
            <p className="text-red-500 text-sm">
              {errors.currencyType?.message as string}
            </p>
          )}
        </div>
      </div>

      <div className="bg-blue-50 p-4 rounded-lg">
        <h4 className="font-medium text-blue-800 mb-2">Payroll Information</h4>
        <p className="text-sm text-blue-700">
          Salary will be credited on or before the 10th of the following month. EPF and ETF contributions
          will be automatically deducted in accordance with the applicable government regulations.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-4 text-xs text-blue-600">
          <div>
            <strong>Salary Components:</strong>
            <ul className="mt-1 space-y-1">
              <li>• Basic Salary (Required)</li>
              <li>• Allowances (Required if selected)</li>
            </ul>
          </div>
          <div>
            <strong>Deductions:</strong>
            <ul className="mt-1 space-y-1">
              <li>• EPF (Employee)</li>
              <li>• ETF (Employee)</li>
              <li>• PAYE Tax</li>
              <li>• Stamp Duty</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
