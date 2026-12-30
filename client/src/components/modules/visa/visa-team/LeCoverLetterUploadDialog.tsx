"use client";

import { useState } from "react";
import { Upload, Loader2, FileText, X } from "lucide-react";
import toast from "react-hot-toast";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { uploadLeCoverLetter, uploadDependantLeCoverLetter } from "@/api/visa-team";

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
  onUpload?: (file: File) => Promise<{ success: boolean; message?: string }>;
};

export function LeCoverLetterUploadDialog({
  open,
  onOpenChange,
  candidateId,
  visaImmigrationId,
  candidateName,
  onSuccess,
  onUpload,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDropzone, setShowDropzone] = useState(false);

  const removeFile = () => {
    setFile(null);
    setError(null);
  };

  const handleSubmit = async () => {
    setError(null);
    if (!file) {
      setError("LE cover letter file is required");
      toast.error("Please select an LE cover letter file");
      return;
    }

    setLoading(true);
    try {
      const res = onUpload
        ? await onUpload(file)
        : visaImmigrationId
        ? await uploadDependantLeCoverLetter(candidateId, visaImmigrationId, file)
        : await uploadLeCoverLetter(candidateId, file);
      if (res.success) {
        setFile(null);
        onOpenChange(false);
        onSuccess?.();
        toast.success("LE cover letter uploaded successfully");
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
      setFile(null);
      setError(null);
      setShowDropzone(false);
    }
    onOpenChange(next);
  };

  const safeName = candidateName?.replace(/\s+/g, "-") ?? candidateId;

  return (
    <>
      <Dialog open={open && !showDropzone} onOpenChange={handleOpenChange}>
        <DialogContent
          className="sm:max-w-lg z-100 bg-white shadow-xl border-2 border-gray-200"
          onPointerDownOutside={(e) => loading && e.preventDefault()}
          onEscapeKeyDown={(e) => loading && e.preventDefault()}
        >
          <DialogHeader className="space-y-2 pb-2 border-b border-gray-100">
            <DialogTitle className="text-xl font-semibold text-gray-900">
              Upload LE Cover Letter
            </DialogTitle>
            <DialogDescription className="text-gray-600">
              {candidateName ? (
                <>
                  Upload LE cover letter for{" "}
                  <span className="font-medium text-gray-800">
                    {candidateName}
                  </span>
                </>
              ) : (
                "Upload the Landing Endorsement cover letter before generating the invitation letter."
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-6">
            <div className="space-y-2">
              {file ? (
                <div className="flex items-center gap-3 p-4 rounded-lg border border-indigo-200 bg-indigo-50/50">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100">
                    <FileText className="h-5 w-5 text-indigo-700" />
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
                      onClick={() => setShowDropzone(true)}
                      disabled={loading}
                      className="text-xs text-indigo-600 hover:underline disabled:opacity-50"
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
                  onClick={() => setShowDropzone(true)}
                  disabled={loading}
                  className="w-full flex flex-col items-center justify-center min-h-30 p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-indigo-400 hover:bg-gray-50/80 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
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
              className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2"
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

      {showDropzone && (
        <PDFUploadDropzone
          title="Upload LE Cover Letter"
          onSave={async (blob) => {
            const f = new File(
              [blob],
              `le-cover-letter-${safeName}.pdf`,
              { type: "application/pdf" },
            );
            setFile(f);
            setError(null);
          }}
          onSaveDone={() => setShowDropzone(false)}
          onClose={() => setShowDropzone(false)}
        />
      )}
    </>
  );
}
