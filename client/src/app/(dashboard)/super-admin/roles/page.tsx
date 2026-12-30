"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Shield,
  Search,
  X,
  Users,
  Calendar,
  Edit2,
  Trash2,
  Eye,
  CheckCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRoles } from "@/hooks/useRoles";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { ModalPortal } from "@/components/ui/modal-portal";

function formatTime(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function RolesPage() {
  const router = useRouter();
  const { roles, loading, error } = useRoles();
  const [searchTerm, setSearchTerm] = useState("");
  const [permissionFilter, setPermissionFilter] = useState<
    "all" | "with" | "without"
  >("all");
  const [userCountFilter, setUserCountFilter] = useState<
    "all" | "has_users" | "no_users"
  >("all");
  const [roleTypeFilter, setRoleTypeFilter] = useState<
    "all" | "system" | "custom"
  >("all");
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState<string | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

  // Unique module codes across all roles (for module filter dropdown)
  const uniqueModules = useMemo(() => {
    const codes = new Set<string>();
    roles.forEach((r) =>
      (r.modules || []).forEach((m) => codes.add(m.moduleCode))
    );
    return Array.from(codes).sort();
  }, [roles]);

  const filteredRoles = useMemo(() => {
    return roles.filter((role) => {
      const roleName = role.role || "";
      const description = role.description || "";
      const matchesSearch =
        searchTerm === "" ||
        roleName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        description.toLowerCase().includes(searchTerm.toLowerCase());

      const hasPermissions = (role.modules?.length ?? 0) > 0;
      const matchesPermission =
        permissionFilter === "all" ||
        (permissionFilter === "with" && hasPermissions) ||
        (permissionFilter === "without" && !hasPermissions);

      const userCount = role.users ?? 0;
      const matchesUserCount =
        userCountFilter === "all" ||
        (userCountFilter === "has_users" && userCount > 0) ||
        (userCountFilter === "no_users" && userCount === 0);

      const matchesRoleType =
        roleTypeFilter === "all" ||
        (roleTypeFilter === "system" && role.isSystemRole) ||
        (roleTypeFilter === "custom" && !role.isSystemRole);

      const hasModule =
        moduleFilter === "all" ||
        (role.modules ?? []).some((m) => m.moduleCode === moduleFilter);
      const matchesModule = moduleFilter === "all" || hasModule;

      return (
        matchesSearch &&
        matchesPermission &&
        matchesUserCount &&
        matchesRoleType &&
        matchesModule
      );
    });
  }, [
    roles,
    searchTerm,
    permissionFilter,
    userCountFilter,
    roleTypeFilter,
    moduleFilter,
  ]);

  const totalFiltered = filteredRoles.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedRoles = useMemo(
    () => filteredRoles.slice(startIndex, startIndex + itemsPerPage),
    [filteredRoles, startIndex, itemsPerPage]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    permissionFilter,
    userCountFilter,
    roleTypeFilter,
    moduleFilter,
  ]);

  const hasActiveFilters =
    searchTerm !== "" ||
    permissionFilter !== "all" ||
    userCountFilter !== "all" ||
    roleTypeFilter !== "all" ||
    moduleFilter !== "all";
  const handleClearFilters = () => {
    setSearchTerm("");
    setPermissionFilter("all");
    setUserCountFilter("all");
    setRoleTypeFilter("all");
    setModuleFilter("all");
    setCurrentPage(1);
  };

  const handleDeleteRole = (roleName: string) => {
    setRoleToDelete(roleName);
    setShowDeleteModal(true);
  };

  const confirmDelete = () => {
    setShowDeleteModal(false);
    setRoleToDelete(null);
  };

  const handleDuplicateRole = (roleName: string) => {
    // console.log("Duplicate role:", roleName);
  };

  const lastUpdated = useMemo(() => {
    const allDates = roles
      .flatMap(
        (r) => r.modules?.map((m) => new Date(m.createdAt).getTime()) || []
      )
      .filter(Boolean);

    if (allDates.length === 0) return "-";
    return formatTime(new Date(Math.max(...allDates)));
  }, [roles]);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Roles & Permissions
            </h1>
            <p className="text-gray-600 mt-2">
              Manage all system roles, their permissions, and assignments
            </p>
          </div>

          <Link
            href="/super-admin/roles/create"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center"
          >
            <Plus size={20} className="mr-2" />
            Create Role
          </Link>
        </div>
      </div>

      {/* Loading / Error */}
      {loading && (
        <div className="bg-white rounded-xl shadow p-6 mb-6 text-gray-700">
          Loading roles...
        </div>
      )}

      {error && (
        <div className="bg-red-50 rounded-xl shadow p-6 mb-6 text-red-700">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white rounded-xl shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Roles</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {roles.length}
              </p>
            </div>
            <div className="p-3 bg-blue-100 rounded-lg">
              <Shield className="text-blue-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Roles With Permissions</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {roles.filter((r) => (r.modules?.length || 0) > 0).length}
              </p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <CheckCircle className="text-green-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Users</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {roles.reduce((sum, role) => sum + (role.users || 0), 0)}
              </p>
            </div>
            <div className="p-3 bg-purple-100 rounded-lg">
              <Users className="text-purple-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Last Updated</p>
              <p className="text-lg font-bold text-gray-900 mt-1">
                {lastUpdated}
              </p>
            </div>
            <div className="p-3 bg-orange-100 rounded-lg">
              <Calendar className="text-orange-600" size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow mb-6">
        <div className="p-6 border-b border-gray-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1 max-w-xl">
              <div className="relative">
                <Search
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <input
                  type="search"
                  placeholder="Search roles by name or description..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={permissionFilter}
                onChange={(e) =>
                  setPermissionFilter(
                    e.target.value as "all" | "with" | "without"
                  )
                }
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              >
                <option value="all">All permissions</option>
                <option value="with">With permissions</option>
                <option value="without">No permissions</option>
              </select>

              <select
                value={userCountFilter}
                onChange={(e) =>
                  setUserCountFilter(
                    e.target.value as "all" | "has_users" | "no_users"
                  )
                }
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              >
                <option value="all">All users</option>
                <option value="has_users">Has users</option>
                <option value="no_users">No users</option>
              </select>

              <select
                value={roleTypeFilter}
                onChange={(e) =>
                  setRoleTypeFilter(
                    e.target.value as "all" | "system" | "custom"
                  )
                }
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              >
                <option value="all">All types</option>
                <option value="system">System role</option>
                <option value="custom">Custom role</option>
              </select>

              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm min-w-[160px]"
              >
                <option value="all">All modules</option>
                {uniqueModules.map((code) => (
                  <option key={code} value={code}>
                    {code.replace(/_/g, " ")}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 text-sm"
                >
                  <X size={14} />
                  Clear filters
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Roles Table */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">All Roles</h2>
            <span className="text-sm text-gray-500">
              Showing {totalFiltered === 0 ? 0 : startIndex + 1}-
              {Math.min(startIndex + itemsPerPage, totalFiltered)} of{" "}
              {totalFiltered} roles
              {totalFiltered !== roles.length && ` (${roles.length} total)`}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Role Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Users
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Permissions (Modules)
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Last Permission Update
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200">
              {paginatedRoles.map((role) => {
                const lastPermissionUpdate =
                  role.modules?.length > 0
                    ? formatTime(
                      new Date(
                        Math.max(
                          ...role.modules.map((m) =>
                            new Date(m.createdAt).getTime()
                          )
                        )
                      )
                    )
                    : "-";

                return (
                  <tr key={role.role} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mr-3">
                          <Shield className="text-blue-600" size={20} />
                        </div>
                        <div>
                          <div className="font-medium text-gray-900">
                            {role.role}
                          </div>
                          <div className="text-sm text-gray-500">
                            {role.description}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <Users size={16} className="text-gray-400 mr-2" />
                        <span className="font-medium">{role.users}</span>
                        <span className="text-gray-500 text-sm ml-1">
                          users
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {(role.modules || []).slice(0, 3).map((m) => (
                          <span
                            key={m.id}
                            className="inline-block px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded"
                          >
                            {m.moduleCode}
                          </span>
                        ))}

                        {(role.modules || []).length > 3 && (
                          <span className="inline-block px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded">
                            +{role.modules.length - 3} more
                          </span>
                        )}

                        {(role.modules || []).length === 0 && (
                          <span className="text-sm text-gray-400">
                            No permissions assigned
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">
                        {lastPermissionUpdate}
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() =>
                            router.push(`/super-admin/roles/${role.roleId}`)
                          }
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="View"
                        >
                          <Eye size={18} />
                        </button>

                        <button
                          onClick={() =>
                            router.push(
                              `/super-admin/roles/${role.roleId}/edit`
                            )
                          }
                          className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit2 size={18} />
                        </button>

                        {/* <button
                          onClick={() => handleDuplicateRole(role.role)}
                          className="p-2 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Duplicate"
                        >
                          <Copy size={18} />
                        </button>

                        <button
                          onClick={() => handleDeleteRole(role.role)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={18} />
                        </button> */}

                        {/* <button className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg">
                          <MoreVertical size={18} />
                        </button> */}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loading && filteredRoles.length === 0 && (
          <div className="text-center py-12">
            <Shield size={48} className="mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No roles found
            </h3>
            <p className="text-gray-500 mb-4">
              {hasActiveFilters
                ? "No roles match the current filters. Try clearing filters."
                : "No roles available"}
            </p>
          </div>
        )}

        {totalFiltered > 0 && (
          <PaginationComponent
            currentPage={currentPage}
            totalPages={totalPages}
            itemsPerPage={itemsPerPage}
            totalItems={totalFiltered}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(value) => {
              setItemsPerPage(value);
              setCurrentPage(1);
            }}
            itemsPerPageOptions={PAGE_SIZE_OPTIONS}
          />
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <ModalPortal>
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
              <div className="p-6">
                <div className="flex items-center space-x-3 mb-4">
                  <div className="p-2 bg-red-100 rounded-lg">
                    <Trash2 className="text-red-600" size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">
                      Delete Role
                    </h3>
                    <p className="text-gray-600">This action cannot be undone.</p>
                  </div>
                </div>

                <div className="bg-red-50 rounded-lg p-4 mb-6">
                  <p className="text-sm text-red-800">
                    Role: <b>{roleToDelete}</b>
                  </p>
                </div>

                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => {
                      setShowDeleteModal(false);
                      setRoleToDelete(null);
                    }}
                    className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmDelete}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                  >
                    Delete Role
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
