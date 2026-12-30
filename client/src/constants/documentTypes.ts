// Official letter type codes — mirrors relevant entries from backend/src/config/documentTypes.config.ts
export const OFFICIAL_LETTER_CODE_OPTIONS: { label: string; value: string }[] = [
  { label: "Employment Confirmation", value: "EMP-CONF" },
  { label: "Service Letter", value: "SERVICE-LETTER" },
  { label: "Salary Increment Letter", value: "SAL-INC" },
  { label: "Recommendation Letter", value: "RECOM-LETTER" },
  { label: "Invitation Letter", value: "INVITE-LETTER" },
  { label: "Promotion Letter", value: "PROMO-LETTER" },
  { label: "Designation Revision Letter", value: "DESIG-REV" },
  { label: "Allowance Confirmation", value: "ALLOW-CONF" },
  { label: "Transfer Confirmation", value: "TRANSFER-CONF" },
  { label: "Internal Transfer Letter", value: "INTERNAL_TRANSFER_LETTER" },
  { label: "Cessation of Employment", value: "CESSATION" },
  { label: "Confirm Probation", value: "PROB-CONF" },
  { label: "Confirmation of Allowance Entitlement", value: "ALLOW-CONF-HS" },
  { label: "Confirmation of Probation and Salary Increment", value: "PROB-SAL-INC" },
  { label: "Confirmation of Salary Increment", value: "SAL-INC-CONF" },
  { label: "Discontinuation of Allowance", value: "ALLOW-DISC" },
  { label: "First Warning Letter", value: "WARN-1" },
  { label: "Promotion with Salary Increment", value: "PERF-PROMO" },
  { label: "Suspension Letter", value: "SUSPENSION" },
  { label: "Termination Letter", value: "TERM" },
  { label: "Termination Letter - Detailed", value: "TERM-DET" },
  { label: "Warning Letter Template - Poor Attendance", value: "WARN-ATT" },
  { label: "General Acknowledgement", value: "GEN-ACK" },
];

export const OTHER_DOCUMENT_OPTIONS = {
  common: [
    { label: "Signed Offer Letter / Signed Contract", value: "Signed Offer Letter / Signed Contract" },
    { label: "KYC Document (PP/DL/NIC)", value: "KYC Document (PP/DL/NIC)" },
    { label: "Birth Certificate", value: "Birth Certificate" },
    { label: "Education Certificates (GCE O/L, GCE A/L, and other educational certificates)", value: "Education Certificates (GCE O/L, GCE A/L, and other educational certificates)" },
    { label: "Police Clearance Report", value: "Police Clearance Report" },
    { label: "Residential Address of the Candidate", value: "Residential Address of the Candidate" },
    { label: "Permanent Address of the Candidate", value: "Permanent Address of the Candidate" },
    { label: "Service Letter", value: "Service Letter" },
    { label: "Bank Statement", value: "Bank Statement" },
    { label: "Bank Passbook", value: "Bank Passbook" },
  ],
  local: [
    { label: "Gramasevaka Report", value: "Gramasevaka Report" },
  ],
  expat: [
    { label: "Residence Visa Copy", value: "Residence Visa Copy" },
    { label: "Proof of Sri Lanka residential address", value: "Proof of Sri Lanka residential address" },
    { label: "Health Assessment Report", value: "Health Assessment Report" },
  ],
} as const;
