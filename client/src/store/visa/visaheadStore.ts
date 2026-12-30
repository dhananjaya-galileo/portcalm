import { create } from "zustand";
import { 
  getVisaHeadCandidatesByStatus, 
  approveCandidate, 
  requestCorrection, 
  reviewCandidate,
  getVisaCandidateById 
} from "../../api/visa-head/index";

export type VisaStatus = "PENDING" | "APPROVED" | "REJECTED" | "RETURNED";

export interface VisaCandidate {
  id: string;
  employeeId: string;
  employeeNo: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string;
  phone?: string; // Keep for backward compatibility
  candidateId?: string; // Optional for backward compatibility
  positionAppliedFor: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  employmentType: string;
  nationality: string;
  isExpat: boolean;
  entryType: string;
  commencementDate: string;
  createdAt: string;
  updatedAt: string;
  divisionErMarkJoined: boolean;
  onBoardingReviewerConfirmed: boolean;
  status: string; // Change from VisaStatus to string to match API
  // Optional fields
  visaType?: string;
  passportNo?: string;
  passportExpiry?: string;
  visaApplicationDate?: string;
  visaApprovalDate?: string;
  visaExpiryDate?: string;
  visaStatus?: string;
  batchNo?: string;
  country?: string;
  priority?: "High" | "Medium" | "Low";
  notes?: string;
}

interface VisaOnboardingStore {
  // Data
  allCandidates: VisaCandidate[];
  pendingCandidates: VisaCandidate[];
  approvedCandidates: VisaCandidate[];
  returnedCandidates: VisaCandidate[];
  selectedCandidate: VisaCandidate | null;
  
  // UI State
  loading: boolean;
  error: string | null;
  
  // Actions
  fetchCandidatesByStatus: (status: VisaStatus | "all") => Promise<void>;
  fetchAllCandidates: () => Promise<void>;
  fetchCandidateById: (id: string) => Promise<void>;
  approveVisaCandidate: (candidateId: string, approvalData?: any) => Promise<void>;
  requestVisaCorrection: (candidateId: string, correctionData?: any) => Promise<void>;
  reviewVisaCandidate: (candidateId: string, reviewData?: any) => Promise<void>;
  
  // UI Helpers
  clearError: () => void;
  setSelectedCandidate: (candidate: VisaCandidate | null) => void;
}

export const useVisaOnboardingStore = create<VisaOnboardingStore>((set, get) => ({
  // Initial state
  allCandidates: [],
  pendingCandidates: [],
  approvedCandidates: [],
  returnedCandidates: [],
  selectedCandidate: null,
  loading: false,
  error: null,

  // Fetch candidates by status
  fetchCandidatesByStatus: async (status) => {
    set({ loading: true, error: null });
    try {
      const response = await getVisaHeadCandidatesByStatus(status);
      const candidates = response.data || [];
      
      set({ 
        loading: false,
        allCandidates: status === "all" ? candidates : get().allCandidates,
      });

      // Update specific status arrays
      if (status === "PENDING") {
        set({ pendingCandidates: candidates });
      } else if (status === "APPROVED") {
        set({ approvedCandidates: candidates });
      } else if (status === "RETURNED") {
        set({ returnedCandidates: candidates });
      }
    } catch (error: any) {
      set({ 
        loading: false, 
        error: error.message || "Failed to fetch candidates" 
      });
    }
  },

  // Fetch all candidates
  fetchAllCandidates: async () => {
    set({ loading: true, error: null });
    try {
      const response = await getVisaHeadCandidatesByStatus("all");
      const candidates = response.data || [];
      
      set({ 
        loading: false,
        allCandidates: candidates,
      });
    } catch (error: any) {
      set({ 
        loading: false, 
        error: error.message || "Failed to fetch all candidates" 
      });
    }
  },

  // Fetch single candidate by ID
  fetchCandidateById: async (id: string) => {
    set({ loading: true, error: null });
    try {
      const response = await getVisaCandidateById(id);
      const candidate = response.data;
      
      set({ 
        loading: false,
        selectedCandidate: candidate,
      });
    } catch (error: any) {
      set({ 
        loading: false, 
        error: error.message || "Failed to fetch candidate details" 
      });
    }
  },

  // Approve visa candidate
  approveVisaCandidate: async (candidateId: string, approvalData?: any) => {
    set({ loading: true, error: null });
    try {
      const response = await approveCandidate(candidateId, approvalData);
      
      // Update local state
      const { allCandidates, pendingCandidates, selectedCandidate } = get();
      
      const updatedCandidates = allCandidates.map(candidate =>
        candidate.id === candidateId || candidate.candidateId === candidateId
          ? { ...candidate, status: "APPROVED", ...response.data }
          : candidate
      );
      
      set({
        loading: false,
        allCandidates: updatedCandidates,
        pendingCandidates: pendingCandidates.filter(candidate =>
          candidate.id !== candidateId && candidate.candidateId !== candidateId
        ),
        selectedCandidate: selectedCandidate?.id === candidateId 
          ? { ...selectedCandidate, status: "APPROVED", ...response.data }
          : selectedCandidate,
      });
      
      return response;
    } catch (error: any) {
      set({ 
        loading: false, 
        error: error.message || "Failed to approve candidate" 
      });
      throw error;
    }
  },

  // Request correction for visa application
  requestVisaCorrection: async (candidateId: string, correctionData?: any) => {
    set({ loading: true, error: null });
    try {
      const response = await requestCorrection(candidateId, correctionData);
      
      // Update local state
      const { allCandidates, pendingCandidates, selectedCandidate } = get();
      
      const updatedCandidates = allCandidates.map(candidate =>
        candidate.id === candidateId || candidate.candidateId === candidateId
          ? { ...candidate, status: "RETURNED", ...response.data }
          : candidate
      );
      
      set({
        loading: false,
        allCandidates: updatedCandidates,
        pendingCandidates: pendingCandidates.filter(candidate =>
          candidate.id !== candidateId && candidate.candidateId !== candidateId
        ),
        selectedCandidate: selectedCandidate?.id === candidateId 
          ? { ...selectedCandidate, status: "RETURNED", ...response.data }
          : selectedCandidate,
      });
      
      return response;
    } catch (error: any) {
      set({ 
        loading: false, 
        error: error.message || "Failed to request correction" 
      });
      throw error;
    }
  },

  // Review visa candidate
  reviewVisaCandidate: async (candidateId: string, reviewData?: any) => {
    set({ loading: true, error: null });
    try {
      const response = await reviewCandidate(candidateId, reviewData);
      
      // Update local state
      const { allCandidates, selectedCandidate } = get();
      
      const updatedCandidates = allCandidates.map(candidate =>
        candidate.id === candidateId || candidate.candidateId === candidateId
          ? { ...candidate, ...response.data }
          : candidate
      );
      
      set({
        loading: false,
        allCandidates: updatedCandidates,
        selectedCandidate: selectedCandidate?.id === candidateId 
          ? { ...selectedCandidate, ...response.data }
          : selectedCandidate,
      });
      
      return response;
    } catch (error: any) {
      set({ 
        loading: false, 
        error: error.message || "Failed to update review" 
      });
      throw error;
    }
  },

  // UI Helpers
  clearError: () => set({ error: null }),
  setSelectedCandidate: (candidate) => set({ selectedCandidate: candidate }),
}));

