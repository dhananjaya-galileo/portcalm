"use client";

import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import DocumentViewerPane from "./DocumentViewerPane";
import DocumentDataCrossReference from "./DocumentDataCrossReference";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  FileText,
  ChevronDown,
  ChevronUp,
  Columns2,
} from "lucide-react";
import { formatDocumentTypeDisplay } from "@/utils/document-display";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";

interface Document {
  id?: string;
  documentType?: string;
  fileName?: string;
  fileUrl?: string;
  fileKey?: string;
  uploadedAt?: string;
  createdAt?: string;
}

interface DocumentVerificationSideTabProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: Document[];
  candidateData: Record<string, unknown>;
  candidateName?: string;
  selectedDocumentId?: string | null;
  onSelectedDocumentChange?: (id: string | null) => void;
}

export default function DocumentVerificationSideTab({
  open,
  onOpenChange,
  documents,
  candidateData,
  candidateName,
  selectedDocumentId,
  onSelectedDocumentChange,
}: DocumentVerificationSideTabProps) {
  const [showMobileDocList, setShowMobileDocList] = useState(false);

  const selectedDoc = documents.find(
    (d) => d.id != null && d.id !== "" && d.id === selectedDocumentId
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-7xl flex flex-col p-0 bg-white"
      >
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-gray-100 bg-white">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <FileText className="h-4 w-4" />
            </div>
            <SheetTitle className="text-lg font-semibold">Document Verification</SheetTitle>
          </div>
          <SheetDescription className="text-sm text-gray-500 mt-1">
            Review each document side-by-side against the candidate&apos;s submitted data
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 flex overflow-hidden">
          {/* Document List Sidebar – desktop */}
          <div className="hidden md:flex w-72 lg:w-80 shrink-0 border-r border-gray-200 flex-col bg-gray-50 min-h-0">
            <div className="p-3 border-b border-gray-200 shrink-0">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Documents ({documents.length})
              </p>
            </div>
            <ScrollArea className="flex-1 min-h-0">
              <div className="p-2 space-y-1">
                {documents.length === 0 && (
                  <p className="text-sm text-gray-500 px-2 py-4 text-center">
                    No documents uploaded.
                  </p>
                )}
                {documents.map((doc, index) => {
                  const isSelected =
                    (doc.id ?? "") === (selectedDocumentId ?? "");
                  return (
                    <button
                      key={doc.id ?? `doclist-${index}`}
                      onClick={() => onSelectedDocumentChange?.(doc.id ?? null)}
                      className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all ${
                        isSelected
                          ? "border-blue-500 bg-blue-50/70 shadow-sm ring-1 ring-blue-500/10"
                          : "border-transparent hover:border-gray-200 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`p-1.5 rounded-lg shrink-0 ${
                            isSelected ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-400"
                          }`}
                        >
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-medium leading-snug line-clamp-2 ${
                              isSelected
                                ? "text-blue-900"
                                : "text-gray-900"
                            }`}
                          >
                            {formatDocumentTypeDisplay(
                              doc.documentType || "",
                              { candidateName }
                            )}
                          </p>
                          <p className="text-xs text-gray-400 truncate mt-0.5">
                            {doc.fileName || doc.documentType || "Document"}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </div>

          {/* Mobile document list toggle */}
          <div className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
            <button
              onClick={() => setShowMobileDocList(!showMobileDocList)}
              className="bg-gray-900 text-white shadow-lg gap-2 px-4 py-2.5 rounded-full flex items-center text-sm font-medium"
            >
              <Columns2 className="h-4 w-4" />
              {showMobileDocList ? "Hide" : "Select"} Document
              {showMobileDocList ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Mobile document list */}
          {showMobileDocList && (
            <div className="md:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setShowMobileDocList(false)}>
              <div
                className="absolute bottom-20 left-4 right-4 bg-white rounded-xl shadow-2xl border border-gray-200 max-h-80 overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <ScrollArea className="h-full">
                  <div className="p-3 space-y-1">
                    {documents.map((doc, index) => {
                      const isSelected =
                        (doc.id ?? "") === (selectedDocumentId ?? "");
                      return (
                        <button
                          key={doc.id ?? `docmobile-${index}`}
                          onClick={() => {
                            onSelectedDocumentChange?.(doc.id ?? null);
                            setShowMobileDocList(false);
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                            isSelected
                              ? "border-blue-500 bg-blue-50"
                              : "border-gray-200 bg-white"
                          }`}
                        >
                          <p className="text-sm font-medium text-gray-900">
                            {formatDocumentTypeDisplay(
                              doc.documentType || "",
                              { candidateName }
                            )}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            {doc.fileName || doc.documentType}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>
            </div>
          )}

          {/* Main Content: Dual-Screen */}
          <div className="flex-1 flex flex-col min-w-0">
            {!selectedDoc ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <FileText className="h-12 w-12 text-gray-400 mb-3" />
                <p className="text-gray-600 font-medium">Select a document to verify</p>
                <p className="text-sm text-gray-500 mt-1">
                  Choose a document from the sidebar to begin verification
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col md:flex-row gap-4 p-4 min-h-0">
                {/* Left: Document Viewer */}
                <div className="flex-1 min-w-0 min-h-0 border border-gray-200 rounded-lg overflow-hidden bg-white flex flex-col">
                  <DocumentViewerPane
                    documentType={selectedDoc.documentType}
                    fileName={selectedDoc.fileName}
                    fileUrl={selectedDoc.fileUrl}
                    fileKey={selectedDoc.fileKey}
                  />
                </div>

                {/* Right: Cross-Reference */}
                <div className="w-full md:w-80 lg:w-96 shrink-0 border border-gray-200 rounded-lg overflow-hidden bg-white flex flex-col min-h-0">
                  <DocumentDataCrossReference
                    key={selectedDoc.id}
                    data={candidateData as OnboardingCandidateData}
                    documentType={selectedDoc.documentType}
                    documentId={selectedDoc.id}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
