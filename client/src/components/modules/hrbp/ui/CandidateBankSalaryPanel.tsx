import React from "react";
import { Building2, DollarSign, User } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

type Amount = string | number | null;

interface PayItem {
  id?: string;
  amount?: Amount;
  currencyType?: string | null;
  allowanceType?: string | null;
  variableType?: string | null;
  // Older payload shapes
  type?: string | null;
  name?: string | null;
  currency?: string | null;
}

export interface CandidateBankSalaryData {
  basicSalary?: Amount;
  epfEtfDeduction?: Amount;
  otherAllowance?: Amount;
  currencyType?: string | null;
  bankName?: string | null;
  accountHolderName?: string | null;
  bankAccountNumber?: string | null;
  bankBranch?: string | null;
  bankCode?: string | null;
  branchCode?: string | null;
  swiftCode?: string | null;
  /** Previous bank details – employees only */
  oldAccountNumber?: string | null;
  oldBankCode?: string | null;
  oldBranchCode?: string | null;
  allowances?: PayItem[] | null;
  variablePays?: PayItem[] | null;
}

const formatAmount = (amount?: Amount, currency?: string | null) =>
  amount ? `${amount} ${currency ?? ""}`.trim() : "-";

function PanelField({
  label,
  value,
  icon,
}: {
  label: string;
  value?: string | null;
  icon: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5 p-4 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 transition-colors">
      <div className="flex items-center gap-2">
        <div className="text-gray-400">{icon}</div>
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
      </div>
      <p className="text-sm font-medium text-gray-900 break-words">{value || "-"}</p>
    </div>
  );
}

function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-6">
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
          {title}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{children}</div>
      </CardContent>
    </Card>
  );
}

/**
 * Bank & Salary tab body for the HRBP / HRBP Head candidate and employee detail pages.
 * Render inside the page's own <TabsContent>.
 */
export function CandidateBankSalaryPanel({ candidate }: { candidate: CandidateBankSalaryData }) {
  const dollar = <DollarSign className="h-4 w-4" />;
  const building = <Building2 className="h-4 w-4" />;
  const allowances = candidate.allowances ?? [];
  const variablePays = candidate.variablePays ?? [];
  const hasPreviousBank =
    candidate.oldAccountNumber || candidate.oldBankCode || candidate.oldBranchCode;

  return (
    <div className="space-y-6">
      <PanelSection title="Basic Salary & Deductions">
        <PanelField
          label="Basic Salary"
          value={formatAmount(candidate.basicSalary, candidate.currencyType)}
          icon={dollar}
        />
        <PanelField
          label="EPF/ETF Deduction"
          value={formatAmount(candidate.epfEtfDeduction, candidate.currencyType)}
          icon={dollar}
        />
        <PanelField
          label="Other Allowance"
          value={formatAmount(candidate.otherAllowance, candidate.currencyType)}
          icon={dollar}
        />
        <PanelField label="Currency" value={candidate.currencyType} icon={dollar} />
      </PanelSection>

      <PanelSection title="Bank Details">
        <PanelField label="Bank Name" value={candidate.bankName} icon={building} />
        <PanelField
          label="Account Holder Name"
          value={candidate.accountHolderName}
          icon={<User className="h-4 w-4" />}
        />
        <PanelField label="Account Number" value={candidate.bankAccountNumber} icon={building} />
        <PanelField label="Bank Branch" value={candidate.bankBranch} icon={building} />
        <PanelField label="Bank Code" value={candidate.bankCode} icon={building} />
        <PanelField label="Branch Code" value={candidate.branchCode} icon={building} />
        <PanelField label="SWIFT Code" value={candidate.swiftCode} icon={building} />
      </PanelSection>

      {hasPreviousBank && (
        <PanelSection title="Previous Bank Details">
          <PanelField
            label="Old Account Number"
            value={candidate.oldAccountNumber}
            icon={building}
          />
          <PanelField label="Old Bank Code" value={candidate.oldBankCode} icon={building} />
          <PanelField label="Old Branch Code" value={candidate.oldBranchCode} icon={building} />
        </PanelSection>
      )}

      {allowances.length > 0 && (
        <PanelSection title="Allowances">
          {allowances.map((item, index) => (
            <PanelField
              key={item.id ?? index}
              label={String(item.allowanceType ?? item.type ?? item.name ?? "").replace(/_/g, " ")}
              value={formatAmount(item.amount, item.currencyType ?? item.currency)}
              icon={dollar}
            />
          ))}
        </PanelSection>
      )}

      {variablePays.length > 0 && (
        <PanelSection title="Variable Pay">
          {variablePays.map((item, index) => (
            <PanelField
              key={item.id ?? index}
              label={String(item.variableType ?? item.type ?? item.name ?? "").replace(/_/g, " ")}
              value={formatAmount(item.amount, item.currencyType ?? item.currency)}
              icon={dollar}
            />
          ))}
        </PanelSection>
      )}
    </div>
  );
}
