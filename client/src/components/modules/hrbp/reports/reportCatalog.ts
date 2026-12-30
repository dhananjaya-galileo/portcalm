export type ReportKey =
  | "total"
  | "division"
  | "visa"
  | "divisionVisa"
  | "landing"
  | "divisionLanding"
  | "approved"
  | "divisionApproved"
  | "monthVisa"
  | "landingExpired"
  | "monthLandingExpired"
  | "landingReissued"
  | "divisionLandingReissued"
  | "auditTurnaround"
  | "divisionOfferLetterIssued"
  | "divisionOfferLetterAccepted"
  | "genderWise"
  | "nationalityWise"
  | "ageWise"
  | "resignationWise"
  | "contractIssued"
  | "contractRenewalIssued";

export const REPORT_CARDS: Array<{
  key: ReportKey;
  title: string;
  description: string;
}> = [
  { key: "total", title: "Total Employee Report", description: "All employees in your scope" },
  { key: "division", title: "Division-wise Employee Report", description: "Employees grouped by division" },
  { key: "visa", title: "Total Visa Stamped Report", description: "Visa stamped employees (last 30 days default)" },
  { key: "divisionVisa", title: "Division Wise Visa Stamped Report", description: "Visa stamped by division" },
  { key: "landing", title: "Total Landing Endorsement Issued Report", description: "Issued landing endorsement" },
  { key: "divisionLanding", title: "Division Wise Landing Endorsement Issued Report", description: "Issued landing endorsement by division" },
  { key: "approved", title: "Total Approved Employee List", description: "Approved by visa approver" },
  { key: "divisionApproved", title: "Division Wise Approved Employee List", description: "Approved list by division" },
  { key: "monthVisa", title: "Month Wise Visa Stamped Report", description: "Visa stamped within selected month" },
  { key: "landingExpired", title: "Total Landing Endorsement Expired Report", description: "Expiry: issued date + 30 days" },
  { key: "monthLandingExpired", title: "Month Wise Landing Endorsement Expired Report", description: "Expired within selected month" },
  { key: "landingReissued", title: "Landing Endorsement Re-issued Report", description: "Re-issued endorsement list" },
  { key: "divisionLandingReissued", title: "Division Wise Landing Endorsement Re-issued Report", description: "Re-issued by division" },
  { key: "auditTurnaround", title: "Audit Log Turnaround Time Report", description: "Stage-wise onboarding timeline" },
  { key: "divisionOfferLetterIssued", title: "Offer Letter Issued Report", description: "Offer letters issued within selected date range, with joined status" },
  { key: "divisionOfferLetterAccepted", title: "Division Wise Offer Letter Accepted Report", description: "Offer accepted within selected date range" },
  { key: "genderWise", title: "Gender-wise Report", description: "Employees grouped by gender" },
  { key: "nationalityWise", title: "Nationality-wise Report", description: "Employees grouped by nationality" },
  { key: "ageWise", title: "Age-wise Report", description: "Employee list with computed age" },
  { key: "resignationWise", title: "Resignation-wise Report", description: "Resignation status and dates" },
  { key: "contractIssued", title: "Contract Issued Report", description: "Employment contracts and acknowledgements issued" },
  { key: "contractRenewalIssued", title: "Contract Renewal Issued Report", description: "Approved contract renewals issued" },
];

