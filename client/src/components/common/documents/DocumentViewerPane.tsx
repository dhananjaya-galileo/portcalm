"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, FileText, AlertCircle, ExternalLink, Eye } from "lucide-react";

interface DocumentViewerPaneProps {
  documentType?: string;
  fileName?: string;
  fileUrl?: string;
  fileKey?: string;
  fileSize?: number;
  className?: string;
}

const isPdf = (name?: string) => {
  const lower = (name || "").toLowerCase();
  return lower.endsWith(".pdf");
};

function formatFileSize(bytes?: number): string {
  if (!bytes && bytes !== 0) return "";
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export default function DocumentViewerPane({
  documentType,
  fileName,
  fileKey,
  fileUrl,
  fileSize,
  className,
}: DocumentViewerPaneProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobType, setBlobType] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setBlobUrl(null);
      setBlobType(null);
      setError(null);
      setLoading(false);

      const src = fileKey
        ? `/file/view?key=${encodeURIComponent(fileKey)}`
        : fileUrl;

      if (!src) {
        setError("No file source available");
        return;
      }

      if (fileKey) {
        setLoading(true);
        try {
          const baseUrl =
            typeof window !== "undefined"
              ? process.env.NEXT_PUBLIC_API_URL
              : "";
          const response = await fetch(`${baseUrl}${src}`, {
            credentials: "include",
          });
          if (!response.ok) {
            throw new Error(`Failed to load document (HTTP ${response.status})`);
          }
          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          if (!cancelled) {
            if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
            blobUrlRef.current = url;
            setBlobUrl(url);
            setBlobType(blob.type || null);
            setLoading(false);
          }
        } catch (err) {
          if (!cancelled) {
            setError(
              err instanceof Error ? err.message : "Failed to load document"
            );
            setLoading(false);
          }
        }
        return;
      }

      if (fileUrl) {
        setBlobUrl(fileUrl);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, [fileUrl, fileKey, fileName, documentType]);

  // When we fetched the bytes ourselves, trust the actual MIME type.
  // Fall back to the filename heuristic only for the fileUrl path
  // where we never inspect the response body.
  const showPdf = blobType ? blobType === "application/pdf" : isPdf(fileName) && !!blobUrl;

  return (
    <div className={`flex flex-col h-full ${className ?? ""}`}>
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-200 bg-white shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-gray-100 text-gray-500 shrink-0">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">
              {fileName || "Document"}
            </p>
            <p className="text-xs text-gray-400 truncate">
              {documentType || "Unknown type"}
              {fileSize != null && ` · ${formatFileSize(fileSize)}`}
            </p>
          </div>
        </div>
        {blobUrl && (
          <a
            href={blobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 px-2.5 py-1.5 rounded-lg hover:bg-blue-50 transition-colors shrink-0"
          >
            <Eye className="h-3.5 w-3.5" />
            Open original
          </a>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 bg-gray-50 relative">
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="p-3 rounded-full bg-red-50 mb-3">
              <AlertCircle className="h-6 w-6 text-red-500" />
            </div>
            <p className="text-sm text-red-600 font-medium">{error}</p>
          </div>
        )}

        {!error && !fileUrl && !fileKey && (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="p-3 rounded-full bg-gray-100 mb-3">
              <FileText className="h-6 w-6 text-gray-400" />
            </div>
            <p className="text-sm text-gray-600 font-medium">No file source available</p>
            <p className="text-xs text-gray-400 mt-1">This document does not have a viewable file</p>
          </div>
        )}

        {!error && loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-gray-400 mb-3" />
            <p className="text-sm text-gray-500">Loading document…</p>
          </div>
        )}

        {!error && !loading && showPdf && blobUrl && (
          <iframe
            src={blobUrl}
            className="h-full w-full border-0 bg-white"
            title={fileName || "Document"}
          />
        )}

        {!error && !loading && !showPdf && blobUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={blobUrl}
            alt={fileName || "Document"}
            className="absolute inset-0 h-full w-full object-contain p-4"
          />
        )}

        {!error && !loading && !showPdf && !blobUrl && fileUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={fileUrl}
            alt={fileName || "Document"}
            className="absolute inset-0 h-full w-full object-contain p-4"
          />
        )}

        {!error && !loading && !showPdf && !blobUrl && !fileUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="p-3 rounded-full bg-gray-100 mb-3">
              <FileText className="h-6 w-6 text-gray-400" />
            </div>
            <p className="text-sm text-gray-600 font-medium">Preview not available</p>
            <p className="text-xs text-gray-400 mt-1">This file type cannot be previewed inline</p>
            <a
              href={blobUrl || fileUrl || "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700 mt-4 px-3 py-2 rounded-lg hover:bg-blue-50 transition-colors"
            >
              <ExternalLink className="h-4 w-4" />
              Open in new tab
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
