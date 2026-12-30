"use client";

import { useState } from "react";
import { Search, Filter, RefreshCw, ChevronDown, X, Download, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface SearchFilterHeaderProps {
  // Search
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;

  // Status Filter
  statusFilter?: string;
  onStatusChange?: (value: string) => void;
  availableStatuses?: string[];

  // Employment Type Filter
  employmentTypeFilter?: string;
  onEmploymentTypeChange?: (value: string) => void;
  availableEmploymentTypes?: string[];

  // Employment Status Filter
  employmentStatusFilter?: string;
  onEmploymentStatusChange?: (value: string) => void;
  availableEmploymentStatuses?: string[];

  // Division Filter
  divisionFilter?: string;
  onDivisionChange?: (value: string) => void;
  availableDivisions?: string[];

  // Expat Filter
  expatFilter?: string;
  onExpatFilterChange?: (value: string) => void;

  // Visa Type Filter
  visaTypeFilter?: string;
  onVisaTypeChange?: (value: string) => void;
  availableVisaTypes?: string[];

  // Batch No Filter
  batchNoFilter?: string;
  onBatchNoChange?: (value: string) => void;
  availableBatchNos?: string[];

  // Action handlers
  onClearFilters: () => void;
  onRefresh: () => void;
  onExport?: () => void;
  onCreateNew?: () => void;

  // States
  loading: boolean;
  totalCount: number;
  filteredCount: number;
  activeFiltersCount: number;

  // Pagination info
  showPaginationInfo?: boolean;
  currentPage?: number;
  totalPages?: number;
  itemsPerPage?: number;
  startIndex?: number;
  endIndex?: number;

  // Display
  title: string;
  description?: string;
  icon?: React.ReactNode;
  showExportButton?: boolean;
  showCreateButton?: boolean;
  createButtonLabel?: string;
}

export default function SearchFilterHeader({
  // Search
  search,
  onSearchChange,
  searchPlaceholder = "Search...",

  // Filters
  statusFilter,
  onStatusChange,
  availableStatuses = [],
  employmentTypeFilter,
  onEmploymentTypeChange,
  availableEmploymentTypes = [],
  employmentStatusFilter,
  onEmploymentStatusChange,
  availableEmploymentStatuses = [],
  divisionFilter,
  onDivisionChange,
  availableDivisions = [],
  expatFilter,
  onExpatFilterChange,
  visaTypeFilter,
  onVisaTypeChange,
  availableVisaTypes = [],
  batchNoFilter,
  onBatchNoChange,
  availableBatchNos = [],

  // Actions
  onClearFilters,
  onRefresh,
  onExport,
  onCreateNew,

  // States
  loading,
  totalCount,
  filteredCount,
  activeFiltersCount,

  // Pagination
  showPaginationInfo = false,
  currentPage,
  totalPages,
  itemsPerPage,
  startIndex,
  endIndex,

  // Display
  title,
  description,
  icon,
  showExportButton = false,
  showCreateButton = false,
  createButtonLabel = "Create New",
}: SearchFilterHeaderProps) {
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {icon && (
            <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
              {icon}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
            {description && (
              <p className="text-sm text-gray-600 mt-1">{description}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {showExportButton && onExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={onExport}
              className="border-green-200 text-green-700 hover:bg-green-50"
            >
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
          )}

          {showCreateButton && onCreateNew && (
            <Button
              size="sm"
              onClick={onCreateNew}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              {createButtonLabel}
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            className="border-gray-200"
          >
            <RefreshCw className={cn("h-4 w-4 mr-2", loading && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Search Bar and Quick Stats */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search Input */}
          <div className="relative flex-1 max-w-lg">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              type="text"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-10 bg-gray-50 border-gray-200"
            />
            {search && (
              <button
                onClick={() => onSearchChange("")}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Quick Stats */}
          <div className="flex items-center gap-4 text-sm">
            <div className="text-gray-700">
              Total: <span className="font-semibold">{totalCount}</span>
            </div>
            <div className="text-gray-700">
              Filtered: <span className="font-semibold text-blue-600">{filteredCount}</span>
            </div>
            {showPaginationInfo && currentPage && totalPages && (
              <div className="text-gray-700">
                Page:{" "}
                <span className="font-semibold">
                  {currentPage} of {totalPages}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700">Filters</span>
              {activeFiltersCount > 0 && (
                <Badge className="ml-2 bg-blue-100 text-blue-700 hover:bg-blue-100">
                  {activeFiltersCount} active
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              {activeFiltersCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onClearFilters}
                  className="text-gray-600 hover:text-gray-900 h-8 px-2"
                >
                  <X className="h-3 w-3 mr-1" />
                  Clear all
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
                className="text-gray-600 hover:text-gray-900 h-8 px-2"
              >
                <ChevronDown
                  className={cn("h-4 w-4 transition-transform", showFilters && "rotate-180")}
                />
                {showFilters ? "Hide" : "Show"} filters
              </Button>
            </div>
          </div>

          {/* Filter Dropdowns - Shown when expanded */}
          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 pt-4 border-t border-gray-100">
              {/* Status Filter */}
              {onStatusChange && availableStatuses.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Status</label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-between border-gray-200"
                      >
                        {statusFilter === "all" || !statusFilter ? "All Status" : statusFilter}
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Select Status</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onStatusChange("all")}>
                        All Status
                      </DropdownMenuItem>
                      {availableStatuses.map((status) => (
                        <DropdownMenuItem
                          key={status}
                          onClick={() => onStatusChange(status)}
                        >
                          {status}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Division Filter */}
              {onDivisionChange && availableDivisions.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Division</label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-between border-gray-200"
                      >
                        {divisionFilter === "all" || !divisionFilter ? "All Divisions" : divisionFilter}
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Select Division</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onDivisionChange("all")}>
                        All Divisions
                      </DropdownMenuItem>
                      {availableDivisions.map((division) => (
                        <DropdownMenuItem
                          key={division}
                          onClick={() => onDivisionChange(division)}
                        >
                          {division}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Employment Type Filter */}
              {onEmploymentTypeChange && availableEmploymentTypes.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Employment Type</label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-between border-gray-200"
                      >
                        {employmentTypeFilter === "all" || !employmentTypeFilter
                          ? "All Types"
                          : employmentTypeFilter}
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Select Employment Type</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onEmploymentTypeChange("all")}>
                        All Types
                      </DropdownMenuItem>
                      {availableEmploymentTypes.map((type) => (
                        <DropdownMenuItem
                          key={type}
                          onClick={() => onEmploymentTypeChange(type)}
                        >
                          {type}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Employment Status Filter */}
              {onEmploymentStatusChange && availableEmploymentStatuses.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Employment Status</label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-between border-gray-200"
                      >
                        {employmentStatusFilter === "all" || !employmentStatusFilter
                          ? "All Status"
                          : employmentStatusFilter}
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Select Employment Status</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onEmploymentStatusChange("all")}>
                        All Status
                      </DropdownMenuItem>
                      {availableEmploymentStatuses.map((status) => (
                        <DropdownMenuItem
                          key={status}
                          onClick={() => onEmploymentStatusChange(status)}
                        >
                          {status}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Expat Filter */}
              {onExpatFilterChange && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Category</label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-between border-gray-200"
                      >
                        {expatFilter === "all"
                          ? "All Categories"
                          : expatFilter === "expat"
                          ? "Expat Only"
                          : "Local Only"}
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Select Category</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onExpatFilterChange("all")}>
                        All Categories
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onExpatFilterChange("expat")}>
                        Expat Only
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onExpatFilterChange("local")}>
                        Local Only
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Visa Type Filter */}
              {onVisaTypeChange && availableVisaTypes.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Visa Type</label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-between border-gray-200"
                      >
                        {visaTypeFilter === "all" || !visaTypeFilter
                          ? "All Visa Types"
                          : visaTypeFilter}
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Select Visa Type</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onVisaTypeChange("all")}>
                        All Types
                      </DropdownMenuItem>
                      {availableVisaTypes.map((type) => (
                        <DropdownMenuItem
                          key={type}
                          onClick={() => onVisaTypeChange(type)}
                        >
                          {type}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Batch No Filter */}
              {onBatchNoChange && availableBatchNos.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Batch No</label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-between border-gray-200"
                      >
                        {batchNoFilter === "all" || !batchNoFilter
                          ? "All Batches"
                          : batchNoFilter}
                        <ChevronDown className="h-4 w-4 ml-2" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Select Batch No</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onBatchNoChange("all")}>
                        All Batches
                      </DropdownMenuItem>
                      {availableBatchNos.map((batch) => (
                        <DropdownMenuItem
                          key={batch}
                          onClick={() => onBatchNoChange(batch)}
                        >
                          {batch}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>
          )}

          {/* Active Filter Badges */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-100">
              {statusFilter && statusFilter !== "all" && (
                <Badge variant="secondary" className="bg-blue-50 text-blue-700">
                  Status: {statusFilter}
                  <button
                    onClick={() => onStatusChange?.("all")}
                    className="ml-1 hover:text-blue-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}

              {divisionFilter && divisionFilter !== "all" && (
                <Badge variant="secondary" className="bg-blue-50 text-blue-700">
                  Division: {divisionFilter}
                  <button
                    onClick={() => onDivisionChange?.("all")}
                    className="ml-1 hover:text-blue-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}

              {employmentTypeFilter && employmentTypeFilter !== "all" && (
                <Badge variant="secondary" className="bg-blue-50 text-blue-700">
                  Type: {employmentTypeFilter}
                  <button
                    onClick={() => onEmploymentTypeChange?.("all")}
                    className="ml-1 hover:text-blue-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}

              {search && (
                <Badge variant="secondary" className="bg-blue-50 text-blue-700">
                  Search: {search}
                  <button
                    onClick={() => onSearchChange("")}
                    className="ml-1 hover:text-blue-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}