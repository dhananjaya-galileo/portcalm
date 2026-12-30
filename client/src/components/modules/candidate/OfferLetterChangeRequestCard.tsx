"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock3, FileEdit, Loader2, XCircle } from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getMyActiveOfferLetterChangeRequest,
  submitOfferLetterChangeRequest,
  type OfferLetterChangeType,
} from "@/api/offer-letter-change-requests";

const CHANGE_TYPE_LABELS: Record<OfferLetterChangeType, string> = {
  DATE_OF_JOINING: "Date of Joining change",
  DESIGNATION: "Designation change",
  SALARY: "Salary change",
  CONTRACT_PERIOD: "Contract Period change",
  OTHER: "Other changes",
};

const ROLE_LABELS: Record<string, string> = {
  DIVISION_ER: "Division ER",
  DIVISION_HEAD: "Division Head",
  ONBOARDING_REVIEWER: "Onboarding Reviewer",
  ONBOARDING_APPROVER: "Onboarding Approver",
  SENIOR_MANAGER_HR: "Senior Manager HR",
};

type ActiveRequest = {
  inProgress: boolean;
  canRequestChange?: boolean;
  changeType?: OfferLetterChangeType | null;
  requestedDetails?: string | null;
  pendingRole?: string | null;
  lastRejectedRequest?: {
    changeType?: OfferLetterChangeType | null;
    requestedDetails?: string | null;
    rejectionReason?: string | null;
    rejectedAt?: string | null;
  } | null;
};

interface OfferLetterChangeRequestCardProps {
  eligible: boolean; // (offerStatus === "PENDING" || offerStatus === "ACCEPTED") && !isExpat && !divisionErMarkJoined
  onStatusChange?: (inProgress: boolean) => void;
}

export default function OfferLetterChangeRequestCard({
  eligible,
  onStatusChange,
}: OfferLetterChangeRequestCardProps) {
  const [loading, setLoading] = useState(true);
  const [activeRequest, setActiveRequest] = useState<ActiveRequest | null>(null);

  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [changeType, setChangeType] = useState<OfferLetterChangeType | "">("");
  const [requestedDetails, setRequestedDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyActiveOfferLetterChangeRequest();
      const reqData = res?.success ? (res.data as ActiveRequest) : null;
      setActiveRequest(reqData);
      onStatusChange?.(!!reqData?.inProgress);
    } catch {
      setActiveRequest(null);
      onStatusChange?.(false);
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleSubmit = async () => {
    if (!changeType) {
      toast.error("Please select the type of change you need.");
      return;
    }
    if (!requestedDetails.trim()) {
      toast.error("Please provide details of the required change.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitOfferLetterChangeRequest({
        changeType,
        requestedDetails: requestedDetails.trim(),
      });
      if (res?.success) {
        toast.success("Change request submitted for review.");
        setSubmitDialogOpen(false);
        setChangeType("");
        setRequestedDetails("");
        refresh();
      } else {
        toast.error(res?.message || "Failed to submit change request.");
      }
    } catch (err) {
      toast.error(
        (err as Error)?.message || "Failed to submit change request.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return null;

  const inProgress = !!activeRequest?.inProgress;
  const canRequest =
    eligible && (activeRequest?.canRequestChange ?? false);
  const lastRejected = activeRequest?.lastRejectedRequest;

  if (!inProgress && !canRequest) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-3">
        <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
          <FileEdit className="h-5 w-5 text-slate-600" />
          Offer letter change request
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Need a correction to your joining date, designation, salary, or
          other details? Raise a change request here.
        </p>
      </div>
      <div className="p-5">
        {inProgress ? (
          <div className="flex items-start gap-3 rounded-xl bg-slate-50 px-4 py-3 text-slate-700">
            <Clock3 className="h-5 w-5 shrink-0 text-slate-500 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium">
                {activeRequest?.changeType
                  ? CHANGE_TYPE_LABELS[activeRequest.changeType]
                  : "Change request"}{" "}
                in progress
              </p>
              {activeRequest?.requestedDetails && (
                <p className="text-sm text-slate-600">
                  "{activeRequest.requestedDetails}"
                </p>
              )}
              <p className="text-sm text-slate-500">
                Currently with{" "}
                {ROLE_LABELS[activeRequest?.pendingRole ?? ""] ??
                  activeRequest?.pendingRole ??
                  "the review team"}
                . We'll update your offer status once it's resolved.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {lastRejected && (
              <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
                <XCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
                <div className="space-y-0.5 text-sm">
                  <p className="font-medium">
                    Previous{" "}
                    {lastRejected.changeType
                      ? CHANGE_TYPE_LABELS[lastRejected.changeType]
                      : "change"}{" "}
                    request was rejected
                  </p>
                  {lastRejected.rejectionReason && (
                    <p className="text-red-700">
                      Reason: {lastRejected.rejectionReason}
                    </p>
                  )}
                  <p className="text-red-700">
                    Your original offer letter remains unchanged.
                  </p>
                </div>
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <p className="text-sm text-slate-600">
                You can request a change to your joining date, designation,
                salary, contract period, or other offer details.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSubmitDialogOpen(true)}
                className="shrink-0 rounded-xl"
              >
                Change Request
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Submit dialog */}
      <Dialog open={submitDialogOpen} onOpenChange={setSubmitDialogOpen}>
        <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              Request a change to your offer
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-700">Type of change</Label>
              <Select
                value={changeType}
                onValueChange={(v) => setChangeType(v as OfferLetterChangeType)}
              >
                <SelectTrigger className="rounded-xl border-slate-200">
                  <SelectValue placeholder="Select the change you need" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {(Object.keys(CHANGE_TYPE_LABELS) as OfferLetterChangeType[]).map(
                    (type) => (
                      <SelectItem key={type} value={type}>
                        {CHANGE_TYPE_LABELS[type]}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="change-details" className="text-slate-700">
                Details
              </Label>
              <Textarea
                id="change-details"
                placeholder="Describe the change you'd like, e.g. requested new joining date, designation, or salary…"
                value={requestedDetails}
                onChange={(e) => setRequestedDetails(e.target.value)}
                rows={4}
                className="resize-none rounded-xl border-slate-200"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setSubmitDialogOpen(false)}
              disabled={submitting}
              className="rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting || !changeType || !requestedDetails.trim()}
              className="gap-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
