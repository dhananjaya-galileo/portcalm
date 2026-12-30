"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Loader2,
  FileText,
  Download,
  Eye,
  Printer,
  RefreshCw,
  CheckCircle,
  CheckCircle2,
  Clock,
  FileSignature,
  Upload,
  FileUp,
  X,
  ShieldAlert,
  ThumbsUp,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  getContractLetterPdf,
  approveContractWithSignature,
} from "@/api/executives";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import toast from "react-hot-toast";

interface GetContractLetterProps {
  candidateId: string;
  employeeId: string;
  fullName?: string;
  gmHasApproved?: boolean;
  showApprove?: boolean;
  onSuccess?: (message: string) => void;
  onRefresh?: () => void;
}

export default function GetContractLetter({
  candidateId,
  employeeId,
  fullName = "",
  gmHasApproved = false,
  showApprove = true,
  onSuccess,
  onRefresh,
}: GetContractLetterProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contractNotFound, setContractNotFound] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const [openApproveModal, setOpenApproveModal] = useState(false);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [comment, setComment] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch profile signature when GM opens approval modal
  useEffect(() => {
    if (!openApproveModal) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(
        async (res: {
          success?: boolean;
          data?: UserDocument[];
          documents?: UserDocument[];
        }) => {
          const list =
            Array.isArray(res?.data)
              ? res.data
              : Array.isArray(res?.documents)
                ? res.documents
                : [];
          const first = list[0];
          const urlFromList =
            first?.fileUrl ??
            (first as { signedUrl?: string; url?: string })?.signedUrl ??
            (first as { signedUrl?: string; url?: string })?.url;
          if (urlFromList) {
            setProfileSignUrl(urlFromList);
            return;
          }
          if (first?.id) {
            try {
              const url = await getUserDocumentViewUrl(first.id);
              setProfileSignUrl(url);
            } catch {
              setProfileSignUrl(null);
            }
          } else {
            setProfileSignUrl(null);
          }
        },
      )
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [openApproveModal]);

  // Auto-fetch contract when user opens the Contract Letter tab (component mounts).
  React.useEffect(() => {
    if (candidateId) {
      fetchContract(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateId]);

  const fetchContract = async (forceRefresh = false) => {
    if (pdfUrl && !forceRefresh) return;
    setIsLoading(true);
    setError(null);
    setContractNotFound(false);
    try {
      const blob = await getContractLetterPdf(candidateId);
      if (!blob || (blob as Blob).size === 0) {
        setContractNotFound(true);
        return;
      }
      const blobObj = blob as Blob;
      const pdfBlob =
        blobObj.type === "application/pdf"
          ? blobObj
          : new Blob([blobObj], { type: "application/pdf" });
      const url = URL.createObjectURL(pdfBlob);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(url);
    } catch (err) {
      console.error("Error fetching contract letter:", err);
      const msg = err instanceof Error ? err.message : "";
      if (
        msg.includes("not available") ||
        msg.includes("not been generated") ||
        msg.includes("not found") ||
        msg.includes("404") ||
        msg.includes("S3 key") ||
        msg.includes("key cannot be empty") ||
        msg.includes("cannot be empty")
      ) {
        setContractNotFound(true);
      } else {
        setError(msg || "Failed to load contract letter.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const downloadPdf = () => {
    if (!pdfUrl) return;
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = `Contract_Letter_${employeeId}_${new Date().toISOString().split("T")[0]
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== "image/png") {
        toast.error("Signature must be a PNG image");
        e.target.value = "";
        return;
      }
      if (file.size > 300 * 1024) {
        toast.error("Signature image must be less than 300KB");
        e.target.value = "";
        return;
      }
      setSignatureFile(file);
      setFileName(file.name);
    }
  };

  const handleRemoveFile = () => {
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleApprove = async () => {
    if (!profileSignUrl && !signatureFile) {
      toast.error("Please upload your signature in Profile first, or upload a signature file");
      return;
    }
    setApproveLoading(true);
    try {
      const res = await approveContractWithSignature(
        candidateId,
        signatureFile ?? undefined,
        comment,
      );
      if (res?.data?.success === true) {
        setOpenApproveModal(false);
        setComment("");
        setSignatureFile(null);
        setFileName("");
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        toast.success(res?.data?.message || "Contract approved successfully!");
        onSuccess?.("Contract approved successfully!");
        onRefresh?.();
      } else {
        toast.error(res?.data?.message || "Approval failed");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setApproveLoading(false);
    }
  };

  const resetApproveModal = () => {
    setComment("");
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <FileText className="h-5 w-5" />
                Contract Letter
              </CardTitle>
              <CardDescription className="mt-1">
                Fetch and manage contract letter for {employeeId}. Attach your
                signed image and approve.
              </CardDescription>
            </div>
            {pdfUrl && (
              <Badge
                variant="secondary"
                className="gap-1 self-start sm:self-center"
              >
                <CheckCircle className="h-3 w-3" />
                Loaded
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Fetch / View Contract */}
          <div className="bg-gradient-to-r from-gray-50 to-gray-100 border border-gray-200 rounded-lg p-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-gray-700">Contract</p>
                  {isLoading && (
                    <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                  )}
                </div>
                <p className="text-2xl font-bold text-gray-900">
                  {isLoading ? "Loading..." : pdfUrl ? "Ready" : contractNotFound ? "Not Generated" : "Not Loaded"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!pdfUrl && !contractNotFound ? (
                  <Button
                    onClick={() => fetchContract(false)}
                    disabled={isLoading}
                    className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading...
                      </>
                    ) : (
                      <>
                        <FileText className="h-4 w-4" />
                        Fetch Contract Letter
                      </>
                    )}
                  </Button>
                ) : pdfUrl ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => window.open(pdfUrl!, "_blank")}
                      variant="outline"
                      className="gap-2 border-blue-200 hover:bg-blue-50"
                    >
                      <Eye className="h-4 w-4" />
                      View
                    </Button>
                    <Button
                      onClick={downloadPdf}
                      className="gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
                    >
                      <Download className="h-4 w-4" />
                      Download
                    </Button>
                    <Button
                      onClick={printPdf}
                      variant="outline"
                      className="gap-2"
                    >
                      <Printer className="h-4 w-4" />
                      Print
                    </Button>
                    <Button
                      onClick={() => fetchContract(true)}
                      variant="outline"
                      className="gap-2 border-amber-200 text-amber-700 hover:bg-amber-50"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Refresh
                    </Button>
                  </div>
                ) : null}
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
                  onClick={() => fetchContract(true)}
                  className="ml-auto h-8 px-3"
                >
                  Try Again
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4 border-2 border-dashed border-gray-300 rounded-xl">
              <Loader2 className="h-16 w-16 animate-spin text-blue-600" />
              <p className="text-lg font-semibold text-gray-700">
                Loading Contract Letter
              </p>
            </div>
          ) : contractNotFound ? (
            <div className="text-center py-12 space-y-4 border-2 border-dashed border-gray-200 rounded-xl bg-gradient-to-b from-white to-gray-50">
              <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mx-auto">
                <FileSignature className="h-10 w-10 text-gray-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-700">
                  Contract Not Generated Yet
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  The contract letter for this candidate has not been generated yet.
                </p>
              </div>
            </div>
          ) : pdfUrl ? (
            <div className="border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm">
              <div className="p-4 bg-gradient-to-r from-gray-50 to-white border-b">
                <h3 className="font-semibold text-gray-900">
                  Document Preview
                </h3>
                <p className="text-sm text-gray-500 mt-0.5">
                  Scroll or use the buttons above to interact with the document
                </p>
              </div>
              <div className="relative min-h-[400px] bg-gray-100">
                <iframe
                  src={`${pdfUrl}#toolbar=1&navpanes=1&scrollbar=1`}
                  title="Contract Letter"
                  className="w-full min-h-[600px] h-[70vh] border-0"
                  style={{ border: "none" }}
                />
              </div>
            </div>
          ) : (
            <div className="text-center py-12 space-y-6 border-2 border-dashed border-gray-300 rounded-xl bg-gradient-to-b from-white to-gray-50">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center mx-auto">
                <FileText className="h-12 w-12 text-blue-400" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  Fetch Contract Letter
                </h3>
                <p className="text-gray-600 mt-1">
                  Load the contract letter for {employeeId}, then attach your
                  signature and approve below.
                </p>
              </div>
              <Button
                onClick={() => fetchContract(false)}
                size="lg"
                className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md"
              >
                <FileText className="h-5 w-5" />
                Fetch Contract Letter
              </Button>
            </div>
          )}

          {/* Approve – only show when allowed and GM has not yet approved. */}
          {showApprove && !gmHasApproved && (
            <div className="border-t border-gray-200 pt-6 flex justify-end">
              <Dialog
                open={openApproveModal}
                onOpenChange={setOpenApproveModal}
              >
                <Button
                  onClick={() => setOpenApproveModal(true)}
                  disabled={!pdfUrl}
                  title={!pdfUrl ? "Fetch the contract letter before approving" : undefined}
                  className="gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ThumbsUp className="h-4 w-4" />
                  Approve Contract
                </Button>
                <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col bg-white p-0">
                  <div className="relative flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 z-10">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                        <CheckCircle2 className="h-6 w-6 text-green-600" />
                      </div>
                    </div>

                    <DialogHeader className="pt-8 px-6 pb-2 shrink-0">
                      <DialogTitle className="text-center text-2xl font-bold text-gray-900">
                        Approve Contract
                      </DialogTitle>
                      <DialogDescription className="text-center text-gray-600">
                        Confirm approval for {fullName || employeeId}
                      </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-6 py-4 px-6 overflow-y-auto flex-1 min-h-0">
                      <div className="space-y-3">
                        <Label
                          htmlFor="contract-signature"
                          className="text-gray-700 flex items-center gap-2"
                        >
                          <FileSignature className="h-4 w-4" />
                          Upload Signature
                          {!profileSignUrl && !fileName ? <span className="text-red-500">*</span> : null}
                        </Label>
                        {profileSignLoading ? (
                          <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                            <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                            <span className="text-sm text-gray-600">Fetching your signature from Profile…</span>
                          </div>
                        ) : profileSignUrl ? (
                          <div className="flex items-center gap-4 p-4 rounded-lg bg-green-50 border border-green-200">
                            <img
                              src={profileSignUrl}
                              alt="Your signature from Profile"
                              className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-green-200"
                              referrerPolicy="no-referrer"
                            />
                            <div>
                              <p className="text-sm font-medium text-green-800">Signature from Profile</p>
                              <p className="text-xs text-green-600">This will be used on the contract</p>
                            </div>
                          </div>
                        ) : null}
                        {profileSignUrl && (
                          <p className="text-xs text-gray-500">
                            To use a different signature, upload below.
                          </p>
                        )}
                        {!fileName ? (
                          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-green-500 transition-colors">
                            <input
                              type="file"
                              id="contract-signature"
                              ref={fileInputRef}
                              onChange={handleFileChange}
                              accept="image/png"
                              className="hidden"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => fileInputRef.current?.click()}
                              className="gap-2 border-green-200 text-green-700 hover:bg-green-50"
                            >
                              <Upload className="h-4 w-4" />
                              {profileSignUrl ? "Override with different signature (optional)" : "Choose Signature File"}
                            </Button>
                            <p className="text-xs text-gray-500 mt-3">
                              Supported formats: PNG only (Max 300KB)
                            </p>
                            {!profileSignLoading && !profileSignUrl && (
                              <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">
                                Or upload your signature in the Profile section first. It will be used automatically.
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <FileUp className="h-5 w-5 text-green-600" />
                                <div>
                                  <p className="text-sm font-medium text-green-800">
                                    {fileName}
                                  </p>
                                  <p className="text-xs text-green-600">
                                    {signatureFile &&
                                      `${(signatureFile.size / 1024).toFixed(
                                        1,
                                      )} KB`}
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleRemoveFile}
                                className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <Label
                          htmlFor="contract-comment"
                          className="text-gray-700"
                        >
                          Add a remark{" "}
                          <span className="text-gray-400">(Optional)</span>
                        </Label>
                        <Textarea
                          id="contract-comment"
                          placeholder="Add your comments, feedback, or notes about this approval..."
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          className="min-h-[120px] resize-none bg-white border-gray-300"
                        />
                        <p className="text-xs text-gray-500">
                          This remark will be visible in the approval timeline.
                        </p>
                      </div>

                      <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
                        <div className="flex items-start gap-3">
                          <ShieldAlert className="h-5 w-5 text-blue-600 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-800">
                              Approval Confirmation
                            </p>
                            <p className="text-xs text-blue-700 mt-1">
                              By approving, you confirm that the contract has
                              been reviewed and meets the requirements. Your
                              signature will be attached to the approval
                              document.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <DialogFooter className="gap-3 shrink-0 px-6 py-4 border-t border-gray-200 bg-gray-50/50">
                      <Button
                        variant="outline"
                        onClick={() => {
                          setOpenApproveModal(false);
                          resetApproveModal();
                        }}
                        disabled={approveLoading}
                        className="flex-1 bg-white"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Cancel
                      </Button>
                      <Button
                        onClick={handleApprove}
                        disabled={
                          approveLoading ||
                          (profileSignLoading && !signatureFile) ||
                          (!profileSignLoading && !profileSignUrl && !signatureFile)
                        }
                        className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md"
                      >
                        {approveLoading ? (
                          <>
                            <Clock className="h-4 w-4 mr-2 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4 mr-2" />
                            Confirm Approval
                          </>
                        )}
                      </Button>
                    </DialogFooter>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
