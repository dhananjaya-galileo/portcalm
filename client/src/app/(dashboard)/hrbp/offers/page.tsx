"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Download,
  Eye,
  XCircle,
  Send,
  Building
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import { type OfferManagementCandidate, offerManagementFilters } from "../../../../store/hrbp/hrbpStore";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { slugify } from "@/utils/slug-id";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
} from "@/components/common/useStatsCardFilter";
import { useHrbpStatsCard } from "@/components/modules/hrbp/useHrbpStatsCard";
import { getHrbpOnboardingCandidates } from "@/api/hrbp";
import { runHrMasterCandidateExport } from "@/components/modules/hrbp/utils/runHrMasterExport";
import {
  buildExportDateRangeParams,
  HrExportDateRangeFilter,
} from "@/components/modules/hrbp/ui/HrExportDateRangeFilter";
import { HrFilterActions } from "@/components/modules/hrbp/ui/HrFilterActions";
import {
  countActiveFlags,
  useHrAppliedFilters,
} from "@/components/modules/hrbp/ui/useHrAppliedFilters";

type DateFilterMode = "all" | "day" | "month";

const OFFER_FILTERS = {
  search: "",
  divisionFilter: "all",
  offerStatusFilter: "all",
  expiryFilter: "all",
  fromDate: "",
  toDate: "",
  divisionHeadDateMode: "all" as DateFilterMode,
  divisionHeadDateValue: "",
};

function countOfferActiveFilters(filters: typeof OFFER_FILTERS) {
  return countActiveFlags([
    filters.divisionFilter !== "all",
    filters.offerStatusFilter !== "all",
    filters.expiryFilter !== "all",
    filters.search !== "",
    filters.fromDate !== "",
    filters.toDate !== "",
    filters.divisionHeadDateMode !== "all",
  ]);
}

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive createdFrom/createdTo range for the backend. Despite the param
 * names, the backend filters by the candidate's Division Head approval date. */
function getDivisionHeadDateRange(
  mode: DateFilterMode,
  value: string,
): { createdFrom?: string; createdTo?: string } {
  if (mode === "day" && value) {
    return { createdFrom: `${value}T00:00:00`, createdTo: `${value}T23:59:59.999` };
  }
  if (mode === "month" && value) {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) return {};
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    return { createdFrom: start.toISOString(), createdTo: end.toISOString() };
  }
  return {};
}

type OfferApiItem = OfferManagementCandidate & {
  divisionCode?: string;
  currentStepOrder?: number;
};

