// src/modules/visa/dtos/work-order-reference.dto.ts

export interface WorkOrderReferenceItemDto {
  requestNumber: string;
  name: string;
  passportNumber: string;
  amount: number;
  glCode: string;
  relationWithCandidate?: string;
  pettyCashRemarkType?: string | null;
}

export interface GenerateWorkOrderReferenceDto {
  // Header Information
  refNumber: string;
  contactPerson: string;
  clientCode: string;
  email: string;
  clientDivision: string;
  phoneNumber?: string;
  currency: string;
  bank?: string;
  description: string;
  customerName: string;
  customerLocation: string;

  // Items Table
  items: WorkOrderReferenceItemDto[];

  // Approval Information
  requestedBy?: {
    name: string;
    date: string;
    signature?: string;
  };

  reviewedBy?: {
    name: string;
    date: string;
    signature?: string;
  };

  clientApprovedBy?: {
    name: string;
    date: string;
    signature?: string;
  };

  visaTeamApprovedBy?: {
    name: string;
    date: string;
    signature?: string;
  };

  ceoApprovedBy?: {
    name: string;
    date: string;
    signature?: string;
  };

  // Metadata
  generatedBy?: string;
  generatedByName?: string;
  fileName?: string;
}

export interface WorkOrderReferenceExcelData {
  visaApplicationId: string;
  refNumber: string;
  date: string;
  contactPerson: string;
  clientCode: string;
  email: string;
  clientDivision: string;
  phoneNumber?: string;
  currency: string;
  bank?: string;
  description: string;
  customerName: string;
  customerLocation: string;
  items: WorkOrderReferenceItemDto[];
  requestedBy?: {
    name: string;
    date: string;
    signature?: string;
  };
  reviewedBy?: {
    name: string;
    date: string;
    signature?: string;
  };
  clientApprovedBy?: {
    name: string;
    date: string;
    signature?: string;
  };
  visaTeamApprovedBy?: {
    name: string;
    date: string;
    signature?: string;
  };
  ceoApprovedBy?: {
    name: string;
    date: string;
    signature?: string;
  };
  generatedBy?: string;
  generatedByName?: string;
  fileName: string;
}
