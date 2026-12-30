"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2,
  FileText,
  Search,
  Filter,
  CheckCircle2,
  X,
  RefreshCw,
  Users,
  MoreVertical,
  Trash2,
  ArrowRightLeft,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import toast from "react-hot-toast";
import {
  getDieBatchEmployees,
  removeDieBatchEntry,
  moveDieBatchEntry,
  getOpenDieBatches,
} from "@/api/visa-head";
import PaginationComponent from "../ui/PaginationComponent";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;

interface DieEmployee {
  id?: string;
  dieRequestCandidateId: string;
  fullName?: string | null;
  employeeId?: string | null;
  nicOrPassport?: string | null;
  nationality?: string | null;
  email?: string | null;
  designation?: { title?: string } | null;
  hasLeCoverLetter?: boolean;
  hasPcecCoverLetter?: boolean;
  isPcecApproved?: boolean;
  isPcecHold?: boolean;
  isPcecRejected?: boolean;
  [key: string]: unknown;
}

const getInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join("");

interface Props {
  batchId: string;
  readOnly?: boolean;
  refreshKey?: number;
  onEntryChanged?: () => void;
}

export default function DieEmployeeBatchPage({ batchId, readOnly = false, refreshKey, onEntryChanged }: Props) {
  const [employees, setEmployees] = useState<DieEmployee[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [nationalityFilter, setNationalityFilter] = useState("all");

  // Remove from batch state
  const [removeTarget, setRemoveTarget] = useState<DieEmployee | null>(null);
  const [removeReason, setRemoveReason] = useState("");
  const [removing, setRemoving] = useState(false);

  // Move to another batch state
  const [moveTarget, setMoveTarget] = useState<DieEmployee | null>(null);
  const [openBatches, setOpenBatches] = useState<{ id: string; pcecRefNo: string; batchType: string }[]>([]);
  const [batchSearch, setBatchSearch] = useState("");
  const [targetBatchId, setTargetBatchId] = useState("");
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveConflict, setMoveConflict] = useState(false);
  const [keepCoverLetter, setKeepCoverLetter] = useState<"SOURCE" | "TARGET">("SOURCE");
  const [moveReason, setMoveReason] = useState("");

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDieBatchEmployees(batchId, page, limit);
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: { employees?: DieEmployee[]; totalCount?: number } }).data
          : null;
      setEmployees(Array.isArray(raw?.employees) ? raw!.employees! : []);
      setTotalCount(raw?.totalCount ?? 0);
    } catch {
      setEmployees([]);
      setTotalCount(0);
      toast.error("Failed to load batch employees");
    } finally {
      setLoading(false);
    }
  }, [batchId, page, limit, refreshKey]);

  useEffect(() => { fetchEmployees(); }, [fetchEmployees]);
  useEffect(() => { setPage(1); }, [search, nationalityFilter]);

  const availableNationalities = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => e.nationality && set.add(e.nationality));
    return Array.from(set).sort();
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    let list = employees;
    const searchLower = search.toLowerCase().trim();
    if (searchLower) {
      list = list.filter(
        (e) =>
          (e.fullName ?? "").toLowerCase().includes(searchLower) ||
          (e.employeeId ?? "").toLowerCase().includes(searchLower) ||
          (e.nicOrPassport ?? "").toLowerCase().includes(searchLower) ||
          (e.email ?? "").toLowerCase().includes(searchLower),
      );
    }
    if (nationalityFilter !== "all") {
      list = list.filter((e) => e.nationality === nationalityFilter);
    }
    return list;
  }, [employees, search, nationalityFilter]);

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const activeFiltersCount = (search ? 1 : 0) + (nationalityFilter !== "all" ? 1 : 0);

  const clearFilters = () => {
    setSearch("");
    setNationalityFilter("all");
    setPage(1);
  };

  const handleOpenRemove = (item: DieEmployee) => {
    setRemoveTarget(item);
    setRemoveReason("");
  };

  const handleRemoveConfirm = async () => {
    if (!removeTarget) return;
    const eId = removeTarget.id ?? removeTarget.dieRequestCandidateId;
    if (!removeReason.trim()) {
      toast.error("Please enter a reason for removal");
      return;
    }
    setRemoving(true);
    try {
      const res = await removeDieBatchEntry(batchId, {
        employeeId: eId,
        reason: removeReason.trim(),
      });
      if (res?.success) {
        toast.success("Employee removed from batch and cover letter detached");
        setRemoveTarget(null);
        setRemoveReason("");
        fetchEmployees();
        onEntryChanged?.();
      } else {
        toast.error(res?.message || "Failed to remove employee");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove employee");
    } finally {
      setRemoving(false);
    }
  };

  const handleOpenMove = async (item: DieEmployee) => {
    setMoveTarget(item);
    setTargetBatchId("");
    setBatchSearch("");
    setMoveReason("");
    setMoveConflict(false);
    setKeepCoverLetter("SOURCE");
    setLoadingBatches(true);
    try {
      const res = await getOpenDieBatches("EMPLOYEE");
      if (res?.success && Array.isArray(res?.data)) {
        setOpenBatches(res.data.filter((b) => b.id !== batchId));
      } else {
        setOpenBatches([]);
      }
    } catch {
      setOpenBatches([]);
      toast.error("Failed to load open batches");
    } finally {
      setLoadingBatches(false);
    }
  };

  const handleMoveConfirm = async () => {
    if (!moveTarget || !targetBatchId) {
      toast.error("Please select a target batch");
      return;
    }
    const eId = moveTarget.id ?? moveTarget.dieRequestCandidateId;
    setMoving(true);
    try {
      const res = await moveDieBatchEntry(batchId, {
        targetBatchId,
        employeeId: eId,
        keepCoverLetter: moveConflict ? keepCoverLetter : undefined,
        reason: moveReason.trim() || undefined,
      });

      if (res?.conflict) {
        setMoveConflict(true);
        toast("Target batch has a different PCEC document. Please choose which one to keep.");
        setMoving(false);
        return;
      }

      if (res?.success) {
        toast.success("Employee successfully moved to target batch");
        setMoveTarget(null);
        setTargetBatchId("");
        setMoveReason("");
        setMoveConflict(false);
        fetchEmployees();
        onEntryChanged?.();
      } else {
        toast.error(res?.message || "Failed to move employee");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to move employee");
    } finally {
      setMoving(false);
    }
  };

  const renderWoStatus = (item: DieEmployee) => {
    if (item.isPcecApproved) {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 font-medium text-xs">
          <CheckCircle2 className="h-3 w-3 text-emerald-600" />Approved
        </Badge>
      );
    }
    if (item.isPcecHold) {
      return (
        <Badge className="bg-amber-50 text-amber-700 border-amber-200 gap-1 font-medium text-xs">
          <Clock className="h-3 w-3 text-amber-600" />On Hold
        </Badge>
      );
    }
    if (item.isPcecRejected) {
      return (
        <Badge className="bg-red-50 text-red-700 border-red-200 gap-1 font-medium text-xs">
          <X className="h-3 w-3 text-red-600" />Rejected
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200 gap-1 font-medium text-xs">
        <Clock className="h-3 w-3 text-slate-400" />Pending
      </Badge>
    );
  };

  return (
    <div className="space-y-6 bg-white">
      <Card className="border border-slate-200 shadow-sm rounded-xl overflow-hidden">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 to-slate-50/80 px-6 py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Batch Employees</h2>
            </div>
            <Button variant="outline" size="sm" onClick={fetchEmployees} disabled={loading} className="gap-2 shrink-0">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search by name, email, employee ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-64 pl-9 border-slate-200"
              />
            </div>
            <Select value={nationalityFilter} onValueChange={setNationalityFilter}>
              <SelectTrigger className="h-9 w-40 border-slate-200">
                <Filter className="h-3.5 w-3.5 text-slate-500 mr-1.5" />
                <SelectValue placeholder="Nationality" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All nationalities</SelectItem>
                {availableNationalities.map((n) => (
                  <SelectItem key={n} value={n}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeFiltersCount > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 text-slate-600">
                <X className="h-4 w-4 mr-1" />Clear filters ({activeFiltersCount})
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
            </div>
          ) : (
            <>
              {filteredEmployees.length === 0 ? (
                <div className="p-12 flex flex-col items-center justify-center text-center">
                  <Users className="h-12 w-12 text-slate-300 mb-3" />
                  <p className="text-sm text-gray-600">No employees in this batch.</p>
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-[40px_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_60px] gap-4 px-4 py-3 border-b border-gray-200 text-sm font-medium text-gray-700 bg-slate-50/80">
                    <div className="text-gray-500">S.No</div>
                    <div>Employee</div>
                    <div>Designation</div>
                    <div>Nationality</div>
                    <div>WO Status</div>
                    <div>LE Cover Letter</div>
                    <div className="text-right">Actions</div>
                  </div>
                  {filteredEmployees.map((item, i) => {
                    return (
                      <div key={item.dieRequestCandidateId} className={`border-b border-slate-100 last:border-0 ${i % 2 === 1 ? "bg-gray-50" : ""}`}>
                        <div className="grid grid-cols-[40px_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_60px] gap-4 px-4 py-4 items-center">
                          <div className="text-sm text-slate-500 font-mono">{(page - 1) * limit + i + 1}</div>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10 border border-blue-100">
                              <AvatarFallback className="bg-blue-50 text-blue-600 font-medium">
                                {getInitials(item.fullName ?? "")}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-medium text-gray-900 text-sm">{item.fullName ?? "—"}</div>
                              <div className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                                <FileText className="h-3 w-3" />
                                {item.employeeId || item.nicOrPassport || "N/A"}
                              </div>
                            </div>
                          </div>
                          <div className="text-sm text-gray-700">{item.designation?.title || "—"}</div>
                          <div className="text-sm text-gray-600">{item.nationality ?? "—"}</div>
                          <div>{renderWoStatus(item)}</div>
                          <div>
                            {item.hasLeCoverLetter ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />Uploaded
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-amber-600 border-amber-300 bg-amber-50">Pending</Badge>
                            )}
                          </div>
                          <div className="flex items-center justify-end">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-500 hover:text-slate-700">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                  <DropdownMenuItem
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenMove(item);
                                    }}
                                    className="gap-2 cursor-pointer"
                                  >
                                    <ArrowRightLeft className="h-4 w-4 text-blue-600" />
                                    <span>Move to Batch</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenRemove(item);
                                    }}
                                    className="gap-2 cursor-pointer text-red-600 focus:text-red-700 focus:bg-red-50"
                                  >
                                    <Trash2 className="h-4 w-4 text-red-600" />
                                    <span>Remove from Batch</span>
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {totalCount > 0 && (
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={totalCount}
                  onPageChange={setPage}
                  onItemsPerPageChange={(v) => { setLimit(v); setPage(1); }}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Remove from DIE Batch Dialog */}
      <Dialog open={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="h-5 w-5" />
              Remove Employee from DIE Batch
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to remove <strong>{removeTarget?.fullName}</strong> from this DIE batch?
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <Label htmlFor="emp-remove-reason" className="text-sm font-medium">
              Reason for Removal <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="emp-remove-reason"
              placeholder="Explain why this employee was removed or selected by mistake..."
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              rows={3}
              className="resize-none text-sm"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRemoveTarget(null)} disabled={removing}>
              Cancel
            </Button>
            <Button
              onClick={handleRemoveConfirm}
              disabled={removing}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {removing ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Confirm Removal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move to another DIE Batch Dialog */}
      <Dialog open={!!moveTarget} onOpenChange={(open) => !open && setMoveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-indigo-600">
              <ArrowRightLeft className="h-5 w-5" />
              Move Employee to Another Batch
            </DialogTitle>
            <DialogDescription>
              Move <strong>{moveTarget?.fullName}</strong> to an open DIE batch.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Select Target Batch</Label>
              {loadingBatches ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading batches...
                </div>
              ) : openBatches.length === 0 ? (
                <p className="text-xs text-amber-600">No other open DIE batches found.</p>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      placeholder="Search open batches by PCEC Ref No..."
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 divide-y divide-slate-100">
                    {(() => {
                      const q = batchSearch.toLowerCase().trim();
                      const filtered = q
                        ? openBatches.filter((b) =>
                            (b.pcecRefNo || b.id).toLowerCase().includes(q),
                          )
                        : openBatches;
                      if (filtered.length === 0) {
                        return (
                          <p className="py-4 text-center text-xs text-slate-400">
                            No matching open batches
                          </p>
                        );
                      }
                      return filtered.map((b) => {
                        const selected = b.id === targetBatchId;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setTargetBatchId(b.id)}
                            className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                              selected
                                ? "bg-indigo-50 text-indigo-700 font-medium"
                                : "hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            <span>
                              {b.pcecRefNo || b.id.slice(0, 8)}{" "}
                              <span className="text-slate-400">({b.batchType})</span>
                            </span>
                            {selected && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />}
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>

            {moveConflict && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>The target batch has a different PCEC cover letter document. Which document would you like to keep?</span>
                </div>
                <div className="space-y-1.5 pl-6">
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="radio"
                      name="empKeepCoverLetter"
                      value="SOURCE"
                      checked={keepCoverLetter === "SOURCE"}
                      onChange={() => setKeepCoverLetter("SOURCE")}
                    />
                    Keep Current Document
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="radio"
                      name="empKeepCoverLetter"
                      value="TARGET"
                      checked={keepCoverLetter === "TARGET"}
                      onChange={() => setKeepCoverLetter("TARGET")}
                    />
                    Use Target Batch&apos;s Document
                  </label>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="emp-move-reason" className="text-sm font-medium">
                Reason for Move
              </Label>
              <Textarea
                id="emp-move-reason"
                placeholder="Optional reason for moving this entry..."
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
                rows={2}
                className="resize-none text-sm"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setMoveTarget(null)} disabled={moving}>
              Cancel
            </Button>
            <Button
              onClick={handleMoveConfirm}
              disabled={moving || !targetBatchId}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {moving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Confirm Move
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
