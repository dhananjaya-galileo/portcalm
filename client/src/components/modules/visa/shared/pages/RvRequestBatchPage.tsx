"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileCheck,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import PaginationComponent from "../ui/PaginationComponent";
import { getRvRequestBatches, downloadRvRequestBatch, closeRvRequestBatch } from "@/api/visa-head";
import toast from "react-hot-toast";

type RvRequestBatch = {
  id: string;
  rvBatchId: string;
  requestNo?: string | null;
  type?: string | null;
  status?: string | null;
  createdAt?: string | null;
  items?: { length?: number } | unknown[];
  _count?: { items: number };
  rvBatch?: {
    batchType?: string | null;
    purpose?: string | null;
    division?: { id: string; companyName: string; productCode: string } | null;
    subdivision?: { id: string; lobName: string; lobCode: string } | null;
  } | null;
  [key: string]: unknown;
};

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;

function formatDate(val: string | null | undefined) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

export default function RvRequestBatchPage({
  basePath = "/visa/team",
  readOnly = false,
}: {
  basePath?: string;
  readOnly?: boolean;
}) {
  const [batches, setBatches] = useState<RvRequestBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [batchTypeFilter, setBatchTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [confirmBatch, setConfirmBatch] = useState<RvRequestBatch | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRvRequestBatches({
        page,
        limit,
        search: searchDebounced,
        status: statusFilter as "all" | "OPEN" | "CLOSED",
        batchType:
          batchTypeFilter === "all"
            ? undefined
            : (batchTypeFilter as "EMPLOYEE" | "DEPENDANT"),
      });
      const data =
        (res as { success?: boolean; data?: RvRequestBatch[] })?.data ?? res;
      const pagination = (
        res as {
          pagination?: { totalPages?: number; totalCount?: number };
        }
      )?.pagination;
      setBatches(Array.isArray(data) ? data : []);
      setTotalPages(pagination?.totalPages || 1);
      setTotalItems(pagination?.totalCount || 0);
    } catch {
      toast.error("Failed to load RV request batches");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchDebounced, statusFilter, batchTypeFilter]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const paginatedBatches = batches;

  const handleConfirmClose = useCallback(async () => {
    if (!confirmBatch) return;
    setClosingId(confirmBatch.id);
    setConfirmBatch(null);
    try {
      await closeRvRequestBatch(confirmBatch.id);
      toast.success("RV request batch closed successfully");
      fetchBatches();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to close batch",
      );
    } finally {
      setClosingId(null);
    }
  }, [confirmBatch, fetchBatches]);

  const handleDownload = useCallback(
    async (rvRequestBatchId: string, requestNo?: string | null) => {
      setDownloadingId(rvRequestBatchId);
      try {
        const blob = await downloadRvRequestBatch(rvRequestBatchId);
        if (!blob || blob.size === 0) {
          toast.error("No documents available to download");
          return;
        }
        const fileName = `rv-request-batch-${(requestNo || rvRequestBatchId).replace(/\//g, "_")}.zip`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success("Download started");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to download batch",
        );
      } finally {
        setDownloadingId(null);
      }
    },
    [],
  );

  const getItemCount = (b: RvRequestBatch) => {
    if (b._count?.items != null) return b._count.items;
    if (Array.isArray(b.items)) return b.items.length;
    return 0;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-gradient-to-r from-violet-50/80 to-slate-50/80 px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/20">
                <FileCheck className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  RV Request Batches
                </h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  View and download RV request batches.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchBatches}
              disabled={loading}
              className="gap-2 shrink-0"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
          <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search by request no..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[140px]">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="OPEN">OPEN</SelectItem>
                <SelectItem value="CLOSED">CLOSED</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={batchTypeFilter}
              onValueChange={(v) => {
                setBatchTypeFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="EMPLOYEE">Employee</SelectItem>
                <SelectItem value="DEPENDANT">Dependant</SelectItem>
              </SelectContent>
            </Select>
            {(search || statusFilter !== "all" || batchTypeFilter !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setBatchTypeFilter("all");
                  setPage(1);
                }}
                className="shrink-0 text-slate-600 hover:text-slate-900"
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-violet-500" />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80">
                  <TableHead className="w-12">S.No</TableHead>
                  <TableHead>Request No</TableHead>
                  <TableHead>Division</TableHead>
                  <TableHead>Subdivision</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Employees</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedBatches.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={10}
                      className="py-12 text-center text-slate-500"
                    >
                      No RV request batches found.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedBatches.map((batch, index) => (
                    <TableRow key={batch.id} className="hover:bg-slate-50/50">
                      <TableCell className="text-sm text-slate-500">
                        {(page - 1) * limit + index + 1}
                      </TableCell>
                      <TableCell className="font-medium">
                        {batch.requestNo ?? "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-gray-900">{batch.rvBatch?.division?.companyName ?? "—"}</span>
                          {batch.rvBatch?.division?.productCode && (
                            <span className="text-xs text-gray-500">{batch.rvBatch.division.productCode}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-gray-900">{batch.rvBatch?.subdivision?.lobName ?? "—"}</span>
                          {batch.rvBatch?.subdivision?.lobCode && (
                            <span className="text-xs text-gray-500">{batch.rvBatch.subdivision.lobCode}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {batch.rvBatch?.batchType ? (
                          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                            {batch.rvBatch.batchType}
                          </Badge>
                        ) : "—"}
                      </TableCell>
                      <TableCell>
                        {batch.rvBatch?.purpose ? (
                          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                            {batch.rvBatch.purpose}
                          </Badge>
                        ) : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            batch.status === "APPROVED"
                              ? "default"
                              : batch.status === "OPEN"
                                ? "secondary"
                                : "outline"
                          }
                          className={
                            batch.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : batch.status === "OPEN"
                                ? "bg-amber-100 text-amber-800"
                                : ""
                          }
                        >
                          {batch.status ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell>{getItemCount(batch)}</TableCell>
                      <TableCell className="text-slate-600">
                        {formatDate(batch.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="outline" className="gap-1.5">
                              Actions
                              <ChevronDown className="h-3.5 w-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {(batch.id || batch.rvBatchId) && (
                              <DropdownMenuItem asChild>
                                <Link
                                  href={`${basePath}/rv-request-batch/view/${batch.id || batch.rvBatchId}?${new URLSearchParams({ ...(batch.requestNo ? { requestNo: batch.requestNo } : {}), ...(batch.rvBatch?.batchType ? { batchType: batch.rvBatch.batchType } : {}) }).toString()}`}
                                  className="flex items-center gap-2"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </Link>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() => handleDownload(batch.id, batch.requestNo)}
                              disabled={downloadingId === batch.id}
                              className="gap-2"
                            >
                              {downloadingId === batch.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                              Download
                            </DropdownMenuItem>
                            {batch.status !== "CLOSED" && !readOnly && (
                              <DropdownMenuItem
                                onClick={() => setConfirmBatch(batch)}
                                disabled={closingId === batch.id}
                                className="gap-2 text-red-600 focus:text-red-600 focus:bg-red-50"
                              >
                                {closingId === batch.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                Close
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            {totalItems > 0 && (
              <div className="border-t border-slate-100 px-4 py-3">
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={totalItems}
                  onPageChange={setPage}
                  onItemsPerPageChange={(v) => {
                    setLimit(v);
                    setPage(1);
                  }}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Close Confirmation Modal */}
      <Dialog open={!!confirmBatch} onOpenChange={(open) => { if (!open) setConfirmBatch(null); }}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              Close RV Request Batch
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <p className="text-sm text-gray-700">
              You are about to close batch{" "}
              <span className="font-semibold">{confirmBatch?.requestNo ?? ""}</span>.
              Please confirm that all of the following actions have been completed:
            </p>

            <ul className="space-y-2.5">
              <li className="flex items-start gap-2.5 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                <FileText className="mt-0.5 h-4 w-4 shrink-0" />
                <span>All required documents have been uploaded for each employee in this batch.</span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5 text-sm text-blue-800">
                <FileCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>General contracts have been generated and approved for all employees.</span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-green-100 bg-green-50 px-3 py-2.5 text-sm text-green-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Passports and documents have been handed over to the relevant employees.</span>
              </li>
            </ul>

            <p className="text-xs text-gray-500">
              Once closed, this batch cannot be reopened. Make sure everything is in order before proceeding.
            </p>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmBatch(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmClose}
              disabled={!!closingId}
              className="gap-2 bg-red-600 hover:bg-red-700 text-white"
            >
              {closingId ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Yes, Close Batch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
