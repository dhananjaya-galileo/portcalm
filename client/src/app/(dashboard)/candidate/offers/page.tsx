"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  CheckCircle,
  FileText,
  Loader2,
  XCircle,
  User,
  Mail,
  AlertCircle,
  Upload,
} from "lucide-react";
import toast from "react-hot-toast";
import Confetti from "react-confetti";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  getCandidateByEmail,
  getOfferLetterPdf,
  offerApprove,
  offerReject,
} from "@/api/candidates";
import OfferLetterChangeRequestCard from "@/components/modules/candidate/OfferLetterChangeRequestCard";

type OfferStatus = "PENDING" | "ACCEPTED" | "REJECTED";

type Candidate = {
  id: string;
  email: string | null;
  name?: string | null;
  fullName?: string | null;
  isExpat?: boolean;
  divisionErMarkJoined?: boolean;
  offerStatus?: OfferStatus;
  offerRespondedAt?: string | null;
  offerRejectComment?: string | null;
  [key: string]: unknown;
};

export default function CandidateOffersPage() {
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [changeRequestInProgress, setChangeRequestInProgress] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [offerLetterNotFound, setOfferLetterNotFound] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const pdfUrlRef = useRef<string | null>(null);
  const pdfTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadOfferLetter = useCallback(async () => {
    if (!candidate?.id) return;
    setPdfError(null);
    setOfferLetterNotFound(false);
    if (pdfUrlRef.current) {
      URL.revokeObjectURL(pdfUrlRef.current);
      pdfUrlRef.current = null;
    }
    setPdfUrl(null);

    pdfTimeoutRef.current = setTimeout(() => {
      setPdfError((prev) =>
        !prev
          ? "Request timed out. Please check your connection and try again."
          : prev,
      );
      toast.error("Offer letter request timed out.");
    }, 30000);

    try {
      const blob = await getOfferLetterPdf();
      if (pdfTimeoutRef.current) {
        clearTimeout(pdfTimeoutRef.current);
        pdfTimeoutRef.current = null;
      }
      if (!blob || (blob instanceof Blob && blob.size === 0)) {
        setOfferLetterNotFound(true);
        setPdfError(
          "Offer letter has not been generated yet. Please contact HR or check back later.",
        );
        return;
      }
      const url = URL.createObjectURL(blob);
      pdfUrlRef.current = url;
      setPdfUrl(url);
    } catch (err) {
      if (pdfTimeoutRef.current) {
        clearTimeout(pdfTimeoutRef.current);
        pdfTimeoutRef.current = null;
      }
      const status = (err as Error & { status?: number })?.status;
      if (status === 404) {
        setOfferLetterNotFound(true);
        setPdfError(
          "Offer letter has not been generated yet. Please contact HR or check back later.",
        );
        toast.error("Offer letter not found.");
      } else {
        setPdfError(
          "Offer letter could not be loaded. It may not be ready yet. Please try again.",
        );
        toast.error("Could not load offer letter.");
      }
    }
  }, [candidate?.id]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFetchError(null);
    getCandidateByEmail()
      .then((res) => {
        if (cancelled) return;
        const msg = (res as { message?: string })?.message;
        if (res?.success && res?.data) {
          setCandidate(res.data as Candidate);
        } else if (msg?.toLowerCase().includes("access denied")) {
          setFetchError(
            "Access denied. Please log in with a candidate account.",
          );
        } else {
          setFetchError(msg || "No offer found for your account.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchError("Failed to load your details. Please try again.");
          toast.error("Failed to load details.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (candidate?.id) loadOfferLetter();
    return () => {
      if (pdfTimeoutRef.current) {
        clearTimeout(pdfTimeoutRef.current);
        pdfTimeoutRef.current = null;
      }
      if (pdfUrlRef.current) {
        URL.revokeObjectURL(pdfUrlRef.current);
        pdfUrlRef.current = null;
      }
    };
  }, [candidate?.id, loadOfferLetter]);

  const handleApproveSubmit = async () => {
    if (!signatureFile) {
      toast.error("Please upload your signature to accept the offer.");
      return;
    }
    setApproving(true);
    try {
      const res = await offerApprove(signatureFile);
      if (res?.success) {
        setSignDialogOpen(false);
        setSignatureFile(null);
        setShowConfetti(true);
        toast.success("Offer approved successfully.");
        setTimeout(() => setShowConfetti(false), 5000);
        setCandidate((prev) =>
          prev
            ? {
                ...prev,
                offerStatus: "ACCEPTED" as const,
                offerRespondedAt: new Date().toISOString(),
              }
            : null,
        );
        if (pdfUrlRef.current) {
          URL.revokeObjectURL(pdfUrlRef.current);
          pdfUrlRef.current = null;
        }
        setPdfUrl(null);
        setPdfError(null);
        // Re-fetch offer letter (may be generated/updated after acceptance)
        loadOfferLetter();
      } else {
        toast.error(
          (res as { message?: string })?.message || "Failed to approve.",
        );
      }
    } catch {
      toast.error("Failed to approve offer.");
    } finally {
      setApproving(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejectComment.trim()) {
      toast.error("Please provide a reason for rejecting the offer.");
      return;
    }
    setRejecting(true);
    try {
      const res = await offerReject(rejectComment.trim());
      if (res?.success) {
        toast.success("Offer declined.");
        setRejectDialogOpen(false);
        setRejectComment("");
        setCandidate(null);
        if (pdfUrlRef.current) {
          URL.revokeObjectURL(pdfUrlRef.current);
          pdfUrlRef.current = null;
        }
        setPdfUrl(null);
      } else {
        toast.error(
          (res as { message?: string })?.message || "Failed to reject.",
        );
      }
    } catch {
      toast.error("Failed to reject offer.");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 relative">
      {showConfetti && (
        <div className="fixed inset-0 z-[9999] pointer-events-none">
          <Confetti
            width={typeof window !== "undefined" ? window.innerWidth : 800}
            height={typeof window !== "undefined" ? window.innerHeight : 600}
            numberOfPieces={200}
            recycle={false}
            run={showConfetti}
            onConfettiComplete={() => setShowConfetti(false)}
          />
        </div>
      )}
      {/* Header */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                  Offer Letter
                </h1>
                <p className="text-sm text-slate-500">
                  Review and respond to your offer
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 shadow-sm">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading your details…
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Fetching your profile and offer letter
            </p>
          </div>
        )}

        {!loading && fetchError && !candidate && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-6 shadow-sm">
            <div className="flex gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-medium text-amber-900">
                  Unable to load offer
                </p>
                <p className="mt-1 text-sm text-amber-800">{fetchError}</p>
              </div>
            </div>
          </div>
        )}

        {!loading && candidate && (
          <div className="space-y-6">
            {/* Candidate info card */}
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div className="flex items-center gap-2 text-slate-700">
                  <User className="h-4 w-4 text-slate-500" />
                  <span className="font-medium">
                    {candidate.name || candidate.fullName || "—"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <Mail className="h-4 w-4 text-slate-500" />
                  <span className="text-sm">{candidate.email || "—"}</span>
                </div>
              </div>
            </div>

            {/* Offer letter viewer */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-800">
                  {candidate?.name || candidate?.fullName
                    ? `Offer letter for ${candidate.name || candidate.fullName}`
                    : "Your offer letter"}
                </h2>
                <p className="text-xs text-slate-500">
                  Please read the full document before approving or rejecting
                </p>
              </div>
              <div className="relative min-h-[480px] bg-slate-100">
                {pdfError && (
                  <div className="flex flex-col items-center justify-center p-12 text-center">
                    <AlertCircle className="h-12 w-12 text-amber-500" />
                    <p className="mt-3 text-sm font-medium text-slate-700">
                      {pdfError}
                    </p>
                    {offerLetterNotFound ? (
                      <p className="mt-1 text-xs text-slate-500">
                        No approve or reject actions are available until the
                        offer letter is generated.
                      </p>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={loadOfferLetter}
                        className="mt-3"
                      >
                        Try again
                      </Button>
                    )}
                  </div>
                )}
                {!pdfError && !pdfUrl && (
                  <div className="flex flex-col items-center justify-center p-12">
                    <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
                    <p className="mt-3 text-sm text-slate-600">
                      Loading offer letter…
                    </p>
                  </div>
                )}
                {!pdfError && pdfUrl && (
                  <iframe
                    src={`${pdfUrl}#toolbar=1&navpanes=1&scrollbar=1`}
                    title={
                      candidate?.name || candidate?.fullName
                        ? `Offer letter for ${candidate.name || candidate.fullName}`
                        : "Offer letter"
                    }
                    className="h-[70vh] min-h-[520px] w-full border-0"
                  />
                )}
              </div>
            </div>

            {/* Status bar: show decision, action buttons, or error when offer letter not available */}
            <div className="sticky bottom-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:p-5">
              {candidate.offerStatus === "ACCEPTED" ? (
                <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-800">
                  <CheckCircle className="h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-medium">You accepted this offer</p>
                    <p className="text-sm text-emerald-700">
                      {candidate.offerRespondedAt
                        ? `on ${new Date(
                            candidate.offerRespondedAt,
                          ).toLocaleDateString(undefined, {
                            dateStyle: "medium",
                          })}`
                        : "Your response has been recorded."}
                    </p>
                  </div>
                </div>
              ) : candidate.offerStatus === "REJECTED" ? (
                <div className="flex items-center gap-3 rounded-xl bg-red-50 px-4 py-3 text-red-800">
                  <XCircle className="h-5 w-5 shrink-0 text-red-600" />
                  <div>
                    <p className="font-medium">You declined this offer</p>
                    <p className="text-sm text-red-700">
                      {candidate.offerRespondedAt
                        ? `on ${new Date(
                            candidate.offerRespondedAt,
                          ).toLocaleDateString(undefined, {
                            dateStyle: "medium",
                          })}`
                        : "Your response has been recorded."}
                      {candidate.offerRejectComment && (
                        <span className="mt-1 block text-red-600">
                          Reason: {candidate.offerRejectComment}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              ) : pdfError ? (
                <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-amber-800">
                  <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-medium">
                      {offerLetterNotFound
                        ? "Offer letter not generated yet"
                        : "Offer letter unavailable"}
                    </p>
                    <p className="text-sm text-amber-700">
                      {offerLetterNotFound
                        ? "You cannot respond to the offer until the offer letter has been generated. Please contact HR or check back later."
                        : "You cannot approve or reject until the offer letter loads successfully. Please try again or contact support."}
                    </p>
                  </div>
                </div>
              ) : !pdfUrl ? (
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-slate-600">
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-slate-500" />
                  <p className="text-sm font-medium">Loading offer letter</p>
                </div>
              ) : candidate.isExpat ? (
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-slate-600">
                  <FileText className="h-5 w-5 shrink-0 text-slate-500" />
                  <p className="text-sm">For any query please contact to HR.</p>
                </div>
              ) : changeRequestInProgress ? (
                <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-amber-800">
                  <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
                  <p className="text-sm font-medium">
                    Offer response is paused while your offer letter change
                    request is under review.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-600">
                    Ready to respond? Choose to accept or decline the offer
                    below.
                  </p>
                  <div className="flex shrink-0 gap-3">
                    <Button
                      variant="outline"
                      onClick={() => setRejectDialogOpen(true)}
                      disabled={rejecting || approving}
                      className="min-w-[120px] gap-2 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 hover:border-red-300"
                    >
                      <XCircle className="h-4 w-4" />
                      Decline
                    </Button>
                    <Button
                      onClick={() => setSignDialogOpen(true)}
                      disabled={approving || rejecting}
                      className="min-w-[120px] gap-2 bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
                    >
                      {approving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle className="h-4 w-4" />
                      )}
                      Acknowledge
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <OfferLetterChangeRequestCard
              eligible={
                (candidate.offerStatus === "PENDING" ||
                  candidate.offerStatus === "ACCEPTED") &&
                !candidate.isExpat &&
                !candidate.divisionErMarkJoined
              }
              onStatusChange={setChangeRequestInProgress}
            />
          </div>
        )}
      </main>

      {/* Reject dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">Decline offer</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Please share why you&apos;re declining (required). This helps us
            improve.
          </p>
          <div className="space-y-2">
            <Label htmlFor="reject-comment" className="text-slate-700">
              Reason
            </Label>
            <Textarea
              id="reject-comment"
              placeholder="e.g. Accepted another role, salary expectations, relocation…"
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
              rows={4}
              className="resize-none rounded-xl border-slate-200 focus:ring-emerald-500/20"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setRejectDialogOpen(false)}
              disabled={rejecting}
              className="rounded-xl cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus:ring-emerald-400/50 disabled:pointer-events-none disabled:opacity-50"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRejectSubmit}
              disabled={rejecting || !rejectComment.trim()}
              className="gap-2 rounded-xl cursor-pointer bg-red-300 text-red-900 hover:bg-red-400 focus:ring-amber-400/50 disabled:pointer-events-none disabled:opacity-50"
            >
              {rejecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Decline offer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Signature dialog (required to accept the offer) */}
      <Dialog
        open={signDialogOpen}
        onOpenChange={(open) => {
          setSignDialogOpen(open);
          if (!open) setSignatureFile(null);
        }}
      >
        <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              Accept offer letter
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Please upload your signature to confirm acceptance of this offer.
          </p>
          <div className="space-y-2">
            <Label htmlFor="candidate-signature" className="text-slate-700">
              Signature
            </Label>
            <Input
              id="candidate-signature"
              type="file"
              accept="image/png"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                if (!file) {
                  setSignatureFile(null);
                  return;
                }
                if (file.type !== "image/png") {
                  toast.error("Please upload a PNG image file");
                  e.target.value = "";
                  setSignatureFile(null);
                  return;
                }
                if (file.size > 300 * 1024) {
                  toast.error("Signature image must be less than 300 KB");
                  e.target.value = "";
                  setSignatureFile(null);
                  return;
                }
                setSignatureFile(file);
              }}
              className="rounded-xl border-slate-200 cursor-pointer file:cursor-pointer"
            />
            <p className="text-xs text-slate-500">
              Only PNG images are accepted · Max 300 KB
            </p>
            {signatureFile && (
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Upload className="h-3.5 w-3.5" />
                {signatureFile.name}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-3">
            <Button
              variant="outline"
              onClick={() => setSignDialogOpen(false)}
              disabled={approving}
              className="rounded-xl cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus:ring-emerald-400/50 disabled:pointer-events-none disabled:opacity-50"
            >
              Cancel
            </Button>
            <Button
              onClick={handleApproveSubmit}
              disabled={approving || !signatureFile}
              className="gap-2 rounded-xl cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 disabled:pointer-events-none disabled:opacity-50"
            >
              {approving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              Accept offer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
