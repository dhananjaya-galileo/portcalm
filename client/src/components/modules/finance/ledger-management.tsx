"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Wallet,
  Plus,
  Loader2,
  AlertCircle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Filter,
  X,
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  TrendingUp,
} from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  addLedgerBalance,
  getLedgerBalance,
  getLedgerEntries,
  getLedgerSummary,
  type LedgerEntry,
  type LedgerSummaryResponse,
} from "@/api/ledger";
import { getForexRateLatest } from "@/api/forex-rate";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PAGE_SIZE = 10;
const TRANSACTION_TYPES = [
  { value: "", label: "All" },
  { value: "CREDIT_TOPUP", label: "Top-up" },
  { value: "DEBIT_ISSUE", label: "Issue" },
  { value: "SETTLEMENT", label: "Settlement" },
  { value: "ADJUSTMENT", label: "Adjustment" },
] as const;

export default function LedgerManagement() {
  const [balance, setBalance] = useState<number | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [summary, setSummary] = useState<LedgerSummaryResponse | null>(null);

  // Add balance form
  const [lkrAmount, setLkrAmount] = useState("");
  const [usdAmount, setUsdAmount] = useState("");
  const [remarks, setRemarks] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  // Filters
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [transactionType, setTransactionType] = useState("");

  const fetchEntries = useCallback(
    async (
      pageNum: number,
      filterOverrides?: {
        from?: string;
        to?: string;
        type?: string;
      },
    ) => {
      const from = filterOverrides?.from ?? fromDate;
      const to = filterOverrides?.to ?? toDate;
      const type = filterOverrides?.type ?? transactionType;
      try {
        setTableLoading(true);
        const res = await getLedgerEntries({
          page: pageNum,
          limit: PAGE_SIZE,
          fromDate: from || undefined,
          toDate: to || undefined,
          transactionType: type || undefined,
        });
        setEntries(res.data);
        setTotalCount(res.pagination.total);
        setTotalPages(res.pagination.totalPages);
        setPage(pageNum);
      } catch {
        // ignore
      } finally {
        setTableLoading(false);
      }
    },
    [fromDate, toDate, transactionType],
  );

  useEffect(() => {
    async function fetchInitial() {
      try {
        setLoading(true);
        setError(null);
        const [balanceRes, entriesRes, summaryRes] = await Promise.all([
          getLedgerBalance(),
          getLedgerEntries({ page: 1, limit: PAGE_SIZE }),
          getLedgerSummary(),
        ]);
        if (balanceRes?.balance != null) {
          setBalance(Number(balanceRes.balance));
        }
        if (summaryRes) setSummary(summaryRes);
        if (entriesRes) {
          setEntries(entriesRes.data);
          setTotalCount(entriesRes.pagination.total);
          setTotalPages(entriesRes.pagination.totalPages);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load ledger data",
        );
      } finally {
        setLoading(false);
      }
    }
    fetchInitial();
  }, []);

  const refreshData = async () => {
    try {
      const [balanceRes, entriesRes, summaryRes] = await Promise.all([
        getLedgerBalance(),
        getLedgerEntries({
          page,
          limit: PAGE_SIZE,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          transactionType: transactionType || undefined,
        }),
        getLedgerSummary(),
      ]);
      if (balanceRes?.balance != null) setBalance(Number(balanceRes.balance));
      if (summaryRes) setSummary(summaryRes);
      if (entriesRes) {
        setEntries(entriesRes.data);
        setTotalCount(entriesRes.pagination.total);
        setTotalPages(entriesRes.pagination.totalPages);
      }
    } catch {
      // ignore
    }
  };

  const addBalance = async () => {
    const lkr = parseFloat(lkrAmount);
    if (!lkr || lkr <= 0) {
      setError("Please enter a valid LKR amount.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      let fxRateId: string | undefined;
      let usd: number | undefined;

      if (usdAmount && parseFloat(usdAmount) > 0) {
        const fxRes = await getForexRateLatest();
        if (fxRes?.data) {
          fxRateId = fxRes.data.id;
          usd = parseFloat(usdAmount);
        }
      }

      await addLedgerBalance({
        lkrAmount: lkr,
        usdAmount: usd,
        fxRateId,
        remarks: remarks.trim() || undefined,
      });
      setSuccess(true);
      setLkrAmount("");
      setUsdAmount("");
      setRemarks("");
      await refreshData();
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add balance");
    } finally {
      setSubmitting(false);
    }
  };

  const applyFilters = () => {
    fetchEntries(1);
  };

  const clearFilters = () => {
    setFromDate("");
    setToDate("");
    setTransactionType("");
    fetchEntries(1, { from: "", to: "", type: "" });
  };

  const goToPage = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    fetchEntries(newPage);
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatAmount = (val: number | string) => {
    return Number(val).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const getTransactionLabel = (type: string) => {
    return TRANSACTION_TYPES.find((t) => t.value === type)?.label ?? type;
  };

  const hasFilters = fromDate || toDate || transactionType;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Ledger Management</h1>
        <p className="text-gray-600 mt-1">
          Add cash to the petty cash ledger and view transaction history
        </p>
      </div>

      {/* Balance & Add Cash */}
      <div className="flex flex-col xl:flex-row gap-6 xl:items-stretch xl:justify-between">
        {/* Credit-card style balance */}
        <div
          className="relative overflow-hidden rounded-2xl p-4 w-full xl:w-[400px] shrink-0 xl:self-start aspect-[1.586/1] cursor-default select-none group transition-all duration-300 hover:scale-[1.015] hover:shadow-[0_20px_60px_rgba(0,0,0,0.35)]"
          style={{
            background:
              "linear-gradient(135deg, #0f172a 0%, #1e3a5f 50%, #0f172a 100%)",
          }}
        >
          {/* Decorative blurred orbs */}
          <div className="absolute -top-12 -right-12 w-52 h-52 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-8 w-60 h-60 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
          <div className="absolute top-1/2 right-1/4 w-28 h-28 rounded-full bg-cyan-400/5 blur-2xl pointer-events-none" />

          {/* Shimmer sweep on hover */}
          <div
            className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none"
            style={{
              background:
                "linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.06) 50%, transparent 65%)",
            }}
          />

          <div className="relative z-10 flex flex-col h-full gap-2">
            {/* Top row */}
            <div className="flex items-start justify-between">
              <div>
                <Image
                  src="/brand.png"
                  alt="Brand"
                  width={70}
                  height={32}
                  className="object-contain"
                />
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Ledger Account · LKR
                </p>
              </div>
              {/* SIM chip */}
              <div className="w-9 h-7 rounded-md bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 shadow-inner flex items-center justify-center opacity-90">
                <div className="grid grid-cols-2 gap-[2px] w-5 h-[14px]">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="bg-amber-700/50 rounded-[1px]" />
                  ))}
                </div>
              </div>
            </div>

            {/* Balance */}
            <div className="flex-1 flex flex-col justify-center">
              <div className="flex items-center gap-2 mb-1.5">
                <p className="text-[10px] font-medium text-slate-500 uppercase tracking-widest">
                  Available Balance
                </p>
                <button
                  onClick={() => setBalanceVisible((v) => !v)}
                  className="text-slate-500 hover:text-slate-300 transition-colors"
                  aria-label={balanceVisible ? "Hide balance" : "Show balance"}
                >
                  {balanceVisible ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              {loading ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  <span className="text-slate-500 text-sm">Loading…</span>
                </div>
              ) : balanceVisible ? (
                <p className="text-3xl font-bold text-white tracking-tight truncate">
                  <span className="text-3xl font-semibold text-slate-400 mr-2.5">
                    LKR
                  </span>
                  {formatAmount(balance ?? 0)}
                </p>
              ) : (
                <p className="text-3xl font-bold text-white tracking-tight">
                  <span className="text-3xl font-semibold text-slate-400 mr-2.5">
                    LKR
                  </span>
                  ••••••
                </p>
              )}
            </div>

            {/* Bottom row */}
            <div className="flex items-end justify-between pt-2 border-t border-white/10">
              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest">
                  Card Number
                </p>
                <p className="text-sm uppercase tracking-[0.2rem] font-semibold text-slate-200 tabular-nums">
                  portcitypbo
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-slate-500 uppercase tracking-widest">
                  Total Transactions
                </p>
                <p className="text-sm font-semibold text-slate-200 tabular-nums">
                  {totalCount}
                </p>
              </div>
            </div>
          </div>
        </div>
        {/* Summary stat cards */}
        <div className="w-full xl:flex-1 flex flex-col gap-3">
          {/* Total Credited */}
          <div className="flex-1 rounded-2xl border border-emerald-100 bg-white p-4 flex items-center gap-4 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="h-5 w-5 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">
                Total Credited
              </p>
              <p className="text-xl font-bold text-slate-900 tabular-nums truncate">
                <span className="text-sm font-semibold text-slate-400 mr-1">
                  LKR
                </span>
                {loading ? (
                  <Loader2 className="inline h-4 w-4 animate-spin text-slate-400" />
                ) : (
                  formatAmount(summary?.totalCredited ?? 0)
                )}
              </p>
            </div>
          </div>

          {/* Total Debited */}
          <div className="flex-1 rounded-2xl border border-amber-100 bg-white p-4 flex items-center gap-4 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center shrink-0">
              <ArrowUpRight className="h-5 w-5 text-amber-600" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">
                Total Debited
              </p>
              <p className="text-xl font-bold text-slate-900 tabular-nums truncate">
                <span className="text-sm font-semibold text-slate-400 mr-1">
                  LKR
                </span>
                {loading ? (
                  <Loader2 className="inline h-4 w-4 animate-spin text-slate-400" />
                ) : (
                  formatAmount(summary?.totalDebited ?? 0)
                )}
              </p>
            </div>
          </div>

          {/* Net Balance */}
          <div className="flex-1 rounded-2xl border border-blue-100 bg-white p-4 flex items-center gap-4 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
              <Scale className="h-5 w-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">
                Net Balance
              </p>
              <p className="text-xl font-bold text-slate-900 tabular-nums truncate">
                <span className="text-sm font-semibold text-slate-400 mr-1">
                  LKR
                </span>
                {loading ? (
                  <Loader2 className="inline h-4 w-4 animate-spin text-slate-400" />
                ) : (
                  formatAmount(summary?.netBalance ?? 0)
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Add Cash */}
        <div className="w-full xl:w-[420px] shrink-0 rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white">
          {/* Accent bar matching card gradient */}

          <div className="p-6 space-y-5">
            {/* Header */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center shrink-0">
                <Plus className="h-4 w-4 text-white" />
              </div>
              <div>
                <p className="font-semibold text-slate-900">Add Cash</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Credit top-up to the petty cash ledger
                </p>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  LKR Amount
                </p>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-sm select-none">
                    Rs
                  </span>
                  <Input
                    type="number"
                    value={lkrAmount}
                    onChange={(e) => setLkrAmount(e.target.value)}
                    placeholder="0.00"
                    step="0.01"
                    className="pl-10 h-11 bg-slate-50 border-slate-200 focus:bg-white transition-colors rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Remarks
                </p>
                <Input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Cash top-up from bank"
                  className="h-11 bg-slate-50 border-slate-200 focus:bg-white transition-colors rounded-xl"
                />
              </div>
            </div>

            <Button
              onClick={addBalance}
              disabled={submitting || !lkrAmount}
              className={`w-full h-11 rounded-xl font-semibold text-sm transition-all ${
                success
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-slate-900 hover:bg-slate-800"
              }`}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : success ? (
                "Added Successfully"
              ) : (
                <span className="text-white flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Add Cash
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Ledger Entries */}
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Transaction History
              </CardTitle>
              {totalCount > 0 && (
                <span className="text-sm text-gray-500">
                  {totalCount} entries
                </span>
              )}
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-4 border-t border-gray-200">
              <div className="flex items-center gap-2 text-sm text-gray-600 shrink-0">
                <Filter className="h-4 w-4" />
                <span>Filter</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600 w-10 shrink-0">
                    From
                  </Label>
                  <Input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="h-9 w-[140px]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600 w-10 shrink-0">
                    To
                  </Label>
                  <Input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="h-9 w-[140px]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600 w-10 shrink-0">
                    Type
                  </Label>
                  <select
                    value={transactionType}
                    onChange={(e) => setTransactionType(e.target.value)}
                    className="h-9 px-3 rounded-md border border-gray-300 bg-white text-sm"
                  >
                    {TRANSACTION_TYPES.map((t) => (
                      <option key={t.value || "all"} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 pl-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={applyFilters}
                    disabled={tableLoading}
                    className="h-9 shrink-0"
                  >
                    Apply
                  </Button>
                  {hasFilters && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearFilters}
                      disabled={tableLoading}
                      className="h-9 shrink-0 text-gray-500 hover:text-gray-700"
                    >
                      <X className="h-4 w-4 mr-1" />
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
            </div>
          ) : entries.length === 0 && !tableLoading ? (
            <div className="text-center py-16 text-gray-500">
              <TrendingUp className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>No transactions yet. Add cash above.</p>
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-b-lg border-t border-gray-200 relative">
                {tableLoading && (
                  <div className="absolute inset-0 bg-white/60 flex items-center justify-center z-10 rounded-b-lg">
                    <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
                  </div>
                )}
                <Table>
                  <TableHeader>
                    <TableRow className="bg-gray-50 hover:bg-gray-50">
                      <TableHead className="font-semibold pl-6">
                        Sl No
                      </TableHead>
                      <TableHead className="font-semibold">Date</TableHead>
                      <TableHead className="font-semibold">Type</TableHead>
                      <TableHead className="font-semibold">Ref No</TableHead>
                      <TableHead className="font-semibold text-right">
                        FX Rate
                      </TableHead>
                      <TableHead className="font-semibold text-right">
                        Debit
                      </TableHead>
                      <TableHead className="font-semibold text-right">
                        Credit
                      </TableHead>
                      <TableHead className="font-semibold text-right">
                        Balance
                      </TableHead>
                      <TableHead className="font-semibold pr-6">
                        Remarks
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entries.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="font-medium pl-6">
                          {entries.indexOf(entry) + 1}
                        </TableCell>
                        <TableCell className="font-medium">
                          {formatDate(entry.createdAt)}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${
                              entry.transactionType === "CREDIT_TOPUP"
                                ? "bg-emerald-100 text-emerald-800"
                                : entry.transactionType === "DEBIT_ISSUE"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {getTransactionLabel(entry.transactionType)}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {entry.pettyCash?.pettyCashRefNo ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {entry.pettyCash?.fxRate
                            ? `${entry.pettyCash.fxRate.fromCurrency} -> ${entry.pettyCash.fxRate.toCurrency} ${formatAmount(entry.pettyCash.fxRate.rate)}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {Number(entry.debit) > 0
                            ? formatAmount(entry.debit)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {Number(entry.credit) > 0
                            ? formatAmount(entry.credit)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {formatAmount(entry.runningBalance)}
                        </TableCell>
                        <TableCell className="text-gray-600 max-w-[200px] truncate pr-6">
                          {entry.remarks || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-between px-6 py-3 border-t border-gray-200 bg-gray-50 rounded-b-lg">
                <p className="text-sm text-gray-600">
                  Showing{" "}
                  <span className="font-medium">
                    {(page - 1) * PAGE_SIZE + 1}-
                    {Math.min(page * PAGE_SIZE, totalCount)}
                  </span>{" "}
                  of <span className="font-medium">{totalCount}</span>
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => goToPage(page - 1)}
                    disabled={page <= 1 || tableLoading}
                    className="h-8"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </Button>
                  <span className="text-sm text-gray-600 px-2">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => goToPage(page + 1)}
                    disabled={page >= totalPages || tableLoading}
                    className="h-8"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
