"use client";

import { ChevronUp, ChevronDown, Eye, Edit, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useState } from "react";

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (item: T, index: number) => React.ReactNode;
  sortable?: boolean;
  width?: string;
  align?: "left" | "center" | "right";
  className?: string;
}

interface ReusableTableProps<T> {
  data: T[];
  columns: TableColumn<T>[];
  keyExtractor?: (item: T) => string;
  emptyMessage?: string;
  loading?: boolean;
  onRowClick?: (item: T) => void;
  hoverEffect?: boolean;
  striped?: boolean;
  compact?: boolean;
  showActions?: boolean;
  onEdit?: (item: T) => void;
  onDelete?: (item: T) => void;
  onView?: (item: T) => void;
  sortConfig?: {
    key: string;
    direction: "asc" | "desc";
  };
  onSort?: (key: string) => void;
  className?: string;
  headerClassName?: string;
  rowClassName?: string;
  actionColumnLabel?: string;
}

export default function ReusableTable<T>({
  data,
  columns,
  keyExtractor = (item: T) => (item as any).id || Math.random().toString(),
  emptyMessage = "No data found",
  loading = false,
  onRowClick,
  hoverEffect = true,
  striped = false,
  compact = false,
  showActions = false,
  onEdit,
  onDelete,
  onView,
  sortConfig,
  onSort,
  className = "",
  headerClassName = "",
  rowClassName = "",
  actionColumnLabel = "Actions",
}: ReusableTableProps<T>) {
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  const handleSort = (key: string) => {
    if (onSort && columns.find(col => col.key === key)?.sortable) {
      onSort(key);
    }
  };

  const renderHeader = () => (
    <thead className={cn("bg-white border-b border-gray-200", headerClassName)}>
      <tr>
        {columns.map((column) => (
          <th
            key={column.key}
            scope="col"
            className={cn(
              "px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-white",
              column.sortable && "cursor-pointer hover:bg-slate-50/80",
              column.align === "center" && "text-center",
              column.align === "right" && "text-right",
              column.width && `w-[${column.width}]`,
              column.className
            )}
            onClick={() => column.sortable && handleSort(column.key)}
            style={{ width: column.width }}
          >
            <div className={cn(
              "flex items-center gap-1",
              column.align === "center" && "justify-center",
              column.align === "right" && "justify-end"
            )}>
              {column.header}
              {column.sortable && sortConfig && (
                <div className="flex flex-col ml-1">
                  <ChevronUp
                    className={cn(
                      "h-3 w-3 -mb-1",
                      sortConfig.key === column.key && sortConfig.direction === "asc"
                        ? "text-blue-600"
                        : "text-gray-400"
                    )}
                  />
                  <ChevronDown
                    className={cn(
                      "h-3 w-3 -mt-1",
                      sortConfig.key === column.key && sortConfig.direction === "desc"
                        ? "text-blue-600"
                        : "text-gray-400"
                    )}
                  />
                </div>
              )}
            </div>
          </th>
        ))}
        
        {showActions && (onEdit || onDelete || onView) && (
          <th
            scope="col"
            className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-white"
          >
            {actionColumnLabel}
          </th>
        )}
      </tr>
    </thead>
  );

  const renderEmptyState = () => (
    <tr className="bg-white">
      <td colSpan={columns.length + (showActions ? 1 : 0)} className="px-6 py-24 text-center bg-white">
        <div className="flex flex-col items-center justify-center">
          <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mb-4">
            <Eye className="h-6 w-6 text-gray-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No data available</h3>
          <p className="text-gray-500 max-w-sm">{emptyMessage}</p>
        </div>
      </td>
    </tr>
  );

  const renderRow = (item: T, index: number) => {
    const key = keyExtractor(item);
    const isHovered = hoveredRow === key;

    return (
      <tr
        key={key}
        className={cn(
          "border-t border-gray-100 bg-white",
          hoverEffect && "hover:bg-slate-50/70 cursor-pointer",
          onRowClick && "cursor-pointer",
          isHovered && hoverEffect && "bg-slate-50/70",
          rowClassName
        )}
        onClick={() => onRowClick && onRowClick(item)}
        onMouseEnter={() => setHoveredRow(key)}
        onMouseLeave={() => setHoveredRow(null)}
      >
        {columns.map((column) => (
          <td
            key={`${key}-${column.key}`}
            className={cn(
              "px-6 py-4 whitespace-nowrap text-sm text-gray-900",
              compact && "py-2",
              column.align === "center" && "text-center",
              column.align === "right" && "text-right",
              column.className
            )}
          >
            {column.render(item, index)}
          </td>
        ))}
        
        {showActions && (onEdit || onDelete || onView) && (
          <td className="px-6 py-4 whitespace-nowrap text-sm">
            <div className="flex items-center gap-2">
              {onView && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onView(item);
                  }}
                  className="h-8 w-8 p-0 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                  title="View"
                >
                  <Eye className="h-4 w-4" />
                </Button>
              )}
              
              {onEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(item);
                  }}
                  className="h-8 w-8 p-0 text-amber-600 hover:text-amber-800 hover:bg-amber-50"
                  title="Edit"
                >
                  <Edit className="h-4 w-4" />
                </Button>
              )}
              
              {onDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(item);
                  }}
                  className="h-8 w-8 p-0 text-red-600 hover:text-red-800 hover:bg-red-50"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </td>
        )}
      </tr>
    );
  };

  const renderLoadingState = () => (
    <>
      {Array.from({ length: 5 }).map((_, index) => (
        <tr key={`skeleton-${index}`} className="border-t border-gray-100 bg-white">
          {columns.map((column) => (
            <td
              key={`skeleton-${index}-${column.key}`}
              className={cn(
                "px-6 py-4",
                compact && "py-2"
              )}
            >
              <div className="h-4 bg-gray-200 rounded animate-pulse w-3/4" />
            </td>
          ))}
          {showActions && (
            <td className="px-6 py-4">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 bg-gray-200 rounded animate-pulse" />
                <div className="h-8 w-8 bg-gray-200 rounded animate-pulse" />
              </div>
            </td>
          )}
        </tr>
      ))}
    </>
  );

  return (
    <div className={cn("overflow-x-auto rounded-lg border border-gray-200 bg-white", className)}>
      <table className="min-w-full divide-y divide-gray-200 bg-white">
        {renderHeader()}
        <tbody className="bg-white divide-y divide-gray-200">
          {loading ? (
            renderLoadingState()
          ) : data.length === 0 ? (
            renderEmptyState()
          ) : (
            data.map(renderRow)
          )}
        </tbody>
      </table>
    </div>
  );
}

// Example usage of ReusableTable:
/*
interface Employee {
  id: string;
  name: string;
  email: string;
  status: string;
}

const columns: TableColumn<Employee>[] = [
  {
    key: "name",
    header: "Name",
    render: (item) => <div className="font-medium">{item.name}</div>,
    sortable: true,
  },
  {
    key: "email",
    header: "Email",
    render: (item) => <div className="text-gray-600">{item.email}</div>,
  },
  {
    key: "status",
    header: "Status",
    render: (item) => (
      <Badge variant={item.status === "Active" ? "success" : "secondary"}>
        {item.status}
      </Badge>
    ),
    align: "center",
  },
];

<ReusableTable
  data={employees}
  columns={columns}
  onRowClick={(employee) => console.log(employee)}
  showActions
  onView={(employee) => handleView(employee)}
  onEdit={(employee) => handleEdit(employee)}
  onDelete={(employee) => handleDelete(employee)}
/>
*/