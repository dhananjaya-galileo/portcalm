export function buildBulkCandidateFormData(
  payload: Record<string, unknown>,
  files: Record<string, File>,
  options?: { draftId?: string | null; bulkRowNumber?: number },
): FormData {
  const formData = new FormData();
  const cleaned = { ...payload };

  delete (cleaned as Record<string, unknown>).employeeType;
  delete (cleaned as Record<string, unknown>).departmentName;
  delete (cleaned as Record<string, unknown>).designationTitle;

  if (options?.draftId) {
    cleaned.draftId = options.draftId;
  }
  if (options?.bulkRowNumber != null) {
    cleaned.bulkRowNumber = options.bulkRowNumber;
  }

  // Bulk flow does not collect education — omit invalid legacy placeholders
  if (Array.isArray(cleaned.educations)) {
    const validEducations = cleaned.educations.filter(
      (entry): entry is Record<string, unknown> =>
        !!entry &&
        typeof entry === "object" &&
        typeof (entry as { educationType?: unknown }).educationType ===
          "string" &&
        typeof (entry as { institution?: unknown }).institution === "string" &&
        typeof (entry as { yearFrom?: unknown }).yearFrom === "string",
    );
    if (validEducations.length > 0) {
      cleaned.educations = validEducations;
    } else {
      delete cleaned.educations;
    }
  } else {
    delete cleaned.educations;
  }

  formData.append("data", JSON.stringify(cleaned));
  for (const [field, file] of Object.entries(files)) {
    formData.append(field, file);
  }

  return formData;
}

export function getDocumentAccept(docType: string): string {
  if (docType === "PROFILE_PHOTO" || docType === "PROFILE-PHOTO") {
    return "image/jpeg,image/jpg,image/png";
  }
  return "application/pdf";
}
