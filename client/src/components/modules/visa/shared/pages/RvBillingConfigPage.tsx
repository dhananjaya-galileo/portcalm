"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Settings2, Loader2, RefreshCw, History } from "lucide-react";
import toast from "react-hot-toast";
import {
  getRvBillingDateFieldHistory,
  setRvBillingDateField,
  listBillingPeriods,
  DEFAULT_RV_BILLING_DATE_FIELD,
  type SubDivisionRvBillingConfig,
  type RvBillingDateField,
  type BillingPeriod,
} from "@/api/super-admin";
import { getAllDivisionsForFilter } from "@/api/visa-head";
import { formatDate } from "@/utils/date-format";

interface SubdivisionOption {
  code: string;
  name: string;
  divisionCode: string;
}

const DATE_FIELD_LABEL: Record<RvBillingDateField, string> = {
  RV_ISSUE_DATE: "RV Issue Date",
  RV_PAYMENT_DATE: "RV Payment Date",
};

function formatOrgUnitDisplay(code: string, name?: string | null) {
  if (!code && !name) return "—";
  if (name && name !== code) return `${code} — ${name}`;
  return code || name || "—";
}

export default function RvBillingConfigPage() {
  const [subdivisionOptions, setSubdivisionOptions] = useState<SubdivisionOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [selectedSubdivision, setSelectedSubdivision] = useState<string>("");
  const [history, setHistory] = useState<SubDivisionRvBillingConfig[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedField, setSelectedField] = useState<RvBillingDateField>("RV_PAYMENT_DATE");
  const [monthFilter, setMonthFilter] = useState("");
  const [periodsForMonth, setPeriodsForMonth] = useState<BillingPeriod[]>([]);
  const [loadingPeriods, setLoadingPeriods] = useState(false);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setLoadingOptions(true);
        const divisionsRes = await getAllDivisionsForFilter();
        const flattened: SubdivisionOption[] = (divisionsRes?.data ?? []).flatMap((d) =>
          (d.subDivisions ?? []).map((s) => ({
            code: s.lobCode,
            name: s.lobName,
            divisionCode: d.productCode,
          })),
        );
        setSubdivisionOptions(flattened);
      } catch (error) {
        console.error(error);
        toast.error("Failed to load subdivisions");
      } finally {
        setLoadingOptions(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!modalOpen || !monthFilter) {
      setPeriodsForMonth([]);
      return;
    }
    (async () => {
      try {
        setLoadingPeriods(true);
        // Server hard-caps limit at 100/page (see BaseService.getPaginationParams) — walk
        // every page so a month with more than 100 periods doesn't lose entries silently.
        const all: BillingPeriod[] = [];
        let page = 1;
        while (true) {
          const res = await listBillingPeriods({ billingMonth: monthFilter, page, limit: 100 });
          all.push(...(res.data ?? []));
          if (page >= res.pagination.totalPages || res.data.length === 0) break;
          page += 1;
        }
        setPeriodsForMonth(all);
      } catch (error) {
        console.error(error);
        toast.error("Failed to load billing periods for selected month");
      } finally {
        setLoadingPeriods(false);
      }
    })();
  }, [modalOpen, monthFilter]);

  const fetchHistory = async (subdivisionCode: string) => {
    if (!subdivisionCode) return;
    try {
      setLoadingHistory(true);
      const data = await getRvBillingDateFieldHistory(subdivisionCode);
      setHistory(data);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load RV billing config history");
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (selectedSubdivision) fetchHistory(selectedSubdivision);
    else setHistory([]);
  }, [selectedSubdivision]);

  const currentConfig = useMemo(
    () => history.find((h) => h.effectiveTo === null) ?? null,
    [history],
  );

  const sortedPeriods = useMemo(
    () =>
      [...periodsForMonth].sort(
        (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
      ),
    [periodsForMonth],
  );

  const handleOpenModal = () => {
    setSelectedField(currentConfig?.rvBillingDateField ?? "RV_PAYMENT_DATE");
    setMonthFilter("");
    setSelectedPeriodId("");
    setModalOpen(true);
  };

  const handleMonthFilterChange = (value: string) => {
    setMonthFilter(value);
    setSelectedPeriodId("");
  };

  const handleSave = async () => {
    if (!selectedSubdivision) return;
    if (!selectedPeriodId) {
      toast.error("Select the billing period this change takes effect from");
      return;
    }
    try {
      setSaving(true);
      await setRvBillingDateField(selectedSubdivision, {
        rvBillingDateField: selectedField,
        effectiveFromBillingPeriodId: selectedPeriodId,
      });
      toast.success("RV billing date source updated");
      setModalOpen(false);
      await fetchHistory(selectedSubdivision);
    } catch (error: any) {
      console.error(error);
      toast.error(error?.message ?? "Failed to update RV billing date source");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-emerald-50/50">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Settings2 className="h-5 w-5 text-emerald-600" />
                <h2 className="text-lg font-semibold text-gray-900">RV Billing Config</h2>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                Choose whether RV billing is calculated from RV issue date or RV payment date,
                per subdivision.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => selectedSubdivision && fetchHistory(selectedSubdivision)}
              disabled={!selectedSubdivision || loadingHistory}
              className="shrink-0 gap-2 text-gray-600 hover:text-gray-900"
            >
              <RefreshCw className={`h-4 w-4 ${loadingHistory ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="w-full sm:w-72 space-y-1.5">
              <Label>Subdivision</Label>
              <SearchableSelect
                value={selectedSubdivision}
                onValueChange={setSelectedSubdivision}
                placeholder={loadingOptions ? "Loading..." : "Select a subdivision"}
                disabled={loadingOptions}
                className="rounded-lg border-gray-200"
                width="100%"
                options={subdivisionOptions.map((s) => ({
                  value: s.code,
                  label: formatOrgUnitDisplay(s.code, s.name),
                }))}
              />
            </div>

            {selectedSubdivision && (
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-500">Current setting:</span>
                {currentConfig ? (
                  <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {DATE_FIELD_LABEL[currentConfig.rvBillingDateField]}
                  </Badge>
                ) : (
                  <Badge className="bg-gray-50 text-gray-600 border border-gray-200">
                    Default ({DATE_FIELD_LABEL[DEFAULT_RV_BILLING_DATE_FIELD]})
                  </Badge>
                )}
              </div>
            )}

            <Button
              type="button"
              size="sm"
              className="sm:ml-auto gap-2 bg-emerald-600 hover:bg-emerald-700 text-white disabled:bg-emerald-600"
              disabled={!selectedSubdivision}
              onClick={handleOpenModal}
            >
              <Settings2 className="h-4 w-4" />
              Change Setting
            </Button>
          </div>

          <div>
            <div className="flex items-center gap-2 mb-2">
              <History className="h-4 w-4 text-gray-500" />
              <h3 className="text-sm font-medium text-gray-700">Change History</h3>
            </div>

            {!selectedSubdivision ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                Select a subdivision to view its RV billing config history.
              </p>
            ) : loadingHistory ? (
              <div className="flex items-center justify-center py-10 text-gray-500 gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading history...
              </div>
            ) : history.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">
                No changes yet — this subdivision is using the default (
                {DATE_FIELD_LABEL[DEFAULT_RV_BILLING_DATE_FIELD]}).
              </p>
            ) : (
              <div className="rounded-lg border border-gray-200 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date Field</TableHead>
                      <TableHead>Effective From</TableHead>
                      <TableHead>Effective To</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell className="font-medium text-gray-900">
                          {DATE_FIELD_LABEL[h.rvBillingDateField]}
                        </TableCell>
                        <TableCell>{formatDate(h.effectiveFrom)}</TableCell>
                        <TableCell>{h.effectiveTo ? formatDate(h.effectiveTo) : "—"}</TableCell>
                        <TableCell>
                          {h.effectiveTo === null ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Active
                            </Badge>
                          ) : (
                            <Badge className="bg-gray-50 text-gray-600 border border-gray-200">
                              Superseded
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change RV Billing Date Source</DialogTitle>
            <DialogDescription>
              {formatOrgUnitDisplay(
                selectedSubdivision,
                subdivisionOptions.find((s) => s.code === selectedSubdivision)?.name,
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Bill using</Label>
              <Select
                value={selectedField}
                onValueChange={(v) => setSelectedField(v as RvBillingDateField)}
              >
                <SelectTrigger className="w-full rounded-lg border-gray-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RV_ISSUE_DATE">RV Issue Date</SelectItem>
                  <SelectItem value="RV_PAYMENT_DATE">RV Payment Date</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Month</Label>
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => handleMonthFilterChange(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <p className="text-xs text-gray-500">
                Pick the month to filter which billing periods appear below.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>Effective from billing period</Label>
              <SearchableSelect
                value={selectedPeriodId}
                onValueChange={setSelectedPeriodId}
                placeholder={
                  !monthFilter
                    ? "Select a month first"
                    : loadingPeriods
                      ? "Loading..."
                      : "Select a billing period"
                }
                disabled={!monthFilter || loadingPeriods}
                className="rounded-lg border-gray-200"
                width="100%"
                options={sortedPeriods.map((p) => ({
                  value: p.id,
                  label: `${formatDate(p.startDate)} – ${formatDate(p.endDate)}`,
                }))}
              />
              <p className="text-xs text-gray-500">
                The new setting applies starting from this period onward. Periods before it keep
                resolving whatever was in effect at the time — past billing is never rewritten.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white disabled:bg-emerald-600"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
