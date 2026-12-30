import { create } from "zustand";
import {
  getClientServiceCandidateById,
  getClientServiceCandidates,
  getClientServiceDashboardStats,
  getClientServiceEmployeeById,
  getClientServiceEmployees,
} from "@/api/client-service";
import type {
  HrbpHeadCandidate,
  HrbpHeadCandidateDetails,
  HrbpHeadCandidateStatus,
  HrbpHeadEmployeeDetails,
  HrbpHeadEmployeeListItem,
  HrbpHeadWorkflow,
} from "@/api/hrbp-head";
import type { HrbpHeadDashboardStats } from "@/store/hrbp-head/hrbpHeadStore";

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Client Service Head/Team data, shaped to match the fields
 * components/modules/hrbp-head/*View.tsx read off `useHrbpHeadStore()` —
 * those components render unchanged here via their `useStore` prop.
 *
 * Every fetch below is scoped server-side to the caller's assigned
 * Division/Sub-Division (see backend ClientServiceService). There is no
 * approve/return here: the two HRBP Head detail pages carry that logic in
 * their store slice for type compatibility, but Client Service's UI never
 * exposes a trigger for it (the buttons are commented out upstream too) —
 * these stubs exist only so the shared component still type-checks, and
 * fail loudly rather than pretending to succeed if ever reached.
 */
export interface ClientServiceStore {
  // Dashboard
  dashboardStats: HrbpHeadDashboardStats | null;
  loading: boolean;
  /** Nationality the dashboard counts are filtered to ("all" for none). */
  dashboardNationality: string;
  setDashboardNationality: (nationality: string) => void;
  fetchDashboardStats: () => Promise<void>;

  // Employees list
  employeeList: HrbpHeadEmployeeListItem[];
  loadingEmployeeList: boolean;
  employeeListError: string | null;
  employeeListTotal: number;
  employeeListStats: {
    total: number;
    confirmed: number;
    probation: number;
    inactive: number;
  } | null;
  employeeListFilterOptions: {
    divisions: string[];
    subdivisions: string[];
    employmentStatuses: string[];
    departments: string[];
    designations: string[];
  } | null;
  fetchEmployeeList: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    divisionCode?: string;
    subDivisionCode?: string;
    employmentStatus?: string;
    department?: string;
    designation?: string;
    activeCarder?: boolean;
    isExpat?: boolean;
    includeFilterOptions?: boolean;
    nationality?: string;
  }) => Promise<void>;
  clearEmployeeListError: () => void;

  // Employee detail
  selectedEmployeeDetails: HrbpHeadEmployeeDetails | null;
  fetchEmployeeDetailsById: (id: string) => Promise<void>;
  clearSelectedEmployeeDetails: () => void;

  // Candidates list
  candidates: HrbpHeadCandidate[];
  candidatesTotal: number;
  error: string | null;
  fetchCandidates: (params?: {
    status?: HrbpHeadCandidateStatus;
    page?: number;
    limit?: number;
    search?: string;
    divisionCode?: string;
    subDivisionCode?: string;
    candidateType?: "LOCAL" | "EXPAT" | "all";
    fromDate?: string;
    toDate?: string;
    nationality?: string;
  }) => Promise<void>;
  clearError: () => void;

  // Candidate detail
  selectedCandidate: HrbpHeadCandidateDetails | null;
  candidateWorkflow: HrbpHeadWorkflow | null;
  actionLoading: boolean;
  actionError: string | null;
  fetchCandidateById: (id: string) => Promise<void>;
  fetchCandidateWorkflow: (id: string) => Promise<void>;
  approveStep: (candidateId: string, comment?: string) => Promise<boolean>;
  returnStep: (candidateId: string, comment: string, stepOrder: number) => Promise<boolean>;
  clearActionError: () => void;
  clearSelectedCandidate: () => void;
  clearCandidateWorkflow: () => void;
}

// Latest dashboard request; older responses (e.g. from before a nationality
// change) are dropped so they can't overwrite newer counts.
let dashboardRequestId = 0;
// Same for the lists: arriving from the sidebar fires an unfiltered fetch,
// then the restored URL filters fire another. The slower (unfiltered) one
// must not overwrite the filtered result.
let employeeListRequestId = 0;
let candidatesRequestId = 0;

