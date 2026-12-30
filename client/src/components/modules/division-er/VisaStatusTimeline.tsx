"use client";

import { CheckCircle2, Circle, Clock } from "lucide-react";

export type VisaTimelineStepStatus = "done" | "current" | "pending";

export interface VisaTimelineStep {
  key: string;
  label: string;
  status: VisaTimelineStepStatus;
}

/** Document type constant for the General Employment Contract (matches backend DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT). */
const GENERAL_CONTRACT_DOC_TYPE = "CONTRACT-GEN";

export interface VisaStatusTimelineCandidate {
  pcecBatch?: unknown;
  pcecCoverLetter?: { uploaded?: boolean; isApproved?: boolean } | null;
  leCoverLetter?: { uploaded?: boolean } | null;
  invitationLetter?: { isApproved?: boolean } | null;
  arrivalDateTime?: string | null;
  hcuBooking?: {
    scheduledDate?: string | null;
    scheduledTimeSlots?: string | null;
    confirmedSlot?: string | null;
    bookingDocumentUploaded?: boolean;
    resultStatus?: string | null;
  } | null;
  isHcuCleared?: boolean;
  isPassportHandOvered?: boolean;
  rvBatch?: { status?: string } | null;
  documents?: Array<{ documentType?: string; isApproved?: boolean }>;
  employees?: {
    isPassportCollected?: boolean;
    documents?: Array<{ documentType?: string; isApproved?: boolean }>;
  } | null;
}

export function computeVisaStatusTimeline(
  data: VisaStatusTimelineCandidate,
): VisaTimelineStep[] {
  const generalContractDoc = [
    ...(data.documents ?? []),
    ...(data.employees?.documents ?? []),
  ].find((d) => d.documentType === GENERAL_CONTRACT_DOC_TYPE);
  const contractUploaded = !!generalContractDoc;
  const contractApproved = !!generalContractDoc?.isApproved;

  const stepsDef = [
    {
      key: "pcec-submitted",
      label:
        "Awaiting Port City Economic Commission Response / Submitted to PCEC",
      reached: !!data.pcecBatch,
    },
    {
      key: "le-division-confirm",
      label: "Awaiting Division Confirmation for LE / Entry Visa Process",
      reached: !!data.pcecCoverLetter?.uploaded,
    },
    {
      key: "le-approval",
      label: "Awaiting LE / Entry Visa Approval",
      // Division approving the PCEC cover letter is what completes the
      // previous "Division Confirmation" step; also reached if the LE
      // cover letter is already uploaded (covers older/legacy candidates).
      reached:
        !!data.pcecCoverLetter?.isApproved || !!data.leCoverLetter?.uploaded,
    },
    {
      key: "flight-health-preassessment",
      label:
        "Awaiting Flight Details & Health Check & Pre-Assessment Completion",
      reached: !!data.invitationLetter?.isApproved,
    },
    {
      key: "arrival-date",
      label: "Awaiting Arrival Date Update",
      reached: !!data.arrivalDateTime,
    },
    {
      key: "hcu-scheduling",
      label: "Awaiting Health Check Scheduling",
      reached: !!(
        data.hcuBooking?.scheduledDate && data.hcuBooking?.scheduledTimeSlots
      ),
    },
    {
      key: "hcu-scheduled",
      label: "Health Check Scheduled",
      // A booking document can be uploaded before a slot is actually
      // confirmed (Division ER can upload the ticket first), so only the
      // Visa Team's confirmed slot counts as "scheduled" — not mere upload.
      reached: !!data.hcuBooking?.confirmedSlot,
    },
    {
      key: "hcu-doc-submission",
      label: "Awaiting Health Check Document Submission",
      // Reached once the Visa Team/Team Head has actually submitted the
      // pass/fail health check report (resultStatus set), not merely once
      // the appointment slot was confirmed.
      reached: !!data.hcuBooking?.resultStatus,
    },
    {
      key: "rv-passport-submission",
      label: "Awaiting RV Visa Processing - Passport Submission",
      reached: !!data.isHcuCleared,
    },
    {
      key: "passport-acknowledged",
      label: "Passport Acknowledged",
      reached: !!data.isPassportHandOvered,
    },
    {
      key: "rv-submitted-die",
      label: "Awaiting RV Visa Processing - Submitted to DIE",
      reached: data.rvBatch?.status === "CLOSED",
    },
    {
      key: "passport-ready",
      label: "Passport Ready for Collection",
      reached: !!data.employees?.isPassportCollected,
    },
    {
      key: "contract-signatory",
      // Merged step: label reflects whichever of the two states applies.
      label: contractApproved
        ? "Expatriate Onboarding Completed"
        : "Awaiting Employment Contract Signatory Approval",
      reached: contractUploaded || contractApproved,
    },
  ];

  // The current stage is the first step not yet reached, not simply the
  // last step that happens to be reached — a later flag firing out of
  // order (e.g. a document uploaded without its prerequisite step ever
  // happening) must not make an earlier, still-unreached step show as done.
  let currentIndex = stepsDef.findIndex((s) => !s.reached);
  if (currentIndex === -1) currentIndex = stepsDef.length - 1;

  return stepsDef.map((s, i) => {
    let status: VisaTimelineStepStatus;
    if (i === stepsDef.length - 1 && contractApproved) {
      status = "done";
    } else if (i < currentIndex) {
      status = "done";
    } else if (i === currentIndex) {
      status = "current";
    } else {
      status = "pending";
    }
    return { key: s.key, label: s.label, status };
  });
}

export default function VisaStatusTimeline({
  data,
}: {
  data: VisaStatusTimelineCandidate;
}) {
  const steps = computeVisaStatusTimeline(data);

  return (
    <div>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <div key={step.key} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`h-7 w-7 rounded-full flex items-center justify-center border-2 flex-shrink-0 ${
                  step.status === "done"
                    ? "bg-green-500 border-green-500 text-white"
                    : step.status === "current"
                      ? "bg-blue-50 border-blue-500 text-blue-600"
                      : "bg-gray-50 border-gray-300 text-gray-300"
                }`}
              >
                {step.status === "done" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : step.status === "current" ? (
                  <Clock className="h-3.5 w-3.5" />
                ) : (
                  <Circle className="h-3 w-3" />
                )}
              </div>
              {!isLast && (
                <div
                  className={`w-0.5 flex-1 my-1 ${
                    step.status === "done" ? "bg-green-500" : "bg-gray-200"
                  }`}
                  style={{ minHeight: "1.25rem" }}
                />
              )}
            </div>
            <div className={isLast ? "pb-0" : "pb-5"}>
              <p
                className={`text-sm ${
                  step.status === "done"
                    ? "font-medium text-gray-700"
                    : step.status === "current"
                      ? "font-semibold text-blue-700"
                      : "font-medium text-gray-400"
                }`}
              >
                {step.label}
              </p>
              {step.status === "current" && (
                <span className="text-xs text-blue-500">Current stage</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
