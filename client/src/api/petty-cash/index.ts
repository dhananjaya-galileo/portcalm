import { fetchData } from "..";

export type PettyCashRecord = {
  id: string;
  pettyCashRefNo: string;
  workOrderType: string;
  amountLkr: number | string;
  amountUsd?: number | string | null;
  appliedFxRate?: number | string | null;
  fxRate?: {
    id: string;
    date: string;
    rate: number | string;
    fromCurrency: string;
    toCurrency: string;
    uploadedAt: string;
  } | null;
  status: string;
  createdAt: string;
  issuedBy?: string | null;
  issuedAt?: string | null;
  receivedBy?: string | null;
  settledAt?: string | null;
  varianceAmount?: number | string | null;
  receipts?: unknown[];
  ledgerEntries?: unknown[];
  approvals?: {
    level: number;
    role: string;
    status: string;
    approvedBy?: string | null;
    approvedAt?: string | null;
    rejectedBy?: string | null;
    rejectedAt?: string | null;
    remarks?: string | null;
  }[];
  approvalTransactions?: {
    id: string;
    level: number;
    role: string;
    action: "APPROVED" | "REJECTED";
    actedBy: string;
    actedAt: string;
    remarks?: string | null;
    actedByUser?: { name: string | null; role: string } | null;
  }[];
  excludedBeforeIssuanceSummary?: {
    count: number;
    amountUsd: number;
    amountLkr: number | null;
  } | null;
  rvBatch?: {
    workOrder?: unknown;
    id?: string;
    batchNo?: string | null;
    batchType?: string | null;
    division?: { id: string; companyName: string; productCode: string } | null;
    items?: Array<{ id: string; amount: number; glCode: string; pettyCashRemarkType?: string | null }>;
  };
  hcuBatch?: {
    workOrder?: unknown;
    id?: string;
    batchNo?: string | null;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" | null;
    division?: { id: string; companyName: string; productCode: string } | null;
    items?: Array<{ id: string; amount: number; glCode: string; pettyCashRemarkType?: string | null }>;
  };
  leBatch?: {
    workOrder?: unknown;
    id?: string;
    batchNo?: string | null;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" | null;
    division?: { id: string; companyName: string; productCode: string } | null;
    items?: Array<{ id: string; amount: number; glCode: string; pettyCashRemarkType?: string | null }>;
  };
};

export type PettyCashPendingResponse = {
  data: PettyCashRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

/** GET petty cash by ID (detail) */
export const getPettyCashById = async (
  id: string,
): Promise<PettyCashRecord> => {
  return fetchData({
    endpoint: `/petty-cash/${id}`,
    method: "GET",
    cache: "no-store",
  });
};

/** POST approve petty cash - use approve-hr | approve-finance | approve-visa based on role */
export const approvePettyCash = async (
  id: string,
  type: "hr" | "finance" | "visa",
  receivedBy?: string,
  remarks?: string,
) => {
  const endpoint = `/petty-cash/${id}/approve-${type}`;
  const params: Record<string, string> = {};
  if (receivedBy) params.receivedBy = receivedBy;
  if (remarks?.trim()) params.remarks = remarks.trim();
  return fetchData({
    endpoint,
    method: "POST",
    cache: "no-store",
    params,
  });
};

/** POST reject petty cash - use reject-hr | reject-finance | reject-visa based on role */
export const rejectPettyCash = async (
  id: string,
  type: "hr" | "finance" | "visa",
  remarks?: string,
) => {
  const endpoint = `/petty-cash/${id}/reject-${type}`;
  return fetchData({
    endpoint,
    method: "POST",
    cache: "no-store",
    params: remarks ? { remarks } : {},
  });
};

/** GET pending petty cash list */
export const getPettyCashPending = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<PettyCashPendingResponse> => {
  const searchParams = new URLSearchParams();
  searchParams.set("status", "PENDING");
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search) searchParams.set("search", params.search);

  const endpoint = `/petty-cash/pending?${searchParams.toString()}`;

  return fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
};

