// app/(dashboard)/executive/candidate-details/[id]/components/ActionButtons.tsx
import React, { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertTriangle,
  ThumbsUp,
  CheckCircle2,
  ShieldAlert,
  Info,
  Send,
  X,
  Clock,
  FileUp,
  Upload,
  FileSignature,
  Loader2,
} from "lucide-react";
import { Candidate } from "./types";
import {
  approveCandidateWithSignature,
  approveContractWithSignature,
} from "../../../../api/executives/index";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "../../../../api/user-documents";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth/auth.store";
import { useOfferLetterStore } from "@/store/executive/offerLetterStore";
import { Role } from "@/constants/roles";
import { canShowOnboardingProceedActions } from "@/utils/onboarding-workflow";

interface ActionButtonsProps {
  candidate: Candidate;
  onSuccess: (message: string) => void;
  onRefresh: () => void;
  /** When false, hide Approve button (e.g. when viewing from Total, not Pending). Default: true. */
  showApprove?: boolean;
}

export function ActionButtons({
  candidate,
  onSuccess,
  onRefresh,
  showApprove = true,
}: ActionButtonsProps) {
  const role = useAuthStore((s) => s.auth?.user?.role);
  const currentStepRole = candidate.currentStep?.role;
  // For GENERAL_HR_MANAGER, act as GM only when the candidate is actually at the GM step.
  // When at the SM_HR step, treat them as a Senior Manager so the "OK to Proceed" button appears.
  const isGM =
    role === Role.GM ||
    (role === Role.GENERAL_HR_MANAGER && currentStepRole === "GM");
  const isSeniorManager = role === Role.SENIOR_MANAGER_HR;
  const offerLetterFetched = useOfferLetterStore(
    (s) => s.offerLetters[candidate.id],
  );

  const [openApproveModal, setOpenApproveModal] = useState(false);
  const [comment, setComment] = useState("");
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [openCorrectionModal, setOpenCorrectionModal] = useState(false);
  const [correctionComment, setCorrectionComment] = useState("");
  const [correctionLoading, setCorrectionLoading] = useState(false);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch profile signature when Senior Manager opens approval modal
  useEffect(() => {
    if (!openApproveModal || isGM) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(
        async (res: {
          success?: boolean;
          data?: UserDocument[];
          documents?: UserDocument[];
        }) => {
          const list = Array.isArray(res?.data)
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
  }, [openApproveModal, isGM]);

  // GM: approve only in Contract Letter tab (no floating button). Sr Mgr: show floating Approve until Sr Mgr has approved.
  // Approve only shown when showApprove is true (e.g. when navigating from Pending section, not Total).
  const srManagerHasApproved = candidate.timeline?.some(
    (t) => t.role === "SENIOR_MANAGER_HR" && t.action === "APPROVED",
  );
  // Only show Approve button when offer letter has been fetched and displayed (blob URL in store).
  // Do NOT use hasOfferLetterGenerated alone – that shows the button while the offer letter is still loading.
  const offerLetterAvailable = !!offerLetterFetched;
  const isGeneralHRAtSMStep =
    role === Role.GENERAL_HR_MANAGER && currentStepRole === "SENIOR_MANAGER_HR";
  // Show Approve button:
  // - Regular roles (not GM, not SM_HR) when SM_HR hasn't approved yet and offer letter is ready
  // - GENERAL_HR_MANAGER when candidate is currently at the SM_HR step
  const showApproveButton =
    showApprove &&
    canShowOnboardingProceedActions(candidate.status) &&
    !isGM &&
    !isSeniorManager &&
    !srManagerHasApproved &&
    (isGeneralHRAtSMStep || candidate.isExpat || offerLetterAvailable);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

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
  };

  const handleRemoveFile = () => {
    setSignatureFile(null);
    setFileName("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleApprove = async () => {
    try {
      if (isGM && !signatureFile) {
        toast.error("Please upload your signature file");
        return;
      }

      setApproveLoading(true);

      const res = isGM
        ? await approveContractWithSignature(
          candidate.id,
          signatureFile!,
          comment,
        )
        : await approveCandidateWithSignature(
          candidate.id,
          comment,
          signatureFile ?? undefined,
        );

      if (res?.data?.success === true) {
        setOpenApproveModal(false);
        setComment("");
        setSignatureFile(null);
        setFileName("");

        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        toast.success(
          res?.data?.message ||
          (isGM
            ? "Contract approved successfully!"
            : "Candidate approved successfully!"),
        );
        onSuccess(
          isGM
            ? "Contract approved successfully!"
            : "Candidate approved successfully!",
        );
        onRefresh();
      } else {
        toast.error(res?.data?.message || "Approval failed");
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ??
        err?.data?.message ??
        err?.message ??
        "Something went wrong";
      toast.error(msg);
    } finally {
      setApproveLoading(false);
    }
  };

  // const handleRequestCorrection = async () => {
  //   try {
  //     setCorrectionLoading(true);
  //     // TODO: Implement actual API call for correction request
  //     // await requestCorrection(candidate.id, correctionComment);

  //     console.log('Requesting correction:', candidate.id, correctionComment);
  //     setOpenCorrectionModal(false);
  //     setCorrectionComment("");
  //     onSuccess("Correction request submitted successfully!");
  //   } catch (err: any) {
  //     alert(err?.message || "Something went wrong");
  //   } finally {
  //     setCorrectionLoading(false);
  //   }
  // };

  if (!canShowOnboardingProceedActions(candidate.status)) {
    return null;
  }

  return (
    <div className="fixed bottom-0  right-0 z-40">
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* Request Correction */}
            {/* <Sheet open={openCorrectionModal} onOpenChange={setOpenCorrectionModal}>
              <Button
                variant="outline"
                onClick={() => setOpenCorrectionModal(true)}
                className="gap-2 border-amber-200 text-amber-700 hover:bg-amber-50 hover:text-amber-800 bg-white"
              >
                <AlertTriangle className="h-4 w-4" />
                Request Correction
              </Button>
              <SheetContent side="right" className="sm:max-w-md bg-white">
                <SheetHeader className="mb-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-to-br from-amber-50 to-amber-100">
                      <AlertTriangle className="h-6 w-6 text-amber-600" />
                    </div>
                    <div>
                      <SheetTitle className="text-xl font-bold text-gray-900">
                        Request Correction
                      </SheetTitle>
                      <SheetDescription className="text-gray-600">
                        Specify what needs to be corrected for this application
                      </SheetDescription>
                    </div>
                  </div>
                </SheetHeader>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="correction" className="text-gray-700">
                      Correction Details <span className="text-gray-400">(Optional)</span>
                    </Label>
                    <Textarea
                      id="correction"
                      placeholder="Describe what information needs to be corrected, updated, or clarified..."
                      value={correctionComment}
                      onChange={(e) => setCorrectionComment(e.target.value)}
                      className="min-h-[160px] resize-none bg-white"
                    />
                    <p className="text-xs text-gray-500">
                      This will be sent to the relevant team for review and action.
                    </p>
                  </div>

                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <Info className="h-5 w-5 text-amber-600 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-amber-800">
                          What happens next?
                        </p>
                        <ul className="text-xs text-amber-700 mt-2 space-y-1 list-disc pl-5">
                          <li>The candidate will be notified to make corrections</li>
                          <li>Application will be moved back to previous stage</li>
                          <li>You'll be notified when corrections are submitted</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-6 border-t">
                  <Button
                    variant="outline"
                    onClick={() => setOpenCorrectionModal(false)}
                    disabled={correctionLoading}
                    className="flex-1 bg-white"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleRequestCorrection}
                    disabled={correctionLoading}
                    className="flex-1 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white"
                  >
                    {correctionLoading ? (
                      <>
                        <Clock className="h-4 w-4 mr-2 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-2" />
                        Send Request
                      </>
                    )}
                  </Button>
                </div>
              </SheetContent>
            </Sheet> */}

            {/* GM: Approve Contract (GM API). Sr Mgr / others: Approve Candidate (Sr Mgr API). */}
            {showApproveButton && (
              <Dialog
                open={openApproveModal}
                onOpenChange={setOpenApproveModal}
              >
                <Button
                  onClick={() => setOpenApproveModal(true)}
                  className="gap-2 bg-gradient-to-r text-white from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 shadow-md"
                >
                  <ThumbsUp className="h-4 w-4" />
                  {isGM ? "Approve Contract" : "OK to Proceed"}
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
                        {isGM ? "Approve Contract" : "OK to Proceed"}
                      </DialogTitle>
                      <DialogDescription className="text-center text-gray-600">
                        {isGM
                          ? `Confirm contract approval for ${candidate.fullName}`
                          : `Confirm approval for ${candidate.fullName}`}
                      </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-6 py-4 px-6 overflow-y-auto flex-1 min-h-0">
                      {/* Signature Upload Section - GM requires upload; Sr Mgr uses profile sign by default */}
                      <div className="space-y-3">
                        <Label
                          htmlFor="signature"
                          className="text-gray-700 flex items-center gap-2"
                        >
                          <FileSignature className="h-4 w-4" />
                          Upload Signature
                          {isGM ? (
                            <span className="text-red-500">*</span>
                          ) : null}
                        </Label>

                        {!isGM && (
                          <>
                            {profileSignLoading ? (
                              <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                                <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                                <span className="text-sm text-gray-600">
                                  Fetching your signature from Profile…
                                </span>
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
                                  <p className="text-sm font-medium text-green-800">
                                    Signature from Profile
                                  </p>
                                  <p className="text-xs text-green-600">
                                    This will be used on the offer letter
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                Upload your signature in the Profile section
                                first. It will be used automatically for
                                approvals.
                              </p>
                            )}
                            {profileSignUrl && (
                              <p className="text-xs text-gray-500">
                                To use a different signature, upload below.
                              </p>
                            )}
                          </>
                        )}

                        {!fileName ? (
                          <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-green-500 transition-colors">
                            <input
                              type="file"
                              id="signature"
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
                              {isGM
                                ? "Choose Signature File"
                                : "Override with different signature (optional)"}
                            </Button>
                            <p className="text-xs text-gray-500 mt-3">
                              Supported formats: PNG only (Max 300KB)
                            </p>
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

                      {/* Comment Section */}
                      <div className="space-y-3">
                        <Label htmlFor="comment" className="text-gray-700">
                          Add a remark{" "}
                          <span className="text-gray-400">(Optional)</span>
                        </Label>
                        <Textarea
                          id="comment"
                          placeholder="Add your comments, feedback, or notes about this approval..."
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          className="min-h-[120px] resize-none bg-white border-gray-300"
                        />
                        <p className="text-xs text-gray-500">
                          This remark will be visible in the approval timeline.
                        </p>
                      </div>

                      {/* Information Box */}
                      <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
                        <div className="flex items-start gap-3">
                          <ShieldAlert className="h-5 w-5 text-blue-600 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-800">
                              Approval Confirmation
                            </p>
                            <p className="text-xs text-blue-700 mt-1">
                              {isGM
                                ? "By approving, you confirm the contract has been reviewed. Your signature will be attached to the approval."
                                : "By approving, you confirm that all candidate information has been reviewed and meets the requirements. Your signature will be attached to the approval document."}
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
                          setComment("");
                          setSignatureFile(null);
                          setFileName("");
                          if (fileInputRef.current) {
                            fileInputRef.current.value = "";
                          }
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
                          (isGM && !signatureFile) ||
                          (!isGM &&
                            !profileSignLoading &&
                            !profileSignUrl &&
                            !signatureFile)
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
