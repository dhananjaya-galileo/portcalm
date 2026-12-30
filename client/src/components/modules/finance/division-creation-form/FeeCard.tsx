"use client";

import { useState } from "react";
import { DollarSign, ChevronDown, Percent } from "lucide-react";
import { PERIODICITY_OPTIONS } from "@/types/division-create-form";

interface FeeCardProps {
  index: number;
  title: string;
  description?: string;
  category?: "local" | "expat";
  feeData?: any;
  onUpdate: (updates: any) => void;
  required?: boolean;
  isExpatOnly?: boolean;
  hasError?: boolean;
  forceValidation?: boolean;
}

export default function FeeCard({
  index,
  title,
  description,
  category,
  feeData,
  onUpdate,
  required = false,
  isExpatOnly = false,
  hasError = false,
  forceValidation = false,
}: FeeCardProps) {
  const [currencyType, setCurrencyType] = useState(feeData?.currencyType || "USD");
  const [amount, setAmount] = useState(feeData?.amount || 0);
  const [periodicity, setPeriodicity] = useState(feeData?.periodicity || "One Time");

  const handleCurrencyChange = (currency: string) => {
    setCurrencyType(currency);
    onUpdate({
      currencyType: currency,
      amount,
      periodicity,
    });
  };

  const handleAmountChange = (value: number) => {
    setAmount(value);
    onUpdate({
      currencyType,
      amount: value,
      periodicity,
    });
  };

  const handlePeriodicityChange = (value: string) => {
    setPeriodicity(value);
    onUpdate({
      currencyType,
      amount,
      periodicity: value,
    });
  };

  const getCategoryColor = () => {
    switch (category) {
      case "local":
        return "from-blue-500 to-blue-600";
      case "expat":
        return "from-purple-500 to-purple-600";
      default:
        return "from-blue-500 to-blue-600";
    }
  };

  return (
    <div className={`bg-white border rounded-xl p-5 hover:shadow-md transition-shadow ${
      hasError ? 'border-red-300 ring-1 ring-red-200' : 'border-gray-200'
    }`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-start gap-3">
          <div className={`h-9 w-9 flex items-center justify-center bg-gradient-to-br ${getCategoryColor()} text-white rounded-lg font-semibold ${
            hasError ? 'ring-2 ring-red-300' : ''
          }`}>
            {index + 1}
          </div>
          <div>
            <h4 className="font-semibold text-gray-900">{title}</h4>
            {description && (
              <p className="text-gray-500 text-sm mt-1">{description}</p>
            )}
            {isExpatOnly && (
              <span className="inline-block mt-1 px-2 py-0.5 bg-amber-100 text-amber-700 text-xs font-medium rounded-full">
                Expat Only
              </span>
            )}
          </div>
        </div>
        {required && (!feeData || feeData.amount <= 0) && (
          <span className={`px-2 py-1 text-xs font-medium rounded-full ${
            hasError ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'
          }`}>
            Required
          </span>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">
            Currency Type
          </label>
          <div className="flex gap-2">
            {["USD", "PERCENTAGE"].map((currency) => (
              <button
                key={currency}
                type="button"
                onClick={() => handleCurrencyChange(currency)}
                className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                  currencyType === currency
                    ? currency === "USD"
                      ? "bg-blue-600 text-white"
                      : "bg-emerald-600 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {currency}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2">
              Amount {currencyType === "PERCENTAGE" && "(%)"}
            </label>
            <div className="relative">
              {currencyType === "USD" && (
                <span className="absolute left-3 top-3 text-gray-400">
                  <DollarSign className="h-4 w-4" />
                </span>
              )}
              <input
                type="number"
                min="0"
                step={currencyType === "PERCENTAGE" ? "0.1" : "0.01"}
                max={currencyType === "PERCENTAGE" ? "100" : undefined}
                value={amount}
                onChange={(e) => handleAmountChange(Number(e.target.value))}
                className={`w-full py-3 border rounded-lg focus:ring-2 focus:border-blue-500 transition ${
                  hasError 
                    ? 'border-red-300 focus:ring-red-500 bg-red-50'
                    : 'border-gray-300 focus:ring-blue-500 bg-white'
                } ${
                  currencyType === "USD" ? "pl-10 pr-4" : "px-4 pr-10"
                }`}
                placeholder={currencyType === "PERCENTAGE" ? "0.0%" : "$0.00"}
              />
              {currencyType === "PERCENTAGE" && (
                <span className="absolute right-3 top-3 text-gray-400">
                  %
                </span>
              )}
            </div>
            {hasError && amount <= 0 && (
              <p className="mt-1 text-xs text-red-600">
                Amount must be greater than 0
              </p>
            )}
            {hasError && currencyType === "PERCENTAGE" && amount > 100 && (
              <p className="mt-1 text-xs text-red-600">
                Percentage cannot exceed 100%
              </p>
            )}
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700 mb-2">
              Periodicity
            </label>
            <div className="relative">
              <select
                value={periodicity}
                onChange={(e) => handlePeriodicityChange(e.target.value)}
                className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:border-blue-500 appearance-none ${
                  hasError 
                    ? 'border-red-300 focus:ring-red-500 bg-red-50'
                    : 'border-gray-300 focus:ring-blue-500 bg-white'
                }`}
              >
                {PERIODICITY_OPTIONS.map((period) => (
                  <option key={period} value={period}>
                    {period}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}