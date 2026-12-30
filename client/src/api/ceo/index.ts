import { fetchData } from "..";

const BASE = "/visa/ceo";
const VISA_BASE = "/visa";

/** Get PCEC batches for CEO (paginated, filterable) */
export const getPcecBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "APPROVED";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `${BASE}/pcec-batches${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Download PCEC batch documents (zip) */
export const downloadPcecBatch = async (
  batchId: string,
  requestNo: string
): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/download`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** Approve PCEC batch with CEO signature (base64) or use profile signature */
export const approvePcecBatch = async (
  pcecBatchId: string,
  signatureBase64?: string | null,
  useProfileSignature?: boolean
) => {
  const params: { signatureBase64?: string; useProfileSignature?: boolean } = {};
  if (signatureBase64) params.signatureBase64 = signatureBase64;
  if (useProfileSignature) params.useProfileSignature = true;
  const res = await fetchData({
    endpoint: `${BASE}/pcec-batches/${pcecBatchId}/approve`,
    method: "POST",
    cache: "no-store",
    params,
  });
  return res;
};

/** Approve multiple PCEC batches with the same CEO signature */
export const bulkApprovePcecBatches = async (
  pcecBatchIds: string[],
  signatureBase64?: string | null,
  useProfileSignature?: boolean
) => {
  const params: {
    pcecBatchIds: string[];
    signatureBase64?: string;
    useProfileSignature?: boolean;
  } = { pcecBatchIds };
  if (signatureBase64) params.signatureBase64 = signatureBase64;
  if (useProfileSignature) params.useProfileSignature = true;
  const res = await fetchData({
    endpoint: `${BASE}/pcec-batches/bulk-approve`,
    method: "POST",
    cache: "no-store",
    params,
  });
  return res;
};

/**
 * Approve PCEC batches in small sequential batches (5 per request), so a large
 * selection doesn't outlive proxy/load-balancer timeouts. Combines the
 * approved/failed lists of every request; `error` is set if a request was rejected
 * outright, in which case later requests were not sent.
 */
export const bulkApprovePcecBatchesInBatches = async (
  pcecBatchIds: string[],
  signatureBase64: string | null | undefined,
  useProfileSignature: boolean | undefined,
  onProgress?: (processed: number, total: number) => void,
  batchSize = 5,
): Promise<{
  approved: string[];
  failed: { batchId: string; message: string }[];
  message?: string;
  error?: string;
}> => {
  const approved: string[] = [];
  const failed: { batchId: string; message: string }[] = [];
  let message: string | undefined;
  const total = pcecBatchIds.length;
  onProgress?.(0, total);

  for (let i = 0; i < total; i += batchSize) {
    const batch = pcecBatchIds.slice(i, i + batchSize);
    let res: {
      data?: { approved?: string[]; failed?: { batchId: string; message: string }[] };
      message?: string;
    };
    try {
      res = await bulkApprovePcecBatches(batch, signatureBase64, useProfileSignature);
    } catch (err) {
      return {
        approved,
        failed,
        message,
        error: err instanceof Error ? err.message : "Failed to approve PCEC batches",
      };
    }
    approved.push(...(res?.data?.approved ?? []));
    failed.push(...(res?.data?.failed ?? []));
    message = res?.message ?? message;
    onProgress?.(Math.min(i + batchSize, total), total);
  }

  return { approved, failed, message };
};

/** Get sidebar stats for CEO (counts of pending items) */
export const getCeoSidebarStats = async () => {
  const res = await fetchData({
    endpoint: `${BASE}/sidebar-stats`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};
