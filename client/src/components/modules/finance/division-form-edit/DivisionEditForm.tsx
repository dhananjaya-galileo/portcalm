"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Building2,
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  Users,
  DollarSign,
  Tag,
  Plus,
  X,
  ChevronDown,
} from "lucide-react";
import FeesStructureSection from "./FeesConfigurationForm";
// Import the missing types
import {
  DivisionForm,
  FeeCurrencyType,
  FeePeriodicity,
  FeeCategory,
} from "@/types/division-create-form";
import { getUserRoleByFinance, updateFinanceDivision } from "@/api/finance";
import toast from "react-hot-toast";
import SubDivisionLocationsField from "../division-creation-form/SubDivisionLocationsField";
import {
  getValidSubdivisionLocations,
  normalizeSubdivisionLocations,
} from "@/utils/subdivision-location";

// Define validation schemas
const divisionSchema = z.object({
  companyName: z.string().min(1, "Company name is required"),
  productCode: z.string().min(1, "Product code is required"),
  ownerName: z.string().min(1, "Owner name is required"),
  registrationNumber: z.string().min(1, "Registration number is required"),
  phone: z.string().min(1, "Phone number is required"),
  email: z.string().email("Invalid email address"),
  address: z.string().min(1, "Address is required"),
  countryName: z.string().min(1, "Country name is required"),
  isActive: z.boolean(),
  signedDate: z.string().optional(),
  agreementValidityPeriod: z.string().optional(),
});

type DivisionFormData = z.infer<typeof divisionSchema>;

