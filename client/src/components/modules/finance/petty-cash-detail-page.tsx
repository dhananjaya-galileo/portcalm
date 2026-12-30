"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Loader2,
  Calendar,
  DollarSign,
  IndianRupee,
  FileText,
  AlertCircle,
  Building2,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
  Eye,
  X,
  XCircle,
  CheckCircle2,
  Clock,
  History,
  ShieldCheck,
  SlidersHorizontal,
  Download,
  UserX,
} from "lucide-react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  getPettyCashById,
  getPettyCashBatchCandidates,
  getPettyCashReturnedAmount,
  addPettyCashAdjustment,
  settlePettyCash,
  getTrustReceipt,
  getPettyCashLandingEndorsementData,
  getPettyCashHcuWorkOrderData,
  getPettyCashRvWorkOrderData,
  exportPettyCashLandingEndorsement,
  exportPettyCashHcuWorkOrder,
  exportPettyCashRvWorkOrder,
  exportPettyCashLandingEndorsementPdf,
  exportPettyCashHcuWorkOrderPdf,
  exportPettyCashRvWorkOrderPdf,
  type PettyCashRecord,
  type BatchCandidatesResponse,
  type ReturnedAmountResponse,
  type LandingEndorsementData,
} from "@/api/petty-cash";
import PettyCashActions from "./petty-cash-actions";
import { useAuthMe } from "@/hooks/useAuthMe";

const pettyCashRemarkStyles: Record<string, string> = {
  EXCLUDED_BEFORE_GENERATION: "bg-amber-50 text-amber-700 border-amber-200",
  EXCLUDED_BEFORE_ISSUANCE: "bg-orange-50 text-orange-700 border-orange-200",
  PENDING_SETTLEMENT_RETURN: "bg-purple-50 text-purple-700 border-purple-200",
  REOPENED_BEFORE_GENERATION: "bg-blue-50 text-blue-700 border-blue-200",
  REOPENED_BEFORE_ISSUANCE: "bg-cyan-50 text-cyan-700 border-cyan-200",
};

interface PettyCashDetailPageProps {
  id: string;
  basePath?: string;
}

