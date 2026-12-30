"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarClock,
  FileText,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Stamp,
  Upload,
  User,
} from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PaginationComponent from "../ui/PaginationComponent";
import {
  getBalancePeriodPending,
  setBalancePeriodDieSubmissionDate,
  setBalancePeriodPassportSubmissionDate,
  uploadBalancePeriodStamp,
  type BalancePeriodItem,
  type VisaPenaltyFilterOptions,
} from "@/api/visa-head";
import { viewDocumentByKey } from "@/api/executives";
import { formatPenaltyAmount, formatPenaltyDate as formatDate, penaltyNotice, penaltyStatusBadge } from "./rvPenaltyFormat";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;

type HolderTab = "EMPLOYEE" | "DEPENDANT";
type ViewTab = "UPCOMING" | "ALL" | "STAMPED";
type DateMode = "passport" | "die";

/** Today as YYYY-MM-DD in local time, for a date input's max. */
const todayDateInput = () => new Date().toLocaleDateString("en-CA");

/** A saved ISO date as YYYY-MM-DD for a date input / min. */
const toDateInput = (val: string | null) => (val ? new Date(val).toLocaleDateString("en-CA") : "");

const relationLabel = (relation: string | null) =>
  relation === "SELF"
    ? "Self"
    : relation
      ? relation.charAt(0) + relation.slice(1).toLowerCase()
      : "Dependant";

/**
 * Employees and dependants whose balance period (after SIS clearance) is still
 * to be stamped, by tab. Upcoming: 6-month RV expiring within 3 months (or
 * overdue) and not yet sent to DIE. The Visa Team records when the passport was
 * submitted (generates the acknowledgement) and when it went to DIE (works out
 * the penalty), then uploads the balance period stamp.
 */