// User interface for dropdown
interface User {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

// Interface for users by role
interface UsersByRole {
  hrbp: User[];
  hrbpHead: User[];
  divisionHead: User[];
  divisionEr: User[];
}

interface SubDivision {
  id: string;
  lobName: string;
  lobCode: string;
  location: string[];
  hrbpId: string;
  hrbpHeadId: string;
  divisionErId: string;
  divisionHeadId: string;
  shiftTime: string;
  isActive: boolean;
  // Store user names for display
  hrbpName?: string;
  hrbpHeadName?: string;
  divisionErName?: string;
  divisionHeadName?: string;
}

interface FeeStructure {
  id: string;
  divisionId: string;
  fixedFees: {
    customFees: Array<{
      feeName: string;
      currencyType: string;
      amount: number;
      periodicity: string;
    }>;
    serviceFee: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
    registration: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
    securityDeposit: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
  };
  localEmployeeFees: {
    hrManagement: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
    onboardingFee: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
  };
  expatEmployeeFees: {
    hrManagement: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
    onboardingFee: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
    // new array format (DB stores multiple visa fees)
    visaProcessingFees?: Array<{
      name: string;
      currencyType: string;
      amount: number;
      periodicity: string;
    }>;
    // legacy single-object format (backward compat)
    visaProcessing?: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
  };
  createdAt: string;
  updatedAt: string;
}

interface ApiDivision {
  id: string;
  companyName: string;
  productCode: string;
  subDivisionId: string | null;
  isActive: boolean;
  phone: string;
  email: string;
  ownerName: string;
  registrationNumber: string;
  address: string;
  countryName?: string;
  signedDate?: string | null;
  agreementValidityPeriod?: string | null;
  createdAt: string;
  updatedAt: string;
  subDivisions: any[];
  userDivisionScopes: any[];
  feeStructure: FeeStructure[];
}

interface DivisionEditFormProps {
  divisionId: string;
  initialData?: ApiDivision;
  onSave?: (data: any) => Promise<void>;
  onCancel?: () => void;
}

// Default fee form structure - with all required DivisionForm properties
const defaultFeeForm: DivisionForm = {
  // Company Information - all required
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

  // Sub Divisions - required empty array
  subDivisions: [],

  // Fees - your fee types array
  feeTypes: [
    // Fixed fees
    {
      id: "service-fee",
      type: "Service Fee",
      name: "Service Fee",
      feeName: "Service Fee",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "MONTHLY" as FeePeriodicity,
      category: "both" as FeeCategory,
      isFixed: true,
      isCustom: false,
    },
    {
      id: "registration-fee",
      type: "Registration",
      name: "Registration",
      feeName: "Registration",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "ONE_TIME" as FeePeriodicity,
      category: "both" as FeeCategory,
      isFixed: true,
      isCustom: false,
    },
    {
      id: "security-deposit",
      type: "Security Deposit",
      name: "Security Deposit",
      feeName: "Security Deposit",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "ONE_TIME" as FeePeriodicity,
      category: "both" as FeeCategory,
      isFixed: true,
      isCustom: false,
    },
    // Local employee fees
    {
      id: "local-hr-management",
      type: "HR Management (Local)",
      name: "HR Management (Local)",
      feeName: "HR Management (Local)",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "ONE_TIME" as FeePeriodicity,
      category: "local" as FeeCategory,
      isFixed: false,
      isCustom: false,
    },
    {
      id: "local-onboarding",
      type: "Onboarding Fee (Local)",
      name: "Onboarding Fee (Local)",
      feeName: "Onboarding Fee (Local)",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "ONE_TIME" as FeePeriodicity,
      category: "local" as FeeCategory,
      isFixed: false,
      isCustom: false,
    },
    // Expat employee fees
    {
      id: "expat-hr-management",
      type: "HR Management (Expat)",
      name: "HR Management (Expat)",
      feeName: "HR Management (Expat)",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "ONE_TIME" as FeePeriodicity,
      category: "expat" as FeeCategory,
      isFixed: false,
      isCustom: false,
    },
    {
      id: "expat-onboarding",
      type: "Onboarding Fee (Expat)",
      name: "Onboarding Fee (Expat)",
      feeName: "Onboarding Fee (Expat)",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "ONE_TIME" as FeePeriodicity,
      category: "expat" as FeeCategory,
      isFixed: false,
      isCustom: false,
    },
    {
      id: "visa-processing",
      type: "Visa Processing",
      name: "Visa Processing",
      feeName: "Visa Processing",
      currencyType: "USD" as FeeCurrencyType,
      amount: 0,
      periodicity: "ONE_TIME" as FeePeriodicity,
      category: "expat" as FeeCategory,
      isFixed: false,
      isCustom: false,
    },
  ],
};

// Role mapping
const ROLE_MAP = {
  hrbp: "HRBP",
  hrbpHead: "HRBP_HEAD",
  divisionHead: "DIVISION_HEAD",
  divisionEr: "DIVISION_ER",
} as const;

// Helper function to fetch users by role
const fetchUsersByRole = async (role: keyof typeof ROLE_MAP) => {
  try {
    const response = await getUserRoleByFinance(ROLE_MAP[role]);

    // assuming backend response shape: { success: true, data: [] }
    return response?.data || [];
  } catch (error) {
    console.error(`Error fetching ${role} users:`, error);
    return [];
  }
};

// Function to convert FeeStructure to DivisionForm format
const transformFeeStructureToDivisionForm = (
  feeStructure: FeeStructure
): DivisionForm => {
  // Start with a copy of defaultFeeForm to get all required properties
  const result: DivisionForm = {
    ...defaultFeeForm,
    feeTypes: [...defaultFeeForm.feeTypes], // Create a new array for feeTypes
  };

  // Helper function to safely convert currency type
  const toFeeCurrencyType = (currencyType: string): FeeCurrencyType => {
    const upper = currencyType.toUpperCase();
    return upper === "USD" || upper === "PERCENTAGE"
      ? (upper as FeeCurrencyType)
      : ("USD" as FeeCurrencyType);
  };

  // Helper function to safely convert periodicity
  const toFeePeriodicity = (periodicity: string): FeePeriodicity => {
    const upper = periodicity.toUpperCase();
    return upper === "ONE_TIME" || upper === "MONTHLY" || upper === "ANNUAL"
      ? (upper as FeePeriodicity)
      : ("ONE_TIME" as FeePeriodicity);
  };

  // Helper function to safely convert category
  const toFeeCategory = (category: string): FeeCategory => {
    const lower = category.toLowerCase();
    return lower === "local" || lower === "expat" || lower === "both"
      ? (lower as FeeCategory)
      : ("both" as FeeCategory);
  };

  // Update fixed fees
  const serviceFeeIndex = result.feeTypes.findIndex(
    (f) => f.type === "Service Fee"
  );
  if (serviceFeeIndex !== -1 && feeStructure.fixedFees?.serviceFee) {
    result.feeTypes[serviceFeeIndex] = {
      ...result.feeTypes[serviceFeeIndex],
      currencyType: toFeeCurrencyType(
        feeStructure.fixedFees.serviceFee.currencyType
      ),
      amount: feeStructure.fixedFees.serviceFee.amount,
      periodicity: toFeePeriodicity(
        feeStructure.fixedFees.serviceFee.periodicity
      ),
    };
  }

  const registrationIndex = result.feeTypes.findIndex(
    (f) => f.type === "Registration"
  );
  if (registrationIndex !== -1 && feeStructure.fixedFees?.registration) {
    result.feeTypes[registrationIndex] = {
      ...result.feeTypes[registrationIndex],
      currencyType: toFeeCurrencyType(
        feeStructure.fixedFees.registration.currencyType
      ),
      amount: feeStructure.fixedFees.registration.amount,
      periodicity: toFeePeriodicity(
        feeStructure.fixedFees.registration.periodicity
      ),
    };
  }

  const securityDepositIndex = result.feeTypes.findIndex(
    (f) => f.type === "Security Deposit"
  );
  if (securityDepositIndex !== -1 && feeStructure.fixedFees?.securityDeposit) {
    result.feeTypes[securityDepositIndex] = {
      ...result.feeTypes[securityDepositIndex],
      currencyType: toFeeCurrencyType(
        feeStructure.fixedFees.securityDeposit.currencyType
      ),
      amount: feeStructure.fixedFees.securityDeposit.amount,
      periodicity: toFeePeriodicity(
        feeStructure.fixedFees.securityDeposit.periodicity
      ),
    };
  }

  // Update local employee fees
  const localHrIndex = result.feeTypes.findIndex(
    (f) => f.type === "HR Management (Local)"
  );
  if (localHrIndex !== -1) {
    result.feeTypes[localHrIndex] = {
      ...result.feeTypes[localHrIndex],
      currencyType: toFeeCurrencyType(
        feeStructure.localEmployeeFees.hrManagement.currencyType
      ),
      amount: feeStructure.localEmployeeFees.hrManagement.amount,
      periodicity: toFeePeriodicity(
        feeStructure.localEmployeeFees.hrManagement.periodicity
      ),
      category: "local" as FeeCategory,
    };
  }

  const localOnboardingIndex = result.feeTypes.findIndex(
    (f) => f.type === "Onboarding Fee (Local)"
  );
  if (localOnboardingIndex !== -1) {
    result.feeTypes[localOnboardingIndex] = {
      ...result.feeTypes[localOnboardingIndex],
      currencyType: toFeeCurrencyType(
        feeStructure.localEmployeeFees.onboardingFee.currencyType
      ),
      amount: feeStructure.localEmployeeFees.onboardingFee.amount,
      periodicity: toFeePeriodicity(
        feeStructure.localEmployeeFees.onboardingFee.periodicity
      ),
      category: "local" as FeeCategory,
    };
  }

  // Update expat employee fees
  const expatHrIndex = result.feeTypes.findIndex(
    (f) => f.type === "HR Management (Expat)"
  );
  if (expatHrIndex !== -1) {
    result.feeTypes[expatHrIndex] = {
      ...result.feeTypes[expatHrIndex],
      currencyType: toFeeCurrencyType(
        feeStructure.expatEmployeeFees.hrManagement.currencyType
      ),
      amount: feeStructure.expatEmployeeFees.hrManagement.amount,
      periodicity: toFeePeriodicity(
        feeStructure.expatEmployeeFees.hrManagement.periodicity
      ),
      category: "expat" as FeeCategory,
    };
  }

  const expatOnboardingIndex = result.feeTypes.findIndex(
    (f) => f.type === "Onboarding Fee (Expat)"
  );
  if (expatOnboardingIndex !== -1) {
    result.feeTypes[expatOnboardingIndex] = {
      ...result.feeTypes[expatOnboardingIndex],
      currencyType: toFeeCurrencyType(
        feeStructure.expatEmployeeFees.onboardingFee.currencyType
      ),
      amount: feeStructure.expatEmployeeFees.onboardingFee.amount,
      periodicity: toFeePeriodicity(
        feeStructure.expatEmployeeFees.onboardingFee.periodicity
      ),
      category: "expat" as FeeCategory,
    };
  }

  // Handle visaProcessing: DB stores as visaProcessingFees[] (new) or visaProcessing (legacy)
  const visaProcessing = feeStructure.expatEmployeeFees?.visaProcessing;
  const visaProcessingFees: any[] = Array.isArray(
    feeStructure.expatEmployeeFees?.visaProcessingFees
  )
    ? feeStructure.expatEmployeeFees.visaProcessingFees
    : visaProcessing
      ? [visaProcessing]
      : [];

  // Remove the placeholder "Visa Processing" entry
  const visaProcessingIndex = result.feeTypes.findIndex(
    (f) => f.type === "Visa Processing"
  );
  if (visaProcessingIndex !== -1) {
    result.feeTypes.splice(visaProcessingIndex, 1);
  }

  // Re-add one entry per visa fee stored in DB
  visaProcessingFees.forEach((vf: any, index: number) => {
    result.feeTypes.push({
      id: `visa-${index}`,
      type: "Visa Processing",
      name: vf.name || vf.feeName || `Visa Processing Fee ${index + 1}`,
      feeName: vf.name || vf.feeName || `Visa Processing Fee ${index + 1}`,
      currencyType: toFeeCurrencyType(vf.currencyType),
      amount: vf.amount ?? 0,
      periodicity: toFeePeriodicity(vf.periodicity),
      category: "expat" as FeeCategory,
      isFixed: false,
      isCustom: false,
    });
  });

  // Add custom fees
  feeStructure.fixedFees.customFees.forEach((customFee, index) => {
    result.feeTypes.push({
      id: `custom-${index}`,
      type: customFee.feeName,
      name: customFee.feeName,
      feeName: customFee.feeName,
      currencyType: toFeeCurrencyType(customFee.currencyType),
      amount: customFee.amount,
      periodicity: toFeePeriodicity(customFee.periodicity),
      category: "both" as FeeCategory,
      isFixed: true,
      isCustom: true,
    });
  });

  return result;
};

// Returns flat FeeItemDto[] array matching the backend Zod schema
const normCurrency = (c: string | undefined): "USD" | "PERCENTAGE" =>
  c?.toUpperCase() === "PERCENTAGE" ? "PERCENTAGE" : "USD";

const transformFeeFormDataToApiFormat = (formData: DivisionForm): any[] => {
  const items: any[] = [];
  const addItem = (
    category: string,
    feeType: string,
    fee: (typeof formData.feeTypes)[number] | undefined,
    feeName?: string
  ) => {
    if (!fee) return;
    items.push({
      category,
      feeType,
      ...(feeName ? { feeName } : {}),
      amount: fee.amount ?? 0,
      currencyType: normCurrency(fee.currencyType),
      periodicity: fee.periodicity || "ONE_TIME",
      sortOrder: items.length,
    });
  };

  addItem("FIXED", "REGISTRATION", formData.feeTypes.find((f) => f.type === "Registration"));
  addItem("FIXED", "SERVICE_FEE", formData.feeTypes.find((f) => f.type === "Service Fee"));
  addItem("FIXED", "SECURITY_DEPOSIT", formData.feeTypes.find((f) => f.type === "Security Deposit"));
  formData.feeTypes.filter((f) => f.isFixed && f.isCustom).forEach((fee) => {
    addItem("FIXED", "CUSTOM", fee, fee.feeName);
  });

  addItem("LOCAL_EMPLOYEE", "HR_MANAGEMENT", formData.feeTypes.find((f) => f.type === "HR Management (Local)"));
  addItem("LOCAL_EMPLOYEE", "ONBOARDING_FEE", formData.feeTypes.find((f) => f.type === "Onboarding Fee (Local)"));

  addItem("EXPAT_EMPLOYEE", "HR_MANAGEMENT", formData.feeTypes.find((f) => f.type === "HR Management (Expat)"));
  addItem("EXPAT_EMPLOYEE", "ONBOARDING_FEE", formData.feeTypes.find((f) => f.type === "Onboarding Fee (Expat)"));
  addItem("EXPAT_EMPLOYEE", "VISA_PROCESSING", formData.feeTypes.find((f) => f.type === "Visa Processing"));

  return items;
};

// Returns flat FeeItemDto[] array matching the backend Zod schema
const transformFeeStructureToApiFormat = (feeStructure: FeeStructure): any[] => {
  const items: any[] = [];
  const addItem = (category: string, feeType: string, fee: any, feeName?: string) => {
    if (!fee) return;
    items.push({
      category,
      feeType,
      ...(feeName ? { feeName } : {}),
      amount: fee.amount ?? 0,
      currencyType: normCurrency(fee.currencyType),
      periodicity: fee.periodicity || "ONE_TIME",
      sortOrder: items.length,
    });
  };

  addItem("FIXED", "REGISTRATION", feeStructure.fixedFees.registration);
  addItem("FIXED", "SERVICE_FEE", feeStructure.fixedFees.serviceFee);
  addItem("FIXED", "SECURITY_DEPOSIT", feeStructure.fixedFees.securityDeposit);
  feeStructure.fixedFees.customFees?.forEach((fee: any) => {
    addItem("FIXED", "CUSTOM", fee, fee.feeName);
  });

  addItem("LOCAL_EMPLOYEE", "HR_MANAGEMENT", feeStructure.localEmployeeFees.hrManagement);
  addItem("LOCAL_EMPLOYEE", "ONBOARDING_FEE", feeStructure.localEmployeeFees.onboardingFee);

  addItem("EXPAT_EMPLOYEE", "HR_MANAGEMENT", feeStructure.expatEmployeeFees.hrManagement);
  addItem("EXPAT_EMPLOYEE", "ONBOARDING_FEE", feeStructure.expatEmployeeFees.onboardingFee);

  // Handle visaProcessingFees as array (new format) or single object (legacy)
  const visaFees = feeStructure.expatEmployeeFees.visaProcessingFees;
  if (Array.isArray(visaFees) && visaFees.length > 0) {
    visaFees.forEach((vf) => {
      items.push({
        category: "EXPAT_EMPLOYEE",
        feeType: "VISA_PROCESSING",
        feeName: vf.name,
        amount: vf.amount ?? 0,
        currencyType: normCurrency(vf.currencyType),
        periodicity: vf.periodicity || "ONE_TIME",
        sortOrder: items.length,
      });
    });
  } else if (feeStructure.expatEmployeeFees.visaProcessing) {
    addItem("EXPAT_EMPLOYEE", "VISA_PROCESSING", feeStructure.expatEmployeeFees.visaProcessing);
  }

  return items;
};

export default function DivisionEditForm({
  divisionId,
  initialData,
  onSave,
  onCancel,
}: DivisionEditFormProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<"basic" | "subdivisions" | "fees">(
    "basic"
  );
  const [subDivisions, setSubDivisions] = useState<SubDivision[]>([]);
  const [skipSubDivisions, setSkipSubDivisions] = useState(false);
  const [feeFormData, setFeeFormData] = useState<DivisionForm>(defaultFeeForm);
  const [formData, setFormData] = useState<DivisionFormData>({
    companyName: "",
    productCode: "",
    ownerName: "",
    registrationNumber: "",
    phone: "",
    email: "",
    address: "",
    countryName: "",
    isActive: true,
    signedDate: "",
    agreementValidityPeriod: "",
  });
  const feesConfigRef = useRef<{ save: () => Promise<void> }>(null);
  // State for user dropdowns
  const [usersByRole, setUsersByRole] = useState<UsersByRole>({
    hrbp: [],
    hrbpHead: [],
    divisionHead: [],
    divisionEr: [],
  });
  const [loadingUsers, setLoadingUsers] = useState(false);
  // Track if users have been loaded to prevent re-fetching
  const [usersLoaded, setUsersLoaded] = useState(false);
  // Track updated fee structure directly from FeesConfigurationForm
  const [updatedFeeStructure, setUpdatedFeeStructure] =
    useState<FeeStructure | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    getValues,
  } = useForm<DivisionFormData>({
    resolver: zodResolver(divisionSchema),
    defaultValues: {
      companyName: "",
      productCode: "",
      ownerName: "",
      registrationNumber: "",
      phone: "",
      email: "",
      address: "",
      countryName: "",
      isActive: true,
      signedDate: "",
      agreementValidityPeriod: "",
    },
  });

