"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Eye,
  Mail,
  Phone,
  User,
  CheckCircle,
  XCircle,
  Shield,
  Users,
  Building,
  Clock,
  Send,
  KeyRound,
} from "lucide-react";
import EmployeeFilters from "./user-filter";
import { useEmployeeStore } from "../../../../store/super-admin/employeeStore";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

// Use the SAME interface as in your store (matching API response)
interface Employee {
  id: string;
  publicId: string;
  email: string;
  phone: string;
  lastLoginAt: string | null;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  createdBy: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  role: string;
  deletedAt: string | null;
  deletedBy: string | null;
  name: string;
  team: string | null;
  isInvited: boolean;
  isAccepted: boolean;
}

type Props = {
  selectedEmployee: string | null;
  setSelectedEmployee: (id: string | null) => void;
  employees: Employee[];
  filteredEmployees: Employee[];
  totalFilteredCount: number;
  loading: boolean;
  error: string | null;
  roles: string[];
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  statusFilter: string;
  setStatusFilter: (val: string) => void;
  roleFilter: string;
  setRoleFilter: (val: string) => void;
  onRefresh: () => void;
  onClearFilters: () => void;
  hasActiveFilters?: boolean;
  filterRules?: {
    id: string;
    field: string;
    operator: string;
    value: string;
  }[];
  onAddFilterRule?: (field: string, operator: string, value: string) => void;
  onRemoveFilterRule?: (id: string) => void;
  currentPage: number;
  totalPages: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  onItemsPerPageChange: (value: number) => void;
  itemsPerPageOptions?: number[];
  onResendInvitation?: (employee: Employee) => void;
  onResetPassword?: (employee: Employee) => void;
};

