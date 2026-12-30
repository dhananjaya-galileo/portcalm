"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FileText,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Building,
  Users,
  Mail,
  Download,
  Eye,
  Hash,
  DollarSign,
  XCircle,
  Hourglass
} from "lucide-react";
import SearchFilterHeader from "../../../../components/modules/hrbp/ui/SearchFilterHeader";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import {
  useHrbpStore,
  type OfferCandidate,
} from "../../../../store/hrbp/hrbpStore";
import { runHrMasterCandidateExport } from "@/components/modules/hrbp/utils/runHrMasterExport";
import { isWithinDateRange } from "@/utils/dateRangeFilter";
import {
  buildExportDateRangeParams,
  HrExportDateRangeFilter,
} from "@/components/modules/hrbp/ui/HrExportDateRangeFilter";
import { HrFilterActions } from "@/components/modules/hrbp/ui/HrFilterActions";
import {
  countActiveFlags,
  useHrAppliedFilters,
} from "@/components/modules/hrbp/ui/useHrAppliedFilters";

const PENDING_OFFER_FILTERS = {
  search: "",
  divisionFilter: "all",
  offerStatusFilter: "all",
  expiryFilter: "all",
  fromDate: "",
  toDate: "",
};

function countPendingOfferActiveFilters(filters: typeof PENDING_OFFER_FILTERS) {
  return countActiveFlags([
    filters.divisionFilter !== "all",
    filters.offerStatusFilter !== "all",
    filters.expiryFilter !== "all",
    filters.search !== "",
    filters.fromDate !== "",
    filters.toDate !== "",
  ]);
}

