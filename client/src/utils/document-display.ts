const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  "OD": "Other Document",
  "POL-CLEAR": "Police Clearance",
  "PASSPORT": "Passport",
  "PASSPORT-PAGES": "Passport Pages",
  "PASSPORT-SPOUSE": "Spouse Passport",
  "PASSPORT-SPOUSE-PAGES": "Spouse Passport Pages",
  "PASSPORT-CHILD": "Child Passport",
  "PASSPORT-CHILD-PAGES": "Child Passport Pages",
  "PASSPORT-DEP": "Dependent Passport",
  "PASSPORT-DEP-PAGES": "Dependent Passport Pages",
  "POL-CLEAR-SPOUSE": "Spouse Police Clearance",
  "POL-CLEAR-CHILD": "Child Police Clearance",
  "POL-CLEAR-DEP": "Dependent Police Clearance",
  "NIC": "NIC",
  "CV": "CV / Resume",
  "BIO-DATA": "Bio Data Form",
  "MARRIAGE-CERT": "Marriage Certificate",
  "BIRTH-CERT": "Birth Certificate",
  "AFFIDAVIT": "Affidavit",
  "PROFILE-PHOTO": "Profile Photo",
  "OFFER-LOCAL": "Offer Letter (Local)",
  "OFFER-EXPAT": "Police Clearance Request",
  "CONTRACT-GEN": "General Employment Contract",
  "CONTRACT-ACK": "Contract Acknowledgement",
  "EC": "Educational Certificates",
  "GRAMA-REPORT": "Gramasevaka Report",
  "BANK-DETAILS": "Bank Details",
  "ADDRESS-PROOF": "Address Proof",
  "CENTRAL-EMP-SIGN": "Employee Signature",
  "TB-CERT": "TB (Tuberculosis) Certificate",
  "HIV-CERT": "HIV Certificate",
  "SERVICE-LETTER": "Service Letter",
  "TERM": "Termination Letter",
  "TERM-DET": "Termination Letter (Detailed)",
  "BS": "Bank Statement",
  "BP": "Bank Passbook",
};

export function getDocumentTypeLabel(documentType: string): string {
  if (!documentType) return "";
  const normalised = documentType.replace(/_/g, "-").toUpperCase();
  return DOCUMENT_TYPE_LABELS[normalised] ?? documentType;
}

/**
 * Format document type for display using the naming standard:
 * - Candidate doc:  DocumentType_CandidateName
 * - Dependent doc:  DependentRelation_DocumentType_DependentName
 * Falls back to just the type label when no name info is supplied.
 */
export function formatDocumentTypeDisplay(
  documentType: string,
  options?: {
    candidateName?: string;
    fileName?: string;
    dependentName?: string;
    dependentRelation?: string;
  }
): string {
  if (!documentType) return "Document";

  const normalised = documentType.replace(/_/g, "-").toUpperCase();

  if (normalised === "OD") {
    if (options?.fileName) {
      const baseName = options.fileName.includes(".")
        ? options.fileName.split(".").slice(0, -1).join(".")
        : options.fileName;
      return baseName || "Other Document";
    }
    return "Other Document";
  }

  const label = DOCUMENT_TYPE_LABELS[normalised] ?? normalised;

  if (options?.dependentName) {
    const relUpper = (options.dependentRelation ?? "").toUpperCase();
    const REL_KEYWORD: Record<string, string> = {
      CHILDREN: "CHILD",
      DEPENDENT: "DEP",
      SPOUSE: "SPOUSE",
    };
    const relKeyword = REL_KEYWORD[relUpper] ?? relUpper;
    const typeEncodesRelation = relKeyword && normalised.includes(relKeyword);
    if (typeEncodesRelation || !relUpper) {
      return `${label}_${options.dependentName}`;
    }
    return `${relUpper}_${label}_${options.dependentName}`;
  }

  if (options?.candidateName) {
    return `${label}_${options.candidateName}`;
  }

  return label;
}

/**
 * Expat candidates must provide a Police Clearance attested by the Sri Lankan
 * Embassy, so they see "Attested Police Clearance". Local candidates keep the
 * plain label. Document type codes (POL-CLEAR etc.) are unchanged.
 */
export function policeClearanceLabel(isExpat?: boolean): string {
  return isExpat ? "Attested Police Clearance" : "Police Clearance";
}
