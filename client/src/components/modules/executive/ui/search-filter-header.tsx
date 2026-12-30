// components/modules/executive/ui/search-filter-header.tsx
"use client";

import { Search, Filter, RefreshCw, Users, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

interface SearchFilterHeaderProps {
  // Search
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  
  // Filters
  employmentTypeFilter: string;
  onEmploymentTypeChange: (value: string) => void;
  expatFilter: string;
  onExpatFilterChange: (value: string) => void;
  divisionFilter: string;
  onDivisionFilterChange: (value: string) => void;
  
  // Data
  availableEmploymentTypes: string[];
  availableDivisions: string[];
  
  // Actions
  onClearFilters: () => void;
  onRefresh?: () => void;
  
  // States
  loading?: boolean;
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
  
  // Custom title
  title?: string;
  description?: string;
  icon?: React.ReactNode;
}

export default function SearchFilterHeader({
  search,
  onSearchChange,
  searchPlaceholder = "Search candidates by name, email, ID, position...",
  
  employmentTypeFilter,
  onEmploymentTypeChange,
  expatFilter,
  onExpatFilterChange,
  divisionFilter,
  onDivisionFilterChange,
  
  availableEmploymentTypes,
  availableDivisions,
  
  onClearFilters,
  onRefresh,
  
  loading = false,
  totalCount,
  filteredCount,
  activeFiltersCount,
  
  showPaginationInfo = false,
  currentPage = 1,
  totalPages = 1,
  itemsPerPage = 10,
  startIndex = 0,
  endIndex = 0,
  
  title = "Applications",
  description = "Manage and review applications",
  icon,
}: SearchFilterHeaderProps) {
  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {icon && (
            <div 
              key="icon-container" 
              className="p-3 rounded-xl bg-gradient-to-br from-blue-100 to-blue-50"
            >
              {icon}
            </div>
          )}
          <div key="header-text">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-gray-900">
              {title}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {description}
            </p>
          </div>
        </div>

        <div key="header-actions" className="flex flex-wrap items-center gap-3">
          <div key="count-badge" className="flex items-center gap-2 px-4 py-2 bg-white rounded-lg shadow-sm border border-gray-200">
            <Users className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">
              {filteredCount} / {totalCount}
            </span>
          </div>

          {onRefresh && (
            <Button
              key="refresh-button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={loading}
              className="gap-2"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          )}
        </div>
      </div>

      {/* Search and Filters Card */}
      <Card key="filter-card" className="border-0 bg-gradient-to-r from-white to-gray-50/50 shadow-sm">
        <CardContent className="py-x">
          <div className="space-y-6">
            {/* Search Bar */}
            <div key="search-bar" className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="pl-10 h-11 bg-white border-gray-200 focus:border-gray-300 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Filters Row */}
            <div key="filters-section" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div key="filter-label" className="flex items-center gap-2">
                    <Filter className="h-4 w-4 text-gray-500" />
                    <span className="text-sm font-medium text-gray-700">
                      Filters
                    </span>
                    {activeFiltersCount > 0 && (
                      <Badge 
                        key="active-filters-badge"
                        variant="secondary" 
                        className="h-5 px-1.5 text-xs bg-blue-100 text-blue-700 hover:bg-blue-100"
                      >
                        {activeFiltersCount} active
                      </Badge>
                    )}
                  </div>

                  <Select
                    key="employment-type-select"
                    value={employmentTypeFilter}
                    onValueChange={onEmploymentTypeChange}  
                  >
                    <SelectTrigger className="w-[180px] h-9">
                      <SelectValue placeholder="Employment Type" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem key="all-employment" value="all">All Types</SelectItem>
                      {availableEmploymentTypes.map((type) => (
                        <SelectItem key={`employment-${type}`} value={type} >
                          {type.replace("_", " ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select 
                    key="expat-select"
                    value={expatFilter} 
                    onValueChange={onExpatFilterChange}
                  >
                    <SelectTrigger className="w-[150px] h-9">
                      <SelectValue placeholder="Expat Status" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem key="all-expat" value="all">All Status</SelectItem>
                      <SelectItem key="expat-expat" value="expat">Expat</SelectItem>
                      <SelectItem key="local-expat" value="local">Local</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    key="division-select"
                    value={divisionFilter}
                    onValueChange={onDivisionFilterChange}
                  >
                    <SelectTrigger className="w-[180px] h-9">
                      <SelectValue placeholder="Division" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem key="all-division" value="all">All Divisions</SelectItem>
                      {availableDivisions.map((div) => (
                        <SelectItem key={`division-${div}`} value={div}>
                          {div}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div key="filter-actions" className="flex items-center gap-3">
                  {activeFiltersCount > 0 && (
                    <Button
                      key="clear-filters-button"
                      variant="ghost"
                      size="sm"
                      onClick={onClearFilters}
                      className="h-9 text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                    >
                      <X className="h-4 w-4 mr-1" />
                      Clear all
                    </Button>
                  )}

                  {showPaginationInfo && (
                    <span key="pagination-info" className="text-sm text-gray-500 whitespace-nowrap">
                      Showing {startIndex + 1}-
                      {Math.min(endIndex, filteredCount)} of {filteredCount}
                    </span>
                  )}
                </div>
              </div>

              {/* Filter Summary */}
              {activeFiltersCount > 0 && (
                <div key="filter-summary" className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-gray-500">
                    Active filters:
                  </span>
                  {employmentTypeFilter !== "all" && (
                    <Badge key="employment-filter-badge" variant="outline" className="text-xs h-6">
                      Type: {employmentTypeFilter.replace("_", " ")}
                    </Badge>
                  )}
                  {expatFilter !== "all" && (
                    <Badge key="expat-filter-badge" variant="outline" className="text-xs h-6">
                      {expatFilter === "expat" ? "Expat" : "Local"}
                    </Badge>
                  )}
                  {divisionFilter !== "all" && (
                    <Badge key="division-filter-badge" variant="outline" className="text-xs h-6">
                      Division: {divisionFilter}
                    </Badge>
                  )}
                  {search && (
                    <Badge key="search-filter-badge" variant="outline" className="text-xs h-6 max-w-[200px] truncate">
                      Search: "{search}"
                    </Badge>
                  )}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}