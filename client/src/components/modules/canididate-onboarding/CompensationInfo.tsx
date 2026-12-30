import { useEffect } from "react";
import {
  UseFormRegister,
  FieldErrors,
  UseFormSetValue,
  UseFormWatch,
} from "react-hook-form";
import { EmployeeOnboardingForm } from "@/types/candidate-onboarding-form";

interface CompensationInfoStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors<EmployeeOnboardingForm>;
  setValue?: UseFormSetValue<any>;
  watch?: UseFormWatch<any>;
}

type AllowanceType = "CONVEYANCE" | "ATTENDANCE" | "NIGHT_SHIFT" | "LANGUAGE";
type VariableType = "INCENTIVE" | "ATTENDANCE" | "CS_BONUS" | "POSITION_BONUS";

export default function CompensationInfoStep({
  register,
  errors,
  setValue,
  watch,
}: CompensationInfoStepProps) {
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

  // console.log(banks);

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        {/* Basic Salary - Optional */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Basic Salary (USD) *
          </label>
          <div className="relative">
            <span className="absolute left-3 top-3.5 text-gray-500">USD</span>
            <input
              type="number"
              {...register("basicSalary", {
                pattern: {
                  value: /^[0-9,]*$/,
                  message: "Enter a valid salary amount",
                },
              })}
              onWheel={(e) => {
                (e.target as HTMLInputElement).blur();
              }}
              className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="1000"
            />
          </div>
          {errors.basicSalary && (
            <p className="text-red-500 text-sm">
              {errors.basicSalary?.message}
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
                    Conveyance Allowance (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("allowanceAmounts.CONVEYANCE", {
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                      })}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="5,000"
                    />
                  </div>
                </div>
              )}

              {selectedAllowances.includes("ATTENDANCE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Attendance Allowance (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("allowanceAmounts.ATTENDANCE", {
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                      })}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="3,000"
                    />
                  </div>
                </div>
              )}

              {selectedAllowances.includes("NIGHT_SHIFT") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Night Shift Allowance (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("allowanceAmounts.NIGHT_SHIFT", {
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                      })}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="8,000"
                    />
                  </div>
                </div>
              )}

              {selectedAllowances.includes("LANGUAGE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Language Allowance (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("allowanceAmounts.LANGUAGE", {
                        pattern: {
                          value: /^[0-9,]*$/,
                          message: "Enter a valid amount",
                        },
                      })}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="4,000"
                    />
                  </div>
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
                    Incentive (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("variableAmounts.INCENTIVE")}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg"
                      placeholder="5,000"
                    />
                  </div>
                </div>
              )}

              {selectedVariables.includes("ATTENDANCE") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Attendance (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("variableAmounts.ATTENDANCE")}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg"
                      placeholder="3,000"
                    />
                  </div>
                </div>
              )}

              {selectedVariables.includes("CS_BONUS") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    CS Bonus (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("variableAmounts.CS_BONUS")}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg"
                      placeholder="4,000"
                    />
                  </div>
                </div>
              )}

              {selectedVariables.includes("POSITION_BONUS") && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Position Bonus (USD)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3.5 text-gray-500">
                      USD
                    </span>
                    <input
                      type="number"
                      {...register("variableAmounts.POSITION_BONUS")}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      className="w-full pl-12 px-4 py-3 border border-gray-300 rounded-lg"
                      placeholder="6,000"
                    />
                  </div>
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
              {errors.currencyType?.message}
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
              <li>• Basic Salary (Optional)</li>
              {/* <li>• Appointment Basic Salary *</li> */}
              <li>• Allowances (Optional)</li>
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
