import { useState, useCallback } from "react";
import toast from "react-hot-toast";
import {
  DivisionForm,
  FormSubDivision,
  FeeType,
  initialFormState,
  PERIODICITY_OPTIONS,
} from "@/types/division";
import { useAuthStore } from "@/store/auth/auth.store";
import { createFinanceDivision } from "@/api/finance";

export const useDivisionForm = () => {
  const [form, setForm] = useState<DivisionForm>(initialFormState);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // SIMPLE field update
  const updateField = useCallback(
    (field: keyof DivisionForm, value: string) => {
      setForm((prev) => ({ ...prev, [field]: value }));
      // Clear error for this field
      if (errors[field]) {
        setErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors[field];
          return newErrors;
        });
      }
    },
    [errors]
  );

  const updateSubDivision = useCallback(
    (id: string, field: keyof FormSubDivision, value: string) => {
      setForm((prev) => ({
        ...prev,
        subDivisions: prev.subDivisions.map((subDiv) =>
          subDiv.id === id ? { ...subDiv, [field]: value } : subDiv
        ),
      }));
    },
    []
  );

  const addSubDivision = useCallback(() => {
    const newId = (form.subDivisions.length + 1).toString();
    setForm((prev) => ({
      ...prev,
      subDivisions: [
        ...prev.subDivisions,
        {
          id: newId,
          name: "",
          code: "",
          location: [""],
          hrbp: "",
          hrbpLead: "",
          divisionHead: "",
          divisionEr: "",
        },
      ],
    }));
  }, [form.subDivisions.length]);

  const removeSubDivision = useCallback((id: string) => {
    setForm((prev) => ({
      ...prev,
      subDivisions: prev.subDivisions.filter((subDiv) => subDiv.id !== id),
    }));
  }, []);

  const updateFee = (
    feeId: string | number,
    updates: Partial<FeeType> | ((prev: FeeType) => FeeType)
  ) => {
    setForm((prev) => {
      const existingIndex = prev.feeTypes.findIndex((f) => f.id === feeId);

      if (existingIndex === -1) {
        const baseFee: FeeType = {
          id: feeId.toString(),
          type: feeId.toString(),
          currencyType: "USD",
          amount: 0,
          periodicity: "One Time",
          category: "local",
          isFixed: false,
        };

        const newFee =
          typeof updates === "function"
            ? updates(baseFee)
            : { ...baseFee, ...updates };

        return {
          ...prev,
          feeTypes: [...prev.feeTypes, newFee],
        };
      }

      const currentFee = prev.feeTypes[existingIndex];

      const updatedFee =
        typeof updates === "function"
          ? updates(currentFee)
          : { ...currentFee, ...updates };

      const newFeeTypes = [...prev.feeTypes];
      newFeeTypes[existingIndex] = updatedFee;

      return {
        ...prev,
        feeTypes: newFeeTypes,
      };
    });
  };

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
    setForm((prev) => ({
      ...prev,
      feeTypes: [...prev.feeTypes, newFee],
    }));
  }, []);

  const removeCustomFee = useCallback((id: string) => {
    setForm((prev) => ({
      ...prev,
      feeTypes: prev.feeTypes.filter((fee) => fee.id !== id),
    }));
  }, []);

  const validateSection = useCallback(
    (section: string): boolean => {
      const sectionErrors = validateForm(form, section);
      setErrors(sectionErrors);
      return Object.keys(sectionErrors).length === 0;
    },
    [form]
  );

  const resetForm = useCallback(() => {
    setForm(initialFormState);
    setErrors({});
  }, []);

  const submitForm = useCallback(async () => {
    try {
      setIsSubmitting(true);

      const allErrors = validateForm(form, "all");
      if (Object.keys(allErrors).length > 0) {
        setErrors(allErrors);
        toast.error("Please fix all validation errors before submitting");
        return false;
      }

      const formData = formatFormData(form);

      const result = await createFinanceDivision(formData);

      if (result?.success) {
        toast.success("Division created successfully!");
        resetForm();
        return true;
      }

      toast.error(result?.message || "Failed to create division");
      return false;
    } catch (error) {
      console.error("Submit error:", error);
      toast.error("Network error. Please try again.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [form, resetForm]);

  return {
    form,
    errors,
    isSubmitting,
    updateField,
    updateSubDivision,
    addSubDivision,
    removeSubDivision,
    updateFee,
    addCustomFee,
    removeCustomFee,
    validateSection,
    resetForm,
    submitForm,
  };
};

// SIMPLE VALIDATION FUNCTION
const validateForm = (
  form: DivisionForm,
  section: string
): Record<string, string> => {
  const errors: Record<string, string> = {};


  if (section === "company" || section === "all") {
    // Company validation - SUPER SIMPLE
    if (!form.companyName || form.companyName.trim() === "") {
      errors.companyName = "Company name is required";
    }

    if (
      !form.companyRegistrationNumber ||
      form.companyRegistrationNumber.trim() === ""
    ) {
      errors.companyRegistrationNumber = "Registration number is required";
    }

    if (!form.companyOwnerName || form.companyOwnerName.trim() === "") {
      errors.companyOwnerName = "Owner name is required";
    }

    if (!form.companyPhoneNumber || form.companyPhoneNumber.trim() === "") {
      errors.companyPhoneNumber = "Phone number is required";
    }

    if (!form.companyAddress || form.companyAddress.trim() === "") {
      errors.companyAddress = "Company address is required";
    }

    // Email is optional, basic check if provided
    if (form.companyEmail && form.companyEmail.trim() !== "") {
      const email = form.companyEmail.trim();
      if (!email.includes("@") || !email.includes(".")) {
        errors.companyEmail = "Please enter a valid email address";
      }
    }
  }

  if (section === "subdivision" || section === "all") {
    if (form.subDivisions.length === 0) {
      errors.subDivisions = "At least one subdivision is required";
    } else {
      form.subDivisions.forEach((subDiv, index) => {
        if (!subDiv.name || subDiv.name.trim() === "") {
          errors[`subDivisions.${index}.name`] = "Division name is required";
        }

        if (!subDiv.code || subDiv.code.trim() === "") {
          errors[`subDivisions.${index}.code`] = "LOB code is required";
        }

        const locs = Array.isArray(subDiv.location)
          ? subDiv.location.map((l) => l.trim()).filter(Boolean)
          : [];
        if (locs.length === 0) {
          errors[`subDivisions.${index}.location`] =
            "At least one location is required";
        }
      });
    }
  }

  if (section === "fees" || section === "all") {
    // Check for required fixed fees
    const requiredFixedFees = [
      "Registration",
      "Service Fee",
      "Security Deposit",
      "Commercial Handling",
    ];

    requiredFixedFees.forEach((feeType) => {
      const fee = form.feeTypes.find((f) => f.type === feeType && f.isFixed);
      if (!fee) {
        errors[`feeTypes.${feeType}`] = `${feeType} fee is required`;
      }
    });
  }

  return errors;
};

// Format form data for API
const formatFormData = (form: DivisionForm) => {
  // Helper function to format periodicity
  const formatPeriodicity = (period: string): string => {
    if (!period) return "ONE_TIME";

    const periodMap: Record<string, string> = {
      "One Time": "ONE_TIME",
      Monthly: "MONTHLY",
      Quarterly: "QUARTERLY",
      "Half Yearly": "HALF_YEARLY",
      Yearly: "YEARLY",
    };

    return periodMap[period] || period.toUpperCase().replace(" ", "_");
  };

  // Helper function to get fee data
  const getFeeData = (type: string, category: string) => {
    const fee = form.feeTypes.find(
      (f) =>
        f.type === type &&
        (category === "both" ? f.isFixed : f.category === category)
    );

    return fee
      ? {
          currencyType:
            fee.currencyType === "Percentage" ? "percentage" : "USD",
          amount: fee.amount || 0,
          periodicity: formatPeriodicity(fee.periodicity),
        }
      : null;
  };

  // Helper function to get custom fees
  const getCustomFees = () => {
    return form.feeTypes
      .filter((fee) => fee.isCustom)
      .map((fee) => ({
        feeName: fee.type || fee.name || "",
        currencyType: fee.currencyType === "Percentage" ? "percentage" : "USD",
        amount: fee.amount || 0,
        periodicity: formatPeriodicity(fee.periodicity),
      }));
  };

  // Helper function to get default fee values
  const getDefaultFee = (type: string, category?: string) => {
    const defaults: Record<string, any> = {
      registration: {
        currencyType: "USD",
        amount: 0,
        periodicity: "ONE_TIME",
      },
      serviceFee: { currencyType: "USD", amount: 0, periodicity: "MONTHLY" },
      securityDeposit: {
        currencyType: "USD",
        amount: 0,
        periodicity: "ONE_TIME",
      },
      commercialHandling: {
        currencyType: "USD",
        amount: 0,
        periodicity: "MONTHLY",
      },
      onboardingFee: {
        currencyType: "USD",
        amount: category === "expat" ? 0 : 0,
        periodicity: "ONE_TIME",
      },
      hrManagement: {
        currencyType: "percentage",
        amount: 0,
        periodicity: "MONTHLY",
      },
      visaProcessing: {
        currencyType: "USD",
        amount: 0,
        periodicity: "ONE_TIME",
      },
    };

    return (
      defaults[type] || {
        currencyType: "USD",
        amount: 0,
        periodicity: "ONE_TIME",
      }
    );
  };

  const formattedData = {
    company: {
      name: form.companyName,
      registrationNumber: form.companyRegistrationNumber,
      ownerName: form.companyOwnerName,
      phone: form.companyPhoneNumber,
      email: form.companyEmail || "",
      code: form.companyProductCode || "",
      address: form.companyAddress,
    },
    subDivisions: form.subDivisions.map((subDiv) => ({
      lobName: subDiv.name,
      lobCode: subDiv.code,
      location: Array.isArray(subDiv.location)
        ? subDiv.location.map((l) => l.trim()).filter(Boolean)
        : [],
      hrbpId: subDiv.hrbp || "",
      hrbpHeadId: subDiv.hrbpLead || "",
      divisionHeadId: subDiv.divisionHead || "",
      divisionErId: subDiv.divisionEr || "",
      shiftTime: "09:00-18:00",
    })),
    feeConfiguration: {
      fixedFees: {
        registration:
          getFeeData("Registration", "both") || getDefaultFee("registration"),
        serviceFee:
          getFeeData("Service Fee", "both") || getDefaultFee("serviceFee"),
        securityDeposit:
          getFeeData("Security Deposit", "both") ||
          getDefaultFee("securityDeposit"),
        commercialHandling:
          getFeeData("Commercial Handling", "both") ||
          getDefaultFee("commercialHandling"),
        customFees: getCustomFees(),
      },
      localEmployeeFees: {
        onboardingFee:
          getFeeData("Onboarding Fee", "local") ||
          getDefaultFee("onboardingFee", "local"),
        hrManagement:
          getFeeData("HR Management", "local") ||
          getDefaultFee("hrManagement", "local"),
      },
      expatEmployeeFees: {
        onboardingFee:
          getFeeData("Onboarding Fee", "expat") ||
          getDefaultFee("onboardingFee", "expat"),
        hrManagement:
          getFeeData("HR Management", "expat") ||
          getDefaultFee("hrManagement", "expat"),
        visaProcessing:
          getFeeData("Visa Processing", "expat") ||
          getDefaultFee("visaProcessing", "expat"),
      },
    },
  };

  return formattedData;
};
