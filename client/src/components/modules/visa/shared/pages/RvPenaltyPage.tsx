"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  ChevronDown,
  Eye,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "../ui/PaginationComponent";
import RvPenaltyAddDialog from "./RvPenaltyAddDialog";
import {
  getVisaPenalties,
  updateVisaPenalty,
  waiveVisaPenalty,
  reactivateVisaPenalty,
  type VisaPenalty,
  type VisaPenaltyFilterOptions,
  type VisaPenaltyType,
} from "@/api/visa-head";
import toast from "react-hot-toast";
import {
  WAIVER_REASON_LABELS,
  PENALTY_CURRENCY,
  PENALTY_TYPE_SHORT_LABELS,
  formatPenaltyAmount as formatAmount,
  formatPenaltyDate as formatDate,
  penaltyBasis,
  penaltyStatusBadge,
} from "./rvPenaltyFormat";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;

type DialogMode = "edit" | "waive" | "reactivate";
type PenaltyStatus = "ACTIVE" | "WAIVED" | "CHARGED";
const PENALTY_STATUSES: { value: PenaltyStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "WAIVED", label: "Waived" },
  { value: "CHARGED", label: "Charged" },
];
type HolderTab = "all" | "EMPLOYEE" | "DEPENDANT";

/** "" → no limit; anything that isn't a non-negative number is ignored */
const parseAmount = (v: string) => {
  const n = Number(v);
  return v.trim() === "" || Number.isNaN(n) || n < 0 ? undefined : n;
};

