import { create } from 'zustand';

// Types
export type CandidateStatus =
  | "PENDING"
  | "APPROVED"
  | "RETURNED"
  | "CORRECTION_REQUESTED";

export type Employee = {
  id: string;
  employeeId: string;
  employeeNo: string;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  employmentType: string;
  nationality: string;
  isExpat: boolean;
  commencementDate: string;
  createdAt: string;
  updatedAt: string;
  currentStep: string | null;
  status: CandidateStatus; // Use CandidateStatus type
  profilePhotoUrl?: string | null;
};

// Helper: API may return designation/positionAppliedFor/divisionCode as object { id, title, ... }
const toDisplayStr = (val: unknown): string => {
  if (val == null || val === '') return '';
  if (typeof val === 'object') {
    const o = val as Record<string, unknown>;
    if (o.title != null) return String(o.title);
    if (o.name != null) return String(o.name);
    return '';
  }
  return String(val);
};

// Store interface
interface EmployeeOnboardingStore {
  // Data state - separate arrays for different statuses for better organization
  allEmployees: Employee[]; // All employees fetched without filter
  pendingEmployees: Employee[]; // Just PENDING status
  approvedEmployees: Employee[]; // Just APPROVED status
  returnedEmployees: Employee[]; // Just RETURNED status
  correctionEmployees: Employee[]; // Incoming correction requests
  
  // Current employee for details view
  currentEmployee: Employee | null;
  
  // Loading and error states
  loading: boolean;
  error: string;
  
  // Actions
  fetchAllEmployees: () => Promise<void>; // Fetch all without filter
  fetchEmployeesByStatus: (status: CandidateStatus) => Promise<void>; // Fetch by specific status
  fetchEmployeeById: (id: string) => Promise<void>; // Get single employee details
  approveEmployee: (id: string, comment?: string) => Promise<boolean>; // Approve action
  returnEmployee: (id: string, comment?: string) => Promise<boolean>; // Return action
  clearError: () => void;
  clearCurrentEmployee: () => void;
}

