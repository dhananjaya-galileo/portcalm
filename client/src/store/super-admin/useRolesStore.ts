import { create } from "zustand";
import { getAllRoleWithModule } from "@/api/super-admin/index";
import type { RoleItem } from "@/types/role";

type RolesState = {
  roles: RoleItem[];
  loading: boolean;
  error: string | null;
  fetchRolesWithModule: () => Promise<void>;
};

export const useRolesStore = create<RolesState>((set) => ({
  roles: [],
  loading: false,
  error: null,

  fetchRolesWithModule: async () => {
    try {
      set({ loading: true, error: null });

      const res = await getAllRoleWithModule();

      // res should match { success: true, data: [...] }
      if (!res?.success) {
        set({ roles: [], error: "Failed to fetch roles" });
        return;
      }

      set({ roles: res.data || [] });
    } catch (err: any) {
      set({ error: err?.message || "Something went wrong" });
    } finally {
      set({ loading: false });
    }
  },
}));
