// Which file types the "replace document" dialogs accept for a given document type.
// Profile photos are images; every other document stays PDF only.
export function isProfilePhotoDocument(documentType?: string | null): boolean {
  return (documentType ?? "").replace(/_/g, "-").toUpperCase() === "PROFILE-PHOTO";
}

export function getReplaceFileRule(documentType?: string | null) {
  if (isProfilePhotoDocument(documentType)) {
    return {
      mimeTypes: ["image/jpeg", "image/png"],
      accept: "image/jpeg,image/png,.jpg,.jpeg,.png",
      typeError: "Only JPG or PNG images are allowed",
      hint: "JPG or PNG only",
    };
  }
  return {
    mimeTypes: ["application/pdf"],
    accept: "application/pdf,.pdf",
    typeError: "Only PDF files are allowed",
    hint: "PDF only",
  };
}