  // If initialData changes (from props), reset the form
  useEffect(() => {
    if (initialData) {
      const formValues = {
        companyName: initialData.companyName,
        productCode: initialData.productCode,
        ownerName: initialData.ownerName,
        registrationNumber: initialData.registrationNumber,
        phone: initialData.phone,
        email: initialData.email,
        address: initialData.address,
        countryName: initialData.countryName ?? "",
        isActive: initialData.isActive,
        signedDate: initialData.signedDate
          ? new Date(initialData.signedDate).toISOString().split("T")[0]
          : "",
        agreementValidityPeriod: initialData.agreementValidityPeriod ?? "",
      };
      reset(formValues);
      setFormData(formValues);

      // Set sub divisions with user names from initialData
      const subDivs: SubDivision[] = initialData.subDivisions.map((subDiv) => {
        // Keep the original database ID
        const id = subDiv.id;

        // Extract user names from the nested objects in initialData
        const hrbpName = subDiv.hrbp?.name || "";
        const hrbpHeadName = subDiv.hrbpHead?.name || "";
        const divisionErName = subDiv.divisionEr?.name || "";
        const divisionHeadName = subDiv.divisionHead?.name || "";

        const rawShift = subDiv.shiftTime;
        const shiftTimeStr =
          typeof rawShift === "string"
            ? rawShift || "09:00-18:00"
            : Array.isArray(rawShift) && rawShift.length
              ? rawShift[0]
              : "09:00-18:00";
        return {
          id, // This will be the real database ID
          lobName: subDiv.lobName || subDiv.name || "",
          lobCode: subDiv.lobCode || subDiv.code || "",
          location: normalizeSubdivisionLocations(subDiv.location),
          hrbpId: subDiv.hrbpId || "",
          hrbpHeadId: subDiv.hrbpHeadId || "",
          divisionErId: subDiv.divisionErId || "",
          divisionHeadId: subDiv.divisionHeadId || "",
          shiftTime: shiftTimeStr,
          isActive: subDiv.isActive !== undefined ? subDiv.isActive : true,
          hrbpName,
          hrbpHeadName,
          divisionErName,
          divisionHeadName,
        };
      });
      setSubDivisions(subDivs);

      // Set fee structure if exists
      if (initialData.feeStructure && initialData.feeStructure.length > 0) {
        const feeStructure = initialData.feeStructure[0];
        // Store the original fee structure
        setUpdatedFeeStructure(feeStructure);

        // Also update the feeFormData for backward compatibility
        const transformedForm =
          transformFeeStructureToDivisionForm(feeStructure);
        setFeeFormData(transformedForm);
      }
    }
  }, [initialData, reset]);

