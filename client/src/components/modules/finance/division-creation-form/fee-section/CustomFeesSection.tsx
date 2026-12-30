"use client";

import { ChevronDown, Plus, Trash2 } from "lucide-react";
import {
  DivisionForm,
  PERIODICITY_OPTIONS,
} from "@/types/division-create-form";

interface CustomFeesSectionProps {
  form: DivisionForm;
  onCustomFeeUpdate: (id: string | undefined, updates: any) => void;
  onCustomFeeAdd: () => void;
  onCustomFeeRemove: (id: string) => void;
}

export default function CustomFeesSection({
  form,
  onCustomFeeUpdate,
  onCustomFeeAdd,
  onCustomFeeRemove,
}: CustomFeesSectionProps) {
  // Get all custom fees
  const customFees = form.feeTypes.filter((f) => f.isCustom);

  // Helper function to format periodicity for display
  const formatPeriodicityForDisplay = (periodicity: string): string => {
    if (!periodicity) return "One Time";

    // Convert from "ONE_TIME" to "One Time"
    return periodicity
      .toLowerCase()
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  // Helper function to format periodicity for storage
  const formatPeriodicityForStorage = (periodicity: string): string => {
    if (!periodicity) return "ONE_TIME";

    // Convert from "One Time" to "ONE_TIME"
    return periodicity.toUpperCase().replace(/\s+/g, "_");
  };

  // Enhanced Select Component
  const EnhancedSelect = ({
    value,
    onChange,
    options,
    className = "",
    disabled = false,
  }: {
    value: string;
    onChange: (value: string) => void;
    options: string[];
    className?: string;
    disabled?: boolean;
  }) => (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`
          w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg 
          focus:ring-2 focus:ring-blue-500 focus:border-blue-500 
          appearance-none bg-white cursor-pointer transition-all
          hover:border-gray-400
          ${disabled ? "bg-gray-50 cursor-not-allowed opacity-75" : ""}
          ${className}
        `}
      >
        {options.map((period) => (
          <option key={period} value={period}>
            {period}
          </option>
        ))}
      </select>
      <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500 pointer-events-none" />
    </div>
  );

  // Handle custom fee creation if none exist
  if (customFees.length === 0) {
    return (
      <div className="pt-6 border-t border-gray-200">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-gray-900 mb-1">
            Custom Fees
          </h3>
          <p className="text-gray-500 text-sm">
            Add optional custom fees for your division
          </p>
        </div>

        <button
          type="button"
          onClick={onCustomFeeAdd}
          className="flex items-center justify-center gap-2 px-4 py-3.5 w-full border-2 border-gray-300 border-dashed rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-all duration-200 group"
        >
          <Plus className="h-4 w-4 text-gray-400 group-hover:text-blue-500" />
          <span className="text-sm font-medium text-gray-700 group-hover:text-blue-600">
            Add Custom Fee
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="pt-6 border-t border-gray-200">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-base font-semibold text-gray-900 mb-1">
            Custom Fees
          </h3>
          <p className="text-gray-500 text-sm">
            Optional custom fees for your division
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCustomFeeAdd}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-all duration-200 border border-transparent hover:border-blue-200"
          >
            <Plus className="h-4 w-4" />
            Add Another
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {customFees.map((customFee, index) => {
          // Check if amount has been explicitly set (not just default 0)
          const hasAmountBeenSet = customFee.amount !== undefined && customFee.amount !== 0;
          const hasNameBeenSet = customFee.type?.trim() || customFee.name?.trim() || customFee.feeName?.trim();
          
          // Determine if validation should show
          const showNameValidation = hasAmountBeenSet && !hasNameBeenSet;
          const showPeriodicityValidation = hasAmountBeenSet && !customFee.periodicity;

          return (
            <div
              key={customFee.id}
              className="p-5 border border-gray-200 rounded-xl bg-white shadow-sm hover:shadow-md transition-shadow duration-200 relative group"
            >
              {/* Always show delete button */}
              <button
                type="button"
                onClick={() => onCustomFeeRemove(customFee.id!)}
                className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors duration-150 opacity-0 group-hover:opacity-100 focus:opacity-100"
                title="Remove custom fee"
              >
                <Trash2 className="h-4 w-4" />
              </button>

              {/* Fallback: Show delete button on mobile or when not hovering */}
              <button
                type="button"
                onClick={() => onCustomFeeRemove(customFee.id!)}
                className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors duration-150 md:hidden"
                title="Remove custom fee"
              >
                <Trash2 className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-2.5 mb-4">
                <div className="flex items-center justify-center w-7 h-7 bg-blue-100 text-blue-600 rounded-lg text-sm font-semibold">
                  {index + 1}
                </div>
                <h4 className="text-sm font-semibold text-gray-900">
                  Custom Fee #{index + 1}
                  {showNameValidation && (
                    <span className="ml-2 text-xs text-red-500">(Name required)</span>
                  )}
                </h4>
              </div>

              <div className="space-y-4">
                {/* Fee Name */}
                <div>
                  <label className="text-xs font-medium text-gray-700 mb-2 block">
                    Fee Name {hasAmountBeenSet && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    type="text"
                    value={
                      customFee.feeName || customFee.type || customFee.name || ""
                    }
                    onChange={(e) =>
                      onCustomFeeUpdate(customFee.id, {
                        type: e.target.value,
                        name: e.target.value,
                        feeName: e.target.value,
                      })
                    }
                    className={`w-full px-3 py-2.5 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all hover:border-gray-400 ${
                      showNameValidation
                        ? "border-red-300 bg-red-50"
                        : "border-gray-300"
                    }`}
                    placeholder="e.g., Platform Setup Fee"
                  />
                  {hasAmountBeenSet && (
                    <p className="text-xs text-gray-500 mt-1">
                      Name is required when amount is greater than 0
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Currency Type */}
                  <div>
                    <label className="text-xs font-medium text-gray-700 mb-2 block">
                      Currency Type
                    </label>
                    <div className="flex border border-gray-300 rounded-lg overflow-hidden w-full shadow-sm">
                      <button
                        type="button"
                        onClick={() =>
                          onCustomFeeUpdate(customFee.id, {
                            currencyType: "USD",
                          })
                        }
                        className={`px-4 py-2.5 text-sm font-medium transition-all flex-1 ${
                          (customFee.currencyType || "USD") === "USD"
                            ? "bg-blue-600 text-white shadow-inner"
                            : "bg-white text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        USD ($)
                      </button>
                      <div className="w-px bg-gray-300" />
                      <button
                        type="button"
                        onClick={() =>
                          onCustomFeeUpdate(customFee.id, {
                            currencyType: "PERCENTAGE",
                          })
                        }
                        className={`px-4 py-2.5 text-sm font-medium transition-all flex-1 ${
                          customFee.currencyType === "PERCENTAGE"
                            ? "bg-blue-600 text-white shadow-inner"
                            : "bg-white text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        Percentage (%)
                      </button>
                    </div>
                  </div>

                  {/* Amount */}
                  <div>
                    <label className="text-xs font-medium text-gray-700 mb-2 block">
                      Amount
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step={
                          customFee.currencyType === "PERCENTAGE" ? "0.1" : "0.01"
                        }
                        max={
                          customFee.currencyType === "PERCENTAGE"
                            ? "100"
                            : undefined
                        }
                        value={customFee.amount || 0}
                        onChange={(e) => {
                          const newAmount = Number(e.target.value);
                          onCustomFeeUpdate(customFee.id, {
                            amount: newAmount,
                            // Clear periodicity if amount is set back to 0
                            ...(newAmount === 0 ? { periodicity: undefined } : {})
                          });
                        }}
                        className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all hover:border-gray-400 pr-10"
                      />
                      <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 text-sm font-medium">
                        {customFee.currencyType === "USD" ? "$" : "%"}
                      </span>
                    </div>
                    {customFee.currencyType === "PERCENTAGE" && customFee.amount > 100 && (
                      <p className="text-xs text-red-500 mt-1">
                        Percentage cannot exceed 100%
                      </p>
                    )}
                  </div>
                </div>

                {/* Periodicity */}
                <div>
                  <label className="text-xs font-medium text-gray-700 mb-2 block">
                    Periodicity {hasAmountBeenSet && <span className="text-red-500">*</span>}
                  </label>
                  <EnhancedSelect
                    value={formatPeriodicityForDisplay(
                      customFee.periodicity || "One Time"
                    )}
                    onChange={(value) =>
                      onCustomFeeUpdate(customFee.id, {
                        periodicity: formatPeriodicityForStorage(value),
                      })
                    }
                    options={PERIODICITY_OPTIONS}
                    disabled={!hasAmountBeenSet}
                  />
                  {!hasAmountBeenSet && (
                    <p className="text-xs text-gray-500 mt-1">
                      Periodicity is only required when amount is greater than 0
                    </p>
                  )}
                  {showPeriodicityValidation && (
                    <p className="text-xs text-red-500 mt-1">
                      Periodicity is required when amount is greater than 0
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Optional note at the bottom */}
      <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded-lg">
        <p className="text-xs text-gray-600">
          <strong>Note:</strong> Custom fees are optional. If you add a custom fee with an amount greater than 0, 
          both the fee name and periodicity become required. Fees with 0 amount can be left with optional fields.
        </p>
      </div>
    </div>
  );
}