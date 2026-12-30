// app/(dashboard)/executive/candidate-details/[id]/components/GetOfferLetter.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  FileText,
  Download,
  Eye,
  Printer,
  RefreshCw,
  CheckCircle,
  Clock,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { getOfferLetterPdf } from "@/api/executives";
import { useOfferLetterStore } from "../../../../store/executive/offerLetterStore";

interface GetOfferLetterProps {
  candidateId: string;
  employeeId: string;
  /** Display only - not required for fetching */
  designation?: string;
  /** When ACCEPTED, offer letter is auto-fetched. When PENDING/REJECTED, only a fetch button is shown. */
  offerStatus?: "PENDING" | "ACCEPTED" | "REJECTED";
  /** When true, offer letter exists on backend – auto-fetch on load/refresh so it displays. */
  hasOfferLetterGenerated?: boolean;
  /** Callback to refresh candidate data (e.g. to update hasOfferLetterGenerated for Approve button). */
  onRefresh?: () => void;
}

export default function GetOfferLetter({
  candidateId,
  employeeId,
  designation: designationProp,
  offerStatus,
  hasOfferLetterGenerated,
  onRefresh,
}: GetOfferLetterProps) {
  // Safely extract a string from designation in case the API returns an object
  const designation =
    typeof designationProp === "object" && designationProp !== null
      ? (designationProp as unknown as { title?: string }).title ?? ""
      : (designationProp ?? "");

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Zustand store
  const { getOfferLetter, setOfferLetter, clearOfferLetter } =
    useOfferLetterStore();

  // Get stored offer letter (keyed by candidateId so we never show another candidate's letter)
  const storedUrl = getOfferLetter(candidateId);
  const [pdfUrl, setPdfUrl] = useState<string | null>(storedUrl);

  const isOfferAccepted = offerStatus === "ACCEPTED";

  // When candidateId changes, show only this candidate's letter (clear if switching to someone with no letter)
  useEffect(() => {
    const urlForCandidate = getOfferLetter(candidateId);
    setPdfUrl(urlForCandidate ?? null);
    setError(null);
  }, [candidateId, getOfferLetter]);

  // Sync from store when storedUrl is set for this candidate
  useEffect(() => {
    if (storedUrl && storedUrl !== pdfUrl) {
      setPdfUrl(storedUrl);
    }
  }, [storedUrl]);

  // Auto-fetch when: (1) offer accepted, or (2) offer letter already generated on backend (e.g. after page refresh)
  // designation is not required for the fetch (API only needs candidateId)
  useEffect(() => {
    const shouldAutoFetch =
      (isOfferAccepted || hasOfferLetterGenerated === true) &&
      candidateId &&
      !pdfUrl &&
      !isLoading;
    if (shouldAutoFetch) {
      generateOfferLetter(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateId, isOfferAccepted, hasOfferLetterGenerated]);

  const generateOfferLetter = async (forceRegenerate = false) => {
    setIsLoading(true);
    setError(null);

    try {
      // If forcing regenerate, clear existing
      if (forceRegenerate && pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
        setPdfUrl(null);
      }

      // If we already have a URL and not forcing regenerate, use it
      if (pdfUrl && !forceRegenerate && storedUrl) {
        setIsLoading(false);
        return;
      }

      const blob = await getOfferLetterPdf(candidateId, designation);
      if (!blob || blob.size === 0) {
        setError(
          "Offer letter is not available yet for this candidate. It may not have been generated."
        );
        return;
      }
      const blobUrl = URL.createObjectURL(blob);

      // Store in Zustand
      setOfferLetter(candidateId, blobUrl);

      // Update local state
      setPdfUrl(blobUrl);

      // Refresh candidate data so Approve button can enable if hasOfferLetterGenerated was false
      onRefresh?.();
    } catch (err) {
      console.error("Error generating offer letter:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load offer letter. It may not have been generated yet for this candidate."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const downloadPdf = () => {
    if (!pdfUrl) return;

    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = `Offer_Letter_${employeeId}_${
      new Date().toISOString().split("T")[0]
    }.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const printPdf = () => {
    if (!pdfUrl) return;

    const printWindow = window.open(pdfUrl);
    if (printWindow) {
      printWindow.onload = () => {
        printWindow.print();
      };
    }
  };

  const clearStoredLetter = () => {
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
    }
    clearOfferLetter(candidateId);
    setPdfUrl(null);
  };

  // Clean up on unmount
  useEffect(() => {
    return () => {
      // Note: Blob URLs are managed by the store
      // The store should handle cleanup when the app is closed
    };
  }, []);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <FileText className="h-5 w-5" />
                Offer Letter
              </CardTitle>
              <CardDescription className="mt-1">
                Generate and manage offer letter for {employeeId}
                {designation ? ` - ${designation}` : ""}
              </CardDescription>
            </div>

            {storedUrl && (
              <Badge
                variant="secondary"
                className="gap-1 self-start sm:self-center"
              >
                <CheckCircle className="h-3 w-3" />
                Stored Locally
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Status Card */}
          <div className="bg-gradient-to-r from-gray-50 to-gray-100 border border-gray-200 rounded-lg p-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-gray-700">Status</p>
                  {isLoading && (
                    <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                  )}
                </div>
                <p className="text-2xl font-bold text-gray-900">
                  {isLoading
                    ? "Generating..."
                    : pdfUrl
                    ? "Ready"
                    : "Not Generated"}
                </p>
                {pdfUrl && (
                  <p className="text-xs text-gray-500">
                    Stored in browser memory. Will persist until browser is
                    closed.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {!pdfUrl ? (
                  <Button
                    onClick={() => generateOfferLetter(false)}
                    disabled={isLoading}
                    className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {isOfferAccepted ? "Generating..." : "Loading..."}
                      </>
                    ) : (
                      <>
                        <FileText className="h-4 w-4" />
                        {isOfferAccepted
                          ? "Generate Offer Letter"
                          : "Fetch Offer Letter"}
                      </>
                    )}
                  </Button>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => window.open(pdfUrl, "_blank")}
                      variant="outline"
                      className="gap-2 border-blue-200 hover:bg-blue-50"
                    >
                      <Eye className="h-4 w-4" />
                      View
                    </Button>

                    <Button
                      onClick={printPdf}
                      variant="outline"
                      className="gap-2 border-gray-300"
                    >
                      <Printer className="h-4 w-4" />
                      Print
                    </Button>
                    <Button
                      onClick={() => generateOfferLetter(true)}
                      variant="outline"
                      className="gap-2 border-amber-200 text-amber-700 hover:bg-amber-50"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Refresh
                    </Button>
                    <Button
                      onClick={downloadPdf}
                      className="gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
                    >
                      <Download className="h-4 w-4" />
                      Download
                    </Button>
                    {/* <Button
                      onClick={clearStoredLetter}
                      variant="outline"
                      className="gap-2 border-red-200 text-red-700 hover:bg-red-50"
                    >
                      Clear
                    </Button> */}
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription className="flex items-center gap-2">
                <span>{error}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => generateOfferLetter(true)}
                  className="ml-auto h-8 px-3"
                >
                  Try Again
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* Main Content */}
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4 border-2 border-dashed border-gray-300 rounded-xl">
              <div className="relative">
                <Loader2 className="h-16 w-16 animate-spin text-blue-600" />
                <FileText className="h-8 w-8 text-blue-400 absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
              </div>
              <div className="text-center">
                <p className="text-lg font-semibold text-gray-700 mb-1">
                  Generating Offer Letter
                </p>
                <p className="text-gray-500 text-sm">
                  This may take a few moments...
                </p>
              </div>
            </div>
          ) : pdfUrl ? (
            <div className="border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm">
              <div className="p-4 bg-gradient-to-r from-gray-50 to-white border-b flex justify-between items-center">
                <div>
                  <h3 className="font-semibold text-gray-900">
                    Document Preview
                  </h3>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Scroll or use the buttons above to interact with the
                    document
                  </p>
                </div>
                <Badge variant="outline" className="gap-1">
                  <Clock className="h-3 w-3" />
                  Generated just now
                </Badge>
              </div>
              <div className="relative min-h-[600px] bg-gray-100">
                <iframe
                  key={pdfUrl}
                  src={pdfUrl}
                  title="Offer Letter"
                  className="w-full min-h-[800px] h-[80vh] border-0"
                  style={{ border: "none" }}
                />
                <div className="absolute bottom-4 right-4">
                  <div className="bg-white/90 backdrop-blur-sm rounded-lg p-2 shadow-lg border">
                    <p className="text-xs text-gray-600">
                      Preview only • Download for full quality
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 space-y-6 border-2 border-dashed border-gray-300 rounded-xl bg-gradient-to-b from-white to-gray-50">
              <div className="relative inline-block">
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center">
                  <FileText className="h-12 w-12 text-blue-400" />
                </div>
              </div>

              <div className="space-y-2 max-w-md mx-auto">
                <h3 className="text-xl font-bold text-gray-900">
                  {isOfferAccepted
                    ? "Generate Offer Letter"
                    : "Fetch Offer Letter"}
                </h3>
                <p className="text-gray-600">
                  {isOfferAccepted
                    ? `Create a professional offer letter for ${employeeId}. Once generated, it will be stored in your browser for quick access.`
                    : "Candidate has not accepted the offer yet. You can still fetch the offer letter if it has been generated."}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button
                  onClick={() => generateOfferLetter(false)}
                  size="lg"
                  className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <FileText className="h-5 w-5" />
                      {isOfferAccepted
                        ? "Generate Offer Letter"
                        : "Fetch Offer Letter"}
                    </>
                  )}
                </Button>
              </div>

              <div className="pt-6 border-t border-gray-200">
                <p className="text-xs text-gray-500">
                  <span className="font-medium">Note:</span>{" "}
                  {isOfferAccepted
                    ? "Generated offer letters are stored locally and will be available until you close your browser."
                    : "Offer letter is only auto-loaded after the candidate has accepted the offer."}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
