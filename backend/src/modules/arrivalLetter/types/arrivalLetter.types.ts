export type ArrivalLetterStatusType =
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "SENT"
  | "SUPERSEDED"
  | "CANCELLED";

export type ArrivalApplicantTypeEnum = "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";

export type ArrivalStatusEnum = "PENDING" | "ARRIVED" | "ARRIVAL_NOT_CONFIRMED";

export interface ArrivingPersonInfo {
  id: string; // candidateId / employeeId / dependantVisaImmigrationId
  applicantType: ArrivalApplicantTypeEnum;
  fullName: string;
  passportNumber: string;
  nationality: string;
  designation: string;
  flightNumber: string;
  arrivalTime: string;
  arrivalDate: Date;
  divisionCode?: string | null;
  subdivisionCode?: string | null;
}

