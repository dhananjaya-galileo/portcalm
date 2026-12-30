"use client";

// Read-only division details shared by HRBP Head and HR Data Analyst.

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
// import { extractLobNumber } from "@/utils/lob-code";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Building,
    ArrowLeft,
    Mail,
    Phone,
    User,
    Hash,
    Globe,
    MapPin,
    FileText,
    Calendar,
    CheckCircle,
    XCircle,
    Edit,
    Download,
    RefreshCw,
    AlertTriangle,
    Users,
    Briefcase,
    Clock,
    UserPlus,
    Shield,
    Eye,
    ChevronRight,
    ChevronDown,
    ChevronUp,
    Info
} from "lucide-react";
import { useHrbpStore, type Division, type SubDivision } from "@/store/hrbp/hrbpStore";

interface HrbpDivisionDetailsViewProps {
    /** Divisions list route the Back button returns to. */
    basePath?: string;
}

export default function HrbpDivisionDetailsView({
    basePath = "/hrbp/divisions",
}: HrbpDivisionDetailsViewProps = {}) {
    const router = useRouter();
    const params = useParams();
    const id = params.id as string;

    const {
        selectedDivision,
        loadingDivisions,
        divisionsError,
        fetchDivisionById,
        clearSelectedDivision,
        clearDivisionsError
    } = useHrbpStore();

    const [activeTab, setActiveTab] = useState("overview");
    const [expandedSubDivision, setExpandedSubDivision] = useState<string | null>(null);

    // Fetch division details
    useEffect(() => {
        if (id) {
            fetchDivisionById(id);
        }

        // Cleanup on unmount
        return () => {
            clearSelectedDivision();
        };
    }, [id, fetchDivisionById, clearSelectedDivision]);

    const handleBack = () => {
        router.push(basePath);
    };

    const handleRefresh = () => {
        clearDivisionsError();
        fetchDivisionById(id);
    };

    const toggleSubDivisionDetails = (subDivisionId: string) => {
        setExpandedSubDivision(expandedSubDivision === subDivisionId ? null : subDivisionId);
    };

    // Format date
    const formatDate = (dateString?: string) => {
        if (!dateString) return "N/A";
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString("en-US", {
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });
        } catch {
            return "Invalid Date";
        }
    };

    const formatDateOnly = (dateString?: string) => {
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

    // Get status badge
    const getStatusBadge = (isActive: boolean) => {
        return isActive ? (
            <Badge className="bg-green-100 text-green-800 border-green-200 px-3 py-1">
                <CheckCircle className="h-3.5 w-3.5 mr-1.5" />
                Active
            </Badge>
        ) : (
            <Badge className="bg-red-100 text-red-800 border-red-200 px-3 py-1">
                <XCircle className="h-3.5 w-3.5 mr-1.5" />
                Inactive
            </Badge>
        );
    };

    // Get sub-division status badge
    const getSubDivisionStatusBadge = (isActive: boolean) => {
        return isActive ? (
            <Badge className="bg-green-100 text-green-800 border-green-200 text-xs">Active</Badge>
        ) : (
            <Badge className="bg-red-100 text-red-800 border-red-200 text-xs">Inactive</Badge>
        );
    };

    // Info card component
    const InfoCard = ({ icon: Icon, label, value }: { icon: any; label: string; value: string | React.ReactNode }) => (
        <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg border border-gray-100">
            <div className="shrink-0 w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                <Icon className="h-4 w-4 text-blue-600" />
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
                <div className="text-sm font-medium text-gray-900 mt-1 break-words">{value || "—"}</div>
            </div>
        </div>
    );

    // Compact info item for sub-division details
    const CompactInfoItem = ({ icon: Icon, label, value }: { icon: any; label: string; value: string }) => (
        <div className="flex items-center gap-2 text-sm">
            <Icon className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-gray-600">{label}:</span>
            <span className="font-medium text-gray-900">{value || "—"}</span>
        </div>
    );

    // Format shift time
    const formatShiftTime = (shiftTimes: string[]) => {
        if (!shiftTimes || shiftTimes.length === 0) return "Not specified";
        return shiftTimes.join(", ");
    };

    if (loadingDivisions && !selectedDivision) {
        return (
            <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
                <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
                    <Skeleton className="h-64 w-full rounded-xl bg-gray-200" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Skeleton className="h-96 rounded-xl bg-gray-200" />
                        <Skeleton className="h-96 rounded-xl bg-gray-200" />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
            <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6 pb-32">
                {/* Error State */}
                {divisionsError && (
                    <Alert variant="destructive" className="bg-red-50 border-red-200">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle className="text-red-800">Error Loading Division</AlertTitle>
                        <AlertDescription className="text-red-700">
                            {divisionsError}
                        </AlertDescription>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleRefresh}
                            className="mt-2 text-red-700 border-red-200 hover:bg-red-50"
                        >
                            Retry
                        </Button>
                    </Alert>
                )}

                {/* Content */}
                {!divisionsError && selectedDivision && (
                    <>
                        {/* Header Section */}
                        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={handleBack}
                                        className="h-10 w-10 rounded-full hover:bg-gray-100"
                                    >
                                        <ArrowLeft className="h-5 w-5 text-gray-600" />
                                    </Button>
                                    <div className="h-16 w-16 rounded-lg bg-linear-to-br from-blue-100 to-blue-50 flex items-center justify-center">
                                        <Building className="h-8 w-8 text-blue-600" />
                                    </div>
                                    <div>
                                        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
                                            {selectedDivision.companyName}
                                            <Badge className="bg-gray-100 text-gray-700 border-gray-200 text-sm">
                                                {selectedDivision.divisionCode}
                                            </Badge>
                                        </h1>
                                        <p className="text-gray-600 text-sm mt-1 flex items-center gap-2">
                                            <Mail className="h-3.5 w-3.5" />
                                            {selectedDivision.email}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-3 mt-2">
                                            {getStatusBadge(selectedDivision.isActive)}
                                            {selectedDivision.subDivisions && selectedDivision.subDivisions.length > 0 && (
                                                <Badge className="bg-purple-100 text-purple-700 border-purple-200">
                                                    <Users className="h-3.5 w-3.5 mr-1.5" />
                                                    {selectedDivision.subDivisions.length} Sub Division{selectedDivision.subDivisions.length !== 1 ? 's' : ''}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Button
                                        variant="outline"
                                        onClick={handleRefresh}
                                        className="border-blue-200 text-blue-700 hover:bg-blue-50"
                                        disabled={loadingDivisions}
                                    >
                                        <RefreshCw className={`h-4 w-4 mr-2 ${loadingDivisions ? 'animate-spin' : ''}`} />
                                        Refresh
                                    </Button>
                                    {/* <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                                        <Edit className="h-4 w-4 mr-2" />
                                        Edit Division
                                    </Button>
                                    <Button variant="outline" className="border-gray-300">
                                        <Download className="h-4 w-4 mr-2" />
                                        Export
                                    </Button> */}
                                </div>
                            </div>
                        </div>

                        {/* Main Content Tabs */}
                        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
                            <TabsList className="bg-white border border-gray-200">
                                <TabsTrigger value="overview" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                                    <Building className="h-4 w-4 mr-2" />
                                    Overview
                                </TabsTrigger>
                                <TabsTrigger value="subdivisions" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                                    <Users className="h-4 w-4 mr-2" />
                                    Sub Divisions
                                    {selectedDivision.subDivisions && selectedDivision.subDivisions.length > 0 && (
                                        <Badge className="ml-2 bg-blue-100 text-blue-700">
                                            {selectedDivision.subDivisions.length}
                                        </Badge>
                                    )}
                                </TabsTrigger>
                                <TabsTrigger value="details" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                                    <FileText className="h-4 w-4 mr-2" />
                                    Additional Details
                                </TabsTrigger>
                                <TabsTrigger value="activity" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                                    <Calendar className="h-4 w-4 mr-2" />
                                    Activity
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="overview" className="space-y-4">
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                    {/* Main Info Card */}
                                    <Card className="lg:col-span-2">
                                        <CardHeader>
                                            <CardTitle className="text-lg font-semibold text-gray-900">
                                                Division Information
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <InfoCard
                                                    icon={Building}
                                                    label="Division Code"
                                                    value={selectedDivision.productCode}
                                                />
                                                <InfoCard
                                                    icon={Mail}
                                                    label="Email Address"
                                                    value={selectedDivision.email}
                                                />
                                                <InfoCard
                                                    icon={Phone}
                                                    label="Phone Number"
                                                    value={selectedDivision.phone || "—"}
                                                />
                                                <InfoCard
                                                    icon={User}
                                                    label="Owner Name"
                                                    value={selectedDivision.ownerName || "—"}
                                                />
                                                <InfoCard
                                                    icon={Hash}
                                                    label="Registration Number"
                                                    value={selectedDivision.registrationNumber || "—"}
                                                />
                                                <InfoCard
                                                    icon={Globe}
                                                    label="Country"
                                                    value={selectedDivision.countryName || "—"}
                                                />
                                            </div>
                                        </CardContent>
                                    </Card>

                                    {/* Quick Stats Card */}
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-lg font-semibold text-gray-900">
                                                Quick Stats
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-4">
                                            <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                                                <div className="flex items-center gap-2">
                                                    <Users className="h-4 w-4 text-blue-600" />
                                                    <span className="text-sm font-medium text-blue-700">Sub Divisions</span>
                                                </div>
                                                <span className="text-lg font-bold text-blue-700">
                                                    {selectedDivision.subDivisions?.length || 0}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                                                <div className="flex items-center gap-2">
                                                    <CheckCircle className="h-4 w-4 text-green-600" />
                                                    <span className="text-sm font-medium text-green-700">Active Sub Divisions</span>
                                                </div>
                                                <span className="text-lg font-bold text-green-700">
                                                    {selectedDivision.subDivisions?.filter(sd => sd.isActive).length || 0}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                                                <div className="flex items-center gap-2">
                                                    <Briefcase className="h-4 w-4 text-purple-600" />
                                                    <span className="text-sm font-medium text-purple-700">Unique HRBPs</span>
                                                </div>
                                                <span className="text-lg font-bold text-purple-700">
                                                    {new Set(selectedDivision.subDivisions?.map(sd => sd.hrbpId)).size || 0}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between p-3 bg-amber-50 rounded-lg">
                                                <div className="flex items-center gap-2">
                                                    <UserPlus className="h-4 w-4 text-amber-600" />
                                                    <span className="text-sm font-medium text-amber-700">Division Heads</span>
                                                </div>
                                                <span className="text-lg font-bold text-amber-700">
                                                    {new Set(selectedDivision.subDivisions?.map(sd => sd.divisionHeadId)).size || 0}
                                                </span>
                                            </div>
                                        </CardContent>
                                    </Card>
                                </div>

                                {/* Address Card */}
                                {selectedDivision.address && (
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-lg font-semibold text-gray-900">
                                                Address
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg border border-gray-100">
                                                <div className="shrink-0 w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                                                    <MapPin className="h-4 w-4 text-blue-600" />
                                                </div>
                                                <div className="flex-1">
                                                    <p className="text-sm text-gray-900 whitespace-pre-line">{selectedDivision.address}</p>
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                )}

                                {/* Timestamps Card */}
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="text-lg font-semibold text-gray-900">
                                            Record Information
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {selectedDivision.createdAt && (
                                                <InfoCard
                                                    icon={Calendar}
                                                    label="Created At"
                                                    value={formatDate(selectedDivision.createdAt)}
                                                />
                                            )}
                                            {selectedDivision.updatedAt && (
                                                <InfoCard
                                                    icon={Clock}
                                                    label="Last Updated"
                                                    value={formatDate(selectedDivision.updatedAt)}
                                                />
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            </TabsContent>

                            <TabsContent value="subdivisions" className="space-y-4">
                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between">
                                        <CardTitle className="text-lg font-semibold text-gray-900">
                                            Sub Divisions
                                        </CardTitle>
                                        <Badge className="bg-blue-100 text-blue-700 border-blue-200">
                                            Total: {selectedDivision.subDivisions?.length || 0}
                                        </Badge>
                                    </CardHeader>
                                    <CardContent>
                                        {selectedDivision.subDivisions && selectedDivision.subDivisions.length > 0 ? (
                                            <div className="space-y-3">
                                                {selectedDivision.subDivisions.map((subDivision: SubDivision) => (
                                                    <div
                                                        key={subDivision.id}
                                                        className="border border-gray-200 rounded-lg overflow-hidden"
                                                    >
                                                        {/* Sub Division Header - Always visible */}
                                                        <div
                                                            className="flex items-center justify-between p-4 bg-white hover:bg-gray-50 cursor-pointer transition-colors"
                                                            onClick={() => toggleSubDivisionDetails(subDivision.id)}
                                                        >
                                                            <div className="flex items-center gap-3 flex-1">
                                                                <div className="h-8 w-8 rounded-md bg-blue-100 flex items-center justify-center">
                                                                    <Building className="h-4 w-4 text-blue-600" />
                                                                </div>
                                                                <div>
                                                                    <div className="flex items-center gap-2">
                                                                        <h3 className="font-semibold text-gray-900">{subDivision.lobName}</h3>
                                                                        <Badge className="bg-gray-100 text-gray-700 border-gray-200 text-xs">
                                                                            {subDivision.lobCode}
                                                                        </Badge>
                                                                        {getSubDivisionStatusBadge(subDivision.isActive)}
                                                                    </div>
                                                                    <div className="flex items-center gap-4 mt-1">
                                                                        <div className="flex items-center gap-1 text-xs text-gray-500">
                                                                            <User className="h-3 w-3" />
                                                                            HRBP: {subDivision.hrbp?.name || subDivision.hrbpId.substring(0, 8) + '...'}
                                                                        </div>
                                                                        <div className="flex items-center gap-1 text-xs text-gray-500">
                                                                            <Clock className="h-3 w-3" />
                                                                            {formatShiftTime(subDivision.shiftTime)}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                className="shrink-0"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    toggleSubDivisionDetails(subDivision.id);
                                                                }}
                                                            >
                                                                {expandedSubDivision === subDivision.id ? (
                                                                    <ChevronUp className="h-4 w-4" />
                                                                ) : (
                                                                    <ChevronDown className="h-4 w-4" />
                                                                )}
                                                                <span className="ml-1 text-xs">
                                                                    {expandedSubDivision === subDivision.id ? 'Hide Details' : 'View Details'}
                                                                </span>
                                                            </Button>
                                                        </div>

                                                        {/* Expanded Details Section */}
                                                        {expandedSubDivision === subDivision.id && (
                                                            <div className="border-t border-gray-200 bg-gray-50 p-4">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                                    <CompactInfoItem
                                                                        icon={User}
                                                                        label="HRBP"
                                                                        value={subDivision.hrbp?.name || subDivision.hrbpId}
                                                                    />
                                                                    <CompactInfoItem
                                                                        icon={UserPlus}
                                                                        label="HRBP Head"
                                                                        value={subDivision.hrbpHead?.name || subDivision.hrbpHeadId}
                                                                    />
                                                                    <CompactInfoItem
                                                                        icon={Briefcase}
                                                                        label="Division ER"
                                                                        value={subDivision.divisionEr?.name || subDivision.divisionErId}
                                                                    />
                                                                    <CompactInfoItem
                                                                        icon={Shield}
                                                                        label="Division Head"
                                                                        value={subDivision.divisionHead?.name || subDivision.divisionHeadId}
                                                                    />
                                                                    <CompactInfoItem
                                                                        icon={Clock}
                                                                        label="Shift Time"
                                                                        value={formatShiftTime(subDivision.shiftTime)}
                                                                    />
                                                                    {/* <CompactInfoItem
                                                                        icon={Hash}
                                                                        label="Sub Division ID"
                                                                        value={subDivision.id}
                                                                    /> */}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="text-center py-12">
                                                <div className="inline-flex h-12 w-12 rounded-full bg-gray-100 items-center justify-center mb-4">
                                                    <Users className="h-6 w-6 text-gray-400" />
                                                </div>
                                                <h3 className="text-sm font-medium text-gray-900 mb-1">No Sub Divisions</h3>
                                                <p className="text-sm text-gray-500">
                                                    This division doesn't have any sub divisions configured yet.
                                                </p>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            </TabsContent>

                            <TabsContent value="details" className="space-y-4">
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="text-lg font-semibold text-gray-900">
                                            Additional Information
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <InfoCard
                                                icon={Building}
                                                label="Division Code"
                                                value={selectedDivision.productCode}
                                            />
                                            {/* <InfoCard
                                                icon={Hash}
                                                label="Sub Division code"
                                                value={selectedDivision.id || "—"}
                                            /> */}
                                            <InfoCard
                                                icon={Globe}
                                                label="Country"
                                                value={selectedDivision.countryName || "—"}
                                            />
                                            <InfoCard
                                                icon={Calendar}
                                                label="Created At"
                                                value={formatDateOnly(selectedDivision.createdAt)}
                                            />
                                            <InfoCard
                                                icon={Clock}
                                                label="Last Updated"
                                                value={formatDateOnly(selectedDivision.updatedAt)}
                                            />
                                            <InfoCard
                                                icon={CheckCircle}
                                                label="Status"
                                                value={selectedDivision.isActive ? "Active" : "Inactive"}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Registration Details Card */}
                                {(selectedDivision.registrationNumber || selectedDivision.ownerName) && (
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-lg font-semibold text-gray-900">
                                                Registration Details
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                {selectedDivision.registrationNumber && (
                                                    <InfoCard
                                                        icon={FileText}
                                                        label="Registration Number"
                                                        value={selectedDivision.registrationNumber}
                                                    />
                                                )}
                                                {selectedDivision.ownerName && (
                                                    <InfoCard
                                                        icon={User}
                                                        label="Owner Name"
                                                        value={selectedDivision.ownerName}
                                                    />
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>
                                )}
                            </TabsContent>

                            <TabsContent value="activity" className="space-y-4">
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="text-lg font-semibold text-gray-900">
                                            Recent Activity
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="space-y-4">
                                            {selectedDivision.createdAt && (
                                                <div className="flex gap-3">
                                                    <div className="shrink-0 w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                                                        <Calendar className="h-4 w-4 text-blue-600" />
                                                    </div>
                                                    <div className="flex-1">
                                                        <p className="text-sm font-medium text-gray-900">Division Created</p>
                                                        <p className="text-xs text-gray-500 mt-0.5">
                                                            Division was created in the system
                                                        </p>
                                                        <p className="text-xs text-gray-400 mt-1">
                                                            {formatDate(selectedDivision.createdAt)}
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {selectedDivision.updatedAt && selectedDivision.updatedAt !== selectedDivision.createdAt && (
                                                <div className="flex gap-3">
                                                    <div className="shrink-0 w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center">
                                                        <Clock className="h-4 w-4 text-amber-600" />
                                                    </div>
                                                    <div className="flex-1">
                                                        <p className="text-sm font-medium text-gray-900">Division Updated</p>
                                                        <p className="text-xs text-gray-500 mt-0.5">
                                                            Division information was last modified
                                                        </p>
                                                        <p className="text-xs text-gray-400 mt-1">
                                                            {formatDate(selectedDivision.updatedAt)}
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {selectedDivision.subDivisions && selectedDivision.subDivisions.map((subDivision) => (
                                                <div key={`activity-${subDivision.id}`} className="flex gap-3">
                                                    <div className="shrink-0 w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center">
                                                        <Users className="h-4 w-4 text-purple-600" />
                                                    </div>
                                                    <div className="flex-1">
                                                        <p className="text-sm font-medium text-gray-900">
                                                            Sub Division Added: {subDivision.lobName}
                                                        </p>
                                                        <p className="text-xs text-gray-500 mt-0.5">
                                                            {subDivision.lobCode} • {subDivision.isActive ? 'Active' : 'Inactive'}
                                                        </p>
                                                        <p className="text-xs text-gray-400 mt-1">
                                                            Configured with {subDivision.shiftTime.length} shift time(s)
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}

                                            {!selectedDivision.createdAt && !selectedDivision.updatedAt &&
                                                (!selectedDivision.subDivisions || selectedDivision.subDivisions.length === 0) && (
                                                    <div className="text-center py-8">
                                                        <Calendar className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                                                        <p className="text-sm text-gray-500">No activity records found</p>
                                                    </div>
                                                )}
                                        </div>
                                    </CardContent>
                                </Card>
                            </TabsContent>
                        </Tabs>
                    </>
                )}
            </div>
        </div>
    );
}