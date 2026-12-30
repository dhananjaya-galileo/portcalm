import { create } from 'zustand';
import {
  getHrbpHeadCandidates,
  getHrbpHeadCandidateById,
  getHrbpHeadCandidateWorkflow,
  approveCandidateStep,
  returnCandidateStep,
  getHrbpHeadDashboardStats,
  getHrbpHeadEmployeesList,
  getHrbpHeadEmployeeDetailsById,
  type HrbpHeadCandidate,
  type HrbpHeadCandidateDetails,
  type HrbpHeadCandidateStatus,
  type HrbpHeadCandidateRole,
  type HrbpHeadWorkflow,
  type TimelineItem,
  type HrbpHeadCandidatesResponse,
  type HrbpHeadCandidateDetailsResponse,
  type HrbpHeadWorkflowResponse,
  type HrbpHeadEmployeeListItem,
  type HrbpHeadEmployeeDetails,
  type HrbpHeadEmployeesListResponse,
  type HrbpHeadEmployeeDetailsResponse,
  type CandidateSummary
} from '@/api/hrbp-head';
import type { HrbpStatsCardParams } from '@/api/hrbp';

// ==================== Type Definitions ====================

export interface HrbpHeadDashboardStats {
  totalCandidates: number;
  totalEmployees: number;
  inProgress: number;
  completed: number;
  approved: number;
  pending: number;
  rejected: number;
  localCandidates: number;
  expatCandidates: number;
  divisionErTasks: number;
  divisionHeadTasks: number;
  hrbpTasks: number;
  conversionRate: number;
  byStepOrder: {
    0: number;
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
    6: number;
  };
}

export interface HrbpHeadStore {
  // Candidates State
  candidates: HrbpHeadCandidate[];
  selectedCandidate: HrbpHeadCandidateDetails | null;
  candidateWorkflow: HrbpHeadWorkflow | null;

  // Filtered Lists
  localCandidates: HrbpHeadCandidate[];
  expatCandidates: HrbpHeadCandidate[];
  divisionErCandidates: HrbpHeadCandidate[];
  divisionHeadCandidates: HrbpHeadCandidate[];
  hrbpCandidates: HrbpHeadCandidate[];

  // Dashboard Stats
  dashboardStats: HrbpHeadDashboardStats | null;

  // UI State
  loading: boolean;
  error: string | null;
  actionLoading: boolean;
  actionError: string | null;
  candidatesTotal: number;
  candidatesPage: number;
  candidatesLimit: number;
  candidatesSummary: CandidateSummary | null;

  // New Employee List State
  employeeList: HrbpHeadEmployeeListItem[];
  selectedEmployeeDetails: HrbpHeadEmployeeDetails | null;
  loadingEmployeeList: boolean;
  employeeListError: string | null;
  employeeListTotal: number;
  employeeListPage: number;
  employeeListLimit: number;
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

  // Candidate Actions
  fetchCandidates: (params?: HrbpStatsCardParams & {
    status?: HrbpHeadCandidateStatus;
    page?: number;
    limit?: number;
    search?: string;
    divisionCode?: string;
    subDivisionCode?: string;
    candidateType?: "LOCAL" | "EXPAT" | "all";
    commencementDate?: string;
    fromDate?: string;
    toDate?: string;
    createdFrom?: string;
    createdTo?: string;
    stepOrders?: number[];
    excludeStatus?: string;
    summaryScope?: "filtered" | "unfiltered";
    currentRole?: string;
    stageKey?: string;
    nationality?: string;
  }) => Promise<void>;
  fetchCandidateById: (id: string) => Promise<void>;
  fetchCandidateWorkflow: (id: string) => Promise<void>;

  // Workflow Actions
  approveStep: (candidateId: string, comment?: string) => Promise<boolean>;
  returnStep: (candidateId: string, comment: string, stepOrder: number) => Promise<boolean>;

  // Dashboard Actions
  fetchDashboardStats: () => Promise<void>;

