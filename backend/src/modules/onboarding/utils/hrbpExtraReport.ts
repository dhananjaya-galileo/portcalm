/**
 * HRBP dashboard reports that Client Service does not have (requirement
 * section 8): rejoining approvals, offer changes after issue, EPF / ETF
 * monthly contribution, EPF claims and expat return air tickets.
 *
 * Rows use the shared stage-report shape, so totals, the by-sub-division
 * table, pagination and Excel / PDF export work exactly like the Client
 * Service reports.
 */

import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

export const HRBP_EXTRA_REPORT_TABS = [
  "rejoins",
  "offer-changes",
  "missing-documents",
  "epf-contributions",
  "epf-claims",
  "air-tickets",
  "general-requests",
] as const;
export type HrbpExtraReportTab = (typeof HRBP_EXTRA_REPORT_TABS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from `from` to `now` (never negative); null when there is no date. */
export function daysSince(from: Date | null | undefined, now: Date): number | null {
  if (!from) return null;
  return Math.max(0, Math.floor((now.getTime() - new Date(from).getTime()) / DAY_MS));
}

// ---- Rejoining employees ----
// OnboardingForm.currentStepOrder uses virtual step offsets for the rejoin /
// rehire chain (see constants/rehireCompliance.constants.ts).
export const REJOIN_STAGES = [
  "PENDING_HRBP",
  "PENDING_PREVIOUS_DIVISION_HEAD",
  "PENDING_REOPEN_APPROVAL",
  "IN_ONBOARDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "REHIRE_RESTRICTED",
] as const;

export const REJOIN_STAGE_LABELS: Record<(typeof REJOIN_STAGES)[number], string> = {
  PENDING_HRBP: "Pending HRBP",
  PENDING_PREVIOUS_DIVISION_HEAD: "Pending Previous Division Head",
  PENDING_REOPEN_APPROVAL: "Pending Re-open Approval",
  IN_ONBOARDING_APPROVAL: "In Onboarding Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  REHIRE_RESTRICTED: "Rehire Restricted",
};

// ---- Offer letter change requested after issue ----
export const OFFER_CHANGE_STAGES = [
  "PENDING",
  "IN_APPROVAL",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "DATE_OF_JOINING",
  "DESIGNATION",
  "SALARY",
  "OTHER",
] as const;

export const OFFER_CHANGE_STAGE_LABELS: Record<(typeof OFFER_CHANGE_STAGES)[number], string> = {
  PENDING: "Pending",
  IN_APPROVAL: "In Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  DATE_OF_JOINING: "Change: Date of Joining",
  DESIGNATION: "Change: Designation",
  SALARY: "Change: Salary",
  OTHER: "Change: Other",
};

// ---- Mandatory documents ----
// Mirrors what the onboarding form enforces (frontend + validateRequiredFiles
// in upload.middleware), plus what a local candidate must upload after
// accepting the offer (candidate Documents page / documentReminder job).
// Expat police clearance is left out: it has its own Police Clearance report.
//
// A requirement is met when ANY of its document codes is on file.
export interface DocumentRequirement {
  key: string;
  label: string;
  codes: string[];
}

const req = (key: string, label: string, ...codes: string[]): DocumentRequirement => ({
  key,
  label,
  codes,
});

const BIRTH_CERT_CODES = [DOCUMENT_TYPES.BIRTH_CERTIFICATE, DOCUMENT_TYPES.BIRTH_CERTIFICATE_DOC];

/** Local main applicant: at onboarding. */
export const LOCAL_ONBOARDING_DOCS = [
  req("PROFILE_PHOTO", "Profile Photo", DOCUMENT_TYPES.PROFILE_PHOTO),
  req("NIC_OR_PASSPORT", "NIC or Passport", DOCUMENT_TYPES.NIC, DOCUMENT_TYPES.PASSPORT),
  req("CV", "CV", DOCUMENT_TYPES.CV),
];

/** Local main applicant: due once the offer is accepted. */
export const LOCAL_POST_ACCEPTANCE_DOCS = [
  req("POLICE_CLEARANCE", "Police Clearance", DOCUMENT_TYPES.POLICE_CLEARANCE),
  req("BIRTH_CERTIFICATE", "Birth Certificate", ...BIRTH_CERT_CODES),
  req("EDUCATION_CERTIFICATE", "Education Certificate", DOCUMENT_TYPES.EDUCATIONAL_CERTIFICATES),
  req("GRAMASEVAKA_REPORT", "Gramasevaka Report", DOCUMENT_TYPES.GRAMASEVAKA_REPORT),
];

/** Expat main applicant: at onboarding. */
export const EXPAT_DOCS = [
  req("PROFILE_PHOTO", "Profile Photo", DOCUMENT_TYPES.PROFILE_PHOTO),
  req("PASSPORT", "Passport", DOCUMENT_TYPES.PASSPORT),
  req("PASSPORT_PAGES", "Passport Pages", DOCUMENT_TYPES.PASSPORT_PAGES),
];

/**
 * Expat dependants. Passport and passport pages are stored against the
 * dependant's visa record; the relationship document (marriage certificate,
 * birth certificate, affidavit) is stored on the main applicant.
 */
export const DEPENDANT_DOCS: Record<
  "SPOUSE" | "CHILDREN" | "DEPENDENT",
  { stage: string; label: string; relationshipDoc: DocumentRequirement }
> = {
  SPOUSE: {
    stage: "SPOUSE_DOCS_MISSING",
    label: "Spouse",
    relationshipDoc: req("MARRIAGE_CERTIFICATE", "Marriage Certificate", DOCUMENT_TYPES.MARRIAGE_CERTIFICATE),
  },
  CHILDREN: {
    stage: "CHILD_DOCS_MISSING",
    label: "Child",
    relationshipDoc: req("BIRTH_CERTIFICATE", "Birth Certificate", ...BIRTH_CERT_CODES),
  },
  DEPENDENT: {
    stage: "DEPENDENT_DOCS_MISSING",
    label: "Dependent",
    relationshipDoc: req("AFFIDAVIT", "Affidavit", DOCUMENT_TYPES.AFFIDAVIT),
  },
};

export const DEPENDANT_PASSPORT_DOCS = [
  req("PASSPORT", "Passport", DOCUMENT_TYPES.PASSPORT),
  req("PASSPORT_PAGES", "Passport Pages", DOCUMENT_TYPES.PASSPORT_PAGES),
];

export const MISSING_DOCUMENT_STAGES = [
  "HAS_MISSING",
  "COMPLETE",
  "PROFILE_PHOTO",
  "NIC_OR_PASSPORT",
  "CV",
  "POLICE_CLEARANCE",
  "BIRTH_CERTIFICATE",
  "EDUCATION_CERTIFICATE",
  "GRAMASEVAKA_REPORT",
  "PASSPORT",
  "PASSPORT_PAGES",
  "SPOUSE_DOCS_MISSING",
  "CHILD_DOCS_MISSING",
  "DEPENDENT_DOCS_MISSING",
] as const;

export const MISSING_DOCUMENT_STAGE_LABELS: Record<(typeof MISSING_DOCUMENT_STAGES)[number], string> = {
  HAS_MISSING: "Has Missing Documents",
  COMPLETE: "All Submitted",
  PROFILE_PHOTO: "Missing: Profile Photo",
  NIC_OR_PASSPORT: "Missing: NIC or Passport",
  CV: "Missing: CV",
  POLICE_CLEARANCE: "Missing: Police Clearance",
  BIRTH_CERTIFICATE: "Missing: Birth Certificate",
  EDUCATION_CERTIFICATE: "Missing: Education Certificate",
  GRAMASEVAKA_REPORT: "Missing: Gramasevaka Report",
  PASSPORT: "Missing: Passport",
  PASSPORT_PAGES: "Missing: Passport Pages",
  SPOUSE_DOCS_MISSING: "Missing: Spouse Documents",
  CHILD_DOCS_MISSING: "Missing: Child Documents",
  DEPENDENT_DOCS_MISSING: "Missing: Dependent Documents",
};

// ---- EPF / ETF monthly contribution (from payroll) ----
export const EPF_CONTRIBUTION_STAGES = [
  "CONTRIBUTED",
  "IN_PROCESS",
  "NO_CONTRIBUTION",
  "NOT_IN_PAYROLL",
  "PAYROLL_NOT_IN_SYSTEM",
] as const;

export const EPF_CONTRIBUTION_STAGE_LABELS: Record<(typeof EPF_CONTRIBUTION_STAGES)[number], string> = {
  CONTRIBUTED: "Contributed (payroll approved / paid)",
  IN_PROCESS: "Payroll in process",
  NO_CONTRIBUTION: "In payroll, zero EPF / ETF",
  NOT_IN_PAYROLL: "Not in this month's payroll",
  PAYROLL_NOT_IN_SYSTEM: "Payroll not in system",
};

// ---- EPF claim (inactive employees, exit checklist) ----
export const EPF_CLAIM_STAGES = ["CLAIM_PENDING", "CLAIM_SUBMITTED", "CLAIMED"] as const;

export const EPF_CLAIM_STAGE_LABELS: Record<(typeof EPF_CLAIM_STAGES)[number], string> = {
  CLAIM_PENDING: "Claim Not Submitted",
  CLAIM_SUBMITTED: "Claim Submitted",
  CLAIMED: "EPF / ETF Claimed",
};

// ---- Expat termination: return air ticket (exit checklist) ----
// The exit checklist only records whether the return ticket was submitted
// (isReturnTicketSubmitted) and the travel date. There is no return-ticket
// copy upload: the AIR-TICKET document type is the HCU / arrival booking
// ticket, so it must not be read as the return ticket.
export const AIR_TICKET_STAGES = [
  "TICKET_PENDING",
  "TICKET_SUBMITTED",
  "PENDING_CHECKLIST",
  "PENDING_GM_SIGN_OFF",
  "READY_FOR_FINALIZE",
  "COMPLETED",
] as const;

export const AIR_TICKET_STAGE_LABELS: Record<(typeof AIR_TICKET_STAGES)[number], string> = {
  TICKET_PENDING: "Ticket Details Pending",
  TICKET_SUBMITTED: "Ticket Details Submitted",
  PENDING_CHECKLIST: "Exit: Pending Checklist",
  PENDING_GM_SIGN_OFF: "Exit: Pending GM Sign-off",
  READY_FOR_FINALIZE: "Exit: Ready to Finalize",
  COMPLETED: "Exit: Completed",
};

// ---- Any other request ----
// Requests not covered by another report: employee profile / contract
// updates, visa transfers, and candidate re-onboarding / profile / contract /
// document-review requests. (Letters and internal transfers are in the
// Other Requests "requests" tab; renewals, re-stamps, LE reapply and offer
// changes have their own reports.)
export const GENERAL_REQUEST_STAGES = [
  "PENDING",
  "IN_APPROVAL",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "PROFILE_UPDATE",
  "VISA_TRANSFER",
  "RE_ONBOARDING",
  "CANDIDATE_UPDATE",
] as const;

export const GENERAL_REQUEST_STAGE_LABELS: Record<(typeof GENERAL_REQUEST_STAGES)[number], string> = {
  PENDING: "Pending",
  IN_APPROVAL: "In Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  PROFILE_UPDATE: "Profile / Contract Update",
  VISA_TRANSFER: "Visa Transfer",
  RE_ONBOARDING: "Re-onboarding",
  CANDIDATE_UPDATE: "Candidate Profile / Document Update",
};

export const HRBP_EXTRA_REPORT_META: Record<
  HrbpExtraReportTab,
  { title: string; dateLabel: string; keys: readonly string[]; labels: Record<string, string> }
> = {
  rejoins: {
    title: "Rejoining Employee Approvals",
    dateLabel: "Last Action",
    keys: REJOIN_STAGES,
    labels: REJOIN_STAGE_LABELS,
  },
  "offer-changes": {
    title: "Offer Changes Requested After Issue",
    dateLabel: "Requested On",
    keys: OFFER_CHANGE_STAGES,
    labels: OFFER_CHANGE_STAGE_LABELS,
  },
  "missing-documents": {
    title: "Mandatory Document Submission",
    dateLabel: "Joining Date",
    keys: MISSING_DOCUMENT_STAGES,
    labels: MISSING_DOCUMENT_STAGE_LABELS,
  },
  "epf-contributions": {
    title: "EPF / ETF Monthly Contribution",
    dateLabel: "Payroll Month",
    keys: EPF_CONTRIBUTION_STAGES,
    labels: EPF_CONTRIBUTION_STAGE_LABELS,
  },
  "epf-claims": {
    title: "EPF / ETF Claims (Inactive Employees)",
    dateLabel: "Last Working Day",
    keys: EPF_CLAIM_STAGES,
    labels: EPF_CLAIM_STAGE_LABELS,
  },
  "general-requests": {
    title: "Other Requests",
    dateLabel: "Requested On",
    keys: GENERAL_REQUEST_STAGES,
    labels: GENERAL_REQUEST_STAGE_LABELS,
  },
  "air-tickets": {
    title: "Expat Termination: Return Air Ticket",
    dateLabel: "Return Travel Date",
    keys: AIR_TICKET_STAGES,
    labels: AIR_TICKET_STAGE_LABELS,
  },
};
