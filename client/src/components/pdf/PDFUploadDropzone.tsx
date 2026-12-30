"use client";

import { useState, useRef } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import toast from "react-hot-toast";

const PDFViewer = dynamic(() => import("@/components/pdf/PDFViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center flex-1 bg-white">
      <p className="text-gray-400 animate-pulse text-sm">Loading editor…</p>
    </div>
  ),
});

interface PDFUploadDropzoneProps {
  title?: string;
  onSave?: (blob: Blob) => Promise<void>;
  onSaveDone?: () => void;
  onClose?: () => void;
}

export default function PDFUploadDropzone({
  title = "Upload Cover Letter",
  onSave,
  onSaveDone,
  onClose,
}: PDFUploadDropzoneProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (f: File) => {
    try {
      if (f.size > 5 * 1024 * 1024) {
        toast.error("File is too large. Maximum allowed size is 5 MB.");
        return;
      }
      const buf = await f.slice(0, 4).arrayBuffer();
      const bytes = new Uint8Array(buf);
      const isPdf =
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46;
      if (!isPdf) {
        toast.error("Please upload a valid PDF file.");
        return;
      }
      setFile(f);
    } catch {
      toast.error("Could not read the file. Please try again.");
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) void handleFile(f);
  };

  const handleSave = onSave
    ? async (blob: Blob) => {
        await onSave(blob);
        setFile(null);
        onSaveDone?.();
      }
    : undefined;

  if (typeof document === "undefined") return null;

  // ── Editor overlay (full screen, highest z) ────────────────────────────
  if (file) {
    return createPortal(
      <div className="fixed inset-0 z-9999 bg-white flex flex-col">
        <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-200 bg-white shrink-0">
          <button
            onClick={() => setFile(null)}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>
          <div className="h-4 w-px bg-gray-200" />
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded bg-red-50 flex items-center justify-center shrink-0">
              <svg className="w-3.5 h-3.5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </div>
            <span className="text-sm font-medium text-gray-700 truncate">{file.name}</span>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <PDFViewer file={file} onSave={handleSave} />
        </div>
      </div>,
      document.body,
    );
  }

  // ── Dropzone panel overlay ─────────────────────────────────────────────
  return createPortal(
    <div className="fixed inset-0 z-9998 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          {onClose && (
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="px-6 py-8">
          <div className="flex flex-col items-center text-center mb-7">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 transition-colors ${
                isDragging ? "bg-blue-100" : "bg-blue-50"
              }`}
            >
              <svg
                className={`w-8 h-8 transition-colors ${isDragging ? "text-blue-600" : "text-blue-400"}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
            </div>
            <p className="text-sm text-gray-500">
              Select a PDF to open the editor. You can redact sensitive content
              before it gets uploaded.
            </p>
          </div>

          <div
            className={`border-2 border-dashed rounded-xl px-8 py-10 text-center cursor-pointer transition-all select-none ${
              isDragging
                ? "border-blue-400 bg-blue-50 scale-[1.01]"
                : "border-gray-200 hover:border-blue-300 hover:bg-blue-50/40"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
          >
            {isDragging ? (
              <p className="text-sm font-semibold text-blue-600">Drop it here!</p>
            ) : (
              <>
                <p className="text-sm font-medium text-gray-700">Drop PDF here</p>
                <p className="text-xs text-gray-400 mt-1">
                  or{" "}
                  <span className="text-blue-500 underline underline-offset-2 font-medium">
                    browse files
                  </span>
                </p>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = "";
              }}
            />
          </div>

          <p className="text-xs text-center text-gray-400 mt-4">
            Only PDF files are accepted · Max 5 MB
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
