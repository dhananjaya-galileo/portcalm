"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Payroll } from "@/api/payroll";

interface Props {
  payroll: Payroll | null;
  onClose: () => void;
}

const fmt = (v: string) =>
  parseFloat(v || "0").toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const TYPE_LABELS: Record<string, string> = {
  BASIC_SALARY: "Basic Salary",
  OT: "OT",
  DOUBLE_OT: "Double OT",
  PUBLIC_HOLIDAY: "Public Holiday",
  EDP: "EDP",
  MERCANTILE_DAY: "Mercantile Day",
  POYA_DAY: "Poya Day",
  OFF_DAY: "Off Day",
  INCENTIVE: "Incentive",
  CONVEYANCE_ALLOWANCE: "Conveyance Allowance",
  CONVEYANCE_ALLOWANCE_ADJUSTMENT: "Conveyance Allowance Adjustment",
  VARIABLE_ALLOWANCE: "Variable Allowance",
  ANNUAL_LEAVE_ENCASHMENT: "Annual Leave Encashment",
  EARN_LEAVE_PAYMENT: "Earned Leave Pay",
  NO_PAY: "No Pay",
  EPF_EMPLOYEE: "EPF Employee",
  STAMP_DUTY: "Stamp Duty",
  LATE_DEDUCTION: "Late Deduction",
  EARLY_DEDUCTION: "Early Deduction",
  LOAN_DEDUCTION: "Loan Deduction",
};

const formatType = (type: string) => TYPE_LABELS[type] ?? type.replace(/_/g, " ");

const Row = ({ label, value, highlight }: { label: string; value: string; highlight?: "green" | "red" }) => (
  <div className="flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0">
    <span className="text-sm text-slate-600">{label}</span>
    <span className={`text-sm font-medium ${highlight === "green" ? "text-green-700" : highlight === "red" ? "text-red-600" : "text-slate-800"}`}>
      {value}
    </span>
  </div>
);

export default function PayrollDetailModal({ payroll, onClose }: Props) {
  if (!payroll) return null;

  const employee = payroll.employee as any;

  return (
    <Dialog open={!!payroll} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Payroll Details</DialogTitle>
          {employee && (
            <p className="text-sm text-slate-500">
              {employee.fullName} · {employee.employeeId}
            </p>
          )}
        </DialogHeader>

        <div className="space-y-4">
          {/* Pro-rate indicator */}
          {payroll.proRateFactor < 1 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <span className="font-semibold">Pro-rated:</span>
              <span>{(payroll.proRateFactor * 100).toFixed(1)}% of full cycle</span>
            </div>
          )}

          {/* Earnings */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Earnings</h3>
            <div className="bg-slate-50 rounded-lg p-3">
              {payroll.earnings.length === 0 ? (
                <p className="text-sm text-slate-400">No earnings recorded</p>
              ) : (
                payroll.earnings.map((e) => (
                  <Row key={e.id} label={formatType(e.type)} value={fmt(e.amount)} highlight="green" />
                ))
              )}
              <div className="flex justify-between items-center pt-2 mt-1 border-t border-slate-200">
                <span className="text-sm font-semibold text-slate-700">Gross Salary</span>
                <span className="text-sm font-bold text-green-700">{fmt(payroll.grossSalary)}</span>
              </div>
            </div>
          </div>

          {/* Deductions */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Deductions</h3>
            <div className="bg-slate-50 rounded-lg p-3">
              {payroll.deductions.filter((d) => d.type !== "NO_PAY").length === 0 ? (
                <p className="text-sm text-slate-400">No deductions recorded</p>
              ) : (
                payroll.deductions
                  .filter((d) => d.type !== "NO_PAY")
                  .map((d) => (
                    <Row key={d.id} label={formatType(d.type)} value={fmt(d.amount)} highlight="red" />
                  ))
              )}
              <div className="flex justify-between items-center pt-2 mt-1 border-t border-slate-200">
                <span className="text-sm font-semibold text-slate-700">Total Deductions</span>
                <span className="text-sm font-bold text-red-600">{fmt(payroll.totalDeduction)}</span>
              </div>
            </div>
          </div>

          {/* Employer Contributions */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Employer Contributions</h3>
            <div className="bg-slate-50 rounded-lg p-3">
              <Row label="EPF (Employer)" value={fmt(payroll.epfEmployer)} />
              <Row label="ETF (Employer)" value={fmt(payroll.etfEmployer)} />
            </div>
          </div>

          {/* Net Summary */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex justify-between items-center">
              <span className="text-base font-semibold text-slate-700">Net Salary</span>
              <span className="text-xl font-bold text-green-700">{fmt(payroll.netSalary)}</span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
