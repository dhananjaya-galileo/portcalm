"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Search, Pencil, Users, X, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getEmployeeMasterDataList, getEmployeeFilterOptions, type SubdivisionFilterOption } from "@/api/employee";
import { upsertAllowance, upsertVariablePay, deleteAllowance, deleteVariablePay, recalculatePayrollForEmployee, type AllowanceType, type VariablePayType } from "@/api/employee";
import toast from "react-hot-toast";

type Employee = {
  id: string;
  employeeId: string;
  employeeNo?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  subdivisionCode?: string;
  allowances?: { id: string; allowanceType: string; amount: string; currencyType: string }[];
  variablePays?: { id: string; variableType: string; amount: string; currencyType: string }[];
};

const ALL_SUBDIVISIONS = "__all__";

const ALLOWANCE_TYPES: { key: AllowanceType; label: string }[] = [
  { key: "CONVEYANCE", label: "Conveyance" },
  { key: "ATTENDANCE", label: "Attendance" },
  { key: "NIGHT_SHIFT", label: "Night Shift" },
  { key: "LANGUAGE", label: "Language" },
];

const VARIABLE_TYPES: { key: VariablePayType; label: string }[] = [
  { key: "INCENTIVE", label: "Incentive" },
  { key: "ATTENDANCE", label: "Attendance" },
  { key: "CS_BONUS", label: "CS Bonus" },
  { key: "POSITION_BONUS", label: "Position Bonus" },
];

type FieldAmounts = Record<string, string>;