export const useClientServiceStore = create<ClientServiceStore>((set, get) => ({
  dashboardStats: null,
  loading: false,
  dashboardNationality: "all",

  employeeList: [],
  loadingEmployeeList: false,
  employeeListError: null,
  employeeListTotal: 0,
  employeeListStats: null,
  employeeListFilterOptions: null,
  selectedEmployeeDetails: null,

  candidates: [],
  candidatesTotal: 0,
  error: null,
  selectedCandidate: null,
  candidateWorkflow: null,
  actionLoading: false,
  actionError: null,

  setDashboardNationality: (nationality) => set({ dashboardNationality: nationality }),

  fetchDashboardStats: async () => {
    const requestId = ++dashboardRequestId;
    set({ loading: true });
    try {
      const res = await getClientServiceDashboardStats({
        nationality: get().dashboardNationality,
      });
      if (requestId !== dashboardRequestId) return;
      if (res?.success && res?.data) {
        set({ dashboardStats: res.data, loading: false });
      } else {
        set({ loading: false });
      }
    } catch (err) {
      if (requestId !== dashboardRequestId) return;
      console.error("Error fetching Client Service dashboard stats:", err);
      set({ loading: false });
    }
  },

  fetchEmployeeList: async (params) => {
    const requestId = ++employeeListRequestId;
    set({ loadingEmployeeList: true, employeeListError: null });
    try {
      const response = await getClientServiceEmployees(params);
      if (requestId !== employeeListRequestId) return;
      if (response?.success && response?.data) {
        const data = response.data;
        if (Array.isArray(data)) {
          set({
            employeeList: data,
            employeeListTotal: data.length,
            loadingEmployeeList: false,
          });
        } else {
          set({
            employeeList: data.items ?? [],
            employeeListTotal: data.total ?? 0,
            employeeListStats: data.stats ?? null,
            ...(data.filterOptions ? { employeeListFilterOptions: data.filterOptions } : {}),
            loadingEmployeeList: false,
          });
        }
      } else {
        set({
          employeeList: [],
          employeeListTotal: 0,
          loadingEmployeeList: false,
          employeeListError: "Invalid response format",
        });
      }
    } catch (err) {
      if (requestId !== employeeListRequestId) return;
      set({
        employeeListError: getErrorMessage(err, "Failed to fetch employee list"),
        loadingEmployeeList: false,
      });
    }
  },

  clearEmployeeListError: () => set({ employeeListError: null }),

  fetchEmployeeDetailsById: async (id: string) => {
    set({ loadingEmployeeList: true, employeeListError: null, selectedEmployeeDetails: null });
    try {
      const response = await getClientServiceEmployeeById(id);
      if (response?.success && response?.data) {
        set({ selectedEmployeeDetails: response.data, loadingEmployeeList: false });
      } else {
        set({
          selectedEmployeeDetails: null,
          loadingEmployeeList: false,
          employeeListError: "Employee details not found",
        });
      }
    } catch (err) {
      set({
        employeeListError: getErrorMessage(err, "Failed to fetch employee details"),
        loadingEmployeeList: false,
      });
    }
  },

  clearSelectedEmployeeDetails: () => set({ selectedEmployeeDetails: null }),

  fetchCandidates: async (params) => {
    const requestId = ++candidatesRequestId;
    set({ loading: true, error: null });
    try {
      const response = await getClientServiceCandidates(params);
      if (requestId !== candidatesRequestId) return;
      if (response?.success && response?.data) {
        const data = response.data;
        const candidates = Array.isArray(data) ? data : data.items;
        set({
          candidates,
          candidatesTotal: Array.isArray(data) ? data.length : (data.total ?? data.items.length),
          loading: false,
        });
      } else {
        set({ candidates: [], candidatesTotal: 0, loading: false, error: "Invalid response format" });
      }
    } catch (err) {
      if (requestId !== candidatesRequestId) return;
      set({ error: getErrorMessage(err, "Failed to fetch candidates"), loading: false });
    }
  },

  clearError: () => set({ error: null }),

  fetchCandidateById: async (id: string) => {
    set({ loading: true, error: null });
    try {
      const response = await getClientServiceCandidateById(id);
      if (response?.success && response?.data) {
        set({
          selectedCandidate: response.data.candidate,
          candidateWorkflow: response.data.workflow,
          loading: false,
        });
      } else {
        set({ selectedCandidate: null, candidateWorkflow: null, loading: false, error: "Candidate not found" });
      }
    } catch (err) {
      set({ error: getErrorMessage(err, "Failed to fetch candidate details"), loading: false });
    }
  },

  // The single fetchCandidateById call above already carries the workflow;
  // kept as a no-op so the shared component's effect (which calls both) works unmodified.
  fetchCandidateWorkflow: async () => {
    const { candidateWorkflow } = get();
    if (!candidateWorkflow) return;
  },

  approveStep: async () => {
    set({ actionError: "Client Service is view-only and cannot approve onboarding steps." });
    return false;
  },
  returnStep: async () => {
    set({ actionError: "Client Service is view-only and cannot return onboarding steps." });
    return false;
  },
  clearActionError: () => set({ actionError: null }),
  clearSelectedCandidate: () => set({ selectedCandidate: null }),
  clearCandidateWorkflow: () => set({ candidateWorkflow: null }),
}));
