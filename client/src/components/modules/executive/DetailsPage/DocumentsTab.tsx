// app/(dashboard)/executive/candidate-details/[id]/components/DocumentsTab.tsx
"use client";

import { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  FileText,
  Eye,
  Download,
  FileQuestion,
  Loader2,
  RefreshCw,
  Upload,
  Check,
  AlertCircle,
} from 'lucide-react';
import { format } from 'date-fns';
import { formatDocumentTypeDisplay, getDocumentTypeLabel } from '@/utils/document-display';
import { getReplaceFileRule } from '@/utils/document-file-rules';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import toast from 'react-hot-toast';
import { Document } from './types';
import { replaceCandidateDocumentAsSuperAdmin } from '@/api/super-admin';

const PDFUploadDropzone = dynamic(
  () => import('@/components/pdf/PDFUploadDropzone'),
  { ssr: false },
);

const MAX_REPLACE_FILE_SIZE = 5 * 1024 * 1024; // 5MB

function isCoverLetterDocument(documentType?: string) {
  return (documentType ?? '').replace(/_/g, '-').toUpperCase() === 'LE-COVER-LETTER';
}

interface DocumentsTabProps {
  documents: Document[];
  candidateName?: string;
  candidateId?: string;
  /** Super Admin only: lets the user re-upload a file for an existing document. */
  allowDocumentReplace?: boolean;
  onDocumentReplaced?: () => void;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchFileBlob(endpoint: string): Promise<Blob> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch file: ${response.statusText}`);
  }
  return response.blob();
}

export function DocumentsTab({
  documents = [],
  candidateName,
  candidateId,
  allowDocumentReplace = false,
  onDocumentReplaced,
}: DocumentsTabProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [replaceDialogDoc, setReplaceDialogDoc] = useState<Document | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceError, setReplaceError] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [pdfDropzoneDoc, setPdfDropzoneDoc] = useState<Document | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const handleReplaceClick = (doc: Document) => {
    if (isCoverLetterDocument(doc.documentType)) {
      setPdfDropzoneDoc(doc);
      return;
    }
    setReplaceDialogDoc(doc);
    setReplaceFile(null);
    setReplaceError(null);
  };

  const handlePdfDropzoneSave = async (blob: Blob) => {
    if (!pdfDropzoneDoc || !candidateId) return;
    const baseName = (pdfDropzoneDoc.fileName || 'le-cover-letter').replace(/\.pdf$/i, '');
    const file = new File([blob], `${baseName}.pdf`, { type: 'application/pdf' });
    const formData = new FormData();
    formData.append('file', file);
    try {
      const result = await replaceCandidateDocumentAsSuperAdmin(
        candidateId,
        pdfDropzoneDoc.id,
        formData,
      );
      if (result.status < 200 || result.status >= 300) {
        throw new Error(result.data?.message || 'Failed to replace document');
      }
      toast.success('Document replaced successfully');
      onDocumentReplaced?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to replace document');
      throw err;
    }
  };

  const handleReplaceDialogOpenChange = (open: boolean) => {
    if (open || replacing) return;
    setReplaceDialogDoc(null);
    setReplaceFile(null);
    setReplaceError(null);
    if (replaceInputRef.current) replaceInputRef.current.value = "";
  };

  const handleReplaceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const rule = getReplaceFileRule(replaceDialogDoc?.documentType);
    if (!rule.mimeTypes.includes(file.type)) {
      setReplaceError(rule.typeError);
      setReplaceFile(null);
      return;
    }
    if (file.size > MAX_REPLACE_FILE_SIZE) {
      setReplaceError("File size must be 5MB or less");
      setReplaceFile(null);
      return;
    }

    setReplaceError(null);
    setReplaceFile(file);
  };

  const handleViewReplaceFile = () => {
    if (!replaceFile) return;
    const url = URL.createObjectURL(replaceFile);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleReplaceConfirm = async () => {
    if (!replaceFile || !replaceDialogDoc || !candidateId) return;

    setReplacing(true);
    try {
      const formData = new FormData();
      formData.append("file", replaceFile);
      const result = await replaceCandidateDocumentAsSuperAdmin(
        candidateId,
        replaceDialogDoc.id,
        formData,
      );
      if (result.status < 200 || result.status >= 300) {
        throw new Error(result.data?.message || "Failed to replace document");
      }
      toast.success("Document replaced successfully");
      onDocumentReplaced?.();
      setReplaceDialogDoc(null);
      setReplaceFile(null);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to replace document. Please try again.";
      setReplaceError(message);
      toast.error(message);
    } finally {
      setReplacing(false);
    }
  };

  const handleView = async (doc: Document) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setViewingId(doc.id);
    try {
      if (doc.fileKey) {
        const blob = await fetchFileBlob(
          `/file/view?key=${encodeURIComponent(doc.fileKey)}`
        );
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } else {
        window.open(doc.fileUrl, "_blank");
      }
    } catch {
      toast.error("Failed to view document");
    } finally {
      setViewingId(null);
    }
  };

  const handleDownload = async (doc: Document) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setDownloadingId(doc.id);
    try {
      let blob: Blob;
      let filename = doc.fileName || "document";

      if (doc.fileKey) {
        blob = await fetchFileBlob(
          `/file/download?key=${encodeURIComponent(doc.fileKey)}`
        );
      } else {
        const response = await fetch(doc.fileUrl!);
        if (!response.ok) throw new Error("Download failed");
        blob = await response.blob();
      }

      // A replaced profile photo can keep an old ".pdf" name: use the real image type.
      const imageExt = blob.type === "image/png" ? ".png" : blob.type === "image/jpeg" ? ".jpg" : "";
      if (imageExt && !/\.(png|jpe?g)$/i.test(filename)) {
        filename = `${filename.replace(/\.pdf$/i, "")}${imageExt}`;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Download started");
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingId(null);
    }
  };

  if (!documents || documents.length === 0) {
    return (
      <div className="text-center py-12 bg-white rounded-lg border">
        <div className="mx-auto w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
          <FileQuestion className="h-8 w-8 text-gray-400" />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Documents Uploaded
        </h3>
        <p className="text-gray-500">
          This candidate hasn't uploaded any documents yet.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {documents.map((doc) => (
        <Card key={doc.id} className="hover:shadow-md transition-shadow bg-white">
          <CardContent className="p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row items-start gap-4">
              <div className="p-3 rounded-lg bg-gradient-to-br from-blue-50 to-blue-100 shrink-0">
                <FileText className="h-6 w-6 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0 w-full">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <h4 className="font-semibold text-gray-900 truncate cursor-default">
                      {formatDocumentTypeDisplay(doc.documentType ?? "", {
                        candidateName,
                        fileName: doc.fileName,
                      })}
                    </h4>
                  </TooltipTrigger>
                  <TooltipContent>
                    {formatDocumentTypeDisplay(doc.documentType ?? "", {
                      candidateName,
                      fileName: doc.fileName,
                    })}
                  </TooltipContent>
                </Tooltip>
                <p className="text-sm text-gray-500 truncate mt-1">
                  {doc.fileName?.toUpperCase() === (doc.documentType ?? "").toUpperCase()
                    ? getDocumentTypeLabel(doc.documentType ?? "")
                    : doc.fileName}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  {format(new Date(doc.uploadedAt), 'PP')} • {(doc.fileSize / 1024).toFixed(1)} KB
                </p>
                <div className="flex items-center justify-end gap-1 mt-4">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    title="View document"
                    onClick={() => handleView(doc)}
                    disabled={viewingId === doc.id}
                  >
                    {viewingId === doc.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    onClick={() => handleDownload(doc)}
                    disabled={downloadingId === doc.id}
                    title="Download document"
                  >
                    {downloadingId === doc.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                  </Button>
                  {allowDocumentReplace && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                      title="Replace document"
                      onClick={() => handleReplaceClick(doc)}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}

      {allowDocumentReplace && (
        <Dialog
          open={!!replaceDialogDoc}
          onOpenChange={handleReplaceDialogOpenChange}
        >
          <DialogContent className="sm:max-w-md bg-white">
            <DialogHeader>
              <DialogTitle>Replace Document</DialogTitle>
              <DialogDescription>
                Upload a new file to replace this document. {getReplaceFileRule(replaceDialogDoc?.documentType).hint}, max 5MB.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              {replaceDialogDoc && (
                <div className="rounded-lg bg-blue-50 p-3">
                  <p className="text-sm font-medium text-blue-700">Replacing:</p>
                  <p className="truncate text-sm text-blue-600">
                    {formatDocumentTypeDisplay(replaceDialogDoc.documentType ?? "", {
                      candidateName,
                      fileName: replaceDialogDoc.fileName,
                    })}
                  </p>
                </div>
              )}

              <div
                className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition ${
                  replaceFile
                    ? "border-green-500 bg-green-50"
                    : "border-gray-300 hover:border-blue-500"
                }`}
                onClick={() => replaceInputRef.current?.click()}
              >
                <input
                  ref={replaceInputRef}
                  type="file"
                  className="hidden"
                  accept={getReplaceFileRule(replaceDialogDoc?.documentType).accept}
                  onChange={handleReplaceFileChange}
                />
                {replaceFile ? (
                  <div className="space-y-2">
                    <Check className="mx-auto h-8 w-8 text-green-600" />
                    <p className="max-w-full truncate font-medium text-gray-900">
                      {replaceFile.name}
                    </p>
                    <p className="text-sm text-gray-500">
                      {(replaceFile.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="mx-auto h-8 w-8 text-gray-400" />
                    <p className="font-medium text-gray-900">
                      Click to select a new file
                    </p>
                    <p className="text-sm text-gray-500">{getReplaceFileRule(replaceDialogDoc?.documentType).hint} (max 5MB)</p>
                  </div>
                )}
              </div>

              {replaceError && (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-red-600">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <p className="text-sm">{replaceError}</p>
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              {replaceFile && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleViewReplaceFile}
                  disabled={replacing}
                  className="mr-auto gap-2"
                >
                  <Eye className="h-4 w-4" />
                  View
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => handleReplaceDialogOpenChange(false)}
                disabled={replacing}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleReplaceConfirm}
                disabled={!replaceFile || replacing}
                className="gap-2"
              >
                {replacing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Replacing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Replace
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {allowDocumentReplace && pdfDropzoneDoc && (
        <PDFUploadDropzone
          title={`Replace ${formatDocumentTypeDisplay(pdfDropzoneDoc.documentType ?? '', {
            candidateName,
            fileName: pdfDropzoneDoc.fileName,
          })}`}
          onSave={handlePdfDropzoneSave}
          onSaveDone={() => setPdfDropzoneDoc(null)}
          onClose={() => setPdfDropzoneDoc(null)}
        />
      )}
    </div>
  );
}
