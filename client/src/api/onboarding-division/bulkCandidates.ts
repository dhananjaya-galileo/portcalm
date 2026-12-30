import { fetchData, submitFormData } from "..";

export interface BulkCandidateFieldMeta {
  key: string;
  label: string;
  required: boolean;
  value: string | number | boolean | null;
  missing: boolean;
}

export interface BulkCandidateParsedRow {
  rowNumber: number;
  isValid: boolean;
  errors: string[];
  fields: BulkCandidateFieldMeta[];
  payload: Record<string, unknown>;
}

export interface BulkParseResult {
  rows: BulkCandidateParsedRow[];
  columns: Array<{ key: string; label: string; required: boolean }>;
  summary: { total: number; valid: number; invalid: number };
}

export const downloadBulkCandidateTemplate = async (): Promise<Blob> => {
  return (await fetchData({
    endpoint: "/onboarding/division/bulk-candidates/template",
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;
};

export const parseBulkCandidateExcel = async (
  file: File,
): Promise<{ success: boolean; data: BulkParseResult; message?: string }> => {
  const formData = new FormData();
  formData.append("file", file);
  const res = await submitFormData({
    endpoint: "/onboarding/division/bulk-candidates/parse",
    formData,
    responseType: "json",
  });

  const body = res.data as {
    success?: boolean;
    data?: BulkParseResult;
    message?: string;
  };

  if (!res.status || res.status < 200 || res.status >= 300) {
    throw new Error(body?.message || "Failed to parse Excel file");
  }

  if (!body?.success || !body?.data) {
    throw new Error(body?.message || "Failed to parse Excel file");
  }

  return {
    success: body.success,
    data: body.data,
    message: body.message,
  };
};

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
