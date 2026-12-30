"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  render: (item: T) => React.ReactNode;
  width?: string;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  /** Override default overflow-hidden on body cells (e.g. long request numbers). */
  cellClassName?: string;
  headerClassName?: string;
}

interface ReusableTableProps<T> {
  data: T[];
  columns: Column<T>[];
  emptyMessage?: string;
  loading?: boolean;
  hoverEffect?: boolean;
  striped?: boolean;
  onRowClick?: (item: T) => void;
  rowClassName?: string;
  headerClassName?: string;
  className?: string;
  renderSubRow?: (item: T, index: number) => React.ReactNode;
  horizontalScroll?: boolean;
}

export default function ReusableTable<T>({
  data,
  columns,
  emptyMessage = "No data available",
  loading = false,
  hoverEffect = true,
  striped = true,
  onRowClick,
  rowClassName = "",
  headerClassName = "",
  className = "",
  renderSubRow,
  horizontalScroll = true,
}: ReusableTableProps<T>) {
  // Show loading skeleton
  if (loading) {
    return (
      <div className={cn("animate-pulse bg-white rounded-lg border border-gray-200 overflow-hidden", className)}>
        {/* Header skeleton */}
        <div
          className={cn(
            "grid gap-4 p-4 border-b border-gray-200 bg-white",
            headerClassName,
          )}
          style={{ gridTemplateColumns: `repeat(${columns.length}, 1fr)` }}
        >
          {columns.map((_, index) => (
            <div key={index} className="h-4 bg-gray-200 rounded"></div>
          ))}
        </div>

        {/* Rows skeleton */}
        {Array.from({ length: 5 }).map((_, rowIndex) => (
          <div
            key={rowIndex}
            className={cn(
              "grid gap-4 p-4 border-b border-gray-200 last:border-0",
              striped && rowIndex % 2 === 1 && "bg-gray-50",
              hoverEffect && "hover:bg-gray-50",
              rowClassName
            )}
            style={{ gridTemplateColumns: `repeat(${columns.length}, 1fr)` }}
          >
            {columns.map((_col, colIndex) => (
              <div key={colIndex} className="flex items-center">
                {colIndex === 0 ? (
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-gray-200 rounded-full"></div>
                    <div className="space-y-2">
                      <div className="h-4 w-24 bg-gray-200 rounded"></div>
                      <div className="h-3 w-16 bg-gray-200 rounded"></div>
                    </div>
                  </div>
                ) : (
                  <div className="h-4 w-full bg-gray-200 rounded"></div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  // Show empty state
  if (data.length === 0) {
    return (
      <div className={cn("flex flex-col items-center justify-center py-12", className)}>
        <div className="text-center space-y-3">
          <div className="h-12 w-12 mx-auto bg-gray-100 rounded-full flex items-center justify-center">
            <svg
              className="h-6 w-6 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900">No results found</h3>
          <p className="text-sm text-gray-500 max-w-md">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  const normalizeColumnWidth = (width?: string) => {
    if (!width) return "minmax(0, 1fr)";
    const trimmed = width.trim();
    // Keep fractional columns from stretching based on cell content.
    if (/^\d*\.?\d+fr$/.test(trimmed)) {
      return `minmax(0, ${trimmed})`;
    }
    return trimmed;
  };

  const gridCols = columns.map((c) => normalizeColumnWidth(c.width)).join(" ");

  return (
    <div className={cn("bg-white rounded-lg border border-gray-200", className)}>
      <div
        className={cn(
          horizontalScroll ? "overflow-x-auto overflow-y-hidden" : "overflow-hidden"
        )}
      >
      {/* Table header */}
      <div
        className={cn(
          "grid gap-4 p-4 border-b border-gray-200 text-sm font-medium text-gray-700 bg-white",
          headerClassName
        )}
        style={{ gridTemplateColumns: gridCols }}
      >
        {columns.map((column) => (
          <div
            key={column.key}
            className={cn(
              "flex min-w-0 items-center overflow-hidden",
              column.headerClassName,
              column.align === "center" && "justify-center",
              column.align === "right" && "justify-end"
            )}
          >
            {column.header}
          </div>
        ))}
      </div>

      {/* Table body */}
      {data.map((item, rowIndex) => (
        <React.Fragment key={rowIndex}>
          <div
            className={cn(
              "grid gap-4 p-4 border-b border-gray-200 transition-colors duration-150 bg-white",
              !renderSubRow && "last:border-0",
              hoverEffect && "hover:bg-slate-50/70",
              onRowClick && "cursor-pointer",
              rowClassName
            )}
            style={{ gridTemplateColumns: gridCols }}
            onClick={() => onRowClick && onRowClick(item)}
          >
            {columns.map((column) => (
              <div
                key={`${rowIndex}-${column.key}`}
                className={cn(
                  "flex min-w-0 items-center",
                  column.cellClassName ?? "overflow-hidden",
                  column.align === "center" && "justify-center",
                  column.align === "right" && "justify-end"
                )}
              >
                {column.render(item)}
              </div>
            ))}
          </div>
          {renderSubRow && renderSubRow(item, rowIndex)}
        </React.Fragment>
      ))}
      </div>
    </div>
  );
}