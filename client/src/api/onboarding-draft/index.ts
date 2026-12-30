import { fetchData, submitFormData } from "..";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

export type OnboardingDraftDocument = {
  id: string;
  fieldName: string;
  documentType: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  relationWithCandidate?: string;
  memberName?: string;
  uploadedAt: string;
};

export type OnboardingDraft = {
  id: string;
  formData: Record<string, unknown>;
  currentStep: string;
  completedSteps: string[];
  partiallyFilledSteps: string[];
  uiState: Record<string, unknown> | null;
  lastSavedAt: string;
  createdAt: string;
  expiresAt: string;
  documents: OnboardingDraftDocument[];
};

export type UpsertOnboardingDraftPayload = {
  formData: Record<string, unknown>;
  currentStep: string;
  completedSteps: string[];
  partiallyFilledSteps: string[];
  uiState?: Record<string, unknown> | null;
};

export const DOCUMENT_TYPE_TO_FIELD: Record<string, string> = {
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
  PASSPORT_DEPENDENT: "PASSPORT-DEP",
  PASSPORT_DEPENDENT_PAGES: "PASSPORT-DEP-PAGES",
  POLICE_CLEARANCE_DEPENDENT: "POL-CLEAR-DEP",
  OTHER_DOCUMENT: "OD",
  SERVICE_LETTER: "SERVICE-LETTER",
  BANK_STATEMENT: "BS",
  BANK_PASSBOOK: "BP",
};

export function fieldNameToDocumentType(fieldName: string): string {
  const entry = Object.entries(DOCUMENT_TYPE_TO_FIELD).find(
    ([, value]) => value === fieldName,
  );
  return entry?.[0] ?? fieldName;
}

export const getCurrentOnboardingDraft = async () => {
  return fetchData({
    endpoint: "/onboarding/division/drafts/current",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: OnboardingDraft | null }>;
};

export const upsertOnboardingDraft = async (
  payload: UpsertOnboardingDraftPayload,
) => {
  return fetchData({
    endpoint: "/onboarding/division/drafts",
    method: "PUT",
    cache: "no-store",
    params: payload,
  }) as Promise<{ success: boolean; data: OnboardingDraft; message?: string }>;
};

export const discardOnboardingDraft = async () => {
  return fetchData({
    endpoint: "/onboarding/division/drafts",
    method: "DELETE",
    cache: "no-store",
  });
};

export const uploadOnboardingDraftDocument = async (
  file: File,
  metadata: {
    fieldName: string;
    documentType: string;
    relationWithCandidate?: string;
    memberName?: string;
  },
) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("fieldName", metadata.fieldName);
  formData.append("documentType", metadata.documentType);
  if (metadata.relationWithCandidate) {
    formData.append("relationWithCandidate", metadata.relationWithCandidate);
  }
  if (metadata.memberName) {
    formData.append("memberName", metadata.memberName);
  }

  const res = await submitFormData({
    endpoint: "/onboarding/division/drafts/documents",
    formData,
  });

  const body = (res?.data ?? {}) as Record<string, unknown>;
  const status = res?.status ?? 0;

  if (status >= 400) {
    return {
      success: false,
      data: undefined,
      message:
        typeof body.message === "string" ? body.message : "Upload failed",
    };
  }

  const nested =
    body.data && typeof body.data === "object"
      ? (body.data as { draftId?: string; document?: OnboardingDraftDocument })
      : null;

  if (body.success && nested?.document) {
    return {
      success: true,
      data: nested as { draftId: string; document: OnboardingDraftDocument },
      message: typeof body.message === "string" ? body.message : undefined,
    };
  }

  if (nested?.document) {
    return {
      success: true,
      data: nested as { draftId: string; document: OnboardingDraftDocument },
    };
  }

  return {
    success: false,
    data: undefined,
    message:
      typeof body.message === "string"
        ? body.message
        : "Failed to save document to draft",
  };
};

export const deleteOnboardingDraftDocument = async (documentId: string) => {
  return fetchData({
    endpoint: `/onboarding/division/drafts/documents/${documentId}`,
    method: "DELETE",
    cache: "no-store",
  });
};

export const getOnboardingDraftDocumentPreviewUrl = async (
  documentId: string,
) => {
  const response = await fetch(
    `${BASE_URL}/onboarding/division/drafts/documents/${documentId}/preview`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error("Failed to load draft document preview");
  }

  const body = await response.json();
  return body.data as { url: string; document: OnboardingDraftDocument };
};

export const downloadOnboardingDraftDocument = async (
  documentId: string,
  fileName: string,
): Promise<File> => {
  const response = await fetch(
    `${BASE_URL}/onboarding/division/drafts/documents/${documentId}/download`,
    {
      method: "GET",
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error(
      `Could not load "${fileName}" from draft. Remove it and upload again.`,
    );
  }

  const blob = await response.blob();
  return new File([blob], fileName, {
    type: blob.type || "application/octet-stream",
  });
};