// Create store
export const useEmployeeOnboardingStore = create<EmployeeOnboardingStore>((set, get) => ({
  // Initial state
  allEmployees: [],
  pendingEmployees: [],
  approvedEmployees: [],
  returnedEmployees: [],
  correctionEmployees: [],
  currentEmployee: null,
  loading: false,
  error: '',

  // Fetch ALL employees (no status filter)
  fetchAllEmployees: async () => {
    try {
      set({ loading: true, error: '' });
      
      const { getAllCandidateByDivision } = await import('@/api/onboarding-division');
      
      // Call without status parameter to get ALL
      const res = await getAllCandidateByDivision();
      
      if (res?.success) {
        const employees: Employee[] = (res.data || []).map((item: any) => ({
          id: item.id || '',
          employeeId: item.employeeId || '',
          employeeNo: item.employeeNo || '',
          fullName: item.fullName || '',
          nameWithInitials: item.nameWithInitials || '',
          email: item.email || '',
          contactNumber: item.contactNumber || '',
          positionAppliedFor: toDisplayStr(item.positionAppliedFor),
          designation: toDisplayStr(item.designation),
          divisionCode: toDisplayStr(item.divisionCode),
          subdivisionCode: item.subdivisionCode || '',
          employmentType: item.employmentType || '',
          nationality: item.nationality || '',
          isExpat: item.isExpat || false,
          commencementDate: item.commencementDate || '',
          createdAt: item.createdAt || '',
          updatedAt: item.updatedAt || '',
          currentStep: item.currentStep || null,
          status: item.status || 'PENDING',
          profilePhotoUrl: item.profilePhotoUrl ?? null,
        }));
        
        // Separate by status
        const pending = employees.filter(emp => emp.status === 'PENDING');
        const approved = employees.filter(emp => emp.status === 'APPROVED');
        const returned = employees.filter(emp => emp.status === 'RETURNED');
        
        set({ 
          allEmployees: employees,
          pendingEmployees: pending,
          approvedEmployees: approved,
          returnedEmployees: returned,
          error: '' 
        });
      } else {
        set({ 
          allEmployees: [],
          pendingEmployees: [],
          approvedEmployees: [],
          returnedEmployees: [],
          error: 'Failed to fetch employees' 
        });
      }
    } catch (err: any) {
      console.error('Error fetching employees:', err);
      set({ 
        allEmployees: [],
        pendingEmployees: [],
        approvedEmployees: [],
        returnedEmployees: [],
        error: err?.message || 'Something went wrong' 
      });
    } finally {
      set({ loading: false });
    }
  },

  // Fetch employees by specific status
  fetchEmployeesByStatus: async (status: CandidateStatus) => {
    try {
      set({ loading: true, error: '' });
      
      const { getAllCandidateByDivision } = await import('@/api/onboarding-division');
      
      // Call with status parameter
      const res = await getAllCandidateByDivision(status);
      
      if (res?.success) {
        const employees: Employee[] = (res.data || []).map((item: any) => ({
          id: item.id || '',
          employeeId: item.employeeId || '',
          employeeNo: item.employeeNo || '',
          fullName: item.fullName || '',
          nameWithInitials: item.nameWithInitials || '',
          email: item.email || '',
          contactNumber: item.contactNumber || '',
          positionAppliedFor: toDisplayStr(item.positionAppliedFor),
          designation: toDisplayStr(item.designation),
          divisionCode: toDisplayStr(item.divisionCode),
          subdivisionCode: item.subdivisionCode || '',
          employmentType: item.employmentType || '',
          nationality: item.nationality || '',
          isExpat: item.isExpat || false,
          commencementDate: item.commencementDate || '',
          createdAt: item.createdAt || '',
          updatedAt: item.updatedAt || '',
          currentStep: item.currentStep || null,
          status: item.status || status, // Use provided status as default
          profilePhotoUrl: item.profilePhotoUrl ?? null,
        }));
        
        // Update specific status array
        switch (status) {
          case 'PENDING':
            set({ pendingEmployees: employees, error: '' });
            break;
          case 'APPROVED':
            set({ approvedEmployees: employees, error: '' });
            break;
          case 'RETURNED':
            set({ returnedEmployees: employees, error: '' });
            break;
          case 'CORRECTION_REQUESTED':
            set({ correctionEmployees: employees, error: '' });
            break;
        }
        
        // Also update allEmployees if we have it
        const store = get();
        if (store.allEmployees.length > 0) {
          // Merge with existing allEmployees, update duplicates
          const updatedAllEmployees = [...store.allEmployees];
          employees.forEach(newEmp => {
            const index = updatedAllEmployees.findIndex(emp => emp.id === newEmp.id);
            if (index >= 0) {
              updatedAllEmployees[index] = newEmp;
            } else {
              updatedAllEmployees.push(newEmp);
            }
          });
          set({ allEmployees: updatedAllEmployees });
        }
      } else {
        set({ error: `Failed to fetch ${status.toLowerCase()} employees` });
      }
    } catch (err: any) {
      console.error(`Error fetching ${status} employees:`, err);
      set({ error: err?.message || `Something went wrong fetching ${status.toLowerCase()} employees` });
    } finally {
      set({ loading: false });
    }
  },

  // Fetch single employee by ID
  fetchEmployeeById: async (id: string) => {
    try {
      set({ loading: true, error: '' });
      
      // Since you don't have a direct get-by-id API, we'll fetch all and filter
      const { getAllCandidateByDivision } = await import('@/api/onboarding-division');
      
      // First try to find in existing store
      const store = get();
      const existingEmployee = store.allEmployees.find(emp => emp.id === id);
      
      if (existingEmployee) {
        set({ currentEmployee: existingEmployee, error: '' });
        set({ loading: false });
        return;
      }
      
      // If not found, fetch all and search
      const res = await getAllCandidateByDivision();
      
      if (res?.success) {
        const employees: Employee[] = (res.data || []).map((item: any) => ({
          id: item.id || '',
          employeeId: item.employeeId || '',
          employeeNo: item.employeeNo || '',
          fullName: item.fullName || '',
          nameWithInitials: item.nameWithInitials || '',
          email: item.email || '',
          contactNumber: item.contactNumber || '',
          positionAppliedFor: toDisplayStr(item.positionAppliedFor),
          designation: toDisplayStr(item.designation),
          divisionCode: toDisplayStr(item.divisionCode),
          subdivisionCode: item.subdivisionCode || '',
          employmentType: item.employmentType || '',
          nationality: item.nationality || '',
          isExpat: item.isExpat || false,
          commencementDate: item.commencementDate || '',
          createdAt: item.createdAt || '',
          updatedAt: item.updatedAt || '',
          currentStep: item.currentStep || null,
          status: item.status || 'PENDING',
          profilePhotoUrl: item.profilePhotoUrl ?? null,
        }));
        
        const employee = employees.find(emp => emp.id === id);
        
        if (employee) {
          set({ currentEmployee: employee, error: '' });
        } else {
          set({ error: 'Employee not found', currentEmployee: null });
        }
      } else {
        set({ error: 'Failed to fetch employee details', currentEmployee: null });
      }
    } catch (err: any) {
      console.error('Error fetching employee:', err);
      set({ error: err?.message || 'Something went wrong', currentEmployee: null });
    } finally {
      set({ loading: false });
    }
  },

  // Approve employee
  
  approveEmployee: async (id: string, comment?: string) => {
    try {
      set({ loading: true });
      
      const { approveCandidateByDivisionHead } = await import('@/api/onboarding-division');
      
      const res = await approveCandidateByDivisionHead(id, comment);
      
      if (res?.success) {
        // Update employee in all arrays
        const store = get();
        const updatedEmployee = { 
          ...store.currentEmployee!, 
          status: 'APPROVED' as CandidateStatus 
        };
        
        // Update in allEmployees
        const updatedAllEmployees = store.allEmployees.map(emp => 
          emp.id === id ? updatedEmployee : emp
        );
        
        // Remove from pending, add to approved
        const updatedPending = store.pendingEmployees.filter(emp => emp.id !== id);
        const updatedApproved = [...store.approvedEmployees, updatedEmployee];
        
        set({ 
          currentEmployee: updatedEmployee,
          allEmployees: updatedAllEmployees,
          pendingEmployees: updatedPending,
          approvedEmployees: updatedApproved,
          error: '' 
        });
        
        return true;
      } else {
        set({ error: res?.message || 'Approval failed' });
        return false;
      }
    } catch (err: any) {
      console.error('Error approving employee:', err);
      set({ error: err?.message || 'Something went wrong' });
      return false;
    } finally {
      set({ loading: false });
    }
  },

  // Return employee (request correction)
  returnEmployee: async (id: string, comment?: string) => {
    try {
      set({ loading: true });
      
      const { requestCorrectiopnByDivisionHead } = await import('@/api/onboarding-division');
      
      const res = await requestCorrectiopnByDivisionHead(id, comment);
      
      if (res?.success) {
        // Update employee in all arrays
        const store = get();
        const updatedEmployee = { 
          ...store.currentEmployee!, 
          status: 'RETURNED' as CandidateStatus 
        };
        
        // Update in allEmployees
        const updatedAllEmployees = store.allEmployees.map(emp => 
          emp.id === id ? updatedEmployee : emp
        );
        
        // Remove from pending, add to returned
        const updatedPending = store.pendingEmployees.filter(emp => emp.id !== id);
        const updatedReturned = [...store.returnedEmployees, updatedEmployee];
        
        set({ 
          currentEmployee: updatedEmployee,
          allEmployees: updatedAllEmployees,
          pendingEmployees: updatedPending,
          returnedEmployees: updatedReturned,
          error: '' 
        });
        
        return true;
      } else {
        set({ error: res?.message || 'Return request failed' });
        return false;
      }
    } catch (err: any) {
      console.error('Error returning employee:', err);
      set({ error: err?.message || 'Something went wrong' });
      return false;
    } finally {
      set({ loading: false });
    }
  },

  // Clear error
  clearError: () => set({ error: '' }),

  // Clear current employee
  clearCurrentEmployee: () => set({ currentEmployee: null }),
}));