export default function RvPenaltyPage({
  basePath,
  readOnly = false,
  canAdd = false,
}: {
  basePath: string;
  readOnly?: boolean;
  /** Super Admin can add a penalty by hand */
  canAdd?: boolean;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [penalties, setPenalties] = useState<VisaPenalty[]>([]);
  const [refreshToken, setRefreshToken] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [holderTab, setHolderTab] = useState<HolderTab>("all");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [subdivisionFilter, setSubdivisionFilter] = useState("all");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [amountsDebounced, setAmountsDebounced] = useState({ min: "", max: "" });
  const [holderCounts, setHolderCounts] = useState({ all: 0, employee: 0, dependant: 0 });
  const [filterOptions, setFilterOptions] = useState<VisaPenaltyFilterOptions>({
    divisions: [],
    subdivisions: [],
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [target, setTarget] = useState<VisaPenalty | null>(null);
  const [mode, setMode] = useState<DialogMode>("edit");
  const [amountInput, setAmountInput] = useState("");
  const [remarksInput, setRemarksInput] = useState("");
  const [statusInput, setStatusInput] = useState<PenaltyStatus>("ACTIVE");
  const [billedAtInput, setBilledAtInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearchDebounced(search);
      setAmountsDebounced({ min: minAmount, max: maxAmount });
    }, 400);
    return () => clearTimeout(t);
  }, [search, minAmount, maxAmount]);

  const minAmountValue = parseAmount(amountsDebounced.min);
  const maxAmountValue = parseAmount(amountsDebounced.max);
  const amountRangeInvalid =
    minAmountValue !== undefined && maxAmountValue !== undefined && minAmountValue > maxAmountValue;

  // Loading is derived: the list is loading until the current query's response lands
  const queryKey = JSON.stringify([
    page,
    limit,
    searchDebounced,
    statusFilter,
    typeFilter,
    holderTab,
    divisionFilter,
    subdivisionFilter,
    amountRangeInvalid ? null : [minAmountValue, maxAmountValue],
    refreshToken,
  ]);
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getVisaPenalties({
          page,
          limit,
          search: searchDebounced,
          status: statusFilter === "all" ? undefined : (statusFilter as "ACTIVE" | "CLEARED" | "WAIVED"),
          penaltyType: typeFilter === "all" ? undefined : (typeFilter as VisaPenaltyType),
          holder: holderTab === "all" ? undefined : holderTab,
          divisionCode: divisionFilter === "all" ? undefined : divisionFilter,
          subdivisionCode: subdivisionFilter === "all" ? undefined : subdivisionFilter,
          // A min above the max is ignored until it's corrected
          minAmount: amountRangeInvalid ? undefined : minAmountValue,
          maxAmount: amountRangeInvalid ? undefined : maxAmountValue,
        });
        if (cancelled) return;
        setPenalties(Array.isArray(res?.data) ? res.data : []);
        setTotalPages(res?.pagination?.totalPages || 1);
        setTotalItems(res?.pagination?.totalCount || 0);
        if (res?.holderCounts) setHolderCounts(res.holderCounts);
        if (res?.filterOptions) setFilterOptions(res.filterOptions);
      } catch {
        if (cancelled) return;
        toast.error("Failed to load RV penalties");
        setPenalties([]);
      } finally {
        if (!cancelled) setLoadedKey(queryKey);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    queryKey,
    page,
    limit,
    searchDebounced,
    statusFilter,
    typeFilter,
    holderTab,
    divisionFilter,
    subdivisionFilter,
    minAmountValue,
    maxAmountValue,
    amountRangeInvalid,
  ]);

  const visibleSubdivisions =
    divisionFilter === "all"
      ? filterOptions.subdivisions
      : filterOptions.subdivisions.filter((s) => s.divisionCode === divisionFilter);

  const fetchPenalties = useCallback(() => setRefreshToken((t) => t + 1), []);

  const openDialog = (p: VisaPenalty, nextMode: DialogMode) => {
    setTarget(p);
    setMode(nextMode);
    setAmountInput(String(p.penaltyAmount));
    // Edit starts from the penalty's current state; Waive starts with an empty reason
    setRemarksInput(nextMode === "edit" && p.status === "WAIVED" ? p.remarks ?? "" : "");
    setStatusInput(p.status);
    setBilledAtInput(p.billedAt ? new Date(p.billedAt).toLocaleDateString("en-CA") : "");
  };

  // Billing date only applies to a charged penalty — cleared when switching away
  const changeStatus = (next: PenaltyStatus) => {
    setStatusInput(next);
    if (next !== "CHARGED") setBilledAtInput("");
  };

  const editStateError =
    statusInput === "CHARGED" && !billedAtInput
      ? "Enter the billed at date for a charged penalty"
      : statusInput === "WAIVED" && !remarksInput.trim()
        ? "Enter a reason to waive the penalty"
        : null;

  const closeDialog = () => {
    if (saving) return;
    setTarget(null);
  };

  const handleSubmit = async () => {
    if (!target) return;

    if (mode === "edit") {
      const amount = Number(amountInput);
      if (amountInput.trim() === "" || Number.isNaN(amount) || amount < 0) {
        toast.error("Enter a valid penalty amount");
        return;
      }
      if (editStateError) {
        toast.error(editStateError);
        return;
      }
    }
    if (mode === "waive" && !remarksInput.trim()) {
      toast.error("A reason is required to waive a penalty");
      return;
    }

    setSaving(true);
    try {
      if (mode === "edit") {
        const statusChanged =
          statusInput !== target.status ||
          (statusInput === "CHARGED" && billedAtInput !== (target.billedAt ? new Date(target.billedAt).toLocaleDateString("en-CA") : "")) ||
          (statusInput === "WAIVED" && remarksInput.trim() !== (target.remarks ?? ""));
        await updateVisaPenalty(target.id, {
          penaltyAmount: Number(amountInput),
          ...(statusChanged && {
            status: statusInput,
            ...(statusInput === "CHARGED" && { billedAt: billedAtInput }),
            ...(statusInput === "WAIVED" && { remarks: remarksInput.trim() }),
          }),
        });
        toast.success("Penalty updated");
      } else if (mode === "waive") {
        await waiveVisaPenalty(target.id, remarksInput.trim());
        toast.success("Penalty waived");
      } else {
        await reactivateVisaPenalty(target.id);
        toast.success("Penalty reactivated");
      }
      setTarget(null);
      fetchPenalties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSaving(false);
    }
  };

  const hasFilters =
    !!search ||
    statusFilter !== "all" ||
    typeFilter !== "all" ||
    divisionFilter !== "all" ||
    subdivisionFilter !== "all" ||
    !!minAmount ||
    !!maxAmount;

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setTypeFilter("all");
    setDivisionFilter("all");
    setSubdivisionFilter("all");
    setMinAmount("");
    setMaxAmount("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-gradient-to-r from-rose-50/80 to-slate-50/80 px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">RV Penalties</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  Overstay penalties for RV first issuance, renewal (RRV) and balance period.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchPenalties}
                disabled={loading}
                className="gap-2"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              {canAdd && (
                <Button
                  size="sm"
                  onClick={() => setAddOpen(true)}
                  className="gap-2 bg-rose-600 hover:bg-rose-700 text-white"
                >
                  <Plus className="h-4 w-4" />
                  Add Penalty
                </Button>
              )}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-stretch sm:items-center gap-3">
            <div className="relative w-full sm:w-[300px]">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search name, EPF, NIC/passport or email..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
            <Select
              value={divisionFilter}
              onValueChange={(v) => {
                setDivisionFilter(v);
                // Keep the subdivision only if it belongs to the new division
                if (
                  v !== "all" &&
                  !filterOptions.subdivisions.some((s) => s.code === subdivisionFilter && s.divisionCode === v)
                ) {
                  setSubdivisionFilter("all");
                }
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="All Divisions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Divisions</SelectItem>
                {filterOptions.divisions.map((d) => (
                  <SelectItem key={d.code} value={d.code}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={subdivisionFilter}
              onValueChange={(v) => {
                setSubdivisionFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="All Subdivisions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Subdivisions</SelectItem>
                {visibleSubdivisions.map((s) => (
                  <SelectItem key={s.code} value={s.code}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="CLEARED">Cleared</SelectItem>
                <SelectItem value="WAIVED">Waived</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={typeFilter}
              onValueChange={(v) => {
                setTypeFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="RV">RV (First Issuance)</SelectItem>
                <SelectItem value="RRV">RRV (Renewal)</SelectItem>
                <SelectItem value="BALANCE_PERIOD">Balance Period</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                inputMode="decimal"
                placeholder="Min USD"
                aria-label="Minimum amount"
                value={minAmount}
                onChange={(e) => {
                  setMinAmount(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-[110px]"
              />
              <span className="text-slate-400">–</span>
              <Input
                type="number"
                min={0}
                inputMode="decimal"
                placeholder="Max USD"
                aria-label="Maximum amount"
                value={maxAmount}
                onChange={(e) => {
                  setMaxAmount(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-[110px]"
              />
            </div>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="shrink-0 text-slate-600 hover:text-slate-900"
              >
                Clear
              </Button>
            )}
          </div>
          {amountRangeInvalid && (
            <p className="mt-2 text-xs text-red-600">
              Minimum amount is more than the maximum, so the amount filter is not applied.
            </p>
          )}
        </div>

        <div className="border-b border-slate-200 px-6 py-3">
          <Tabs
            value={holderTab}
            onValueChange={(v) => {
              setHolderTab(v as HolderTab);
              setPage(1);
            }}
          >
            <TabsList className="h-10 bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
              {(
                [
                  ["all", "All", holderCounts.all],
                  ["EMPLOYEE", "Employees", holderCounts.employee],
                  ["DEPENDANT", "Dependants", holderCounts.dependant],
                ] as const
              ).map(([value, label, count]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="rounded-lg px-4 cursor-pointer gap-2 data-[state=active]:bg-white data-[state=active]:shadow-sm"
                >
                  {label}
                  <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {count}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-rose-500" />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="w-12">S.No</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Division</TableHead>
                    <TableHead>Visa Holder</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Based On</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Passport Ack</TableHead>
                    <TableHead>DIE Submission</TableHead>
                    <TableHead>Overdue</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Suggested Waiver</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {penalties.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={14} className="py-12 text-center text-slate-500">
                        No RV penalties found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    penalties.map((p, index) => (
                      <TableRow key={p.id} className="hover:bg-slate-50/50">
                        <TableCell className="text-sm text-slate-500">
                          {(page - 1) * limit + index + 1}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium text-gray-900">{p.employee.fullName}</span>
                            <span className="text-xs text-gray-500">
                              {p.employee.employeeNo ? `EPF ${p.employee.employeeNo}` : "—"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm text-gray-900">
                              {p.divisionName ?? p.employee.divisionCode}
                            </span>
                            <span className="text-xs text-gray-500">
                              {p.subdivisionName ?? p.employee.subdivisionCode ?? "—"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm text-gray-900">{p.visaImmigration.passportFullName}</span>
                            <span className="text-xs text-gray-500">
                              {p.visaImmigration.relationWithCandidate === "SELF"
                                ? "Self"
                                : (p.visaImmigration.relationWithCandidate ?? "Dependant")}
                              {` · ${p.visaImmigration.passportNumber}`}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                            {PENALTY_TYPE_SHORT_LABELS[p.penaltyType]}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="text-xs text-gray-500">{penaltyBasis(p).label}</span>
                            <span className="text-sm text-slate-600">{formatDate(penaltyBasis(p).date)}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600 whitespace-nowrap">{formatDate(p.deadline)}</TableCell>
                        {/* Balance period: the balance-period passport submission date */}
                        <TableCell className="text-slate-600 whitespace-nowrap">
                          {formatDate(p.passportAcknowledgementDate)}
                        </TableCell>
                        <TableCell className="text-slate-600 whitespace-nowrap">
                          {formatDate(p.passportDieSubmissionDate)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{p.overdueDays} days</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="font-medium text-gray-900">{formatAmount(p)}</span>
                          {p.isAmountOverridden && (
                            <span className="ml-1.5 text-xs text-amber-600">(edited)</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {p.suggestedWaiverReason ? (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                              {WAIVER_REASON_LABELS[p.suggestedWaiverReason]}
                            </Badge>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap gap-1">
                              <Badge className={penaltyStatusBadge(p).className}>{penaltyStatusBadge(p).label}</Badge>
                            </div>
                            {p.status === "WAIVED" && (
                              <span className="text-xs text-gray-500 whitespace-nowrap">
                                by {p.waivedByName ?? "—"} · {formatDate(p.waivedAt)}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          {readOnly ? (
                            <Button size="sm" variant="outline" className="gap-1.5" asChild>
                              <Link href={`${basePath}/rv-penalty/view/${p.id}`}>
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Link>
                            </Button>
                          ) : (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button size="sm" variant="outline" className="gap-1.5">
                                    Actions
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem asChild>
                                    <Link href={`${basePath}/rv-penalty/view/${p.id}`} className="flex items-center gap-2">
                                      <Eye className="h-3.5 w-3.5" />
                                      View details
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => openDialog(p, "edit")} className="gap-2">
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </DropdownMenuItem>
                                  {/* A billed penalty's status changes through Edit only */}
                                  {p.isBilled ? null : p.status === "ACTIVE" ? (
                                    <DropdownMenuItem
                                      onClick={() => openDialog(p, "waive")}
                                      className="gap-2 text-red-600 focus:text-red-600 focus:bg-red-50"
                                    >
                                      <Ban className="h-3.5 w-3.5" />
                                      Waive
                                    </DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem onClick={() => openDialog(p, "reactivate")} className="gap-2">
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      Reactivate
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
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

      {canAdd && (
        <RvPenaltyAddDialog
          open={addOpen}
          onOpenChange={setAddOpen}
          onAdded={fetchPenalties}
          basePath={basePath}
        />
      )}

      <Dialog open={!!target} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>
              {mode === "edit" ? "Edit Penalty" : mode === "waive" ? "Waive Penalty" : "Reactivate Penalty"}
            </DialogTitle>
          </DialogHeader>

          {target && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
                <p className="font-medium text-gray-900">{target.visaImmigration.passportFullName}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {PENALTY_TYPE_SHORT_LABELS[target.penaltyType]} · {target.overdueDays} days overdue · {formatAmount(target)}
                </p>
              </div>

              {mode === "waive" && target.suggestedWaiverReason && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Suggested waiver: <strong>{WAIVER_REASON_LABELS[target.suggestedWaiverReason]}</strong>
                  </span>
                </div>
              )}

              {mode === "edit" && (
                <div className="space-y-1.5">
                  <Label htmlFor="penalty-amount">Penalty Amount ({PENALTY_CURRENCY})</Label>
                  <Input
                    id="penalty-amount"
                    type="number"
                    min={0}
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    disabled={saving}
                  />
                  <p className="text-xs text-gray-500">
                    An edited amount is kept even if the penalty is recalculated.
                  </p>
                </div>
              )}

              {mode === "edit" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Penalty status</Label>
                    <Select value={statusInput} onValueChange={(v) => changeStatus(v as PenaltyStatus)} disabled={saving}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PENALTY_STATUSES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {statusInput === "CHARGED" && (
                    <>
                      <div className="space-y-1.5">
                        <Label htmlFor="penalty-billed-at">
                          Billed at <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          id="penalty-billed-at"
                          type="date"
                          value={billedAtInput}
                          onChange={(e) => setBilledAtInput(e.target.value)}
                          disabled={saving}
                        />
                      </div>
                      <div className="flex items-center gap-2 sm:col-span-2">
                        <Checkbox id="penalty-is-billed" checked disabled />
                        <Label htmlFor="penalty-is-billed" className="font-normal">
                          Is billed <span className="text-xs text-gray-500">(always billed when charged)</span>
                        </Label>
                      </div>
                    </>
                  )}

                  {statusInput === "WAIVED" && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="penalty-edit-remarks">
                        Reason for waiving <span className="text-red-500">*</span>
                      </Label>
                      <Textarea
                        id="penalty-edit-remarks"
                        rows={2}
                        maxLength={1000}
                        value={remarksInput}
                        onChange={(e) => setRemarksInput(e.target.value)}
                        disabled={saving}
                      />
                    </div>
                  )}
                </div>
              )}

              {mode === "waive" && (
                <div className="space-y-1.5">
                  <Label htmlFor="penalty-remarks">
                    Reason for waiver <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    id="penalty-remarks"
                    rows={3}
                    maxLength={1000}
                    value={remarksInput}
                    onChange={(e) => setRemarksInput(e.target.value)}
                    disabled={saving}
                    placeholder="Why is this penalty being waived?"
                  />
                </div>
              )}

              {mode === "reactivate" && (
                <p className="text-sm text-gray-700">
                  This penalty will become active again and can be billed to the subdivision.
                </p>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={closeDialog} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={saving || (mode === "waive" && !remarksInput.trim()) || (mode === "edit" && !!editStateError)}
              className={
                mode === "waive"
                  ? "gap-2 bg-red-600 hover:bg-red-700 text-white"
                  : "gap-2"
              }
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "edit" ? "Save" : mode === "waive" ? "Waive Penalty" : "Reactivate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
