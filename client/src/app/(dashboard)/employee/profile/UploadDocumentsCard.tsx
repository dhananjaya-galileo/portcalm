"use client";

import { useState } from "react";
import { Loader2, Upload } from "lucide-react";
import toast from "react-hot-toast";

import { uploadEmployeeFiles } from "@/api/employee";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function UploadDocumentsCard() {
  // Files selected for each document type (key -> File)
  const [uploadFiles, setUploadFiles] = useState<
    Record<string, File | undefined>
  >({});
  const [uploading, setUploading] = useState(false);

  // bank confirmation letter is mandatory once bank details are being updated
  const bankLetterRequired = !!uploadFiles["bankDetails"];

  const handleFileChange = (field: string, file: File | undefined) => {
    if (file) {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        toast.error("Only PDF files are allowed");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`"${file.name}" exceeds the 5MB size limit`);
        return;
      }
    }
    setUploadFiles((prev) => ({ ...prev, [field]: file }));
  };

  const handleUpload = async () => {
    const formData = new FormData();
    Object.entries(uploadFiles).forEach(([field, file]) => {
      if (file) formData.append(field, file);
    });

    if ([...formData.entries()].length === 0) {
      toast.error("Please select at least one file to upload");
      return;
    }

    // bank details update must be accompanied by the bank confirmation letter
    if (uploadFiles["bankDetails"] && !uploadFiles["bankConfirmationLetter"]) {
      toast.error("Bank Confirmation Letter is mandatory when updating bank details");
      return;
    }

    setUploading(true);
    try {
      await uploadEmployeeFiles(formData);
      toast.success("Documents uploaded successfully");
      setUploadFiles({});
    } catch {
      toast.error("Failed to upload documents");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <span className="rounded-lg bg-slate-100 p-1.5">
                <Upload className="h-4 w-4 text-slate-700" />
              </span>
              Upload Documents
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Upload your supporting files. Changes are sent for approval.
            </p>
          </div>
          <p className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
            PDF only · max 5MB
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { field: "bankDetails", label: "Bank Details" },
            { field: "bankConfirmationLetter", label: "Bank Confirmation Letter" }, 
            { field: "addressProof", label: "Address Proof ( electricity bills / water bills / bank statements / credit card bills)" },
            { field: "bankStatement", label: "Bank Statement - Top section" },
            { field: "bankPassbook", label: "Bank Passbook" },
            { field: "otherDocuments", label: "Other Documents" },
            { field: "birthCertificate", label: "Birth Certificate" },
            { field: "educationCertificate", label: "Education Certificate (G.C.E. O/L, G.C.E. A/L, Higher education)" },
            { field: "gramasevaka", label: "Gramasevaka Report" },
          ].map(({ field, label }) => {
            // required marker for the bank confirmation letter
            const isRequired =
              field === "bankConfirmationLetter" && bankLetterRequired;
            return (
              <div
                key={field}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor={`file-${field}`}
                    className="text-sm font-medium text-slate-700"
                  >
                    {label}
                    {isRequired && <span className="ml-1 text-red-500">*</span>}
                  </Label>
                  <span className="text-xs text-slate-400">PDF only · max 5MB</span>
                </div>
                <Input
                  id={`file-${field}`}
                  type="file"
                  accept=".pdf,application/pdf"
                  required={isRequired}
                  onChange={(e) =>
                    handleFileChange(field, e.target.files?.[0])
                  }
                  className="text-sm cursor-pointer bg-slate-50 border-slate-200"
                />
                <p className="text-xs truncate min-h-4">
                  {uploadFiles[field] ? (
                    <span className="text-emerald-600 font-medium">
                      Selected: {uploadFiles[field]!.name} ({(uploadFiles[field]!.size / 1024).toFixed(1)} KB)
                    </span>
                  ) : isRequired ? (
                    <span className="text-red-500">Required when updating bank details</span>
                  ) : (
                    <span className="text-slate-400">No file selected</span>
                  )}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-end border-t border-slate-100 pt-4">
          <Button
            className="bg-slate-900 hover:bg-slate-800 text-white"
            onClick={handleUpload}
            disabled={uploading}
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Upload className="h-4 w-4 mr-2" />
            )}
            {uploading ? "Uploading…" : "Upload Files"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}