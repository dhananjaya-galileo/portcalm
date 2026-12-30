import { fetchData } from "..";

export type LedgerEntry = {
  id: string;
  transactionType: string;
  workOrderId: string | null;
  pettyCashId: string | null;
  fxRateId: string | null;
  usdAmount: number | string | null;
  lkrAmount: number | string;
  debit: number | string;
  credit: number | string;
  runningBalance: number | string;
  remarks: string | null;
  createdBy: string;
  createdAt: string;
  pettyCash?: {
    pettyCashRefNo: string;
    fxRate?: {
      rate: number | string;
      toCurrency: string;
      fromCurrency: string;
    } | null;
  } | null;
};

export type LedgerBalanceResponse = {
  balance: number | string;
};

export type LedgerSummaryResponse = {
  totalCredited: number | string;
  totalDebited: number | string;
  netBalance: number | string;
};

export type LedgerEntriesResponse = {
  data: LedgerEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

/** POST add balance to ledger */
export const addLedgerBalance = async (payload: {
  lkrAmount: number;
  usdAmount?: number;
  fxRateId?: string;
  remarks?: string;
}): Promise<LedgerEntry> => {
  const res = await fetchData({
    endpoint: "/petty-cash/ledger/add-balance",
    method: "POST",
    cache: "no-store",
    params: payload,
  });
  return res;
};

/** GET current ledger balance */
export const getLedgerBalance = async (): Promise<LedgerBalanceResponse> => {
  return fetchData({
    endpoint: "/petty-cash/ledger/balance",
    method: "GET",
    cache: "no-store",
  });
};

/** GET ledger summary — total credited, debited, net balance */
export const getLedgerSummary = async (): Promise<LedgerSummaryResponse> => {
  return fetchData({
    endpoint: "/petty-cash/ledger/summary",
    method: "GET",
    cache: "no-store",
  });
};

/** GET ledger entries with pagination and filters */
export const getLedgerEntries = async (params?: {
  page?: number;
  limit?: number;
  transactionType?: string;
  fromDate?: string;
  toDate?: string;
}): Promise<LedgerEntriesResponse> => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.transactionType)
    searchParams.set("transactionType", params.transactionType);
  if (params?.fromDate) searchParams.set("fromDate", params.fromDate);
  if (params?.toDate) searchParams.set("toDate", params.toDate);

  const query = searchParams.toString();
  const endpoint = query
    ? `/petty-cash/ledger/entries?${query}`
    : "/petty-cash/ledger/entries";

  return fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
};