// Filter helpers for visa candidates
export const visaFilters = {
  getUniqueDivisions: (candidates: VisaCandidate[]) => {
    return [...new Set(candidates.map(c => c.divisionCode).filter(Boolean))];
  },

  getUniqueEmploymentTypes: (candidates: VisaCandidate[]) => {
    return [...new Set(candidates.map(c => c.employmentType).filter(Boolean))];
  },

  getUniqueVisaTypes: (candidates: VisaCandidate[]) => {
    return [...new Set(candidates.map(c => c.visaType).filter(Boolean))];
  },

  getUniqueBatchNos: (candidates: VisaCandidate[]) => {
    return [...new Set(candidates.map(c => c.batchNo).filter(Boolean))];
  },

  applyAllFilters: (
    candidates: VisaCandidate[],
    filters: {
      search?: string;
      division?: string;
      employmentType?: string;
      visaType?: string;
      batchNo?: string;
      expatFilter?: string;
      status?: string;
    }
  ) => {
    const {
      search = "",
      division,
      employmentType,
      visaType,
      batchNo,
      expatFilter,
      status,
    } = filters;

    return candidates.filter(candidate => {
      // Search filter
      const searchLower = search.toLowerCase();
      const matchesSearch = !search || 
        candidate.fullName.toLowerCase().includes(searchLower) ||
        candidate.email.toLowerCase().includes(searchLower) ||
        candidate.employeeId.toLowerCase().includes(searchLower) ||
        candidate.passportNo?.toLowerCase().includes(searchLower) ||
        candidate.designation.toLowerCase().includes(searchLower);

      // Division filter
      const matchesDivision = !division || candidate.divisionCode === division;

      // Employment type filter
      const matchesEmploymentType = !employmentType || candidate.employmentType === employmentType;

      // Visa type filter
      const matchesVisaType = !visaType || candidate.visaType === visaType;

      // Batch number filter
      const matchesBatchNo = !batchNo || candidate.batchNo === batchNo;

      // Expat filter
      const matchesExpat = !expatFilter || 
        (expatFilter === "expat" && candidate.isExpat) ||
        (expatFilter === "local" && !candidate.isExpat);

      // Status filter
      const matchesStatus = !status || status === "all" || candidate.status === status;

      return matchesSearch && matchesDivision && matchesEmploymentType && 
             matchesVisaType && matchesBatchNo && matchesExpat && matchesStatus;
    });
  },
};