  // New Employee List Actions
  fetchEmployeeList: (params?: HrbpStatsCardParams & {
    page?: number;
    limit?: number;
    search?: string;
    divisionCode?: string;
    employmentType?: string;
    employmentStatus?: string;
    department?: string;
    designation?: string;
    activeCarder?: boolean;
    isExpat?: boolean;
    subDivisionCode?: string;
    includeFilterOptions?: boolean;
    nationality?: string;
  }) => Promise<void>;
  fetchEmployeeDetailsById: (id: string) => Promise<void>;
  clearSelectedEmployeeDetails: () => void;
  clearEmployeeListError: () => void;

  // Filter Actions
  filterByRole: (role: HrbpHeadCandidateRole) => HrbpHeadCandidate[];
  filterByType: (type: 'LOCAL' | 'EXPAT') => HrbpHeadCandidate[];
  filterByStatus: (status: string) => HrbpHeadCandidate[];
  searchCandidates: (searchTerm: string) => HrbpHeadCandidate[];

  // Utility Actions
  clearError: () => void;
  clearActionError: () => void;
  clearSelectedCandidate: () => void;
  clearCandidateWorkflow: () => void;
  resetStore: () => void;
}

// ==================== Helper Functions ====================

function processCandidates(candidates: HrbpHeadCandidate[]): {
  local: HrbpHeadCandidate[];
  expat: HrbpHeadCandidate[];
  divisionEr: HrbpHeadCandidate[];
  divisionHead: HrbpHeadCandidate[];
  hrbp: HrbpHeadCandidate[];
} {
  return {
    local: candidates.filter(c => c.candidateType === 'LOCAL'),
    expat: candidates.filter(c => c.candidateType === 'EXPAT'),
    divisionEr: candidates.filter(c => c.currentRole === 'DIVISION_ER'),
    divisionHead: candidates.filter(c => c.currentRole === 'DIVISION_HEAD'),
    hrbp: candidates.filter(c => c.currentRole === 'HRBP')
  };
}

function calculateDashboardStats(candidates: HrbpHeadCandidate[]): HrbpHeadDashboardStats {
  const totalCandidates = candidates.length;
  const totalEmployees = candidates.filter(c => c.employeeId || c.employeeNo).length;
  const inProgress = candidates.filter(c => c.status === 'IN_PROGRESS').length;
  const approved = candidates.filter(c => c.status === 'APPROVED').length;
  const pending = candidates.filter(c => c.status === 'PENDING').length;
  const rejected = candidates.filter(c => c.status === 'REJECTED').length;

  const localCandidates = candidates.filter(c => c.candidateType === 'LOCAL').length;
  const expatCandidates = candidates.filter(c => c.candidateType === 'EXPAT').length;

  const divisionErTasks = candidates.filter(c => c.currentRole === 'DIVISION_ER').length;
  const divisionHeadTasks = candidates.filter(c => c.currentRole === 'DIVISION_HEAD').length;
  const hrbpTasks = candidates.filter(c => c.currentRole === 'HRBP').length;
  const conversionRate = totalCandidates > 0 ? Number(((totalEmployees / totalCandidates) * 100).toFixed(1)) : 0;

  return {
    totalCandidates,
    totalEmployees,
    inProgress,
    completed: totalEmployees,
    approved,
    pending,
    rejected,
    localCandidates,
    expatCandidates,
    divisionErTasks,
    divisionHeadTasks,
    hrbpTasks,
    conversionRate,
    byStepOrder: {
      0: candidates.filter(c => c.currentStepOrder === 0).length,
      1: candidates.filter(c => c.currentStepOrder === 1).length,
      2: candidates.filter(c => c.currentStepOrder === 2).length,
      3: candidates.filter(c => c.currentStepOrder === 3).length,
      4: candidates.filter(c => c.currentStepOrder === 4).length,
      5: candidates.filter(c => c.currentStepOrder === 5).length,
      6: candidates.filter(c => c.currentStepOrder === 6).length,
    }
  };
}

// ==================== Store Implementation ====================

