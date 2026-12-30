export interface WarningLetterPDFData {
  employeeName: string;
  employeeNo: string;
  designation: string;
  department: string;
  salutationName: string;
  issueType: string;
  description: string;
  incidentDate: string;
  letterType: string; // "First Warning Letter", "Suspension Notice", "Termination Letter", etc.
  reasonLabel: string; // e.g. "Non-Compliance with SOP", "Poor Attendance"
  approvedByName: string;
  approvedByPosition: string;
  acknowledgedAt?: string;
  employeeComment?: string;
}