export default function PettyCashDetailPage({
  id,
  basePath = "/finance/petty-cash",
}: PettyCashDetailPageProps) {
  const [record, setRecord] = useState<PettyCashRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [batchData, setBatchData] = useState<BatchCandidatesResponse | null>(
    null,
  );
  const [candidatePage, setCandidatePage] = useState(1);
  const CANDIDATES_PER_PAGE = 5;
  const [viewingSlipId, setViewingSlipId] = useState<string | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState(false);
  const [returnedAmount, setReturnedAmount] =
    useState<ReturnedAmountResponse | null>(null);
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjAmount, setAdjAmount] = useState("");
  const [adjRemarks, setAdjRemarks] = useState("");
  const [adjLoading, setAdjLoading] = useState(false);
  const [adjConfirmOpen, setAdjConfirmOpen] = useState(false);
  const [settleConfirm, setSettleConfirm] = useState(false);
  const [settleLoading, setSettleLoading] = useState(false);
  const [landingEndorsementData, setLandingEndorsementData] =
    useState<LandingEndorsementData | null>(null);
  const [landingEndorsementLoading, setLandingEndorsementLoading] =
    useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportMenuOpenOverview, setExportMenuOpenOverview] =
    useState(false);
  const [exportMenuOpenCandidates, setExportMenuOpenCandidates] =
    useState(false);

  const { data: authUser } = useAuthMe();
  const isFinance = ["FINANCE_TEAM", "FINANCE_HEAD"].includes(
    authUser?.data?.role ?? "",
  );
  const isVisaTeam = ["VISA_TEAM", "VISA_TEAM_HEAD"].includes(
    authUser?.data?.role ?? "",
  );

  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const viewTrustReceipt = async () => {
    setViewingReceipt(true);
    try {
      const { filePath } = await getTrustReceipt(id);
      const res = await fetch(
        `${BASE_URL}/file/view?key=${encodeURIComponent(filePath)}`,
        { credentials: "include" },
      );
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      // silently fail
    } finally {
      setViewingReceipt(false);
    }
  };

  const handleAdjustment = async () => {
    if (!adjAmount || Number(adjAmount) <= 0) return;
    setAdjLoading(true);
    try {
      await addPettyCashAdjustment(id, {
        lkrAmount: adjAmount,
        remarks: adjRemarks || undefined,
      });
      setAdjConfirmOpen(false);
      setAdjOpen(false);
      setAdjAmount("");
      setAdjRemarks("");
      // refresh returned amount and record
      getPettyCashReturnedAmount(id)
        .then(setReturnedAmount)
        .catch(() => null);
      getPettyCashById(id)
        .then(setRecord)
        .catch(() => null);
    } catch {
      // silently fail
    } finally {
      setAdjLoading(false);
    }
  };

  const handleSettle = async () => {
    setSettleLoading(true);
    try {
      await settlePettyCash(id);
      setSettleConfirm(false);
      getPettyCashById(id)
        .then(setRecord)
        .catch(() => null);
    } catch {
      // silently fail
    } finally {
      setSettleLoading(false);
    }
  };

  const viewPaymentSlip = async (candidateId: string, fileKey: string) => {
    setViewingSlipId(candidateId);
    try {
      const res = await fetch(
        `${BASE_URL}/file/view?key=${encodeURIComponent(fileKey)}`,
        { credentials: "include" },
      );
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      // silently fail
    } finally {
      setViewingSlipId(null);
    }
  };

  const isDependantLeBatch =
    record?.workOrderType === "LE" && record?.leBatch?.batchType === "DEPENDANT";
  const isDependantHcuBatch =
    record?.workOrderType === "HCU" && record?.hcuBatch?.batchType === "DEPENDANT";
  const isDependantBatch = isDependantLeBatch || isDependantHcuBatch;

  useEffect(() => {
    getPettyCashById(id)
      .then((data) => {
        setRecord(data);
        const hasBatch =
          (data.workOrderType === "LE" && data.leBatch) ||
          (data.workOrderType === "HCU" && data.hcuBatch) ||
          (data.workOrderType === "RV" && data.rvBatch);
        const isDependant =
          (data.workOrderType === "LE" && data.leBatch?.batchType === "DEPENDANT") ||
          (data.workOrderType === "HCU" && data.hcuBatch?.batchType === "DEPENDANT");
        if (hasBatch) {
          const includeAll =
            data.workOrderType === "HCU" ||
            data.workOrderType === "LE" ||
            data.workOrderType === "RV";
          if (!isDependant && data.hcuBatch?.batchType !== "EMPLOYEE") {
            getPettyCashBatchCandidates(id, { includeAll })
              .then(setBatchData)
              .catch(() => null);
          }
          setLandingEndorsementLoading(true);
          const fetchWorkOrderData =
            data.workOrderType === "HCU"
              ? getPettyCashHcuWorkOrderData
              : data.workOrderType === "LE"
                ? getPettyCashLandingEndorsementData
                : data.workOrderType === "RV"
                  ? getPettyCashRvWorkOrderData
                  : null;
          if (fetchWorkOrderData) {
            fetchWorkOrderData(id)
              .then(setLandingEndorsementData)
              .catch(() => setLandingEndorsementData(null))
              .finally(() => setLandingEndorsementLoading(false));
          } else {
            setLandingEndorsementLoading(false);
          }
        }
        if (data.status === "ISSUED" || data.status === "SETTLED") {
          getPettyCashReturnedAmount(id)
            .then(setReturnedAmount)
            .catch(() => null);
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load"),
      )
      .finally(() => setLoading(false));
  }, [id]);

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

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: "bg-amber-100 text-amber-800",
      APPROVED: "bg-emerald-100 text-emerald-800",
      REJECTED: "bg-red-100 text-red-800",
      ISSUED: "bg-blue-100 text-blue-800",
      SETTLED: "bg-slate-100 text-slate-800",
    };
    return colors[status] || "bg-gray-100 text-gray-800";
  };

  const getFinancialStatus = (): {
    label: string;
    className: string;
  } | null => {
    if (!record) return null;

    // if (record.status === "SETTLED") {
    //   return { label: "SETTLED", className: "bg-slate-100 text-slate-700 border border-slate-300" };
    // }

    if (record.status !== "ISSUED") return null;

    const issued = Math.round(Number(record.amountLkr) * 100) / 100;
    const spent =
      Math.round(Number(batchData?.totalAmountLkr ?? 0) * 100) / 100;
    const returned =
      Math.round(Number(returnedAmount?.totalReturned ?? 0) * 100) / 100;
    const balance = Math.round((issued - spent - returned) * 100) / 100;

    // console.log({ issued, spent, returned, balance });

    if (balance > 0) {
      return {
        label: "BALANCE DUE",
        className: "bg-red-100 text-red-700 border border-red-300",
      };
    }
    if (balance <= 0 && returned >= 0) {
      return {
        label: "RETURN CLEARED",
        className: "bg-emerald-100 text-emerald-700 border border-emerald-300",
      };
    }
    return {
      label: "READY TO CLOSE",
      className: "bg-green-100 text-green-700 border border-green-300",
    };
  };

  const financialStatus = getFinancialStatus();

  const remainingBalance =
    record && record.status === "ISSUED"
      ? Math.round(
        (Math.round(Number(record.amountLkr) * 100) / 100 -
          Math.round(Number(batchData?.totalAmountLkr ?? 0) * 100) / 100 -
          Math.round(Number(returnedAmount?.totalReturned ?? 0) * 100) /
          100) *
        100,
      ) / 100
      : 0;

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-10 w-10 animate-spin text-gray-400" />
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <p className="text-red-700">{error || "Petty cash not found"}</p>
        <Link
          href={basePath}
          className="mt-4 inline-flex items-center gap-2 text-blue-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Petty Cash
        </Link>
      </div>
    );
  }

  const hasBatch =
    (record.workOrderType === "LE" && record.leBatch) ||
    (record.workOrderType === "HCU" && record.hcuBatch) ||
    (record.workOrderType === "RV" && record.rvBatch);

  const excludedSummary = (() => {
    // 1. Prefer backend calculated summary if available
    if (
      record.excludedBeforeIssuanceSummary &&
      record.excludedBeforeIssuanceSummary.count > 0
    ) {
      return record.excludedBeforeIssuanceSummary;
    }

    // 2. Check batch items on record
    const batch = record.hcuBatch ?? record.leBatch ?? record.rvBatch;
    const batchItems: any[] = (batch as any)?.items ?? [];
    const matchedBatchItems = batchItems.filter(
      (item) =>
        (item.pettyCashRemarkType || item.pettycashRemark) ===
        "EXCLUDED_BEFORE_ISSUANCE",
    );

    if (matchedBatchItems.length > 0) {
      const count = matchedBatchItems.length;
      const amountUsd = matchedBatchItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
      );
      const fxRate = Number(record.appliedFxRate ?? record.fxRate?.rate ?? 0);
      const amountLkr = fxRate > 0 ? amountUsd * fxRate : null;
      return { count, amountUsd, amountLkr };
    }

    // 3. Check landingEndorsementData items
    if (
      landingEndorsementData?.items &&
      landingEndorsementData.items.length > 0
    ) {
      const matchedLeItems = landingEndorsementData.items.filter(
        (item) =>
          (item.pettyCashRemarkType || (item as any).pettycashRemark) ===
          "EXCLUDED_BEFORE_ISSUANCE",
      );
      if (matchedLeItems.length > 0) {
        const count = matchedLeItems.length;
        const amountUsd = matchedLeItems.reduce(
          (sum, item) => sum + (Number(item.amount) || 0),
          0,
        );
        const fxRate = Number(
          record.appliedFxRate ?? record.fxRate?.rate ?? 0,
        );
        const amountLkr = fxRate > 0 ? amountUsd * fxRate : null;
        return { count, amountUsd, amountLkr };
      }
    }

    // 4. Check batchData candidates
    if (batchData?.candidates && batchData.candidates.length > 0) {
      const matchedCandidates = batchData.candidates.filter(
        (c) =>
          (c.pettyCashRemarkType || (c as any).pettycashRemark) ===
          "EXCLUDED_BEFORE_ISSUANCE",
      );
      if (matchedCandidates.length > 0) {
        const count = matchedCandidates.length;
        const amountUsd = matchedCandidates.reduce(
          (sum, c) => sum + (Number(c.amountUsd) || 0),
          0,
        );
        const fxRate = Number(
          record.appliedFxRate ?? record.fxRate?.rate ?? 0,
        );
        const amountLkr = fxRate > 0 ? amountUsd * fxRate : null;
        return { count, amountUsd, amountLkr };
      }
    }

    return (
      record.excludedBeforeIssuanceSummary ?? {
        count: 0,
        amountUsd: 0,
        amountLkr: null,
      }
    );
  })();

  return (
    <>
      <div className="space-y-6">
        <Link
          href={basePath}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Petty Cash
        </Link>

        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="mb-4 flex h-11 w-full max-w-md rounded-lg bg-slate-100 p-1">
            <TabsTrigger
              value="overview"
              className="flex-1 rounded-md px-4 py-2 text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger
              value="candidates"
              className="flex-1 rounded-md px-4 py-2 text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm disabled:opacity-50"
              disabled={!hasBatch}
            >
              {isDependantBatch
                ? "Dependants"
                : record.workOrderType === "RV" || (record.workOrderType === "HCU" && record.hcuBatch?.batchType === "EMPLOYEE")
                  ? "Employees"
                  : "Candidates"}
              {isDependantBatch && landingEndorsementData && (
                <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 py-0.5 text-xs font-semibold text-slate-600">
                  {landingEndorsementData.items.length}
                </span>
              )}
              {!isDependantBatch && hasBatch && batchData && (
                <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 py-0.5 text-xs font-semibold text-slate-600">
                  {batchData.count}
                </span>
              )}
              {!isDependantBatch && hasBatch && !batchData && record.workOrderType === "HCU" && record.hcuBatch?.batchType === "EMPLOYEE" && landingEndorsementData && (
                <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 py-0.5 text-xs font-semibold text-slate-600">
                  {landingEndorsementData.items.filter(item => !item.relationWithCandidate).length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-0 space-y-6">
            {/* Detail Card */}
            <div className="relative rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">
                    {record.pettyCashRefNo}
                  </h1>
                  <p className="text-gray-600 mt-1">Petty Cash Request</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(
                      record.status,
                    )}`}
                  >
                    {record.status.replace(/_/g, " ")}
                  </span>
                  {financialStatus && (
                    <span
                      className={`inline-flex px-3 py-1 rounded-full text-sm font-semibold ${financialStatus.className}`}
                    >
                      {financialStatus.label}
                    </span>
                  )}
                  {(record.workOrderType === "LE" ||
                    record.workOrderType === "HCU" ||
                    record.workOrderType === "RV") && (
                      <div className="relative">
                        <button
                          onClick={() =>
                            setExportMenuOpenOverview((open) => !open)
                          }
                          disabled={exportLoading}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-sm"
                        >
                          {exportLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          {exportLoading ? "Exporting..." : "Export"}
                        </button>
                        {exportMenuOpenOverview && (
                          <div className="absolute right-0 mt-2 w-40 rounded-md border bg-white shadow-md z-20">
                            <button
                              className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100"
                              onClick={async () => {
                                setExportMenuOpenOverview(false);
                                setExportLoading(true);
                                try {
                                  const excelFn =
                                    record.workOrderType === "HCU"
                                      ? exportPettyCashHcuWorkOrder
                                      : record.workOrderType === "RV"
                                        ? exportPettyCashRvWorkOrder
                                        : exportPettyCashLandingEndorsement;
                                  await excelFn(id);
                                } finally {
                                  setExportLoading(false);
                                }
                              }}
                            >
                              Excel (.xlsx)
                            </button>
                            <button
                              className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100"
                              onClick={async () => {
                                setExportMenuOpenOverview(false);
                                setExportLoading(true);
                                try {
                                  const pdfFn =
                                    record.workOrderType === "HCU"
                                      ? exportPettyCashHcuWorkOrderPdf
                                      : record.workOrderType === "RV"
                                        ? exportPettyCashRvWorkOrderPdf
                                        : exportPettyCashLandingEndorsementPdf;
                                  await pdfFn(id);
                                } finally {
                                  setExportLoading(false);
                                }
                              }}
                            >
                              PDF (.pdf)
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                </div>
              </div>

              {/* Recalculation Deduction Alert */}
              {excludedSummary.count > 0 && (
                <div className="mb-6 rounded-lg border border-orange-200 bg-orange-50/70 p-4 flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-orange-600 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-semibold text-orange-900">
                      Recalculation: {excludedSummary.count}{" "}
                      {excludedSummary.count === 1 ? "candidate" : "candidates"} excluded before issuance
                    </p>
                    <p className="text-orange-700 mt-0.5">
                      Total deducted during recalculation:{" "}
                      <span className="font-semibold text-orange-900">
                        USD {formatAmount(excludedSummary.amountUsd)}
                      </span>
                      {excludedSummary.amountLkr !== null && (
                        <span className="text-orange-800">
                          {" "}
                          (LKR {formatAmount(excludedSummary.amountLkr)})
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-slate-100">
                    <IndianRupee className="h-5 w-5 text-slate-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Amount (LKR)</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {formatAmount(record.amountLkr)}
                    </p>
                  </div>
                </div>

                {record.amountUsd != null && Number(record.amountUsd) > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-green-50">
                      <DollarSign className="h-5 w-5 text-green-600" />
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Amount (USD)</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {formatAmount(record.amountUsd)}
                      </p>
                    </div>
                  </div>
                )}

                {record.fxRate && (
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-blue-50">
                      <TrendingUp className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">FX Rate (USD → LKR)</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {formatAmount(record.fxRate.rate)}
                      </p>
                      <p className="text-xs text-gray-400">
                        {new Date(record.fxRate.uploadedAt).toLocaleString(
                          "en-US",
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </p>
                    </div>
                  </div>
                )}
                {batchData &&
                  batchData.count > 0 &&
                  (() => {
                    const totalPeople = batchData.candidates.reduce(
                      (acc, c) => acc + c.personCount,
                      0,
                    );
                    const totalUsd = batchData.candidates.reduce(
                      (acc, c) => acc + c.totalUsd,
                      0,
                    );
                    const hasLkr = batchData.candidates.some(
                      (c) => c.totalLkr !== null,
                    );
                    const totalLkr = hasLkr
                      ? batchData.candidates.reduce(
                        (acc, c) => acc + (c.totalLkr ?? 0),
                        0,
                      )
                      : null;
                    const remainingUsd = Number(record.amountUsd ?? 0) - totalUsd;
                    const remainingLkr =
                      totalLkr !== null
                        ? Number(record.amountLkr) - totalLkr
                        : null;
                    return (
                      <>
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-red-50">
                            <TrendingDown className="h-5 w-5 text-red-500" />
                          </div>
                          <div>
                            <p className="text-sm text-gray-500">
                              Total Deduction ({totalPeople}{" "}
                              {totalPeople === 1 ? "person" : "people"})
                            </p>
                            <p className="text-lg font-semibold text-red-600">
                              − USD {formatAmount(totalUsd)}
                            </p>
                            {totalLkr !== null && (
                              <p className="text-xs text-red-400">
                                − LKR {formatAmount(totalLkr)}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-emerald-50">
                            <Wallet className="h-5 w-5 text-emerald-600" />
                          </div>
                          <div>
                            <p className="text-sm text-gray-500">
                              Remaining Balance
                            </p>
                            <p className="text-lg font-semibold text-emerald-700">
                              USD {formatAmount(remainingUsd)}
                            </p>
                            {remainingLkr !== null && (
                              <p className="text-xs text-emerald-500">
                                LKR {formatAmount(remainingLkr)}
                              </p>
                            )}
                          </div>
                        </div>
                      </>
                    );
                  })()}

                {excludedSummary.count > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-orange-50">
                      <UserX className="h-5 w-5 text-orange-600" />
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">
                        Excluded Before Issuance ({excludedSummary.count}{" "}
                        {excludedSummary.count === 1 ? "person" : "people"})
                      </p>
                      <p className="text-lg font-semibold text-orange-600">
                        − USD {formatAmount(excludedSummary.amountUsd)}
                      </p>
                      {excludedSummary.amountLkr !== null && (
                        <p className="text-xs text-orange-500">
                          − LKR {formatAmount(excludedSummary.amountLkr)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-slate-100">
                    <FileText className="h-5 w-5 text-slate-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Work Order Type</p>
                    <p className="text-lg font-medium text-gray-900">
                      {record.workOrderType}
                    </p>
                  </div>
                </div>

                {(() => {
                  const division =
                    record.leBatch?.division ??
                    record.hcuBatch?.division ??
                    record.rvBatch?.division;
                  return division ? (
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-purple-50">
                        <Building2 className="h-5 w-5 text-purple-600" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Division</p>
                        <p className="text-lg font-medium text-gray-900">
                          {division.companyName}
                        </p>
                        <p className="text-xs text-gray-400">
                          {division.productCode}
                        </p>
                      </div>
                    </div>
                  ) : null;
                })()}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-slate-100">
                    <Calendar className="h-5 w-5 text-slate-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Created</p>
                    <p className="text-lg font-medium text-gray-900">
                      {new Date(record.createdAt).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              </div>

              {/* Approval Trail + Action History */}
              {record.approvals && record.approvals.length > 0 && (
                <div className="mt-6 pt-6 border-t border-gray-100">

                  {/* Rejection Banner */}
                  {record.status === "REJECTED" && (
                    <div className="mb-5 flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200">
                      <XCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-red-700">Request Rejected</p>
                        <p className="text-xs text-red-600 mt-0.5">
                          This request has been rejected and returned to Visa Team for re-submission.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Side-by-side layout */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                    {/* LEFT: Approval Trail */}
                    <div className="bg-gray-50 rounded-2xl border border-gray-100 p-4">
                      <div className="flex items-center gap-2 mb-4">
                        <ShieldCheck className="h-4 w-4 text-indigo-500" />
                        <h4 className="text-sm font-semibold text-gray-800">Approval Trail</h4>
                        <span className="ml-auto text-xs text-gray-400 font-medium">
                          {record.approvals.filter((a) => a.status === "APPROVED").length}
                          {"/"}
                          {record.approvals.length} approved
                        </span>
                      </div>
                      <div className="relative">
                        <div className="absolute left-5 top-6 bottom-6 w-0.5 bg-gray-200 z-0" />
                        <div className="space-y-3 relative z-10">
                          {record.approvals.map((approval) => {
                            const roleLabel =
                              approval.role === "VISA_TEAM"
                                ? "Visa Team"
                                : approval.role === "SENIOR_MANAGER_HR"
                                  ? "Senior Manager HR"
                                  : approval.role === "FINANCE"
                                    ? "Finance Team"
                                    : approval.role.replace(/_/g, " ");
                            const isPending = approval.status === "PENDING";
                            const isApproved = approval.status === "APPROVED";
                            const isRejected = approval.status === "REJECTED";
                            const stepRing = isApproved
                              ? "ring-emerald-200 bg-emerald-50"
                              : isRejected
                                ? "ring-red-200 bg-red-50"
                                : "ring-amber-200 bg-amber-50";
                            const cardBg = isApproved
                              ? "bg-white border-emerald-100"
                              : isRejected
                                ? "bg-white border-red-100"
                                : "bg-white border-amber-200";
                            const statusPill = isApproved
                              ? "bg-emerald-100 text-emerald-700"
                              : isRejected
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700";
                            const remarksBg = isRejected
                              ? "bg-red-50 text-red-700"
                              : isApproved
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700";
                            return (
                              <div key={approval.level} className="flex items-start gap-3">
                                <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ring-2 z-10 ${stepRing}`}>
                                  {isApproved && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                                  {isRejected && <XCircle className="h-4 w-4 text-red-500" />}
                                  {isPending && <Clock className="h-4 w-4 text-amber-500" />}
                                </div>
                                <div className={`flex-1 rounded-xl border p-3 ${cardBg}`}>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-gray-400 uppercase tracking-wide">
                                      Step {approval.level}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusPill}`}>
                                      {approval.status}
                                    </span>
                                  </div>
                                  <p className="text-sm font-semibold text-gray-800 mt-1">{roleLabel}</p>
                                  <p className="text-xs mt-1">
                                    {isPending && (
                                      <span className="text-amber-600 font-medium">Awaiting approval…</span>
                                    )}
                                    {isApproved && approval.approvedAt && (
                                      <span className="text-emerald-600">Approved on {formatDate(approval.approvedAt)}</span>
                                    )}
                                    {isRejected && approval.rejectedAt && (
                                      <span className="text-red-600">Rejected on {formatDate(approval.rejectedAt)}</span>
                                    )}
                                  </p>
                                  {approval.remarks && (
                                    <div className={`mt-2 px-2.5 py-1.5 rounded-lg text-xs ${remarksBg}`}>
                                      <span className="font-medium">Remarks: </span>{approval.remarks}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* RIGHT: Action History */}
                    <div className="bg-gray-50 rounded-2xl border border-gray-100 p-4">
                      <div className="flex items-center gap-2 mb-4">
                        <History className="h-4 w-4 text-gray-400" />
                        <p className="text-sm font-semibold text-gray-800">Action History</p>
                        <span className="ml-auto text-xs text-gray-400">
                          {record.approvalTransactions?.length ?? 0}{" "}
                          {(record.approvalTransactions?.length ?? 0) === 1 ? "event" : "events"}
                        </span>
                      </div>
                      {(!record.approvalTransactions || record.approvalTransactions.length === 0) && (
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                          <History className="h-8 w-8 text-gray-200 mb-2" />
                          <p className="text-sm text-gray-400">No actions yet</p>
                          <p className="text-xs text-gray-300 mt-0.5">
                            Actions will appear here as approvers review this request.
                          </p>
                        </div>
                      )}
                      {record.approvalTransactions && record.approvalTransactions.length > 0 && (
                        <div className="overflow-y-auto max-h-[calc(3*5.5rem)] pr-1 scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent">
                          <div className="relative">
                            <div className="absolute left-3.5 top-4 bottom-4 w-px bg-gray-200 z-0" />
                            <div className="space-y-3 relative z-10">
                              {record.approvalTransactions.map((tx) => {
                                const roleLbl =
                                  tx.role === "VISA_TEAM"
                                    ? "Visa Team"
                                    : tx.role === "SENIOR_MANAGER_HR"
                                      ? "Senior Manager HR"
                                      : "Finance Team";
                                const isApprovedTx = tx.action === "APPROVED";
                                const dotRing = isApprovedTx ? "ring-emerald-200" : "ring-red-200";
                                const cardBorder = isApprovedTx ? "border-emerald-100" : "border-red-100";
                                const roleColor = isApprovedTx ? "text-emerald-800" : "text-red-700";
                                const actionColor = isApprovedTx ? "text-emerald-600" : "text-red-500";
                                const pillBg = isApprovedTx ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700";
                                const remarksBg = isApprovedTx ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700";
                                return (
                                  <div key={tx.id} className="flex items-start gap-3">
                                    <div className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center ring-2 bg-white z-10 ${dotRing}`}>
                                      {isApprovedTx
                                        ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                        : <XCircle className="h-3.5 w-3.5 text-red-500" />
                                      }
                                    </div>
                                    <div className={`flex-1 rounded-xl border px-3.5 py-3 text-sm bg-white ${cardBorder}`}>
                                      <div className="flex items-start justify-between gap-2 flex-wrap">
                                        <div>
                                          <span className={`font-semibold ${roleColor}`}>{roleLbl}</span>
                                          <span className={`ml-1 text-xs ${actionColor}`}>
                                            {isApprovedTx ? "approved" : "rejected"}
                                          </span>
                                        </div>
                                        <span className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold ${pillBg}`}>
                                          Level {tx.level}
                                        </span>
                                      </div>
                                      {tx.actedByUser && (
                                        <p className="text-xs text-gray-600 mt-0.5 font-medium">
                                          {tx.actedByUser.name ?? "—"}
                                          <span className="ml-1 text-gray-400 font-normal">
                                            · {tx.actedByUser.role.replace(/_/g, " ")}
                                          </span>
                                        </p>
                                      )}
                                      <p className="text-xs text-gray-400 mt-1">
                                        {new Date(tx.actedAt).toLocaleString("en-US", {
                                          month: "short",
                                          day: "numeric",
                                          year: "numeric",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}
                                      </p>
                                      {tx.remarks && (
                                        <div className={`mt-2 px-2.5 py-1.5 rounded-lg text-xs ${remarksBg}`}>
                                          <span className="font-medium">Remarks: </span>{tx.remarks}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                </div>
              )}

              {(record.receivedBy || record.issuedAt || record.settledAt) && (
                <div className="mt-6 pt-6 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {record.receivedBy && (
                    <div>
                      <p className="text-sm text-gray-500">Received By</p>
                      <p className="font-medium">{record.receivedBy}</p>
                    </div>
                  )}
                  {record.issuedAt && (
                    <div>
                      <p className="text-sm text-gray-500">Issued At</p>
                      <p className="font-medium">{formatDate(record.issuedAt)}</p>
                    </div>
                  )}
                  {record.settledAt && (
                    <div>
                      <p className="text-sm text-gray-500">Settled At</p>
                      <p className="font-medium">{formatDate(record.settledAt)}</p>
                    </div>
                  )}
                  {returnedAmount && (
                    <div>
                      <p className="text-sm text-gray-500">Returned Amount (LKR)</p>
                      <p className="font-medium text-emerald-700">
                        {formatAmount(returnedAmount.totalReturned)}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {(record.status === "ISSUED" || record.status === "SETTLED") && (
                <div className="absolute bottom-4 right-4 flex items-center gap-2">
                  {isFinance && record.status === "ISSUED" && record.workOrderType === "LE" && financialStatus?.label === "RETURN CLEARED" && (
                    <button
                      onClick={() => setSettleConfirm(true)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 active:scale-[0.98] transition-all duration-200"
                    >
                      Settle &amp; Close
                    </button>
                  )}
                  {isFinance && record.status === "ISSUED" && record.workOrderType === "LE" && financialStatus?.label !== "RETURN CLEARED" && (
                    <button
                      onClick={() => { setAdjAmount(Math.max(0, remainingBalance).toFixed(2)); setAdjOpen(true); }}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 text-white text-sm font-medium hover:bg-slate-800 active:scale-[0.98] transition-all duration-200"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      Adjustment
                    </button>
                  )}
                  <button
                    onClick={viewTrustReceipt}
                    disabled={viewingReceipt}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 active:scale-[0.98] transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {viewingReceipt ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Receipt className="h-4 w-4" />
                    )}
                    {viewingReceipt ? "Generating..." : "View Receipt"}
                  </button>
                </div>
              )}
            </div>

            {/* Approval actions - show when PENDING, or REJECTED for visa team re-approval */}
            {(record.status === "PENDING" || (record.status === "REJECTED" && isVisaTeam)) && (
              <PettyCashActions
                pettyCashId={id}
                approvals={record.approvals}
                onSuccess={() => {
                  getPettyCashById(id).then(setRecord);
                }}
              />
            )}

            {/* Financial breakdown chart */}
            {batchData &&
              batchData.count > 0 &&
              (() => {
                const deducted = batchData.candidates.reduce(
                  (acc, c) => acc + c.totalUsd,
                  0,
                );
                const remaining = Math.max(
                  0,
                  Number(record.amountUsd ?? 0) - deducted,
                );
                const chartData = [
                  { name: "Deducted", value: Number(deducted.toFixed(2)) },
                  { name: "Remaining", value: Number(remaining.toFixed(2)) },
                ];
                const COLORS = ["#ef4444", "#10b981"];
                return (
                  <div className="rounded-xl border border-gray-200 bg-white shadow-sm p-5">
                    <h3 className="font-semibold text-gray-900 mb-4 text-sm">
                      USD Breakdown
                    </h3>
                    <div className="flex items-center gap-6">
                      <div className="w-36 h-36 shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={chartData}
                              cx="50%"
                              cy="50%"
                              innerRadius={40}
                              outerRadius={62}
                              paddingAngle={3}
                              dataKey="value"
                            >
                              {chartData.map((_, i) => (
                                <Cell key={i} fill={COLORS[i]} />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(value) => [
                                `USD ${Number(value ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
                                "",
                              ]}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="flex flex-col gap-3 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full bg-red-500 shrink-0" />
                          <div>
                            <p className="text-gray-500 text-xs">Deducted</p>
                            <p className="font-semibold text-gray-900">
                              USD{" "}
                              {deducted.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                          <div>
                            <p className="text-gray-500 text-xs">Remaining</p>
                            <p className="font-semibold text-gray-900">
                              USD{" "}
                              {remaining.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full bg-gray-200 shrink-0" />
                          <div>
                            <p className="text-gray-500 text-xs">Total Issued</p>
                            <p className="font-semibold text-gray-900">
                              USD{" "}
                              {Number(record.amountUsd ?? 0).toLocaleString(
                                "en-US",
                                {
                                  minimumFractionDigits: 2,
                                },
                              )}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
          </TabsContent>

          <TabsContent value="candidates" className="mt-0">
            <>
            {/* VP Work Order Landing Endorsement format (primary when available) */}
            {landingEndorsementLoading ? (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <Loader2 className="h-10 w-10 animate-spin mx-auto text-gray-400" />
                <p className="text-sm text-gray-500 mt-2">Loading candidate data...</p>
              </div>
            ) : landingEndorsementData ? (
              <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                <div className="p-6">
                  <h3 className="text-lg font-bold text-gray-900 text-center mb-6 border-b border-gray-200 pb-4">
                    {landingEndorsementData.workOrderType === "HCU"
                      ? "VP Work Order - Health Check up"
                      : landingEndorsementData.workOrderType === "RV"
                        ? "VP Work Order - Residence Visa"
                        : "VP Work Order Landing Endorsement"}
                  </h3>

                  {/* Header section - two columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1 mb-6">
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[140px]">REF NO.:</span>
                        <span className="text-sm font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                          {landingEndorsementData.refNumber}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[140px]">CONTACT PERSON:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.contactPerson || "—"}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[140px]">EMAIL:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.email || "—"}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[140px]">PHONE NUMBER:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.phoneNumber || "—"}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[140px]">BANK:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.bank || "—"}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[140px]">CUSTOMER NAME:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.customerName || "—"}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[140px]">CUSTOMER LOCATION:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.customerLocation || "—"}</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[120px]">DATE:</span>
                        <span className="text-sm text-gray-900">
                          {landingEndorsementData.date
                            ? new Date(landingEndorsementData.date).toLocaleDateString("en-US")
                            : "—"}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[120px]">CLIENT CODE:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.clientCode || "—"}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[120px]">CLIENT DIVISION:</span>
                        <span className="text-sm text-gray-900">{landingEndorsementData.clientDivision || "—"}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[120px]">CURRENCY:</span>
                        <span className="text-sm font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded w-fit">
                          {landingEndorsementData.currency || "USD"}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <span className="text-sm font-semibold text-gray-600 min-w-[120px]">Description:</span>
                        <span className="text-sm font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded w-fit">
                          {landingEndorsementData.description || "Landing Endorsement"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Table */}
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="py-3 px-4 text-left font-semibold text-gray-700">S#</th>
                          {landingEndorsementData.workOrderType === "RV" ? (
                            <>
                              <th className="py-3 px-4 text-left font-semibold text-gray-700">
                                Landing Endorsement WO Num
                              </th>
                              <th className="py-3 px-4 text-left font-semibold text-gray-700">
                                Previous WO # HC
                              </th>
                            </>
                          ) : (
                            <th className="py-3 px-4 text-left font-semibold text-gray-700">
                              {landingEndorsementData.workOrderType === "HCU"
                                ? "Landing Endorsement WO Num"
                                : "Request Number"}
                            </th>
                          )}
                          <th className="py-3 px-4 text-left font-semibold text-gray-700">Name</th>
                          <th className="py-3 px-4 text-left font-semibold text-gray-700">PP Num</th>
                          <th className="py-3 px-4 text-right font-semibold text-gray-700">Amount</th>
                          <th className="py-3 px-4 text-left font-semibold text-gray-700">GL Code</th>
                          <th className="py-3 px-4 text-left font-semibold text-gray-700">
                            Petty Cash Remark
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {landingEndorsementData.items.map((item, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2.5 px-4 text-gray-700">{idx + 1}</td>
                            {landingEndorsementData.workOrderType === "RV" ? (
                              <>
                                <td className="py-2.5 px-4">
                                  <span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded text-xs font-medium">
                                    {item.landingEndorsementWoNum || "—"}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded text-xs font-medium">
                                    {item.previousWoHc || "—"}
                                  </span>
                                </td>
                              </>
                            ) : (
                              <td className="py-2.5 px-4">
                                <span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded text-xs font-medium">
                                  {item.requestNumber || "—"}
                                </span>
                              </td>
                            )}
                            <td className="py-2.5 px-4 text-gray-900">{item.name || "—"}</td>
                            <td className="py-2.5 px-4 text-gray-700">{item.passportNumber || "—"}</td>
                            <td className="py-2.5 px-4 text-right">
                              <span className="font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                                ${Number(item.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                              </span>
                            </td>
                            <td className="py-2.5 px-4">
                              <span className="font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                                {item.glCode || "—"}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              {(() => {
                                const remark =
                                  item.pettyCashRemarkType ||
                                  (item as any).pettycashRemark;
                                if (!remark) {
                                  return (
                                    <span className="text-sm text-gray-400">—</span>
                                  );
                                }
                                const style =
                                  pettyCashRemarkStyles[remark] ||
                                  "bg-gray-50 text-gray-700 border-gray-200";
                                const label = String(remark).replace(/_/g, " ");

                                return (
                                  <Badge
                                    variant="outline"
                                    className={`${style} text-xs font-medium capitalize`}
                                  >
                                    {label.toLowerCase()}
                                  </Badge>
                                );
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Export button */}
                  <div className="mt-6 flex justify-end">
                    <button
                      onClick={async () => {
                        setExportLoading(true);
                        try {
                          const exportFn =
                            record.workOrderType === "HCU"
                              ? exportPettyCashHcuWorkOrder
                              : record.workOrderType === "RV"
                                ? exportPettyCashRvWorkOrder
                                : exportPettyCashLandingEndorsement;
                          await exportFn(id);
                        } catch {
                          // silently fail or could add toast
                        } finally {
                          setExportLoading(false);
                        }
                      }}
                      disabled={exportLoading}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      {exportLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      {exportLoading ? "Exporting..." : "Export"}
                    </button>
                  </div>
                </div>
              </div>
            ) : !landingEndorsementData && !batchData && hasBatch ? (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <p className="text-sm text-gray-500">Failed to load candidate data.</p>
              </div>
            ) : batchData &&
            (() => {
              type FlatItem =
                | {
                  kind: "candidate";
                  candidate: (typeof batchData.candidates)[0];
                }
                | {
                  kind: "dependant";
                  visa: (typeof batchData.candidates)[0]["visaImmigration"][0];
                  candidateName: string;
                  amountUsd: number;
                  amountLkr: number | null;
                };

              const isLeBatch = record.workOrderType === "LE";
              const allItems: FlatItem[] = batchData.candidates.flatMap((c) => [
                { kind: "candidate" as const, candidate: c },
                ...(isLeBatch ? [] : (c.visaImmigration ?? []).map((v) => ({
                  kind: "dependant" as const,
                  visa: v,
                  candidateName: c.fullName,
                  amountUsd: v.amountUsd,
                  amountLkr: v.amountLkr,
                }))),
              ]);

              const totalCount = allItems.length;
              const dependantCount = allItems.filter(
                (i) => i.kind === "dependant",
              ).length;
              const tableTotalUsd = allItems.reduce(
                (acc, i) =>
                  acc +
                  (i.kind === "candidate" ? i.candidate.amountUsd : i.amountUsd),
                0,
              );
              const tableTotalLkr = allItems.some(
                (i) =>
                  (i.kind === "candidate"
                    ? i.candidate.amountLkr
                    : i.amountLkr) !== null,
              )
                ? allItems.reduce(
                  (acc, i) =>
                    acc +
                    ((i.kind === "candidate"
                      ? i.candidate.amountLkr
                      : i.amountLkr) ?? 0),
                  0,
                )
                : null;

              return (
                <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                  {/* Table header */}
                  <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-gray-900">
                        {record.workOrderType === "HCU"
                          ? "HCU Candidates & Details"
                          : record.workOrderType === "LE"
                            ? "LE Candidates & Details"
                            : "Payment Slip Candidates"}
                      </h3>
                      <p className="text-sm text-gray-500 mt-0.5">
                        {batchData.count} candidate
                        {batchData.count !== 1 ? "s" : ""}
                        {dependantCount > 0 && (
                          <span className="ml-1 text-violet-600 font-medium">
                            · {dependantCount} dependant
                            {dependantCount !== 1 ? "s" : ""}
                          </span>
                        )}
                        {batchData.slipCount > 0 && (
                          <span className="ml-1 text-blue-600 font-medium">
                            · {batchData.slipCount} with slip
                            {batchData.slipCount !== 1 ? "s" : ""}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-gray-500">Total Deduction</p>
                      <p className="font-semibold text-gray-900">
                        USD {formatAmount(tableTotalUsd)}
                      </p>
                      {tableTotalLkr !== null && (
                        <p className="text-xs text-gray-500">
                          LKR {formatAmount(tableTotalLkr)}
                        </p>
                      )}
                    </div>
                  </div>

                  {totalCount === 0 ? (
                    <div className="px-6 py-10 text-center text-sm text-gray-400">
                      No candidates found for this batch.
                    </div>
                  ) : (
                    (() => {
                      const totalPages = Math.ceil(
                        totalCount / CANDIDATES_PER_PAGE,
                      );
                      const paginated = allItems.slice(
                        (candidatePage - 1) * CANDIDATES_PER_PAGE,
                        candidatePage * CANDIDATES_PER_PAGE,
                      );
                      const start = (candidatePage - 1) * CANDIDATES_PER_PAGE;
                      const entryColor: Record<string, string> = {
                        LE: "bg-blue-100 text-blue-700",
                        ENTRY_VISA: "bg-purple-100 text-purple-700",
                        POEA: "bg-emerald-100 text-emerald-700",
                      };
                      return (
                        <>
                          {/* Column headers */}
                          <div className="grid grid-cols-12 px-6 py-2 bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                            <div className="col-span-1">#</div>
                            <div className="col-span-3">Name</div>
                            <div className="col-span-3">Passport</div>
                            <div className="col-span-2">Type / Relation</div>
                            <div className="col-span-2 text-right">Amount</div>
                            <div className="col-span-1 text-center">Slip</div>
                          </div>

                          {/* Scrollable rows */}
                          <div className="max-h-96 overflow-y-auto">
                            {paginated.map((item, idx) => {
                              const rowNum = start + idx + 1;
                              if (item.kind === "candidate") {
                                const candidate = item.candidate;
                                const isViewing = viewingSlipId === candidate.id;
                                return (
                                  <div
                                    key={`c-${candidate.id}`}
                                    className="grid grid-cols-12 items-center px-6 py-3 border-b border-gray-50 hover:bg-blue-50/40 transition-colors cursor-default"
                                  >
                                    <div className="col-span-1">
                                      <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-xs font-medium flex items-center justify-center">
                                        {rowNum}
                                      </span>
                                    </div>
                                    <div className="col-span-3">
                                      <p className="text-sm font-medium text-gray-900 truncate">
                                        {candidate.fullName}
                                      </p>
                                      {candidate.employeeId && (
                                        <p className="text-xs text-gray-500 truncate">
                                          {candidate.employeeId}
                                        </p>
                                      )}
                                      {candidate.pettyCashRemarkType && (
                                        <Badge
                                          variant="outline"
                                          className={`${pettyCashRemarkStyles[candidate.pettyCashRemarkType] || "bg-gray-50 text-gray-700 border-gray-200"} text-[10px] font-medium capitalize mt-1`}
                                        >
                                          {candidate.pettyCashRemarkType.replace(/_/g, " ").toLowerCase()}
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="col-span-3">
                                      <span className="inline-block text-xs text-gray-500 bg-gray-100 rounded px-1.5 py-0.5">
                                        {candidate.nicOrPassport}
                                      </span>
                                    </div>
                                    <div className="col-span-2">
                                      {candidate.entryType ? (
                                        <span
                                          className={`inline-block text-xs font-medium rounded px-1.5 py-0.5 ${entryColor[candidate.entryType] ?? "bg-gray-100 text-gray-600"}`}
                                        >
                                          {candidate.entryType.replace("_", " ")}
                                        </span>
                                      ) : (
                                        <span className="text-xs text-gray-400">
                                          —
                                        </span>
                                      )}
                                    </div>
                                    <div className="col-span-2 text-right">
                                      <p className="text-sm font-semibold text-gray-900">
                                        USD {formatAmount(candidate.amountUsd)}
                                      </p>
                                      {candidate.amountLkr !== null && (
                                        <p className="text-xs text-gray-400">
                                          LKR {formatAmount(candidate.amountLkr)}
                                        </p>
                                      )}
                                    </div>
                                    <div className="col-span-1 flex justify-center">
                                      {candidate.paymentSlip ? (
                                        <button
                                          onClick={() =>
                                            viewPaymentSlip(
                                              candidate.id,
                                              candidate.paymentSlip!.fileKey,
                                            )
                                          }
                                          disabled={isViewing}
                                          title="View payment slip"
                                          className="p-1.5 rounded-md text-blue-600 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                        >
                                          {isViewing ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                          ) : (
                                            <Eye className="h-4 w-4" />
                                          )}
                                        </button>
                                      ) : (
                                        <span className="text-xs text-gray-300">
                                          —
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              } else {
                                const { visa, candidateName } = item;
                                const isViewing = viewingSlipId === visa.id;
                                return (
                                  <div
                                    key={`d-${visa.id}`}
                                    className="grid grid-cols-12 items-center pl-10 pr-6 py-2.5 border-b border-violet-50 bg-violet-50/40 hover:bg-violet-50/70 transition-colors cursor-default"
                                  >
                                    <div className="col-span-1">
                                      <span className="w-6 h-6 rounded-full bg-violet-100 text-violet-600 text-xs font-medium flex items-center justify-center">
                                        {rowNum}
                                      </span>
                                    </div>
                                    <div className="col-span-3">
                                      <p className="text-sm font-medium text-violet-800 truncate">
                                        {visa.passportFullName ?? "—"}
                                      </p>
                                      <p className="text-xs text-violet-400 truncate">
                                        ↳ {candidateName}
                                      </p>
                                    </div>
                                    <div className="col-span-3">
                                      {visa.passportNumber ? (
                                        <span className="inline-block text-xs text-violet-600 bg-violet-100 rounded px-1.5 py-0.5">
                                          {visa.passportNumber}
                                        </span>
                                      ) : (
                                        <span className="text-xs text-gray-400">
                                          —
                                        </span>
                                      )}
                                    </div>
                                    <div className="col-span-2">
                                      <span className="inline-block text-xs font-medium bg-violet-100 text-violet-700 rounded px-1.5 py-0.5">
                                        {visa.relationWithCandidate}
                                      </span>
                                    </div>
                                    <div className="col-span-2 text-right">
                                      <p className="text-sm font-semibold text-violet-800">
                                        USD {formatAmount(item.amountUsd)}
                                      </p>
                                      {item.amountLkr !== null && (
                                        <p className="text-xs text-violet-400">
                                          LKR {formatAmount(item.amountLkr)}
                                        </p>
                                      )}
                                    </div>
                                    <div className="col-span-1 flex justify-center">
                                      {visa.documents &&
                                        visa.documents.length > 0 ? (
                                        <button
                                          onClick={() =>
                                            viewPaymentSlip(
                                              visa.id,
                                              visa.documents[0].fileKey,
                                            )
                                          }
                                          disabled={isViewing}
                                          title={`View ${visa.passportFullName ?? visa.relationWithCandidate}'s document`}
                                          className="p-1.5 rounded-md text-violet-600 hover:bg-violet-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                        >
                                          {isViewing ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                          ) : (
                                            <Eye className="h-4 w-4" />
                                          )}
                                        </button>
                                      ) : (
                                        <span className="text-xs text-gray-300">
                                          —
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              }
                            })}
                          </div>

                          {/* Pagination inside table footer */}
                          <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between bg-gray-50">
                            <p className="text-xs text-gray-500">
                              Showing {start + 1}–
                              {Math.min(start + CANDIDATES_PER_PAGE, totalCount)}{" "}
                              of {totalCount} entries
                            </p>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() =>
                                  setCandidatePage((p) => Math.max(1, p - 1))
                                }
                                disabled={candidatePage === 1}
                                className="px-2.5 py-1 rounded-md border border-gray-200 text-gray-600 text-sm hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                ‹
                              </button>
                              {Array.from(
                                { length: totalPages },
                                (_, i) => i + 1,
                              ).map((page) => (
                                <button
                                  key={page}
                                  onClick={() => setCandidatePage(page)}
                                  className={`w-7 h-7 rounded-md border text-xs font-medium transition-colors ${page === candidatePage
                                    ? "bg-blue-600 border-blue-600 text-white"
                                    : "border-gray-200 text-gray-600 hover:bg-white"
                                    }`}
                                >
                                  {page}
                                </button>
                              ))}
                              <button
                                onClick={() =>
                                  setCandidatePage((p) =>
                                    Math.min(totalPages, p + 1),
                                  )
                                }
                                disabled={candidatePage === totalPages}
                                className="px-2.5 py-1 rounded-md border border-gray-200 text-gray-600 text-sm hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                ›
                              </button>
                            </div>
                          </div>
                        </>
                      );
                    })()
                  )}
                </div>
              );
            })()}
            {!batchData && hasBatch && !isDependantBatch && !(record.workOrderType === "HCU" && record.hcuBatch?.batchType === "EMPLOYEE") && (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <Loader2 className="h-10 w-10 animate-spin mx-auto text-gray-400" />
                <p className="text-sm text-gray-500 mt-2">Loading candidates...</p>
              </div>
            )}
            {!batchData && !hasBatch && (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <p className="text-sm text-gray-500">
                  No batch candidates for this work order type.
                </p>
              </div>
            )}
            </>
          </TabsContent>
        </Tabs>
      </div>

      {/* Adjustment Modal */}
      {adjOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="relative w-full max-w-md rounded-xl bg-white shadow-xl p-6">
              <button
                onClick={() => {
                  setAdjOpen(false);
                  setAdjAmount("");
                  setAdjRemarks("");
                }}
                className="absolute top-4 right-4 p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
              <h2 className="text-lg font-semibold text-gray-900 mb-1 flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-slate-600" />
                Record Adjustment
              </h2>
              <p className="text-sm text-gray-500 mb-5">
                Record a cash return or adjustment against this petty cash.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Amount (LKR) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={adjAmount}
                    disabled
                    className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Remarks <span className="text-gray-400">(optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={adjRemarks}
                    onChange={(e) => setAdjRemarks(e.target.value)}
                    placeholder="Reason for adjustment..."
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-transparent resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => {
                    setAdjOpen(false);
                    setAdjAmount("");
                    setAdjRemarks("");
                  }}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setAdjConfirmOpen(true)}
                  disabled={adjLoading || !adjAmount || Number(adjAmount) <= 0}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Save Adjustment
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Adjustment Confirmation Modal */}
      {adjConfirmOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="relative w-full max-w-sm rounded-xl bg-white shadow-xl p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-500" />
                Confirm Adjustment
              </h2>
              <p className="text-sm text-gray-600 mb-2">
                The current remaining balance is{" "}
                <span className="font-semibold text-gray-900">
                  LKR{" "}
                  {Number(adjAmount).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
                , which is not zero.
              </p>
              <p className="text-sm text-gray-500 mb-6">
                Recording this adjustment will mark the outstanding balance as
                returned. Are you sure you want to proceed?
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setAdjConfirmOpen(false)}
                  disabled={adjLoading}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAdjustment}
                  disabled={adjLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {adjLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {adjLoading ? "Saving..." : "Yes, Proceed"}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Settle Confirmation Modal */}
      {settleConfirm && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="relative w-full max-w-sm rounded-xl bg-white shadow-xl p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">
                Settle &amp; Close
              </h2>
              <p className="text-sm text-gray-500 mb-6">
                All returns are cleared. This will mark the petty cash as{" "}
                <span className="font-medium text-gray-700">SETTLED</span> and
                close the request. This action cannot be undone.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setSettleConfirm(false)}
                  disabled={settleLoading}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSettle}
                  disabled={settleLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {settleLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {settleLoading ? "Settling..." : "Confirm Settlement"}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
