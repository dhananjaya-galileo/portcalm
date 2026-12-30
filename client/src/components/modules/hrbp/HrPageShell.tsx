"use client";

import { ReactNode } from "react";
import { useHrRole } from "@/hooks/useHrRole";

type HrPageShellProps = {
  title: string;
  description?: string;
  /** Optional badge text (e.g. "HRBP" vs "HRBP Head") */
  roleBadge?: boolean;
  /** Extra actions (e.g. search, filters) */
  actions?: ReactNode;
  children: ReactNode;
};

/**
 * Reusable page shell for all HRBP/HRBP Head pages – consistent header and layout.
 */
export function HrPageShell({
  title,
  description,
  roleBadge = true,
  actions,
  children,
}: HrPageShellProps) {
  const { roleLabel, isHeadScope } = useHrRole();

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          {roleBadge && (
            <span
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border mb-2 ${
                isHeadScope
                  ? "bg-purple-50 text-purple-700 border-purple-100"
                  : "bg-blue-50 text-blue-700 border-blue-100"
              }`}
            >
              {roleLabel}
            </span>
          )}
          <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
          {description && (
            <p className="text-sm text-gray-500 mt-1">{description}</p>
          )}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}
