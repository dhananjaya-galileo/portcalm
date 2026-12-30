"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Search,
  Filter,
  Download,
  Building2,
  Users,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { DivisionStatus } from "../../../types/division-data";
import DivisionTable from "@/components/modules/finance/division-table/division-table";
import { useDivisionStore } from "../../../store/finance/division-store";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import toast from "react-hot-toast";
import { getFinanceDivisions } from "@/api/finance";
import { exportDivisionsToExcel } from "@/utils/divisionExport";
import type { ApiDivision } from "@/types/division-data";

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

interface DivisionsPageProps {
  /** Base route for viewing a division (defaults to Finance's own route — unchanged for Finance). */
  basePath?: string;
  /** Route for the "Add New Division" action (defaults to Finance's own route — unchanged for Finance). */
  createPath?: string;
  showExport?: boolean;
}

export default function DivisionsPage({
  basePath = "/finance/division",
  createPath = `${basePath}/division-create`,
  showExport = basePath === "/finance/division",
}: DivisionsPageProps = {}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<DivisionStatus | "all">("all");
  const [subDivisionFilter, setSubDivisionFilter] = useState<"all" | "with" | "none">("all");
  const [selectedDivisions, setSelectedDivisions] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { divisions, pagination, loading, error, fetchDivisions } =
    useDivisionStore();

  const doFetch = useCallback(
    (page: number, search: string) => {
      fetchDivisions({
        page,
        pageSize,
        search: search.trim() || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        subDivisions: subDivisionFilter !== "all" ? subDivisionFilter : undefined,
      });
    },
    [fetchDivisions, pageSize, statusFilter, subDivisionFilter]
  );

  // Debounce search — fire after 400 ms of no input
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1);
      doFetch(1, searchTerm);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]); // eslint-disable-line react-hooks/exhaustive-deps

  // Immediate fetch when non-search filters or page changes
  useEffect(() => {
    doFetch(currentPage, searchTerm);
  }, [currentPage, pageSize, statusFilter, subDivisionFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 1;

  const stats = {
    total,
    active: divisions.filter((d) => d.isActive).length,
    inactive: divisions.filter((d) => !d.isActive).length,
    totalSubDivisions: divisions.reduce(
      (sum, d) => sum + (d.subDivisions?.length || 0),
      0
    ),
    usersWithAccess: divisions.reduce(
      (sum, d) => sum + (d.userDivisionScopes?.length || 0),
      0
    ),
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this division?")) {
      // console.log("Delete division:", id);
    }
  };

  const handleBulkDelete = () => {
    if (selectedDivisions.length === 0) return;
    if (
      confirm(
        `Are you sure you want to delete ${selectedDivisions.length} division(s)?`
      )
    ) {
      // console.log("Bulk delete divisions:", selectedDivisions);
      setSelectedDivisions([]);
    }
  };

  const handleRefresh = () => {
    doFetch(currentPage, searchTerm);
  };

  const handleStatusChange = (value: DivisionStatus | "all") => {
    setStatusFilter(value);
    setCurrentPage(1);
  };

  const handleSubDivisionChange = (value: "all" | "with" | "none") => {
    setSubDivisionFilter(value);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (value: string) => {
    setPageSize(Number(value));
    setCurrentPage(1);
  };

  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    if (isExporting) return;
    try {
      setIsExporting(true);
      const pageSizeToUse = 100;
      const totalToFetch = total > 0 ? total : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSizeToUse));

      let allDivisions: ApiDivision[] = [];
      if (pagesCount === 1) {
        const res = await getFinanceDivisions({
          page: 1,
          pageSize: pageSizeToUse,
          search: searchTerm.trim() || undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          subDivisions: subDivisionFilter !== "all" ? subDivisionFilter : undefined,
        });
        allDivisions = (res?.data && Array.isArray(res.data)) ? res.data : [];
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getFinanceDivisions({
              page: p,
              pageSize: pageSizeToUse,
              search: searchTerm.trim() || undefined,
              status: statusFilter !== "all" ? statusFilter : undefined,
              subDivisions: subDivisionFilter !== "all" ? subDivisionFilter : undefined,
            }),
          );
        }
        const responses = await Promise.all(pagePromises);
        allDivisions = responses.flatMap((r) =>
          (r?.data && Array.isArray(r.data)) ? r.data : []
        );
      }

      if (allDivisions.length === 0 && divisions.length > 0) {
        allDivisions = divisions;
      }

      await exportDivisionsToExcel(
        allDivisions,
        "Division Management",
        "Division_Management",
      );
      toast.success(`Exported ${allDivisions.length} division records to Excel`);
    } catch (err: unknown) {
      console.error("Export error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to export divisions";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-3">
                <Building2 className="h-8 w-8 text-blue-600" />
                Division Management
              </h1>
              <p className="text-gray-600 mt-2">
                Manage all company divisions and their configurations
              </p>
            </div>

            <div className="flex items-center gap-3">
              {/* Bulk Actions */}
              {selectedDivisions.length > 0 && (
                <div className="flex items-center gap-2 mr-4">
                  <span className="text-sm text-gray-600 bg-gray-100 px-3 py-1 rounded-full">
                    {selectedDivisions.length} selected
                  </span>
                  <button
                    onClick={handleBulkDelete}
                    className="px-3 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition"
                  >
                    Delete Selected
                  </button>
                  <button
                    onClick={() => setSelectedDivisions([])}
                    className="px-3 py-1.5 text-gray-600 hover:text-gray-800 text-sm hover:bg-gray-100 rounded-lg"
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRefresh}
                  disabled={loading}
                  className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Refresh"
                >
                  <RefreshCw
                    className={`h-5 w-5 text-gray-600 ${loading ? "animate-spin" : ""
                      }`}
                  />
                </button>

                {showExport && (
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    disabled={loading || isExporting}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <Download
                      className={`h-4 w-4 ${isExporting ? "animate-spin" : ""}`}
                    />
                    {isExporting ? "Exporting..." : "Export Excel"}
                  </button>
                )}

                <Link
                  href={createPath}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
                >
                  <Plus className="h-4 w-4" />
                  Add New Division
                </Link>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">
                    Total Divisions
                  </p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {stats.total}
                  </p>
                </div>
                <Building2 className="h-8 w-8 text-blue-500" />
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Active</p>
                  <p className="text-2xl font-bold text-green-600 mt-1">
                    {stats.active}
                  </p>
                </div>
                <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center">
                  <Users className="h-5 w-5 text-green-500" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Inactive</p>
                  <p className="text-2xl font-bold text-gray-600 mt-1">
                    {stats.inactive}
                  </p>
                </div>
                <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                  <Building2 className="h-5 w-5 text-gray-400" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="bg-white rounded-xl shadow-sm p-8 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading divisions...</p>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                <span className="text-red-600 font-bold">!</span>
              </div>
              <div>
                <h3 className="font-medium text-red-800">Error Loading Data</h3>
                <p className="text-red-600 text-sm mt-1">{error}</p>
                <button
                  onClick={handleRefresh}
                  className="mt-3 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm"
                >
                  Retry
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content when not loading and no error */}
        {!loading && !error && (
          <>
            {/* Filters */}
            <div className="bg-white rounded-xl shadow-sm p-4 mb-6">
              <div className="flex flex-col md:flex-row gap-4 md:items-center">
                {/* Search */}
                <div className="flex-1 min-w-0">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search by name, code, registration, email..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Status Filter */}
                <div className="relative flex-shrink-0">
                  <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 pointer-events-none" />
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      handleStatusChange(e.target.value as DivisionStatus | "all")
                    }
                    className="pl-10 pr-8 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white w-full md:w-40"
                  >
                    <option value="all">All status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                {/* Sub-divisions filter */}
                <Select
                  value={subDivisionFilter}
                  onValueChange={(v: "all" | "with" | "none") =>
                    handleSubDivisionChange(v)
                  }
                >
                  <SelectTrigger className="w-full md:w-44 border-gray-300 rounded-lg">
                    <SelectValue placeholder="Sub-divisions" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All divisions</SelectItem>
                    <SelectItem value="with">With sub-divisions</SelectItem>
                    <SelectItem value="none">No sub-divisions</SelectItem>
                  </SelectContent>
                </Select>

                <span className="text-sm text-gray-500 md:ml-2">
                  {total} result{total !== 1 ? "s" : ""}
                </span>
              </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
              <DivisionTable
                divisions={divisions}
                selectedDivisions={selectedDivisions}
                onSelectionChange={setSelectedDivisions}
                onDelete={handleDelete}
                basePath={basePath}
              />

              {/* Empty State */}
              {divisions.length === 0 && (
                <div className="p-12 text-center">
                  <Building2 className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    {searchTerm || statusFilter !== "all"
                      ? "No matching divisions found"
                      : "No divisions yet"}
                  </h3>
                  <p className="text-gray-600 mb-6">
                    {searchTerm || statusFilter !== "all"
                      ? "Try adjusting your search or filter criteria"
                      : "Get started by creating your first division"}
                  </p>
                  <Link
                    href={createPath}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4" />
                    Add New Division
                  </Link>
                </div>
              )}

              {/* Pagination */}
              {divisions.length > 0 && (
                <div className="border-t border-gray-200 bg-gray-50/80 px-4 py-4 sm:px-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-gray-600">
                        Showing{" "}
                        <span className="font-medium text-gray-900">
                          {(currentPage - 1) * pageSize + 1}–
                          {Math.min(currentPage * pageSize, total)}
                        </span>{" "}
                        of{" "}
                        <span className="font-medium text-gray-900">
                          {total}
                        </span>
                      </span>
                      <Select
                        value={String(pageSize)}
                        onValueChange={handlePageSizeChange}
                      >
                        <SelectTrigger className="h-9 w-[72px] border-gray-300 bg-white text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PAGE_SIZE_OPTIONS.map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span className="text-sm text-gray-500">per page</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9 border-gray-300"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="text-sm text-gray-600 px-2">
                        Page {currentPage} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9 border-gray-300"
                        onClick={() =>
                          setCurrentPage((p) => Math.min(totalPages, p + 1))
                        }
                        disabled={currentPage === totalPages}
                        aria-label="Next page"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
