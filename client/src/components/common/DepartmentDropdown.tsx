"use client";

import React from "react";
import { formatDepartmentName } from "@/utils/slug-id";
import type { DepartmentOption } from "@/hooks/useDepartments";

interface DepartmentDropdownProps {
  /** List of departments (from useDepartments) */
  departments: DepartmentOption[];
  /** Current selected department ID */
  value: string;
  /** Called when selection changes */
  onChange: (departmentId: string) => void;
  /** Optional: called with full department when selection changes (for form setValue) */
  onDepartmentSelect?: (dept: DepartmentOption | null) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  /** Additional class for the select element */
  className?: string;
  /** Show asterisk for required in label */
  showRequiredIndicator?: boolean;
  /** Spread onto the underlying select (e.g. from react-hook-form register) */
  selectProps?: React.ComponentPropsWithoutRef<"select">;
}

export default function DepartmentDropdown({
  departments,
  value,
  onChange,
  onDepartmentSelect,
  label = "Department",
  placeholder = "Select department",
  required = false,
  disabled = false,
  loading = false,
  error,
  className = "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white",
  showRequiredIndicator = true,
  selectProps,
}: DepartmentDropdownProps) {
  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    onChange(id);
    const dept = id ? departments.find((d) => d.id === id) ?? null : null;
    onDepartmentSelect?.(dept);
    selectProps?.onChange?.(e);
  };

  const { onChange: _omit, ...restSelectProps } = selectProps ?? {};

  return (
    <div className="space-y-2">
      {label && (
        <label className="block text-sm font-medium text-gray-700">
          {label}
          {required && showRequiredIndicator && (
            <span className="text-gray-700 ml-0.5">*</span>
          )}
        </label>
      )}
      <select
        {...restSelectProps}
        value={value}
        onChange={handleChange}
        disabled={disabled || loading}
        className={`${className} ${error ? "border-red-500" : ""}`}
      >
        <option value="">{loading ? "Loading..." : placeholder}</option>
        {!loading &&
          departments.map((d) => (
            <option key={d.id} value={d.id}>
              {formatDepartmentName(d.name)}
            </option>
          ))}
      </select>
      {error && (
        <p className="text-red-500 text-sm mt-1">{error}</p>
      )}
    </div>
  );
}
