"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useRolesStore } from "../../../store/super-admin/useRolesStore";
import { getAllUsers } from "../../../api/super-admin/index"; // Import the service
import Link from "next/link";
import { ChevronLeft, ChevronDown, ChevronUp, User } from "lucide-react";

interface User {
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

export default function RoleDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { roles, loading, fetchRolesWithModule } = useRolesStore();
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(5);
  const [sortConfig, setSortConfig] = useState<{
    key: keyof User;
    direction: 'asc' | 'desc';
  } | null>(null);

  useEffect(() => {
    if (roles.length === 0) {
      fetchRolesWithModule();
    }
  }, [roles.length, fetchRolesWithModule]);

  const role = roles.find((r) => r.roleId === params.id);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const fetchUsers = async () => {
    if (!role || !showUsers) return;

    setLoadingUsers(true);
    try {
      const res = await getAllUsers({
        role: role.role,   // 🔥 filter from backend
        page: 1,
        limit: 100
      });

      if (res?.data) {
        setUsers(res.data);
      } else {
        setUsers([]);
      }
    } catch (error) {
      console.error("Error fetching users:", error);
    } finally {
      setLoadingUsers(false);
    }
  };
  useEffect(() => {
    fetchUsers();
  }, [showUsers, role]);


  const toggleUsers = () => {
    setShowUsers(!showUsers);
  };