export default function BalancePeriodPage({ basePath }: { basePath: string }) {
  const [items, setItems] = useState<BalancePeriodItem[]>([]);
  const [refreshToken, setRefreshToken] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [viewTab, setViewTab] = useState<ViewTab>("UPCOMING");
  const [holderTab, setHolderTab] = useState<HolderTab>("EMPLOYEE");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [subdivisionFilter, setSubdivisionFilter] = useState("all");
  const [holderCounts, setHolderCounts] = useState({ employee: 0, dependant: 0 });
  const [viewCounts, setViewCounts] = useState({ upcoming: 0, all: 0, stamped: 0 });
  const [filterOptions, setFilterOptions] = useState<VisaPenaltyFilterOptions>({
    divisions: [],
    subdivisions: [],
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [target, setTarget] = useState<BalancePeriodItem | null>(null);
  const [mode, setMode] = useState<DateMode>("passport");
  const [dateInput, setDateInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [viewingDocKey, setViewingDocKey] = useState<string | null>(null);

  const [stampTarget, setStampTarget] = useState<BalancePeriodItem | null>(null);
  const [stampFile, setStampFile] = useState<File | null>(null);
  const [stampIssued, setStampIssued] = useState("");
  const [stampExpiry, setStampExpiry] = useState("");
  const [stampNumber, setStampNumber] = useState("");
  const [stampSaving, setStampSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  // Loading is derived: the list is loading until the current query's response lands
  const queryKey = JSON.stringify([
    page,
    limit,
    searchDebounced,
    viewTab,
    holderTab,
    divisionFilter,
    subdivisionFilter,
    refreshToken,
  ]);
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getBalancePeriodPending({
          page,
          limit,
          view: viewTab,
          holder: holderTab,
          search: searchDebounced,
          divisionCode: divisionFilter === "all" ? undefined : divisionFilter,
          subdivisionCode: subdivisionFilter === "all" ? undefined : subdivisionFilter,
        });
        if (cancelled) return;
        setItems(Array.isArray(res?.data) ? res.data : []);
        setTotalPages(res?.pagination?.totalPages || 1);
        setTotalItems(res?.pagination?.totalCount || 0);
        if (res?.holderCounts) setHolderCounts(res.holderCounts);
        if (res?.viewCounts) setViewCounts(res.viewCounts);
        if (res?.filterOptions) setFilterOptions(res.filterOptions);
      } catch {
        if (cancelled) return;
        toast.error("Failed to load the balance period list");
        setItems([]);
      } finally {
        if (!cancelled) setLoadedKey(queryKey);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queryKey, page, limit, searchDebounced, viewTab, holderTab, divisionFilter, subdivisionFilter]);

  const visibleSubdivisions =
    divisionFilter === "all"
      ? filterOptions.subdivisions
      : filterOptions.subdivisions.filter((s) => s.divisionCode === divisionFilter);

  const refresh = useCallback(() => setRefreshToken((t) => t + 1), []);

  const openDialog = (item: BalancePeriodItem, nextMode: DateMode) => {
    setTarget(item);
    setMode(nextMode);
    setDateInput(nextMode === "passport" ? toDateInput(item.balancePeriodPassportSubmissionDate) : "");
  };

  const closeDialog = () => {
    if (saving) return;
    setTarget(null);
  };

  const handleSave = async () => {
    if (!target) return;
    if (!dateInput) {
      toast.error("Select a date");
      return;
    }
    setSaving(true);
    try {
      if (mode === "passport") {
        const res = await setBalancePeriodPassportSubmissionDate(target.visaImmigrationId, dateInput);
        const message = "Passport submission date saved and acknowledgement generated";
        const notice = penaltyNotice(message, res?.data?.penalty);
        if (notice) toast(notice, { icon: "⚠️", duration: 8000 });
        else toast.success(message);
      } else {
        const res = await setBalancePeriodDieSubmissionDate(target.visaImmigrationId, dateInput);
        const penalty = res?.data?.penalty;
        const warning = res?.data?.warning;
        if (warning) {
          toast(`DIE submission date saved. ${warning}`, { icon: "⚠️", duration: 8000 });
        } else {
          toast.success(
            penalty
              ? `DIE submission date saved. Penalty: ${formatPenaltyAmount(penalty)} (${penalty.overdueDays} days overdue)`
              : "DIE submission date saved",
          );
        }
      }
      setTarget(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save the date");
    } finally {
      setSaving(false);
    }
  };

  const viewDocument = async (fileKey: string) => {
    setViewingDocKey(fileKey);
    try {
      const url = await viewDocumentByKey(fileKey);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Could not open the document");
    } finally {
      setViewingDocKey(null);
    }
  };

  const openStampDialog = (item: BalancePeriodItem) => {
    setStampTarget(item);
    setStampFile(null);
    setStampIssued("");
    setStampExpiry("");
    // DIE usually keeps the RV number; change it if the stamp has a new one
    setStampNumber(item.residenceVisaNumber ?? "");
  };

  const closeStampDialog = () => {
    if (stampSaving) return;
    setStampTarget(null);
  };

  const handleUploadStamp = async () => {
    if (!stampTarget) return;
    if (!stampFile || !stampIssued || !stampExpiry || !stampNumber.trim()) {
      toast.error("Fill in all the fields and attach the stamp");
      return;
    }
    if (stampExpiry <= stampIssued) {
      toast.error("Expiry date must be after the issue date");
      return;
    }
    setStampSaving(true);
    try {
      await uploadBalancePeriodStamp(stampTarget.visaImmigrationId, {
        stamp: stampFile,
        residenceVisaIssuedDate: stampIssued,
        residenceVisaExpiryDate: stampExpiry,
        residenceVisaNumber: stampNumber.trim(),
      });
      toast.success(`Balance period stamped for ${stampTarget.passportFullName}`);
      setStampTarget(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload the stamp");
    } finally {
      setStampSaving(false);
    }
  };

  const hasFilters = !!search || divisionFilter !== "all" || subdivisionFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setDivisionFilter("all");
    setSubdivisionFilter("all");
    setPage(1);
  };

  const renderAckLink = (item: BalancePeriodItem) =>
    item.passportAcknowledgementFileKey && (
      <button
        type="button"
        onClick={() => viewDocument(item.passportAcknowledgementFileKey!)}
        disabled={viewingDocKey === item.passportAcknowledgementFileKey}
        className="inline-flex items-center gap-1 text-xs text-violet-700 hover:underline disabled:opacity-60 whitespace-nowrap"
      >
        {viewingDocKey === item.passportAcknowledgementFileKey ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <FileText className="h-3 w-3" />
        )}
        Acknowledgement
      </button>
    );

  const renderStampLink = (item: BalancePeriodItem) =>
    item.stampFileKey && (
      <button
        type="button"
        onClick={() => viewDocument(item.stampFileKey!)}
        disabled={viewingDocKey === item.stampFileKey}
        className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline disabled:opacity-60 whitespace-nowrap"
      >
        {viewingDocKey === item.stampFileKey ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <FileText className="h-3 w-3" />
        )}
        View stamp
      </button>
    );

  const renderPassportCell = (item: BalancePeriodItem) => {
    const saved = item.balancePeriodPassportSubmissionDate;
    // Locked once the DIE date is in: the penalty was worked out with it
    if (saved && item.balancePeriodDieSubmissionDate) {
      return (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm text-slate-700 whitespace-nowrap">{formatDate(saved)}</span>
          {renderAckLink(item)}
        </div>
      );
    }
    if (saved) {
      return (
        <div className="flex flex-col gap-0.5">
          <button
            type="button"
            onClick={() => openDialog(item, "passport")}
            className="inline-flex items-center gap-1.5 text-sm text-slate-700 hover:text-violet-700 whitespace-nowrap"
            title="Change the passport submission date (regenerates the acknowledgement)"
          >
            {formatDate(saved)}
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {renderAckLink(item)}
        </div>
      );
    }
    return (
      <Button
        variant="outline"
        size="sm"
        className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50 hover:border-violet-300"
        onClick={() => openDialog(item, "passport")}
      >
        <CalendarClock className="h-3.5 w-3.5" />
        Passport Submission
      </Button>
    );
  };

  const renderDieCell = (item: BalancePeriodItem) => {
    const saved = item.balancePeriodDieSubmissionDate;
    // Saved once, never edited: show the date without opening the dialog
    if (saved) {
      return (
        <span
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-3 text-sm font-medium text-sky-700 whitespace-nowrap"
          title="DIE submission date can't be changed once saved"
        >
          <CalendarCheck className="h-3.5 w-3.5" />
          DIE: {formatDate(saved)}
        </span>
      );
    }
    const blockedReason = !item.residenceVisaExpiryDate
      ? "The RV expiry date isn't recorded"
      : !item.balancePeriodPassportSubmissionDate
        ? "Add the passport submission date first"
        : null;
    return (
      <Button
        variant="outline"
        size="sm"
        className="gap-1.5 border-sky-200 text-sky-700 hover:bg-sky-50 hover:border-sky-300"
        onClick={() => openDialog(item, "die")}
        disabled={!!blockedReason}
        title={blockedReason ?? "Add DIE submission date"}
      >
        <CalendarCheck className="h-3.5 w-3.5" />
        DIE Submission
      </Button>
    );
  };

  // Stamped tab: read-only, the 6-month RV and its balance stamp side by side
  const isStampedTab = viewTab === "STAMPED";

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-gradient-to-r from-violet-50/80 to-slate-50/80 px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/20">
                <Stamp className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Balance Period</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  Employees and dependants on a 6-month RV whose balance period is still to be stamped.
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={refresh} disabled={loading} className="gap-2 shrink-0">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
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
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={viewTab}
            onValueChange={(v) => {
              setViewTab(v as ViewTab);
              setPage(1);
            }}
          >
            <TabsList className="h-10 bg-violet-50 p-1 rounded-xl w-full sm:w-auto">
              {(
                [
                  ["UPCOMING", "Upcoming", viewCounts.upcoming],
                  ["ALL", "All Pending", viewCounts.all],
                  ["STAMPED", "Stamped", viewCounts.stamped],
                ] as const
              ).map(([value, label, count]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="rounded-lg px-4 cursor-pointer gap-2 data-[state=active]:bg-white data-[state=active]:shadow-sm"
                >
                  {label}
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-700">
                    {count}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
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

        {viewTab === "UPCOMING" && (
          <p className="border-b border-slate-100 bg-violet-50/40 px-6 py-2 text-xs text-slate-600">
            6-month RVs expiring within the next 3 months, or already expired, whose passport hasn&apos;t been
            submitted to DIE yet.
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-violet-500" />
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
                    {holderTab === "DEPENDANT" && <TableHead>Dependant</TableHead>}
                    <TableHead>Passport</TableHead>
                    {isStampedTab ? (
                      <>
                        <TableHead>6-month RV</TableHead>
                        <TableHead>Balance Stamp</TableHead>
                      </>
                    ) : (
                      <>
                        <TableHead>Current RV</TableHead>
                        <TableHead>RV Expiry</TableHead>
                      </>
                    )}
                    <TableHead>Passport Submission</TableHead>
                    <TableHead>DIE Submission</TableHead>
                    <TableHead>Penalty</TableHead>
                    <TableHead className="text-right">Stamp</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={holderTab === "DEPENDANT" ? 11 : 10} className="py-12 text-center text-slate-500">
                        {viewTab === "UPCOMING"
                          ? "No balance period restamping due in the next 3 months."
                          : isStampedTab
                            ? "No stamped balance periods."
                            : "No pending balance period stamping."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((item, index) => {
                      const statusBadge = item.penalty ? penaltyStatusBadge(item.penalty) : null;
                      return (
                        <TableRow key={item.visaImmigrationId} className="hover:bg-slate-50/50">
                          <TableCell className="text-sm text-slate-500">{(page - 1) * limit + index + 1}</TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm font-medium text-gray-900">{item.employee.fullName}</span>
                              <span className="text-xs text-gray-500">
                                {item.employee.employeeNo ? `EPF ${item.employee.employeeNo}` : "—"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm text-gray-900">
                                {item.divisionName ?? item.employee.divisionCode}
                              </span>
                              <span className="text-xs text-gray-500">
                                {item.subdivisionName ?? item.employee.subdivisionCode ?? "—"}
                              </span>
                            </div>
                          </TableCell>
                          {holderTab === "DEPENDANT" && (
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="text-sm text-gray-900">{item.passportFullName}</span>
                                <span className="text-xs text-gray-500">{relationLabel(item.relationWithCandidate)}</span>
                              </div>
                            </TableCell>
                          )}
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-sm text-gray-900">{item.passportNumber}</span>
                              <span className="text-xs text-gray-500">{item.passportNationality ?? "—"}</span>
                            </div>
                          </TableCell>
                          {isStampedTab ? (
                            <>
                              {/* The 6-month RV: its expiry was the balance period deadline */}
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-sm text-gray-900">{item.sixMonthRv?.visaNumber ?? "—"}</span>
                                  <span className="text-xs text-gray-500 whitespace-nowrap">
                                    Expiry {formatDate(item.sixMonthRv?.expiryDate ?? null)}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-sm text-gray-900">{item.residenceVisaNumber ?? "—"}</span>
                                  <span className="text-xs text-gray-500 whitespace-nowrap">
                                    {formatDate(item.residenceVisaIssuedDate)} → {formatDate(item.residenceVisaExpiryDate)}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-sm text-slate-700 whitespace-nowrap">
                                    {formatDate(item.balancePeriodPassportSubmissionDate)}
                                  </span>
                                  {renderAckLink(item)}
                                </div>
                              </TableCell>
                              <TableCell className="text-sm text-slate-700 whitespace-nowrap">
                                {formatDate(item.balancePeriodDieSubmissionDate)}
                              </TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-sm text-gray-900">{item.residenceVisaNumber ?? "—"}</span>
                                  <span className="text-xs text-gray-500">
                                    Issued {formatDate(item.residenceVisaIssuedDate)}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="text-slate-600 whitespace-nowrap">
                                {formatDate(item.residenceVisaExpiryDate)}
                              </TableCell>
                              <TableCell>{renderPassportCell(item)}</TableCell>
                              <TableCell>{renderDieCell(item)}</TableCell>
                            </>
                          )}
                          <TableCell>
                            {item.penalty && statusBadge ? (
                              <Link
                                href={`${basePath}/rv-penalty/view/${item.penalty.id}`}
                                className="flex flex-col gap-1 hover:underline"
                              >
                                <span className="text-sm font-medium text-gray-900 whitespace-nowrap">
                                  {formatPenaltyAmount(item.penalty)}
                                </span>
                                <span className="flex items-center gap-1.5">
                                  <Badge className={statusBadge.className}>{statusBadge.label}</Badge>
                                  <span className="text-xs text-gray-500 whitespace-nowrap">
                                    {item.penalty.overdueDays} days
                                  </span>
                                </span>
                              </Link>
                            ) : (
                              <span className="text-sm text-slate-500">
                                {item.balancePeriodDieSubmissionDate ? "No penalty" : "—"}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {isStampedTab ? (
                              <div className="flex flex-col items-end gap-1">
                                <Badge className="bg-emerald-100 text-emerald-800">Stamped</Badge>
                                {renderStampLink(item)}
                              </div>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300"
                                onClick={() => openStampDialog(item)}
                                disabled={!item.balancePeriodDieSubmissionDate}
                                title={
                                  item.balancePeriodDieSubmissionDate
                                    ? "Upload the balance period stamp"
                                    : "Add the DIE submission date first"
                                }
                              >
                                <Upload className="h-3.5 w-3.5" />
                                Upload Stamp
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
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

      <Dialog open={!!target} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-lg">
              {mode === "passport" ? "Passport Submission Date" : "DIE Submission Date"}
            </DialogTitle>
            {target && (
              <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-1">
                <User className="h-3.5 w-3.5" />
                {target.passportFullName}
                {target.relationWithCandidate !== "SELF" && ` (${relationLabel(target.relationWithCandidate)})`}
              </p>
            )}
          </DialogHeader>
          {target && (
            <div className="space-y-1.5 py-2">
              <Label htmlFor="balance-period-date" className="text-sm text-slate-700">
                {mode === "passport"
                  ? "Date the passport was submitted for the balance period"
                  : "Date the passport was submitted to DIE for the balance period"}{" "}
                <span className="text-red-500">*</span>
              </Label>
              <input
                id="balance-period-date"
                type="date"
                value={dateInput}
                min={mode === "die" ? toDateInput(target.balancePeriodPassportSubmissionDate) : undefined}
                max={todayDateInput()}
                onChange={(e) => setDateInput(e.target.value)}
                disabled={saving}
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
              />
              <p className="text-xs text-slate-500">
                {mode === "passport"
                  ? "Can be changed until the DIE submission date is saved."
                  : `Used to calculate the balance period penalty: the deadline is the 6-month RV expiry (${formatDate(
                      target.residenceVisaExpiryDate,
                    )}). Once saved, it cannot be changed.`}
              </p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={closeDialog} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving || !dateInput} className="gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!stampTarget} onOpenChange={(open) => { if (!open) closeStampDialog(); }}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-lg">Upload Balance Period Stamp</DialogTitle>
            {stampTarget && (
              <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-1">
                <User className="h-3.5 w-3.5" />
                {stampTarget.passportFullName}
                {stampTarget.relationWithCandidate !== "SELF" && ` (${relationLabel(stampTarget.relationWithCandidate)})`}
              </p>
            )}
          </DialogHeader>
          {stampTarget && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Current 6-month RV: {stampTarget.residenceVisaNumber ?? "—"} · expires{" "}
                {formatDate(stampTarget.residenceVisaExpiryDate)} · DIE submitted{" "}
                {formatDate(stampTarget.balancePeriodDieSubmissionDate)}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bp-stamp-file" className="text-sm text-slate-700">
                  Stamped passport page <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="bp-stamp-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setStampFile(e.target.files?.[0] ?? null)}
                  disabled={stampSaving}
                />
                <p className="text-xs text-slate-500">PDF, PNG or JPG, up to 5 MB.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bp-stamp-number" className="text-sm text-slate-700">
                  RV number <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="bp-stamp-number"
                  value={stampNumber}
                  onChange={(e) => setStampNumber(e.target.value)}
                  disabled={stampSaving}
                />
                <p className="text-xs text-slate-500">Change it only if the stamp has a new RV number.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bp-stamp-issued" className="text-sm text-slate-700">
                    Issue date <span className="text-red-500">*</span>
                  </Label>
                  <input
                    id="bp-stamp-issued"
                    type="date"
                    value={stampIssued}
                    min={toDateInput(stampTarget.balancePeriodDieSubmissionDate)}
                    max={todayDateInput()}
                    onChange={(e) => setStampIssued(e.target.value)}
                    disabled={stampSaving}
                    className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bp-stamp-expiry" className="text-sm text-slate-700">
                    Expiry date <span className="text-red-500">*</span>
                  </Label>
                  <input
                    id="bp-stamp-expiry"
                    type="date"
                    value={stampExpiry}
                    min={stampIssued || toDateInput(stampTarget.residenceVisaExpiryDate)}
                    onChange={(e) => setStampExpiry(e.target.value)}
                    disabled={stampSaving}
                    className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:opacity-60"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                The 6-month RV moves to the RV history and this stamp becomes the current RV. The person then
                leaves this page until next year&apos;s RV renewal.
              </p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={closeStampDialog} disabled={stampSaving}>
              Cancel
            </Button>
            <Button
              onClick={handleUploadStamp}
              disabled={stampSaving || !stampFile || !stampIssued || !stampExpiry || !stampNumber.trim()}
              className="gap-2"
            >
              {stampSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
