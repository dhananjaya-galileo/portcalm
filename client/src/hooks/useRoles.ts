"use client";

import { useEffect } from "react";
import { useRolesStore } from "@/store/super-admin/useRolesStore";

export const useRoles = () => {
  const { roles, loading, error, fetchRolesWithModule } = useRolesStore();

  useEffect(() => {
    fetchRolesWithModule();
  }, [fetchRolesWithModule]);

  return { roles, loading, error, refetch: fetchRolesWithModule };
};
