"use client";

import { useState, useEffect, useImperativeHandle, forwardRef } from "react";
import { 
  DollarSign, 
  Info, 
  ChevronDown, 
  Plus, 
  Trash2,
  User,
  Globe,
  Save,
  X,
  AlertCircle
} from "lucide-react";
import { PERIODICITY_OPTIONS } from "@/types/division-create-form";

interface FeeStructureData {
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
    // legacy single-object (backward compat)
    visaProcessing?: {
      currencyType: string;
      amount: number;
      periodicity: string;
    };
  };
  createdAt: string;
  updatedAt: string;
}

interface FeesConfigurationFormProps {
  feeStructure?: FeeStructureData[] | null;
  onUpdate?: (updatedFees: any) => Promise<void>;
}

// Helper function to format periodicity for display
const formatPeriodicityForDisplay = (periodicity: string): string => {
  if (!periodicity) return "One Time";
  return periodicity
    .toLowerCase()
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

// Helper function to format periodicity for storage
const formatPeriodicityForStorage = (periodicity: string): string => {
  if (!periodicity) return "ONE_TIME";
  return periodicity.toUpperCase().replace(/\s+/g, '_');
};

// Helper function to format currency for display
const formatCurrency = (amount: number, currencyType: string): string => {
  if (!currencyType) return `$${amount}`;
  
  if (currencyType.toLowerCase() === 'percentage' || currencyType.toLowerCase() === 'percent') {
    return `${amount}%`;
  }
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

// Helper to format date
const formatDate = (dateString: string): string => {
  if (!dateString) return "N/A";
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const FeesConfigurationForm = forwardRef<{ save: () => Promise<void> }, FeesConfigurationFormProps>(
  ({ feeStructure = [], onUpdate }, ref) => {
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [localFees, setLocalFees] = useState<FeeStructureData | null>(null);
    const [customFees, setCustomFees] = useState<Array<{
      feeName: string;
      currencyType: string;
      amount: number;
      periodicity: string;
    }>>([]);
    const [visaFees, setVisaFees] = useState<Array<{
      name: string;
      currencyType: string;
      amount: number;
      periodicity: string;
    }>>([]);
    const [hasChanges, setHasChanges] = useState(false);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [hasStructure, setHasStructure] = useState(false);

    // Initialize with first fee structure if available
    useEffect(() => {
      if (feeStructure && feeStructure.length > 0 && feeStructure[0]) {
        const fees = feeStructure[0];
        setLocalFees(fees);
        setHasStructure(true);
        
        // Ensure custom fees are properly loaded
        const loadedCustomFees = fees.fixedFees?.customFees || [];
        
        // Validate and sanitize custom fee data
        const sanitizedCustomFees = loadedCustomFees.map((fee, idx) => ({
          feeName: fee.feeName || `Custom Fee ${idx + 1}`,
          currencyType: fee.currencyType || 'USD',
          amount: typeof fee.amount === 'number' ? parseFloat(fee.amount.toFixed(2)) : 0,
          periodicity: fee.periodicity || 'ONE_TIME'
        }));
        
        setCustomFees(sanitizedCustomFees);

        // Load visa processing fees — array format (new) or single object (legacy)
        const rawVisaFees = (fees.expatEmployeeFees as any).visaProcessingFees;
        const legacyVisa = (fees.expatEmployeeFees as any).visaProcessing;
        if (Array.isArray(rawVisaFees) && rawVisaFees.length > 0) {
          setVisaFees(rawVisaFees.map((vf: any) => ({
            name: vf.name || vf.feeName || "",
            currencyType: vf.currencyType || "USD",
            amount: typeof vf.amount === "number" ? vf.amount : 0,
            periodicity: vf.periodicity || "ONE_TIME",
          })));
        } else if (legacyVisa) {
          setVisaFees([{ name: "Visa Processing Fee", currencyType: legacyVisa.currencyType || "USD", amount: legacyVisa.amount || 0, periodicity: legacyVisa.periodicity || "ONE_TIME" }]);
        } else {
          setVisaFees([]);
        }
      } else {
        setHasStructure(false);
        // Don't set localFees here, only when user clicks "Create Fee Structure"
      }
      setIsInitialLoad(false);
    }, [feeStructure]);

    // Check for changes
    useEffect(() => {
      if (isInitialLoad || !localFees) return;
      
      // If we have existing fee structure to compare with
      if (feeStructure && feeStructure.length > 0 && feeStructure[0]) {
        const originalFees = feeStructure[0];
        const hasLocalChanges = JSON.stringify(localFees) !== JSON.stringify(originalFees);
        const hasCustomFeeChanges = JSON.stringify(customFees) !== JSON.stringify(originalFees.fixedFees.customFees || []);
        const originalVisaFees = (originalFees.expatEmployeeFees as any).visaProcessingFees || [];
        const hasVisaFeeChanges = JSON.stringify(visaFees) !== JSON.stringify(originalVisaFees);
        setHasChanges(hasLocalChanges || hasCustomFeeChanges || hasVisaFeeChanges);
      } else {
        // If creating new structure, hasChanges should be true if any field is non-zero
        const hasNonZeroFields =
          localFees.fixedFees.serviceFee?.amount > 0 ||
          localFees.fixedFees.registration?.amount > 0 ||
          localFees.fixedFees.securityDeposit?.amount > 0 ||
          localFees.localEmployeeFees.hrManagement?.amount > 0 ||
          localFees.localEmployeeFees.onboardingFee?.amount > 0 ||
          localFees.expatEmployeeFees.hrManagement?.amount > 0 ||
          localFees.expatEmployeeFees.onboardingFee?.amount > 0 ||
          visaFees.some(vf => vf.amount > 0) ||
          customFees.some(fee => fee.amount > 0);

        setHasChanges(hasNonZeroFields);
      }
    }, [localFees, customFees, visaFees, feeStructure, isInitialLoad]);

    const handleCancel = () => {
      if (feeStructure && feeStructure.length > 0 && feeStructure[0]) {
        const fees = feeStructure[0];
        setLocalFees(fees);
        const loadedCustomFees = fees.fixedFees?.customFees || [];
        setCustomFees(loadedCustomFees);
        setHasChanges(false);
        setError(null);
        setSuccess(false);
      } else {
        // If canceling a new structure creation, go back to empty state
        setLocalFees(null);
        setCustomFees([]);
        setVisaFees([]);
        setHasStructure(false);

        setHasChanges(false);
        setError(null);
        setSuccess(false);
      }
    };

    const handleSave = async () => {
      if (!localFees || !onUpdate) return;

      try {
        setIsSaving(true);
        setError(null);
        
        // Sanitize and round numbers to avoid floating point issues
        const sanitizedCustomFees = customFees.map((fee, idx) => ({
          feeName: fee.feeName?.trim() || `Custom Fee ${idx + 1}`,
          currencyType: fee.currencyType || 'USD',
          amount: typeof fee.amount === 'number' ? parseFloat(fee.amount.toFixed(2)) : 0,
          periodicity: fee.periodicity || 'ONE_TIME'
        }));

        // Sanitize visa fees
        const sanitizedVisaFees = visaFees.map((vf, idx) => ({
          name: vf.name?.trim() || `Visa Processing Fee ${idx + 1}`,
          currencyType: vf.currencyType || "USD",
          amount: typeof vf.amount === "number" ? parseFloat(vf.amount.toFixed(2)) : 0,
          periodicity: vf.periodicity || "ONE_TIME",
        }));

        // Update custom fees and visa fees in localFees
        const updatedFees = {
          ...localFees,
          fixedFees: {
            ...localFees.fixedFees,
            customFees: sanitizedCustomFees
          },
          expatEmployeeFees: {
            ...localFees.expatEmployeeFees,
            visaProcessingFees: sanitizedVisaFees,
            // Remove legacy single-object key so backend only sees the array
            visaProcessing: undefined,
          },
          updatedAt: new Date().toISOString()
        };
        
        await onUpdate(updatedFees);
        
        setSuccess(true);
        setHasChanges(false);
        setHasStructure(true);
        
        // Clear success message after 3 seconds
        setTimeout(() => setSuccess(false), 3000);
      } catch (error) {
        setError(error instanceof Error ? error.message : "Failed to update fees");
      } finally {
        setIsSaving(false);
      }
    };

    useImperativeHandle(ref, () => ({
      save: handleSave
    }));

    useEffect(() => {
      if (!hasChanges) return;
      handleSave();
    }, [hasChanges]);

    const handleCreateFeeStructure = () => {
      // Create empty structure
      const emptyFees: FeeStructureData = {
        id: `temp-${Date.now()}`,
        divisionId: "",
        fixedFees: {
          customFees: [],
          serviceFee: {
            currencyType: 'USD',
            amount: 0,
            periodicity: 'MONTHLY'
          },
          registration: {
            currencyType: 'USD',
            amount: 0,
            periodicity: 'ONE_TIME'
          },
          securityDeposit: {
            currencyType: 'USD',
            amount: 0,
            periodicity: 'ONE_TIME'
          }
        },
        localEmployeeFees: {
          hrManagement: {
            currencyType: 'USD',
            amount: 0,
            periodicity: 'ONE_TIME'
          },
          onboardingFee: {
            currencyType: 'USD',
            amount: 0,
            periodicity: 'ONE_TIME'
          }
        },
        expatEmployeeFees: {
          hrManagement: {
            currencyType: 'USD',
            amount: 0,
            periodicity: 'ONE_TIME'
          },
          onboardingFee: {
            currencyType: 'USD',
            amount: 0,
            periodicity: 'ONE_TIME'
          },
          visaProcessingFees: [],
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      setLocalFees(emptyFees);
      setCustomFees([]);
      setVisaFees([]);
      setHasStructure(true);
      setHasChanges(true);
    };

    const handleFeeChange = (section: string, field: string, value: any) => {
      if (!localFees) return;

      setLocalFees(prev => {
        if (!prev) return prev;

        const updated = { ...prev };
        
        // Handle number input with proper parsing to avoid floating point issues
        if (value && typeof value === 'object' && 'amount' in value) {
          // Round the amount to 2 decimal places
          if (typeof value.amount === 'number') {
            value.amount = parseFloat(value.amount.toFixed(2));
          } else if (typeof value.amount === 'string') {
            const numValue = parseFloat(value.amount);
            value.amount = isNaN(numValue) ? 0 : parseFloat(numValue.toFixed(2));
          }
        }
        
        if (section === 'fixedFees') {
          updated.fixedFees = {
            ...updated.fixedFees,
            [field]: value
          };
        } else if (section === 'localEmployeeFees') {
          updated.localEmployeeFees = {
            ...updated.localEmployeeFees,
            [field]: value
          };
        } else if (section === 'expatEmployeeFees') {
          updated.expatEmployeeFees = {
            ...updated.expatEmployeeFees,
            [field]: value
          };
        }
        
        return updated;
      });
    };

    const handleCustomFeeChange = (index: number, field: string, value: any) => {
      const updatedCustomFees = [...customFees];
      
      // Handle number input with proper parsing to avoid floating point issues
      if (field === 'amount') {
        const numValue = parseFloat(value);
        value = isNaN(numValue) ? 0 : parseFloat(numValue.toFixed(2));
      }
      
      updatedCustomFees[index] = {
        ...updatedCustomFees[index],
        [field]: value
      };
      setCustomFees(updatedCustomFees);
    };

    const handleAddCustomFee = () => {
      const newCustomFee = {
        feeName: `Custom Fee ${customFees.length + 1}`,
        currencyType: 'USD',
        amount: 0,
        periodicity: 'ONE_TIME'
      };
      setCustomFees([...customFees, newCustomFee]);
    };

    const handleRemoveCustomFee = (index: number) => {
      const updatedCustomFees = [...customFees];
      updatedCustomFees.splice(index, 1);
      setCustomFees(updatedCustomFees);
    };

    // Enhanced Select Component
    const EnhancedSelect = ({
      value,
      onChange,
      options,
      className = "",
      hasError = false,
      placeholder,
    }: {
      value: string;
      onChange: (value: string) => void;
      options: string[];
      className?: string;
      hasError?: boolean;
      placeholder?: string;
    }) => (
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`
            w-full px-3 py-2.5 text-sm border rounded-lg
            focus:ring-2 focus:ring-blue-500 focus:border-blue-500
            appearance-none bg-white cursor-pointer transition-all
            hover:border-gray-400
            ${hasError ? 'border-red-300' : 'border-gray-300'}
            ${className}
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
        <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500 pointer-events-none" />
      </div>
    );

    // If no fee structure exists or feeStructure is undefined/null
    if (!hasStructure || !localFees) {
      return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg">
                <DollarSign className="h-5 w-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Fee Configuration (Optional)</h2>
                <p className="text-gray-500 text-sm">Configure financial parameters for the division</p>
              </div>
            </div>
          </div>
          
          <div className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 mb-4">
              <DollarSign className="h-8 w-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No Fee Structure Created</h3>
            <p className="text-gray-500 mb-6 max-w-md mx-auto">
              This division doesn't have a fee structure yet. Add fees to start charging for services.
            </p>
            <button
              onClick={handleCreateFeeStructure}
              className="inline-flex items-center px-4 py-2.5 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create Fee Structure
            </button>
          </div>
        </div>
      );
    }

    const fees = localFees;

    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg">
                <DollarSign className="h-5 w-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Fee Configuration (Optional)</h2>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <span>Last updated: {formatDate(fees.updatedAt)}</span>
                  {fees.id.startsWith('temp-') && (
                    <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded-full">
                      Unsaved Changes
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Info Banner */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-start gap-2">
              <Info className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-blue-700">
                This section is optional. Leave all amounts as 0 if you don't need fees. 
                If you set any amount greater than 0, complete all required fields for that fee.
              </p>
            </div>
          </div>

       
        </div>

        <div className="space-y-8">
          {/* Fixed Fees Section */}
          <div>
            <div className="mb-6">
              <h3 className="text-base font-medium text-gray-900 mb-2">
                Fixed Fees <span className="text-red-500 text-sm align-top">*</span>
              </h3>
              <p className="text-gray-500 text-sm">Applies to both Local & Expat employees</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Service Fee */}
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="mb-4">
                  <label className="text-sm font-medium text-gray-700 mb-1 block">
                    Service Fee
                  </label>
                  <p className="text-xs text-gray-500">Monthly service maintenance fee</p>
                </div>
                
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-gray-600 mb-2 block">Currency Type</label>
                    <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                      <button
                        type="button"
                        onClick={() => handleFeeChange('fixedFees', 'serviceFee', {
                          ...fees.fixedFees.serviceFee,
                          currencyType: 'USD'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          (fees.fixedFees.serviceFee?.currencyType || "USD") === "USD" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        USD ($)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeeChange('fixedFees', 'serviceFee', {
                          ...fees.fixedFees.serviceFee,
                          currencyType: 'percentage'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          fees.fixedFees.serviceFee?.currencyType === "percentage" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        Percentage (%)
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Amount
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step={fees.fixedFees.serviceFee?.currencyType === "percentage" ? "0.1" : "0.01"}
                          max={fees.fixedFees.serviceFee?.currencyType === "percentage" ? "100" : undefined}
                          value={fees.fixedFees.serviceFee?.amount || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                            handleFeeChange('fixedFees', 'serviceFee', {
                              ...fees.fixedFees.serviceFee,
                              amount: value,
                              currencyType: fees.fixedFees.serviceFee?.currencyType || 'USD',
                              periodicity: fees.fixedFees.serviceFee?.periodicity || 'MONTHLY'
                            });
                          }}
                          className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                          placeholder="0.00"
                        />
                        <span className="absolute right-2 top-2 text-gray-500 text-xs">
                          {fees.fixedFees.serviceFee?.currencyType === "USD" ? "$" : "%"}
                        </span>
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Periodicity
                      </label>
                      <EnhancedSelect
                        value={formatPeriodicityForDisplay(fees.fixedFees.serviceFee?.periodicity || 'MONTHLY')}
                        onChange={(value) => handleFeeChange('fixedFees', 'serviceFee', {
                          ...fees.fixedFees.serviceFee,
                          periodicity: formatPeriodicityForStorage(value),
                          currencyType: fees.fixedFees.serviceFee?.currencyType || 'USD',
                          amount: fees.fixedFees.serviceFee?.amount || 0
                        })}
                        options={PERIODICITY_OPTIONS}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Registration Fee */}
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="mb-4">
                  <label className="text-sm font-medium text-gray-700 mb-1 block">
                    Registration
                  </label>
                  <p className="text-xs text-gray-500">One-time registration fee for the division</p>
                </div>
                
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-gray-600 mb-2 block">Currency Type</label>
                    <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                      <button
                        type="button"
                        onClick={() => handleFeeChange('fixedFees', 'registration', {
                          ...fees.fixedFees.registration,
                          currencyType: 'USD'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          (fees.fixedFees.registration?.currencyType || "USD") === "USD" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        USD ($)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeeChange('fixedFees', 'registration', {
                          ...fees.fixedFees.registration,
                          currencyType: 'percentage'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          fees.fixedFees.registration?.currencyType === "percentage" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        Percentage (%)
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Amount
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step={fees.fixedFees.registration?.currencyType === "percentage" ? "0.1" : "0.01"}
                          max={fees.fixedFees.registration?.currencyType === "percentage" ? "100" : undefined}
                          value={fees.fixedFees.registration?.amount || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                            handleFeeChange('fixedFees', 'registration', {
                              ...fees.fixedFees.registration,
                              amount: value,
                              currencyType: fees.fixedFees.registration?.currencyType || 'USD',
                              periodicity: fees.fixedFees.registration?.periodicity || 'ONE_TIME'
                            });
                          }}
                          className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                          placeholder="0.00"
                        />
                        <span className="absolute right-2 top-2 text-gray-500 text-xs">
                          {fees.fixedFees.registration?.currencyType === "USD" ? "$" : "%"}
                        </span>
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Periodicity
                      </label>
                      <EnhancedSelect
                        value={formatPeriodicityForDisplay(fees.fixedFees.registration?.periodicity || 'ONE_TIME')}
                        onChange={(value) => handleFeeChange('fixedFees', 'registration', {
                          ...fees.fixedFees.registration,
                          periodicity: formatPeriodicityForStorage(value),
                          currencyType: fees.fixedFees.registration?.currencyType || 'USD',
                          amount: fees.fixedFees.registration?.amount || 0
                        })}
                        options={PERIODICITY_OPTIONS}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Security Deposit */}
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="mb-4">
                  <label className="text-sm font-medium text-gray-700 mb-1 block">
                    Security Deposit
                  </label>
                  <p className="text-xs text-gray-500">Refundable security deposit</p>
                </div>
                
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-gray-600 mb-2 block">Currency Type</label>
                    <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                      <button
                        type="button"
                        onClick={() => handleFeeChange('fixedFees', 'securityDeposit', {
                          ...fees.fixedFees.securityDeposit,
                          currencyType: 'USD'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          (fees.fixedFees.securityDeposit?.currencyType || "USD") === "USD" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        USD ($)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeeChange('fixedFees', 'securityDeposit', {
                          ...fees.fixedFees.securityDeposit,
                          currencyType: 'percentage'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          fees.fixedFees.securityDeposit?.currencyType === "percentage" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        Percentage (%)
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Amount
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step={fees.fixedFees.securityDeposit?.currencyType === "percentage" ? "0.1" : "0.01"}
                          max={fees.fixedFees.securityDeposit?.currencyType === "percentage" ? "100" : undefined}
                          value={fees.fixedFees.securityDeposit?.amount || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                            handleFeeChange('fixedFees', 'securityDeposit', {
                              ...fees.fixedFees.securityDeposit,
                              amount: value,
                              currencyType: fees.fixedFees.securityDeposit?.currencyType || 'USD',
                              periodicity: fees.fixedFees.securityDeposit?.periodicity || 'ONE_TIME'
                            });
                          }}
                          className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                          placeholder="0.00"
                        />
                        <span className="absolute right-2 top-2 text-gray-500 text-xs">
                          {fees.fixedFees.securityDeposit?.currencyType === "USD" ? "$" : "%"}
                        </span>
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Periodicity
                      </label>
                      <EnhancedSelect
                        value={formatPeriodicityForDisplay(fees.fixedFees.securityDeposit?.periodicity || 'ONE_TIME')}
                        onChange={(value) => handleFeeChange('fixedFees', 'securityDeposit', {
                          ...fees.fixedFees.securityDeposit,
                          periodicity: formatPeriodicityForStorage(value),
                          currencyType: fees.fixedFees.securityDeposit?.currencyType || 'USD',
                          amount: fees.fixedFees.securityDeposit?.amount || 0
                        })}
                        options={PERIODICITY_OPTIONS}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Custom Fees Section */}
          <div className="pt-6 border-t border-gray-200">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-base font-semibold text-gray-900 mb-1">
                  Custom Fees
                </h3>
                <p className="text-gray-500 text-sm">Additional custom fees as needed</p>
              </div>
              <button
                onClick={handleAddCustomFee}
                className="flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
              >
                <Plus className="h-4 w-4" />
                Add Custom Fee
              </button>
            </div>
            
            <div className="p-4">
              {customFees.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-500">No custom fees added</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {customFees.map((customFee, index) => (
                    <div key={index} className="p-4 border border-gray-200 rounded-lg bg-white relative">
                      <button
                        onClick={() => handleRemoveCustomFee(index)}
                        className="absolute top-3 right-3 p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Remove custom fee"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      
                      <div className="flex items-center gap-2 mb-3">
                        <div className="flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-600 rounded-full text-xs font-medium">
                          {index + 1}
                        </div>
                        
                        <div className="flex-1">
                          <label className="text-xs font-medium text-gray-600 mb-1 block">
                            Fee Name
                          </label>
                          <input
                            type="text"
                            value={customFee.feeName || ''}
                            onChange={(e) => handleCustomFeeChange(index, 'feeName', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="Enter fee name"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs font-medium text-gray-600 mb-1 block">
                            Currency Type
                          </label>
                          <select
                            value={customFee.currencyType || 'USD'}
                            onChange={(e) => handleCustomFeeChange(index, 'currencyType', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          >
                            <option value="USD">USD ($)</option>
                            <option value="percentage">Percentage (%)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-600 mb-1 block">
                            Amount
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min="0"
                              step={customFee.currencyType === "percentage" ? "0.1" : "0.01"}
                              max={customFee.currencyType === "percentage" ? "100" : undefined}
                              value={customFee.amount || ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                handleCustomFeeChange(index, 'amount', value);
                              }}
                              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                            <span className="absolute right-2 top-2 text-gray-500 text-xs">
                              {customFee.currencyType === "USD" ? "$" : "%"}
                            </span>
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-600 mb-1 block">
                            Periodicity
                          </label>
                          <select
                            value={formatPeriodicityForDisplay(customFee.periodicity || 'ONE_TIME')}
                            onChange={(e) => handleCustomFeeChange(index, 'periodicity', formatPeriodicityForStorage(e.target.value))}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          >
                            {PERIODICITY_OPTIONS.map(option => (
                              <option key={option} value={option}>{option}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Category Specific Fees Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-6 border-t border-gray-100">
            {/* Local Fees */}
            <div>
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-2">
                  <User className="h-4 w-4 text-blue-500" />
                  <h3 className="text-base font-medium text-gray-900">Local Employee Fees</h3>
                </div>
                <p className="text-gray-500 text-sm">Fees for local staff</p>
              </div>
              
              <div className="space-y-4">
                {/* HR Management */}
                <div className="border border-gray-200 rounded-lg p-4">
                  <label className="text-sm font-medium text-gray-700 mb-3 block">
                    HR Management
                  </label>
                  
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-2 block">Currency Type</label>
                      <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                        <button
                          type="button"
                          onClick={() => handleFeeChange('localEmployeeFees', 'hrManagement', {
                            ...fees.localEmployeeFees.hrManagement,
                            currencyType: 'USD'
                          })}
                          className={`px-4 py-2 text-sm font-medium transition-colors ${
                            (fees.localEmployeeFees.hrManagement?.currencyType || "USD") === "USD" 
                              ? "bg-blue-600 text-white" 
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          USD ($)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeeChange('localEmployeeFees', 'hrManagement', {
                            ...fees.localEmployeeFees.hrManagement,
                            currencyType: 'percentage'
                          })}
                          className={`px-4 py-2 text-sm font-medium transition-colors ${
                            fees.localEmployeeFees.hrManagement?.currencyType === "percentage" 
                              ? "bg-blue-600 text-white" 
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          Percentage (%)
                        </button>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          Amount
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            step={fees.localEmployeeFees.hrManagement?.currencyType === "percentage" ? "0.1" : "0.01"}
                            max={fees.localEmployeeFees.hrManagement?.currencyType === "percentage" ? "100" : undefined}
                            value={fees.localEmployeeFees.hrManagement?.amount || ''}
                            onChange={(e) => {
                              const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                              handleFeeChange('localEmployeeFees', 'hrManagement', {
                                ...fees.localEmployeeFees.hrManagement,
                                amount: value,
                                currencyType: fees.localEmployeeFees.hrManagement?.currencyType || 'USD',
                                periodicity: fees.localEmployeeFees.hrManagement?.periodicity || 'ONE_TIME'
                              });
                            }}
                            className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                            placeholder="0.00"
                          />
                          <span className="absolute right-2 top-2 text-gray-500 text-xs">
                            {fees.localEmployeeFees.hrManagement?.currencyType === "USD" ? "$" : "%"}
                          </span>
                        </div>
                      </div>
                      
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">Periodicity</label>
                        <EnhancedSelect
                          value={formatPeriodicityForDisplay(fees.localEmployeeFees.hrManagement?.periodicity || 'ONE_TIME')}
                          onChange={(value) => handleFeeChange('localEmployeeFees', 'hrManagement', {
                            ...fees.localEmployeeFees.hrManagement,
                            periodicity: formatPeriodicityForStorage(value),
                            currencyType: fees.localEmployeeFees.hrManagement?.currencyType || 'USD',
                            amount: fees.localEmployeeFees.hrManagement?.amount || 0
                          })}
                          options={PERIODICITY_OPTIONS}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Onboarding Fee */}
                <div className="border border-gray-200 rounded-lg p-4">
                  <label className="text-sm font-medium text-gray-700 mb-3 block">
                    Onboarding Fee
                  </label>
                  
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-2 block">Currency Type</label>
                      <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                        <button
                          type="button"
                          onClick={() => handleFeeChange('localEmployeeFees', 'onboardingFee', {
                            ...fees.localEmployeeFees.onboardingFee,
                            currencyType: 'USD'
                          })}
                          className={`px-4 py-2 text-sm font-medium transition-colors ${
                            (fees.localEmployeeFees.onboardingFee?.currencyType || "USD") === "USD" 
                              ? "bg-blue-600 text-white" 
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          USD ($)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeeChange('localEmployeeFees', 'onboardingFee', {
                            ...fees.localEmployeeFees.onboardingFee,
                            currencyType: 'percentage'
                          })}
                          className={`px-4 py-2 text-sm font-medium transition-colors ${
                            fees.localEmployeeFees.onboardingFee?.currencyType === "percentage" 
                              ? "bg-blue-600 text-white" 
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          Percentage (%)
                        </button>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          Amount
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            step={fees.localEmployeeFees.onboardingFee?.currencyType === "percentage" ? "0.1" : "0.01"}
                            max={fees.localEmployeeFees.onboardingFee?.currencyType === "percentage" ? "100" : undefined}
                            value={fees.localEmployeeFees.onboardingFee?.amount || ''}
                            onChange={(e) => {
                              const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                              handleFeeChange('localEmployeeFees', 'onboardingFee', {
                                ...fees.localEmployeeFees.onboardingFee,
                                amount: value,
                                currencyType: fees.localEmployeeFees.onboardingFee?.currencyType || 'USD',
                                periodicity: fees.localEmployeeFees.onboardingFee?.periodicity || 'ONE_TIME'
                              });
                            }}
                            className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                            placeholder="0.00"
                          />
                          <span className="absolute right-2 top-2 text-gray-500 text-xs">
                            {fees.localEmployeeFees.onboardingFee?.currencyType === "USD" ? "$" : "%"}
                          </span>
                        </div>
                      </div>
                      
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">Periodicity</label>
                        <EnhancedSelect
                          value={formatPeriodicityForDisplay(fees.localEmployeeFees.onboardingFee?.periodicity || 'ONE_TIME')}
                          onChange={(value) => handleFeeChange('localEmployeeFees', 'onboardingFee', {
                            ...fees.localEmployeeFees.onboardingFee,
                            periodicity: formatPeriodicityForStorage(value),
                            currencyType: fees.localEmployeeFees.onboardingFee?.currencyType || 'USD',
                            amount: fees.localEmployeeFees.onboardingFee?.amount || 0
                          })}
                          options={PERIODICITY_OPTIONS}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Expat Fees */}
            <div>
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-2">
                  <Globe className="h-4 w-4 text-purple-500" />
                  <h3 className="text-base font-medium text-gray-900">Expat Employee Fees</h3>
                </div>
                <p className="text-gray-500 text-sm">Additional fees for international staff</p>
              </div>
              
              <div className="space-y-4">
                {/* HR Management */}
                <div className="border border-gray-200 rounded-lg p-4">
                  <label className="text-sm font-medium text-gray-700 mb-3 block">
                    HR Management
                  </label>
                  
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-2 block">Currency Type</label>
                      <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                        <button
                          type="button"
                          onClick={() => handleFeeChange('expatEmployeeFees', 'hrManagement', {
                            ...fees.expatEmployeeFees.hrManagement,
                            currencyType: 'USD'
                          })}
                          className={`px-4 py-2 text-sm font-medium transition-colors ${
                            (fees.expatEmployeeFees.hrManagement?.currencyType || "USD") === "USD" 
                              ? "bg-blue-600 text-white" 
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        USD ($)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeeChange('expatEmployeeFees', 'hrManagement', {
                          ...fees.expatEmployeeFees.hrManagement,
                          currencyType: 'percentage'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          fees.expatEmployeeFees.hrManagement?.currencyType === "percentage" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        Percentage (%)
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Amount
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step={fees.expatEmployeeFees.hrManagement?.currencyType === "percentage" ? "0.1" : "0.01"}
                          max={fees.expatEmployeeFees.hrManagement?.currencyType === "percentage" ? "100" : undefined}
                          value={fees.expatEmployeeFees.hrManagement?.amount || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                            handleFeeChange('expatEmployeeFees', 'hrManagement', {
                              ...fees.expatEmployeeFees.hrManagement,
                              amount: value,
                              currencyType: fees.expatEmployeeFees.hrManagement?.currencyType || 'USD',
                              periodicity: fees.expatEmployeeFees.hrManagement?.periodicity || 'ONE_TIME'
                            });
                          }}
                          className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                          placeholder="0.00"
                        />
                        <span className="absolute right-2 top-2 text-gray-500 text-xs">
                          {fees.expatEmployeeFees.hrManagement?.currencyType === "USD" ? "$" : "%"}
                        </span>
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Periodicity</label>
                      <EnhancedSelect
                        value={formatPeriodicityForDisplay(fees.expatEmployeeFees.hrManagement?.periodicity || 'ONE_TIME')}
                        onChange={(value) => handleFeeChange('expatEmployeeFees', 'hrManagement', {
                          ...fees.expatEmployeeFees.hrManagement,
                          periodicity: formatPeriodicityForStorage(value),
                          currencyType: fees.expatEmployeeFees.hrManagement?.currencyType || 'USD',
                          amount: fees.expatEmployeeFees.hrManagement?.amount || 0
                        })}
                        options={PERIODICITY_OPTIONS}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Onboarding Fee */}
              <div className="border border-gray-200 rounded-lg p-4">
                <label className="text-sm font-medium text-gray-700 mb-3 block">
                  Onboarding Fee
                </label>
                
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-gray-600 mb-2 block">Currency Type</label>
                    <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                      <button
                        type="button"
                        onClick={() => handleFeeChange('expatEmployeeFees', 'onboardingFee', {
                          ...fees.expatEmployeeFees.onboardingFee,
                          currencyType: 'USD'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          (fees.expatEmployeeFees.onboardingFee?.currencyType || "USD") === "USD" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        USD ($)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeeChange('expatEmployeeFees', 'onboardingFee', {
                          ...fees.expatEmployeeFees.onboardingFee,
                          currencyType: 'percentage'
                        })}
                        className={`px-4 py-2 text-sm font-medium transition-colors ${
                          fees.expatEmployeeFees.onboardingFee?.currencyType === "percentage" 
                            ? "bg-blue-600 text-white" 
                            : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                        }`}
                      >
                        Percentage (%)
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">
                        Amount
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step={fees.expatEmployeeFees.onboardingFee?.currencyType === "percentage" ? "0.1" : "0.01"}
                          max={fees.expatEmployeeFees.onboardingFee?.currencyType === "percentage" ? "100" : undefined}
                          value={fees.expatEmployeeFees.onboardingFee?.amount || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' ? 0 : parseFloat(e.target.value);
                            handleFeeChange('expatEmployeeFees', 'onboardingFee', {
                              ...fees.expatEmployeeFees.onboardingFee,
                              amount: value,
                              currencyType: fees.expatEmployeeFees.onboardingFee?.currencyType || 'USD',
                              periodicity: fees.expatEmployeeFees.onboardingFee?.periodicity || 'ONE_TIME'
                            });
                          }}
                          className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                          placeholder="0.00"
                        />
                        <span className="absolute right-2 top-2 text-gray-500 text-xs">
                          {fees.expatEmployeeFees.onboardingFee?.currencyType === "USD" ? "$" : "%"}
                        </span>
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Periodicity</label>
                      <EnhancedSelect
                        value={formatPeriodicityForDisplay(fees.expatEmployeeFees.onboardingFee?.periodicity || 'ONE_TIME')}
                        onChange={(value) => handleFeeChange('expatEmployeeFees', 'onboardingFee', {
                          ...fees.expatEmployeeFees.onboardingFee,
                          periodicity: formatPeriodicityForStorage(value),
                          currencyType: fees.expatEmployeeFees.onboardingFee?.currencyType || 'USD',
                          amount: fees.expatEmployeeFees.onboardingFee?.amount || 0
                        })}
                        options={PERIODICITY_OPTIONS}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Visa Processing Fees — dynamic array (one entry per visa type) */}
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium text-gray-700">
                    Visa Processing <span className="text-xs text-gray-500 font-normal">(Expat only — add one per visa type)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setVisaFees(prev => [...prev, { name: `Visa Processing Fee ${prev.length + 1}`, currencyType: 'USD', amount: 0, periodicity: 'ONE_TIME' }])}
                    className="inline-flex items-center px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Add
                  </button>
                </div>

                {visaFees.length === 0 && (
                  <p className="text-xs text-gray-500 italic">No visa fees added yet.</p>
                )}

                <div className="space-y-3">
                  {visaFees.map((vf, index) => (
                    <div key={index} className="border border-gray-100 rounded-lg p-3 bg-gray-50">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-gray-600">Fee {index + 1}</span>
                        <button
                          type="button"
                          onClick={() => setVisaFees(prev => prev.filter((_, i) => i !== index))}
                          className="text-red-400 hover:text-red-600 transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="space-y-2">
                        {(() => {
                          const parts = (vf.name || "").split(" - ");
                          const visaType = parts[0] || "";
                          const year = parts[1] || "";
                          const needsYear = visaType === "RV" || visaType === "RRV";
                          const visaTypeOptions = ["LE", "RV", "RRV"];
                          const yearOptions = ["1 Year", "2 Years", "3 Years", "4 Years", "5 Years"];

                          const handleVisaTypeChange = (newType: string) => {
                            const needsYearForNew = newType === "RV" || newType === "RRV";
                            const newName = needsYearForNew
                              ? year ? `${newType} - ${year}` : newType
                              : newType;
                            setVisaFees(prev => prev.map((v, i) => i === index ? { ...v, name: newName } : v));
                          };

                          const handleYearChange = (newYear: string) => {
                            setVisaFees(prev => prev.map((v, i) => i === index ? { ...v, name: `${visaType} - ${newYear}` } : v));
                          };

                          return (
                            <div className={needsYear ? "grid grid-cols-2 gap-2" : ""}>
                              <div>
                                <label className="text-xs font-medium text-gray-600 mb-1 block">Fee Type</label>
                                <EnhancedSelect
                                  value={visaType}
                                  onChange={handleVisaTypeChange}
                                  options={visaTypeOptions}
                                  placeholder="Select type"
                                  className="py-1.5 px-2"
                                />
                              </div>
                              {needsYear && (
                                <div>
                                  <label className="text-xs font-medium text-gray-600 mb-1 block">Year</label>
                                  <EnhancedSelect
                                    value={year}
                                    onChange={handleYearChange}
                                    options={yearOptions}
                                    placeholder="Select year"
                                    className="py-1.5 px-2"
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        <div className="flex border border-gray-300 rounded-lg overflow-hidden w-fit">
                          <button type="button"
                            onClick={() => setVisaFees(prev => prev.map((v, i) => i === index ? { ...v, currencyType: 'USD' } : v))}
                            className={`px-3 py-1.5 text-xs font-medium transition-colors ${vf.currencyType === 'USD' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                          >USD ($)</button>
                          <button type="button"
                            onClick={() => setVisaFees(prev => prev.map((v, i) => i === index ? { ...v, currencyType: 'PERCENTAGE' } : v))}
                            className={`px-3 py-1.5 text-xs font-medium transition-colors ${vf.currencyType === 'PERCENTAGE' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                          >% Percent</button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="relative">
                            <input
                              type="number"
                              min="0"
                              step={vf.currencyType === 'PERCENTAGE' ? '0.1' : '0.01'}
                              max={vf.currencyType === 'PERCENTAGE' ? '100' : undefined}
                              value={vf.amount || ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                setVisaFees(prev => prev.map((v, i) => i === index ? { ...v, amount: isNaN(val) ? 0 : val } : v));
                              }}
                              className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-7"
                              placeholder="0.00"
                            />
                            <span className="absolute right-2 top-2 text-gray-500 text-xs">{vf.currencyType === 'USD' ? '$' : '%'}</span>
                          </div>
                          <EnhancedSelect
                            value={formatPeriodicityForDisplay(vf.periodicity || 'ONE_TIME')}
                            onChange={(value) => setVisaFees(prev => prev.map((v, i) => i === index ? { ...v, periodicity: formatPeriodicityForStorage(value) } : v))}
                            options={PERIODICITY_OPTIONS}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* <div className="flex justify-end mt-7">
        {(hasChanges || fees.id.startsWith('temp-')) && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 inline mr-1" />
                  Save Changes
                </>
              )}
            </button>

            <button
              onClick={handleCancel}
              disabled={isSaving}
              className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
            >
              <X className="h-4 w-4 inline mr-1" />
              Cancel
            </button>
          </div>
        )}
      </div> */}
    </div>
  );
});

export default FeesConfigurationForm;