"use client";

import { ReactNode } from "react";

interface ExecutiveApprovalPageHeaderProps {
  title: ReactNode;
  description?: string;
  badge?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Page section header — matches division ER onboarding title style. */
export function ExecutiveApprovalPageHeader({
  title,
  description,
  badge,
  children,
  className = "mb-10",
}: ExecutiveApprovalPageHeaderProps) {
  return (
    <header className="mb-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          {badge && <div className="mb-2">{badge}</div>}
          <h1 className="text-3xl font-bold text-gray-900">
            {title}
          </h1>
          {description && <p className="text-gray-600 mt-2 text-sm">{description}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}
