"use client";

import { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";

interface Column<T> {
  key: keyof T | string;
  header: ReactNode;
  render?: (item: T, index: number) => ReactNode;
  className?: string;
  headerClassName?: string;
  sortable?: boolean;
}

interface ReusableTableProps<T> {
  data: T[];
  columns: Column<T>[];
  emptyMessage?: string;
  loading?: boolean;
  onRowClick?: (item: T) => void;
  rowClassName?: string | ((item: T) => string);
  headerClassName?: string;
  tableClassName?: string;
  striped?: boolean;
  hoverEffect?: boolean;
  sortKey?: string;
  sortOrder?: "asc" | "desc";
  onSort?: (key: string) => void;
}

export default function ReusableTable<T extends Record<string, any>>({
  data,
  columns,
  emptyMessage = "No data found",
  loading = false,
  onRowClick,
  rowClassName = "",
  headerClassName = "bg-white",
  tableClassName = "",
  striped = true,
  hoverEffect = true,
  sortKey,
  sortOrder = "asc",
  onSort,
}: ReusableTableProps<T>) {
  if (loading) {
    return (
      <div className="w-full">
        {/* Skeleton header */}
        <div className={`flex border-b border-gray-100 ${headerClassName}`}>
          {columns.map((_, index) => (
            <div
              key={index}
              className="flex-1 py-4 px-6 border-r border-gray-100 last:border-r-0"
            >
              <div className="h-4 w-24 bg-gray-200 rounded animate-pulse mx-auto" />
            </div>
          ))}
        </div>
        {/* Skeleton rows */}
        <div className="space-y-0.5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((rowIndex) => (
            <div
              key={rowIndex}
              className="flex items-center border-b border-gray-100 last:border-b-0 py-3 px-6 bg-white"
            >
              {columns.map((_, colIndex) => (
                <div key={colIndex} className="flex-1">
                  <div className="h-4 w-20 bg-gray-200 rounded animate-pulse mx-auto" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="text-center py-16 px-6">
        <div className="mx-auto w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mb-4">
          <svg
            className="h-10 w-10 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
            />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          {emptyMessage}
        </h3>
      </div>
    );
  }

  const getRowClass = (item: T, index: number) => {
    const baseClass = "border-b border-gray-100 last:border-0";
    const stripedClass = striped && index % 2 === 0 ? "bg-white" : "";
    const hoverClass = hoverEffect
      ? "hover:bg-slate-50/60 transition-colors duration-150"
      : "";
    const customClass =
      typeof rowClassName === "function" ? rowClassName(item) : rowClassName;
    const clickableClass = onRowClick ? "cursor-pointer" : "";

    return `${baseClass} ${stripedClass} ${hoverClass} ${customClass} ${clickableClass}`;
  };

  return (
    <div
      className={`w-full max-w-full min-w-0 overflow-x-auto border-b border-gray-100 ${tableClassName}`}
      style={{ contain: "layout" }}
    >
      <Table className="!table-auto min-w-[800px]">
        <TableHeader className={headerClassName}>
          <TableRow className="border-b border-gray-100 hover:bg-transparent">
            {columns.map((column, index) => (
              <TableHead
                key={column.key as string}
                className={`py-4 px-6 min-w-0 font-semibold text-gray-700 text-sm uppercase tracking-wider ${
                  column.headerClassName || ""
                } ${
                  column.sortable && onSort
                    ? "cursor-pointer select-none hover:bg-slate-50/80 transition-colors"
                    : ""
                }`}
                onClick={() =>
                  column.sortable && onSort && onSort(column.key as string)
                }
              >
                <div className="flex items-center gap-1.5">
                  <span>{column.header}</span>
                  {column.sortable && onSort && (
                    <span className="inline-flex text-gray-500">
                      {sortKey === column.key ? (
                        sortOrder === "asc" ? (
                          <ArrowUp className="h-4 w-4" />
                        ) : (
                          <ArrowDown className="h-4 w-4" />
                        )
                      ) : (
                        <ArrowUpDown className="h-4 w-4 opacity-60" />
                      )}
                    </span>
                  )}
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((item, rowIndex) => (
            <TableRow
              key={item.id ? `${item.id}-${rowIndex}` : rowIndex}
              className={getRowClass(item, rowIndex)}
              onClick={() => onRowClick?.(item)}
            >
              {columns.map((column) => (
                <TableCell
                  key={column.key as string}
                  className={`py-3 px-6 min-w-0 break-words whitespace-normal align-top ${
                    column.className || ""
                  }`}
                >
                  {column.render
                    ? column.render(item, rowIndex)
                    : column.key in item
                    ? (item[column.key] as ReactNode)
                    : null}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
