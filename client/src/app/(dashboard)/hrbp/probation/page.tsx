"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  GraduationCap,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building,
  Users,
  Mail,
  Search,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import { exportProbationToExcel } from "@/utils/probationExport";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import { getHrbpProbationEmployees } from "@/api/hrbp";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { StatsCardBanner } from "@/components/common/useStatsCardFilter";
import { useHrbpStatsCard } from "@/components/modules/hrbp/useHrbpStatsCard";

// Types for probation employee
interface ProbationEmployee {
  employeeId: string;
  employeeNo?: string | null;
  name: string;
  email: string;
  department: string;
  probationStartDate: string;
  probationEndDate: string;
}

interface ProbationListPayload {
  items: ProbationEmployee[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  departments?: string[];
}

function ProbationTrackingContent() {
  const { get, setParams } = useUrlFilters();
  const {
    statsCardOn,
    statsCardParams,
    statsCardLabel,
    clearStatsCard,
    subDivisionCode,
  } = useHrbpStatsCard();
  // Division chosen on the dashboard (All time); this list has no dropdown for it.
  const divisionCode = statsCardOn ? "" : get("division", "");
  const [employees, setEmployees] = useState<ProbationEmployee[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isInitialLoad, setIsInitialLoad] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [departments, setDepartments] = useState<string[]>(["all"]);

  const getProbationStatus = (endDate: string): { status: string; color: string; daysLeft: number } => {
    const today = new Date();
    const end = new Date(endDate);
    const diffTime = end.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return {
        status: "Expired",
        color: "bg-red-100 text-red-800 border-red-200",
        daysLeft: diffDays
      };
    } else if (diffDays <= 30) {
      return {
        status: "Ending Soon",
        color: "bg-amber-100 text-amber-800 border-amber-200",
        daysLeft: diffDays
      };
    } else {
      return {
        status: "Active",
        color: "bg-green-100 text-green-800 border-green-200",
        daysLeft: diffDays
      };
    }
  };