  // Update form data when fields change
  useEffect(() => {
    const values = getValues();
    setFormData(values);
  }, [getValues]);

  const handleSubDivisionChange = (
    id: string,
    field: keyof SubDivision,
    value: string | string[] | boolean
  ) => {
    setSubDivisions((prev) =>
      prev.map((subDiv) => {
        if (subDiv.id === id) {
          const updatedSubDiv = { ...subDiv, [field]: value };

          // When user ID changes, update the corresponding name
          if (field === "hrbpId" && value) {
            const selectedUser = usersByRole.hrbp.find(
              (user) => user.id === value
            );
            updatedSubDiv.hrbpName = selectedUser?.name || "";
          } else if (field === "hrbpHeadId" && value) {
            const selectedUser = usersByRole.hrbpHead.find(
              (user) => user.id === value
            );
            updatedSubDiv.hrbpHeadName = selectedUser?.name || "";
          } else if (field === "divisionErId" && value) {
            const selectedUser = usersByRole.divisionEr.find(
              (user) => user.id === value
            );
            updatedSubDiv.divisionErName = selectedUser?.name || "";
          } else if (field === "divisionHeadId" && value) {
            const selectedUser = usersByRole.divisionHead.find(
              (user) => user.id === value
            );
            updatedSubDiv.divisionHeadName = selectedUser?.name || "";
          }

          return updatedSubDiv;
        }
        return subDiv;
      })
    );
  };