  // Sort users
  const sortedUsers = React.useMemo(() => {
    if (!sortConfig) return users;

    return [...users].sort((a, b) => {
      const aValue = a[sortConfig.key];
      const bValue = b[sortConfig.key];

      if (aValue === null || aValue === undefined) return 1;
      if (bValue === null || bValue === undefined) return -1;

      if (aValue < bValue) {
        return sortConfig.direction === 'asc' ? -1 : 1;
      }
      if (aValue > bValue) {
        return sortConfig.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
  }, [users, sortConfig]);

  // Pagination
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentUsers = sortedUsers.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(users.length / itemsPerPage);

  const handleSort = (key: keyof User) => {
    let direction: 'asc' | 'desc' = 'asc';

    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }

    setSortConfig({ key, direction });
  };

  const getSortIcon = (key: keyof User) => {
    if (!sortConfig || sortConfig.key !== key) {
      return null;
    }

    return sortConfig.direction === 'asc' ? (
      <ChevronUp size={16} />
    ) : (
      <ChevronDown size={16} />
    );
  };

  const handlePageChange = (pageNumber: number) => {
    setCurrentPage(pageNumber);
  };

  const getStatusColor = (isActive: boolean) => {
    return isActive
      ? "bg-green-100 text-green-800 border-green-200"
      : "bg-red-100 text-red-800 border-red-200";
  };

  const getAcceptanceColor = (isAccepted: boolean) => {
    return isAccepted
      ? "bg-blue-100 text-blue-800 border-blue-200"
      : "bg-yellow-100 text-yellow-800 border-yellow-200";
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto p-4">
        <div className="p-8 text-center">
          <p className="text-gray-600">Loading role details...</p>
        </div>
      </div>
    );
  }

  if (!role) {
    return (
      <div className="max-w-6xl mx-auto p-4">
        <div className="p-8 text-center">
          <h2 className="text-xl font-bold text-gray-900 mt-4">Role Not Found</h2>
          <Link
            href="/super-admin/roles"
            className="inline-flex items-center mt-4 text-blue-600 hover:text-blue-800"
          >
            <ChevronLeft size={20} className="mr-1" />
            Back to Roles
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4">
      {/* Back Button */}
      <div className="mb-6">
        <Link
          href="/super-admin/roles"
          className="inline-flex items-center text-blue-600 hover:text-blue-800"
        >
          <ChevronLeft size={20} className="mr-1" />
          Back to All Roles
        </Link>
      </div>

      {/* Role Header */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex justify-between items-start mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">{role.role}</h1>
            <p className="text-gray-600">{role.description}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-sm text-gray-500">Role ID</p>
            <p className="text-gray-900 font-mono text-sm">{role.roleId}</p>
          </div>

          <div className="cursor-pointer" onClick={toggleUsers}>
            <p className="text-sm text-gray-500 flex items-center">
              <User size={16} className="mr-1" />
              Users
              {showUsers ? <ChevronUp size={16} className="ml-1" /> : <ChevronDown size={16} className="ml-1" />}
            </p>
            <p className="text-gray-900 font-semibold">
              {role.users || 0}
            </p>
          </div>

          <div>
            <p className="text-sm text-gray-500">System Role</p>
            <p className="text-gray-900">{role.isSystemRole ? "Yes" : "No"}</p>
          </div>

          <div>
            <p className="text-sm text-gray-500">Created At</p>
            <p className="text-gray-900">{role.createdAt ? formatDate(role.createdAt) : "N/A"}</p>
          </div>

          {role.updatedAt && (
            <div>
              <p className="text-sm text-gray-500">Updated At</p>
              <p className="text-gray-900">{formatDate(role.updatedAt)}</p>
            </div>
          )}
        </div>
      </div>

      {/* Users Table - Only shown when toggled */}
      {showUsers && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-gray-900">
              Users with {role.role} Role ({users.length})
            </h2>
            {loadingUsers && (
              <p className="text-sm text-gray-500">Loading users...</p>
            )}
          </div>

          {users.length === 0 ? (
            <div className="text-center py-8">
              <User size={48} className="mx-auto text-gray-400 mb-3" />
              <p className="text-gray-500">No users found with this role.</p>
            </div>
          ) : (
            <>
              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th
                        className="text-left py-3 px-4 font-semibold text-gray-700 cursor-pointer"
                        onClick={() => handleSort('name')}
                      >
                        <div className="flex items-center">
                          Name
                          {getSortIcon('name')}
                        </div>
                      </th>
                      <th
                        className="text-left py-3 px-4 font-semibold text-gray-700 cursor-pointer"
                        onClick={() => handleSort('email')}
                      >
                        <div className="flex items-center">
                          Email
                          {getSortIcon('email')}
                        </div>
                      </th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">
                        Phone
                      </th>
                      <th
                        className="text-left py-3 px-4 font-semibold text-gray-700 cursor-pointer"
                        onClick={() => handleSort('isActive')}
                      >
                        <div className="flex items-center">
                          Status
                          {getSortIcon('isActive')}
                        </div>
                      </th>
                      <th
                        className="text-left py-3 px-4 font-semibold text-gray-700 cursor-pointer"
                        onClick={() => handleSort('isAccepted')}
                      >
                        <div className="flex items-center">
                          Acceptance
                          {getSortIcon('isAccepted')}
                        </div>
                      </th>
                      <th
                        className="text-left py-3 px-4 font-semibold text-gray-700 cursor-pointer"
                        onClick={() => handleSort('createdAt')}
                      >
                        <div className="flex items-center">
                          Created At
                          {getSortIcon('createdAt')}
                        </div>
                      </th>
                      <th
                        className="text-left py-3 px-4 font-semibold text-gray-700 cursor-pointer"
                        onClick={() => handleSort('lastLoginAt')}
                      >
                        <div className="flex items-center">
                          Last Login
                          {getSortIcon('lastLoginAt')}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentUsers.map((user) => (
                      <tr key={user.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-gray-900">{user.name}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-gray-700">{user.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-gray-700">{user.phone}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(user.isActive)}`}>
                            {user.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getAcceptanceColor(user.isAccepted)}`}>
                            {user.isAccepted ? 'Accepted' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-600">
                            {formatDate(user.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-600">
                            {user.lastLoginAt ? formatDate(user.lastLoginAt) : 'Never'}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6 px-4">
                  <div className="text-sm text-gray-700">
                    Showing <span className="font-medium">{indexOfFirstItem + 1}</span> to{" "}
                    <span className="font-medium">
                      {Math.min(indexOfLastItem, users.length)}
                    </span>{" "}
                    of <span className="font-medium">{users.length}</span> users
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                      className={`px-3 py-1 rounded ${currentPage === 1
                          ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                          : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                        }`}
                    >
                      Previous
                    </button>

                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <button
                        key={page}
                        onClick={() => handlePageChange(page)}
                        className={`px-3 py-1 rounded ${currentPage === page
                            ? "bg-blue-600 text-white"
                            : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                          }`}
                      >
                        {page}
                      </button>
                    ))}

                    <button
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                      className={`px-3 py-1 rounded ${currentPage === totalPages
                          ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                          : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                        }`}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Modules Section */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Assigned Modules ({role.modules?.length || 0})</h2>

        {!role.modules || role.modules.length === 0 ? (
          <p className="text-gray-500">No modules assigned to this role.</p>
        ) : (
          <div className="space-y-4">
            {role.modules.map((module) => (
              <div key={module.id} className="border border-gray-200 rounded p-4">
                <div className="mb-3">
                  <h3 className="font-medium text-gray-900">{module.moduleCode}</h3>
                  <p className="text-sm text-gray-600">ID: {module.id}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Can Read</p>
                    <p className="text-gray-900">{module.canRead ? "Yes" : "No"}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Can Write</p>
                    <p className="text-gray-900">{module.canWrite ? "Yes" : "No"}</p>
                  </div>
                </div>

                {module.createdAt && (
                  <p className="text-xs text-gray-500 mt-3">Assigned: {formatDate(module.createdAt)}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}