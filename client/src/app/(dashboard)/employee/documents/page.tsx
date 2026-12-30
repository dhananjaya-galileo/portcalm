"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FolderOpen, FileText, Loader2, Eye, Download } from "lucide-react";
import { getEmployeeDocuments, getEmployeeByEmail } from "@/api/employee";
import { formatDocumentTypeDisplay } from "@/utils/document-display";
import { downloadFileByKey } from "@/utils/download-file";
import { viewFileByKey } from "@/utils/view-file";
import toast from "react-hot-toast";

type Doc = {
  id?: string;
  documentType?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  uploadedAt?: string;
  notes?: string;
  fileKey?: string | null;
  fileUrl?: string | null;
  isApproved?: boolean;
};

// Document types hidden from this list until isApproved is true on the document.
const APPROVAL_GATED_DOC_TYPES = new Set(["CONTRACT-GEN"]);

function formatFileSize(bytes: number | undefined): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function EmployeeDocumentsPage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [employeeName, setEmployeeName] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleView = async (d: Doc) => {
    if (!d.fileKey) return;
    try {
      await viewFileByKey(d.fileKey);
    } catch {
      toast.error("Failed to view document");
    }
  };

  const handleDownload = async (d: Doc) => {
    if (!d.fileKey) return;
    setDownloadingId(d.id ?? d.fileName ?? "");
    try {
      await downloadFileByKey(d.fileKey, d.fileName || "document");
      toast.success("Download started");
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingId(null);
    }
  };

  useEffect(() => {
    setError(null);
    Promise.all([
      getEmployeeDocuments().catch(() => ({ success: false, data: [] })),
      getEmployeeByEmail().catch(() => ({ success: false, data: null })),
    ])
      .then(([docsRes, empRes]) => {
        if (docsRes?.success && docsRes?.data) {
          setDocs(Array.isArray(docsRes.data) ? docsRes.data : []);
        } else {
          setDocs([]);
        }
        if (empRes?.success && empRes?.data?.fullName) {
          setEmployeeName(empRes.data.fullName);
        } else {
          setEmployeeName("");
        }
      })
      .catch(() => {
        setError("Failed to load documents. Please try again.");
        setDocs([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const visibleDocs = docs.filter(
    (d) =>
      !APPROVAL_GATED_DOC_TYPES.has(d.documentType ?? "") ||
      d.isApproved === true,
  );

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">My Documents</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5" />
            Document Center
          </CardTitle>
          <p className="text-sm text-slate-500">
            All your uploaded documents. Documents added during onboarding or by
            HR appear here.
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-3 py-12">
              <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
              <span className="text-sm text-slate-600">Loading documents…</span>
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          ) : visibleDocs.length > 0 ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-500">
                {visibleDocs.length} document(s) on file
              </p>
              <div className="grid gap-3">
                {visibleDocs.map((d) => (
                  <div
                    key={d.id || `${d.fileName}-${d.documentType}`}
                    className="flex items-center gap-4 p-4 rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-600">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 truncate capitalize">
                        {formatDocumentTypeDisplay(d.documentType || "", {
                          candidateName: employeeName,
                          fileName: d.fileName,
                        })}
                      </p>
                      <div className="flex flex-wrap gap-3 mt-1 text-xs text-slate-500">
                        {/* {d.documentType && (
                          <span className="flex items-center gap-1">
                            <FileType className="h-3 w-3" />
                            {d.documentType}
                          </span>
                        )} */}
                        {d.fileSize != null && (
                          <span>{formatFileSize(d.fileSize)}</span>
                        )}
                        {d.uploadedAt && (
                          <span>
                            Uploaded{" "}
                            {new Date(d.uploadedAt).toLocaleDateString(
                              undefined,
                              { dateStyle: "medium" },
                            )}
                          </span>
                        )}
                      </div>
                      {d.notes && (
                        <p className="text-xs text-slate-500 mt-2">{d.notes}</p>
                      )}
                      {d.fileKey && (
                        <div className="flex items-center gap-2 mt-4">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleView(d)}
                          >
                            <Eye className="h-4 w-4 mr-2" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleDownload(d)}
                            disabled={downloadingId === (d.id ?? d.fileName ?? "")}
                          >
                            {downloadingId === (d.id ?? d.fileName ?? "") ? (
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                              <Download className="h-4 w-4 mr-2" />
                            )}
                            Download
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center">
              <FolderOpen className="h-12 w-12 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-600 font-medium">
                No documents on file
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Documents uploaded during onboarding or by HR will appear here.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