// Helper functions for filtering (same as before but with CandidateStatus type)
export const employeeFilters = {
  // Filter by status
  filterByStatus: (employees: Employee[], status: CandidateStatus | 'all'): Employee[] => {
    if (!status || status === 'all') return employees;
    return employees.filter(emp => emp.status === status);
  },

  // Filter by search term
  filterBySearch: (employees: Employee[], searchTerm: string): Employee[] => {
    if (!searchTerm.trim()) return employees;
    
    const term = searchTerm.toLowerCase();
    return employees.filter(emp => 
      emp.fullName?.toLowerCase().includes(term) ||
      emp.employeeId?.toLowerCase().includes(term) ||
      emp.email?.toLowerCase().includes(term) ||
      emp.positionAppliedFor?.toLowerCase().includes(term) ||
      emp.designation?.toLowerCase().includes(term) ||
      emp.divisionCode?.toLowerCase().includes(term)
    );
  },

  // Filter by division
  filterByDivision: (employees: Employee[], division: string): Employee[] => {
    if (!division || division === 'all') return employees;
    return employees.filter(emp => emp.divisionCode === division);
  },

  // Filter by employment type
  filterByEmploymentType: (employees: Employee[], employmentType: string): Employee[] => {
    if (!employmentType || employmentType === 'all') return employees;
    return employees.filter(emp => emp.employmentType === employmentType);
  },

  // Filter by expat status
  filterByExpat: (employees: Employee[], expatFilter: string): Employee[] => {
    if (!expatFilter || expatFilter === 'all') return employees;
    
    if (expatFilter === 'expat') {
      return employees.filter(emp => emp.isExpat === true);
    } else if (expatFilter === 'local') {
      return employees.filter(emp => emp.isExpat === false);
    }
    
    return employees;
  },

  // Get all unique divisions
  getUniqueDivisions: (employees: Employee[]): string[] => {
    const divisions = employees.map(emp => emp.divisionCode);
    return Array.from(new Set(divisions)).filter(Boolean).sort();
  },

  // Get all unique employment types
  getUniqueEmploymentTypes: (employees: Employee[]): string[] => {
    const types = employees.map(emp => emp.employmentType);
    return Array.from(new Set(types)).filter(Boolean).sort();
  },

  // Apply multiple filters
  applyAllFilters: (
    employees: Employee[], 
    filters: {
      status?: CandidateStatus | 'all';
      search?: string;
      division?: string;
      employmentType?: string;
      expatFilter?: string;
    }
  ): Employee[] => {
    let filtered = [...employees];
    
    if (filters.status && filters.status !== 'all') {
      filtered = employeeFilters.filterByStatus(filtered, filters.status);
    }
    
    if (filters.search) {
      filtered = employeeFilters.filterBySearch(filtered, filters.search);
    }
    
    if (filters.division) {
      filtered = employeeFilters.filterByDivision(filtered, filters.division);
    }
    
    if (filters.employmentType) {
      filtered = employeeFilters.filterByEmploymentType(filtered, filters.employmentType);
    }
    
    if (filters.expatFilter) {
      filtered = employeeFilters.filterByExpat(filtered, filters.expatFilter);
    }
    
    return filtered;
  },
};