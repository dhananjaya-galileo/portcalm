// store/hrbp/hrbpStore.ts

import { create } from 'zustand';
import {
    getHrbpEmployees,
    getHrbpEmployeeById,
    getHrbpOnboardingCandidates,
    getHrbpContractEnding,
    getHrbpContractById,
    getEmployeeWorkflow,
    getDivisions,
    getDivisionById,
    getHrbpProbationEmployees,
    getHrbpJoinedEmployees,
    getHrbpEmployeesList,
    getHrbpEmployeeDetailsById,
    getRejoinPendingCandidates,
    type WorkflowResponse,
    type Division,
    type SubDivision,
    type DivisionsResponse,
    type DivisionResponse,
    type EmployeeListItem,
    type EmployeeDetails,
    type EmployeesListResponse,
    type EmployeeDetailsResponse,
    type CandidateSummary
} from '@/api/hrbp';
import type { HrbpStatsCardParams } from '@/api/hrbp';
import { ReactNode } from 'react';

// Update HrbpEmployee type to include APPROVED status
export type HrbpEmployee = {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
    contactNumber?: string;
    designation: string;
    divisionCode: string;
    divisionName?: string;
    subDivision?: string;
    location?: string;
    employmentType?: string;
    employmentStatus?: string;
    status: 'ACTIVE' | 'INACTIVE' | 'PENDING' | 'APPROVED';
    profileImage?: string;
    joiningDate?: string;
    createdAt: string;
    updatedAt: string;
    [key: string]: any;
};

// Enhanced Onboarding Types with Local/Expat distinction
export type OnboardingCandidate = {
    divisionCode: string | undefined;
    subDivisionCode?: string | null;
    divisionName?:string | null;
    subDivisionName?:string | null ;
    employeeNo?: string | null;
    currentRole: string;
    candidateType: 'LOCAL' | 'EXPAT';
    currentStepOrder: ReactNode;
    candidateName: ReactNode;
    id: string;
    candidateId: string;
    fullName: string;
    email: string;
    contactNumber?: string;
    designation: string;
    division: string;
    subDivision?: string;
    location?: string;
    workLocation?: string;
    stage: string;
    status: string;
    // Separate status columns (HRBP Local / Expat onboarding)
    offerLetterStatus?: string | null;
    onboardingStatus?: string | null;
    startDate?: string;
    expectedJoiningDate?: string;
    daysUntilStart?: number;
    assignedHrbp?: string;
    backgroundCheckCompleted?: boolean;
    referenceCheckCompleted?: boolean;
    medicalCheckCompleted?: boolean;

    // Local-specific fields
    nic?: string;
    policeClearance?: boolean;
    localAddress?: string;

    // Expat-specific fields
    nationality?: string;
    passportNumber?: string;
    nicOrPassport?:string;
    visaStatus?: 'APPROVED' | 'PENDING' | 'REJECTED' | 'IN_PROGRESS' | string;
    visaExpiryDate?: string;
    mobilizationDate?: string;
    workPermitStatus?: string;
    homeCountry?: string;

    documents?: Array<{
        name: string;
        description?: string;
        status: string;
        documentType?: string;
        fileName?: string;
        uploadedAt?: string;
    }>;
    // Rejoin fields
    isRejoin?: boolean;
    isHrbpRequired?: boolean;
    previousSubdivisionCode?: string | null;
    createdAt: string;
    updatedAt: string;
    commencementDate?: string;
    divisionHeadApprovedAt?: string | null;
};

export type OnboardingWorkflow = {
    id: string;
    candidateId: string;
    items: Array<{
        id: string;
        action: string;
        status: string;
        performedBy: string;
        performedAt: string;
        comments?: string;
    }>;
};

// Offer Types (Existing - Keep unchanged)
export type OfferCandidate = {
    currentRole: ReactNode;
    id: string;
    candidateId: string;
    fullName: string;
    email: string;
    contactNumber?: string;
    designation: string;
    division: string;
    subDivision?: string;
    location?: string;
    currentStepOrder: number;
    stage: string;
    status: string;
    offerLetterStatus?: string;
    offerLetterSentDate?: string;
    offerLetterExpiryDate?: string;
    daysUntilExpiry?: number;
    expectedJoiningDate?: string;
    assignedHrbp?: string;
    salaryOffered?: number;
    remarks?: string;
    candidateType?: 'LOCAL' | 'EXPAT';
    candidateName?: ReactNode;
    createdAt: string;
    updatedAt: string;
};

// Offer Management Types (for currentStepOrder 5 & 6)
export type OfferManagementCandidate = {
    divisionCode: ReactNode;
    id: string;
    candidateId: string;
    fullName: string;
    email: string;
    contactNumber?: string;
    designation: string;
    division: string;
    subDivision?: string;
    location?: string;
    currentStepOrder: 5 | 6;
    stage: string;
    status: string;
    offerLetterStatus?: string;
    offerLetterSentDate?: string;
    offerLetterExpiryDate?: string;
    daysUntilExpiry?: number;
    expectedJoiningDate?: string;
    assignedHrbp?: string;
    salaryOffered?: number;
    remarks?: string;
    candidateType?: 'LOCAL' | 'EXPAT';
    candidateName?: ReactNode;
    offerStatus: 'SENT' | 'ACCEPTED';
    createdAt: string;
    updatedAt: string;
};

export type OfferManagementStats = {
    totalOffers: number;
    pendingOffers: number;
    acceptedOffers: number;
    expiringSoon: number;
    expired: number;
};

export type OfferWorkflow = {
    id: string;
    candidateId: string;
    items: Array<{
        id: string;
        action: string;
        status: string;
        performedBy: string;
        performedAt: string;
        comments?: string;
    }>;
};

// Contract Types
export type Contract = {
    employeeId: string;
    employeeName: string;
    contractType: string;
    endDate: string;
    status: string;
};

// Dashboard Stats Types
export type OnboardingStats = {
    totalLocal: number;
    totalExpat: number;
    activeLocal: number;
    activeExpat: number;
    urgentSLA: number;
    pendingVisa: number;
    offerAccepted: number;
};

// Re-export Division types
export type { Division, SubDivision };

// Re-export Employee List and Details types
export type { EmployeeListItem, EmployeeDetails, Document } from '@/api/hrbp';

interface HrbpStore {
    // Employee State
    employees: HrbpEmployee[];
    selectedEmployee: HrbpEmployee | null;
    employeeWorkflow: WorkflowResponse | null;

    // Onboarding State
    onboardingCandidates: OnboardingCandidate[];
    selectedOnboardingCandidate: OnboardingCandidate | null;
    onboardingWorkflow: OnboardingWorkflow | null;

    // Local Onboarding State
    localOnboardingCandidates: OnboardingCandidate[];
    selectedLocalCandidate: OnboardingCandidate | null;

