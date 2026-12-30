import { create } from "zustand";
import { ApiDivision } from "@/types/division-data";
import { getFinanceDivisions } from "@/api/finance";

interface Pagination {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface FetchParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  subDivisions?: string;
}

interface DivisionState {
  divisions: ApiDivision[];
  pagination: Pagination | null;
  selectedDivision: ApiDivision | null;
  loading: boolean;
  error: string | null;

  // Actions
  fetchDivisions: (params?: FetchParams) => Promise<void>;
  setSelectedDivision: (division: ApiDivision | null) => void;
  getDivisionById: (id: string) => ApiDivision | undefined;
  clearError: () => void;
}

export const useDivisionStore = create<DivisionState>((set, get) => ({
  divisions: [],
  pagination: null,
  selectedDivision: null,
  loading: false,
  error: null,

  fetchDivisions: async (params?: FetchParams) => {
    set({ loading: true, error: null });

    try {
      const response = await getFinanceDivisions(params);

      if (!response?.data || !Array.isArray(response.data)) {
        throw new Error("Invalid response format");
      }

      set({
        divisions: response.data,
        pagination: response.pagination ?? null,
        loading: false,
      });
    } catch (error: any) {
      set({
        error: error.message || "Failed to fetch divisions",
        loading: false,
      });
    }
  },

  setSelectedDivision: (division: ApiDivision | null) => {
    set({ selectedDivision: division });
  },

  getDivisionById: (id: string) => {
    const { divisions } = get();
    return divisions.find((division) => division.id === id);
  },

  clearError: () => set({ error: null }),
}));
