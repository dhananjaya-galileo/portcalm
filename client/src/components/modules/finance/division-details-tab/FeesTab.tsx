import React from "react";
import * as Separator from "@radix-ui/react-separator";
import * as Tabs from "@radix-ui/react-tabs";
import {
  Building,
  FileText,
  Users,
  Briefcase,
  Shield,
  Globe,
  CreditCard,
  Calendar,
  DollarSign,
  Percent,
  FileCheck,
  Landmark,
  Wallet,
  Banknote
} from "lucide-react";
import { FeeStructure } from "@/types/division-data";

interface FeesTabProps {
  feeStructure: FeeStructure[];
}

export default function FeesTab({ feeStructure }: FeesTabProps) {
  if (feeStructure.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Landmark className="h-12 w-12 text-gray-400 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Fee Structure
        </h3>
        <p className="text-gray-600 text-sm">
          Fee structure hasn't been configured for this division.
        </p>
      </div>
    );
  }

  const fees = feeStructure[0];

  const formatCurrency = (amount: number, currencyType: string) => {
    if (currencyType.toLowerCase() === "percentage") {
      return `${amount}%`;
    }
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyType || "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const formatPeriodicity = (periodicity: string) => {
    return periodicity
      .toLowerCase()
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-gray-50 rounded">
              <Banknote className="h-5 w-5 text-gray-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Fixed Fees Total</p>
              <p className="text-lg font-semibold text-gray-900">
                {calculateTotalFixedFees(fees.fixedFees)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-gray-50 rounded">
              <Users className="h-5 w-5 text-gray-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Employee Fees Total</p>
              <p className="text-lg font-semibold text-gray-900">
                {calculateTotalEmployeeFees(
                  fees.localEmployeeFees,
                  fees.expatEmployeeFees
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-gray-50 rounded">
              <Wallet className="h-5 w-5 text-gray-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Total All Fees</p>
              <p className="text-lg font-semibold text-gray-900">
                {calculateTotalAllFees(
                  fees.fixedFees,
                  fees.localEmployeeFees,
                  fees.expatEmployeeFees
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      <Separator.Root className="h-[1px] bg-gray-200" />

      {/* Tabs for different fee sections */}
      <Tabs.Root defaultValue="fixed" className="space-y-4">
        <Tabs.List className="flex border-b border-gray-200">
          <Tabs.Trigger
            value="fixed"
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 data-[state=active]:text-gray-900 data-[state=active]:border-b-2 data-[state=active]:border-gray-900"
          >
            <div className="flex items-center gap-2">
              <FileCheck className="h-4 w-4" />
              Fixed Fees
            </div>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="local"
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 data-[state=active]:text-gray-900 data-[state=active]:border-b-2 data-[state=active]:border-gray-900"
          >
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Local Employees
            </div>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="expat"
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 data-[state=active]:text-gray-900 data-[state=active]:border-b-2 data-[state=active]:border-gray-900"
          >
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4" />
              Expat Employees
            </div>
          </Tabs.Trigger>
        </Tabs.List>

        {/* Fixed Fees Tab */}
        <Tabs.Content value="fixed" className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-lg">
            <div className="p-4 border-b border-gray-100">
              <h3 className="font-medium text-gray-900">Registration & Setup</h3>
            </div>
            <div className="divide-y divide-gray-100">
              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Building className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">Registration Fee</p>
                    {fees.fixedFees.registration?.periodicity && (
                      <p className="text-sm text-gray-500">
                        {formatPeriodicity(fees.fixedFees.registration.periodicity)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {fees.fixedFees.registration?.amount
                      ? formatCurrency(
                          fees.fixedFees.registration.amount,
                          fees.fixedFees.registration.currencyType || "USD"
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CreditCard className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">Service Fee</p>
                    {fees.fixedFees.serviceFee?.periodicity && (
                      <p className="text-sm text-gray-500">
                        {formatPeriodicity(fees.fixedFees.serviceFee.periodicity)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {fees.fixedFees.serviceFee?.amount
                      ? formatCurrency(
                          fees.fixedFees.serviceFee.amount,
                          fees.fixedFees.serviceFee.currencyType || "USD"
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Shield className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">Security Deposit</p>
                    {fees.fixedFees.securityDeposit?.periodicity && (
                      <p className="text-sm text-gray-500">
                        {formatPeriodicity(fees.fixedFees.securityDeposit.periodicity)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {fees.fixedFees.securityDeposit?.amount
                      ? formatCurrency(
                          fees.fixedFees.securityDeposit.amount,
                          fees.fixedFees.securityDeposit.currencyType || "USD"
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>
            </div>

            {fees.fixedFees.customFees.length > 0 && (
              <>
                <Separator.Root className="h-[1px] bg-gray-200" />
                <div className="p-4">
                  <h4 className="font-medium text-gray-900 mb-3">Custom Fees</h4>
                  <div className="space-y-3">
                    {fees.fixedFees.customFees.map((customFee, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded"
                      >
                        <div>
                          <p className="font-medium text-gray-900">
                            {customFee.feeName || `Custom Fee ${index + 1}`}
                          </p>
                          {customFee.periodicity && (
                            <p className="text-sm text-gray-500">
                              {formatPeriodicity(customFee.periodicity)}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-gray-900">
                            {formatCurrency(customFee.amount, customFee.currencyType)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </Tabs.Content>

        {/* Local Employee Fees Tab */}
        <Tabs.Content value="local" className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-lg">
            <div className="p-4 border-b border-gray-100">
              <h3 className="font-medium text-gray-900">Local Employee Fees</h3>
            </div>
            <div className="divide-y divide-gray-100">
              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Briefcase className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">HR Management</p>
                    {fees.localEmployeeFees.hrManagement?.periodicity && (
                      <p className="text-sm text-gray-500">
                        {formatPeriodicity(fees.localEmployeeFees.hrManagement.periodicity)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {fees.localEmployeeFees.hrManagement?.amount
                      ? formatCurrency(
                          fees.localEmployeeFees.hrManagement.amount,
                          fees.localEmployeeFees.hrManagement.currencyType || "USD"
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">Onboarding Fee</p>
                    {fees.localEmployeeFees.onboardingFee?.periodicity && (
                      <p className="text-sm text-gray-500">
                        {formatPeriodicity(fees.localEmployeeFees.onboardingFee.periodicity)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {fees.localEmployeeFees.onboardingFee?.amount
                      ? formatCurrency(
                          fees.localEmployeeFees.onboardingFee.amount,
                          fees.localEmployeeFees.onboardingFee.currencyType || "USD"
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Tabs.Content>

        {/* Expat Employee Fees Tab */}
        <Tabs.Content value="expat" className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-lg">
            <div className="p-4 border-b border-gray-100">
              <h3 className="font-medium text-gray-900">Expatriate Employee Fees</h3>
            </div>
            <div className="divide-y divide-gray-100">
              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Briefcase className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">HR Management</p>
                    {fees.expatEmployeeFees.hrManagement?.periodicity && (
                      <p className="text-sm text-gray-500">
                        {formatPeriodicity(fees.expatEmployeeFees.hrManagement.periodicity)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {fees.expatEmployeeFees.hrManagement?.amount
                      ? formatCurrency(
                          fees.expatEmployeeFees.hrManagement.amount,
                          fees.expatEmployeeFees.hrManagement.currencyType || "USD"
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">Onboarding Fee</p>
                    {fees.expatEmployeeFees.onboardingFee?.periodicity && (
                      <p className="text-sm text-gray-500">
                        {formatPeriodicity(fees.expatEmployeeFees.onboardingFee.periodicity)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">
                    {fees.expatEmployeeFees.onboardingFee?.amount
                      ? formatCurrency(
                          fees.expatEmployeeFees.onboardingFee.amount,
                          fees.expatEmployeeFees.onboardingFee.currencyType || "USD"
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>

              {/* Visa Processing — array format */}
              {Array.isArray((fees.expatEmployeeFees as any).visaProcessingFees) &&
                (fees.expatEmployeeFees as any).visaProcessingFees.map(
                  (vf: any, index: number) => (
                    <div key={index} className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Shield className="h-5 w-5 text-gray-400" />
                        <div>
                          <p className="font-medium text-gray-900">
                            {vf.name || `Visa Processing Fee ${index + 1}`}
                          </p>
                          {vf.periodicity && (
                            <p className="text-sm text-gray-500">
                              {formatPeriodicity(vf.periodicity)}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-gray-900">
                          {formatCurrency(vf.amount || 0, vf.currencyType || "USD")}
                        </p>
                      </div>
                    </div>
                  )
                )}
              {/* Visa Processing — legacy single-object format */}
              {!Array.isArray((fees.expatEmployeeFees as any).visaProcessingFees) &&
                fees.expatEmployeeFees.visaProcessing && (
                  <div className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Shield className="h-5 w-5 text-gray-400" />
                      <div>
                        <p className="font-medium text-gray-900">Visa Processing</p>
                        {fees.expatEmployeeFees.visaProcessing?.periodicity && (
                          <p className="text-sm text-gray-500">
                            {formatPeriodicity(fees.expatEmployeeFees.visaProcessing.periodicity)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">
                        {fees.expatEmployeeFees.visaProcessing?.amount
                          ? formatCurrency(
                              fees.expatEmployeeFees.visaProcessing.amount,
                              fees.expatEmployeeFees.visaProcessing.currencyType || "USD"
                            )
                          : "N/A"}
                      </p>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </Tabs.Content>
      </Tabs.Root>

      {/* Footer with last updated */}
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-gray-400" />
            <p className="text-sm text-gray-600">
              Last updated: {new Date(fees.updatedAt).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>
          <div className="text-sm text-gray-500">
            All amounts in USD unless specified
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper functions remain the same
interface CustomFee {
  amount: number;
  feeName?: string;
  periodicity: string;
  currencyType: string;
}

interface FixedFeeItem {
  amount?: number;
  periodicity?: string;
  currencyType?: string;
}

interface FixedFees {
  customFees: CustomFee[];
  serviceFee?: FixedFeeItem;
  registration?: FixedFeeItem;
  securityDeposit?: FixedFeeItem;
}

interface EmployeeFees {
  hrManagement?: FixedFeeItem;
  onboardingFee?: FixedFeeItem;
  visaProcessing?: FixedFeeItem;
}

function calculateTotalFixedFees(fixedFees: FixedFees): string {
  let totalUSD = 0;
  let totalPercentage = 0;

  if (
    fixedFees.registration?.amount &&
    fixedFees.registration?.currencyType?.toLowerCase() !== "percentage"
  ) {
    totalUSD += fixedFees.registration.amount;
  }

  if (fixedFees.serviceFee?.amount) {
    if (fixedFees.serviceFee.currencyType?.toLowerCase() === "percentage") {
      totalPercentage += fixedFees.serviceFee.amount;
    } else {
      totalUSD += fixedFees.serviceFee.amount;
    }
  }

  if (
    fixedFees.securityDeposit?.amount &&
    fixedFees.securityDeposit?.currencyType?.toLowerCase() !== "percentage"
  ) {
    totalUSD += fixedFees.securityDeposit.amount;
  }

  fixedFees.customFees.forEach((fee) => {
    if (fee.currencyType.toLowerCase() === "percentage") {
      totalPercentage += fee.amount;
    } else {
      totalUSD += fee.amount;
    }
  });

  let result = "";
  if (totalUSD > 0) {
    result += `$${totalUSD.toFixed(2)}`;
  }
  if (totalPercentage > 0) {
    if (result) result += " + ";
    result += `${totalPercentage.toFixed(1)}%`;
  }

  return result || "$0.00";
}

function calculateTotalEmployeeFees(
  localFees: EmployeeFees,
  expatFees: EmployeeFees
): string {
  let totalUSD = 0;
  let totalPercentage = 0;

  if (localFees.hrManagement?.amount) {
    if (localFees.hrManagement.currencyType?.toLowerCase() === "percentage") {
      totalPercentage += localFees.hrManagement.amount;
    } else {
      totalUSD += localFees.hrManagement.amount;
    }
  }

  if (
    localFees.onboardingFee?.amount &&
    localFees.onboardingFee?.currencyType?.toLowerCase() !== "percentage"
  ) {
    totalUSD += localFees.onboardingFee.amount;
  }

  if (expatFees.hrManagement?.amount) {
    if (expatFees.hrManagement.currencyType?.toLowerCase() === "percentage") {
      totalPercentage += expatFees.hrManagement.amount;
    } else {
      totalUSD += expatFees.hrManagement.amount;
    }
  }

  if (
    expatFees.onboardingFee?.amount &&
    expatFees.onboardingFee?.currencyType?.toLowerCase() !== "percentage"
  ) {
    totalUSD += expatFees.onboardingFee.amount;
  }

  if (Array.isArray((expatFees as any).visaProcessingFees)) {
    (expatFees as any).visaProcessingFees.forEach((vf: any) => {
      if (vf.amount && vf.currencyType?.toLowerCase() !== "percentage") {
        totalUSD += vf.amount;
      }
    });
  } else if (
    expatFees.visaProcessing?.amount &&
    expatFees.visaProcessing?.currencyType?.toLowerCase() !== "percentage"
  ) {
    totalUSD += expatFees.visaProcessing.amount;
  }

  let result = "";
  if (totalUSD > 0) {
    result += `$${totalUSD.toFixed(2)}`;
  }
  if (totalPercentage > 0) {
    if (result) result += " + ";
    result += `${totalPercentage.toFixed(1)}%`;
  }

  return result || "$0.00";
}

function calculateTotalAllFees(
  fixedFees: FixedFees,
  localFees: EmployeeFees,
  expatFees: EmployeeFees
): string {
  const fixedFeesResult = calculateTotalFixedFees(fixedFees);
  const employeeFeesResult = calculateTotalEmployeeFees(localFees, expatFees);

  const extractUSD = (result: string): number => {
    const usdMatch = result.match(/\$([\d.]+)/);
    return usdMatch ? parseFloat(usdMatch[1]) : 0;
  };

  const extractPercentage = (result: string): number => {
    const percentageMatch = result.match(/([\d.]+)%/);
    return percentageMatch ? parseFloat(percentageMatch[1]) : 0;
  };

  const totalUSD = extractUSD(fixedFeesResult) + extractUSD(employeeFeesResult);
  const totalPercentage =
    extractPercentage(fixedFeesResult) + extractPercentage(employeeFeesResult);

  let result = "";
  if (totalUSD > 0) {
    result += `$${totalUSD.toFixed(2)}`;
  }
  if (totalPercentage > 0) {
    if (result) result += " + ";
    result += `${totalPercentage.toFixed(1)}%`;
  }

  return result || "$0.00";
}