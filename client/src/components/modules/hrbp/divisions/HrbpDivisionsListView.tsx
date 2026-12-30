"use client";

// Read-only divisions list shared by HRBP Head and HR Data Analyst.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Building,
    ChevronRight,
    Eye,
    Mail,
    Phone,
    User,
    Hash,
    Globe,
    MapPin,
    FileText,
    Download,
    AlertTriangle,
    RefreshCw,
    Users,
    CheckCircle,
    XCircle,
    Briefcase
} from "lucide-react";
import SearchFilterHeader from "@/components/modules/hrbp/ui/SearchFilterHeader";
import PaginationComponent from "@/components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "@/components/modules/hrbp/ui/Skeleton";
import ReusableTable from "@/components/modules/hrbp/ui/ReusableTable";
import { useHrbpStore, type Division } from "@/store/hrbp/hrbpStore";
import { slugify } from "@/utils/slug-id";

interface HrbpDivisionsListViewProps {
    /** Route the division detail pages live under. */
    basePath?: string;
}

export default function HrbpDivisionsListView({
    basePath = "/hrbp/divisions",
}: HrbpDivisionsListViewProps = {}) {
    const router = useRouter();
    const {
        divisions,
        loadingDivisions,
        divisionsError,
        fetchDivisions,
        clearDivisionsError
    } = useHrbpStore();

    // Local filter state
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    // Fetch divisions on mount
    useEffect(() => {
        fetchDivisions();
    }, [fetchDivisions]);

    // Apply filters
    const filteredDivisions = useMemo(() => {
        return divisions.filter((division: Division) => {
            // Status filter
            if (statusFilter !== "all") {
                const isActive = statusFilter === "active";
                if (division.isActive !== isActive) return false;
            }

            // Search filter
            if (search) {
                const searchLower = search.toLowerCase();
                return (
                    division.divisionName?.toLowerCase().includes(searchLower) ||
                    division.divisionCode?.toLowerCase().includes(searchLower) ||
                    division.email?.toLowerCase().includes(searchLower) ||
                    division.ownerName?.toLowerCase().includes(searchLower) ||
                    division.registrationNumber?.toLowerCase().includes(searchLower)
                );
            }

            return true;
        });
    }, [divisions, search, statusFilter]);

    // Pagination calculations
    const totalPages = Math.ceil(filteredDivisions.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const paginatedDivisions = filteredDivisions.slice(startIndex, endIndex);

    // Reset to page 1 when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [search, statusFilter, itemsPerPage]);

    // Clear all filters
    const clearFilters = () => {
        setSearch("");
        setStatusFilter("all");
    };

    // Count active filters
    const activeFiltersCount = [
        statusFilter !== "all",
        search !== "",
    ].filter(Boolean).length;

    // Handle view details
    const handleViewDetails = (division: Division) => {
        const base = `${basePath}/${division.id}?name=${encodeURIComponent(
            slugify((division.divisionName || "").toString())
        )}`;
        router.push(base);
    };

    // Handle refresh
    const handleRefresh = () => {
        fetchDivisions();
    };

    // Get status badge
    const getStatusBadge = (isActive: boolean) => {
        return isActive ? (
            <Badge className="bg-green-100 text-green-800 border-green-200">
                <CheckCircle className="h-3 w-3 mr-1" />
                Active
            </Badge>
        ) : (
            <Badge className="bg-red-100 text-red-800 border-red-200">
                <XCircle className="h-3 w-3 mr-1" />
                Inactive
            </Badge>
        );
    };

    // Define table columns
    const tableColumns = [
        {
            key: "divisionInfo",
            header: "Division Information",
            render: (item: Division) => (
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                        <Building className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                        <div className="font-medium text-gray-900 text-sm flex items-center gap-2">
                            {item.divisionName}
                            {/* <Badge className="bg-gray-100 text-gray-700 border-gray-200 text-xs">
                                {item.divisionCode}
                            </Badge> */}
                        </div>
                        <div className="flex items-center gap-3 mt-1">
                            <div className="flex items-center gap-1 text-xs text-gray-500">
                                <Mail className="h-3 w-3" />
                                {item.email}
                            </div>
                            {item.phone && (
                                <div className="flex items-center gap-1 text-xs text-gray-500">
                                    <Phone className="h-3 w-3" />
                                    {item.phone}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            ),
        },
        // {
        //     key: "owner",
        //     header: "Owner",
        //     render: (item: Division) => (
        //         <div className="flex items-center gap-2">
        //             <User className="h-4 w-4 text-gray-400" />
        //             <span className="text-gray-700 text-sm">{item.ownerName || "—"}</span>
        //         </div>
        //     ),
        // },
        // {
        //     key: "registration",
        //     header: "Registration",
        //     render: (item: Division) => (
        //         <div className="flex items-center gap-2">
        //             <FileText className="h-4 w-4 text-gray-400" />
        //             <span className="text-gray-700 text-sm">{item.registrationNumber || "—"}</span>
        //         </div>
        //     ),
        // },
        {
            key: "country",
            header: "Division",
            render: (item: Division) => (
                <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-gray-400" />
                    <span className="text-gray-700 text-sm">{item.divisionCode || "—"}</span>
                </div>
            ),
        },
        {
            key: "subDivisions",
            header: "Sub Divisions",
            render: (item: Division) => (
                <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-gray-400" />
                    <span className="text-gray-700 text-sm">
                        {item.subDivisionCount || 0} Sub Divisions
                    </span>
                </div>
            ),
        },
        {
            key: "status",
            header: "Status",
            render: (item: Division) => getStatusBadge(item.isActive),
        },
        {
            key: "action",
            header: "Action",
            render: (item: Division) => (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleViewDetails(item)}
                    className="group/btn rounded-md border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800 hover:border-blue-300 text-xs h-8 px-3"
                >
                    <div className="flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5" />
                        View
                        <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
                    </div>
                </Button>
            ),
        },
    ];

    // Show skeleton while loading
    if (loadingDivisions && !divisions.length) {
        return <Skeleton />;
    }

    return (
        <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
            <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
                {/* Header */}
                <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
                    <div className="flex items-start justify-between gap-4 mb-6">
                        <div className="flex items-center gap-3">
                            <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center">
                                <Building className="h-6 w-6 text-blue-600" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900">
                                    Divisions Management
                                </h1>
                                <p className="text-gray-600 text-sm mt-1">
                                    View and manage all divisions and their sub-divisions
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                onClick={handleRefresh}
                                className="border-gray-300"
                                disabled={loadingDivisions}
                            >
                                <RefreshCw className={`h-4 w-4 mr-2 ${loadingDivisions ? 'animate-spin' : ''}`} />
                                Refresh
                            </Button>
                            {/* <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                                <Download className="h-4 w-4 mr-2" />
                                Export Report
                            </Button> */}
                        </div>
                    </div>

                    {/* Search and Filters */}
                    <div className="space-y-4">
                        {/* Search Bar */}
                        <div className="flex items-center gap-3">
                            <div className="flex-1 relative">
                                <input
                                    type="text"
                                    placeholder="Search divisions by name, code, email, or owner..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
                                />
                                <Building className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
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
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Status
                                </label>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                >
                                    <option value="all">All Statuses</option>
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            </div>
                        </div>

                        {/* Active Filters Indicator */}
                        {activeFiltersCount > 0 && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Badge className="bg-blue-50 text-blue-700 border-blue-200">
                                        {filteredDivisions.length} divisions found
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
                {divisionsError && (
                    <div className="rounded-xl bg-red-50 border border-red-200 p-4">
                        <div className="flex items-start gap-3">
                            <div className="shrink-0">
                                <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                                    <AlertTriangle className="h-5 w-5 text-red-600" />
                                </div>
                            </div>
                            <div className="flex-1">
                                <h3 className="font-medium text-red-800">Error loading divisions</h3>
                                <p className="text-sm text-red-600 mt-1">{divisionsError}</p>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    clearDivisionsError();
                                    fetchDivisions();
                                }}
                                className="text-red-700 border-red-200 hover:bg-red-50"
                            >
                                Retry
                            </Button>
                        </div>
                    </div>
                )}

                {/* Content */}
                {!loadingDivisions && !divisionsError && (
                    <>
                        {/* Summary Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-blue-600">Total Divisions</p>
                                        <p className="text-lg font-bold text-blue-900">
                                            {divisions.length}
                                        </p>
                                    </div>
                                    <Building className="h-5 w-5 text-blue-500" />
                                </div>
                            </div>

                            <div className="border border-green-100 bg-green-50 rounded-lg p-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-green-600">Active</p>
                                        <p className="text-lg font-bold text-green-900">
                                            {divisions.filter(d => d.isActive).length}
                                        </p>
                                    </div>
                                    <CheckCircle className="h-5 w-5 text-green-500" />
                                </div>
                            </div>

                            <div className="border border-red-100 bg-red-50 rounded-lg p-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-red-600">Inactive</p>
                                        <p className="text-lg font-bold text-red-900">
                                            {divisions.filter(d => !d.isActive).length}
                                        </p>
                                    </div>
                                    <XCircle className="h-5 w-5 text-red-500" />
                                </div>
                            </div>

                            <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-purple-600">Sub Divisions</p>
                                        <p className="text-lg font-bold text-purple-900">
                                            {divisions.reduce((acc, d) => acc + (d.subDivisionCount || 0), 0)}
                                        </p>
                                    </div>
                                    <Users className="h-5 w-5 text-purple-500" />
                                </div>
                            </div>
                        </div>

                        {/* Divisions Table */}
                        <Card className="border border-gray-200 bg-white shadow-sm">
                            <CardContent className="p-0">
                                <ReusableTable
                                    data={paginatedDivisions}
                                    columns={tableColumns}
                                    emptyMessage={
                                        divisions.length === 0
                                            ? "No divisions found."
                                            : search || statusFilter !== "all"
                                                ? "No divisions match your current filters. Try adjusting your search criteria."
                                                : "No divisions found."
                                    }
                                    loading={loadingDivisions}
                                    hoverEffect={true}
                                    striped={true}
                                    onRowClick={(item: any) => {
                                        handleViewDetails(item as Division);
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
                    totalItems={filteredDivisions.length}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={setItemsPerPage}
                    itemsPerPageOptions={[5, 8, 10, 15, 20]}
                    showItemsPerPage={true}
                    showInfo={true}
                    className="border-t border-gray-100"
                />
            </div>
        </div>
    );
}