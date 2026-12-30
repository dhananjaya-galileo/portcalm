"use client";

import { useHrRole } from "@/hooks/useHrRole";
import { HrDashboardView } from "./views/HrDashboardView";
import { HrHeadDashboardView } from "./views/HrHeadDashboardView";
import { useState, useEffect } from "react";

/**
 * Single role-dynamic HR dashboard. Renders HRBP view or HRBP Head view based on current role.
 * Reusable and scalable: add new roles in hr-role.config and new views here.
 */
export default function HrDashboardPage() {
  const [mounted, setMounted] = useState(false);
  const { isHeadScope } = useHrRole();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    // Return a generic loading state that matches both views' background
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex items-center gap-2 text-gray-400">
          <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-gray-400"></div>
          <span className="text-sm font-medium">Loading Dashboard...</span>
        </div>
      </div>
    );
  }

  if (isHeadScope) {
    return <HrHeadDashboardView />;
  }

  return <HrDashboardView />;
}