    // Expat Onboarding State
    expatOnboardingCandidates: OnboardingCandidate[];
    selectedExpatCandidate: OnboardingCandidate | null;

    // Onboarding Stats
    onboardingStats: OnboardingStats;

    // Offer State (Existing)
    offerCandidates: OfferCandidate[];
    selectedOfferCandidate: OfferCandidate | null;
    offerWorkflow: OfferWorkflow | null;

    // Offer Management State
    offerManagementCandidates: OfferManagementCandidate[];
    selectedOfferManagementCandidate: OfferManagementCandidate | null;
    offerManagementStats: OfferManagementStats;
    offerManagementLoading: boolean;
    offerManagementError: string | null;

    // Contract State
    contracts: Contract[];
    selectedContract: Contract | null;
    loadingContracts: boolean;
    contractsError: string | null;

    // Division State
    divisions: Division[];
    selectedDivision: Division | null;
    loadingDivisions: boolean;
    divisionsError: string | null;

    // Dashboard State
    onboardingCount: number;
    contractEndingCount: number;
    pendingOffersCount: number;

    // UI State
    loading: boolean;
    error: string | null;
    onboardingCandidatesTotal: number;
    onboardingCandidatesPage: number;
    onboardingCandidatesLimit: number;
    onboardingCandidatesSummary: CandidateSummary | null;

    // New Employee List State
    employeeList: EmployeeListItem[];
    selectedEmployeeDetails: EmployeeDetails | null;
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

    // Employee Actions
    fetchEmployees: (status?: string) => Promise<void>;
    fetchEmployeeById: (id: string) => Promise<void>;
    fetchEmployeeWorkflow: (employeeId: string) => Promise<void>;

    // Onboarding Actions
    fetchOnboardingCandidates: (params?: HrbpStatsCardParams & {
        page?: number;
        limit?: number;
        search?: string;
        divisionCode?: string;
        subDivisionCode?: string;
        candidateType?: 'LOCAL' | 'EXPAT' | 'all';
        status?: string;
        commencementDate?: string;
        fromDate?: string;
        toDate?: string;
        createdFrom?: string;
        createdTo?: string;
        stepOrders?: number[];
        excludeStatus?: string;
        offerLetterStatus?: string;
        onboardingStatus?: string;
        summaryScope?: 'filtered' | 'unfiltered';
        stageKey?: string;
    }) => Promise<void>;

    
    fetchOnboardingCandidateById: (id: string) => Promise<void>;
    fetchOnboardingWorkflow: (candidateId: string) => Promise<void>;

    // Local Onboarding Actions
    fetchLocalOnboardingCandidates: () => Promise<void>;
    fetchLocalCandidateById: (id: string) => Promise<void>;

    // Expat Onboarding Actions
    fetchExpatOnboardingCandidates: () => Promise<void>;
    fetchExpatCandidateById: (id: string) => Promise<void>;

    // Common Candidate Actions
    getCandidateByType: (id: string, type: 'LOCAL' | 'EXPAT') => OnboardingCandidate | undefined;
    updateCandidateStats: () => void;

    // Offer Actions (Existing)
    fetchOfferCandidates: () => Promise<void>;
    fetchOfferCandidateById: (id: string) => Promise<void>;
    fetchOfferWorkflow: (candidateId: string) => Promise<void>;

    // Offer Management Actions
    fetchOfferManagementCandidates: () => Promise<void>;
    fetchOfferManagementCandidateById: (id: string) => Promise<void>;
    fetchOfferManagementWorkflow: (candidateId: string) => Promise<void>;
    clearOfferManagementError: () => void;
    clearSelectedOfferManagementCandidate: () => void;

    // Contract Actions
    fetchHrbpContracts: () => Promise<void>;
    fetchHrbpContractById: (employeeId: string) => Promise<void>;
    clearContractsError: () => void;

    // Division Actions
    fetchDivisions: () => Promise<void>;
    fetchDivisionById: (id: string) => Promise<void>;
    clearSelectedDivision: () => void;
    clearDivisionsError: () => void;

    // Dashboard Actions
    fetchDashboardCounts: () => Promise<void>;

    // New Employee List Actions
    fetchEmployeeList: (params?: HrbpStatsCardParams & {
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
    }) => Promise<void>;
    fetchEmployeeDetailsById: (id: string) => Promise<void>;
    clearSelectedEmployeeDetails: () => void;
    clearEmployeeListError: () => void;

    // Rejoin Approvals State
    rejoinPendingApprovals: any[];
    fetchRejoinPendingApprovals: () => Promise<void>;

    // Utility Actions
    clearError: () => void;
    clearSelectedEmployee: () => void;
    clearSelectedOnboardingCandidate: () => void;
    clearSelectedLocalCandidate: () => void;
    clearSelectedExpatCandidate: () => void;
    clearSelectedOfferCandidate: () => void;
    clearSelectedContract: () => void;
}

