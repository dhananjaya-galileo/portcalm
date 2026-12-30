"use client";

import { User, Globe, ChevronDown, Plus, Trash2 } from "lucide-react";
import { DivisionForm, PERIODICITY_OPTIONS } from "@/types/division-create-form";

interface CategoryFeesSectionProps {
  form: DivisionForm;
  onFeeUpdate: (
    type: string,
    updates: any,
    isFixed?: boolean,
    category?: string
  ) => void;
  onVisaFeeAdd: () => void;
  onVisaFeeRemove: (id: string) => void;
  onVisaFeeUpdate: (id: string, updates: any) => void;
}

const fixedExpat = [
  { name: "Onboarding Fee", defaultPeriod: "One Time" },
  { name: "HR Management", defaultPeriod: "Monthly" },
];

const fixedLocal = [
  { name: "Onboarding Fee", defaultPeriod: "One Time" },
  { name: "HR Management", defaultPeriod: "Monthly" },
];

export default function CategoryFeesSection({
  form,
  onFeeUpdate,
  onVisaFeeAdd,
  onVisaFeeRemove,
  onVisaFeeUpdate,
}: CategoryFeesSectionProps) {
  const visaFees = form.feeTypes.filter((f: any) => f.isVisaFee);

  // Enhanced Select Component
  const EnhancedSelect = ({
    value,
    onChange,
    options,
    disabled = false,
    placeholder,
  }: {
    value: string;
    onChange: (value: string) => void;
    options: string[];
    disabled?: boolean;
    placeholder?: string;
  }) => (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`
          w-full px-2 py-2 text-sm border border-gray-300 rounded-lg
          focus:ring-1 focus:ring-blue-500 focus:border-blue-500
          appearance-none bg-white cursor-pointer
          ${disabled ? "bg-gray-100 cursor-not-allowed" : ""}
        `}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((period) => (
          <option key={period} value={period}>
            {period}
          </option>
        ))}
      </select>
      <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
    </div>
  );

  const renderFixedFee = (
    feeItem: { name: string; defaultPeriod: string },
    category: "local" | "expat"
  ) => {
    const feeData = form.feeTypes.find(
      (f) => f.type === feeItem.name && f.category === category
    );
    const currencyType = feeData?.currencyType ?? "USD";
    const currentPeriodicity = feeData?.periodicity || feeItem.defaultPeriod;
    const hasPercentageExceeded =
      currencyType === "PERCENTAGE" &&
      feeData?.amount !== undefined &&
      feeData.amount > 100;

    return (
      <div
        key={feeItem.name}
        className={`border rounded-lg p-4 ${
          hasPercentageExceeded ? "border-red-200 bg-red-50" : "border-gray-200"
        }`}
      >
        <label className="text-sm font-medium text-gray-700 mb-3 block">
          {feeItem.name}
        </label>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-gray-600 mb-2 block">
              Currency Type
            </label>
            <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
              <button
                type="button"
                onClick={() =>
                  onFeeUpdate(feeItem.name, { currencyType: "USD", amount: feeData?.amount, periodicity: currentPeriodicity }, false, category)
                }
                className={`px-4 py-2 text-sm font-medium ${
                  currencyType === "USD" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                USD ($)
              </button>
              <button
                type="button"
                onClick={() =>
                  onFeeUpdate(feeItem.name, { currencyType: "PERCENTAGE", amount: feeData?.amount, periodicity: currentPeriodicity }, false, category)
                }
                className={`px-4 py-2 text-sm font-medium ${
                  currencyType === "PERCENTAGE" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                Percentage (%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Amount</label>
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
                      feeItem.name,
                      { amount: rawValue === "" ? undefined : Number(rawValue), currencyType, periodicity: rawValue ? currentPeriodicity : undefined },
                      false,
                      category
                    );
                  }}
                  className={`w-full px-2 py-2 text-sm border rounded-lg pr-8 focus:ring-1 ${
                    category === "local" ? "focus:ring-blue-500 focus:border-blue-500" : "focus:ring-purple-500 focus:border-purple-500"
                  } ${hasPercentageExceeded ? "border-red-300" : "border-gray-300"}`}
                  placeholder="0.00"
                />
                <span className="absolute right-2 top-2 text-gray-500 text-xs">
                  {currencyType === "USD" ? "$" : "%"}
                </span>
              </div>
              {hasPercentageExceeded && (
                <p className="text-xs text-red-500 mt-1">Percentage cannot exceed 100%</p>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Period</label>
              <EnhancedSelect
                value={currentPeriodicity}
                onChange={(value) =>
                  onFeeUpdate(feeItem.name, { periodicity: value, amount: feeData?.amount, currencyType }, false, category)
                }
                options={PERIODICITY_OPTIONS}
                disabled={!feeData?.amount}
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-6 border-t border-gray-100">
      {/* Local */}
      <div>
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <User className="h-4 w-4 text-blue-500" />
            <h3 className="text-base font-medium text-gray-900">
              Local Employee Fees{" "}
              <span className="text-red-500 text-sm align-top">*</span>
            </h3>
          </div>
          <p className="text-gray-500 text-sm">Fees for local staff</p>
        </div>
        <div className="space-y-4">
          {fixedLocal.map((fee) => renderFixedFee(fee, "local"))}
        </div>
      </div>

      {/* Expat */}
      <div>
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Globe className="h-4 w-4 text-purple-500" />
            <h3 className="text-base font-medium text-gray-900">
              Expat Employee Fees{" "}
              <span className="text-red-500 text-sm align-top">*</span>
            </h3>
          </div>
          <p className="text-gray-500 text-sm">Additional fees for international staff</p>
        </div>

        <div className="space-y-4">
          {/* Fixed expat fees */}
          {fixedExpat.map((fee) => renderFixedFee(fee, "expat"))}

          {/* Dynamic visa processing fees */}
          <div className="border border-purple-100 rounded-lg p-4 bg-purple-50/30">
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm font-medium text-gray-700">
                Visa Processing Fee{" "}
                <span className="text-xs text-gray-500">(Expat only)</span>
              </label>
              <button
                type="button"
                onClick={onVisaFeeAdd}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-purple-600 hover:text-purple-700 hover:bg-purple-100 rounded-md transition-colors border border-purple-200"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </div>

            <div className="space-y-3">
              {visaFees.map((fee: any, index: number) => {
                const currencyType = fee.currencyType ?? "USD";
                const hasPercentageExceeded =
                  currencyType === "PERCENTAGE" && fee.amount > 100;

                // Parse feeName into visa type and year
                const parseFeeName = (feeName: string) => {
                  if (!feeName) return { visaType: "", year: "" };
                  const parts = feeName.split(" - ");
                  return { visaType: parts[0] || "", year: parts[1] || "" };
                };
                const { visaType, year } = parseFeeName(fee.feeName || "");
                const needsYear = visaType === "RV" || visaType === "RRV";
                const yearOptions = ["1 Year", "2 Years", "3 Years", "4 Years", "5 Years"];
                const visaTypeOptions = ["LE", "RV", "RRV"];

                const handleVisaTypeChange = (newType: string) => {
                  const needsYearForNew = newType === "RV" || newType === "RRV";
                  const newFeeName = needsYearForNew
                    ? year ? `${newType} - ${year}` : newType
                    : newType;
                  onVisaFeeUpdate(fee.id, { feeName: newFeeName });
                };

                const handleYearChange = (newYear: string) => {
                  onVisaFeeUpdate(fee.id, { feeName: `${visaType} - ${newYear}` });
                };

                return (
                  <div
                    key={fee.id}
                    className={`border rounded-lg p-3 bg-white ${
                      hasPercentageExceeded ? "border-red-200" : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-gray-500">Entry {index + 1}</span>
                      {visaFees.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onVisaFeeRemove(fee.id)}
                          className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Fee name dropdown */}
                    <div className={`mb-3 ${needsYear ? "grid grid-cols-2 gap-2" : ""}`}>
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          Fee Type
                        </label>
                        <EnhancedSelect
                          value={visaType || ""}
                          onChange={handleVisaTypeChange}
                          options={visaTypeOptions}
                          placeholder="Select type"
                        />
                      </div>
                      {needsYear && (
                        <div>
                          <label className="text-xs font-medium text-gray-600 mb-1 block">
                            Year
                          </label>
                          <EnhancedSelect
                            value={year || ""}
                            onChange={handleYearChange}
                            options={yearOptions}
                            placeholder="Select year"
                          />
                        </div>
                      )}
                    </div>

                    {/* Currency toggle */}
                    <div className="mb-3">
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Currency Type
                      </label>
                      <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                        <button
                          type="button"
                          onClick={() => onVisaFeeUpdate(fee.id, { currencyType: "USD" })}
                          className={`px-3 py-1.5 text-xs font-medium ${
                            currencyType === "USD" ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          USD ($)
                        </button>
                        <button
                          type="button"
                          onClick={() => onVisaFeeUpdate(fee.id, { currencyType: "PERCENTAGE" })}
                          className={`px-3 py-1.5 text-xs font-medium ${
                            currencyType === "PERCENTAGE" ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          %
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {/* Amount */}
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">Amount</label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            step={currencyType === "PERCENTAGE" ? "0.1" : "0.01"}
                            max={currencyType === "PERCENTAGE" ? 100 : undefined}
                            value={fee.amount || ""}
                            onChange={(e) => {
                              const rawValue = e.target.value;
                              onVisaFeeUpdate(fee.id, {
                                amount: rawValue === "" ? 0 : Number(rawValue),
                              });
                            }}
                            className={`w-full px-2 py-2 text-sm border rounded-lg pr-7 focus:ring-1 focus:ring-purple-500 focus:border-purple-500 ${
                              hasPercentageExceeded ? "border-red-300" : "border-gray-300"
                            }`}
                            placeholder="0.00"
                          />
                          <span className="absolute right-2 top-2 text-gray-500 text-xs">
                            {currencyType === "USD" ? "$" : "%"}
                          </span>
                        </div>
                        {hasPercentageExceeded && (
                          <p className="text-xs text-red-500 mt-1">Cannot exceed 100%</p>
                        )}
                      </div>

                      {/* Period */}
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">Period</label>
                        <EnhancedSelect
                          value={fee.periodicity === "ONE_TIME" ? "One Time" : fee.periodicity === "MONTHLY" ? "Monthly" : fee.periodicity === "ANNUAL" ? "Annual" : fee.periodicity || "One Time"}
                          onChange={(value) => {
                            const map: Record<string, string> = { "One Time": "ONE_TIME", Monthly: "MONTHLY", Annual: "ANNUAL" };
                            onVisaFeeUpdate(fee.id, { periodicity: map[value] || "ONE_TIME" });
                          }}
                          options={PERIODICITY_OPTIONS}
                          disabled={!fee.amount}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
