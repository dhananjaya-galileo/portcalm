"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { toast } from "react-hot-toast";
import { useAuthStore } from "@/store/auth/auth.store";
import { DivisionForm } from "@/types/division-create-form";
import CompanyInfoForm from "./CompanyInfoForm";
import SubDivisionsForm from "./SubDivisionsForm";
import FeesConfigurationForm from "./FeesConfigurationForm";
import FormSidebar from "./FormSidebar";
import FormActions from "./FormActions";
import { createFinanceDivision } from "../../../../api/finance";
import { useRouter } from "next/navigation";
import {
  validateCompanyInfo,
  validateSubDivisions,
  validateFees,
  ValidationResult,
} from "../../../modules/finance/division-creation-form/division-form-validation";
import { getValidSubdivisionLocations } from "@/utils/subdivision-location";

const initialFormState: DivisionForm = {
  companyName: "",
  companyRegistrationNumber: "",
  companyOwnerName: "",
  companyPhoneNumber: "",
  companyAddress: "",
  companyProductCode: "",
  companyEmail: "",
  companyCountryName: "",
  companySignedDate: "",
  companyAgreementValidityPeriod: "",
  subDivisions: [
    {
      id: "1",
      name: "",
      code: "",
      location: [""],
      hrbp: "",
      hrbpLead: "",
      divisionHead: "",
      divisionEr: "",
    },
  ],
  feeTypes: [],
};
const sections = [
  { id: "company", label: "Company Info", icon: "Building2" },
  { id: "subdivision", label: "Sub Divisions", icon: "Tag" },
  { id: "fees", label: "Fees", icon: "DollarSign" },
];

interface DivisionFormComponentProps {
  /** Where to go after a successful create (defaults to the Finance division list). */
  redirectPath?: string;
}