export const useHrbpStore = create<HrbpStore>((set, get) => ({
    // Initial state
    employees: [],
    selectedEmployee: null,
    employeeWorkflow: null,

    // Onboarding State
    onboardingCandidates: [],
    selectedOnboardingCandidate: null,
    onboardingWorkflow: null,
    rejoinPendingApprovals: [],

    // Local/Expat State
    localOnboardingCandidates: [],
    selectedLocalCandidate: null,
    expatOnboardingCandidates: [],
    selectedExpatCandidate: null,

    // Onboarding Stats
    onboardingStats: {
        totalLocal: 0,
        totalExpat: 0,
        activeLocal: 0,
        activeExpat: 0,
        urgentSLA: 0,
        pendingVisa: 0,
        offerAccepted: 0
    },

    // Existing Offer State
    offerCandidates: [],
    selectedOfferCandidate: null,
    offerWorkflow: null,

    // Offer Management State
    offerManagementCandidates: [],
    selectedOfferManagementCandidate: null,
    offerManagementStats: {
        totalOffers: 0,
        pendingOffers: 0,
        acceptedOffers: 0,
        expiringSoon: 0,
        expired: 0
    },
    offerManagementLoading: false,
    offerManagementError: null,

    // Contract State
    contracts: [],
    selectedContract: null,
    loadingContracts: false,
    contractsError: null,

    // Division State
    divisions: [],
    selectedDivision: null,
    loadingDivisions: false,
    divisionsError: null,

    // Dashboard State
    onboardingCount: 0,
    contractEndingCount: 0,
    pendingOffersCount: 0,
    loading: false,
    error: null,
    onboardingCandidatesTotal: 0,
    onboardingCandidatesPage: 1,
    onboardingCandidatesLimit: 10,
    onboardingCandidatesSummary: null,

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

    // Employee Actions
    fetchEmployees: async (status?: string) => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpEmployees(status as any);
            if (response?.success) {
                set({ employees: response.data || [] });
            } else {
                set({ employees: [] });
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch employees' });
        } finally {
            set({ loading: false });
        }
    },

    fetchEmployeeById: async (id: string) => {
        set({ loading: true, error: null });
        try {
            const employee = await getHrbpEmployeeById(id);
            set({ selectedEmployee: employee });
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch employee details' });
        } finally {
            set({ loading: false });
        }
    },

    fetchEmployeeWorkflow: async (employeeId: string) => {
        set({ loading: true, error: null });
        try {
            const response = await getEmployeeWorkflow(employeeId);
            if (response?.success) {
                set({ employeeWorkflow: response.data });
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch workflow' });
        } finally {
            set({ loading: false });
        }
    },

    // Helper to update candidate stats
    updateCandidateStats: () => {
        const state = get();
        const localCandidates = state.localOnboardingCandidates;
        const expatCandidates = state.expatOnboardingCandidates;
        const allCandidates = state.onboardingCandidates;

        const stats: OnboardingStats = {
            totalLocal: localCandidates.length,
            totalExpat: expatCandidates.length,
            activeLocal: localCandidates.filter(c => c.status === 'ACTIVE').length,
            activeExpat: expatCandidates.filter(c => c.status === 'ACTIVE').length,
            urgentSLA: allCandidates.filter(c =>
                c.daysUntilStart !== undefined && c.daysUntilStart <= 3
            ).length,
            pendingVisa: expatCandidates.filter(c =>
                c.visaStatus === 'PENDING' || c.visaStatus === 'IN_PROGRESS'
            ).length,
            offerAccepted: allCandidates.filter(c => c.stage === 'OFFER ACCEPTED').length
        };

        set({ onboardingStats: stats });
    },

    // Main Onboarding Action
    fetchOnboardingCandidates: async (params) => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpOnboardingCandidates(params);
            if (response?.success) {
                const data = response.data || [];
                const allCandidates = Array.isArray(data) ? data : (data.items || []);

                // Process all candidates
                const processedCandidates = allCandidates.map((c: any) => ({
                    ...c,
                    daysUntilStart: calculateDaysUntilStart(c.commencementDate || c.startDate),
                    candidateType: c.candidateType || determineCandidateType(c),
                    nationality: c.nationality,
                    visaStatus: c.visaStatus || determineVisaStatus(c),
                    passportNumber: c.passportNumber,
                    nic: c.nicOrPassport,
                    policeClearance: c.policeClearanceCertificate,
                    workLocation: c.workLocation || c.location
                }));

                // Split into Local and Expat
                const localCandidates = processedCandidates.filter(
                    (c: OnboardingCandidate) => c.candidateType === 'LOCAL'
                );

                const expatCandidates = processedCandidates.filter(
                    (c: OnboardingCandidate) => c.candidateType === 'EXPAT'
                );

                set({
                    onboardingCandidates: processedCandidates,
                    localOnboardingCandidates: localCandidates,
                    expatOnboardingCandidates: expatCandidates,
                    onboardingCandidatesTotal: Array.isArray(data) ? processedCandidates.length : (data.total ?? processedCandidates.length),
                    onboardingCandidatesPage: Array.isArray(data) ? 1 : (data.page ?? 1),
                    onboardingCandidatesLimit: Array.isArray(data) ? (processedCandidates.length || 10) : (data.limit ?? 10),
                    onboardingCandidatesSummary: Array.isArray(data) ? null : (data.summary ?? null),
                });

                // Update stats
                get().updateCandidateStats();

                // Update existing offer candidates
                const offerCandidates = processedCandidates.filter(
                    (c: any) => c.currentStepOrder === 5
                );
                set({ offerCandidates, pendingOffersCount: offerCandidates.length });

                // Update offer management candidates
                const offerManagementCandidates = processedCandidates
                    .filter((c: any) => c.currentStepOrder === 5 || c.currentStepOrder === 6)
                    .map((c: any) => ({
                        ...c,
                        offerStatus: c.currentStepOrder === 6 ? 'ACCEPTED' : 'SENT'
                    }));

                // Calculate offer management stats
                const totalOffers = offerManagementCandidates.length;
                const pendingOffers = offerManagementCandidates.filter((c: any) => c.currentStepOrder === 5).length;
                const acceptedOffers = offerManagementCandidates.filter((c: any) => c.currentStepOrder === 6).length;
                const expiringSoon = offerManagementCandidates.filter((c: any) =>
                    c.daysUntilExpiry !== undefined &&
                    c.daysUntilExpiry >= 0 &&
                    c.daysUntilExpiry <= 3
                ).length;
                const expired = offerManagementCandidates.filter((c: any) =>
                    c.daysUntilExpiry !== undefined && c.daysUntilExpiry < 0
                ).length;

                set({
                    offerManagementCandidates,
                    offerManagementStats: {
                        totalOffers,
                        pendingOffers,
                        acceptedOffers,
                        expiringSoon,
                        expired
                    }
                });
            } else {
                set({
                    onboardingCandidates: [],
                    localOnboardingCandidates: [],
                    expatOnboardingCandidates: [],
                    onboardingCandidatesTotal: 0,
                    onboardingCandidatesSummary: null,
                });
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch onboarding candidates' });
        } finally {
            set({ loading: false });
        }
    },

    fetchRejoinPendingApprovals: async () => {
        try {
            const response = await getRejoinPendingCandidates();
            set({ rejoinPendingApprovals: response?.data ?? [] });
        } catch {
            set({ rejoinPendingApprovals: [] });
        }
    },

    fetchOnboardingCandidateById: async (id: string) => {
        try {
            const response = await getHrbpEmployeeById(id);
            const candidate = response.data || response;

            // Determine candidate type
            const candidateType = candidate.candidateType || determineCandidateType(candidate);

            set({
                selectedOnboardingCandidate: {
                    ...candidate,
                    candidateType,
                    daysUntilStart: calculateDaysUntilStart(candidate.commencementDate || candidate.startDate)
                }
            });
        } catch (error) {
            console.error('Error fetching onboarding candidate:', error);
        }
    },

    // Local Onboarding Actions
    fetchLocalOnboardingCandidates: async () => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpOnboardingCandidates();
            if (response?.success) {
                const payload = response.data as any;
                const allCandidates = Array.isArray(payload) ? payload : (payload?.items || []);

                const localCandidates = allCandidates
                    .filter((c: any) =>
                        (c.candidateType === 'LOCAL' || determineCandidateType(c) === 'LOCAL') &&
                        c.status !== 'APPROVED'
                    )
                    .map((c: any) => ({
                        ...c,
                        daysUntilStart: calculateDaysUntilStart(c.commencementDate || c.startDate),
                        candidateType: 'LOCAL',
                        workLocation: c.workLocation || c.location,
                        nic: c.nicOrPassport,
                        policeClearance: c.policeClearanceCertificate
                    }));

                set({ localOnboardingCandidates: localCandidates });
                get().updateCandidateStats();
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch local candidates' });
        } finally {
            set({ loading: false });
        }
    },

    fetchLocalCandidateById: async (id: string) => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpEmployeeById(id);
            const candidate = response.data || response;

            // Verify it's a local candidate
            const candidateType = candidate.candidateType || determineCandidateType(candidate);

            if (candidateType === 'LOCAL') {
                set({
                    selectedLocalCandidate: {
                        ...candidate,
                        candidateType: 'LOCAL',
                        daysUntilStart: calculateDaysUntilStart(candidate.commencementDate || candidate.startDate),
                        workLocation: candidate.workLocation || candidate.location,
                        nic: candidate.nicOrPassport,
                        policeClearance: candidate.policeClearanceCertificate
                    }
                });
            } else {
                set({ error: 'Candidate is not a local employee' });
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch local candidate details' });
        } finally {
            set({ loading: false });
        }
    },

    // Expat Onboarding Actions
    fetchExpatOnboardingCandidates: async () => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpOnboardingCandidates();
            if (response?.success) {
                const payload = response.data as any;
                const allCandidates = Array.isArray(payload) ? payload : (payload?.items || []);

                const expatCandidates = allCandidates
                    .filter((c: any) =>
                        (c.candidateType === 'EXPAT' || determineCandidateType(c) === 'EXPAT') &&
                        c.status !== 'APPROVED'
                    )
                    .map((c: any) => ({
                        ...c,
                        daysUntilStart: calculateDaysUntilStart(c.commencementDate || c.startDate),
                        candidateType: 'EXPAT',
                        nationality: c.nationality,
                        visaStatus: c.visaStatus || determineVisaStatus(c),
                        passportNumber: c.passportNumber,
                        visaExpiryDate: c.visaExpiryDate,
                        mobilizationDate: c.mobilizationDate,
                        workPermitStatus: c.workPermitStatus,
                        homeCountry: c.homeCountry || c.nationality
                    }));

                set({ expatOnboardingCandidates: expatCandidates });
                get().updateCandidateStats();
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch expat candidates' });
        } finally {
            set({ loading: false });
        }
    },

    fetchExpatCandidateById: async (id: string) => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpEmployeeById(id);
            const candidate = response.data || response;

            // Verify it's an expat candidate
            const candidateType = candidate.candidateType || determineCandidateType(candidate);

            if (candidateType === 'EXPAT') {
                set({
                    selectedExpatCandidate: {
                        ...candidate,
                        candidateType: 'EXPAT',
                        daysUntilStart: calculateDaysUntilStart(candidate.commencementDate || candidate.startDate),
                        nationality: candidate.nationality,
                        visaStatus: candidate.visaStatus || determineVisaStatus(candidate),
                        passportNumber: candidate.passportNumber,
                        visaExpiryDate: candidate.visaExpiryDate,
                        mobilizationDate: candidate.mobilizationDate,
                        workPermitStatus: candidate.workPermitStatus,
                        homeCountry: candidate.homeCountry || candidate.nationality
                    }
                });
            } else {
                set({ error: 'Candidate is not an expat employee' });
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch expat candidate details' });
        } finally {
            set({ loading: false });
        }
    },

    // Get candidate by type
    getCandidateByType: (id: string, type: 'LOCAL' | 'EXPAT') => {
        const state = get();
        if (type === 'LOCAL') {
            return state.localOnboardingCandidates.find(c => c.id === id);
        } else {
            return state.expatOnboardingCandidates.find(c => c.id === id);
        }
    },

    fetchOnboardingWorkflow: async (id: string) => {
        try {
            const response = await getEmployeeWorkflow(id);
            set({ onboardingWorkflow: response.data || response });
        } catch (error) {
            console.error('Error fetching onboarding workflow:', error);
        }
    },

    // Existing Offer Actions
    fetchOfferCandidates: async () => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpOnboardingCandidates();
            if (response?.success) {
                const payload = response.data as any;
                const allCandidates = Array.isArray(payload) ? payload : (payload?.items || []);
                // Filter candidates where currentRole is "CANDIDATE"
                const offerCandidates = allCandidates.filter(
                    (c: any) => c.currentRole === "CANDIDATE"
                );
                set({
                    offerCandidates,
                    pendingOffersCount: offerCandidates.length
                });
            } else {
                set({ offerCandidates: [], pendingOffersCount: 0 });
            }
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch offer candidates' });
        } finally {
            set({ loading: false });
        }
    },

    fetchOfferCandidateById: async (id: string) => {
        set({ loading: true, error: null });
        try {
            const response = await getHrbpEmployeeById(id);
            const candidateData = response.data || response;

            let daysUntilExpiry = undefined;
            if (candidateData.offerLetterExpiryDate) {
                const expiryDate = new Date(candidateData.offerLetterExpiryDate);
                const today = new Date();
                const diffTime = expiryDate.getTime() - today.getTime();
                daysUntilExpiry = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            }

            set({
                selectedOfferCandidate: {
                    ...candidateData,
                    daysUntilExpiry
                }
            });
        } catch (error: any) {
            set({ error: error.message || 'Failed to fetch offer candidate details' });
        } finally {
            set({ loading: false });
        }
    },

    fetchOfferWorkflow: async (candidateId: string) => {
        try {
            const response = await getEmployeeWorkflow(candidateId);
            set({ offerWorkflow: response.data || response });
        } catch (error) {
            console.error('Error fetching offer workflow:', error);
        }
    },

    // Offer Management Actions
    fetchOfferManagementCandidates: async () => {
        set({ offerManagementLoading: true, offerManagementError: null });
        try {
            const response = await getHrbpOnboardingCandidates();
            if (response?.success) {
                const payload = response.data as any;
                const allCandidates = Array.isArray(payload) ? payload : (payload?.items || []);

                const offerManagementCandidates = allCandidates
                    .filter((c: any) => c.currentStepOrder === 5 || c.currentStepOrder === 6)
                    .map((c: any) => {
                        // Calculate days until expiry if expiry date exists
                        let daysUntilExpiry = undefined;
                        if (c.offerLetterExpiryDate) {
                            const expiryDate = new Date(c.offerLetterExpiryDate);
                            const today = new Date();
                            const diffTime = expiryDate.getTime() - today.getTime();
                            daysUntilExpiry = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                        }

                        return {
                            ...c,
                            daysUntilExpiry,
                            offerStatus: c.currentStepOrder === 6 ? 'ACCEPTED' : 'SENT'
                        };
                    });

                // Calculate statistics
                const totalOffers = offerManagementCandidates.length;
                const pendingOffers = offerManagementCandidates.filter((c: any) => c.currentStepOrder === 5).length;
                const acceptedOffers = offerManagementCandidates.filter((c: any) => c.currentStepOrder === 6).length;
                const expiringSoon = offerManagementCandidates.filter((c: any) =>
                    c.daysUntilExpiry !== undefined &&
                    c.daysUntilExpiry >= 0 &&
                    c.daysUntilExpiry <= 3
                ).length;
                const expired = offerManagementCandidates.filter((c: any) =>
                    c.daysUntilExpiry !== undefined && c.daysUntilExpiry < 0
                ).length;

                set({
                    offerManagementCandidates,
                    offerManagementStats: {
                        totalOffers,
                        pendingOffers,
                        acceptedOffers,
                        expiringSoon,
                        expired
                    }
                });
            } else {
                set({
                    offerManagementCandidates: [],
                    offerManagementStats: {
                        totalOffers: 0,
                        pendingOffers: 0,
                        acceptedOffers: 0,
                        expiringSoon: 0,
                        expired: 0
                    }
                });
            }
        } catch (error: any) {
            set({ offerManagementError: error.message || 'Failed to fetch offer management candidates' });
        } finally {
            set({ offerManagementLoading: false });
        }
    },

    fetchOfferManagementCandidateById: async (id: string) => {
        set({ offerManagementLoading: true, offerManagementError: null });
        try {
            const response = await getHrbpEmployeeById(id);
            const candidateData = response.data || response;

            let daysUntilExpiry = undefined;
            if (candidateData.offerLetterExpiryDate) {
                const expiryDate = new Date(candidateData.offerLetterExpiryDate);
                const today = new Date();
                const diffTime = expiryDate.getTime() - today.getTime();
                daysUntilExpiry = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            }

            if (candidateData.currentStepOrder === 5 || candidateData.currentStepOrder === 6) {
                set({
                    selectedOfferManagementCandidate: {
                        ...candidateData,
                        daysUntilExpiry,
                        offerStatus: candidateData.currentStepOrder === 6 ? 'ACCEPTED' : 'SENT'
                    }
                });
            } else {
                set({
                    offerManagementError: 'Candidate is not in offer stage',
                    selectedOfferManagementCandidate: null
                });
            }
        } catch (error: any) {
            set({ offerManagementError: error.message || 'Failed to fetch offer management candidate details' });
        } finally {
            set({ offerManagementLoading: false });
        }
    },

    fetchOfferManagementWorkflow: async (candidateId: string) => {
        try {
            const response = await getEmployeeWorkflow(candidateId);
            set({ offerWorkflow: response.data || response });
        } catch (error) {
            console.error('Error fetching offer management workflow:', error);
        }
    },

    clearOfferManagementError: () => {
        set({ offerManagementError: null });
    },

    clearSelectedOfferManagementCandidate: () => {
        set({ selectedOfferManagementCandidate: null });
    },

    // Contract Actions
    fetchHrbpContracts: async () => {
        set({ loadingContracts: true, contractsError: null });
        try {
            const response = await getHrbpContractEnding();
            if (response?.success && response?.data) {
                const payload = response.data as any;
                const items = Array.isArray(payload) ? payload : (payload.items || []);
                set({
                    contracts: items,
                    loadingContracts: false,
                    contractEndingCount: Array.isArray(payload) ? payload.length : (payload.total || items.length)
                });
            } else {
                set({
                    contracts: [],
                    loadingContracts: false,
                    contractsError: 'Invalid response format'
                });
            }
        } catch (error: any) {
            set({
                contractsError: error.message || 'Failed to fetch contracts',
                loadingContracts: false
            });
        }
    },

    fetchHrbpContractById: async (employeeId: string) => {
        set({ loadingContracts: true, contractsError: null });
        try {
            const state = get();
            const existingContract = state.contracts.find(
                (c: Contract) => c.employeeId === employeeId
            );

            if (existingContract) {
                set({
                    selectedContract: existingContract,
                    loadingContracts: false
                });
                return;
            }

            const response = await getHrbpContractById(employeeId);
            if (response?.success && response?.data) {
                set({
                    selectedContract: response.data,
                    loadingContracts: false
                });
            } else {
                set({
                    selectedContract: null,
                    loadingContracts: false,
                    contractsError: 'Contract not found'
                });
            }
        } catch (error: any) {
            set({
                contractsError: error.message || 'Failed to fetch contract details',
                loadingContracts: false
            });
        }
    },

    clearContractsError: () => {
        set({ contractsError: null });
    },

    // Division Actions
    fetchDivisions: async () => {
        set({ loadingDivisions: true, divisionsError: null });
        try {
            const response = await getDivisions();
            if (response?.success && response?.data) {
                set({ 
                    divisions: response.data,
                    loadingDivisions: false 
                });
            } else {
                set({ 
                    divisions: [],
                    loadingDivisions: false,
                    divisionsError: 'Invalid response format'
                });
            }
        } catch (error: any) {
            set({ 
                divisionsError: error.message || 'Failed to fetch divisions',
                loadingDivisions: false
            });
        }
    },

    fetchDivisionById: async (id: string) => {
        set({ loadingDivisions: true, divisionsError: null });
        try {
            // Clear any existing selected division first
            set({ selectedDivision: null });
            
            const response = await getDivisionById(id);
            if (response?.success && response?.data) {
                set({ 
                    selectedDivision: response.data,
                    loadingDivisions: false 
                });
            } else {
                set({ 
                    selectedDivision: null,
                    loadingDivisions: false,
                    divisionsError: 'Division not found'
                });
            }
        } catch (error: any) {
            set({ 
                divisionsError: error.message || 'Failed to fetch division details',
                loadingDivisions: false
            });
        }
    },

    clearSelectedDivision: () => set({ selectedDivision: null }),
    clearDivisionsError: () => set({ divisionsError: null }),

    // Dashboard Actions
    fetchDashboardCounts: async () => {
        try {
            const onboardingRes = await getHrbpOnboardingCandidates();
            const onboardingPayload = onboardingRes?.data as any;
            const allCandidates = Array.isArray(onboardingPayload) 
                ? onboardingPayload 
                : (onboardingPayload?.items || []);

            const onboardingCount = allCandidates.length || 0;
            const pendingOffersCount = allCandidates.filter(
                (c: any) => c.currentStepOrder === 5
            ).length;

            const contractRes = await getHrbpContractEnding();
            const contractPayload = contractRes?.data as any;
            const contractEndingCount = Array.isArray(contractPayload)
                ? contractPayload.length
                : (contractPayload?.total || 0);

            // Calculate candidate type counts
            const localCount = allCandidates.filter(
                (c: any) => (c.candidateType || determineCandidateType(c)) === 'LOCAL'
            ).length;

            const expatCount = allCandidates.filter(
                (c: any) => (c.candidateType || determineCandidateType(c)) === 'EXPAT'
            ).length;

            set({
                onboardingCount,
                contractEndingCount,
                pendingOffersCount,
                onboardingStats: {
                    ...get().onboardingStats,
                    totalLocal: localCount,
                    totalExpat: expatCount
                }
            });
        } catch (error) {
            console.error('Error fetching dashboard counts:', error);
        }
    },

    // New Employee List Actions
    fetchEmployeeList: async (params) => {
        set({ loadingEmployeeList: true, employeeListError: null });
        try {
            const response = await getHrbpEmployeesList(params);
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
            
            const response = await getHrbpEmployeeDetailsById(id);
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

    // Utility Actions
    clearError: () => set({ error: null }),
    clearSelectedEmployee: () => set({ selectedEmployee: null, employeeWorkflow: null }),
    clearSelectedOnboardingCandidate: () => set({ selectedOnboardingCandidate: null, onboardingWorkflow: null }),
    clearSelectedLocalCandidate: () => set({ selectedLocalCandidate: null }),
    clearSelectedExpatCandidate: () => set({ selectedExpatCandidate: null }),
    clearSelectedOfferCandidate: () => set({ selectedOfferCandidate: null, offerWorkflow: null }),
    clearSelectedContract: () => set({ selectedContract: null }),
}));

