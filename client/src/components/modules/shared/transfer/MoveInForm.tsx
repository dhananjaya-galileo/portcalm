"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, LogIn, Loader2, Plus, Trash2, User } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getMoveInById, submitMoveInForm, TransferRequest } from "@/api/transfer";
import { GRADE_OPTIONS } from "@/lib/bulk-onboarding/employmentFieldOptions";

interface MoveInFormProps {
  transferId: string;
  backHref: string;
}

interface AllowanceRow {
  allowanceType: string;
  amount: string;
  currencyType: string;
}

const EMPTY_ALLOWANCE: AllowanceRow = { allowanceType: "", amount: "", currencyType: "USD" };

const ALLOWANCE_TYPE_OPTIONS = [
  { value: "CONVEYANCE", label: "Conveyance" },
  { value: "ATTENDANCE", label: "Attendance" },
  { value: "NIGHT_SHIFT", label: "Night Shift" },
  { value: "LANGUAGE", label: "Language" },
];

const allowanceTypeLabel = (value: string) =>
  ALLOWANCE_TYPE_OPTIONS.find((o) => o.value === value)?.label ?? value;

export function MoveInForm({ transferId, backHref }: MoveInFormProps) {
  const router = useRouter();
  const [transfer, setTransfer] = useState<TransferRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [joiningDate, setJoiningDate] = useState("");
  const [shiftTime, setShiftTime] = useState("");
  const [revisedBasicSalary, setRevisedBasicSalary] = useState("");
  const [revisedGrade, setRevisedGrade] = useState("");
  const [otherInfo, setOtherInfo] = useState("");
  const [allowances, setAllowances] = useState<AllowanceRow[]>([]);

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getMoveInById(transferId);
        if (res?.success) setTransfer(res.data);
      } catch {
        toast.error("Failed to load transfer details");
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [transferId]);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const revisedAllowances = allowances
        .filter((a) => a.allowanceType.trim() && a.amount.trim())
        .map((a) => ({ allowanceType: a.allowanceType.trim(), amount: a.amount.trim(), currencyType: a.currencyType }));
      const res = await submitMoveInForm(transferId, {
        joiningDate: joiningDate || undefined,
        shiftTime: shiftTime || undefined,
        revisedBasicSalary: revisedBasicSalary || undefined,
        revisedGrade: revisedGrade || undefined,
        otherInfo: otherInfo || undefined,
        revisedAllowances: revisedAllowances.length > 0 ? revisedAllowances : undefined,
      });
      if (res?.success) {
        toast.success(res.message ?? "Move-In submitted");
        router.push(backHref);
      }
    } catch {
      toast.error("Failed to submit Move-In");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-gray-400 animate-spin" />
      </div>
    );
  }
  if (!transfer) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-rose-500 font-medium">Transfer not found</p>
      </div>
    );
  }

  const alreadySubmitted = transfer.moveIn && transfer.moveIn.status !== "PENDING";
  const shiftOptions = transfer.toSubdivision?.shiftTime ?? [];

  const effectiveDateValue = transfer.effectiveTransferDate ? transfer.effectiveTransferDate.slice(0, 10) : null;
  const effectiveDateLabel = transfer.effectiveTransferDate
    ? new Date(transfer.effectiveTransferDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : null;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6 pb-8">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="h-11 w-11 rounded-full bg-linear-to-br from-emerald-100 to-emerald-50 flex items-center justify-center shrink-0">
            <LogIn className="h-5 w-5 text-emerald-600" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Move-In Form</h1>
            <p className="text-sm text-gray-500 mt-0.5">Capture the employee&apos;s new division details</p>
          </div>
        </div>

        {/* Employee card */}
        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
            <User className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">{transfer.employee.fullName}</p>
            <p className="text-sm text-gray-500">Emp No: {transfer.employee.employeeNo ?? "—"}</p>
          </div>
        </div>

        {alreadySubmitted ? (
          <div className="space-y-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <p className="text-sm text-emerald-800">
                Move-In has already been submitted.{" "}
                <Badge className="ml-1 rounded-full border bg-emerald-100 text-emerald-700 border-emerald-200 font-medium">
                  {transfer.moveIn?.status}
                </Badge>
              </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Joining Date</p>
                  <p className="mt-1 text-sm text-gray-900">
                    {transfer.moveIn?.joiningDate
                      ? new Date(transfer.moveIn.joiningDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Shift</p>
                  <p className="mt-1 text-sm text-gray-900">{transfer.moveIn?.shiftTime ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Revised Salary</p>
                  <p className="mt-1 text-sm text-gray-900">{transfer.moveIn?.revisedBasicSalary ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Revised Grade</p>
                  <p className="mt-1 text-sm text-gray-900">{transfer.moveIn?.revisedGrade ?? "—"}</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Revised Allowances</p>
                {transfer.moveIn?.revisedAllowances && transfer.moveIn.revisedAllowances.length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    {transfer.moveIn.revisedAllowances.map((a, i) => (
                      <div key={i} className="flex items-center justify-between text-sm text-gray-900 bg-gray-50 rounded-lg px-3 py-1.5">
                        <span>{allowanceTypeLabel(a.allowanceType)}</span>
                        <span className="font-medium">{a.currencyType ?? "USD"} {a.amount}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-gray-900">—</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Other Information</p>
                <p className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">{transfer.moveIn?.otherInfo ?? "—"}</p>
              </div>
              {transfer.moveIn?.submittedAt && (
                <p className="text-xs text-gray-400 pt-2 border-t border-gray-100">
                  Submitted on{" "}
                  {new Date(transfer.moveIn.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-5">
            <div>
              <Label htmlFor="joiningDate" className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Joining Date (in new division)
              </Label>
              <Input
                id="joiningDate"
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="mt-2 rounded-xl shadow-sm"
              />
              {effectiveDateValue && (
                <p className="mt-2 text-xs rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-800">
                  Note: HRBP selected the effective transfer date as{" "}
                  <button
                    type="button"
                    className="underline font-medium cursor-pointer"
                    onClick={() => setJoiningDate(effectiveDateValue)}
                  >
                    {effectiveDateLabel}
                  </button>
                  . Please use this as the joining date.
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="shiftTime" className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Shift
              </Label>
              <Select value={shiftTime} onValueChange={setShiftTime} disabled={shiftOptions.length === 0}>
                <SelectTrigger id="shiftTime" className="mt-2 w-full rounded-xl shadow-sm cursor-pointer">
                  <SelectValue placeholder={shiftOptions.length ? "Select shift..." : "No shifts configured for this division"} />
                </SelectTrigger>
                <SelectContent>
                  {shiftOptions.map((s) => (
                    <SelectItem key={s} value={s} className="cursor-pointer">{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="revisedBasicSalary" className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Revised Salary (if applicable)
                </Label>
                <Input
                  id="revisedBasicSalary"
                  value={revisedBasicSalary}
                  onChange={(e) => setRevisedBasicSalary(e.target.value)}
                  className="mt-2 rounded-xl shadow-sm"
                />
                {transfer.newBasicSalary && (
                  <p className="mt-2 text-xs rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-800">
                    Note: HRBP provided a revised salary of{" "}
                    <button
                      type="button"
                      className="underline font-medium cursor-pointer"
                      onClick={() => setRevisedBasicSalary(transfer.newBasicSalary as string)}
                    >
                      {transfer.newBasicSalary}
                    </button>
                    .
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="revisedGrade" className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Revised Grade (if applicable)
                </Label>
                <Select value={revisedGrade} onValueChange={setRevisedGrade}>
                  <SelectTrigger id="revisedGrade" className="mt-2 w-full rounded-xl shadow-sm cursor-pointer">
                    <SelectValue placeholder="Select grade..." />
                  </SelectTrigger>
                  <SelectContent>
                    {GRADE_OPTIONS.map((g) => (
                      <SelectItem key={g} value={g} className="cursor-pointer">{g}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {transfer.newGrade && (
                  <p className="mt-2 text-xs rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-800">
                    Note: HRBP provided a revised grade of{" "}
                    <button
                      type="button"
                      className="underline font-medium cursor-pointer"
                      onClick={() => setRevisedGrade(transfer.newGrade as string)}
                    >
                      {transfer.newGrade}
                    </button>
                    .
                  </p>
                )}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Revised Allowances (if applicable)
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAllowances((p) => [...p, { ...EMPTY_ALLOWANCE }])}
                  className="h-7 px-2 text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Allowance
                </Button>
              </div>

              {allowances.length === 0 ? (
                <p className="mt-2 text-sm text-gray-400">No allowances added.</p>
              ) : (
                <div className="mt-2 space-y-3">
                  {allowances.map((row, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Select
                        value={row.allowanceType}
                        onValueChange={(value) =>
                          setAllowances((p) => p.map((a, idx) => (idx === i ? { ...a, allowanceType: value } : a)))
                        }
                      >
                        <SelectTrigger className="rounded-xl shadow-sm flex-1 cursor-pointer">
                          <SelectValue placeholder="Select allowance type..." />
                        </SelectTrigger>
                        <SelectContent>
                          {ALLOWANCE_TYPE_OPTIONS.map((o) => (
                            <SelectItem
                              key={o.value}
                              value={o.value}
                              disabled={allowances.some((a, idx) => idx !== i && a.allowanceType === o.value)}
                              className="cursor-pointer"
                            >
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        placeholder="Amount"
                        value={row.amount}
                        onChange={(e) =>
                          setAllowances((p) => p.map((a, idx) => (idx === i ? { ...a, amount: e.target.value } : a)))
                        }
                        className="rounded-xl shadow-sm w-32"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setAllowances((p) => p.filter((_, idx) => idx !== i))}
                        className="h-9 w-9 shrink-0 text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {transfer.employee.allowances && transfer.employee.allowances.length > 0 && (
                <div className="mt-3 text-xs rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-800">
                  <p>Note: Employee is currently getting the following allowance{transfer.employee.allowances.length > 1 ? "s" : ""}:</p>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                    {transfer.employee.allowances.map((a, i) => {
                      const alreadyAdded = allowances.some((row) => row.allowanceType === a.allowanceType);
                      return (
                        <button
                          key={i}
                          type="button"
                          disabled={alreadyAdded}
                          className="underline font-medium cursor-pointer disabled:no-underline disabled:cursor-not-allowed disabled:opacity-50"
                          onClick={() =>
                            setAllowances((p) => [
                              ...p,
                              { allowanceType: a.allowanceType, amount: a.amount, currencyType: a.currencyType ?? "USD" },
                            ])
                          }
                        >
                          {allowanceTypeLabel(a.allowanceType)} ({a.currencyType ?? "USD"} {a.amount})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div>
              <Label htmlFor="otherInfo" className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Other Information
              </Label>
              <Textarea
                id="otherInfo"
                value={otherInfo}
                onChange={(e) => setOtherInfo(e.target.value)}
                className="mt-2 rounded-xl shadow-sm"
              />
            </div>

            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit Move-In"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
