"use client";

import { Search, Filter, RefreshCw, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface SearchFilterHeaderProps {
  // Search
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  
  // Filters
  statusFilter?: string;
  onStatusChange?: (value: string) => void;
  availableStatuses?: string[];
  
  employmentTypeFilter: string;
  onEmploymentTypeChange: (value: string) => void;
  availableEmploymentTypes: string[];
  
  expatFilter: string;
  onExpatFilterChange: (value: string) => void;
  
  divisionFilter: string;
  onDivisionFilterChange: (value: string) => void;
  availableDivisions: string[];
  
  // Visa-specific filters
  visaTypeFilter?: string;
  onVisaTypeChange?: (value: string) => void;
  availableVisaTypes?: string[];
  
  batchNoFilter?: string;
  onBatchNoChange?: (value: string) => void;
  availableBatchNos?: string[];
  
  // Actions
  onClearFilters: () => void;
  onRefresh: () => void;
  loading: boolean;
  
  // Stats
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
  
  // Header
  title: string;
  description: string;
  icon?: React.ReactNode;
}

export default function SearchFilterHeader({
  search,
  onSearchChange,
  searchPlaceholder,
  statusFilter = "all",
  onStatusChange,
  availableStatuses = [],
  employmentTypeFilter,
  onEmploymentTypeChange,
  availableEmploymentTypes,
  expatFilter,
  onExpatFilterChange,
  divisionFilter,
  onDivisionFilterChange,
  availableDivisions,
  visaTypeFilter = "all",
  onVisaTypeChange,
  availableVisaTypes = [],
  batchNoFilter = "all",
  onBatchNoChange,
  availableBatchNos = [],
  onClearFilters,
  onRefresh,
  loading,
  totalCount,
  filteredCount,
  activeFiltersCount,
  showPaginationInfo = false,
  currentPage = 1,
  totalPages = 1,
  itemsPerPage = 10,
  startIndex = 0,
  endIndex = 0,
  title,
  description,
  icon,
}: SearchFilterHeaderProps) {
  return (
    <Card className="border border-gray-200 bg-white shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {icon && <div className="text-blue-600">{icon}</div>}
            <div>
              <CardTitle className="text-xl font-semibold text-gray-900">
                {title}
              </CardTitle>
              <CardDescription className="text-gray-600">
                {description}
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onClearFilters}
              disabled={activeFiltersCount === 0}
              className="flex items-center gap-2"
            >
              <X className="h-4 w-4" />
              Clear Filters
              {activeFiltersCount > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {activeFiltersCount}
                </Badge>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={loading}
              className="flex items-center gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="pt-0 space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
          <Input
            type="search"
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-10 w-full"
          />
        </div>

        {/* Filters Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {/* Status Filter */}
          {onStatusChange && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-700">Status</label>
              <Select value={statusFilter} onValueChange={onStatusChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  {availableStatuses
                    .filter(status => status !== "all")
                    .map((status) => (
                      <SelectItem key={status} value={status}>
                        {status.charAt(0) + status.slice(1).toLowerCase()}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Division Filter */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-700">Division</label>
            <Select value={divisionFilter} onValueChange={onDivisionFilterChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Divisions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Divisions</SelectItem>
                {availableDivisions.map((division) => (
                  <SelectItem key={division} value={division}>
                    {division}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Employment Type Filter */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-700">Employment Type</label>
            <Select value={employmentTypeFilter} onValueChange={onEmploymentTypeChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {availableEmploymentTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type.replace("_", " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Visa Type Filter */}
          {onVisaTypeChange && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-700">Visa Type</label>
              <Select value={visaTypeFilter} onValueChange={onVisaTypeChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="All Visa Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Visa Types</SelectItem>
                  {availableVisaTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Expat Filter */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-700">Category</label>
            <Select value={expatFilter} onValueChange={onExpatFilterChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="expat">Expat Only</SelectItem>
                <SelectItem value="local">Local Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Batch No Filter */}
          {onBatchNoChange && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-700">Batch No</label>
              <Select value={batchNoFilter} onValueChange={onBatchNoChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="All Batches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Batches</SelectItem>
                  {availableBatchNos.map((batch) => (
                    <SelectItem key={batch} value={batch}>
                      {batch}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Stats and Pagination Info */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-gray-100">
          <div className="text-sm text-gray-600">
            Showing{" "}
            <span className="font-semibold text-gray-900">
              {showPaginationInfo ? `${startIndex + 1}-${Math.min(endIndex, filteredCount)}` : filteredCount}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-gray-900">{filteredCount}</span>{" "}
            applications
            {totalCount !== filteredCount && (
              <span className="text-gray-500">
                {" "}(filtered from {totalCount} total)
              </span>
            )}
          </div>
          
          {showPaginationInfo && (
            <div className="text-sm text-gray-600">
              Page{" "}
              <span className="font-semibold text-gray-900">{currentPage}</span>{" "}
              of{" "}
              <span className="font-semibold text-gray-900">{totalPages}</span>{" "}
              • {itemsPerPage} per page
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}