// Helper Functions
function calculateDaysUntilStart(startDate?: string): number | undefined {
    if (!startDate) return undefined;

    try {
        const start = new Date(startDate);
        const today = new Date();
        const diffTime = start.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return diffDays;
    } catch {
        return undefined;
    }
}

function determineCandidateType(candidate: any): 'LOCAL' | 'EXPAT' {
    // Logic to determine if candidate is Local or Expat
    // This can be based on nationality, visa requirements, etc.
    if (candidate.nationality && candidate.nationality !== 'Sri Lankan') {
        return 'EXPAT';
    }
    if (candidate.visaStatus || candidate.passportNumber) {
        return 'EXPAT';
    }
    return 'LOCAL';
}

function determineVisaStatus(candidate: any): string {
    if (candidate.visaStatus) return candidate.visaStatus;
    if (candidate.visaExpiryDate) {
        const expiryDate = new Date(candidate.visaExpiryDate);
        const today = new Date();
        if (expiryDate < today) return 'EXPIRED';
        const daysUntilExpiry = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (daysUntilExpiry <= 30) return 'EXPIRING_SOON';
        return 'VALID';
    }
    return 'PENDING';
}

// Existing filter utilities (Keep unchanged)
export const hrbpFilters = {
    getUniqueDivisions: (employees: HrbpEmployee[]) => {
        return [...new Set(employees.map(e => e.divisionCode).filter(Boolean))];
    },
    getUniqueEmploymentTypes: (employees: HrbpEmployee[]) => {
        return [...new Set(employees.map(e => e.employmentType).filter(Boolean))];
    },
    getUniqueEmploymentStatuses: (employees: HrbpEmployee[]) => {
        return [...new Set(employees.map(e => e.employmentStatus).filter(Boolean))];
    },
    applyAllFilters: (
        employees: HrbpEmployee[],
        filters: {
            status?: string;
            search?: string;
            division?: string;
            employmentType?: string;
            employmentStatus?: string;
        }
    ) => {
        let filtered = [...employees];
        if (filters.status && filters.status !== 'all') {
            filtered = filtered.filter(e => e.status === filters.status);
        }
        if (filters.division && filters.division !== 'all') {
            filtered = filtered.filter(e => e.divisionCode === filters.division);
        }
        if (filters.employmentType && filters.employmentType !== 'all') {
            filtered = filtered.filter(e => e.employmentType === filters.employmentType);
        }
        if (filters.employmentStatus && filters.employmentStatus !== 'all') {
            filtered = filtered.filter(e => e.employmentStatus === filters.employmentStatus);
        }
        if (filters.search) {
            const searchLower = filters.search.toLowerCase();
            filtered = filtered.filter(e =>
                e.fullName?.toLowerCase().includes(searchLower) ||
                e.employeeId?.toLowerCase().includes(searchLower) ||
                e.email?.toLowerCase().includes(searchLower) ||
                e.contactNumber?.toLowerCase().includes(searchLower)
            );
        }
        return filtered;
    },
};

