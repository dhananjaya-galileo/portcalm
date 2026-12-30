"use client";

import { LucideIcon } from "lucide-react";

type HrTableCardProps = {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  children: React.ReactNode;
};

/**
 * Reusable card with optional icon/title and table area for HR list pages.
 */
export function HrTableCard({
  title,
  hint,
  icon: Icon,
  children,
}: HrTableCardProps) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-200 flex items-center gap-2">
        {Icon && (
          <div className="p-2 rounded-lg bg-gray-100 text-gray-800">
            <Icon className="h-4 w-4" />
          </div>
        )}
        <div>
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          {hint && <p className="text-xs text-gray-600">{hint}</p>}
        </div>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}
