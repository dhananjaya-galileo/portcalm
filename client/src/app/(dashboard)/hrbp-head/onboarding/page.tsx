"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  UserPlus,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Building,
  Users,
  FileText,
  Mail,
  Download,
  Eye,
  Hash,
  User,
  Briefcase
} from "lucide-react";
import SearchFilterHeader from "../../../../components/modules/hrbp/ui/SearchFilterHeader";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import {
  useHrbpHeadStore,
  hrbpHeadFilters,
  timelineUtils,
  type HrbpHeadCandidate,
} from "../../../../store/hrbp-head/hrbpHeadStore";
import { LOCAL_TIMELINE_STAGES, EXPAT_TIMELINE_STAGES } from "@/utils/onboarding-timeline";

export default function HrbpHeadCandidatesPage() {
  const router = useRouter();

  const {
    candidates,
    loading,
    error,
    fetchCandidates,
    clearError
  } = useHrbpHeadStore();

  // Local filter state
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [candidateTypeFilter, setCandidateTypeFilter] = useState("all");
  const [stepOrderFilter, setStepOrderFilter] = useState("all");
  const [stageKeyFilter, setStageKeyFilter] = useState("all");

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // The onboarding-stage filter can't be applied client-side (the stage is
  // computed server-side from documents/batches no candidate list row
  // carries), so selecting one re-fetches from the backend already narrowed
  // to that stage. The dropdown value is "LOCAL:<key>" / "EXPAT:<key>" (not
  // the bare key) because a few stage keys — e.g. INDUCTION_SCHEDULED — are
  // shared between the Local and Expat stage lists; the prefix is what picks
  // the matching candidateType so those don't bleed into each other.
  useEffect(() => {
    if (stageKeyFilter === "all") {
      fetchCandidates();
      return;
    }
    const [candidateType, stageKey] = stageKeyFilter.split(":") as [
      "LOCAL" | "EXPAT",
      string,
    ];
    fetchCandidates({ candidateType, stageKey });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageKeyFilter]);

  // Get unique values for filters using utility functions
  const roles = useMemo(() => {
    return ['all', ...hrbpHeadFilters.getUniqueRoles(candidates)];
  }, [candidates]);

  const statuses = useMemo(() => {
    return ['all', ...hrbpHeadFilters.getUniqueStatuses(candidates)];
  }, [candidates]);

  const candidateTypes = useMemo(() => {
    return ['all', ...new Set(candidates.map(c => c.candidateType).filter(Boolean))];
  }, [candidates]);

  const stepOrders = useMemo(() => {
    const steps = hrbpHeadFilters.getUniqueStepOrders(candidates);
    return ['all', ...steps.map(step => step.toString())];
  }, [candidates]);

  // Apply filters using the utility function
  const filteredCandidates = useMemo(() => {
    return hrbpHeadFilters.applyAllFilters(candidates, {
      search,
      role: roleFilter,
      status: statusFilter,
      candidateType: candidateTypeFilter,
      stepOrder: stepOrderFilter
    });
  }, [candidates, search, roleFilter, statusFilter, candidateTypeFilter, stepOrderFilter]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredCandidates.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedCandidates = filteredCandidates.slice(startIndex, endIndex);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, roleFilter, statusFilter, candidateTypeFilter, stepOrderFilter, stageKeyFilter, itemsPerPage]);

  // Clear all filters
  const clearFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
    setCandidateTypeFilter("all");
    setStepOrderFilter("all");
    setStageKeyFilter("all");
  };

  // Count active filters
  const activeFiltersCount = [
    roleFilter !== "all",
    statusFilter !== "all",
    candidateTypeFilter !== "all",
    stepOrderFilter !== "all",
    stageKeyFilter !== "all",
    search !== "",
  ].filter(Boolean).length;

  // Handle view details
  const handleViewDetails = (candidate: HrbpHeadCandidate) => {
    router.push(`/hrbp-head/candidates/${candidate.id}`);
  };

  // Define table columns for HRBP Head view
  const tableColumns = [
    {
      key: "candidateName",
      header: "Candidate",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
            <User className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.candidateName}
            </div>
            <div className="text-xs text-gray-500 mt-0.5">{item.id}</div>
          </div>
        </div>
      ),
    },
    {
      key: "candidateType",
      header: "Candidate Type",
      render: (item: HrbpHeadCandidate) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${hrbpHeadFilters.getCandidateTypeColor(item.candidateType)}`}
        >
          {item.candidateType}
        </Badge>
      ),
    },
    {
      key: "currentRole",
      header: "Current Role",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-gray-400" />
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium py-1 px-2.5 ${hrbpHeadFilters.getRoleColor(item.currentRole)}`}
          >
            {item.currentRole.replace('_', ' ')}
          </Badge>
        </div>
      ),
    },
    {
      key: "currentStep",
      header: "Current Step",
      render: (item: HrbpHeadCandidate) => (
        <div className="text-sm text-gray-700">
          {hrbpHeadFilters.getStepOrderLabel(item.currentStepOrder)}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: HrbpHeadCandidate) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${hrbpHeadFilters.getStatusColor(item.status)}`}
        >
          {item.status}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              handleViewDetails(item);
            }}
            className="group/btn rounded-md border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800 hover:border-blue-300 text-xs h-8 px-3"
          >
            <div className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              View Details
              <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
            </div>
          </Button>
        </div>
      ),
    },
  ];

  // Show skeleton while loading
  if (loading && !candidates.length) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {/* Header Section */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                <Users className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  HRBP Head - Candidate Management
                </h1>
                <p className="text-gray-600 text-sm mt-1">
                  Oversee and manage candidate workflows across all divisions
                </p>
              </div>
            </div>
            {/* <Button className="bg-blue-600 hover:bg-blue-700 text-white">
              <Download className="h-4 w-4 mr-2" />
              Export Report
            </Button> */}
          </div>

          {/* Search and Filters */}
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder="Search candidates by name or ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
                />
                <UserPlus className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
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
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role
                </label>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {roles.map((role) => (
                    <option key={role as string} value={role as string}>
                      {role === "all" ? "All Roles" : (role as string).replace('_', ' ')}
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
                  Candidate Type
                </label>
                <select
                  value={candidateTypeFilter}
                  onChange={(e) => setCandidateTypeFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {candidateTypes.map((type) => (
                    <option key={type as string} value={type as string}>
                      {type === "all" ? "All Types" : type as string}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Step Order
                </label>
                <select
                  value={stepOrderFilter}
                  onChange={(e) => setStepOrderFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {stepOrders.map((step) => (
                    <option key={step as string} value={step as string}>
                      {step === "all"
                        ? "All Steps"
                        : hrbpHeadFilters.getStepOrderLabel(parseInt(step as string))}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Onboarding Stage
                </label>
                <select
                  value={stageKeyFilter}
                  onChange={(e) => setStageKeyFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="all">All Stages</option>
                  <optgroup label="Local">
                    {LOCAL_TIMELINE_STAGES.map((stage) => (
                      <option key={`LOCAL:${stage.key}`} value={`LOCAL:${stage.key}`}>
                        {stage.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Expat">
                    {EXPAT_TIMELINE_STAGES.map((stage) => (
                      <option key={`EXPAT:${stage.key}`} value={`EXPAT:${stage.key}`}>
                        {stage.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {/* Active Filters Indicator */}
            {activeFiltersCount > 0 && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge className="bg-blue-50 text-blue-700 border-blue-200">
                    {filteredCandidates.length} candidates found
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
                onClick={() => {
                  clearError();
                  fetchCandidates();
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
              <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-blue-600">Total Candidates</p>
                    <p className="text-lg font-bold text-blue-900">
                      {filteredCandidates.length}
                    </p>
                  </div>
                  <Users className="h-5 w-5 text-blue-500" />
                </div>
              </div>

              <div className="border border-green-100 bg-green-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-green-600">
                      In Progress
                    </p>
                    <p className="text-lg font-bold text-green-900">
                      {filteredCandidates.filter(c => c.status === "IN_PROGRESS").length}
                    </p>
                  </div>
                  <Clock className="h-5 w-5 text-green-500" />
                </div>
              </div>

              <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-purple-600">
                      Pending Review
                    </p>
                    <p className="text-lg font-bold text-purple-900">
                      {filteredCandidates.filter(c => c.status === "PENDING").length}
                    </p>
                  </div>
                  <FileText className="h-5 w-5 text-purple-500" />
                </div>
              </div>

              <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600">
                      Division ER Tasks
                    </p>
                    <p className="text-lg font-bold text-amber-900">
                      {filteredCandidates.filter(c => c.currentRole === "DIVISION_ER").length}
                    </p>
                  </div>
                  <Briefcase className="h-5 w-5 text-amber-500" />
                </div>
              </div>
            </div>

            {/* Candidates Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={paginatedCandidates}
                  columns={tableColumns}
                  emptyMessage={
                    search ||
                      roleFilter !== "all" ||
                      statusFilter !== "all" ||
                      candidateTypeFilter !== "all" ||
                      stepOrderFilter !== "all"
                      ? "No candidates match your current filters. Try adjusting your search criteria."
                      : "No candidates found."
                  }
                  loading={loading}
                  hoverEffect={true}
                  striped={true}
                  onRowClick={(item: any) => {
                    handleViewDetails(item as HrbpHeadCandidate);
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