// Enhanced Offer filter utilities with Local/Expat support
export const offerFilters = {
    getUniqueDivisions: (offers: OfferCandidate[]) => {
        return [...new Set(offers.map(o => o.division).filter(Boolean))];
    },
    getUniqueOfferStatuses: (offers: OfferCandidate[]) => {
        return [...new Set(offers.map(o => o.offerLetterStatus || o.status).filter(Boolean))];
    },
    getUniqueCandidateTypes: (offers: OfferCandidate[]) => {
        return [...new Set(offers.map(o => o.candidateType).filter(Boolean))];
    },
    applyAllFilters: (
        offers: OfferCandidate[],
        filters: {
            search?: string;
            division?: string;
            offerStatus?: string;
            expiryStatus?: string;
            candidateType?: string;
        }
    ) => {
        let filtered = [...offers];
        if (filters.division && filters.division !== 'all') {
            filtered = filtered.filter(o => o.division === filters.division);
        }
        if (filters.offerStatus && filters.offerStatus !== 'all') {
            const status = filters.offerStatus;
            filtered = filtered.filter(o =>
                (o.offerLetterStatus || o.status) === status
            );
        }
        if (filters.candidateType && filters.candidateType !== 'all') {
            filtered = filtered.filter(o => o.candidateType === filters.candidateType);
        }
        if (filters.expiryStatus && filters.expiryStatus !== 'all') {
            switch (filters.expiryStatus) {
                case 'expired':
                    filtered = filtered.filter(o =>
                        o.daysUntilExpiry !== undefined && o.daysUntilExpiry < 0
                    );
                    break;
                case 'expiring-soon':
                    filtered = filtered.filter(o =>
                        o.daysUntilExpiry !== undefined &&
                        o.daysUntilExpiry >= 0 &&
                        o.daysUntilExpiry <= 3
                    );
                    break;
                case 'valid':
                    filtered = filtered.filter(o =>
                        o.daysUntilExpiry !== undefined && o.daysUntilExpiry > 3
                    );
                    break;
            }
        }
        if (filters.search) {
            const searchLower = filters.search.toLowerCase();
            filtered = filtered.filter(o =>
                o.fullName?.toLowerCase().includes(searchLower) ||
                o.candidateId?.toLowerCase().includes(searchLower) ||
                o.email?.toLowerCase().includes(searchLower) ||
                o.designation?.toLowerCase().includes(searchLower)
            );
        }
        return filtered;
    },
};