export default function EmployeeTableUI({
  selectedEmployee,
  setSelectedEmployee,
  employees,
  filteredEmployees,
  totalFilteredCount,
  loading,
  error,
  roles,
  searchTerm,
  setSearchTerm,
  statusFilter,
  setStatusFilter,
  roleFilter,
  setRoleFilter,
  onRefresh,
  onClearFilters,
  hasActiveFilters = false,
  filterRules = [],
  onAddFilterRule,
  onRemoveFilterRule,
  currentPage,
  totalPages,
  itemsPerPage,
  onPageChange,
  onItemsPerPageChange,
  itemsPerPageOptions = [5, 10, 20, 50],
  onResendInvitation,
  onResetPassword,
}: Props) {
  const router = useRouter();
  const { setSelectedEmployee: setStoreEmployee } = useEmployeeStore();

  // Calculate status based on API data
  const getStatus = (employee: Employee): string => {
    if (!employee.isActive) return "inactive";
    if (!employee.isAccepted) return "pending";
    return "active";
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<
      string,
      { bg: string; text: string; icon: React.ReactNode }
    > = {
      active: {
        bg: "bg-gray-100",
        text: "text-gray-800",
        icon: <CheckCircle size={12} className="mr-1.5 text-green-600" />,
      },
      inactive: {
        bg: "bg-gray-100",
        text: "text-gray-800",
        icon: <XCircle size={12} className="mr-1.5 text-red-600" />,
      },
      pending: {
        bg: "bg-gray-100",
        text: "text-gray-800",
        icon: <Clock size={12} className="mr-1.5 text-amber-600" />,
      },
    };

    const statusConfig = colors[status] || colors.inactive;

    return (
      <span
        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-gray-300 ${statusConfig.bg} ${statusConfig.text}`}
      >
        {statusConfig.icon}
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const getRoleBadge = (role: string) => {
    const roleText = role.replace(/_/g, " ");
    return (
      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-gray-50 text-gray-700 border border-gray-200">
        <Shield size={10} className="mr-1.5" />
        {roleText}
      </span>
    );
  };

  // Format date for display
  const formatDate = (dateString: string | null): string => {
    if (!dateString) return "Never";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return "Invalid date";
    }
  };

  // Format last login time
  const formatLastLogin = (dateString: string | null): string => {
    if (!dateString) return "Never logged in";
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      return formatDate(dateString);
    } catch {
      return "Invalid date";
    }
  };

  const handleViewEmployee = (employee: Employee, e: React.MouseEvent) => {
    e.stopPropagation();
    setStoreEmployee(employee);
    setSelectedEmployee(employee.id);
  };

  return (
    <div>
      <EmployeeFilters
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        roleFilter={roleFilter}
        setRoleFilter={setRoleFilter}
        roles={roles}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={onClearFilters}
        filterRules={filterRules}
        onAddFilterRule={onAddFilterRule}
        onRemoveFilterRule={onRemoveFilterRule}
      />

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                User Directory
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                {loading
                  ? "Loading..."
                  : `Showing ${
                      totalFilteredCount === 0
                        ? 0
                        : (currentPage - 1) * itemsPerPage + 1
                    }-${Math.min(currentPage * itemsPerPage, totalFilteredCount)} of ${totalFilteredCount} users`}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={onRefresh}
                disabled={loading}
                className="text-sm text-gray-700 hover:text-gray-900 flex items-center gap-1.5 px-3 py-1.5 hover:bg-gray-100 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RefreshCw width={14} height={14} />
                Refresh
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto relative min-h-[200px]">
          {loading ? (
            <div className="p-8 text-center">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-gray-600"></div>
              <p className="mt-4 text-gray-600">Loading user data...</p>
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <XCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Failed to Load Data
              </h3>
              <p className="text-gray-600 mb-4">{error}</p>
              <button
                onClick={onRefresh}
                className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
              >
                Retry
              </button>
            </div>
          ) : filteredEmployees.length > 0 ? (
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                    User
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                    Contact & Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                    Account Info
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-200">
                {filteredEmployees.map((employee) => {
                  const status = getStatus(employee);
                  return (
                    <tr
                      key={employee.id}
                      className={`hover:bg-gray-50 transition-colors ${
                        selectedEmployee === employee.id ? "bg-gray-50" : ""
                      }`}
                      onClick={() =>
                        setSelectedEmployee(
                          employee.id === selectedEmployee ? null : employee.id
                        )
                      }
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center">
                          <div className="relative">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center text-white font-bold">
                              {employee.name.charAt(0)}
                            </div>
                            {status === "active" && (
                              <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-white"></div>
                            )}
                            {status === "pending" && (
                              <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-amber-500 rounded-full border-2 border-white"></div>
                            )}
                          </div>

                          <div className="ml-4">
                            <div className="font-medium text-gray-900">
                              {employee.name}
                              {employee.role === "SUPER_ADMIN" && (
                                <Shield
                                  size={12}
                                  className="inline ml-1.5 text-gray-500"
                                />
                              )}
                            </div>
                            <div className="text-sm text-gray-500 mt-0.5">
                              ID: {employee.publicId}
                            </div>
                            <div className="flex items-center text-xs text-gray-400 mt-1.5">
                              <Calendar size={12} className="mr-1.5" />
                              Created: {formatDate(employee.createdAt)}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <div className="space-y-2">
                          <div className="flex items-center text-sm text-gray-600">
                            <Mail size={14} className="mr-2 text-gray-400" />
                            <span className="truncate max-w-[180px]">
                              {employee.email}
                            </span>
                          </div>
                          <div className="flex items-center text-sm text-gray-600">
                            <Phone size={14} className="mr-2 text-gray-400" />
                            {employee.phone}
                          </div>
                          <div className="mt-2">
                            {getRoleBadge(employee.role)}
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <div className="space-y-2">
                          <div className="flex items-center text-sm text-gray-700">
                            <Building
                              size={14}
                              className="mr-2 text-gray-400"
                            />
                            {employee.team || "No team assigned"}
                          </div>
                          <div className="text-sm text-gray-600">
                            Last login: {formatLastLogin(employee.lastLoginAt)}
                          </div>
                          <div className="flex items-center text-xs text-gray-500">
                            <User size={12} className="mr-1.5" />
                            Invitation:{" "}
                            {employee.isAccepted
                              ? "Accepted"
                              : employee.isInvited
                              ? "Sent"
                              : "Not sent"}
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">{getStatusBadge(status)}</td>

                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-1">
                          <button
                            onClick={(e) => handleViewEmployee(employee, e)}
                            className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                            title="View Details"
                          >
                            <Eye size={18} />
                          </button>
                          {onResetPassword && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onResetPassword(employee);
                              }}
                              className="p-2 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-md transition-colors"
                              title="Reset Password"
                            >
                              <KeyRound size={18} />
                            </button>
                          )}
                          {onResendInvitation &&
                            employee.isInvited &&
                            !employee.isAccepted && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onResendInvitation(employee);
                                }}
                                className="p-2 text-amber-600 hover:text-amber-700 hover:bg-amber-50 rounded-md transition-colors"
                                title="Resend Invitation"
                              >
                                <Send size={18} />
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="text-center py-12">
              <Users size={48} className="mx-auto text-gray-400 mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                No users found
              </h3>
              <p className="text-gray-600 mb-4">
                {searchTerm || statusFilter !== "all" || roleFilter !== "all"
                  ? "No users match your filters. Try adjusting your search criteria."
                  : "No user records available"}
              </p>
              {hasActiveFilters && (
                <button
                  onClick={onClearFilters}
                  className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
                >
                  Clear Filters
                </button>
              )}
            </div>
          )}
        </div>

        {!loading && !error && totalFilteredCount > 0 && (
          <PaginationComponent
            currentPage={currentPage}
            totalPages={totalPages}
            itemsPerPage={itemsPerPage}
            totalItems={totalFilteredCount}
            onPageChange={onPageChange}
            onItemsPerPageChange={onItemsPerPageChange}
            itemsPerPageOptions={itemsPerPageOptions}
            showItemsPerPage
            showInfo
          />
        )}
      </div>
    </div>
  );
}

function RefreshCw(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}
