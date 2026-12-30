"use client";

import { useEffect, useRef } from "react";
import { CheckCircle, Loader2, Upload } from "lucide-react";
import type { BulkCandidateParsedRow } from "@/api/onboarding-division/bulkCandidates";
import {
  getBulkRequiredDocuments,
  type BulkRequiredDocument,
} from "@/lib/bulk-onboarding/documentRequirements";
import { getDocumentAccept } from "@/lib/bulk-onboarding/buildCandidateFormData";
import { getEmployeeTypeFromRow } from "@/lib/bulk-onboarding/employmentUtils";

export interface BulkCandidateDocumentsState {
  row: BulkCandidateParsedRow;
  files: Record<string, File>;
  draftDocumentIds: Record<string, string>;
  draftDocumentNames: Record<string, string>;
  policeClearanceWaived: boolean;
}

interface Props {
  candidate: BulkCandidateDocumentsState;
  candidateIndex: number;
  uploadingDocKey: string | null;
  onUpload: (
    index: number,
    backendField: string,
    file: File | null,
    documentType: string,
  ) => void;
  onPoliceWaiverChange: (index: number, waived: boolean) => void;
}

function hasUploadedDocument(
  state: BulkCandidateDocumentsState,
  backendField: string,
) {
  return !!(state.files[backendField] || state.draftDocumentIds[backendField]);
}

function getNicSelection(row: BulkCandidateParsedRow) {
  const sel = row.fields.find((f) => f.key === "nicPassportSelection")?.value;
  return String(sel ?? "nic");
}

function DocumentCard({
  doc,
  candidate,
  candidateIndex,
  uploadingDocKey,
  onUpload,
  onPoliceWaiverChange,
}: {
  doc: BulkRequiredDocument;
  candidate: BulkCandidateDocumentsState;
  candidateIndex: number;
  uploadingDocKey: string | null;
  onUpload: Props["onUpload"];
  onPoliceWaiverChange: Props["onPoliceWaiverChange"];
}) {
  const displayName =
    candidate.files[doc.backendField]?.name ??
    candidate.draftDocumentNames[doc.backendField] ??
    "";
  const hasUploaded = hasUploadedDocument(candidate, doc.backendField);
  const isUploading =
    uploadingDocKey === `${candidateIndex}-${doc.backendField}`;

  return (
    <div
      className={`rounded-lg border p-4 ${
        doc.required
          ? "border-red-200 bg-red-50/30"
          : "border-gray-200 bg-gray-50/50"
      }`}
    >
      <div className="font-medium text-gray-900 flex flex-wrap items-center gap-2">
        {doc.label}
        {doc.required ? (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-red-100 text-red-700">
            Required *
          </span>
        ) : (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-gray-100 text-gray-500">
            Optional
          </span>
        )}
      </div>
      <p className="text-xs text-gray-500 mt-1">{doc.description}</p>

      <div className="mt-3">
        {hasUploaded ? (
          <div className="flex flex-col gap-2 rounded-lg border border-green-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <span
              className="flex min-w-0 items-center gap-1 text-xs font-medium text-green-700"
              title={displayName}
            >
              <CheckCircle size={14} className="shrink-0" />
              <span className="truncate">{displayName}</span>
            </span>
            <button
              type="button"
              onClick={() =>
                void onUpload(candidateIndex, doc.backendField, null, doc.type)
              }
              className="shrink-0 text-xs text-red-600 hover:underline"
            >
              Remove
            </button>
          </div>
        ) : (
          <label
            className={`relative flex w-full max-w-xs cursor-pointer items-center justify-center gap-1 rounded border px-3 py-2 text-xs hover:bg-white ${
              doc.required
                ? "border-red-300 bg-white text-red-700"
                : "border-gray-300 bg-white text-gray-700"
            } ${isUploading ? "pointer-events-none opacity-60" : ""}`}
          >
            {isUploading ? (
              <Loader2 className="animate-spin" size={14} />
            ) : (
              <Upload size={14} />
            )}
            {isUploading
              ? "Saving..."
              : doc.required
                ? "Upload required *"
                : "Upload"}
            <input
              type="file"
              className="hidden"
              accept={getDocumentAccept(doc.type)}
              disabled={isUploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void onUpload(
                    candidateIndex,
                    doc.backendField,
                    file,
                    doc.type,
                  );
                }
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>

      {doc.type === "POLICE_CLEARANCE" && (
        <label className="mt-3 flex items-center gap-2 text-xs text-gray-600">
          <input
            type="checkbox"
            checked={candidate.policeClearanceWaived}
            onChange={(e) =>
              onPoliceWaiverChange(candidateIndex, e.target.checked)
            }
          />
          Waive police clearance requirement (optional)
        </label>
      )}
    </div>
  );
}

export default function BulkCandidateDocumentsPanel({
  candidate,
  candidateIndex,
  uploadingDocKey,
  onUpload,
  onPoliceWaiverChange,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [candidate.row.rowNumber]);

  const allDocs = getBulkRequiredDocuments(
    getEmployeeTypeFromRow(candidate.row),
    getNicSelection(candidate.row),
  );
  const requiredDocs = allDocs.filter((d) => d.required);
  const optionalDocs = allDocs.filter((d) => !d.required);
  const missing = allDocs
    .filter((doc) => {
      if (!doc.required) return false;
      if (
        doc.type === "POLICE_CLEARANCE" &&
        candidate.policeClearanceWaived
      ) {
        return false;
      }
      return !hasUploadedDocument(candidate, doc.backendField);
    })
    .map((doc) => doc.label);

  return (
    <div
      key={candidate.row.rowNumber}
      className="flex min-h-0 w-full min-w-0 flex-col self-start overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:max-h-[calc(100dvh-11rem)]"
    >
      <div className="shrink-0 border-b border-gray-100 p-4 sm:p-6">
        <h2 className="mb-1 text-lg font-semibold text-gray-900 break-words">
          Documents — {String(candidate.row.payload.fullName)}
        </h2>
        <p className="text-sm text-gray-600">
          <span className="font-bold text-red-600">*</span> = mandatory document.
          All required documents must be uploaded before submit.
        </p>
      </div>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
      >
        <div className="space-y-4">
          {missing.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <strong>Required documents missing:</strong> {missing.join(", ")}
            </div>
          )}

          <section>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-red-700">
              Mandatory documents ({requiredDocs.length})
            </h3>
            <div className="space-y-3">
              {requiredDocs.map((doc) => (
                <DocumentCard
                  key={doc.type}
                  doc={doc}
                  candidate={candidate}
                  candidateIndex={candidateIndex}
                  uploadingDocKey={uploadingDocKey}
                  onUpload={onUpload}
                  onPoliceWaiverChange={onPoliceWaiverChange}
                />
              ))}
            </div>
          </section>

          {optionalDocs.length > 0 && (
            <section className="border-t border-dashed border-gray-200 pt-4">
              <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-gray-500">
                Optional documents ({optionalDocs.length})
              </h3>
              <div className="space-y-3">
                {optionalDocs.map((doc) => (
                  <DocumentCard
                    key={doc.type}
                    doc={doc}
                    candidate={candidate}
                    candidateIndex={candidateIndex}
                    uploadingDocKey={uploadingDocKey}
                    onUpload={onUpload}
                    onPoliceWaiverChange={onPoliceWaiverChange}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