// Enhanced Offer Management filter utilities with Local/Expat support
export const offerManagementFilters = {
    getUniqueDivisions: (offers: OfferManagementCandidate[]) => {
        return [...new Set(offers.map(o => o.division).filter(Boolean))];
    },

    getUniqueOfferStatuses: (offers: OfferManagementCandidate[]) => {
        return [...new Set(offers.map(o => o.offerStatus).filter(Boolean))];
    },

    getUniqueCandidateTypes: (offers: OfferManagementCandidate[]) => {
        return [...new Set(offers.map(o => o.candidateType).filter(Boolean))];
    },

    applyAllFilters: (
        offers: OfferManagementCandidate[],
        filters: {
            search?: string;
            division?: string;
            offerStatus?: string;
            expiryStatus?: string;
            candidateType?: string;
        }
    ) => {
        let filtered = [...offers];

        if (filters.division && filters.division !== 'all') {
            filtered = filtered.filter(o => o.division === filters.division);
        }

        if (filters.offerStatus && filters.offerStatus !== 'all') {
            filtered = filtered.filter(o => o.offerStatus === filters.offerStatus);
        }

        if (filters.candidateType && filters.candidateType !== 'all') {
            filtered = filtered.filter(o => o.candidateType === filters.candidateType);
        }

        if (filters.expiryStatus && filters.expiryStatus !== 'all') {
            switch (filters.expiryStatus) {
                case 'expired':
                    filtered = filtered.filter(o =>
                        o.daysUntilExpiry !== undefined && o.daysUntilExpiry < 0
                    );
                    break;
                case 'expiring-soon':
                    filtered = filtered.filter(o =>
                        o.daysUntilExpiry !== undefined &&
                        o.daysUntilExpiry >= 0 &&
                        o.daysUntilExpiry <= 3
                    );
                    break;
                case 'valid':
                    filtered = filtered.filter(o =>
                        o.daysUntilExpiry !== undefined && o.daysUntilExpiry > 3
                    );
                    break;
            }
        }

        if (filters.search) {
            const searchLower = filters.search.toLowerCase();
            filtered = filtered.filter(o =>
                o.fullName?.toLowerCase().includes(searchLower) ||
                o.candidateId?.toLowerCase().includes(searchLower) ||
                o.email?.toLowerCase().includes(searchLower) ||
                o.designation?.toLowerCase().includes(searchLower)
            );
        }

        return filtered;
    },

    getOfferStatusColor: (status: string) => {
        switch (status) {
            case 'ACCEPTED':
                return 'bg-green-100 text-green-800 border-green-200';
            case 'SENT':
                return 'bg-blue-100 text-blue-800 border-blue-200';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-200';
        }
    },

    getExpiryColor: (daysUntilExpiry?: number) => {
        if (!daysUntilExpiry) return 'bg-gray-100 text-gray-800 border-gray-200';
        if (daysUntilExpiry < 0) {
            return 'bg-red-100 text-red-800 border-red-200';
        } else if (daysUntilExpiry <= 3) {
            return 'bg-amber-100 text-amber-800 border-amber-200';
        } else if (daysUntilExpiry <= 7) {
            return 'bg-blue-100 text-blue-800 border-blue-200';
        } else {
            return 'bg-green-100 text-green-800 border-green-200';
        }
    },

    getExpiryText: (daysUntilExpiry?: number) => {
        if (daysUntilExpiry === undefined) return 'No expiry';
        if (daysUntilExpiry < 0) {
            return `Expired ${Math.abs(daysUntilExpiry)} days ago`;
        }
        return `${daysUntilExpiry} days left`;
    },

    getStatusIcon: (status: string) => {
        switch (status) {
            case 'ACCEPTED':
                return 'CheckCircle2';
            case 'SENT':
                return 'Send';
            default:
                return 'Clock';
        }
    },

    getCandidateTypeColor: (type?: 'LOCAL' | 'EXPAT') => {
        switch (type) {
            case 'LOCAL':
                return 'bg-green-100 text-green-800 border-green-200';
            case 'EXPAT':
                return 'bg-indigo-100 text-indigo-800 border-indigo-200';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-200';
        }
    }
};

