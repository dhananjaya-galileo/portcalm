/** Visa application type – used by store and visa role modules */
export interface VisaApplication {
  id: string;
  name: string;
  email: string;
  nationality: string;
  visaType: string;
  status: "Pending" | "Under Review" | "Approved" | "Rejected" | "On Hold";
  submittedDate: string;
  processingTime: number;
  priority: "High" | "Medium" | "Low";
  assignedTo: string;
  batchNo: string;
  slNo: number;
  designation: string;
  passportNo: string;
  duration: string;
  address?: string;
  phone?: string;
}
