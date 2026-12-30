"use client";

import { Search, Filter, RefreshCw, Users, X, Calendar, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  statusFilter?: string;
  onStatusChange?: (value: string) => void;
  availableStatuses?: string[];

  // Division Head approved date (Day / Month)
  dateFilterMode?: "all" | "day" | "month";
  onDateFilterModeChange?: (value: "all" | "day" | "month") => void;
  dateFilterValue?: string;
  onDateFilterValueChange?: (value: string) => void;

  // Data
  availableEmploymentTypes: string[];
  availableDivisions: string[];

  // Actions
  onClearFilters: () => void;
  onRefresh?: () => void;
  onExport?: () => void;
  isExporting?: boolean;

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
  statusFilter = "all",
  onStatusChange,
  availableStatuses = [],

  dateFilterMode,
  onDateFilterModeChange,
  dateFilterValue = "",
  onDateFilterValueChange,

  availableEmploymentTypes,
  availableDivisions,

  onClearFilters,
  onRefresh,
  onExport,
  isExporting = false,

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
            <div className="p-3 rounded-xl bg-gradient-to-br from-blue-100 to-blue-50">
              {icon}
            </div>
          )}
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-gray-900">
              {title}
            </h1>
            <p className="text-sm text-gray-500 mt-1">{description}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-lg shadow-sm border border-gray-200">
            <Users className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">
              {filteredCount} / {totalCount}
            </span>
          </div>

          {onRefresh && (
            <Button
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

          {onExport && (
            <button
              type="button"
              onClick={onExport}
              disabled={loading || isExporting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50"
            >
              <Download
                className={`h-4 w-4 ${isExporting ? "animate-spin" : ""}`}
              />
              {isExporting ? "Exporting..." : "Export Excel"}
            </button>
          )}
        </div>
      </div>

      {/* Search & filters – compact section (Division ER style) */}
      <section className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="division-head-search" className="sr-only">
            Search candidates
          </label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              id="division-head-search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-9 w-72 min-w-[240px] border-gray-200 bg-white pl-8 pr-2.5 text-sm focus:border-blue-500 focus:ring-blue-500"
            />
          </div>
          {onStatusChange && availableStatuses.length > 0 && (
            <Select value={statusFilter} onValueChange={onStatusChange}>
              <SelectTrigger className="h-9 w-36 text-sm border-gray-200 bg-white">
                <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent align="end" className="bg-white">
                <SelectItem value="all">All Status</SelectItem>
                {availableStatuses
                  .filter((s) => s !== "all")
                  .map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.replace("_", " ")}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
          <Select value={divisionFilter} onValueChange={onDivisionFilterChange}>
            <SelectTrigger className="h-9 w-32 text-sm border-gray-200 bg-white">
              <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
              <SelectValue placeholder="Division" />
            </SelectTrigger>
            <SelectContent align="end" className="bg-white">
              <SelectItem value="all">All Divisions</SelectItem>
              {availableDivisions.map((div) => (
                <SelectItem key={div} value={div}>
                  {div}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={employmentTypeFilter}
            onValueChange={onEmploymentTypeChange}
          >
            <SelectTrigger className="h-9 w-36 text-sm border-gray-200 bg-white">
              <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent align="end" className="bg-white">
              <SelectItem value="all">All Types</SelectItem>
              {availableEmploymentTypes.map((type) => (
                <SelectItem key={type} value={type}>
                  {type.replace("_", " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={expatFilter} onValueChange={onExpatFilterChange}>
            <SelectTrigger className="h-9 w-28 text-sm border-gray-200 bg-white">
              <SelectValue placeholder="Expat" />
            </SelectTrigger>
            <SelectContent align="end" className="bg-white">
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="expat">Expat</SelectItem>
              <SelectItem value="local">Local</SelectItem>
            </SelectContent>
          </Select>
          {onDateFilterModeChange && (
            <Select
              value={dateFilterMode ?? "all"}
              onValueChange={(value: "all" | "day" | "month") => {
                onDateFilterModeChange(value);
                onDateFilterValueChange?.("");
              }}
            >
              <SelectTrigger className="h-9 w-44 text-sm border-gray-200 bg-white">
                <Calendar className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                <SelectValue placeholder="Division Head Approved" />
              </SelectTrigger>
              <SelectContent align="end" className="bg-white">
                <SelectItem value="all">All Time</SelectItem>
                <SelectItem value="day">Day</SelectItem>
                <SelectItem value="month">Month</SelectItem>
              </SelectContent>
            </Select>
          )}
          {dateFilterMode === "day" && (
            <label className="flex items-center">
              <span className="sr-only">Select day</span>
              <input
                type="date"
                value={dateFilterValue}
                onChange={(e) => onDateFilterValueChange?.(e.target.value)}
                className="h-9 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </label>
          )}
          {dateFilterMode === "month" && (
            <label className="flex items-center">
              <span className="sr-only">Select month</span>
              <input
                type="month"
                value={dateFilterValue}
                onChange={(e) => onDateFilterValueChange?.(e.target.value)}
                className="h-9 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </label>
          )}
          {activeFiltersCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              className="h-9 text-gray-600"
            >
              <X className="h-4 w-4 mr-1" />
              Clear all
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
