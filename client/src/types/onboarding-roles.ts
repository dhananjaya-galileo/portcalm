export type Candidate = {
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
  timeline: any[];
  currentStep: string | null;
};

export type CandidateStatusTab =
  | "all"
  | "pending"
  | "approved"
  | "reverted"
  | "onboarding";
