"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getDeletedCandidates,
  restoreDeletedCandidate,
  getDeletedEmployees,
  restoreDeletedEmployee,
  type DeletedCandidate,
  type DeletedEmployee,
} from "@/api/super-admin";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Trash2,
  Search,
  RefreshCw,
  Building,
  Mail,
  Calendar,
  RotateCcw,
  Users,
  User,
} from "lucide-react";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ─── Deleted Candidates Tab ───────────────────────────────────────────────────

function DeletedCandidatesTab() {
  const [candidates, setCandidates] = useState<DeletedCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const fetchCandidates = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await getDeletedCandidates({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch.trim() || undefined,
      });
      setCandidates(res.data);
      setTotalItems(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (error) {
      setFetchError(
        error instanceof Error ? error.message : "Failed to load deleted candidates."
      );
      setCandidates([]);
      setTotalItems(0);
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, itemsPerPage, debouncedSearch]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const handleRestore = async (id: string) => {
    setRestoringId(id);
    setRestoreError(null);
    try {
      await restoreDeletedCandidate(id);
      fetchCandidates();
    } catch (error) {
      setRestoreError(
        error instanceof Error ? error.message : "Failed to restore candidate."
      );
    } finally {
      setRestoringId(null);
    }
  };

  const columns = [
    {
      key: "candidate",
      header: "Candidate",
      render: (item: DeletedCandidate) => (
        <div className="space-y-1">
          <div className="font-medium text-gray-900">{item.fullName}</div>
          {item.email && (
            <div className="flex items-center text-sm text-gray-500">
              <Mail className="h-3 w-3 mr-1 shrink-0" />
              <span className="truncate">{item.email}</span>
            </div>
          )}
          {item.employeeId && (
            <div className="text-xs text-gray-400">ID: {item.employeeId}</div>
          )}
        </div>
      ),
    },
    {
      key: "designation",
      header: "Designation",
      render: (item: DeletedCandidate) => (
        <div className="space-y-1">
          <div className="text-sm text-gray-900">{item.designation || "—"}</div>
          <Badge
            variant="outline"
            className={`text-xs font-normal ${
              item.isExpat
                ? "bg-purple-50 text-purple-700 border-purple-200"
                : "bg-blue-50 text-blue-700 border-blue-200"
            }`}
          >
            {item.isExpat ? "Expat" : "Local"}
          </Badge>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      render: (item: DeletedCandidate) => (
        <div className="space-y-1">
          {item.divisionCode ? (
            <div className="flex items-center text-sm text-gray-700">
              <Building className="h-3 w-3 mr-1" />
              <span>{item.divisionCode}</span>
            </div>
          ) : (
            <span className="text-gray-400">—</span>
          )}
          {item.subdivisionCode && (
            <div className="text-xs text-gray-500">{item.subdivisionCode}</div>
          )}
        </div>
      ),
    },
    {
      key: "nationality",
      header: "Nationality",
      render: (item: DeletedCandidate) => (
        <span className="text-sm text-gray-700">{item.nationality ?? "—"}</span>
      ),
    },
    {
      key: "deletedOn",
      header: "Deleted On",
      render: (item: DeletedCandidate) => (
        <div className="flex items-center text-sm text-rose-600">
          <Calendar className="h-3 w-3 mr-1" />
          <span>{formatDate(item.updatedAt)}</span>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: DeletedCandidate) => (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="gap-2 cursor-pointer border-green-200 text-green-700 hover:bg-green-50 hover:text-green-800"
              disabled={restoringId === item.id}
            >
              <RotateCcw className="h-4 w-4" />
              {restoringId === item.id ? "Restoring..." : "Restore"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="bg-white">
            <AlertDialogHeader>
              <AlertDialogTitle>Restore Candidate</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to restore{" "}
                <span className="font-semibold">{item.fullName}</span>? Their
                account will be reactivated and they will regain access.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-green-600 hover:bg-green-700 text-white cursor-pointer"
                onClick={() => handleRestore(item.id)}
              >
                Restore
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {fetchError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-3">
          <span>{fetchError}</span>
          <Button variant="outline" size="sm" onClick={fetchCandidates} className="shrink-0">
            Try again
          </Button>
        </div>
      )}
      {restoreError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center justify-between gap-3">
          <span>{restoreError}</span>
          <Button variant="ghost" size="sm" onClick={() => setRestoreError(null)} className="shrink-0 text-rose-700">
            Dismiss
          </Button>
        </div>
      )}

      <Card className="bg-white border border-gray-200">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email or employee ID..."
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-500">Rows per page</span>
              <Select
                value={String(itemsPerPage)}
                onValueChange={(v) => {
                  setItemsPerPage(Number(v));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-10 w-32 border-slate-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[5, 10, 20, 50].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} / page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-white border border-gray-200 w-full min-w-0 overflow-hidden">
        <CardContent className="p-0 w-full min-w-0 overflow-hidden">
          <ReusableTable
            data={candidates}
            columns={columns}
            loading={isLoading}
            emptyMessage="No deleted candidates found."
            hoverEffect
            striped
          />
          {!isLoading && totalItems > 0 && (
            <PaginationComponent
              currentPage={currentPage}
              totalPages={Math.max(1, totalPages)}
              totalItems={totalItems}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={(v) => {
                setItemsPerPage(v);
                setCurrentPage(1);
              }}
              itemsPerPageOptions={[5, 10, 20, 50]}
              showItemsPerPage
              showInfo
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Deleted Employees Tab ────────────────────────────────────────────────────

function DeletedEmployeesTab() {
  const [employees, setEmployees] = useState<DeletedEmployee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const fetchEmployees = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await getDeletedEmployees({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch.trim() || undefined,
      });
      setEmployees(res.data);
      setTotalItems(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (error) {
      setFetchError(
        error instanceof Error ? error.message : "Failed to load deleted employees."
      );
      setEmployees([]);
      setTotalItems(0);
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, itemsPerPage, debouncedSearch]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const handleRestore = async (id: string) => {
    setRestoringId(id);
    setRestoreError(null);
    try {
      await restoreDeletedEmployee(id);
      fetchEmployees();
    } catch (error) {
      setRestoreError(
        error instanceof Error ? error.message : "Failed to restore employee."
      );
    } finally {
      setRestoringId(null);
    }
  };

  const statusColors: Record<string, string> = {
    PROBATION: "bg-yellow-50 text-yellow-700 border-yellow-200",
    CONFIRMED: "bg-green-50 text-green-700 border-green-200",
    PIP: "bg-rose-50 text-rose-700 border-rose-200",
  };

  const columns = [
    {
      key: "employee",
      header: "Employee",
      render: (item: DeletedEmployee) => (
        <div className="space-y-1">
          <div className="font-medium text-gray-900">{item.fullName}</div>
          {item.email && (
            <div className="flex items-center text-sm text-gray-500">
              <Mail className="h-3 w-3 mr-1 shrink-0" />
              <span className="truncate">{item.email}</span>
            </div>
          )}
          {item.employeeId && (
            <div className="text-xs text-gray-400">ID: {item.employeeId}</div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: DeletedEmployee) => (
        <div className="space-y-1">
          {item.employmentStatus ? (
            <Badge
              variant="outline"
              className={`text-xs font-normal ${statusColors[item.employmentStatus] ?? "bg-gray-50 text-gray-700 border-gray-200"}`}
            >
              {item.employmentStatus.charAt(0) + item.employmentStatus.slice(1).toLowerCase()}
            </Badge>
          ) : (
            <span className="text-gray-400 text-sm">—</span>
          )}
          <Badge
            variant="outline"
            className={`text-xs font-normal ${
              item.isExpat
                ? "bg-purple-50 text-purple-700 border-purple-200"
                : "bg-blue-50 text-blue-700 border-blue-200"
            }`}
          >
            {item.isExpat ? "Expat" : "Local"}
          </Badge>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      render: (item: DeletedEmployee) => (
        <div className="space-y-1">
          {item.divisionCode ? (
            <div className="flex items-center text-sm text-gray-700">
              <Building className="h-3 w-3 mr-1" />
              <span>{item.divisionCode}</span>
            </div>
          ) : (
            <span className="text-gray-400">—</span>
          )}
          {item.subdivisionCode && (
            <div className="text-xs text-gray-500">{item.subdivisionCode}</div>
          )}
        </div>
      ),
    },
    {
      key: "nationality",
      header: "Nationality",
      render: (item: DeletedEmployee) => (
        <span className="text-sm text-gray-700">{item.nationality ?? "—"}</span>
      ),
    },
    {
      key: "deletedOn",
      header: "Deleted On",
      render: (item: DeletedEmployee) => (
        <div className="flex items-center text-sm text-rose-600">
          <Calendar className="h-3 w-3 mr-1" />
          <span>{formatDate(item.updatedAt)}</span>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: DeletedEmployee) => (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="gap-2 cursor-pointer border-green-200 text-green-700 hover:bg-green-50 hover:text-green-800"
              disabled={restoringId === item.id}
            >
              <RotateCcw className="h-4 w-4" />
              {restoringId === item.id ? "Restoring..." : "Restore"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="bg-white">
            <AlertDialogHeader>
              <AlertDialogTitle>Restore Employee</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to restore{" "}
                <span className="font-semibold">{item.fullName}</span>? Their
                account will be reactivated and they will regain access.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-green-600 hover:bg-green-700 text-white cursor-pointer"
                onClick={() => handleRestore(item.id)}
              >
                Restore
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {fetchError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-3">
          <span>{fetchError}</span>
          <Button variant="outline" size="sm" onClick={fetchEmployees} className="shrink-0">
            Try again
          </Button>
        </div>
      )}
      {restoreError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center justify-between gap-3">
          <span>{restoreError}</span>
          <Button variant="ghost" size="sm" onClick={() => setRestoreError(null)} className="shrink-0 text-rose-700">
            Dismiss
          </Button>
        </div>
      )}

      <Card className="bg-white border border-gray-200">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email or employee ID..."
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-500">Rows per page</span>
              <Select
                value={String(itemsPerPage)}
                onValueChange={(v) => {
                  setItemsPerPage(Number(v));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-10 w-32 border-slate-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[5, 10, 20, 50].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} / page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-white border border-gray-200 w-full min-w-0 overflow-hidden">
        <CardContent className="p-0 w-full min-w-0 overflow-hidden">
          <ReusableTable
            data={employees}
            columns={columns}
            loading={isLoading}
            emptyMessage="No deleted employees found."
            hoverEffect
            striped
          />
          {!isLoading && totalItems > 0 && (
            <PaginationComponent
              currentPage={currentPage}
              totalPages={Math.max(1, totalPages)}
              totalItems={totalItems}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={(v) => {
                setItemsPerPage(v);
                setCurrentPage(1);
              }}
              itemsPerPageOptions={[5, 10, 20, 50]}
              showItemsPerPage
              showInfo
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function RecycleBinPage() {
  return (
    <div className="min-h-screen bg-gray-50 w-full min-w-0 max-w-full">
      <div className="mx-auto max-w-7xl w-full min-w-0 p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-rose-100">
            <Trash2 className="h-5 w-5 text-rose-600" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Recycle Bin</h1>
            <p className="text-gray-600 mt-0.5 text-sm">
              View and restore soft-deleted candidates and employees.
            </p>
          </div>
        </div>

        <Tabs defaultValue="candidates">
          <TabsList className="bg-white border border-gray-200 p-1 h-auto">
            <TabsTrigger
              value="candidates"
              className="gap-2 data-[state=active]:bg-gray-100 data-[state=active]:text-gray-900 cursor-pointer"
            >
              <Users className="h-4 w-4" />
              Candidates
            </TabsTrigger>
            <TabsTrigger
              value="employees"
              className="gap-2 data-[state=active]:bg-gray-100 data-[state=active]:text-gray-900 cursor-pointer"
            >
              <User className="h-4 w-4" />
              Employees
            </TabsTrigger>
          </TabsList>

          <TabsContent value="candidates" className="mt-4">
            <DeletedCandidatesTab />
          </TabsContent>

          <TabsContent value="employees" className="mt-4">
            <DeletedEmployeesTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