export const useHrbpHeadStore = create<HrbpHeadStore>((set, get) => ({
  // Initial State
  candidates: [],
  selectedCandidate: null,
  candidateWorkflow: null,

  localCandidates: [],
  expatCandidates: [],
  divisionErCandidates: [],
  divisionHeadCandidates: [],
  hrbpCandidates: [],

  dashboardStats: null,

  loading: false,
  error: null,
  actionLoading: false,
  actionError: null,
  candidatesTotal: 0,
  candidatesPage: 1,
  candidatesLimit: 10,
  candidatesSummary: null,

  // New Employee List State
  employeeList: [],
  selectedEmployeeDetails: null,
  loadingEmployeeList: false,
  employeeListError: null,
  employeeListTotal: 0,
  employeeListPage: 1,
  employeeListLimit: 10,
  employeeListStats: null,
  employeeListFilterOptions: null,

  // ==================== Candidate Actions ====================

  fetchCandidates: async (params) => {
    set({ loading: true, error: null });
    try {
      const response = await getHrbpHeadCandidates(params);

      if (response?.success && response?.data) {
        const data = response.data;
        const candidates = Array.isArray(data) ? data : data.items;
        const processed = processCandidates(candidates);

        set({
          candidates,
          ...processed,
          candidatesTotal: Array.isArray(data) ? data.length : data.total ?? data.items.length,
          candidatesPage: Array.isArray(data) ? 1 : data.page ?? 1,
          candidatesLimit: Array.isArray(data) ? candidates.length || 10 : data.limit ?? 10,
          candidatesSummary: Array.isArray(data) ? null : (data.summary ?? null),
          loading: false
        });

        // Update dashboard stats
        const stats = calculateDashboardStats(candidates);
        set({ dashboardStats: stats });
      } else {
        set({
          candidates: [],
          localCandidates: [],
          expatCandidates: [],
          divisionErCandidates: [],
          divisionHeadCandidates: [],
          hrbpCandidates: [],
          candidatesTotal: 0,
          candidatesSummary: null,
          loading: false,
          error: 'Invalid response format'
        });
      }
    } catch (error: any) {
      set({
        error: error.message || 'Failed to fetch candidates',
        loading: false
      });
    }
  },

  fetchCandidateById: async (id: string) => {
    set({ loading: true, error: null });
    try {
      const response = await getHrbpHeadCandidateById(id);

      if (response?.success && response?.data) {
        set({
          selectedCandidate: response.data,
          loading: false
        });
      } else {
        set({
          selectedCandidate: null,
          loading: false,
          error: 'Candidate not found'
        });
      }
    } catch (error: any) {
      set({
        error: error.message || 'Failed to fetch candidate details',
        loading: false
      });
    }
  },

  fetchCandidateWorkflow: async (id: string) => {
    set({ loading: true, error: null });
    try {
      const response = await getHrbpHeadCandidateWorkflow(id);

      if (response?.success && response?.data) {
        set({
          candidateWorkflow: response.data,
          loading: false
        });
      } else {
        set({
          candidateWorkflow: null,
          loading: false,
          error: 'Workflow not found'
        });
      }
    } catch (error: any) {
      set({
        error: error.message || 'Failed to fetch workflow',
        loading: false
      });
    }
  },

  // ==================== Workflow Actions ====================

  approveStep: async (candidateId: string, comment?: string) => {
    set({ actionLoading: true, actionError: null });
    try {
      const response = await approveCandidateStep(candidateId, { comment });

      if (response?.success) {
        // Refresh candidate workflow
        await get().fetchCandidateWorkflow(candidateId);
        // Refresh candidates list
        await get().fetchCandidates();

        set({ actionLoading: false });
        return true;
      } else {
        set({
          actionError: response?.message || 'Failed to approve step',
          actionLoading: false
        });
        return false;
      }
    } catch (error: any) {
      set({
        actionError: error.message || 'Failed to approve step',
        actionLoading: false
      });
      return false;
    }
  },

  returnStep: async (candidateId: string, comment: string, stepOrder: number) => {
    set({ actionLoading: true, actionError: null });
    try {
      const response = await returnCandidateStep(candidateId, { comment, stepOrder });

      if (response?.success) {
        // Refresh candidate workflow
        await get().fetchCandidateWorkflow(candidateId);
        // Refresh candidates list
        await get().fetchCandidates();

        set({ actionLoading: false });
        return true;
      } else {
        set({
          actionError: response?.message || 'Failed to return step',
          actionLoading: false
        });
        return false;
      }
    } catch (error: any) {
      set({
        actionError: error.message || 'Failed to return step',
        actionLoading: false
      });
      return false;
    }
  },

  // ==================== Dashboard Actions ====================

  fetchDashboardStats: async () => {
    try {
      const response = await getHrbpHeadDashboardStats();

      if (response?.success && response?.data) {
        set({ dashboardStats: response.data });
      }
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
    }
  },

  // ==================== New Employee List Actions ====================

  fetchEmployeeList: async (params) => {
    set({ loadingEmployeeList: true, employeeListError: null });
    try {
      const response = await getHrbpHeadEmployeesList(params);

      if (response?.success && response?.data) {
        const data = response.data;
        if (Array.isArray(data)) {
          set({
            employeeList: data,
            employeeListTotal: data.length,
            employeeListPage: params?.page ?? 1,
            employeeListLimit: params?.limit ?? (data.length || 10),
            loadingEmployeeList: false,
          });
        } else {
          set({
            employeeList: data.items ?? [],
            employeeListTotal: data.total ?? 0,
            employeeListPage: data.page ?? params?.page ?? 1,
            employeeListLimit: data.limit ?? params?.limit ?? 10,
            employeeListStats: data.stats ?? null,
            ...(data.filterOptions
              ? { employeeListFilterOptions: data.filterOptions }
              : {}),
            loadingEmployeeList: false,
          });
        }
      } else {
        set({
          employeeList: [],
          employeeListTotal: 0,
          loadingEmployeeList: false,
          employeeListError: 'Invalid response format',
        });
      }
    } catch (error: any) {
      set({
        employeeListError: error.message || 'Failed to fetch employee list',
        loadingEmployeeList: false,
      });
    }
  },

  fetchEmployeeDetailsById: async (id: string) => {
    set({ loadingEmployeeList: true, employeeListError: null });
    try {
      // Clear any existing selected employee details first
      set({ selectedEmployeeDetails: null });

      const response = await getHrbpHeadEmployeeDetailsById(id);

      if (response?.success && response?.data) {
        set({
          selectedEmployeeDetails: response.data,
          loadingEmployeeList: false
        });
      } else {
        set({
          selectedEmployeeDetails: null,
          loadingEmployeeList: false,
          employeeListError: 'Employee details not found'
        });
      }
    } catch (error: any) {
      set({
        employeeListError: error.message || 'Failed to fetch employee details',
        loadingEmployeeList: false
      });
    }
  },

  clearSelectedEmployeeDetails: () => set({ selectedEmployeeDetails: null }),
  clearEmployeeListError: () => set({ employeeListError: null }),

  // ==================== Filter Actions ====================

  filterByRole: (role: HrbpHeadCandidateRole) => {
    const { candidates } = get();
    return candidates.filter(c => c.currentRole === role);
  },

  filterByType: (type: 'LOCAL' | 'EXPAT') => {
    const { candidates } = get();
    return candidates.filter(c => c.candidateType === type);
  },

  filterByStatus: (status: string) => {
    const { candidates } = get();
    if (status === 'all') return candidates;
    return candidates.filter(c => c.status === status);
  },

  searchCandidates: (searchTerm: string) => {
    const { candidates } = get();
    if (!searchTerm.trim()) return candidates;

    const term = searchTerm.toLowerCase().trim();
    return candidates.filter(c =>
      c.candidateName?.toLowerCase().includes(term) ||
      c.id?.toLowerCase().includes(term)
    );
  },

  // ==================== Utility Actions ====================

  clearError: () => set({ error: null }),
  clearActionError: () => set({ actionError: null }),
  clearSelectedCandidate: () => set({ selectedCandidate: null }),
  clearCandidateWorkflow: () => set({ candidateWorkflow: null }),

  resetStore: () => set({
    candidates: [],
    selectedCandidate: null,
    candidateWorkflow: null,
    localCandidates: [],
    expatCandidates: [],
    divisionErCandidates: [],
    divisionHeadCandidates: [],
    hrbpCandidates: [],
    dashboardStats: null,
    loading: false,
    error: null,
    actionLoading: false,
    actionError: null,
    candidatesTotal: 0,
    candidatesPage: 1,
    candidatesLimit: 10,
    candidatesSummary: null,
    employeeList: [],
    selectedEmployeeDetails: null,
    loadingEmployeeList: false,
    employeeListError: null
  })
}));