export default function DivisionFormComponent({
  redirectPath = "/finance/division",
}: DivisionFormComponentProps = {}) {
  const [form, setForm] = useState<DivisionForm>(initialFormState);
  const [activeSection, setActiveSection] = useState("company");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [skipSubDivisions, setSkipSubDivisions] = useState(false);
  const [skipFees, setSkipFees] = useState(false);
  const [areAllFeesFilled, setAreAllFeesFilled] = useState(false);
  const isAuthenticated = useAuthStore((state) => state.auth?.user);

  const router = useRouter();

  // Memoized validation functions to prevent re-renders
  const isCompanyValid = useMemo((): boolean => {
    const result = validateCompanyInfo(form);
    return result.isValid;
  }, [form]);

  const hasAnySubDivisionFields = useMemo((): boolean => {
    return form.subDivisions.some(
      (subDiv) =>
        subDiv.name.trim() ||
        subDiv.code.trim() ||
        getValidSubdivisionLocations(subDiv.location).length > 0 ||
        subDiv.hrbp.trim() || subDiv.hrbpLead.trim() ||
        subDiv.divisionHead.trim() || subDiv.divisionEr.trim()
    );
  }, [form.subDivisions]);

  const hasAnyFeeFields = useMemo((): boolean => {
    return form.feeTypes.some(
      (fee) => fee.amount !== undefined && fee.amount > 0
    );
  }, [form.feeTypes]);

  // Memoized fee status calculation
  const feeStatus = useMemo(() => {
    if (skipFees) {
      return {
        fixedFeesComplete: true,
        localFeesComplete: true,
        expatFeesComplete: true,
        customFeesComplete: true,
        allComplete: true,
      };
    }

    let allFeesStatus = {
      fixedFeesComplete: false,
      localFeesComplete: false,
      expatFeesComplete: false,
      customFeesComplete: true, // Default to true since custom fees are optional
      allComplete: false,
    };

    // Check fixed fees
    const registrationFee = form.feeTypes.find(
      (f) => f.type === "Registration" && f.isFixed
    );
    const serviceFee = form.feeTypes.find(
      (f) => f.type === "Service Fee" && f.isFixed
    );
    const securityDeposit = form.feeTypes.find(
      (f) => f.type === "Security Deposit" && f.isFixed
    );

    allFeesStatus.fixedFeesComplete =
      registrationFee?.amount !== undefined &&
      registrationFee.amount > 0 &&
      serviceFee?.amount !== undefined &&
      serviceFee.amount > 0 &&
      securityDeposit?.amount !== undefined &&
      securityDeposit.amount > 0;

    // Check local employee fees
    const localOnboarding = form.feeTypes.find(
      (f) => f.type === "Onboarding Fee" && f.category === "local"
    );
    const localHrManagement = form.feeTypes.find(
      (f) => f.type === "HR Management" && f.category === "local"
    );

    allFeesStatus.localFeesComplete =
      localOnboarding?.amount !== undefined &&
      localOnboarding.amount > 0 &&
      localHrManagement?.amount !== undefined &&
      localHrManagement.amount > 0;

    // Check expat employee fees
    const expatOnboarding = form.feeTypes.find(
      (f) => f.type === "Onboarding Fee" && f.category === "expat"
    );
    const expatHrManagement = form.feeTypes.find(
      (f) => f.type === "HR Management" && f.category === "expat"
    );
    const hasAtLeastOneVisaFee = form.feeTypes.some(
      (f: any) => f.isVisaFee && f.amount > 0 && f.feeName?.trim()
    );

    allFeesStatus.expatFeesComplete =
      expatOnboarding?.amount !== undefined &&
      expatOnboarding.amount > 0 &&
      expatHrManagement?.amount !== undefined &&
      expatHrManagement.amount > 0 &&
      hasAtLeastOneVisaFee;

    // Check custom fees (OPTIONAL - only validate if they exist with amount > 0)
    const customFees = form.feeTypes.filter(
      (fee) => fee.isCustom && fee.amount !== undefined && fee.amount > 0
    );

    // If there are custom fees with amount > 0, they must have a name
    if (customFees.length > 0) {
      const customFeesWithName = customFees.filter(
        (fee) => fee.type?.trim() || fee.name?.trim()
      );
      allFeesStatus.customFeesComplete =
        customFeesWithName.length === customFees.length;
    }

    // Check if ALL fees are complete (custom fees are optional)
    allFeesStatus.allComplete =
      allFeesStatus.fixedFeesComplete &&
      allFeesStatus.localFeesComplete &&
      allFeesStatus.expatFeesComplete &&
      allFeesStatus.customFeesComplete;

    return allFeesStatus;
  }, [form.feeTypes, skipFees]);

  // Update areAllFeesFilled state when feeStatus changes
  useEffect(() => {
    setAreAllFeesFilled(feeStatus.allComplete);
  }, [feeStatus.allComplete]);

  // Check if submit button should be shown
  const shouldShowSubmitButton = useMemo((): boolean => {
    // Only show submit button on fees section
    if (activeSection !== "fees") {
      return false;
    }

    // Show submit button if either:
    // 1. Fees are skipped OR
    // 2. All required fees are filled (custom fees are optional)
    return (
      skipFees ||
      (feeStatus.fixedFeesComplete &&
        feeStatus.localFeesComplete &&
        feeStatus.expatFeesComplete)
    );
  }, [activeSection, skipFees, feeStatus]);

  const showValidationErrors = useCallback((validationResult: ValidationResult) => {
    if (validationResult.errors.length === 0) return;

    // Show toast with formatted errors
    if (validationResult.errors.length === 1) {
      toast.error(validationResult.errors[0]);
    } else {
      toast.error(
        <div className="space-y-1">
          <div className="font-medium">Validation Errors:</div>
          <ul className="list-disc list-inside text-sm">
            {validationResult.errors.slice(0, 3).map((error: string, idx: number) => (
              <li key={idx}>{error}</li>
            ))}
            {validationResult.errors.length > 3 && (
              <li className="text-gray-500">
                and {validationResult.errors.length - 3} more errors...
              </li>
            )}
          </ul>
        </div>,
        { duration: 5000 }
      );
    }
  }, []);

  const validateCompanySection = useCallback((): boolean => {
    const result = validateCompanyInfo(form);

    if (!result.isValid) {
      showValidationErrors(result);
      return false;
    }

    return true;
  }, [form, showValidationErrors]);

  const validateSubDivisionSection = useCallback((): boolean => {
    // If skipping, always valid
    if (skipSubDivisions) return true;

    // If no fields filled, consider it valid (optional)
    if (!hasAnySubDivisionFields) return true;

    const result = validateSubDivisions(form.subDivisions);

    if (!result.isValid) {
      showValidationErrors(result);
      return false;
    }

    return true;
  }, [form.subDivisions, skipSubDivisions, hasAnySubDivisionFields, showValidationErrors]);

  const validateFeesSection = useCallback((): boolean => {
    // If skipping, always valid
    if (skipFees) return true;

    // If no fees filled, consider it valid (optional)
    if (!hasAnyFeeFields) return true;

    const result = validateFees(form.feeTypes);

    if (!result.isValid) {
      showValidationErrors(result);
      return false;
    }

    return true;
  }, [form.feeTypes, skipFees, hasAnyFeeFields, showValidationErrors]);

  const handleNext = useCallback(() => {
    let isValid = true;

    switch (activeSection) {
      case "company":
        isValid = validateCompanySection();
        break;
      case "subdivision":
        isValid = validateSubDivisionSection();
        break;
      case "fees":
        isValid = validateFeesSection();
        break;
    }

    if (!isValid) {
      return;
    }

    const currentIndex = sections.findIndex((s) => s.id === activeSection);
    if (currentIndex < sections.length - 1) {
      setActiveSection(sections[currentIndex + 1].id);
    }
  }, [
    activeSection,
    validateCompanySection,
    validateSubDivisionSection,
    validateFeesSection,
  ]);

  const handlePrevious = useCallback(() => {
    const currentIndex = sections.findIndex((s) => s.id === activeSection);
    if (currentIndex > 0) {
      setActiveSection(sections[currentIndex - 1].id);
    }
  }, [activeSection]);

  const handleSectionChange = useCallback(
    (sectionId: string) => {
      const currentIndex = sections.findIndex((s) => s.id === activeSection);
      const targetIndex = sections.findIndex((s) => s.id === sectionId);

      if (targetIndex > currentIndex) {
        let isValid = true;
        switch (activeSection) {
          case "company":
            isValid = validateCompanySection();
            break;
          case "subdivision":
            isValid = validateSubDivisionSection();
            break;
          case "fees":
            isValid = validateFeesSection();
            break;
        }

        if (!isValid) {
          return;
        }
      }

      setActiveSection(sectionId);
    },
    [
      activeSection,
      validateCompanySection,
      validateSubDivisionSection,
      validateFeesSection,
    ]
  );

  const formatPeriodicityForAPI = useCallback((periodicity: string) => {
    if (!periodicity) return "";
    return periodicity.trim().toUpperCase().replace(/\s+/g, "_");
  }, []);

  const buildFeeConfiguration = useCallback((form: DivisionForm) => {
    const items: any[] = [];

    const normCurrency = (c: string) =>
      c === "PERCENTAGE" ? "PERCENTAGE" : "USD";

    const addItem = (
      category: string,
      feeType: string,
      fee: any,
      feeName?: string
    ) => {
      if (!fee || !fee.amount || fee.amount <= 0) return;
      items.push({
        category,
        feeType,
        ...(feeName ? { feeName } : {}),
        amount: fee.amount,
        currencyType: normCurrency(fee.currencyType),
        periodicity: formatPeriodicityForAPI(fee.periodicity),
        sortOrder: items.length,
      });
    };

    // Fixed fees
    addItem(
      "FIXED", "REGISTRATION",
      form.feeTypes.find((f) => f.type === "Registration" && f.isFixed)
    );
    addItem(
      "FIXED", "SERVICE_FEE",
      form.feeTypes.find((f) => f.type === "Service Fee" && f.isFixed)
    );
    addItem(
      "FIXED", "SECURITY_DEPOSIT",
      form.feeTypes.find((f) => f.type === "Security Deposit" && f.isFixed)
    );

    // Custom fees
    form.feeTypes
      .filter(
        (f) => f.isCustom && f.amount > 0 && (f.type?.trim() || f.name?.trim())
      )
      .forEach((f) =>
        addItem("FIXED", "CUSTOM", f, f.type || f.name || "")
      );

    // Local employee fees
    addItem(
      "LOCAL_EMPLOYEE", "ONBOARDING_FEE",
      form.feeTypes.find((f) => f.type === "Onboarding Fee" && f.category === "local")
    );
    addItem(
      "LOCAL_EMPLOYEE", "HR_MANAGEMENT",
      form.feeTypes.find((f) => f.type === "HR Management" && f.category === "local")
    );

    // Expat employee fees
    addItem(
      "EXPAT_EMPLOYEE", "ONBOARDING_FEE",
      form.feeTypes.find((f) => f.type === "Onboarding Fee" && f.category === "expat")
    );
    addItem(
      "EXPAT_EMPLOYEE", "HR_MANAGEMENT",
      form.feeTypes.find((f) => f.type === "HR Management" && f.category === "expat")
    );
    form.feeTypes
      .filter((f: any) => f.isVisaFee && f.amount > 0 && f.feeName?.trim())
      .forEach((f: any) => {
        addItem("EXPAT_EMPLOYEE", "VISA_PROCESSING", f, f.feeName);
      });

    return items;
  }, [formatPeriodicityForAPI]);

  const formatFormData = useCallback(
    (form: DivisionForm) => {
      const formattedData: any = {
        company: {
          companyName: form.companyName || "",
          registrationNumber: form.companyRegistrationNumber || "",
          ownerName: form.companyOwnerName || "",
          phone: form.companyPhoneNumber || "",
          email: form.companyEmail || "",
          productCode: form.companyProductCode || "",
          address: form.companyAddress || "",
          countryName: form.companyCountryName || "",
          ...(form.companySignedDate && { signedDate: form.companySignedDate }),
          ...(form.companyAgreementValidityPeriod && { agreementValidityPeriod: form.companyAgreementValidityPeriod }),
        },
      };

      if (!skipSubDivisions) {
        const validSubDivisions = form.subDivisions
          .filter((subDiv) => subDiv.name.trim() && subDiv.code.trim())
          .map((subDiv) => ({
            lobName: subDiv.name || "",
            lobCode: subDiv.code || "",
            location: getValidSubdivisionLocations(subDiv.location),
            hrbp: subDiv.hrbp || "",
            hrbpLead: subDiv.hrbpLead || "",
            divisionHead: subDiv.divisionHead || "",
            divisionEr: subDiv.divisionEr || "",
          }));

        if (validSubDivisions.length > 0) {
          formattedData.subDivisions = validSubDivisions;
        }
      }

      if (!skipFees) {
        const feeConfiguration = buildFeeConfiguration(form);
        if (feeConfiguration.length > 0) {
          formattedData.feeConfiguration = feeConfiguration;
        }
      }

      return formattedData;
    },
    [skipSubDivisions, skipFees, buildFeeConfiguration]
  );

  const handleSubmit = useCallback(async () => {
    // Validate all sections
    const companyValid = validateCompanySection();
    if (!companyValid) {
      setActiveSection("company");
      return;
    }

    // Only validate sub-divisions if not skipped and has fields
    if (!skipSubDivisions && hasAnySubDivisionFields) {
      const subDivisionsValid = validateSubDivisionSection();
      if (!subDivisionsValid) {
        setActiveSection("subdivision");
        return;
      }
    }

    // Only validate fees if not skipped and has fields
    if (!skipFees && hasAnyFeeFields) {
      const feesValid = validateFeesSection();
      if (!feesValid) {
        setActiveSection("fees");
        return;
      }
    }

    if (!isAuthenticated) {
      toast.error("Authentication Error: Please login again to continue");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = formatFormData(form);
      // console.log("Form data being submitted:", JSON.stringify(formData, null, 2));

      const result = await createFinanceDivision(formData);

      if (result) {
        toast.success(result.message || "Division Created Successfully");
        router.push(redirectPath);
        setForm(initialFormState);
        setSkipSubDivisions(false);
        setSkipFees(false);
        setActiveSection("company");
        setAreAllFeesFilled(false);
      } else {
        toast.error(result.message || "Division Creation Failed");
      }
    } catch (error: any) {
      console.error("Submission error:", error);

      // Handle network errors
      if (error.name === "NetworkError" || !navigator.onLine) {
        toast.error("Network Error: Please check your internet connection");
      }
      // Handle axios/fetch error responses
      else if (error.response) {
        const status = error.response.status;
        const errorData = error.response.data;

        // Handle 401 Unauthorized (Invalid or expired token)
        if (status === 401) {
          if (errorData?.message) {
            toast.error(errorData.message);
          } else {
            toast.error("Authentication Error: Please login again");
          }
        }
        // Handle 400 Bad Request
        else if (status === 400) {
          if (errorData?.errors) {
            const errorMessages = Object.values(errorData.errors).flat() as string[];
            toast.error(
              <div className="space-y-1">
                <div className="font-medium">Validation Error:</div>
                <ul className="list-disc list-inside text-sm">
                  {errorMessages.slice(0, 3).map((msg: string, idx: number) => (
                    <li key={idx}>{msg}</li>
                  ))}
                  {errorMessages.length > 3 && (
                    <li className="text-gray-500">
                      and {errorMessages.length - 3} more errors...
                    </li>
                  )}
                </ul>
              </div>,
              { duration: 5000 }
            );
          } else {
            toast.error(errorData?.message || "Validation Error: Please check your inputs");
          }
        }
        // Handle other HTTP errors
        else {
          const errorMessage = errorData?.message || `Error ${status}: An unexpected error occurred`;
          toast.error(errorMessage);
        }
      }
      // Handle error objects with message property
      else if (error.message) {
        toast.error(error.message);
      }
      // Fallback for unknown errors
      else {
        toast.error("Submission Failed: An unexpected error occurred");
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    form,
    skipSubDivisions,
    skipFees,
    isAuthenticated,
    validateCompanySection,
    validateSubDivisionSection,
    validateFeesSection,
    hasAnySubDivisionFields,
    hasAnyFeeFields,
    router,
    redirectPath,
    formatFormData,
  ]);

  const handleSkipFeesToggle = useCallback(() => {
    const newSkipFees = !skipFees;
    setSkipFees(newSkipFees);

    if (newSkipFees) {
      setAreAllFeesFilled(true);
    } else {
      setAreAllFeesFilled(feeStatus.allComplete);
    }
  }, [skipFees, feeStatus.allComplete]);

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
            Create New Division
          </h1>
          <p className="text-gray-600 mt-2 text-sm">
            Company info, sub-divisions, and fees. HR assignments are done later
            by Senior Manager HR.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          <FormSidebar
            sections={sections}
            activeSection={activeSection}
            onSectionChange={handleSectionChange}
            form={form}
            skipSubDivisions={skipSubDivisions}
            skipFees={skipFees}
            setSkipSubDivisions={setSkipSubDivisions}
            setSkipFees={setSkipFees}
          />

          <div className="flex-1">
            <div className="space-y-6">
              {activeSection === "company" && (
                <CompanyInfoForm
                  form={form}
                  setForm={setForm}
                />
              )}

              {activeSection === "subdivision" && (
                <div>
                  <SubDivisionsForm
                    form={form}
                    setForm={setForm}
                    skipSubDivisions={skipSubDivisions}
                    setSkipSubDivisions={setSkipSubDivisions}
                  />
                  <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-medium text-blue-800 mb-1">
                          Skip Sub-Divisions?
                        </h3>
                        <p className="text-xs text-blue-700">
                          If you don't need sub-divisions, you can skip this
                          section.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSkipSubDivisions(!skipSubDivisions)}
                        className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${skipSubDivisions
                            ? "bg-blue-600 text-white hover:bg-blue-700"
                            : "bg-blue-100 text-blue-700 hover:bg-blue-200"
                          }`}
                      >
                        {skipSubDivisions
                          ? "Skip Selected"
                          : "Skip This Section"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeSection === "fees" && (
                <div>
                  <FeesConfigurationForm
                    form={form}
                    setForm={setForm}
                  />
                  <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-medium text-blue-800 mb-1">
                          Skip Fees?
                        </h3>
                        <p className="text-xs text-blue-700">
                          If you don't need fee configuration, you can skip this
                          section.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSkipFeesToggle}
                        className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${skipFees
                            ? "bg-blue-600 text-white hover:bg-blue-700"
                            : "bg-blue-100 text-blue-700 hover:bg-blue-200"
                          }`}
                      >
                        {skipFees ? "Skip Selected" : "Skip This Section"}
                      </button>
                    </div>

                    {!skipFees && (
                      <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                        <div className="mb-2">
                          <h4 className="text-sm font-medium text-gray-700 mb-1">
                            Fee Configuration Status
                          </h4>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-600">Fixed Fees:</span>
                            <span
                              className={`font-medium ${feeStatus.fixedFeesComplete
                                  ? "text-green-600"
                                  : "text-red-500"
                                }`}
                            >
                              {feeStatus.fixedFeesComplete
                                ? "✓ Complete"
                                : "✗ Incomplete"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-600">
                              Local Employee Fees:
                            </span>
                            <span
                              className={`font-medium ${feeStatus.localFeesComplete
                                  ? "text-green-600"
                                  : "text-red-500"
                                }`}
                            >
                              {feeStatus.localFeesComplete
                                ? "✓ Complete"
                                : "✗ Incomplete"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-600">
                              Expat Employee Fees:
                            </span>
                            <span
                              className={`font-medium ${feeStatus.expatFeesComplete
                                  ? "text-green-600"
                                  : "text-red-500"
                                }`}
                            >
                              {feeStatus.expatFeesComplete
                                ? "✓ Complete"
                                : "✗ Incomplete"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-600">Custom Fees:</span>
                            <span
                              className={`font-medium ${feeStatus.customFeesComplete
                                  ? "text-green-600"
                                  : "text-gray-500"
                                }`}
                            >
                              {feeStatus.customFeesComplete
                                ? "✓ Optional"
                                : "✗ Requires name"}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <FormActions
                activeSection={activeSection}
                isSubmitting={isSubmitting}
                onPrevious={handlePrevious}
                onNext={handleNext}
                onSubmit={handleSubmit}
                sections={sections}
                skipSubDivisions={skipSubDivisions}
                skipFees={skipFees}
                areAllFeesFilled={areAllFeesFilled}
                shouldShowSubmitButton={shouldShowSubmitButton}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}