function HrOffersPageContent() {
  const router = useRouter();
  const [offerManagementCandidates, setOfferManagementCandidates] = useState<OfferApiItem[]>([]);
  const [offerManagementLoading, setOfferManagementLoading] = useState(true);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [offerManagementError, setOfferManagementError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [availableDivisions, setAvailableDivisions] = useState<string[]>(["all"]);

  const {
    draft: filters,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion,
    hasPendingChanges,
  } = useHrAppliedFilters(OFFER_FILTERS, STATS_CARD_URL_PARAMS);
  const {
    statsCardOn,
    statsCardParams,
    statsCardLabel,
    clearStatsCard,
    subDivisionCode,
    clearSubDivision,
  } = useHrbpStatsCard();
  // A stat card sets its own records and date: the page's step and date filters
  // are off, since a past date can include offers that have since moved on.
  const offerListScope = (filters: typeof OFFER_FILTERS, stepOrders: number[]) =>
    statsCardParams ?? {
      subDivisionCode,
      stepOrders,
      ...buildExportDateRangeParams(filters.fromDate, filters.toDate),
      ...getDivisionHeadDateRange(
        filters.divisionHeadDateMode,
        filters.divisionHeadDateValue,
      ),
    };

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const fetchOffers = async () => {
      setOfferManagementLoading(true);
      setOfferManagementError(null);
      try {
        const stepOrders =
          applied.offerStatusFilter === "SENT"
            ? [5]
            : applied.offerStatusFilter === "ACCEPTED"
              ? [6]
              : [5, 6];

        const response = await getHrbpOnboardingCandidates({
          page: currentPage,
          limit: itemsPerPage,
          search: applied.search.trim() || undefined,
          divisionCode: applied.divisionFilter,
          ...offerListScope(applied, stepOrders),
        });

        if (response?.success) {
          const payload = response.data;
          const items = Array.isArray(payload) ? payload : payload.items || [];
          const total = Array.isArray(payload) ? items.length : payload.total || 0;
          const mapped = items.map((c: any) => {
            let daysUntilExpiry = undefined;
            if (c.offerLetterExpiryDate) {
              const expiryDate = new Date(c.offerLetterExpiryDate);
              const today = new Date();
              const diffTime = expiryDate.getTime() - today.getTime();
              daysUntilExpiry = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            }
            return {
              ...c,
              offerStatus: c.currentStepOrder >= 6 ? "ACCEPTED" : "SENT",
              daysUntilExpiry,
            } as OfferApiItem;
          });

          const filteredByExpiry =
            applied.expiryFilter === "all"
              ? mapped
              : mapped.filter((candidate) => {
                if (applied.expiryFilter === "valid") {
                  return candidate.daysUntilExpiry !== undefined && candidate.daysUntilExpiry > 3;
                }
                if (applied.expiryFilter === "expiring-soon") {
                  return (
                    candidate.daysUntilExpiry !== undefined &&
                    candidate.daysUntilExpiry <= 3 &&
                    candidate.daysUntilExpiry > 0
                  );
                }
                if (applied.expiryFilter === "expired") {
                  return candidate.daysUntilExpiry !== undefined && candidate.daysUntilExpiry <= 0;
                }
                return true;
              });

          setOfferManagementCandidates(filteredByExpiry);
          setTotalItems(total);
          setTotalPages(Array.isArray(payload) ? 1 : Math.max(1, payload.total ? Math.ceil(payload.total / (payload.limit || itemsPerPage)) : 1));
          const divisions = Array.from(
            new Set(items.map((c: any) => c.divisionCode).filter(Boolean)),
          ).sort();
          setAvailableDivisions(["all", ...divisions]);
        } else {
          setOfferManagementCandidates([]);
          setTotalItems(0);
          setTotalPages(1);
          setOfferManagementError("Failed to fetch offer candidates");
        }
      } catch (error: any) {
        setOfferManagementCandidates([]);
        setTotalItems(0);
        setTotalPages(1);
        setOfferManagementError(error?.message || "Failed to fetch offer candidates");
      } finally {
        setOfferManagementLoading(false);
        setIsInitialLoad(false);
      }
    };

    fetchOffers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, itemsPerPage, applyVersion, applied, statsCardParams, subDivisionCode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  const activeFiltersCount = countOfferActiveFilters(applied);

  const handleApplyFilters = () => {
    applyFilters();
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    clearFilters();
    setCurrentPage(1);
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const stepOrders =
        applied.offerStatusFilter === "SENT"
          ? [5]
          : applied.offerStatusFilter === "ACCEPTED"
            ? [6]
            : [5, 6];

      const response = await getHrbpOnboardingCandidates({
        page: 1,
        limit: 10000,
        search: applied.search.trim() || undefined,
        divisionCode: applied.divisionFilter,
        ...offerListScope(applied, stepOrders),
      });

      const payload = response?.data;
      const items = Array.isArray(payload) ? payload : payload?.items || [];
      const mapped = items.map((c: any) => {
        let daysUntilExpiry: number | undefined;
        if (c.offerLetterExpiryDate) {
          const expiryDate = new Date(c.offerLetterExpiryDate);
          const today = new Date();
          daysUntilExpiry = Math.ceil(
            (expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
          );
        }
        return {
          ...c,
          offerStatus: c.currentStepOrder >= 6 ? "ACCEPTED" : "SENT",
          daysUntilExpiry,
        } as OfferApiItem;
      });

      const filteredByExpiry =
        applied.expiryFilter === "all"
          ? mapped
          : mapped.filter((candidate) => {
              if (applied.expiryFilter === "valid") {
                return (
                  candidate.daysUntilExpiry !== undefined &&
                  candidate.daysUntilExpiry > 3
                );
              }
              if (applied.expiryFilter === "expiring-soon") {
                return (
                  candidate.daysUntilExpiry !== undefined &&
                  candidate.daysUntilExpiry <= 3 &&
                  candidate.daysUntilExpiry > 0
                );
              }
              if (applied.expiryFilter === "expired") {
                return (
                  candidate.daysUntilExpiry !== undefined &&
                  candidate.daysUntilExpiry <= 0
                );
              }
              return true;
            });

      const exportIds = filteredByExpiry
        .map((candidate) => candidate.id)
        .filter((id): id is string => Boolean(id));

      // Nothing behind the card: without ids the export below would be unfiltered.
      if (statsCardOn && exportIds.length === 0) return;

      await runHrMasterCandidateExport("hrbp", {
        candidateIds: exportIds.length ? exportIds : undefined,
        sheetName: "Offer Management",
        filenamePrefix: "offer_management",
      });
    } catch {
      // Export failed silently
    } finally {
      setIsExporting(false);
    }
  };

  // Get unique values for filters - exactly like onboarding
  const offerStatuses = useMemo(() => {
    const uniqueStatuses = Array.from(new Set(
      offerManagementCandidates.map((c: OfferManagementCandidate) => c.offerStatus).filter(Boolean)
    ));
    return ['all', ...uniqueStatuses];
  }, [offerManagementCandidates]);

  // Handle view details
  const handleViewDetails = (candidate: OfferManagementCandidate) => {
  const base = `/hrbp/offers/${candidate.id}?name=${encodeURIComponent(
    slugify((candidate.fullName || candidate.candidateName || "").toString())
  )}`;
  router.push(base);
};

  // Define table columns
  const tableColumns = [
    {
      key: "fullName",
      header: "Candidate Name / Email",
      render: (item: OfferManagementCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-purple-100 flex items-center justify-center">
            <FileText className="h-4 w-4 text-purple-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.candidateName || item.fullName}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">{item.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "contactNumber",
      header: "Mobile Number",
      render: (item: OfferManagementCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.contactNumber}</span>
        </div>
      ),
    },
    {
      key: "candidateType",
      header: "Candidate Type",
      render: (item: OfferManagementCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.candidateType}</span>
        </div>
      ),
    },
    {
      key: "divisionCode",
      header: "Division",
      render: (item: OfferManagementCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.divisionCode}</span>
        </div>
      ),
    },
    {
      key: "offerStatus",
      header: "Offer Status",
      render: (item: OfferManagementCandidate) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 flex items-center ${offerManagementFilters.getOfferStatusColor(item.offerStatus)}`}
        >
          {item.offerStatus === 'ACCEPTED' ? (
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
          ) : (
            <Send className="h-3.5 w-3.5 mr-1" />
          )}
          {item.offerStatus}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: OfferManagementCandidate) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              handleViewDetails(item);
            }}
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

  // Stats cards
  const offerManagementStats = useMemo(() => {
    const totalOffers = totalItems;
    const pendingOffers = offerManagementCandidates.filter((c) => c.offerStatus === "SENT").length;
    const acceptedOffers = offerManagementCandidates.filter((c) => c.offerStatus === "ACCEPTED").length;
    const expiringSoon = offerManagementCandidates.filter(
      (c) => c.daysUntilExpiry !== undefined && c.daysUntilExpiry >= 0 && c.daysUntilExpiry <= 3,
    ).length;
    const expired = offerManagementCandidates.filter(
      (c) => c.daysUntilExpiry !== undefined && c.daysUntilExpiry < 0,
    ).length;
    return { totalOffers, pendingOffers, acceptedOffers, expiringSoon, expired };
  }, [offerManagementCandidates, totalItems]);

  const statsCards = [
    {
      title: "Total Offers",
      count: offerManagementStats.totalOffers,
      icon: FileText,
      color: "bg-purple-50 text-purple-700",
      bgColor: "bg-purple-50",
      borderColor: "border-purple-100",
      textColor: "text-purple-900"
    },
    {
      title: "Pending",
      count: offerManagementStats.pendingOffers,
      icon: Send,
      color: "bg-blue-50 text-blue-700",
      bgColor: "bg-blue-50",
      borderColor: "border-blue-100",
      textColor: "text-blue-900"
    },
    {
      title: "Accepted",
      count: offerManagementStats.acceptedOffers,
      icon: CheckCircle2,
      color: "bg-green-50 text-green-700",
      bgColor: "bg-green-50",
      borderColor: "border-green-100",
      textColor: "text-green-900"
    },
    // {
    //   title: "Expiring Soon",
    //   count: offerManagementStats.expiringSoon,
    //   icon: AlertTriangle,
    //   color: "bg-amber-50 text-amber-700",
    //   bgColor: "bg-amber-50",
    //   borderColor: "border-amber-100",
    //   textColor: "text-amber-900"
    // },
    // {
    //   title: "Expired",
    //   count: offerManagementStats.expired,
    //   icon: XCircle,
    //   color: "bg-red-50 text-red-700",
    //   bgColor: "bg-red-50",
    //   borderColor: "border-red-100",
    //   textColor: "text-red-900"
    // }
  ];

  // Show skeleton while loading
  if (offerManagementLoading && isInitialLoad) {
    return (
      <HrPageShell
        title="Offer Management"
        description="Track and manage offer letters for candidates"
        roleBadge
      >
        <Skeleton />
      </HrPageShell>
    );
  }

  return (
    <HrPageShell
      title="Offer Management"
      description="Track and manage offer letters for candidates across all divisions"
      roleBadge
    >
      <div className="space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {subDivisionCode && (
          <StatsCardBanner
            label={`Sub-division ${subDivisionCode}`}
            onClear={clearSubDivision}
          />
        )}
        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
                <div className="p-2 rounded-lg bg-purple-100 text-purple-700">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Offer Management
                  </h2>
                  <p className="text-sm text-gray-600">
                    View and manage all candidate offers
                  </p>
                </div>
              </div>
              <Button
                className="bg-purple-600 hover:bg-purple-700 text-white"
                onClick={handleExportExcel}
                disabled={isExporting || offerManagementLoading}
              >
                <Download className={`h-4 w-4 mr-2 ${isExporting ? "animate-bounce" : ""}`} />
                {isExporting ? "Exporting..." : "Export"}
              </Button>
            </div>
          </div>

          {/* Search and Filters - EXACTLY like Onboarding structure */}
          <div className="p-6 border-b border-gray-200 bg-gray-50/50">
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

              {/* Filter Row - Exactly like onboarding with 3 columns */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Division Filter - Exactly like onboarding */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Division
                  </label>
                  <select
                    value={filters.divisionFilter}
                    onChange={(e) => patchDraft({ divisionFilter: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                  >
                    {availableDivisions.map((division) => (
                      <option key={division as string} value={division as string}>
                        {division === "all" ? "All Divisions" : (division as string)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Offer Status Filter */}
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

                {/* Expiry Status Filter */}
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

              {!statsCardOn && (
                <>
                  <HrExportDateRangeFilter
                    fromDate={filters.fromDate}
                    toDate={filters.toDate}
                    onFromDateChange={(value) => patchDraft({ fromDate: value })}
                    onToDateChange={(value) => patchDraft({ toDate: value })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Division Head Approved
                      </label>
                      <select
                        value={filters.divisionHeadDateMode}
                        onChange={(e) => {
                          const mode = e.target.value as DateFilterMode;
                          patchDraft({ divisionHeadDateMode: mode, divisionHeadDateValue: "" });
                        }}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                      >
                        <option value="all">All Time</option>
                        <option value="day">Day</option>
                        <option value="month">Month</option>
                      </select>
                    </div>
                    {filters.divisionHeadDateMode === "day" && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Day
                        </label>
                        <input
                          type="date"
                          value={filters.divisionHeadDateValue}
                          onChange={(e) => patchDraft({ divisionHeadDateValue: e.target.value })}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                        />
                      </div>
                    )}
                    {filters.divisionHeadDateMode === "month" && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Month
                        </label>
                        <input
                          type="month"
                          value={filters.divisionHeadDateValue}
                          onChange={(e) => patchDraft({ divisionHeadDateValue: e.target.value })}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
                        />
                      </div>
                    )}
                  </div>
                </>
              )}

              <HrFilterActions
                resultCount={totalItems}
                resultLabel="offers found"
                activeFiltersCount={activeFiltersCount}
                hasPendingChanges={hasPendingChanges}
                loading={offerManagementLoading}
                onApply={handleApplyFilters}
                onClear={handleClearFilters}
              />
            </div>
          </div>

          {/* Error State */}
          {offerManagementError && (
            <div className="p-6">
              <Alert variant="destructive" className="bg-red-50 border-red-200">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle className="text-red-800">Error Loading Data</AlertTitle>
                <AlertDescription className="text-red-700">
                  {offerManagementError}
                </AlertDescription>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOfferManagementError(null);
                    setCurrentPage(1);
                  }}
                  className="mt-2 text-red-700 border-red-200 hover:bg-red-50"
                >
                  Retry
                </Button>
              </Alert>
            </div>
          )}

          {/* Offers Table */}
          {!offerManagementError && (
            <div className="p-0">
              <ReusableTable
                data={offerManagementCandidates}
                columns={tableColumns}
                emptyMessage={
                  applied.search ||
                    applied.divisionFilter !== "all" ||
                    applied.offerStatusFilter !== "all" ||
                    applied.expiryFilter !== "all"
                    ? "No offers match your current filters. Try adjusting your search criteria."
                    : "No offers found in the system. Candidates must be in Step 5 or 6 to appear here."
                }
                loading={offerManagementLoading && !isInitialLoad}
                hoverEffect={true}
                striped={true}
                onRowClick={(item: any) => {
                  handleViewDetails(item as OfferManagementCandidate);
                }}
              />
            </div>
          )}

          {/* Pagination */}
          {!offerManagementError && totalItems > 0 && (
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

export default function HrOffersPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <HrOffersPageContent />
    </Suspense>
  );
}
