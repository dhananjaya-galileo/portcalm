"use client";

import ContractRenewalSection from "@/components/modules/role-onboarding/reviewer/ContractRenewalSection";

export default function ContractRenewalsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white px-6 py-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Contract Renewals</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage contract renewals for employees. You can prepare and generate contract renewal letters.
          </p>
        </div>

        <ContractRenewalSection />
      </div>
    </div>
  );
}