// ==================== Filter Utilities ====================

export const hrbpHeadFilters = {
  getUniqueRoles: (candidates: HrbpHeadCandidate[]) => {
    return [...new Set(candidates.map(c => c.currentRole).filter(Boolean))];
  },

  getUniqueStatuses: (candidates: HrbpHeadCandidate[]) => {
    return [...new Set(candidates.map(c => c.status).filter(Boolean))];
  },

  getUniqueStepOrders: (candidates: HrbpHeadCandidate[]) => {
    return [...new Set(candidates.map(c => c.currentStepOrder).filter(n => n !== undefined))];
  },

  applyAllFilters: (
    candidates: HrbpHeadCandidate[],
    filters: {
      search?: string;
      role?: string;
      status?: string;
      candidateType?: string;
      stepOrder?: number | string;
    }
  ) => {
    let filtered = [...candidates];

    if (filters.role && filters.role !== 'all') {
      filtered = filtered.filter(c => c.currentRole === filters.role);
    }

    if (filters.status && filters.status !== 'all') {
      filtered = filtered.filter(c => c.status === filters.status);
    }

    if (filters.candidateType && filters.candidateType !== 'all') {
      filtered = filtered.filter(c => c.candidateType === filters.candidateType);
    }

    if (filters.stepOrder && filters.stepOrder !== 'all') {
      const step = Number(filters.stepOrder);
      filtered = filtered.filter(c => c.currentStepOrder === step);
    }

    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      filtered = filtered.filter(c =>
        c.candidateName?.toLowerCase().includes(searchLower) ||
        c.id?.toLowerCase().includes(searchLower)
      );
    }

    return filtered;
  },

  getRoleColor: (role: HrbpHeadCandidateRole) => {
    switch (role) {
      case 'DIVISION_ER':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'DIVISION_HEAD':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'HRBP':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'HRBP_HEAD':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  },

  getStatusColor: (status: string) => {
    switch (status?.toUpperCase()) {
      case 'IN_PROGRESS':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'COMPLETED':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'PENDING':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'REJECTED':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  },

  getActionColor: (action: string) => {
    switch (action?.toUpperCase()) {
      case 'APPROVED':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'REJECTED':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'RETURNED':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'PENDING':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'COMPLETED':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  },

  getCandidateTypeColor: (type: 'LOCAL' | 'EXPAT') => {
    switch (type) {
      case 'LOCAL':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'EXPAT':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  },

  getStepOrderLabel: (stepOrder: number) => {
    const steps = [
      'Division ER',
      'Division Head',
      'HRBP',
      'Document Verification',
      'Background Check',
      'Offer Management',
      'Onboarding'
    ];
    return steps[stepOrder] || `Step ${stepOrder + 1}`;
  }
};

// ==================== Timeline Utilities ====================

export const timelineUtils = {
  formatTimelineDate: (dateString: string) => {
    if (!dateString) return '–';
    try {
      const date = new Date(dateString);
      return date.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Invalid Date';
    }
  },

  getLatestAction: (timeline: TimelineItem[]) => {
    if (!timeline || timeline.length === 0) return null;
    return timeline.sort((a, b) =>
      new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime()
    )[0];
  },

  getActionsByRole: (timeline: TimelineItem[], role: HrbpHeadCandidateRole) => {
    return timeline.filter(item => item.role === role);
  },

  isStepCompleted: (timeline: TimelineItem[], stepOrder: number) => {
    return timeline.some(item =>
      item.stepOrder === stepOrder && item.action === 'APPROVED'
    );
  },

  getStepStatus: (timeline: TimelineItem[], stepOrder: number) => {
    const stepActions = timeline.filter(item => item.stepOrder === stepOrder);
    if (stepActions.length === 0) return 'PENDING';

    const latestAction = stepActions.sort((a, b) =>
      new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime()
    )[0];

    return latestAction.action;
  }
};

export { HrbpHeadCandidate, HrbpHeadEmployeeDetails };
export type { Document } from '@/api/hrbp-head';