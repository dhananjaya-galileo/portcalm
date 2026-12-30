import { create } from "zustand";
import type { VisaApplication } from "@/types/visa";

interface ApplicationStore {
  applications: VisaApplication[];
  selectedApplication: VisaApplication | null;

  // filters
  searchQuery: string;
  selectedStatus: string;
  selectedVisaType: string;
  selectedBatchNo: string;
  sortBy: string;

  // setters
  setApplications: (apps: Application[]) => void; // Add this line
  setSelectedApplication: (app: Application | null) => void;
  setSearchQuery: (q: string) => void;
  setSelectedStatus: (s: string) => void;
  setSelectedVisaType: (v: string) => void;
  setSelectedBatchNo: (b: string) => void;
  setSortBy: (s: string) => void;

  // NEW: workflow actions
  approveApplication: (id: string) => void;
  rejectToReviewer: (id: string) => void;

  getFilteredApplications: () => VisaApplication[];
  getApplicationById: (id: string) => VisaApplication | undefined;
}

export const useApplicationStore = create<ApplicationStore>((set, get) => ({
  applications: [],
  selectedApplication: null,

  searchQuery: "",
  selectedStatus: "all",
  selectedVisaType: "all",
  selectedBatchNo: "all",
  sortBy: "newest",

  // Add this method implementation
  setApplications: (apps: VisaApplication[]) => set({ applications: apps }),

  setSelectedApplication: (app: VisaApplication | null) => set({ selectedApplication: app }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setSelectedStatus: (s) => set({ selectedStatus: s }),
  setSelectedVisaType: (v) => set({ selectedVisaType: v }),
  setSelectedBatchNo: (b) => set({ selectedBatchNo: b }),
  setSortBy: (s) => set({ sortBy: s }),

  // ✅ FINAL APPROVE
  approveApplication: (id) =>
    set((state) => ({
      applications: state.applications.map((app) =>
        app.id === id ? { ...app, status: "Approved" } : app
      ),
      selectedApplication:
        state.selectedApplication?.id === id
          ? { ...state.selectedApplication, status: "Approved" }
          : state.selectedApplication,
    })),

  // ✅ REJECT BACK TO REVIEWER
  rejectToReviewer: (id) =>
    set((state) => ({
      applications: state.applications.map((app) =>
        app.id === id ? { ...app, status: "Under Review" } : app
      ),
      selectedApplication:
        state.selectedApplication?.id === id
          ? { ...state.selectedApplication, status: "Under Review" }
          : state.selectedApplication,
    })),

  getFilteredApplications: () => {
    const {
      applications,
      searchQuery,
      selectedStatus,
      selectedVisaType,
      selectedBatchNo,
      sortBy,
    } = get();

    let data = applications.filter((app) => {
      const q = searchQuery.toLowerCase();
      return (
        (app.name.toLowerCase().includes(q) ||
          app.email.toLowerCase().includes(q) ||
          app.id.toLowerCase().includes(q) ||
          app.passportNo.toLowerCase().includes(q) ||
          app.designation.toLowerCase().includes(q)) &&
        (selectedStatus === "all" || app.status === selectedStatus) &&
        (selectedVisaType === "all" || app.visaType === selectedVisaType) &&
        (selectedBatchNo === "all" || app.batchNo === selectedBatchNo)
      );
    });

    if (sortBy === "newest") {
      data.sort(
        (a, b) =>
          new Date(b.submittedDate).getTime() -
          new Date(a.submittedDate).getTime()
      );
    }

    if (sortBy === "priority") {
      const p = { High: 3, Medium: 2, Low: 1 };
      data.sort((a, b) => p[b.priority] - p[a.priority]);
    }

    return data;
  },

  getApplicationById: (id) => get().applications.find((app) => app.id === id),
}));
