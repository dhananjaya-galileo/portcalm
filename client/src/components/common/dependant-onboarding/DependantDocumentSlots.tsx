"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Eye, Loader2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { uploadDependantDocument } from "@/api/dependant-onboarding";

interface DocSlot {
  /** Upload field name — relation-specific (matches FIELD_TO_DOCUMENT_TYPE on the backend). */
  type: string;
  /** Actual documentType the backend stores it as (ownership comes from visaImmigrationId,
   * so relation-specific field names normalize down to this base type). */
  storedType: string;
  label: string;
  required: boolean;
  note?: string;
}

const TRANSLATION_NOTE = "If in native language, certified English translation is required.";

const DOC_SLOTS: Record<"SPOUSE" | "CHILDREN", DocSlot[]> = {
  SPOUSE: [
    { type: "PASSPORT-SPOUSE", storedType: "PASSPORT", label: "Passport Bio Page", required: true },
    { type: "PASSPORT-SPOUSE-PAGES", storedType: "PASSPORT-PAGES", label: "Passport Pages", required: true },
    {
      type: "MARRIAGE-CERT",
      storedType: "MARRIAGE-CERT",
      label: "Marriage Certificate (colour scanned copy)",
      required: true,
      note: TRANSLATION_NOTE,
    },
    {
      type: "POL-CLEAR-SPOUSE",
      storedType: "POL-CLEAR",
      label: "Police Clearance (not older than 6 months)",
      required: true,
      note: TRANSLATION_NOTE,
    },
  ],
  CHILDREN: [
    { type: "PASSPORT-CHILD", storedType: "PASSPORT", label: "Passport Bio Page", required: true },
    { type: "PASSPORT-CHILD-PAGES", storedType: "PASSPORT-PAGES", label: "Passport Pages", required: true },
    {
      type: "POL-CLEAR-CHILD",
      storedType: "POL-CLEAR",
      label: "Police Clearance (not older than 6 months)",
      required: true,
      note: TRANSLATION_NOTE,
    },
  ],
};

interface Props {
  visaImmigrationId: string;
  relationWithCandidate: "SPOUSE" | "CHILDREN" | string;
  existingDocuments: { documentType: string }[];
  onUploaded: () => void | Promise<void>;
  /** When true, already-uploaded docs also show an upload button (for correction mode). */
  allowReplace?: boolean;
}

export default function DependantDocumentSlots({
  visaImmigrationId,
  relationWithCandidate,
  existingDocuments,
  onUploaded,
  allowReplace,
}: Props) {
  const slots = DOC_SLOTS[relationWithCandidate as "SPOUSE" | "CHILDREN"];
  const uploadedTypes = new Set(existingDocuments.map((d) => d.documentType));
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<Record<string, File>>({});

  if (!slots) return null;

  const handleSelect = (docType: string, files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setSelectedFiles((prev) => ({ ...prev, [docType]: file }));
  };

  const handlePreview = (file: File) => {
    const url = URL.createObjectURL(file);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleUpload = async (docType: string) => {
    const file = selectedFiles[docType];
    if (!file) return;
    setUploadingType(docType);
    try {
      await uploadDependantDocument(visaImmigrationId, docType, file);
      setSelectedFiles((prev) => { const n = { ...prev }; delete n[docType]; return n; });
      toast.success("Document uploaded");
      await onUploaded();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload document");
    } finally {
      setUploadingType(null);
      const input = inputRefs.current[docType];
      if (input) input.value = "";
    }
  };

  return (
    <div className="space-y-2 pt-2">
      {slots.map((slot) => {
        const isUploaded = uploadedTypes.has(slot.storedType);
        const showUpload = !isUploaded || allowReplace;
        const selected = selectedFiles[slot.type];
        return (
          <div key={slot.type} className="space-y-1 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-600">
                {slot.label}
                {slot.required ? (
                  <span className="text-red-500"> *</span>
                ) : (
                  <span className="text-gray-400"> (Optional)</span>
                )}
                {slot.note && <span className="block text-xs text-gray-400">{slot.note}</span>}
              </span>
              {isUploaded && !allowReplace ? (
                <span className="flex items-center gap-1 text-green-700 shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                  Uploaded
                </span>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  {isUploaded && (
                    <span className="flex items-center gap-1 text-green-700 text-xs">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Uploaded
                    </span>
                  )}
                  <input
                    ref={(el) => { inputRefs.current[slot.type] = el; }}
                    type="file"
                    className="hidden"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => handleSelect(slot.type, e.target.files)}
                  />
                </div>
              )}
            </div>
            {showUpload && (
              selected ? (
                <div className="flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                  <span className="truncate flex-1 text-xs text-slate-600">{selected.name}</span>
                  <button
                    type="button"
                    title="Preview"
                    onClick={() => handlePreview(selected)}
                    className="shrink-0 text-slate-500 hover:text-blue-600"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <Button
                    size="sm"
                    className="h-6 px-2 text-xs gap-1 shrink-0"
                    disabled={uploadingType === slot.type}
                    onClick={() => handleUpload(slot.type)}
                  >
                    {uploadingType === slot.type ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Upload className="h-3 w-3" />
                    )}
                    Upload
                  </Button>
                  <button
                    type="button"
                    title="Clear"
                    onClick={() => {
                      setSelectedFiles((prev) => { const n = { ...prev }; delete n[slot.type]; return n; });
                      const input = inputRefs.current[slot.type];
                      if (input) input.value = "";
                    }}
                    className="shrink-0 text-slate-400 hover:text-red-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-2 h-7"
                  onClick={() => inputRefs.current[slot.type]?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose file
                </Button>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}
