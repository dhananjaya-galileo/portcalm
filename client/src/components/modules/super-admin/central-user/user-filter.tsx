"use client";

import React, { useState } from "react";
import { Filter, Search, X, Plus } from "lucide-react";

const FILTER_FIELDS = [
  { value: "name", label: "Name" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "role", label: "Role" },
  { value: "team", label: "Team" },
  { value: "status", label: "Status" },
  { value: "publicId", label: "User ID" },
] as const;

const OPERATORS = [
  { value: "contains", label: "Contains" },
  { value: "equals", label: "Equals" },
  { value: "starts_with", label: "Starts with" },
  { value: "not_contains", label: "Does not contain" },
] as const;

type FilterRule = {
  id: string;
  field: string;
  operator: string;
  value: string;
};

type Props = {
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  statusFilter: string;
  setStatusFilter: (val: string) => void;
  roleFilter: string;
  setRoleFilter: (val: string) => void;
  roles: string[];
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  filterRules?: FilterRule[];
  onAddFilterRule?: (field: string, operator: string, value: string) => void;
  onRemoveFilterRule?: (id: string) => void;
};

export default function EmployeeFilters({
  searchTerm,
  setSearchTerm,
  statusFilter,
  setStatusFilter,
  roleFilter,
  setRoleFilter,
  roles,
  hasActiveFilters = false,
  onClearFilters,
  filterRules = [],
  onAddFilterRule,
  onRemoveFilterRule,
}: Props) {
  const [showAddRule, setShowAddRule] = useState(false);
  const [newRule, setNewRule] = useState({
    field: "name",
    operator: "contains",
    value: "",
  });

  const handleAddRule = () => {
    if (!newRule.value.trim() || !onAddFilterRule) return;
    onAddFilterRule(newRule.field, newRule.operator, newRule.value);
    setNewRule((prev) => ({ ...prev, value: "" }));
    setShowAddRule(false);
  };

  const fieldLabel = (v: string) =>
    FILTER_FIELDS.find((f) => f.value === v)?.label ?? v;
  const operatorLabel = (v: string) =>
    OPERATORS.find((o) => o.value === v)?.label ?? v;

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 mb-4">
      <div className="flex flex-col gap-4">
        {/* Search + fixed filters row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 max-w-xl">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                size={18}
              />
              <input
                type="search"
                placeholder="Search by name, email, phone, role, team..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-gray-400 focus:border-gray-400 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-gray-400 focus:border-gray-400 text-sm"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending">Pending</option>
            </select>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-gray-400 focus:border-gray-400 text-sm"
            >
              <option value="all">All Roles</option>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {role.replace(/_/g, " ")}
                </option>
              ))}
            </select>

            {onAddFilterRule && (
              <button
                type="button"
                onClick={() => setShowAddRule((b) => !b)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-dashed border-gray-400 text-gray-600 rounded-lg hover:bg-gray-50 text-sm"
              >
                <Plus size={16} />
                Add filter
              </button>
            )}

            {hasActiveFilters && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 text-sm"
              >
                <X size={14} />
                Clear all
              </button>
            )}
          </div>
        </div>

        {/* Dynamic rule builder (when "Add filter" is toggled) */}
        {showAddRule && onAddFilterRule && (
          <div className="flex flex-wrap items-center gap-2 p-3 bg-gray-50 rounded-lg border border-gray-100">
            <Filter size={18} className="text-gray-500 shrink-0" />
            <select
              value={newRule.field}
              onChange={(e) =>
                setNewRule((prev) => ({ ...prev, field: e.target.value }))
              }
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
            >
              {FILTER_FIELDS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              value={newRule.operator}
              onChange={(e) =>
                setNewRule((prev) => ({ ...prev, operator: e.target.value }))
              }
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
            >
              {OPERATORS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newRule.value}
              onChange={(e) =>
                setNewRule((prev) => ({ ...prev, value: e.target.value }))
              }
              onKeyDown={(e) => e.key === "Enter" && handleAddRule()}
              placeholder="Value..."
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm min-w-[140px]"
            />
            <button
              type="button"
              onClick={handleAddRule}
              disabled={!newRule.value.trim()}
              className="px-3 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setShowAddRule(false)}
              className="px-3 py-2 text-gray-600 hover:bg-gray-200 rounded-lg text-sm"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Active filters + dynamic rule chips */}
        {(searchTerm ||
          statusFilter !== "all" ||
          roleFilter !== "all" ||
          filterRules.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {searchTerm && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-blue-800 text-xs border border-blue-100">
                Search: &quot;{searchTerm}&quot;
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="hover:bg-blue-100 rounded p-0.5"
                  aria-label="Remove search"
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {statusFilter !== "all" && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 text-gray-800 text-xs border border-gray-200">
                Status: {statusFilter}
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className="hover:bg-gray-200 rounded p-0.5"
                  aria-label="Remove status filter"
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {roleFilter !== "all" && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 text-gray-800 text-xs border border-gray-200">
                Role: {roleFilter.replace(/_/g, " ")}
                <button
                  type="button"
                  onClick={() => setRoleFilter("all")}
                  className="hover:bg-gray-200 rounded p-0.5"
                  aria-label="Remove role filter"
                >
                  <X size={12} />
                </button>
              </span>
            )}
            {filterRules.map((rule) => (
              <span
                key={rule.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 text-xs border border-amber-100"
              >
                {fieldLabel(rule.field)} {operatorLabel(rule.operator)} &quot;
                {rule.value}&quot;
                {onRemoveFilterRule && (
                  <button
                    type="button"
                    onClick={() => onRemoveFilterRule(rule.id)}
                    className="hover:bg-amber-100 rounded p-0.5"
                    aria-label="Remove filter rule"
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