function PendingOffersPageContent() {
  const router = useRouter();
  const {
    offerCandidates,
    loading,
    error,
    fetchOfferCandidates,
    clearError
  } = useHrbpStore();

  const {
    draft: filters,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion,
    hasPendingChanges,
  } = useHrAppliedFilters(PENDING_OFFER_FILTERS);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [isExporting, setIsExporting] = useState(false);

  // Fetch offer candidates on mount
  useEffect(() => {
    fetchOfferCandidates();
  }, [fetchOfferCandidates]);

  // Get unique values for filters
  const divisions = useMemo(() => {
    const uniqueDivisions = Array.from(new Set(
      offerCandidates.map((c: OfferCandidate) => c.division).filter(Boolean)
    ));
    return ['all', ...uniqueDivisions];
  }, [offerCandidates]);

  const offerStatuses = useMemo(() => {
    const uniqueStatuses = Array.from(new Set(
      offerCandidates
        .map((c: OfferCandidate) => c.offerLetterStatus || c.status)
        .filter(Boolean)
    ));
    return ['all', ...uniqueStatuses];
  }, [offerCandidates]);

  // Apply filters
  const filteredCandidates = useMemo(() => {
    return offerCandidates.filter((candidate: OfferCandidate) => {
      const searchMatch = !applied.search ||
        candidate.fullName?.toLowerCase().includes(applied.search.toLowerCase()) ||
        candidate.candidateId?.toLowerCase().includes(applied.search.toLowerCase()) ||
        candidate.email?.toLowerCase().includes(applied.search.toLowerCase()) ||
        candidate.designation?.toLowerCase().includes(applied.search.toLowerCase());

      const divisionMatch = applied.divisionFilter === "all" || candidate.division === applied.divisionFilter;

      const statusMatch = applied.offerStatusFilter === "all" ||
        (candidate.offerLetterStatus || candidate.status) === applied.offerStatusFilter;

      let expiryMatch = true;
      if (applied.expiryFilter === "expired") {
        expiryMatch = candidate.daysUntilExpiry !== undefined && candidate.daysUntilExpiry < 0;
      } else if (applied.expiryFilter === "expiring-soon") {
        expiryMatch = candidate.daysUntilExpiry !== undefined &&
          candidate.daysUntilExpiry >= 0 && candidate.daysUntilExpiry <= 3;
      } else if (applied.expiryFilter === "valid") {
        expiryMatch = candidate.daysUntilExpiry !== undefined && candidate.daysUntilExpiry > 3;
      }

      const dateMatch = isWithinDateRange(
        candidate.commencementDate ?? candidate.startDate ?? candidate.updatedAt,
        applied.fromDate,
        applied.toDate,
      );

      return searchMatch && divisionMatch && statusMatch && expiryMatch && dateMatch;
    });
  }, [offerCandidates, applied, applyVersion]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredCandidates.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedCandidates = filteredCandidates.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  const activeFiltersCount = countPendingOfferActiveFilters(applied);

  const handleApplyFilters = () => {
    applyFilters();
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    clearFilters();
    setCurrentPage(1);
  };

  const handleExportExcel = async () => {
    const exportIds = filteredCandidates
      .map((candidate) => candidate.id)
      .filter((id): id is string => Boolean(id));

    try {
      setIsExporting(true);
      await runHrMasterCandidateExport("hrbp", {
        candidateIds: exportIds.length ? exportIds : undefined,
        sheetName: "Pending Offers",
        filenamePrefix: "pending_offers",
      });
    } catch {
      // Export failed silently
    } finally {
      setIsExporting(false);
    }
  };

  // Get offer status badge color
  const getOfferStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "SENT":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "VIEWED":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "ACCEPTED":
        return "bg-green-100 text-green-800 border-green-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      case "EXPIRED":
        return "bg-gray-100 text-gray-800 border-gray-200";
      case "COUNTER_OFFER":
        return "bg-amber-100 text-amber-800 border-amber-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get expiry badge color
  const getExpiryColor = (daysUntilExpiry?: number) => {
    if (!daysUntilExpiry) return "bg-gray-100 text-gray-800 border-gray-200";
    
    if (daysUntilExpiry < 0) {
      return "bg-red-100 text-red-800 border-red-200";
    } else if (daysUntilExpiry <= 3) {
      return "bg-amber-100 text-amber-800 border-amber-200";
    } else if (daysUntilExpiry <= 7) {
      return "bg-blue-100 text-blue-800 border-blue-200";
    } else {
      return "bg-green-100 text-green-800 border-green-200";
    }
  };

  // Get expiry text
  const getExpiryText = (daysUntilExpiry?: number) => {
    if (daysUntilExpiry === undefined) return "No expiry";
    if (daysUntilExpiry < 0) {
      return `Expired ${Math.abs(daysUntilExpiry)} days ago`;
    }
    return `${daysUntilExpiry} days left`;
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACCEPTED":
        return <CheckCircle2 className="h-3.5 w-3.5 mr-1" />;
      case "REJECTED":
        return <XCircle className="h-3.5 w-3.5 mr-1" />;
      case "SENT":
      case "VIEWED":
        return <Clock className="h-3.5 w-3.5 mr-1" />;
      case "EXPIRED":
        return <AlertTriangle className="h-3.5 w-3.5 mr-1" />;
      case "COUNTER_OFFER":
        return <Hourglass className="h-3.5 w-3.5 mr-1" />;
      default:
        return null;
    }
  };

  // Handle view details
  const handleViewDetails = (candidate: OfferCandidate) => {
    router.push(`/hrbp/PendingOffers/${candidate.id}`);
  };

  // Define table columns
  const tableColumns = [
    {
      key: "candidateId",
      header: "Candidate ID",
      render: (item: OfferCandidate) => (
        <div className="font-medium text-gray-900 text-sm">
          {item.id || item.id?.slice(0, 8)}
        </div>
      ),
    },
    {
      key: "fullName",
      header: "Candidate Name",
      render: (item: OfferCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-purple-100 flex items-center justify-center">
            <FileText className="h-4 w-4 text-purple-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.candidateName}
            </div>
            <div className="text-xs text-gray-500">{item.designation}</div>
          </div>
        </div>
      ),
    },
    {
      key: "division",
      header: "Current Role",
      render: (item: OfferCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.currentRole}</span> 
        </div>
      ),
    },
    {
      key: "offerStatus",
      header: "Offer Status",
      render: (item: OfferCandidate) => {
        const status = item.offerLetterStatus || item.status;
        return (
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium py-1 px-2.5 flex items-center ${getOfferStatusColor(status)}`}
          >
            {getStatusIcon(status)}
            {status || "PENDING"}
          </Badge>
        );
      },
    },
    // {
    //   key: "expiry",
    //   header: "Expiry Status",
    //   render: (item: OfferCandidate) => (
    //     <Badge
    //       variant="outline"
    //       className={`rounded-md text-xs font-medium py-1 px-2.5 ${getExpiryColor(item.daysUntilExpiry)}`}
    //     >
    //       <Clock className="h-3.5 w-3.5 mr-1" />
    //       {getExpiryText(item.daysUntilExpiry)}
    //     </Badge>
    //   ),
    // },
    // {
    //   key: "salary",
    //   header: "Offered Salary",
    //   render: (item: OfferCandidate) => (
    //     <div className="flex items-center gap-2">
    //       <DollarSign className="h-4 w-4 text-gray-400" />
    //       <span className="text-gray-700 text-sm">
    //         {item.salaryOffered 
    //           ? new Intl.NumberFormat('en-US', {
    //               style: 'currency',
    //               currency: 'LKR',
    //               minimumFractionDigits: 0,
    //               maximumFractionDigits: 0,
    //             }).format(item.salaryOffered)
    //           : 'TBD'}
    //       </span>
    //     </div>
    //   ),
    // },
    // {
    //   key: "sentDate",
    //   header: "Sent Date",
    //   render: (item: OfferCandidate) => (
    //     <div className="flex items-center gap-2">
    //       <Calendar className="h-4 w-4 text-gray-400" />
    //       <span className="text-gray-700 text-sm">
    //         {item.offerLetterSentDate 
    //           ? new Date(item.offerLetterSentDate).toLocaleDateString()
    //           : 'Not sent'}
    //       </span>
    //     </div>
    //   ),
    // },
    {
      key: "action",
      header: "Action",
      render: (item: OfferCandidate) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleViewDetails(item)}
            className="group/btn rounded-md border-purple-200 text-purple-700 hover:bg-purple-50 hover:text-purple-800 hover:border-purple-300 text-xs h-8 px-3"
          >
            <div className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              View Offer
              <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
            </div>
          </Button>
        </div>
      ),
    },
  ];

  // Show skeleton while loading
  if (loading && !offerCandidates.length) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {/* Header Section */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-purple-100 flex items-center justify-center">
                <FileText className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Pending Offers Management
                </h1>
                <p className="text-gray-600 text-sm mt-1">
                  Track and manage offer letters awaiting candidate response
                </p>
              </div>
            </div>
            <Button
              className="bg-purple-600 hover:bg-purple-700 text-white"
              onClick={handleExportExcel}
              disabled={isExporting || loading}
            >
              <Download className={`h-4 w-4 mr-2 ${isExporting ? "animate-bounce" : ""}`} />
              {isExporting ? "Exporting..." : "Export"}
            </Button>
          </div>

          {/* Search and Filters */}
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder="Search candidates by name, ID, email, or designation..."
                  value={filters.search}
                  onChange={(e) => patchDraft({ search: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition"
                />
                <FileText className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              </div>
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Division
                </label>
                <select
                  value={filters.divisionFilter}
                  onChange={(e) => patchDraft({ divisionFilter: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                >
                  {divisions.map((division) => (
                    <option key={division as string} value={division as string}>
                      {division === "all" ? "All Divisions" : division as string}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Offer Status
                </label>
                <select
                  value={filters.offerStatusFilter}
                  onChange={(e) => patchDraft({ offerStatusFilter: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                >
                  {offerStatuses.map((status) => (
                    <option key={status as string} value={status as string}>
                      {status === "all" ? "All Statuses" : status as string}
                    </option>
                  ))}
                </select>
              </div>

              {/* <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expiry Status
                </label>
                <select
                  value={expiryFilter}
                  onChange={(e) => setExpiryFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                >
                  <option value="all">All Offers</option>
                  <option value="valid">Valid (3+ days)</option>
                  <option value="expiring-soon">Expiring Soon (≤ 3 days)</option>
                  <option value="expired">Expired</option>
                </select>
              </div> */}
            </div>

            <HrExportDateRangeFilter
              fromDate={filters.fromDate}
              toDate={filters.toDate}
              onFromDateChange={(value) => patchDraft({ fromDate: value })}
              onToDateChange={(value) => patchDraft({ toDate: value })}
            />

            <HrFilterActions
              resultCount={filteredCandidates.length}
              resultLabel="offers found"
              activeFiltersCount={activeFiltersCount}
              hasPendingChanges={hasPendingChanges}
              loading={loading}
              onApply={handleApplyFilters}
              onClear={handleClearFilters}
            />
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
                onClick={() => {
                  clearError();
                  fetchOfferCandidates();
                }}
                className="text-red-700 border-red-200 hover:bg-red-50"
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Content */}
        {!loading && !error && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-purple-600">Total Pending Offers</p>
                    <p className="text-lg font-bold text-purple-900">
                      {filteredCandidates.length}
                    </p>
                  </div>
                  <Users className="h-5 w-5 text-purple-500" />
                </div>
              </div>

              <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-blue-600">Sent/Viewed</p>
                    <p className="text-lg font-bold text-blue-900">
                      {filteredCandidates.filter((c: OfferCandidate) => 
                        (c.offerLetterStatus || c.status) === "SENT" || 
                        (c.offerLetterStatus || c.status) === "VIEWED"
                      ).length}
                    </p>
                  </div>
                  <Clock className="h-5 w-5 text-blue-500" />
                </div>
              </div>

              {/* <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600">
                      Expiring Soon (≤ 3 days)
                    </p>
                    <p className="text-lg font-bold text-amber-900">
                      {filteredCandidates.filter((c: OfferCandidate) => 
                        c.daysUntilExpiry !== undefined && 
                        c.daysUntilExpiry >= 0 && 
                        c.daysUntilExpiry <= 3
                      ).length}
                    </p>
                  </div>
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                </div>
              </div> */}

              {/* <div className="border border-red-100 bg-red-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-red-600">Expired</p>
                    <p className="text-lg font-bold text-red-900">
                      {filteredCandidates.filter((c: OfferCandidate) => 
                        c.daysUntilExpiry !== undefined && c.daysUntilExpiry < 0
                      ).length}
                    </p>
                  </div>
                  <XCircle className="h-5 w-5 text-red-500" />
                </div>
              </div> */}
            </div>

            {/* Offers Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={paginatedCandidates}
                  columns={tableColumns}
                  emptyMessage={
                    applied.search ||
                    applied.divisionFilter !== "all" ||
                    applied.offerStatusFilter !== "all" ||
                    applied.expiryFilter !== "all"
                      ? "No offers match your current filters. Try adjusting your search criteria."
                      : "No pending offers found in your division."
                  }
                  loading={loading}
                  hoverEffect={true}
                  striped={true}
                  onRowClick={(item: any) => {
                    handleViewDetails(item as OfferCandidate);
                  }}
                />
              </CardContent>
            </Card>
          </>
        )}

        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          totalItems={filteredCandidates.length}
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

export default function PendingOffersPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <PendingOffersPageContent />
    </Suspense>
  );
}
