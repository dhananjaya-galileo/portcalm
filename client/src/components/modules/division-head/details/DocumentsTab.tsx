"use client";

import { useState, useMemo } from "react";
import { FileText, FileQuestion, Eye, Download, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDocumentTypeDisplay, getDocumentTypeLabel } from "@/utils/document-display";
import { downloadFileByKey } from "@/utils/download-file";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import toast from "react-hot-toast";

interface DocumentsTabProps {
  documents: any[];
  candidateName?: string;
  visaImmigration?: any[];
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

// Document types hidden from this list until isApproved is true on the document.
const APPROVAL_GATED_DOC_TYPES = new Set(["CONTRACT-GEN"]);

export default function DocumentsTab({
  documents = [],
  candidateName,
  visaImmigration = [],
}: DocumentsTabProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const visibleDocuments = documents.filter(
    (doc: any) =>
      !APPROVAL_GATED_DOC_TYPES.has(doc.documentType) || doc.isApproved === true,
  );

  const depMap = useMemo(() => {
    const map = new Map<string, { dependentName: string; dependentRelation: string }>();
    for (const vi of visaImmigration) {
      if (vi.id && vi.relationWithCandidate && vi.relationWithCandidate !== "SELF") {
        map.set(vi.id, {
          dependentRelation: String(vi.relationWithCandidate).toUpperCase(),
          dependentName: vi.passportFullName ?? "",
        });
      }
    }
    return map;
  }, [visaImmigration]);

  const fetchFileBlob = async (endpoint: string): Promise<Blob> => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: "GET",
      credentials: "include",
    });
    if (!response.ok) throw new Error(`Failed to fetch file: ${response.statusText}`);
    return response.blob();
  };

  const handleView = async (doc: { id?: string; fileKey?: string; fileUrl?: string }) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setViewingId(doc.id ?? "");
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

  const handleDownload = async (
    doc: { id?: string; fileKey?: string; fileUrl?: string },
    downloadName: string,
  ) => {
    if (!doc.fileKey && !doc.fileUrl) return;
    setDownloadingId(doc.id ?? "");
    try {
      if (doc.fileKey) {
        await downloadFileByKey(doc.fileKey, downloadName);
      } else {
        const response = await fetch(doc.fileUrl!);
        if (!response.ok) throw new Error("Download failed");
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = downloadName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      toast.success("Download started");
    } catch {
      toast.error("Failed to download document");
    } finally {
      setDownloadingId(null);
    }
  };

  if (visibleDocuments.length === 0) {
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
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {visibleDocuments.map((doc: any) => {
        const depInfo = doc.visaImmigrationId ? depMap.get(doc.visaImmigrationId) : undefined;
        const displayName = formatDocumentTypeDisplay(
          doc.documentType || "",
          depInfo
            ? { ...depInfo, fileName: doc.fileName }
            : { candidateName, fileName: doc.fileName },
        );
        return (
        <Card
          key={doc.id}
          className="hover:shadow-md transition-shadow bg-white"
        >
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-lg bg-gradient-to-br from-blue-50 to-blue-100 shrink-0">
                <FileText className="h-6 w-6 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <h4 className="font-semibold text-gray-900 truncate cursor-default">
                      {displayName}
                    </h4>
                  </TooltipTrigger>
                  <TooltipContent>{displayName}</TooltipContent>
                </Tooltip>
                <p className="text-sm text-gray-500 truncate mt-1">
                  {getDocumentTypeLabel(doc.documentType || "")}
                </p>
                {(doc.fileKey || doc.fileUrl) && (
                  <div className="flex items-center gap-2 mt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-gray-300 cursor-pointer"
                      title="View document"
                      onClick={() => handleView(doc)}
                      disabled={viewingId === (doc.id ?? "")}
                    >
                      {viewingId === (doc.id ?? "") ? (
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      ) : (
                        <Eye className="h-4 w-4 mr-1.5" />
                      )}
                      View
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleDownload(doc, displayName)}
                      disabled={downloadingId === (doc.id ?? "")}
                      title="Download document"
                    >
                      {downloadingId === (doc.id ?? "") ? (
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4 mr-1.5" />
                      )}
                      Download
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
        );
      })}
    </div>
  );
}