  const formatDate = (dateString: string): string => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return "Invalid Date";
    }
  };

  const formatDepartment = (dept: string): string => {
    if (!dept) return "N/A";
    return dept.replace(/_/g, " ");
  };

  const getStatusIcon = (endDate: string) => {
    const status = getProbationStatus(endDate).status;
    switch (status) {
      case "Active":
        return <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-green-600" />;
      case "Ending Soon":
        return <Clock className="h-3.5 w-3.5 mr-1 text-amber-600" />;
      case "Expired":
        return <AlertTriangle className="h-3.5 w-3.5 mr-1 text-red-600" />;
      default:
        return <Calendar className="h-3.5 w-3.5 mr-1 text-gray-600" />;
    }
  };

  const getDaysRemainingText = (endDate: string): string => {
    const { daysLeft, status } = getProbationStatus(endDate);
    if (status === "Expired") {
      return `Expired ${Math.abs(daysLeft)} days ago`;
    } else if (status === "Ending Soon") {
      return `${daysLeft} days remaining`;
    }
    return `${daysLeft} days remaining`;
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      setSearch(searchInput.trim());
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timeout);
  }, [searchInput]);

  const fetchProbationEmployees = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await getHrbpProbationEmployees(
        currentPage,
        itemsPerPage,
        search || undefined,
        departmentFilter,
        statusFilter,
        {
          ...statsCardParams,
          divisionCode: divisionCode || undefined,
          subDivisionCode,
        },
      );
      const payload = response?.data as ProbationListPayload | undefined;
      if (response?.success && payload) {
        setEmployees(payload.items || []);
        setTotalItems(payload.total || 0);
        setTotalPages(payload.totalPages || 1);
        if (payload.departments?.length) {
          setDepartments(["all", ...payload.departments]);
        }
      } else {
        setEmployees([]);
        setTotalItems(0);
        setTotalPages(1);
        setError("Failed to fetch probation employees");
      }
    } catch (err: any) {
      setEmployees([]);
      setTotalItems(0);
      setTotalPages(1);
      setError(err.message || "An error occurred while fetching data");
    } finally {
      setLoading(false);
      setIsInitialLoad(false);
    }
  };

  useEffect(() => {
    fetchProbationEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentPage,
    itemsPerPage,
    search,
    departmentFilter,
    statusFilter,
    statsCardParams,
    divisionCode,
    subDivisionCode,
  ]);

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setDepartmentFilter("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };

  const activeFiltersCount = [
    departmentFilter !== "all",
    statusFilter !== "all",
    search !== "",
  ].filter(Boolean).length;
  const derivedCounts = useMemo(() => {
    let active = 0;
    let endingSoon = 0;
    let expired = 0;
    for (const employee of employees) {
      const status = getProbationStatus(employee.probationEndDate).status;
      if (status === "Active") active += 1;
      else if (status === "Ending Soon") endingSoon += 1;
      else if (status === "Expired") expired += 1;
    }
    return { active, endingSoon, expired };
  }, [employees]);

  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    if (isExporting) return;
    try {
      setIsExporting(true);
      const pageSize = 100;
      const totalToFetch = totalItems > 0 ? totalItems : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSize));

      let allEmployees: ProbationEmployee[] = [];
      if (pagesCount === 1) {
        const response = await getHrbpProbationEmployees(
          1,
          pageSize,
          search || undefined,
          departmentFilter,
          statusFilter,
          {
            ...statsCardParams,
            divisionCode: divisionCode || undefined,
            subDivisionCode,
          },
        );
        const payload = response?.data as ProbationListPayload | undefined;
        allEmployees = payload?.items || [];
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getHrbpProbationEmployees(
              p,
              pageSize,
              search || undefined,
              departmentFilter,
              statusFilter,
              {
                ...statsCardParams,
                divisionCode: divisionCode || undefined,
                subDivisionCode,
              },
            ),
          );
        }
        const responses = await Promise.all(pagePromises);
        allEmployees = responses.flatMap((r) => {
          const payload = r?.data as ProbationListPayload | undefined;
          return payload?.items || [];
        });
      }

      if (allEmployees.length === 0 && employees.length > 0) {
        allEmployees = employees;
      }

      await exportProbationToExcel(
        allEmployees,
        "Probation Tracking",
        "Probation_Tracking",
      );
      toast.success(
        `Exported ${allEmployees.length} probation records to Excel`,
      );
    } catch (err: unknown) {
      console.error("Export error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to export probation records";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  const tableColumns = [
    {
      key: "name",
      header: "Employee Name / No",
      render: (item: ProbationEmployee) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-amber-100 flex items-center justify-center">
            <GraduationCap className="h-4 w-4 text-amber-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.name}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">
              {item.employeeNo || "N/A"}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (item: ProbationEmployee) => (
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.email}</span>
        </div>
      ),
    },
    {
      key: "department",
      header: "Department",
      render: (item: ProbationEmployee) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{formatDepartment(item.department)}</span>
        </div>
      ),
    },
    {
      key: "probationPeriod",
      header: "Probation Period",
      render: (item: ProbationEmployee) => (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-gray-700">
            <Calendar className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-xs">Start: {formatDate(item.probationStartDate)}</span>
          </div>
          <div className="flex items-center gap-2 text-gray-700">
            <Calendar className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-xs">End: {formatDate(item.probationEndDate)}</span>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: ProbationEmployee) => {
        const status = getProbationStatus(item.probationEndDate);
        return (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              {getStatusIcon(item.probationEndDate)}
              <Badge
                variant="outline"
                className={`rounded-md text-xs font-medium py-1 px-2.5 ${status.color}`}
              >
                {status.status}
              </Badge>
            </div>
            <span className="text-xs text-gray-500 ml-1">
              {getDaysRemainingText(item.probationEndDate)}
            </span>
          </div>
        );
      },
    },
  ];

  if (isInitialLoad && loading) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {(divisionCode || subDivisionCode) && (
          <StatsCardBanner
            label={[
              divisionCode && `Division ${divisionCode}`,
              subDivisionCode && `Sub-division ${subDivisionCode}`,
            ]
              .filter(Boolean)
              .join(" · ")}
            onClear={() =>
              setParams({ division: undefined, subDivision: undefined })
            }
          />
        )}
        {/* Header Section */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-amber-100 flex items-center justify-center">
                <GraduationCap className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Probation Tracking
                </h1>
                <p className="text-gray-600 text-sm mt-1">
                  Monitor employees on probation, track end dates, and manage reviews
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || isExporting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Download
                className={`h-4 w-4 ${isExporting ? "animate-spin" : ""}`}
              />
              {isExporting ? "Exporting..." : "Export Excel"}
            </button>
          </div>

          {/* Search and Filters */}
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder="Search by name, employee no, email, or department..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition"
                />
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              </div>
              <Button
                variant="outline"
                onClick={clearFilters}
                disabled={activeFiltersCount === 0}
                className="border-gray-300"
              >
                Clear Filters
              </Button>
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Department
                </label>
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                >
                  {departments.map((dept) => (
                    <option key={dept as string} value={dept as string}>
                      {dept === "all" ? "All Departments" : formatDepartment(dept as string)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Probation Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                >
                  <option value="all">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Ending Soon">Ending Soon (≤ 30 days)</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>
            </div>

            {/* Active Filters Indicator */}
            {activeFiltersCount > 0 && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge className="bg-amber-50 text-amber-700 border-amber-200">
                    {totalItems} employees found
                  </Badge>
                  <span className="text-sm text-gray-600">
                    ({activeFiltersCount} filter{activeFiltersCount !== 1 ? 's' : ''} active)
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={clearFilters}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  Clear all filters
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0">
                <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                </div>
              </div>
              <div className="flex-1">
                <h3 className="font-medium text-red-800">Error loading data</h3>
                <p className="text-sm text-red-600 mt-1">{error}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchProbationEmployees}
                className="text-red-700 border-red-200 hover:bg-red-50"
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Content */}
        {!error && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600">Total on Probation</p>
                    <p className="text-lg font-bold text-amber-900">
                      {totalItems}
                    </p>
                  </div>
                  <Users className="h-5 w-5 text-amber-500" />
                </div>
              </div>

              <div className="border border-green-100 bg-green-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-green-600">Active</p>
                    <p className="text-lg font-bold text-green-900">
                      {derivedCounts.active}
                    </p>
                  </div>
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                </div>
              </div>

              <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600">Ending Soon (≤30 days)</p>
                    <p className="text-lg font-bold text-amber-900">
                      {derivedCounts.endingSoon}
                    </p>
                  </div>
                  <Clock className="h-5 w-5 text-amber-500" />
                </div>
              </div>

              <div className="border border-red-100 bg-red-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-red-600">Expired</p>
                    <p className="text-lg font-bold text-red-900">
                      {derivedCounts.expired}
                    </p>
                  </div>
                  <AlertTriangle className="h-5 w-5 text-red-500" />
                </div>
              </div>
            </div>

            {/* Employees Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={employees}
                  columns={tableColumns}
                  emptyMessage={
                    totalItems === 0
                      ? "No employees on probation found."
                      : search ||
                        departmentFilter !== "all" ||
                        statusFilter !== "all"
                        ? "No employees match your current filters. Try adjusting your search criteria."
                        : "No employees on probation found."
                  }
                  loading={loading && !isInitialLoad}
                  hoverEffect={true}
                  striped={true}
                />
              </CardContent>
            </Card>
          </>
        )}

        {/* Pagination */}
        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          itemsPerPageOptions={[5, 8, 12, 16]}
          showItemsPerPage={true}
          showInfo={true}
          className="border-t border-gray-100"
        />
      </div>
    </div>
  );
}

export default function ProbationTrackingPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <ProbationTrackingContent />
    </Suspense>
  );
}
