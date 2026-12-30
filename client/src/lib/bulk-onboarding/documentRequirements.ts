export interface BulkRequiredDocument {
  type: string;
  label: string;
  description: string;
  required: boolean;
  backendField: string;
}

const DOCUMENT_TYPE_TO_FIELD: Record<string, string> = {
  PROFILE_PHOTO: "PROFILE-PHOTO",
  PASSPORT: "PASSPORT",
  PASSPORT_PAGES: "PASSPORT-PAGES",
  BIO_DATA: "BIO-DATA",
  POLICE_CLEARANCE: "POL-CLEAR",
  NIC: "NIC",
  CV: "CV",
  MARRIAGE_CERTIFICATE: "MARRIAGE-CERT",
  PASSPORT_SPOUSE: "PASSPORT-SPOUSE",
  PASSPORT_SPOUSE_PAGES: "PASSPORT-SPOUSE-PAGES",
  POLICE_CLEARANCE_SPOUSE: "POL-CLEAR-SPOUSE",
  BIRTH_CERTIFICATE: "BIRTH-CERT",
  PASSPORT_CHILD: "PASSPORT-CHILD",
  PASSPORT_CHILD_PAGES: "PASSPORT-CHILD-PAGES",
  POLICE_CLEARANCE_CHILD: "POL-CLEAR-CHILD",
  AFFIDAVIT: "AFFIDAVIT",
  PASSPORT_DEPENDENT: "PASSPORT-DEPENDENT",
  PASSPORT_DEPENDENT_PAGES: "PASSPORT-DEPENDENT-PAGES",
  POLICE_CLEARANCE_DEPENDENT: "POL-CLEAR-DEPENDENT",
  OTHER_DOCUMENT: "OD",
};

export function getBulkRequiredDocuments(
  employeeType: string,
  nicPassportSelection?: string,
): BulkRequiredDocument[] {
  const isExpat = employeeType === "Expat" || employeeType === "expat";
  const docs: BulkRequiredDocument[] = [];

  const add = (
    type: string,
    label: string,
    description: string,
    required: boolean,
  ) => {
    docs.push({
      type,
      label,
      description,
      required,
      backendField: DOCUMENT_TYPE_TO_FIELD[type] ?? type,
    });
  };

  if (isExpat) {
    add("PROFILE_PHOTO", "Profile Photo", "Recent passport-sized photograph (JPG/PNG only)", true);
    add("PASSPORT", "Passport Copy", "Valid passport copy with photo page (PDF only)", true);
    add("PASSPORT_PAGES", "Passport Pages", "All pages of passport (PDF only)", true);
    add("POLICE_CLEARANCE", "Attested Police Clearance", "Police clearance certificate (PDF only)", false);
    add("OTHER_DOCUMENT", "Other Document", "Any additional supporting document (PDF only)", false);
  } else {
    const idType = nicPassportSelection === "passport" ? "PASSPORT" : "NIC";
    const idLabel =
      nicPassportSelection === "passport" ? "Passport Copy" : "NIC Copy";
    const idDescription =
      nicPassportSelection === "passport"
        ? "Valid passport copy with photo page (PDF only)"
        : "National Identity Card copy (PDF only)";
    add("PROFILE_PHOTO", "Profile Photo", "Recent passport-sized photograph (JPG/PNG only)", true);
    add(idType, idLabel, idDescription, true);
    add("CV", "CV", "Candidate Information (PDF only)", true);
    add("POLICE_CLEARANCE", "Police Clearance", "Police clearance certificate (PDF only)", false);
    add("OTHER_DOCUMENT", "Other Document", "Any additional supporting document (PDF only)", false);
  }

  return docs;
}

export function areBulkDocumentsComplete(
  docs: BulkRequiredDocument[],
  uploaded: Record<string, File>,
  waivedPoliceClearance = false,
): { complete: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const doc of docs) {
    if (!doc.required) continue;
    if (doc.type === "POLICE_CLEARANCE" && waivedPoliceClearance) continue;
    if (!uploaded[doc.backendField]) {
      missing.push(doc.label);
    }
  }
  return { complete: missing.length === 0, missing };
}

export { DOCUMENT_TYPE_TO_FIELD };
