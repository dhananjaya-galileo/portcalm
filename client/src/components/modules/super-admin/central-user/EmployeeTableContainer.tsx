"use client";

import React, { useEffect, useState, useMemo } from "react";
import { getAllUsers, getAllRoles } from "@/api/super-admin";
import EmployeeTableUI from "./central-employee-table";

const SEARCH_DEBOUNCE_MS = 400;

// Use the SAME interface as your store and table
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
  /** When this changes, the table will refetch users */
  refreshTrigger?: number;
  onResendInvitation?: (employee: { id: string }) => void | Promise<void>;
  onResetPassword?: (employee: any) => void;
};

export default function EmployeeTableContainer({
  selectedEmployee,
  setSelectedEmployee,
  refreshTrigger = 0,
  onResendInvitation,
  onResetPassword,
}: Props) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");

  // Debounce search: only trigger API after user stops typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Server-side pagination state (from backend)
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

  // Dynamic filter rules: field + operator + value
  type FilterRule = {
    id: string;
    field: string;
    operator: string;
    value: string;
  };
  const [filterRules, setFilterRules] = useState<FilterRule[]>([]);
  const [roles, setRoles] = useState<string[]>([]);

  const addFilterRule = (field: string, operator: string, value: string) => {
    if (!value.trim()) return;
    setFilterRules((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        field,
        operator,
        value: value.trim(),
      },
    ]);
  };
  const removeFilterRule = (id: string) => {
    setFilterRules((prev) => prev.filter((r) => r.id !== id));
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const statusParam =
        statusFilter !== "all"
          ? (statusFilter as "active" | "inactive" | "pending")
          : undefined;

      const response = await getAllUsers({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearchTerm.trim() || undefined,
        role: roleFilter !== "all" ? roleFilter : undefined,
        status: statusParam,
      });

      let raw: unknown[] = [];
      let pagination: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      } | null = null;

      if (response?.data && Array.isArray(response.data)) {
        raw = response.data;
        if (response?.pagination) {
          pagination = response.pagination;
        }
      } else if (Array.isArray(response)) {
        raw = response;
      } else if (response?.users && Array.isArray(response.users)) {
        raw = response.users;
      } else {
        raw =
          (Object.values(response || {}).find((val) =>
            Array.isArray(val),
          ) as unknown[]) || [];
      }

      // Normalize so isAccepted/isInvited work (API may send camelCase or snake_case)
      const apiEmployees: Employee[] = raw.map((u: any) => ({
        ...u,
        isAccepted: u?.isAccepted ?? u?.is_accepted ?? false,
        isInvited: u?.isInvited ?? u?.is_invited ?? false,
      }));
      setEmployees(apiEmployees);

      if (pagination) {
        setTotalCount(pagination.total);
        setTotalPages(Math.max(1, pagination.totalPages));
      } else {
        setTotalCount(apiEmployees.length);
        setTotalPages(1);
      }
      setError(null);
    } catch (err: any) {
      console.error("Error fetching employees:", err);
      setError(
        err.message || "Failed to load employee data. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Fetch roles for filter dropdown (all possible roles, not just current page)
  useEffect(() => {
    const loadRoles = async () => {
      try {
        const res = await getAllRoles();
        const roleList = Array.isArray(res?.data) ? res.data : [];
        const names = roleList
          .map((r: { name?: string }) => r?.name)
          .filter(Boolean) as string[];
        setRoles([...new Set(names)].sort());
      } catch {
        setRoles([]);
      }
    };
    loadRoles();
  }, []);

  useEffect(() => {
    fetchEmployees();
  }, [
    currentPage,
    itemsPerPage,
    debouncedSearchTerm,
    statusFilter,
    roleFilter,
  ]);

  useEffect(() => {
    if (refreshTrigger > 0) fetchEmployees();
  }, [refreshTrigger]);

  const getStatus = (employee: Employee): string => {
    if (!employee.isActive) return "inactive";
    if (!employee.isAccepted) return "pending";
    return "active";
  };

  // Apply a single dynamic rule to an employee
  const matchesRule = (employee: Employee, rule: FilterRule): boolean => {
    const status = getStatus(employee);
    let cell: string;
    switch (rule.field) {
      case "name":
        cell = employee.name ?? "";
        break;
      case "email":
        cell = employee.email ?? "";
        break;
      case "phone":
        cell = employee.phone ?? "";
        break;
      case "role":
        cell = employee.role ?? "";
        break;
      case "team":
        cell = employee.team ?? "";
        break;
      case "status":
        cell = status;
        break;
      case "publicId":
        cell = employee.publicId ?? "";
        break;
      default:
        cell = "";
    }
    const cellLower = cell.toLowerCase();
    const valLower = rule.value.toLowerCase();
    switch (rule.operator) {
      case "contains":
        return cellLower.includes(valLower);
      case "equals":
        return cellLower === valLower;
      case "starts_with":
        return cellLower.startsWith(valLower);
      case "not_contains":
        return !cellLower.includes(valLower);
      default:
        return cellLower.includes(valLower);
    }
  };

  // Apply dynamic filter rules client-side on current page (search/role/status already applied by backend)
  const filteredEmployees = useMemo(() => {
    if (filterRules.length === 0) return employees;
    return employees.filter((employee) =>
      filterRules.every((rule) => matchesRule(employee, rule)),
    );
  }, [employees, filterRules]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, roleFilter]);

  const handleClearFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setRoleFilter("all");
    setFilterRules([]);
  };

  const hasActiveFilters =
    searchTerm !== "" ||
    statusFilter !== "all" ||
    roleFilter !== "all" ||
    filterRules.length > 0;

  return (
    <EmployeeTableUI
      selectedEmployee={selectedEmployee}
      setSelectedEmployee={setSelectedEmployee}
      employees={employees}
      filteredEmployees={filteredEmployees}
      totalFilteredCount={totalCount}
      loading={loading}
      error={error}
      roles={roles}
      searchTerm={searchTerm}
      setSearchTerm={setSearchTerm}
      statusFilter={statusFilter}
      setStatusFilter={setStatusFilter}
      roleFilter={roleFilter}
      setRoleFilter={setRoleFilter}
      onRefresh={fetchEmployees}
      onClearFilters={handleClearFilters}
      hasActiveFilters={hasActiveFilters}
      filterRules={filterRules}
      onAddFilterRule={addFilterRule}
      onRemoveFilterRule={removeFilterRule}
      currentPage={currentPage}
      totalPages={totalPages}
      itemsPerPage={itemsPerPage}
      onPageChange={setCurrentPage}
      onItemsPerPageChange={(v) => {
        setItemsPerPage(v);
        setCurrentPage(1);
      }}
      itemsPerPageOptions={PAGE_SIZE_OPTIONS}
      onResendInvitation={onResendInvitation}
      onResetPassword={onResetPassword}
    />
  );
}
