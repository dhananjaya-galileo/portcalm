"use client";

import { useState } from "react";
import { Upload, Loader2, FileText, X } from "lucide-react";
import toast from "react-hot-toast";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { updateLePayment, updateDependantLePayment } from "@/api/visa-team";

const PDFUploadDropzone = dynamic(
  () => import("@/components/pdf/PDFUploadDropzone"),
  { ssr: false },
);

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidateId: string;
  /** If provided, uploads for this specific dependant only */
  visaImmigrationId?: string;
  candidateName?: string;
  onSuccess?: () => void;
  /** Override the upload call entirely (e.g. for employee dependants) */
  onUpload?: (date: string, file: File) => Promise<{ success: boolean; message?: string }>;
};

type ActiveDropzone = "paymentSlip" | null;

export function LePaymentUploadDialog({
  open,
  onOpenChange,
  candidateId,
  visaImmigrationId,
  candidateName,
  onSuccess,
  onUpload,
}: Props) {
  const [date, setDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeDropzone, setActiveDropzone] = useState<ActiveDropzone>(null);

  const removeFile = () => {
    setFile(null);
    setError(null);
  };

  const handleSubmit = async () => {
    setError(null);
    if (!date.trim()) {
      setError("Landing Endorsement issued date is required");
      toast.error("Please select the LE issued date");
      return;
    }
    if (!file) {
      setError("Payment slip file is required");
      toast.error("Please select a payment slip file");
      return;
    }

    setLoading(true);
    try {
      const res = (onUpload
        ? await onUpload(date, file)
        : visaImmigrationId
        ? await updateDependantLePayment(candidateId, visaImmigrationId, date, file)
        : await updateLePayment(candidateId, date, file)) ?? { success: false, message: "Upload failed" };
      if (res.success) {
        setDate("");
        removeFile();
        onOpenChange(false);
        onSuccess?.();
        toast.success("Payment slip uploaded successfully");
      } else {
        const msg = res.message || "Upload failed";
        setError(msg);
        toast.error(msg);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Upload failed. Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && !loading) {
      setDate("");
      removeFile();
      setError(null);
      setActiveDropzone(null);
    }
    onOpenChange(next);
  };

  const safeName = candidateName?.replace(/\s+/g, "-") ?? candidateId;

  return (
    <>
      <Dialog open={open && !activeDropzone} onOpenChange={handleOpenChange}>
        <DialogContent
          className="sm:max-w-lg z-100 bg-white shadow-xl border-2 border-gray-200"
          onPointerDownOutside={(e) => loading && e.preventDefault()}
          onEscapeKeyDown={(e) => loading && e.preventDefault()}
        >
          <DialogHeader className="space-y-2 pb-2 border-b border-gray-100">
            <DialogTitle className="text-xl font-semibold text-gray-900">
              Upload LE Payment Slip
            </DialogTitle>
            <DialogDescription className="text-gray-600">
              {candidateName ? (
                <>
                  Upload payment slip for{" "}
                  <span className="font-medium text-gray-800">
                    {candidateName}
                  </span>
                </>
              ) : (
                "Upload Landing Endorsement payment slip and set the issue date."
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-6">
            {/* ── LE Issued Date ─────────────────────────────────── */}
            <div className="space-y-2">
              <Label
                htmlFor="le-date"
                className="text-sm font-medium text-gray-700"
              >
                Landing Endorsement Issued Date{" "}
                <span className="text-red-500">*</span>
              </Label>
              <Input
                id="le-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={loading}
                className="h-10 border-gray-300 focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>

            {/* ── Payment Slip ────────────────────────────────────── */}
            <div className="space-y-2">
              <Label className="text-sm font-medium text-gray-700">
                Payment Slip (PDF){" "}
                <span className="text-red-500">*</span>
              </Label>
              {file ? (
                <div className="flex items-center gap-3 p-4 rounded-lg border border-amber-200 bg-amber-50/50">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100">
                    <FileText className="h-5 w-5 text-amber-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className="text-sm font-medium text-gray-900 truncate"
                      title={file.name}
                    >
                      {file.name}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveDropzone("paymentSlip")}
                      disabled={loading}
                      className="text-xs text-amber-600 hover:underline disabled:opacity-50"
                    >
                      Replace
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFile();
                    }}
                    disabled={loading}
                    className="shrink-0 h-8 w-8 p-0 text-gray-500 hover:text-red-600 hover:bg-red-50"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveDropzone("paymentSlip")}
                  disabled={loading}
                  className="w-full flex flex-col items-center justify-center min-h-30 p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-amber-400 hover:bg-gray-50/80 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Upload className="h-8 w-8 text-gray-400 mb-2" />
                  <p className="text-sm text-gray-600">
                    Click to open PDF editor
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">PDF only</p>
                </button>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200">
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-2 pt-4 border-t border-gray-100">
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
              disabled={loading}
              className="bg-amber-600 hover:bg-amber-700 text-white gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Upload
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── PDF editor dropzone (renders above the dialog via portal) ── */}
      {activeDropzone === "paymentSlip" && (
        <PDFUploadDropzone
          title="Upload Payment Slip"
          onSave={async (blob) => {
            const f = new File(
              [blob],
              `payment-slip-${safeName}.pdf`,
              { type: "application/pdf" },
            );
            setFile(f);
            setError(null);
          }}
          onSaveDone={() => setActiveDropzone(null)}
          onClose={() => setActiveDropzone(null)}
        />
      )}
    </>
  );
}