export default function EmployeeMasterDataPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [subdivisions, setSubdivisions] = useState<SubdivisionFilterOption[]>([]);
  const [selectedSubdivision, setSelectedSubdivision] = useState<string>(ALL_SUBDIVISIONS);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [allowanceAmounts, setAllowanceAmounts] = useState<FieldAmounts>({});
  const [variableAmounts, setVariableAmounts] = useState<FieldAmounts>({});
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const pendingSaveRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    getEmployeeFilterOptions()
      .then((res) => {
        if (res?.data?.subdivisions) setSubdivisions(res.data.subdivisions);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(
    async (pg = 1, q = search, subdivision = selectedSubdivision) => {
      setLoading(true);
      try {
        const res = await getEmployeeMasterDataList({
          page: pg,
          limit: 20,
          search: q || undefined,
          subdivisionCode: subdivision !== ALL_SUBDIVISIONS ? subdivision : undefined,
        });
        if (res?.data) {
          setEmployees(res.data.employees || []);
          setTotalPages(res.data.totalPages || 1);
          setTotalCount(res.data.totalCount || 0);
          setPage(pg);
        }
      } catch {
        toast.error("Failed to load employees");
      } finally {
        setLoading(false);
      }
    },
    [search, selectedSubdivision],
  );

  useEffect(() => {
    load(1, "", ALL_SUBDIVISIONS);
  }, []);

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    load(1, search, selectedSubdivision);
  };

  const handleSubdivisionChange = (value: string) => {
    setSelectedSubdivision(value);
    load(1, search, value);
  };

  const clearFilters = () => {
    setSearch("");
    setSelectedSubdivision(ALL_SUBDIVISIONS);
    load(1, "", ALL_SUBDIVISIONS);
  };

  const hasActiveFilters = search.trim() !== "" || selectedSubdivision !== ALL_SUBDIVISIONS;

  const openDialog = (emp: Employee) => {
    setSelectedEmployee(emp);

    const initAllowances: FieldAmounts = {};
    for (const { key } of ALLOWANCE_TYPES) {
      const existing = emp.allowances?.find((a) => a.allowanceType === key);
      initAllowances[key] = existing ? existing.amount : "";
    }

    const initVariables: FieldAmounts = {};
    for (const { key } of VARIABLE_TYPES) {
      const existing = emp.variablePays?.find((v) => v.variableType === key);
      initVariables[key] = existing ? existing.amount : "";
    }

    setAllowanceAmounts(initAllowances);
    setVariableAmounts(initVariables);
    setDialogOpen(true);
  };

  const executeSave = async () => {
    if (!selectedEmployee) return;
    setSaving(true);
    try {
      const ops: Promise<any>[] = [];

      for (const { key } of ALLOWANCE_TYPES) {
        const raw = allowanceAmounts[key];
        const hadValue = selectedEmployee.allowances?.some((a) => a.allowanceType === key);
        if (raw === "" || raw === undefined) {
          if (hadValue) ops.push(deleteAllowance(selectedEmployee.id, key));
        } else {
          const val = parseFloat(raw);
          if (isNaN(val) || val < 0) throw new Error(`Invalid amount for ${key}`);
          ops.push(upsertAllowance(selectedEmployee.id, key, val));
        }
      }

      for (const { key } of VARIABLE_TYPES) {
        const raw = variableAmounts[key];
        const hadValue = selectedEmployee.variablePays?.some((v) => v.variableType === key);
        if (raw === "" || raw === undefined) {
          if (hadValue) ops.push(deleteVariablePay(selectedEmployee.id, key));
        } else {
          const val = parseFloat(raw);
          if (isNaN(val) || val < 0) throw new Error(`Invalid amount for ${key}`);
          ops.push(upsertVariablePay(selectedEmployee.id, key, val));
        }
      }

      await Promise.all(ops);
      toast.success("Master data updated");
      setDialogOpen(false);
      load(page, search, selectedSubdivision);

      recalculatePayrollForEmployee(selectedEmployee.id)
        .then(({ data }) => {
          if (data.recalculated > 0) {
            toast.success(`Payroll recalculated for ${data.recalculated} active cycle${data.recalculated !== 1 ? "s" : ""}`);
          }
        })
        .catch(() => {});
    } catch (err: any) {
      toast.error(err?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    if (!selectedEmployee) return;

    const hasClearedFields =
      ALLOWANCE_TYPES.some(({ key }) => {
        const hadValue = selectedEmployee.allowances?.some((a) => a.allowanceType === key);
        return hadValue && (allowanceAmounts[key] === "" || allowanceAmounts[key] === undefined);
      }) ||
      VARIABLE_TYPES.some(({ key }) => {
        const hadValue = selectedEmployee.variablePays?.some((v) => v.variableType === key);
        return hadValue && (variableAmounts[key] === "" || variableAmounts[key] === undefined);
      });

    if (hasClearedFields) {
      pendingSaveRef.current = executeSave;
      setConfirmDeleteOpen(true);
    } else {
      executeSave();
    }
  };

  const getSummaryBadges = (emp: Employee) => {
    const setAllowances = ALLOWANCE_TYPES.filter(({ key }) =>
      emp.allowances?.some((a) => a.allowanceType === key)
    );
    const setVariables = VARIABLE_TYPES.filter(({ key }) =>
      emp.variablePays?.some((v) => v.variableType === key)
    );
    return { setAllowances: setAllowances.length, setVariables: setVariables.length };
  };

  const displayName = (emp: Employee) =>
    emp.fullName || `${emp.firstName ?? ""} ${emp.lastName ?? ""}`.trim() || emp.employeeId;

  const getInitials = (name: string) =>
    name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();

  const avatarColors = [
    "bg-blue-100 text-blue-700",
    "bg-purple-100 text-purple-700",
    "bg-emerald-100 text-emerald-700",
    "bg-amber-100 text-amber-700",
    "bg-rose-100 text-rose-700",
    "bg-cyan-100 text-cyan-700",
  ];

  const getAvatarColor = (id: string) => avatarColors[id.charCodeAt(0) % avatarColors.length];

  return (
    <div className="p-6 space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-primary/10">
            <Users className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Employee Master Data</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Manage allowances and variable pays per employee
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => load(page, search, selectedSubdivision)}
          disabled={loading}
          className="shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="flex gap-2 flex-1 min-w-[200px] max-w-sm">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search by name or employee no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary" className="shrink-0">
            Search
          </Button>
        </form>

        {subdivisions.length > 0 && (
          <SearchableSelect
            options={[
              { value: ALL_SUBDIVISIONS, label: "All Subdivisions" },
              ...subdivisions.map((sub) => ({ value: sub.code, label: sub.name })),
            ]}
            value={selectedSubdivision}
            onValueChange={handleSubdivisionChange}
            placeholder="All Subdivisions"
            width="180px"
          />
        )}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="text-muted-foreground hover:text-foreground h-9">
            <X className="h-3.5 w-3.5 mr-1" />
            Clear
          </Button>
        )}

        <span className="ml-auto text-sm text-muted-foreground">
          {totalCount > 0 && `${totalCount} employee${totalCount !== 1 ? "s" : ""}`}
        </span>
      </div>

      {/* Table */}
      <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/30">
              <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Employee
              </th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Emp. No
              </th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Subdivision
              </th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Allowances
              </th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Variables
              </th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading && (
              <>
                {Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 6 }).map((_, j) => (
                      <td key={j} className="px-5 py-4">
                        <div className="h-4 bg-muted animate-pulse rounded-md" />
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            )}
            {!loading && employees.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-16 text-center">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <Users className="h-8 w-8 opacity-30" />
                    <p className="font-medium">No employees found</p>
                    {hasActiveFilters && (
                      <p className="text-xs">Try adjusting your filters</p>
                    )}
                  </div>
                </td>
              </tr>
            )}
            {!loading &&
              employees.map((emp) => {
                const name = displayName(emp);
                const { setAllowances, setVariables } = getSummaryBadges(emp);
                return (
                  <tr key={emp.id} className="hover:bg-muted/20 transition-colors group">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getAvatarColor(emp.id)}`}
                        >
                          {getInitials(name)}
                        </div>
                        <span className="font-medium text-foreground">{name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-mono text-xs bg-muted px-2 py-1 rounded-md">
                        {emp.employeeNo || emp.employeeId || "—"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {emp.subdivisionCode ? (
                        <Badge variant="secondary" className="font-mono text-xs">
                          {emp.subdivisionCode}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {setAllowances > 0 ? (
                        <span className="text-xs text-emerald-600 font-medium">
                          {setAllowances}/{ALLOWANCE_TYPES.length} set
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">None set</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {setVariables > 0 ? (
                        <span className="text-xs text-emerald-600 font-medium">
                          {setVariables}/{VARIABLE_TYPES.length} set
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">None set</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openDialog(emp)}
                        className="h-8 px-3 gap-1.5 text-xs opacity-60 group-hover:opacity-100 transition-opacity"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => load(page - 1, search, selectedSubdivision)}
              className="h-8 w-8 p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const pageNum =
                totalPages <= 5
                  ? i + 1
                  : page <= 3
                  ? i + 1
                  : page >= totalPages - 2
                  ? totalPages - 4 + i
                  : page - 2 + i;
              return (
                <Button
                  key={pageNum}
                  variant={page === pageNum ? "default" : "outline"}
                  size="sm"
                  className="h-8 w-8 p-0 text-xs"
                  onClick={() => load(pageNum, search, selectedSubdivision)}
                  disabled={loading}
                >
                  {pageNum}
                </Button>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => load(page + 1, search, selectedSubdivision)}
              className="h-8 w-8 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Warning */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-destructive text-base">⚠️ Remove value?</DialogTitle>
            <DialogDescription className="pt-1 text-sm text-muted-foreground leading-relaxed">
              You cleared one or more fields that had a value. This will <strong className="text-foreground">permanently delete</strong> those allowances / variable pays.
              <br /><br />
              Proceed at your own risk — if this employee is currently in an active payroll cycle, the calculation <strong className="text-foreground">may break</strong>. Make sure there is no open cycle before continuing.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 pt-2">
            <button
              className="w-full rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              onClick={async () => {
                setConfirmDeleteOpen(false);
                if (pendingSaveRef.current) {
                  await pendingSaveRef.current();
                  pendingSaveRef.current = null;
                }
              }}
            >
              Yes, remove &amp; save
            </button>
            <button
              className="w-full rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent"
              onClick={() => {
                setConfirmDeleteOpen(false);
                pendingSaveRef.current = null;
              }}
            >
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Master Data Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-muted-foreground" />
              Edit Master Data
            </DialogTitle>
          </DialogHeader>

          {selectedEmployee && (
            <div className="space-y-4">
              {/* Employee card */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                <div
                  className={`h-9 w-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${getAvatarColor(selectedEmployee.id)}`}
                >
                  {getInitials(displayName(selectedEmployee))}
                </div>
                <div>
                  <p className="font-medium text-sm">{displayName(selectedEmployee)}</p>
                  <p className="text-xs text-muted-foreground font-mono">
                    {selectedEmployee.employeeNo || selectedEmployee.employeeId}
                  </p>
                </div>
              </div>

              <Tabs defaultValue="allowances">
                <TabsList className="w-full">
                  <TabsTrigger value="allowances" className="flex-1">Allowances</TabsTrigger>
                  <TabsTrigger value="variables" className="flex-1">Variables</TabsTrigger>
                </TabsList>

                <TabsContent value="allowances" className="mt-3 space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Leave blank to remove an existing value. Enter a number to set or update it.
                  </p>
                  {ALLOWANCE_TYPES.map(({ key, label }) => (
                    <div key={key} className="space-y-1">
                      <label className="text-sm font-medium">{label} (USD)</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="e.g. 5000.00"
                        value={allowanceAmounts[key] ?? ""}
                        onChange={(e) =>
                          setAllowanceAmounts((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="h-9"
                      />
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="variables" className="mt-3 space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Leave blank to remove an existing value. Enter a number to set or update it.
                  </p>
                  {VARIABLE_TYPES.map(({ key, label }) => (
                    <div key={key} className="space-y-1">
                      <label className="text-sm font-medium">{label} (USD)</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="e.g. 5000.00"
                        value={variableAmounts[key] ?? ""}
                        onChange={(e) =>
                          setVariableAmounts((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="h-9"
                      />
                    </div>
                  ))}
                </TabsContent>
              </Tabs>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving} size="sm">
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving} size="sm">
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