// Enhanced Onboarding filter utilities for Local/Expat
export const onboardingFilters = {
    getUniqueDivisions: (candidates: OnboardingCandidate[]) => {
        return [...new Set(candidates.map(c => c.division).filter(Boolean))];
    },

    getUniqueStages: (candidates: OnboardingCandidate[]) => {
        return [...new Set(candidates.map(c => c.stage).filter(Boolean))];
    },

    getUniqueStatuses: (candidates: OnboardingCandidate[]) => {
        return [...new Set(candidates.map(c => c.status).filter(Boolean))];
    },

    getUniqueLocations: (candidates: OnboardingCandidate[]) => {
        return [...new Set(candidates.map(c => c.workLocation || c.location).filter(Boolean))];
    },

    getUniqueNationalities: (candidates: OnboardingCandidate[]) => {
        return [...new Set(candidates.map(c => c.nationality).filter(Boolean))];
    },

    getUniqueVisaStatuses: (candidates: OnboardingCandidate[]) => {
        return [...new Set(candidates.map(c => c.visaStatus).filter(Boolean))];
    },

    applyLocalFilters: (
        candidates: OnboardingCandidate[],
        filters: {
            search?: string;
            division?: string;
            stage?: string;
            status?: string;
            location?: string;
            slaStatus?: string;
        }
    ) => {
        let filtered = candidates.filter(c => c.candidateType === 'LOCAL');

        if (filters.division && filters.division !== 'all') {
            filtered = filtered.filter(c => c.division === filters.division);
        }

        if (filters.stage && filters.stage !== 'all') {
            filtered = filtered.filter(c => c.stage === filters.stage);
        }

        if (filters.status && filters.status !== 'all') {
            filtered = filtered.filter(c => c.status === filters.status);
        }

        if (filters.location && filters.location !== 'all') {
            filtered = filtered.filter(c =>
                (c.workLocation || c.location) === filters.location
            );
        }

        if (filters.slaStatus && filters.slaStatus !== 'all') {
            switch (filters.slaStatus) {
                case 'urgent':
                    filtered = filtered.filter(c =>
                        c.daysUntilStart !== undefined && c.daysUntilStart <= 3
                    );
                    break;
                case 'within':
                    filtered = filtered.filter(c =>
                        c.daysUntilStart !== undefined && c.daysUntilStart > 0
                    );
                    break;
                case 'exceeded':
                    filtered = filtered.filter(c =>
                        c.daysUntilStart !== undefined && c.daysUntilStart <= 0
                    );
                    break;
            }
        }

        if (filters.search) {
            const searchLower = filters.search.toLowerCase();
            filtered = filtered.filter(c =>
                c.fullName?.toLowerCase().includes(searchLower) ||
                c.candidateId?.toLowerCase().includes(searchLower) ||
                c.email?.toLowerCase().includes(searchLower) ||
                c.designation?.toLowerCase().includes(searchLower)
            );
        }

        return filtered;
    },

    applyExpatFilters: (
        candidates: OnboardingCandidate[],
        filters: {
            search?: string;
            division?: string;
            stage?: string;
            status?: string;
            nationality?: string;
            visaStatus?: string;
            slaStatus?: string;
        }
    ) => {
        let filtered = candidates.filter(c => c.candidateType === 'EXPAT');

        if (filters.division && filters.division !== 'all') {
            filtered = filtered.filter(c => c.division === filters.division);
        }

        if (filters.stage && filters.stage !== 'all') {
            filtered = filtered.filter(c => c.stage === filters.stage);
        }

        if (filters.status && filters.status !== 'all') {
            filtered = filtered.filter(c => c.status === filters.status);
        }

        if (filters.nationality && filters.nationality !== 'all') {
            filtered = filtered.filter(c => c.nationality === filters.nationality);
        }

        if (filters.visaStatus && filters.visaStatus !== 'all') {
            filtered = filtered.filter(c => c.visaStatus === filters.visaStatus);
        }

        if (filters.slaStatus && filters.slaStatus !== 'all') {
            switch (filters.slaStatus) {
                case 'urgent':
                    filtered = filtered.filter(c =>
                        c.daysUntilStart !== undefined && c.daysUntilStart <= 3
                    );
                    break;
                case 'within':
                    filtered = filtered.filter(c =>
                        c.daysUntilStart !== undefined && c.daysUntilStart > 0
                    );
                    break;
                case 'exceeded':
                    filtered = filtered.filter(c =>
                        c.daysUntilStart !== undefined && c.daysUntilStart <= 0
                    );
                    break;
            }
        }

        if (filters.search) {
            const searchLower = filters.search.toLowerCase();
            filtered = filtered.filter(c =>
                c.fullName?.toLowerCase().includes(searchLower) ||
                c.candidateId?.toLowerCase().includes(searchLower) ||
                c.email?.toLowerCase().includes(searchLower) ||
                c.designation?.toLowerCase().includes(searchLower) ||
                c.nationality?.toLowerCase().includes(searchLower)
            );
        }

        return filtered;
    },

    getStageColor: (stage: string) => {
        switch (stage?.toUpperCase()) {
            case 'OFFER ACCEPTED':
                return 'bg-green-100 text-green-800 border-green-200';
            case 'DOCUMENT SUBMISSION':
                return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'BACKGROUND CHECK':
                return 'bg-purple-100 text-purple-800 border-purple-200';
            case 'INTERVIEW SCHEDULED':
                return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'VISA PROCESSING':
                return 'bg-indigo-100 text-indigo-800 border-indigo-200';
            case 'MOBILIZATION':
                return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'ONBOARDING COMPLETED':
                return 'bg-emerald-100 text-emerald-800 border-emerald-200';
            case 'ON HOLD':
                return 'bg-gray-100 text-gray-800 border-gray-200';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-200';
        }
    },

    getStatusColor: (status: string) => {
        switch (status?.toUpperCase()) {
            case 'ACTIVE':
                return 'bg-green-100 text-green-800 border-green-200';
            case 'INACTIVE':
                return 'bg-red-100 text-red-800 border-red-200';
            case 'PENDING':
                return 'bg-amber-100 text-amber-800 border-amber-200';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-200';
        }
    },

    getSLAColor: (daysUntilStart?: number) => {
        if (!daysUntilStart) return 'bg-gray-100 text-gray-800 border-gray-200';
        if (daysUntilStart <= 0) {
            return 'bg-red-100 text-red-800 border-red-200';
        } else if (daysUntilStart <= 3) {
            return 'bg-amber-100 text-amber-800 border-amber-200';
        } else if (daysUntilStart <= 7) {
            return 'bg-blue-100 text-blue-800 border-blue-200';
        } else {
            return 'bg-green-100 text-green-800 border-green-200';
        }
    },

    getVisaStatusColor: (visaStatus?: string) => {
        switch (visaStatus?.toUpperCase()) {
            case 'APPROVED':
                return 'bg-green-100 text-green-800 border-green-200';
            case 'PENDING':
                return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'REJECTED':
                return 'bg-red-100 text-red-800 border-red-200';
            case 'IN_PROGRESS':
                return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'EXPIRED':
                return 'bg-red-100 text-red-800 border-red-200';
            case 'EXPIRING_SOON':
                return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'VALID':
                return 'bg-green-100 text-green-800 border-green-200';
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
    }
};

// Contract filter utilities (Keep unchanged)
export const contractFilters = {
    getUniqueContractTypes: (contracts: Contract[]) => {
        return [...new Set(contracts.map(c => c.contractType).filter(Boolean))];
    },
    getUniqueStatuses: (contracts: Contract[]) => {
        return [...new Set(contracts.map(c => c.status).filter(Boolean))];
    },
    applyAllFilters: (
        contracts: Contract[],
        filters: {
            search?: string;
            contractType?: string;
            status?: string;
        }
    ) => {
        let filtered = [...contracts];
        if (filters.contractType && filters.contractType !== 'all') {
            filtered = filtered.filter(c => c.contractType === filters.contractType);
        }
        if (filters.status && filters.status !== 'all') {
            filtered = filtered.filter(c => c.status === filters.status);
        }
        if (filters.search) {
            const searchLower = filters.search.toLowerCase();
            filtered = filtered.filter(c =>
                c.employeeName?.toLowerCase().includes(searchLower) ||
                c.employeeId?.toLowerCase().includes(searchLower)
            );
        }
        return filtered;
    },
    getContractStatusWithDays: (endDate: string) => {
        if (!endDate) {
            return { status: 'Active', daysLeft: null, color: 'bg-green-100 text-green-800 border-green-200' };
        }
        const today = new Date();
        const end = new Date(endDate);
        const diffTime = end.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays < 0) {
            return {
                status: 'Expired',
                daysLeft: diffDays,
                color: 'bg-red-100 text-red-800 border-red-200'
            };
        } else if (diffDays <= 30) {
            return {
                status: 'Expiring Soon',
                daysLeft: diffDays,
                color: 'bg-amber-100 text-amber-800 border-amber-200'
            };
        } else if (diffDays <= 60) {
            return {
                status: 'Expiring',
                daysLeft: diffDays,
                color: 'bg-blue-100 text-blue-800 border-blue-200'
            };
        } else {
            return {
                status: 'Active',
                daysLeft: diffDays,
                color: 'bg-green-100 text-green-800 border-green-200'
            };
        }
    },
    formatDate: (dateString: string) => {
        if (!dateString) return '–';
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });
        } catch {
            return 'Invalid Date';
        }
    }
};