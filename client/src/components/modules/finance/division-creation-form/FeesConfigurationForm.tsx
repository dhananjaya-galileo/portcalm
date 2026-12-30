"use client";

import { DollarSign, Info } from "lucide-react";
import { DivisionForm } from "@/types/division-create-form";
import FixedFeesSection from "./fee-section/FixedFeesSection";
import CustomFeesSection from "./fee-section/CustomFeesSection";
import CategoryFeesSection from "./fee-section/CategoryFeesSection";
import { FeeType } from "@/types/division";
import { useEffect } from "react";

interface FeesConfigurationFormProps {
  form: DivisionForm;
  setForm: React.Dispatch<React.SetStateAction<DivisionForm>>;
}

// Helper function to convert periodicity to uppercase format
const formatPeriodicity = (periodicity: string): string => {
  return periodicity.toUpperCase().replace(" ", "_");
};

export default function FeesConfigurationForm({
  form,
  setForm,
}: FeesConfigurationFormProps) {
  const DEFAULT_PERIOD = "One Time";

  const handleFeeUpdate = (
    type: string,
    updates: any,
    isFixed: boolean = true,
    category?: string,
  ) => {
    setForm((prev) => {
      const existingFee = prev.feeTypes.find(
        (f) =>
          f.type === type && (isFixed ? f.isFixed : f.category === category),
      );

      if (existingFee) {
        return {
          ...prev,
          feeTypes: prev.feeTypes.map((f) =>
            f === existingFee
              ? {
                  ...f,
                  ...updates,
                  // Update periodicity format for custom fees
                  ...(f.isCustom && updates.periodicity
                    ? {
                        periodicity: formatPeriodicity(updates.periodicity),
                      }
                    : {}),
                }
              : f,
          ),
        };
      } else {
        return {
          ...prev,
          feeTypes: [
            ...prev.feeTypes,
            {
              type,
              ...updates,
              periodicity: updates.periodicity || DEFAULT_PERIOD,
              category: isFixed ? "both" : category,
              isFixed,
              // Convert periodicity to uppercase for non-custom fees too
              ...(updates.periodicity && !isFixed
                ? {
                    periodicity: formatPeriodicity(updates.periodicity),
                  }
                : {}),
            },
          ],
        };
      }
    });
  };

  const handleCustomFeeUpdate = (id: string | undefined, updates: any) => {
    setForm((prev) => {
      if (id) {
        const existingFee = prev.feeTypes.find((f) => f.id === id);
        if (!existingFee) return prev;

        // Format periodicity to uppercase if it's being updated
        const formattedUpdates = {
          ...updates,
          ...(updates.periodicity
            ? {
                periodicity: formatPeriodicity(updates.periodicity),
              }
            : {}),
        };

        const updatedFee = { ...existingFee, ...formattedUpdates };
        const updatedFeeTypes = prev.feeTypes.map((f) =>
          f.id === id ? updatedFee : f,
        );

        return {
          ...prev,
          feeTypes: updatedFeeTypes,
        };
      }
      return prev;
    });
  };

  const handleAddCustomFee = () => {
    const customFeesCount = form.feeTypes.filter((f) => f.isCustom).length;
    const newCustomFee: FeeType = {
      id: `custom-${Date.now()}`,
      type: `Custom Fee ${customFeesCount + 1}`,
      name: `Custom Fee ${customFeesCount + 1}`,
      currencyType: "USD",
      amount: 0,
      periodicity: "ONE_TIME", // Uppercase by default
      category: "both",
      isFixed: true,
      isCustom: true,
    };

    setForm((prev: DivisionForm) => ({
      ...prev,
      feeTypes: [...prev.feeTypes, newCustomFee as any],
    }));
  };

  const handleRemoveCustomFee = (id: string) => {
    setForm((prev) => ({
      ...prev,
      feeTypes: prev.feeTypes.filter((fee) => fee.id !== id),
    }));
  };

  const handleAddVisaFee = () => {
    const newVisaFee = {
      id: `visa-${Date.now()}`,
      type: "Visa Processing Fee",
      feeName: "",
      currencyType: "USD" as const,
      amount: 0,
      periodicity: "ONE_TIME",
      category: "expat" as const,
      isFixed: false,
      isVisaFee: true,
    };
    setForm((prev: DivisionForm) => ({
      ...prev,
      feeTypes: [...prev.feeTypes, newVisaFee as any],
    }));
  };

  const handleRemoveVisaFee = (id: string) => {
    setForm((prev) => ({
      ...prev,
      feeTypes: prev.feeTypes.filter((fee) => fee.id !== id),
    }));
  };

  const handleVisaFeeUpdate = (id: string, updates: any) => {
    setForm((prev) => ({
      ...prev,
      feeTypes: prev.feeTypes.map((f) =>
        f.id === id ? { ...f, ...updates } : f
      ),
    }));
  };

  // Transform data for submission
  const transformForSubmission = () => {
    // This would be called when submitting the form
    const customFees = form.feeTypes
      .filter((f) => f.isCustom)
      .map((fee) => ({
        feeName: fee.type || fee.name || fee.feeName || "",
        currencyType: fee.currencyType,
        amount: fee.amount || 0,
        periodicity: fee.periodicity || "ONE_TIME",
      }));

    // Other fee types (fixed and category) would be transformed similarly
    const fixedFees = form.feeTypes
      .filter((f) => f.isFixed && !f.isCustom)
      .map((fee) => ({
        type: fee.type,
        currencyType: fee.currencyType,
        amount: fee.amount || 0,
        periodicity: fee.periodicity,
      }));

    return {
      customFees,
      fixedFees,
      // Add other transformed data as needed
    };
  };

  // Initialize with one visa fee entry on first mount
  useEffect(() => {
    setForm((prev: DivisionForm) => {
      const hasVisaFees = prev.feeTypes.some((f: any) => f.isVisaFee);
      if (hasVisaFees) return prev;
      return {
        ...prev,
        feeTypes: [
          ...prev.feeTypes,
          {
            id: `visa-${Date.now()}`,
            type: "Visa Processing Fee",
            feeName: "",
            currencyType: "USD" as const,
            amount: 0,
            periodicity: "ONE_TIME",
            category: "expat" as const,
            isFixed: false,
            isVisaFee: true,
          } as any,
        ],
      };
    });
  }, []);


  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg">
            <DollarSign className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Fee Configuration (Optional)
            </h2>
            <p className="text-gray-500 text-sm">
              Configure financial parameters for the division
            </p>
          </div>
        </div>

        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 text-blue-500 mt-0.5" />
            <p className="text-sm text-blue-700">
              This section is optional. Leave all amounts as 0 if you don't need
              fees. If you set any amount greater than 0, complete all required
              fields for that fee.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-8">
        {/* Fixed Fees Section */}
        <FixedFeesSection form={form} onFeeUpdate={handleFeeUpdate} />

        {/* Custom Fees Section - Always shown, optional */}
        <CustomFeesSection
          form={form}
          onCustomFeeUpdate={handleCustomFeeUpdate}
          onCustomFeeAdd={handleAddCustomFee}
          onCustomFeeRemove={handleRemoveCustomFee}
        />

        {/* Category Specific Fees Section */}
        <CategoryFeesSection
          form={form}
          onFeeUpdate={handleFeeUpdate}
          onVisaFeeAdd={handleAddVisaFee}
          onVisaFeeRemove={handleRemoveVisaFee}
          onVisaFeeUpdate={handleVisaFeeUpdate}
        />
      </div>
    </div>
  );
}
