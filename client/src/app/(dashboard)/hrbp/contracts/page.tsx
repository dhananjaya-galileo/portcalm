"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { FileText, Clock, AlertTriangle, Calendar, User, Search } from "lucide-react";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import { getHrbpContractEnding } from "@/api/hrbp";
import { slugify } from "@/utils/slug-id";

// Contract interface based on actual API response
interface Contract {
  employeeId: string;
  employeeNo?: string | null;
  employeeName: string;
  contractType: string;
  endDate: string;
  status: string;
}

interface ContractsListPayload {
  items: Contract[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  contractTypes?: string[];
  statuses?: string[];
}

const DATE_FILTER_OPTIONS = [
  { value: "all", label: "All Dates" },
  { value: "7", label: "Less than 7 days" },
  { value: "15", label: "Less than 15 days" },
  { value: "30", label: "Less than 30 days" },
  { value: "60", label: "Less than 60 days" },
  { value: "180", label: "Less than 180 days" },
];

// Sort options
const SORT_OPTIONS = [
  { value: "default", label: "Default" },
  { value: "endDate_asc", label: "End Date (Earliest first)" },
  { value: "endDate_desc", label: "End Date (Latest first)" },
];

function HrContractsPageContent() {
  const router = useRouter();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(true);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [contractsError, setContractsError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [contractTypes, setContractTypes] = useState<string[]>(["all"]);
  const [statuses, setStatuses] = useState<string[]>(["all"]);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a contract's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const contractTypeFilter = get("type");
  const statusFilter = get("status");
  const dateFilter = get("dateRange");
  const sortOption = get("sort", "endDate_desc");
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // These filters didn't reset pagination on change before this refactor —
  // preserved here via resetPage: false to keep that exact behavior.
  const setContractTypeFilter = (v: string) =>
    setParams({ type: v }, { resetPage: false });
  const setStatusFilter = (v: string) =>
    setParams({ status: v }, { resetPage: false });
  const setDateFilter = (v: string) =>
    setParams({ dateRange: v }, { resetPage: false });
  const setSortOption = (v: string) =>
    setParams({ sort: v }, { resetPage: false });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) =>
    setParams({ limit: v }, { resetPage: false });

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (searchInput.trim() !== search) {
        setParams({ search: searchInput.trim() });
      }
    }, 350);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    const fetchContracts = async () => {
      setLoadingContracts(true);
      setContractsError(null);
      try {
        const days = dateFilter === "all" ? undefined : Number(dateFilter);
        const response = await getHrbpContractEnding({
          page: currentPage,
          limit: itemsPerPage,
          search: search || undefined,
          contractType: contractTypeFilter,
          status: statusFilter,
          days,
          sort: sortOption as "endDate_asc" | "endDate_desc",
        });
        const payload = response?.data as ContractsListPayload | undefined;
        if (response?.success && payload) {
          setContracts(payload.items || []);
          setTotalItems(payload.total || 0);
          setTotalPages(payload.totalPages || 1);
          if (payload.contractTypes?.length) {
            setContractTypes(["all", ...payload.contractTypes]);
          }
          if (payload.statuses?.length) {
            setStatuses(["all", ...payload.statuses]);
          }
        } else {
          setContracts([]);
          setTotalItems(0);
          setTotalPages(1);
          setContractsError("Failed to fetch contracts");
        }
      } catch (error: any) {
        setContracts([]);
        setTotalItems(0);
        setTotalPages(1);
        setContractsError(error?.message || "Failed to fetch contracts");
      } finally {
        setLoadingContracts(false);
        setIsInitialLoad(false);
      }
    };
    fetchContracts();
  }, [currentPage, itemsPerPage, search, contractTypeFilter, statusFilter, dateFilter, sortOption]);

  // Calculate contract status with days remaining
  const getContractStatus = (endDate: string): { status: string; color: string; daysLeft: number | null } => {
    if (!endDate) {
      return { status: "Active", color: "bg-green-100 text-green-800 border-green-200", daysLeft: null };
    }

    const today = new Date();
    const end = new Date(endDate);
    const diffTime = end.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { status: "Expired", color: "bg-red-100 text-red-800 border-red-200", daysLeft: diffDays };
    } else if (diffDays <= 30) {
      return { status: "Expiring Soon", color: "bg-amber-100 text-amber-800 border-amber-200", daysLeft: diffDays };
    } else if (diffDays <= 60) {
      return { status: "Expiring", color: "bg-blue-100 text-blue-800 border-blue-200", daysLeft: diffDays };
    } else {
      return { status: "Active", color: "bg-green-100 text-green-800 border-green-200", daysLeft: diffDays };
    }
  };

  // Calculate days remaining
  const getDaysRemaining = (endDate: string): number | null => {
    if (!endDate) return null;
    const today = new Date();
    const end = new Date(endDate);
    const diffTime = end.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  // Format date
  const formatDate = (dateString: string) => {
    if (!dateString) return "–";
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

  const clearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page across a clear; drop every other filter param.
    clearParams(["limit"]);
  };

  // Count active filters
  const activeFiltersCount = [
    contractTypeFilter !== "all",
    statusFilter !== "all",
    dateFilter !== "all",
    sortOption !== "default",
    search !== "",
  ].filter(Boolean).length;

  const handleViewDetails = (contract: Contract) => {
    const base = `/hrbp/contracts/${contract.employeeId}?name=${encodeURIComponent(
        slugify((contract.employeeName).toString())
    )}`;
    router.push(base);
  };

  const contractStats = useMemo(() => {
    const total = totalItems;
    const active = contracts.filter((c: Contract) => c.status === "Active").length;
    const expiringSoon = contracts.filter((c: Contract) => {
      const status = getContractStatus(c.endDate).status;
      return status === "Expiring Soon";
    }).length;
    const expired = contracts.filter((c: Contract) => {
      const status = getContractStatus(c.endDate).status;
      return status === "Expired";
    }).length;
    
    // Add date-based stats
    const expiringIn7Days = contracts.filter((c: Contract) => {
      const days = getDaysRemaining(c.endDate);
      return days !== null && days <= 7 && days >= 0;
    }).length;
    
    const expiringIn15Days = contracts.filter((c: Contract) => {
      const days = getDaysRemaining(c.endDate);
      return days !== null && days <= 15 && days >= 0;
    }).length;
    
    const expiringIn30Days = contracts.filter((c: Contract) => {
      const days = getDaysRemaining(c.endDate);
      return days !== null && days <= 30 && days >= 0;
    }).length;
    
    const expiringIn60Days = contracts.filter((c: Contract) => {
      const days = getDaysRemaining(c.endDate);
      return days !== null && days <= 60 && days >= 0;
    }).length;
    
    const expiringIn180Days = contracts.filter((c: Contract) => {
      const days = getDaysRemaining(c.endDate);
      return days !== null && days <= 180 && days >= 0;
    }).length;
    
    const contractTypeCount = contracts.reduce((acc: Record<string, number>, c: Contract) => {
      acc[c.contractType] = (acc[c.contractType] || 0) + 1;
      return acc;
    }, {});

    return { 
      total, 
      active, 
      expiringSoon, 
      expired,
      expiringIn7Days,
      expiringIn15Days,
      expiringIn30Days,
      expiringIn60Days,
      expiringIn180Days,
      contractTypes: contractTypeCount
    };
  }, [contracts]);

  const tableColumns = [
    {
      key: "employeeNo",
      header: "Employee No",
      render: (item: Contract) => (
        <div className="font-medium text-gray-900 text-sm">
          {item.employeeNo || item.employeeId || "N/A"}
        </div>
      ),
    },
    {
      key: "employeeName",
      header: "Employee Name",
      render: (item: Contract) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
            <User className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.employeeName}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "contractType",
      header: "Contract Type",
      render: (item: Contract) => (
        <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-200">
          {item.contractType}
        </Badge>
      ),
    },
    {
      key: "endDate",
      header: "End Date",
      render: (item: Contract) => (
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">
            {formatDate(item.endDate)}
          </span>
        </div>
      ),
    },
    {
      key: "daysLeft",
      header: "Days Left",
      render: (item: Contract) => {
        const { daysLeft } = getContractStatus(item.endDate);
        if (daysLeft === null) {
          return <span className="text-gray-500 text-sm">N/A</span>;
        }
        if (daysLeft < 0) {
          return <span className="text-red-600 text-sm font-medium">Overdue by {Math.abs(daysLeft)}</span>;
        }
        return (
          <span className={`text-sm font-medium ${
            daysLeft <= 7 ? 'text-red-600' :
            daysLeft <= 15 ? 'text-orange-600' :
            daysLeft <= 30 ? 'text-amber-600' : 
            daysLeft <= 60 ? 'text-blue-600' : 
            'text-green-600'
          }`}>
            {daysLeft} days
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (item: Contract) => {
        const { status, color } = getContractStatus(item.endDate);
        return (
          <Badge variant="outline" className={`rounded-md text-xs font-medium py-1 px-2.5 ${color}`}>
            {status}
          </Badge>
        );
      },
    },
  ];

  const statsCards = [
    {
      title: "Total Contracts",
      count: contractStats.total,
      icon: FileText,
      color: "bg-blue-50 text-blue-700",
      bgColor: "bg-blue-50",
      borderColor: "border-blue-100",
      textColor: "text-blue-900"
    },
    {
      title: "Active",
      count: contractStats.active,
      icon: Clock,
      color: "bg-green-50 text-green-700",
      bgColor: "bg-green-50",
      borderColor: "border-green-100",
      textColor: "text-green-900"
    },
    {
      title: "Expiring in 7 Days",
      count: contractStats.expiringIn7Days,
      icon: AlertTriangle,
      color: "bg-red-50 text-red-700",
      bgColor: "bg-red-50",
      borderColor: "border-red-100",
      textColor: "text-red-900"
    },
    // {
    //   title: "Expiring in 30 Days",
    //   count: contractStats.expiringIn30Days,
    //   icon: AlertTriangle,
    //   color: "bg-amber-50 text-amber-700",
    //   bgColor: "bg-amber-50",
    //   borderColor: "border-amber-100",
    //   textColor: "text-amber-900"
    // },
    // {
    //   title: "Expiring in 60 Days",
    //   count: contractStats.expiringIn60Days,
    //   icon: Calendar,
    //   color: "bg-blue-50 text-blue-700",
    //   bgColor: "bg-blue-50",
    //   borderColor: "border-blue-100",
    //   textColor: "text-blue-900"
    // },
    // {
    //   title: "Expiring in 180 Days",
    //   count: contractStats.expiringIn180Days,
    //   icon: Calendar,
    //   color: "bg-purple-50 text-purple-700",
    //   bgColor: "bg-purple-50",
    //   borderColor: "border-purple-100",
    //   textColor: "text-purple-900"
    // },
    {
      title: "Expired",
      count: contractStats.expired,
      icon: Calendar,
      color: "bg-gray-50 text-gray-700",
      bgColor: "bg-gray-50",
      borderColor: "border-gray-100",
      textColor: "text-gray-900"
    }
  ];

  if (loadingContracts && isInitialLoad) {
    return (
      <HrPageShell
        title="Employee Contracts"
        description="Loading contract information..."
        roleBadge
      >
        <Skeleton />
      </HrPageShell>
    );
  }

  return (
    <HrPageShell
      title="Employee Contracts"
      description="Manage and monitor employee contracts, track expirations, and renewals"
      roleBadge
    >
      <div className="space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statsCards.map((card) => (
            <div
              key={card.title}
              className={`rounded-2xl border ${card.borderColor} ${card.bgColor} bg-white/50 backdrop-blur-sm shadow-sm p-4 space-y-2`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">
                    {card.title}
                  </p>
                  <p className={`text-2xl font-bold ${card.textColor} mt-1`}>
                    {card.count}
                  </p>
                </div>
                <div className={`p-2 rounded-lg ${card.color}`}>
                  <card.icon className="h-4 w-4" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Main Content */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          {/* Header */}
          <div className="px-6 py-5 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Contract Management
                  </h2>
                  <p className="text-sm text-gray-600">
                    View and manage all employee contracts
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Search and Filters */}
          <div className="p-6 border-b border-gray-200 bg-gray-50/50">
            <div className="space-y-4">
              {/* Search Bar */}
              <div className="flex items-center gap-3">
                <div className="flex-1 relative">
                  <input
                    type="text"
                    placeholder="Search by employee name or no..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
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

              {/* Filter Dropdowns - Updated with Date Filter and Sort */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Contract Type
                  </label>
                  <select
                    value={contractTypeFilter}
                    onChange={(e) => setContractTypeFilter(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  >
                    {contractTypes.map((type) => (
                      <option key={type as string} value={type as string}>
                        {type === "all" ? "All Types" : type as string}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  >
                    {statuses.map((status) => (
                      <option key={status as string} value={status as string}>
                        {status === "all" ? "All Statuses" : status as string}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Days Remaining
                  </label>
                  <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  >
                    {DATE_FILTER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Sort By
                  </label>
                  <select
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  >
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Active Filters Indicator */}
              {activeFiltersCount > 0 && (
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-blue-50 text-blue-700 border-blue-200">
                      {totalItems} contracts found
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
          {contractsError && (
            <div className="p-6">
              <Alert variant="destructive" className="bg-red-50 border-red-200">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle className="text-red-800">Error Loading Data</AlertTitle>
                <AlertDescription className="text-red-700">
                  {contractsError}
                </AlertDescription>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setContractsError(null);
                    setCurrentPage(1);
                  }}
                  className="mt-2 text-red-700 border-red-200 hover:bg-red-50"
                >
                  Retry
                </Button>
              </Alert>
            </div>
          )}

          {/* Contracts Table */}
          {!contractsError && (
            <div className="p-0">
              <ReusableTable
                data={contracts}
                columns={tableColumns}
                emptyMessage={
                  search ||
                  contractTypeFilter !== "all" ||
                  statusFilter !== "all" ||
                  dateFilter !== "all"
                    ? "No contracts match your current filters. Try adjusting your search criteria."
                    : "No contracts found in the system."
                }
                loading={loadingContracts && !isInitialLoad}
                hoverEffect={true}
                striped={true}
                onRowClick={(item: any) => {
                  handleViewDetails(item as Contract);
                }}
              />
            </div>
          )}

          {/* Pagination */}
          {!contractsError && totalItems > 0 && (
            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50/50">
              <PaginationComponent
                currentPage={currentPage}
                totalPages={totalPages}
                itemsPerPage={itemsPerPage}
                totalItems={totalItems}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={setItemsPerPage}
                itemsPerPageOptions={[5, 8, 10, 12, 16, 20]}
                showItemsPerPage={true}
                showInfo={true}
              />
            </div>
          )}
        </div>
      </div>
    </HrPageShell>
  );
}

export default function HrContractsPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <HrContractsPageContent />
    </Suspense>
  );
}
