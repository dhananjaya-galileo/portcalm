"use client";

import { FileEdit } from "lucide-react";
import type { OfferLetterChangeType } from "@/api/offer-letter-change-requests";

const CHANGE_TYPE_LABELS: Record<OfferLetterChangeType, string> = {
  DATE_OF_JOINING: "Date of Joining change",
  DESIGNATION: "Designation change",
  SALARY: "Salary change",
  CONTRACT_PERIOD: "Contract Period change",
  OTHER: "Other changes",
};

export interface ActiveOfferLetterChangeRequest {
  id: string;
  changeType: OfferLetterChangeType;
  requestedDetails: string;
}

export default function OfferLetterChangeRequestBanner({
  changeRequest,
}: {
  changeRequest: ActiveOfferLetterChangeRequest | null;
}) {
  if (!changeRequest) return null;

  return (
    <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
      <FileEdit className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
      <div className="space-y-0.5 text-sm">
        <p className="font-semibold">
          Offer Letter Change Request:{" "}
          {CHANGE_TYPE_LABELS[changeRequest.changeType] ??
            changeRequest.changeType}
        </p>
        <p className="text-amber-800">{changeRequest.requestedDetails}</p>
        <p className="text-xs text-amber-700">
          Rejecting this request will close the change request and keep the
          original offer letter unchanged.
        </p>
      </div>
    </div>
  );
}

