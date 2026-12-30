export interface InitiateTransferDto {
  employeeId: string;
  fromSubdivisionCode: string;
  toSubdivisionCode: string;
  remarks?: string;
  effectiveTransferDate: string;
  reason: string;
  newDesignationId?: string;
  newBasicSalary?: string;
  newGrade?: string;
}

export interface MoveOutChecklistDto {
  lastWorkingDate: string;
  isSalaryAllowancesVerified: boolean;
  isReimbursementsCleared: boolean;
  isAssetsReturned: boolean;
  isPipApplicable: boolean;
  isPipCompleted: boolean;
  isDisciplinaryCasesReviewed: boolean;
  isOutstandingTasksCompleted: boolean;
  remarks?: string;
}

export interface MoveInFormDto {
  joiningDate?: string;
  designationId?: string;
  reportingManagerUserId?: string;
  shiftTime?: string;
  departmentId?: string;
  revisedBasicSalary?: string;
  revisedGrade?: string;
  otherInfo?: string;
  revisedAllowances?: { allowanceType: string; amount: string; currencyType?: string }[];
}

export interface ApproveTransferDto {
  comment?: string;
}

export interface RejectTransferDto {
  comment: string;
}