  const addSubDivision = () => {
    const newSubDivision: SubDivision = {
      id: `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, // Use temp- prefix
      lobName: "",
      lobCode: "",
      location: [""],
      hrbpId: "",
      hrbpHeadId: "",
      divisionErId: "",
      divisionHeadId: "",
      shiftTime: "09:00-18:00",
      isActive: true,
      hrbpName: "",
      hrbpHeadName: "",
      divisionErName: "",
      divisionHeadName: "",
    };
    setSubDivisions((prev) => [...prev, newSubDivision]);
  };

  const removeSubDivision = (id: string) => {
    if (subDivisions.length > 1) {
      setSubDivisions((prev) => prev.filter((subDiv) => subDiv.id !== id));
    }
  };

  const handleFeeFormUpdate = (form: DivisionForm) => {
    setFeeFormData(form);
  };

  const handleFeeUpdate = async (updatedFees: any) => {
    try {
      setIsSaving(true);
      setError(null);

      // Store the updated fee structure
      setUpdatedFeeStructure(updatedFees);

      // Also update the feeFormData for backward compatibility
      const transformedForm = transformFeeStructureToDivisionForm(updatedFees);
      setFeeFormData(transformedForm);

      // console.log("Updated fees stored:", updatedFees);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Failed to update fees"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    try {
      setIsLoading(true);
      setError(null);
      setSuccess(false);

      if (feesConfigRef.current) {
        await feesConfigRef.current.save();
      }

      // Validate basic form data
      const basicFormData = getValues();

      // Determine which fee data to use
      let feeConfiguration;

      if (updatedFeeStructure) {
        // Use the directly updated fee structure from FeesConfigurationForm
        // console.log("Using updated fee structure from FeesConfigurationForm");
        feeConfiguration =
          transformFeeStructureToApiFormat(updatedFeeStructure);
      } else if (feeFormData.feeTypes.some((fee) => fee.amount > 0)) {
        // Use the feeFormData (backward compatibility)
        // console.log("Using feeFormData");
        // feeConfiguration = transformFeeFormDataToApiFormat(feeFormData);
      } else {
        // No fees configured
        feeConfiguration = transformFeeFormDataToApiFormat(defaultFeeForm);
      }

      // Prepare the complete data object matching your API structure
      const apiData = {
        company: {
          companyName: basicFormData.companyName,
          registrationNumber: basicFormData.registrationNumber,
          ownerName: basicFormData.ownerName,
          phone: basicFormData.phone,
          email: basicFormData.email,
          productCode: basicFormData.productCode,
          address: basicFormData.address,
          countryName: basicFormData.countryName ?? "",
          isActive: basicFormData.isActive,
          ...(basicFormData.signedDate && { signedDate: basicFormData.signedDate }),
          ...(basicFormData.agreementValidityPeriod && { agreementValidityPeriod: basicFormData.agreementValidityPeriod }),
        },
        subDivisions: skipSubDivisions
          ? []
          : subDivisions
            .map((subDiv) => {
              // Only include sub-division if it has a lobName and lobCode
              if (!subDiv.lobName.trim() || !subDiv.lobCode.trim()) {
                return null;
              }

              // Build the sub-division object
              const subDivisionObj: any = {
                lobName: subDiv.lobName,
                lobCode: subDiv.lobCode,
                location: getValidSubdivisionLocations(subDiv.location),
                isActive: subDiv.isActive,
              };

              // Only include id if it's an existing sub-division (not a temporary one)
              if (subDiv.id && !subDiv.id.startsWith("temp-")) {
                subDivisionObj.id = subDiv.id;
              }

              // HR assignment is done by Senior Manager HR, not in finance edit
              return subDivisionObj;
            })
            .filter((subDiv) => subDiv !== null),
        feeConfiguration,
      };
      if (onSave) {
        await onSave(apiData);
      } else {
        // If no onSave prop provided, log and call API directly
        // console.log("Calling edit API with data...");

        try {
          const result = await updateFinanceDivision(divisionId, apiData);

          // console.log(" API response:", result);

          if (result?.success === true) {
            toast.success("Division updated successfully ");

            setSuccess(true);

            router.push("/finance/division");
          } else {
            toast.error(result?.message || "Failed to update division");
          }
        } catch (error: any) {
          console.error("Update failed:", error?.message || error);
          toast.error(error?.message || "Something went wrong");
        } finally {
          setIsLoading(false);
        }
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "An error occurred");
      console.error(" Error submitting division data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    } else {
      router.back();
    }
  };

  // Helper function to check if a user exists in the fetched list
  const userExists = (userId: string, role: keyof UsersByRole) => {
    return usersByRole[role].some((user) => user.id === userId);
  };

  // Helper function to get display value for dropdown
  const getDisplayValue = (
    subDiv: SubDivision,
    field: "hrbpId" | "hrbpHeadId" | "divisionErId" | "divisionHeadId"
  ) => {
    const userId = subDiv[field];
    if (!userId) return "";

    // First check if we have the name stored in subDiv
    const nameField = field.replace("Id", "Name") as keyof SubDivision;
    if (subDiv[nameField]) {
      return subDiv[nameField] as string;
    }

    // If not, find the user in the usersByRole
    let userList: User[] = [];
    if (field === "hrbpId") userList = usersByRole.hrbp;
    else if (field === "hrbpHeadId") userList = usersByRole.hrbpHead;
    else if (field === "divisionErId") userList = usersByRole.divisionEr;
    else if (field === "divisionHeadId") userList = usersByRole.divisionHead;

    const user = userList.find((u) => u.id === userId);
    return user ? user.name : userId;
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <button
              onClick={handleCancel}
              className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
              disabled={isLoading || isSaving}
            >
              <ArrowLeft className="h-5 w-5 text-gray-600" />
            </button>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center border border-blue-200">
                <Building2 className="h-5 w-5 text-blue-700" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold text-gray-900">
                  Edit Division: {initialData?.companyName || "Loading..."}
                </h1>
                <p className="text-sm text-gray-600">
                  Update division information, sub-divisions, and fee structure
                </p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex space-x-1 border-b border-gray-300 mb-6">
            <button
              onClick={() => setActiveTab("basic")}
              className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${activeTab === "basic"
                ? "bg-white border-t border-l border-r border-gray-300 text-blue-600"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
            >
              <Building2 className="h-4 w-4 inline mr-2" />
              Basic Info
            </button>
            <button
              onClick={() => setActiveTab("subdivisions")}
              className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${activeTab === "subdivisions"
                ? "bg-white border-t border-l border-r border-gray-300 text-blue-600"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
            >
              <Tag className="h-4 w-4 inline mr-2" />
              Sub-Divisions ({subDivisions.length})
            </button>
            <button
              onClick={() => setActiveTab("fees")}
              className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${activeTab === "fees"
                ? "bg-white border-t border-l border-r border-gray-300 text-blue-600"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
            >
              <DollarSign className="h-4 w-4 inline mr-2" />
              Fee Structure
            </button>
          </div>

          {/* Success Message */}
          {/* {success && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
              <div className="flex items-center">
                <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center mr-3">
                  <AlertCircle className="h-4 w-4 text-green-600" />
                </div>
                <div>
                  <p className="font-medium text-green-800">
                    Fee structure updated successfully
                  </p>
                  <p className="text-sm text-green-700">
                    Remember to save the entire division to persist all changes
                  </p>
                </div>
              </div>
            </div>
          )} */}

          {/* Error Message */}
          {/* {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-center">
                <div className="h-8 w-8 rounded-full bg-red-100 flex items-center justify-center mr-3">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                </div>
                <div>
                  <p className="font-medium text-red-800">Error</p>
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              </div>
            </div>
          )} */}
        </div>

        {/* Basic Info Tab */}
        {activeTab === "basic" && (
          <div className="bg-white rounded-lg border border-gray-300 shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-300">
              <h2 className="text-lg font-semibold text-gray-900">
                Basic Information
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Update company details and registration information
              </p>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    {...register("companyName")}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter company name"
                  />
                  {errors.companyName && (
                    <p className="mt-1 text-sm text-red-600">
                      {errors.companyName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Product Code *
                  </label>
                  <input
                    type="text"
                    {...register("productCode")}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter product code"
                  />
                  {errors.productCode && (
                    <p className="mt-1 text-sm text-red-600">
                      {errors.productCode.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Owner Name *
                  </label>
                  <input
                    type="text"
                    {...register("ownerName")}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter owner name"
                  />
                  {errors.ownerName && (
                    <p className="mt-1 text-sm text-red-600">
                      {errors.ownerName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Registration Number *
                  </label>
                  <input
                    type="text"
                    {...register("registrationNumber")}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter registration number"
                  />
                  {errors.registrationNumber && (
                    <p className="mt-1 text-sm text-red-600">
                      {errors.registrationNumber.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-6 border-t border-gray-200">
                <h3 className="text-base font-semibold text-gray-900 mb-4">
                  Contact Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      {...register("phone")}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter phone number"
                    />
                    {errors.phone && (
                      <p className="mt-1 text-sm text-red-600">
                        {errors.phone.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      {...register("email")}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Enter email address"
                    />
                    {errors.email && (
                      <p className="mt-1 text-sm text-red-600">
                        {errors.email.message}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Address *
                    </label>
                    <textarea
                      {...register("address")}
                      rows={3}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                      placeholder="Enter full address"
                    />
                    {errors.address && (
                      <p className="mt-1 text-sm text-red-600">
                        {errors.address.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Country Name *
                    </label>
                    <input
                      type="text"
                      {...register("countryName")}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="e.g., Sri Lanka"
                    />
                    {errors.countryName && (
                      <p className="mt-1 text-sm text-red-600">
                        {errors.countryName.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Signed Date
                    </label>
                    <input
                      type="date"
                      {...register("signedDate")}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Agreement Validity Period
                    </label>
                    <select
                      {...register("agreementValidityPeriod")}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                    >
                      <option value="">Select validity period</option>
                      <option value="1">1 Year</option>
                      <option value="2">2 Years</option>
                      <option value="3">3 Years</option>
                      <option value="4">4 Years</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sub-Divisions Tab */}
        {activeTab === "subdivisions" && (
          <div className="bg-white rounded-lg border border-gray-300 shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-300">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-gradient-to-br from-green-500 to-emerald-600 rounded-lg">
                    <Tag className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">
                      Sub Divisions
                    </h2>
                    <p className="text-sm text-gray-600">
                      Configure business units (name, LOB code, locations).
                      HR assignments are done by Senior Manager HR.
                    </p>
                  </div>
                </div>
                {!skipSubDivisions && (
                  <button
                    type="button"
                    onClick={addSubDivision}
                    className="px-3 py-2 text-sm bg-green-50 text-green-600 hover:bg-green-100 rounded-lg flex items-center gap-2 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    Add Sub Division
                  </button>
                )}
              </div>
            </div>

            {!skipSubDivisions ? (
              <div className="p-6 space-y-6">
                {subDivisions.map((subDiv, index) => (
                  <div
                    key={subDiv.id}
                    className="border border-gray-200 rounded-lg p-6 bg-gray-50 hover:border-green-200 transition-colors"
                  >
                    {/* Remove button */}
                    {subDivisions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSubDivision(subDiv.id)}
                        className="float-right p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                        title="Remove division"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}

                    <div className="flex items-center gap-3 mb-6">
                      <div className="h-8 w-8 flex items-center justify-center bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-lg font-semibold">
                        {index + 1}
                      </div>
                      <h3 className="text-base font-medium text-gray-900">
                        Sub Division {index + 1}
                      </h3>
                    </div>

                    <div className="space-y-4">
                      <h4 className="text-sm font-medium text-gray-700 border-b border-gray-200 pb-2">
                        Division Details
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm font-medium text-gray-700 mb-2 block">
                            LOB Name *
                          </label>
                          <input
                            type="text"
                            value={subDiv.lobName}
                            onChange={(e) =>
                              handleSubDivisionChange(
                                subDiv.id,
                                "lobName",
                                e.target.value
                              )
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="e.g., Software Development"
                          />
                        </div>

                        <div>
                          <label className="text-sm font-medium text-gray-700 mb-2 block">
                            LOB Code *
                          </label>
                          <input
                            type="text"
                            value={subDiv.lobCode}
                            onChange={(e) =>
                              handleSubDivisionChange(
                                subDiv.id,
                                "lobCode",
                                e.target.value
                              )
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="e.g., SD-001"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <SubDivisionLocationsField
                            locations={subDiv.location}
                            onChange={(locations) =>
                              handleSubDivisionChange(
                                subDiv.id,
                                "location",
                                locations
                              )
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center">
                <Tag className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-700 mb-2">
                  Sub-Divisions Skipped
                </h3>
                <p className="text-gray-500 mb-4">
                  This section has been skipped. No sub-divisions will be
                  created.
                </p>
                <button
                  type="button"
                  onClick={() => setSkipSubDivisions(false)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Enable Sub-Divisions
                </button>
              </div>
            )}
          </div>
        )}

        {/* Fee Structure Tab */}
        {activeTab === "fees" && (
          <FeesStructureSection
            ref={feesConfigRef}
            feeStructure={initialData?.feeStructure}
            onUpdate={handleFeeUpdate}
          />
        )}

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between pt-6 border-t border-gray-300">
          <div className="flex gap-3">
            {activeTab !== "basic" && (
              <button
                type="button"
                onClick={() =>
                  setActiveTab(activeTab === "fees" ? "subdivisions" : "basic")
                }
                className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors"
                disabled={isLoading}
              >
                ←{" "}
                {activeTab === "fees"
                  ? "Back to Sub-Divisions"
                  : "Back to Basic Info"}
              </button>
            )}
            {activeTab !== "fees" && (
              <button
                type="button"
                onClick={() =>
                  setActiveTab(activeTab === "basic" ? "subdivisions" : "fees")
                }
                className="px-4 py-2.5 border border-blue-600 rounded-lg text-sm font-medium text-blue-600 hover:bg-blue-50 focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
                disabled={isLoading}
              >
                Next:{" "}
                {activeTab === "basic" ? "Sub-Divisions" : "Fee Structure"} →
              </button>
            )}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors"
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isLoading}
              className="inline-flex items-center px-5 py-2.5 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Update Division
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
