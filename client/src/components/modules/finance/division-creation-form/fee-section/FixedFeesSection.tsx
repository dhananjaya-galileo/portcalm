"use client";

import { ChevronDown } from "lucide-react";
import { DivisionForm, PERIODICITY_OPTIONS } from "@/types/division-create-form";

interface FixedFeesSectionProps {
  form: DivisionForm;
  onFeeUpdate: (
    type: string,
    updates: any,
    isFixed?: boolean,
    category?: string
  ) => void;
}

export default function FixedFeesSection({
  form,
  onFeeUpdate,
}: FixedFeesSectionProps) {
  const fixedFees = [
    {
      fee: "Registration",
      description: "One-time registration fee for the division",
      defaultPeriod: "One Time",
    },
    {
      fee: "Service Fee",
      description: "Monthly service maintenance fee",
      defaultPeriod: "Monthly",
    },
    {
      fee: "Security Deposit",
      description: "Refundable security deposit",
      defaultPeriod: "One Time",
    },
  ];

  // Helper to check if fee is partially filled
  const isFeePartiallyFilled = (feeName: string): boolean => {
    const feeData = form.feeTypes.find(
      (f) => f.type === feeName && f.isFixed
    );
    if (!feeData) return false;

    const hasAmount =
      feeData.amount !== undefined && feeData.amount > 0;
    const hasPeriodicity = !!feeData.periodicity;

    return hasAmount && !hasPeriodicity;
  };

  // Enhanced Select Component
  const EnhancedSelect = ({
    value,
    onChange,
    options,
    className = "",
    disabled = false,
    hasError = false,
  }: {
    value: string;
    onChange: (value: string) => void;
    options: string[];
    className?: string;
    disabled?: boolean;
    hasError?: boolean;
  }) => (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`
          w-full px-2 py-2 text-sm border rounded-lg 
          focus:ring-1 focus:ring-blue-500 focus:border-blue-500 
          appearance-none bg-white cursor-pointer
          ${disabled ? "bg-gray-100 cursor-not-allowed" : ""}
          ${hasError ? "border-red-300" : "border-gray-300"}
          ${className}
        `}
      >
        <option value="">Select period</option>
        {options.map((period) => (
          <option key={period} value={period}>
            {period}
          </option>
        ))}
      </select>
      <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
    </div>
  );

  return (
    <div>
      <div className="mb-6">
        <h3 className="text-base font-medium text-gray-900 mb-2">
          Fixed Fees <span className="text-red-500 text-sm align-top">*</span>
        </h3>
        <p className="text-gray-500 text-sm">
          Applies to both Local & Expat employees
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {fixedFees.map((item) => {
          const feeData = form.feeTypes.find(
            (f) => f.type === item.fee && f.isFixed
          );

          const currentPeriodicity =
            feeData?.periodicity || item.defaultPeriod;

          // 🔒 single source of truth
          const currencyType = feeData?.currencyType ?? "USD";

          const isPartiallyFilled = isFeePartiallyFilled(item.fee);
          const hasError = isPartiallyFilled && !feeData?.periodicity;

          const hasPercentageExceeded =
            currencyType === "PERCENTAGE" &&
            feeData?.amount !== undefined &&
            feeData.amount > 100;

          return (
            <div
              key={item.fee}
              className={`border rounded-lg p-4 hover:border-blue-200 transition-colors ${
                isPartiallyFilled || hasPercentageExceeded
                  ? "border-red-200 bg-red-50"
                  : "border-gray-200"
              }`}
            >
              <div className="mb-4">
                <label className="text-sm font-medium text-gray-700 mb-1 block">
                  {item.fee}
                  {(isPartiallyFilled || hasPercentageExceeded) && (
                    <span className="ml-2 text-xs text-red-500 font-normal">
                      ({isPartiallyFilled ? "requires period" : "exceeds 100%"})
                    </span>
                  )}
                </label>
                <p className="text-xs text-gray-500">{item.description}</p>
              </div>

              <div className="space-y-3">
                {/* Currency Toggle */}
                <div>
                  <label className="text-xs font-medium text-gray-600 mb-2 block">
                    Currency Type
                  </label>
                  <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                    <button
                      type="button"
                      onClick={() =>
                        onFeeUpdate(
                          item.fee,
                          {
                            currencyType: "USD",
                            amount: feeData?.amount,
                            periodicity: currentPeriodicity,
                          },
                          true,
                        )
                      }
                      className={`px-4 py-2 text-sm font-medium transition-colors ${
                        currencyType === "USD"
                          ? "bg-blue-600 text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      USD ($)
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onFeeUpdate(
                          item.fee,
                          {
                            currencyType: "PERCENTAGE",
                            amount: feeData?.amount,
                            periodicity: currentPeriodicity,
                          },
                          true,
                        )
                      }
                      className={`px-4 py-2 text-sm font-medium transition-colors ${
                        currencyType === "PERCENTAGE"
                          ? "bg-blue-600 text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      Percentage (%)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Amount */}
                  <div>
                    <label className="text-xs font-medium text-gray-600 mb-1 block">
                      Amount
                    </label>

                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step={currencyType === "PERCENTAGE" ? "0.1" : "0.01"}
                        max={currencyType === "PERCENTAGE" ? 100 : undefined}
                        value={feeData?.amount ?? ""}
                        onChange={(e) => {
                          const rawValue = e.target.value;

                          onFeeUpdate(
                            item.fee,
                            {
                              amount:
                                rawValue === "" ? undefined : Number(rawValue),
                              currencyType,
                              periodicity: rawValue
                                ? currentPeriodicity
                                : undefined,
                            },
                            true,
                          );
                        }}
                        className={`w-full px-2 py-2 text-sm border rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8 ${
                          isPartiallyFilled || hasPercentageExceeded
                            ? "border-red-300"
                            : "border-gray-300"
                        }`}
                        placeholder="0.00"
                      />

                      <span className="absolute right-2 top-2 text-gray-500 text-xs">
                        {currencyType === "USD" ? "$" : "%"}
                      </span>
                    </div>

                    {hasPercentageExceeded && (
                      <p className="text-xs text-red-500 mt-1">
                        Percentage cannot exceed 100%
                      </p>
                    )}
                  </div>

                  {/* Period */}
                  <div>
                    <label className="text-xs font-medium text-gray-600 mb-1 block">
                      Period{" "}
                      {(feeData?.amount ?? 0) > 0 && (
                        <span className="text-red-500">*</span>
                      )}
                    </label>

                    <EnhancedSelect
                      value={currentPeriodicity}
                      onChange={(value) =>
                        onFeeUpdate(
                          item.fee,
                          {
                            periodicity: value,
                            amount: feeData?.amount,
                            currencyType,
                          },
                          true,
                        )
                      }
                      options={PERIODICITY_OPTIONS}
                      disabled={!feeData?.amount || feeData.amount <= 0}
                      hasError={hasError}
                    />

                    {isPartiallyFilled && (
                      <p className="text-xs text-red-500 mt-1">
                        Period is required when amount is set
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
