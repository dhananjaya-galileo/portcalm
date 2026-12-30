"use client";

import { useState, useRef } from "react";
import { Upload, Loader2, FileText, X } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  updateHcuStatus,
  updateDependantHcuStatus,
  type HcuStatusOption,
} from "@/api/visa-team";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidateId: string;
  candidateName?: string;
  onSuccess?: () => void;
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  /** When true, candidateId is a dependant's visaImmigrationId — routes through the dependant-specific endpoint. */
  isDependant?: boolean;
};

const ACCEPTED_TYPES = [".pdf", ".jpg", ".jpeg", ".png"];
const MAX_FILE_SIZE_MB = 10;

const HCU_STATUS_OPTIONS: { value: HcuStatusOption; label: string }[] = [
  { value: "APPROVED", label: "Passed" },
  { value: "REJECTED", label: "Failed" },
];

function validateFile(file: File | null): string | null {
  if (!file) return null;
  const ext = "." + file.name.split(".").pop()?.toLowerCase();
  if (!ACCEPTED_TYPES.includes(ext)) {
    return "Please upload PDF or image (JPG, PNG) only";
  }
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return `File size must be less than ${MAX_FILE_SIZE_MB}MB`;
  }
  return null;
}

const FileDropZone = ({
  file,
  onFileChange,
  onRemove,
  inputRef,
  label,
  id,
  disabled,
  required,
}: {
  file: File | null;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  label: string;
  id: string;
  disabled?: boolean;
  required?: boolean;
}) => (
  <div className="space-y-2">
    <Label className="text-sm font-medium text-gray-700">
      {label}
      {required && <span className="text-red-500"> *</span>}
    </Label>
    <div
      onClick={() => !disabled && inputRef.current?.click()}
      className={`relative flex flex-col items-center justify-center w-full min-h-22.5 p-4 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
        file
          ? "border-teal-300 bg-teal-50/50"
          : "border-gray-300 hover:border-teal-400 hover:bg-gray-50/80"
      } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={onFileChange}
        disabled={disabled}
        className="hidden"
      />
      {file ? (
        <div className="flex items-center gap-3 w-full">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-100">
            <FileText className="h-5 w-5 text-teal-700" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate" title={file.name}>
              {file.name}
            </p>
            <p className="text-xs text-gray-500">{(file.size / 1024).toFixed(1)} KB</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            disabled={disabled}
            className="shrink-0 h-8 w-8 p-0 text-gray-500 hover:text-red-600 hover:bg-red-50"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <>
          <Upload className="h-7 w-7 text-gray-400 mb-1" />
          <p className="text-sm text-gray-600">Click to select (PDF, JPG, PNG)</p>
          <p className="text-xs text-gray-500">max {MAX_FILE_SIZE_MB}MB</p>
        </>
      )}
    </div>
  </div>
);

export function HcuStatusUpdateDialog({
  open,
  onOpenChange,
  candidateId,
  candidateName,
  onSuccess,
  batchType,
  isDependant,
}: Props) {
  const [status, setStatus] = useState<HcuStatusOption>("APPROVED");
  const [healthCheckPassedDate, setHealthCheckPassedDate] = useState("");
  const [passedReport, setPassedReport] = useState<File | null>(null);
  const [healthCheckReceipt, setHealthCheckReceipt] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passedReportRef = useRef<HTMLInputElement>(null);
  const receiptRef = useRef<HTMLInputElement>(null);

  const resetAll = () => {
    setStatus("APPROVED");
    setHealthCheckPassedDate("");
    setPassedReport(null);
    setHealthCheckReceipt(null);
    setError(null);
    if (passedReportRef.current) passedReportRef.current.value = "";
    if (receiptRef.current) receiptRef.current.value = "";
  };

  const handleSubmit = async () => {
    setError(null);
    if (!passedReport || !healthCheckReceipt) {
      setError("Passed Report and Health Check Receipt are required.");
      toast.error("Please upload both Passed Report and Health Check Receipt.");
      return;
    }
    setLoading(true);
    try {
      const res = isDependant
        ? await updateDependantHcuStatus(candidateId, status, {
          passedReport: passedReport ?? undefined,
          healthCheckReceipt: healthCheckReceipt ?? undefined,
          // "EMPLOYEE" routes to the EmployeeVisaImmigration-backed service method —
          // this visaImmigrationId belongs to an employee's dependant, not a candidate's.
        }, "EMPLOYEE", healthCheckPassedDate || undefined)
        : await updateHcuStatus(candidateId, status, {
          passedReport: passedReport ?? undefined,
          healthCheckReceipt: healthCheckReceipt ?? undefined,
        }, batchType, healthCheckPassedDate || undefined);
      if (!res.success) {
        const msg = res.message || "Update failed";
        setError(msg);
        toast.error(msg);
        return;
      }

      toast.success("HCU status updated successfully");

      resetAll();
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Update failed. Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && !loading) resetAll();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-lg z-100 bg-white shadow-xl border-2 border-gray-200 max-h-[90vh] overflow-y-auto"
        onPointerDownOutside={(e) => loading && e.preventDefault()}
        onEscapeKeyDown={(e) => loading && e.preventDefault()}
      >
        <DialogHeader className="space-y-2 pb-2 border-b border-gray-100">
          <DialogTitle className="text-xl font-semibold text-gray-900">
            Update HCU Status
          </DialogTitle>
          <DialogDescription className="text-gray-600">
            {candidateName ? (
              <>
                Update health check result and upload documents for{" "}
                <span className="font-medium text-gray-800">{candidateName}</span>
              </>
            ) : (
              "Upload passed report and/or health check receipt. Set HCU result status."
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-6">
          {/* ── Candidate section ── */}
          <div className="space-y-4">
            <p className="text-sm font-semibold text-slate-700">
              {candidateName ?? "Candidate"}
            </p>
            <div className="space-y-2">
              <Label htmlFor="hcu-status" className="text-sm font-medium text-gray-700">
                HCU Result Status <span className="text-red-500">*</span>
              </Label>
              <select
                id="hcu-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as HcuStatusOption)}
                disabled={loading}
                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {HCU_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hcu-passed-date" className="text-sm font-medium text-gray-700">
                Health Check Passed Date
              </Label>
              <input
                id="hcu-passed-date"
                type="date"
                value={healthCheckPassedDate}
                onChange={(e) => setHealthCheckPassedDate(e.target.value)}
                disabled={loading}
                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>

            <FileDropZone
              file={passedReport}
              onFileChange={(e) => {
                setError(null);
                const file = e.target.files?.[0];
                if (!file) return;
                const err = validateFile(file);
                if (err) { toast.error(err); return; }
                setPassedReport(file);
              }}
              onRemove={() => {
                setPassedReport(null);
                if (passedReportRef.current) passedReportRef.current.value = "";
              }}
              inputRef={passedReportRef}
              label="Passed Report"
              id="passed-report"
              disabled={loading}
              required
            />
            <FileDropZone
              file={healthCheckReceipt}
              onFileChange={(e) => {
                setError(null);
                const file = e.target.files?.[0];
                if (!file) return;
                const err = validateFile(file);
                if (err) { toast.error(err); return; }
                setHealthCheckReceipt(file);
              }}
              onRemove={() => {
                setHealthCheckReceipt(null);
                if (receiptRef.current) receiptRef.current.value = "";
              }}
              inputRef={receiptRef}
              label="Health Check Receipt"
              id="health-check-receipt"
              disabled={loading}
              required
            />
          </div>

          <p className="text-xs text-gray-500">
            All fields are required. Upload both Passed Report and Health Check Receipt.
          </p>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200">
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0 pt-4 border-t border-gray-100">
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={loading}
            className="border-gray-300"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={loading || !passedReport || !healthCheckReceipt}
            className="bg-teal-600 hover:bg-teal-700 text-white gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Update HCU Status
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