export type PettyCashStatsResponse = {
  total: number;
  totalAmountUsd: number;
  totalAmountLkr: number;
  byStatus: Record<
    string,
    { count: number; amountUsd: number; amountLkr: number }
  >;
};

/** GET petty cash stats summary */
export const getPettyCashStats = async (): Promise<PettyCashStatsResponse> => {
  return fetchData({
    endpoint: "/petty-cash/stats",
    method: "GET",
    cache: "no-store",
  });
};

/** GET all petty cash list with filter, pagination, search */
export const getPettyCashList = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string; // PENDING | ISSUED | SETTLED | REJECTED | OVERDUE | "" for all
}): Promise<PettyCashPendingResponse> => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search) searchParams.set("search", params.search);
  if (params?.status) searchParams.set("status", params.status);

  const query = searchParams.toString();
  const endpoint = `/petty-cash${query ? `?${query}` : ""}`;

  return fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
};

export type BatchCandidate = {
  id: string;
  fullName: string;
  employeeId?: string | null;
  nicOrPassport: string;
  entryType: "LE" | "ENTRY_VISA" | "POEA" | null;
  amountUsd: number;
  amountLkr: number | null;
  paymentSlip: {
    id: string;
    fileName: string;
    fileKey: string;
    uploadedAt: string;
  } | null;
  visaImmigration: {
    id: string;
    relationWithCandidate: string;
    passportFullName: string | null;
    passportNumber: string | null;
    passportNationality: string | null;
    isLeVisaIssued: boolean;
    documents: {
      id: string;
      fileName: string;
      fileKey: string;
      uploadedAt: string;
    }[];
    amountUsd: number;
    amountLkr: number | null;
  }[];
  /** People paid for under this row (RV dependant batches exclude the employee) */
  personCount: number;
  /** Candidate amount plus all dependant amounts */
  totalUsd: number;
  totalLkr: number | null;
  pettyCashRemarkType?: string | null;
};

export type BatchCandidatesResponse = {
  candidates: BatchCandidate[];
  count: number;
  slipCount: number;
  totalAmountUsd: number;
  totalAmountLkr: number | null;
  fxRate: number | null;
};

export const getPettyCashBatchCandidates = async (
  id: string,
  options?: { includeAll?: boolean },
): Promise<BatchCandidatesResponse> => {
  const query =
    options?.includeAll === true ? "?includeAll=true" : "";
  return fetchData({
    endpoint: `/petty-cash/${id}/batch-candidates${query}`,
    method: "GET",
    cache: "no-store",
  });
};

/** POST record an adjustment (credit) ledger entry — Finance only */
export const addPettyCashAdjustment = async (
  id: string,
  payload: { lkrAmount: number | string; remarks?: string },
) => {
  return fetchData({
    endpoint: `/petty-cash/${id}/adjustment`,
    method: "POST",
    cache: "no-store",
    params: payload,
  });
};

export type ReturnedAmountResponse = {
  pettyCashId: string;
  totalReturned: string | number;
  entries: {
    id: string;
    lkrAmount: string | number;
    credit: string | number;
    createdAt: string;
    remarks?: string | null;
  }[];
};

/** GET returned amount — sum of ADJUSTMENT credits for a petty cash */
export const getPettyCashReturnedAmount = async (
  id: string,
): Promise<ReturnedAmountResponse> => {
  return fetchData({
    endpoint: `/petty-cash/${id}/returned-amount`,
    method: "GET",
    cache: "no-store",
  });
};

export type TrustReceiptResponse = {
  filePath: string;
  signedUrl: string;
};

/** PATCH settle petty cash — Finance only */
export const settlePettyCash = async (id: string): Promise<void> => {
  return fetchData({
    endpoint: `/petty-cash/${id}/update-status`,
    method: "PATCH",
    cache: "no-store",
    params: { status: "SETTLED" },
  });
};

/** GET trust receipt for a petty cash — generates & uploads on first call, returns signed URL */
export const getTrustReceipt = async (
  id: string,
): Promise<TrustReceiptResponse> => {
  return fetchData({
    endpoint: `/petty-cash/${id}/trust-receipt`,
    method: "GET",
    cache: "no-store",
  });
};

