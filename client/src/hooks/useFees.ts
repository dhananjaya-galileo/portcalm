import { useState, useCallback } from "react";
import { FeeType } from "@/types/division";

export const useFees = () => {
  const [fees, setFees] = useState<FeeType[]>([]);

  const updateFee = useCallback((feeId: string, updates: Partial<FeeType>) => {

    setFees((prev) => {
      const feeExists = prev.some(
        (fee) => fee.id === feeId || fee.type === feeId
      );

      if (feeExists) {
        return prev.map((fee) => {
          if (fee.id === feeId || fee.type === feeId) {
            return { ...fee, ...updates };
          }
          return fee;
        });
      } else {
        // Create new fee
        const newFee: FeeType = {
          id: feeId,
          type: updates.type || feeId.toString(),
          currencyType: updates.currencyType || "USD",
          amount: updates.amount || 0,
          periodicity: updates.periodicity || "One Time",
          category: updates.category || "both",
          isFixed: updates.isFixed || false,
          ...updates,
        };
        return [...prev, newFee];
      }
    });
  }, []);

  const addCustomFee = useCallback(() => {
    const newFee: FeeType = {
      id: `custom-${Date.now()}`,
      type: "",
      name: "",
      currencyType: "USD",
      amount: 0,
      periodicity: "One Time",
      category: "both",
      isFixed: true,
      isCustom: true,
    };
    setFees((prev) => [...prev, newFee]);
  }, []);

  const removeCustomFee = useCallback((id: string) => {
    setFees((prev) => prev.filter((fee) => fee.id !== id));
  }, []);

  return {
    fees,
    updateFee,
    addCustomFee,
    removeCustomFee,
  };
};
