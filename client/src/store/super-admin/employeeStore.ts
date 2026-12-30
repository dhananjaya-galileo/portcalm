import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Update to match your API response exactly
interface Employee {
  id: string;
  publicId: string;
  email: string;
  phone: string;
  lastLoginAt: string | null;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  createdBy: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  role: string;
  deletedAt: string | null;
  deletedBy: string | null;
  name: string;
  team: string | null;
  isInvited: boolean;
  isAccepted: boolean;
}

interface EmployeeStore {
  selectedEmployee: Employee | null;
  setSelectedEmployee: (employee: Employee | null) => void;
  clearSelectedEmployee: () => void;
}

export const useEmployeeStore = create<EmployeeStore>()(
  persist(
    (set) => ({
      selectedEmployee: null,
      setSelectedEmployee: (employee) => set({ selectedEmployee: employee }),
      clearSelectedEmployee: () => set({ selectedEmployee: null }),
    }),
    {
      name: 'employee-storage', // For localStorage persistence
    }
  )
);