"use client";

import { useState, useEffect, useCallback } from "react";
import {
  DollarSign,
  Plus,
  Calendar,
  Loader2,
  AlertCircle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Filter,
  X,
  Upload,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  getForexRateLatest,
  getForexRateList,
  createForexRate,
  type FxRate,
  type FxRateType,
} from "@/api/forex-rate";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PAGE_SIZE = 10;

function useRateSection(type: FxRateType) {
  const [usd, setUsd] = useState("1.00");
  const [lkr, setLkr] = useState("");
  const [fxEmailFile, setFxEmailFile] = useState<File | null>(null);
  const [rateDate, setRateDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [latestRate, setLatestRate] = useState<FxRate | null>(null);
  const [history, setHistory] = useState<FxRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [viewingFileId, setViewingFileId] = useState<string | null>(null);

  const fetchHistory = useCallback(
    async (pageNum: number, filterOverrides?: { from?: string; to?: string  }) => {
      const from = filterOverrides?.from ?? fromDate;
      const to = filterOverrides?.to ?? toDate;
      try {
        setTableLoading(true);
        const listRes = await getForexRateList({
          page: pageNum,
          limit: PAGE_SIZE,
          fromDate: from || undefined,
          toDate: to || undefined,
          type,
        });
        if (listRes?.data) {
          setHistory(listRes.data.items);
          setTotalCount(listRes.data.totalCount);
          setTotalPages(listRes.data.totalPages);
          setPage(pageNum);
        }
      } catch {
        // ignore
      } finally {
        setTableLoading(false);
      }
    },
    [fromDate, toDate, type],
  );

  useEffect(() => {
    async function fetchInitial() {
      try {
        setLoading(true);
        setError(null);
        const [latestRes, listRes] = await Promise.all([
          getForexRateLatest(type),
          getForexRateList({ page: 1, limit: PAGE_SIZE, type }),
        ]);
        if (latestRes?.data) {
          setLatestRate(latestRes.data);
          setLkr(Number(latestRes.data.rate).toFixed(2));
        }
        if (listRes?.data) {
          setHistory(listRes.data.items);
          setTotalCount(listRes.data.totalCount);
          setTotalPages(listRes.data.totalPages);
          setPage(listRes.data.page);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load FX rates");
      } finally {
        setLoading(false);
      }
    }
    fetchInitial();
  }, [type]);

  const refreshData = async () => {
    try {
      const [latestRes, listRes] = await Promise.all([
        getForexRateLatest(type),
        getForexRateList({ page, limit: PAGE_SIZE, fromDate: fromDate || undefined, toDate: toDate || undefined, type }),
      ]);
      if (latestRes?.data) {
        setLatestRate(latestRes.data);
        setLkr(Number(latestRes.data.rate).toFixed(2));
      }
      if (listRes?.data) {
        setHistory(listRes.data.items);
        setTotalCount(listRes.data.totalCount);
        setTotalPages(listRes.data.totalPages);
      }
    } catch {
      // ignore
    }
  };

  const createRate = async () => {
    const usdNum = parseFloat(usd);
    const lkrNum = parseFloat(lkr);
    if (!usdNum || !lkrNum || usdNum <= 0) {
      setError("Please enter valid USD and LKR amounts.");
      return;
    }
    const newRate = lkrNum / usdNum;
    try {
      setSubmitting(true);
      setError(null);
      await createForexRate({ date: rateDate, rate: newRate, type, fromCurrency: "USD", toCurrency: "LKR", file: fxEmailFile });
      setSuccess(true);
      setFxEmailFile(null);
      await refreshData();
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: unknown) {
      setError(
        typeof (err as { status?: number }).status === "number" && (err as { status?: number }).status === 409
          ? "A rate already exists for this date. Choose a different date."
          : err instanceof Error
            ? err.message
            : "Failed to create FX rate",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const viewFxFile = async (entryId: string, fileKey: string) => {
    setViewingFileId(entryId);
    try {
      const BASE_URL = process.env.NEXT_PUBLIC_API_URL;
      const res = await fetch(`${BASE_URL}/file/view?key=${encodeURIComponent(fileKey)}`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      // silently fail
    } finally {
      setViewingFileId(null);
    }
  };

  return {
    usd, setUsd, lkr, setLkr, fxEmailFile, setFxEmailFile,
    rateDate, setRateDate, latestRate, history,
    loading, tableLoading, submitting, success, error,
    page, totalCount, totalPages, fromDate, setFromDate, toDate, setToDate,
    viewingFileId,
    fetchHistory, createRate, viewFxFile,
    goToPage: (newPage: number) => { if (newPage >= 1 && newPage <= totalPages) fetchHistory(newPage); },
    applyFilters: () => fetchHistory(1),
    clearFilters: () => { setFromDate(""); setToDate(""); fetchHistory(1, { from: "", to: "" }); },
    calculatedRate: usd && lkr ? parseFloat(lkr) / parseFloat(usd) : 0,
    avgRate: history.length > 0 ? (history.reduce((s, h) => s + Number(h.rate), 0) / history.length).toFixed(2) : "—",
  };
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

interface RateSectionProps {
  label: string;
  badgeColor?: string;
  s: ReturnType<typeof useRateSection>;
}

function RateSection({ label, badgeColor = "bg-slate-900", s }: RateSectionProps) {
  return (
    <div className="space-y-6">
      {/* Banner */}
      <Card className="border border-gray-200 shadow-sm overflow-hidden bg-white">
        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="border-r border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-white border border-gray-200">
                <DollarSign className="h-6 w-6 text-slate-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Current {label} Rate</p>
                {s.loading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-slate-500 mt-1" />
                ) : s.latestRate ? (
                  <p className="text-2xl font-bold text-gray-900">
                    1 USD = {Number(s.latestRate.rate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} LKR
                  </p>
                ) : (
                  <p className="text-lg text-gray-500">No rate set</p>
                )}
              </div>
            </div>
          </div>
          <div className="p-6 flex items-center justify-between gap-4">
            <div>
              {s.latestRate && <p className="text-sm text-gray-500">Effective: {formatDate(s.latestRate.date)}</p>}
            </div>
            {s.totalCount > 0 && (
              <div className="flex items-center gap-4 text-sm">
                <div className="text-center">
                  <p className="font-semibold text-gray-900">{s.totalCount}</p>
                  <p className="text-gray-500">Total rates{s.fromDate || s.toDate ? " (filtered)" : ""}</p>
                </div>
                <div className="w-px h-8 bg-gray-200" />
                <div className="text-center">
                  <p className="font-semibold text-gray-900">{s.avgRate}</p>
                  <p className="text-gray-500">Avg rate</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Create */}
      <Card className="border border-gray-200 shadow-sm bg-white">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Plus className="h-5 w-5" />
            Add New {label} Rate
          </CardTitle>
          <p className="text-sm text-gray-500 mt-1">Create a new daily {label} rate. One rate per date.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {s.error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {s.error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label>Rate Date</Label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input type="date" value={s.rateDate} onChange={(e) => s.setRateDate(e.target.value)} className="pl-10 h-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>USD</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-medium">$</span>
                <Input type="number" value={s.usd} onChange={(e) => s.setUsd(e.target.value)} className="pl-8 h-10" placeholder="1.00" step="0.01" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>LKR</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-medium">Rs</span>
                <Input type="number" value={s.lkr} onChange={(e) => s.setLkr(e.target.value)} className="pl-10 h-10" placeholder="0.00" step="0.01" />
              </div>
            </div>
            <div className="space-y-2 flex flex-col">
              <Label className="opacity-0">Action</Label>
              <Button
                onClick={s.createRate}
                disabled={s.submitting || !s.usd || !s.lkr}
                className={`h-10 cursor-pointer ${s.success ? "bg-emerald-600 hover:bg-emerald-700" : `${badgeColor} hover:opacity-90`}`}
              >
                {s.submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : s.success ? "Created" : <span className="text-white">Create Rate</span>}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Upload className="h-4 w-4 text-gray-400" />
              FX Email
            </Label>
            <label className="flex items-center gap-3 px-3 h-10 rounded-md border border-gray-200 bg-white cursor-pointer hover:bg-gray-50 transition-colors w-full sm:w-auto">
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,application/pdf"
                className="hidden"
                onChange={(e) => s.setFxEmailFile(e.target.files?.[0] ?? null)}
              />
              <span className="text-sm text-gray-600 truncate max-w-[260px]">
                {s.fxEmailFile ? s.fxEmailFile.name : "Choose image or PDF…"}
              </span>
              {s.fxEmailFile && (
                <button type="button" onClick={(e) => { e.preventDefault(); s.setFxEmailFile(null); }} className="ml-auto shrink-0 text-gray-400 hover:text-gray-600">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          </div>

          {s.usd && s.lkr && s.calculatedRate > 0 && (
            <p className="text-sm text-gray-500">
              Resulting rate: <span className="font-medium text-gray-900">1 USD = {s.calculatedRate.toFixed(4)} LKR</span>
            </p>
          )}
        </CardContent>
      </Card>

      {/* History */}
      <Card className="border border-gray-200 shadow-sm bg-white">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                {label} Rate History
              </CardTitle>
              {s.totalCount > 0 && <Badge variant="secondary" className="font-normal w-fit">{s.totalCount} total</Badge>}
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-4 border-t border-gray-200">
              <div className="flex items-center gap-2 text-sm text-gray-600 shrink-0">
                <Filter className="h-4 w-4" />
                <span>Filter by date</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600 w-10 shrink-0">From</Label>
                  <Input type="date" value={s.fromDate} onChange={(e) => s.setFromDate(e.target.value)} className="h-9 w-[140px]" />
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600 w-10 shrink-0">To</Label>
                  <Input type="date" value={s.toDate} onChange={(e) => s.setToDate(e.target.value)} className="h-9 w-[140px]" />
                </div>
                <div className="flex items-center gap-2 pl-1">
                  <Button variant="outline" size="sm" onClick={s.applyFilters} disabled={s.tableLoading} className="h-9 shrink-0">Apply</Button>
                  {(s.fromDate || s.toDate) && (
                    <Button variant="ghost" size="sm" onClick={s.clearFilters} disabled={s.tableLoading} className="h-9 shrink-0 text-gray-500 hover:text-gray-700">
                      <X className="h-4 w-4 mr-1" />Clear
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {s.loading ? (
            <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-gray-400" /></div>
          ) : s.history.length === 0 && !s.tableLoading ? (
            <div className="text-center py-16 text-gray-500">
              <Calendar className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>No rates yet. Create one above.</p>
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-b-lg border-t border-gray-200 relative">
                {s.tableLoading && (
                  <div className="absolute inset-0 bg-white/60 flex items-center justify-center z-10 rounded-b-lg">
                    <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
                  </div>
                )}
                <Table>
                  <TableHeader>
                    <TableRow className="bg-gray-50 hover:bg-gray-50">
                      <TableHead className="font-semibold w-12">#</TableHead>
                      <TableHead className="font-semibold">Date</TableHead>
                      <TableHead className="font-semibold">Rate</TableHead>
                      <TableHead className="font-semibold">Currencies</TableHead>
                      <TableHead className="font-semibold">Status</TableHead>
                      <TableHead className="font-semibold">Attachment</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {s.history.map((entry, index) => (
                      <TableRow key={entry.id} className="group">
                        <TableCell className="text-gray-500 tabular-nums">{(s.page - 1) * PAGE_SIZE + index + 1}</TableCell>
                        <TableCell className="font-medium">{formatDate(entry.date)}</TableCell>
                        <TableCell>
                          <span className="font-mono">
                            {Number(entry.rate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                          </span>{" "}LKR
                        </TableCell>
                        <TableCell className="text-gray-600">{entry.fromCurrency} → {entry.toCurrency}</TableCell>
                        <TableCell>
                          {index === 0 && !s.fromDate && !s.toDate ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Latest</Badge>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {entry.fileKey ? (
                            <Button
                              variant="ghost" size="sm"
                              onClick={() => s.viewFxFile(entry.id, entry.fileKey!)}
                              disabled={s.viewingFileId === entry.id}
                              className="h-8 px-2 text-slate-600 hover:text-slate-900"
                            >
                              {s.viewingFileId === entry.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                            </Button>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {s.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 bg-gray-50 rounded-b-lg">
                  <p className="text-sm text-gray-600">
                    Showing <span className="font-medium">{(s.page - 1) * PAGE_SIZE + 1}-{Math.min(s.page * PAGE_SIZE, s.totalCount)}</span> of{" "}
                    <span className="font-medium">{s.totalCount}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => s.goToPage(s.page - 1)} disabled={s.page <= 1 || s.tableLoading} className="h-8">
                      <ChevronLeft className="h-4 w-4" />Prev
                    </Button>
                    <span className="text-sm text-gray-600 px-2">Page {s.page} of {s.totalPages}</span>
                    <Button variant="outline" size="sm" onClick={() => s.goToPage(s.page + 1)} disabled={s.page >= s.totalPages || s.tableLoading} className="h-8">
                      Next<ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function FXRateForm() {
  const general = useRateSection("GENERAL");
  const hcu = useRateSection("HCU");

  const [tab, setTab] = useState<FxRateType>("GENERAL");

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Forex Rate Management</h1>
        <p className="text-gray-600 mt-1">Manage USD to LKR exchange rates for billing and visa transactions</p>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          onClick={() => setTab("GENERAL")}
          className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors ${tab === "GENERAL" ? "border-slate-900 text-slate-900" : "border-transparent text-gray-500 hover:text-gray-700"}`}
        >
          General
        </button>
        <button
          onClick={() => setTab("HCU")}
          className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors ${tab === "HCU" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}
        >
          HCU
        </button>
      </div>

      {tab === "GENERAL" && <RateSection label="General" badgeColor="bg-slate-900" s={general} />}
      {tab === "HCU" && <RateSection label="HCU" badgeColor="bg-blue-600" s={hcu} />}
    </div>
  );
}
