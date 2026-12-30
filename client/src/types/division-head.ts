export type CandidateType = "local" | "expat";
export type CandidateStatus =
  | "pending_review"
  | "approved"
  | "reverted"
  | "visa_review"
  | "onboarding";

export interface Candidate {
  id: string;
  name: string;
  position: string;
  division: string;
  status: CandidateStatus;
  type: CandidateType;
  appliedDate: string;
  email: string;
  phone: string;
  location: string;
  experience: string;
  resumeScore: number;
  lastUpdated: string;
  remarks: string;
  reviewedBy: string | null;
}

export interface DashboardStats {
  total: number;
  pending: number;
  approved: number;
  reverted: number;
  correctionRequested: number;
  inOnboarding: number;
}

export interface ReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidate: Candidate | null;
  onReview: (
    action: "approve" | "reject" | "visa" | "onboarding",
    remarks?: string,
  ) => void;
}

export interface RemarksDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidate: Candidate | null;
  onRemarksSubmit: (remarks: string) => void;
}

export interface ApplicationsTableProps {
  candidates: Candidate[];
  onViewDetails: (candidate: Candidate) => void;
  onReview: (candidate: Candidate) => void;
  onAddRemarks: (candidate: Candidate) => void;
}

export interface FiltersPanelProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  statusFilter: string[];
  onStatusFilterChange: (status: string[]) => void;
  typeFilter: string[];
  onTypeFilterChange: (type: string[]) => void;
  divisionFilter: string[];
  onDivisionFilterChange: (division: string[]) => void;
  sortBy: string;
  onSortByChange: (sort: string) => void;
  onClearFilters: () => void;
}