export type LandingEndorsementItem = {
  requestNumber?: string;
  landingEndorsementWoNum?: string;
  previousWoHc?: string;
  name: string;
  relationWithCandidate?: string;
  passportNumber: string;
  amount: number;
  glCode: string;
  pettyCashRemarkType?: string | null;
};

export type LandingEndorsementData = {
  refNumber: string;
  date: string;
  workOrderType?: "LE" | "HCU" | "RV";
  contactPerson: string;
  email: string;
  clientCode: string;
  clientDivision: string;
  phoneNumber?: string;
  currency: string;
  bank?: string;
  description: string;
  customerName: string;
  customerLocation: string;
  items: LandingEndorsementItem[];
};

/** GET VP Work Order Landing Endorsement data (LE only) */
export const getPettyCashLandingEndorsementData = async (
  id: string,
): Promise<LandingEndorsementData> => {
  return fetchData({
    endpoint: `/petty-cash/${id}/landing-endorsement-data`,
    method: "GET",
    cache: "no-store",
  });
};

/** GET VP Work Order Health Check up data (HCU only) */
export const getPettyCashHcuWorkOrderData = async (
  id: string,
): Promise<LandingEndorsementData> => {
  return fetchData({
    endpoint: `/petty-cash/${id}/hcu-work-order-data`,
    method: "GET",
    cache: "no-store",
  });
};

/** GET VP Work Order Residence Visa data (RV only) */
export const getPettyCashRvWorkOrderData = async (
  id: string,
): Promise<LandingEndorsementData> => {
  return fetchData({
    endpoint: `/petty-cash/${id}/rv-work-order-data`,
    method: "GET",
    cache: "no-store",
  });
};

async function downloadPettyCashExport(
  id: string,
  endpoint: string,
  defaultFileName: string,
) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
  const res = await fetch(`${baseUrl}${endpoint}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to export");
  const blob = await res.blob();
  const contentDisposition = res.headers.get("Content-Disposition");
  const fileNameMatch = contentDisposition?.match(/filename="([^"]+)"/);
  const fileName = fileNameMatch?.[1] ?? defaultFileName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** GET VP Work Order Landing Endorsement Excel export (LE only) */
export const exportPettyCashLandingEndorsement = async (id: string) => {
  await downloadPettyCashExport(
    id,
    `/petty-cash/${id}/landing-endorsement-export`,
    `VP-Work-Order-Landing-Endorsement-${id}.xlsx`,
  );
};

/** GET VP Work Order Health Check up Excel export (HCU only) */
export const exportPettyCashHcuWorkOrder = async (id: string) => {
  await downloadPettyCashExport(
    id,
    `/petty-cash/${id}/hcu-work-order-export`,
    `VP-Work-Order-Health-Checkup-${id}.xlsx`,
  );
};

/** GET VP Work Order Residence Visa Excel export (RV only) */
export const exportPettyCashRvWorkOrder = async (id: string) => {
  await downloadPettyCashExport(
    id,
    `/petty-cash/${id}/rv-work-order-export`,
    `VP-Work-Order-Residence-Visa-${id}.xlsx`,
  );
};

// PDF exports (once backend endpoints exist)
export const exportPettyCashLandingEndorsementPdf = async (id: string) => {
  await downloadPettyCashExport(
    id,
    `/petty-cash/${id}/landing-endorsement-pdf`,
    `VP-Work-Order-Landing-Endorsement-${id}.pdf`,
  );
};

export const exportPettyCashHcuWorkOrderPdf = async (id: string) => {
  await downloadPettyCashExport(
    id,
    `/petty-cash/${id}/hcu-work-order-pdf`,
    `VP-Work-Order-Health-Checkup-${id}.pdf`,
  );
};

export const exportPettyCashRvWorkOrderPdf = async (id: string) => {
  await downloadPettyCashExport(
    id,
    `/petty-cash/${id}/rv-work-order-pdf`,
    `VP-Work-Order-Residence-Visa-${id}.pdf`,
  );
};
