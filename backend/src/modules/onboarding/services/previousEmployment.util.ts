import { Role } from "../../../config/roles";

/**
 * Roles that may see a rejoiner's previous employment (view only) on the
 * onboarding candidate detail. Keep this list explicit.
 */
export const PREVIOUS_EMPLOYMENT_ROLES: Role[] = [
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_APPROVER,
  Role.GENERAL_HR_MANAGER,
  Role.SUPER_ADMIN,
];

export const canViewPreviousEmployment = (role?: Role | string | null): boolean =>
  !!role && (PREVIOUS_EMPLOYMENT_ROLES as string[]).includes(role);

type DateLike = Date | string | null;

/** Shape of the repository summary row. Only these fields are ever read. */
export interface PreviousEmploymentRow {
  employeeId: string | null;
  employeeNo: string | null;
  divisionCode: string;
  subdivisionCode: string | null;
  designation?: { title: string } | null;
  commencementDate: DateLike;
  joiningDate: DateLike;
  contractEndDate: DateLike;
  dateOfInactive: DateLike;
  reasonForInactive: string | null;
  employmentStatus: string;
  remark: string | null;
  isBlacklisted: boolean;
  blacklistReason: string | null;
  blacklistedAt: DateLike;
  rejoins?: Array<{
    rejoinDate: DateLike;
    previousInactiveDate: DateLike;
    previousSubdivisionCode: string | null;
    previousDesignationId: string | null;
    remarks: string | null;
  }>;
  resignations?: Array<{
    reason: string;
    confirmedLwd: DateLike;
    effectiveDate: DateLike;
    discontinuation?: { lastWorkingDay: DateLike } | null;
  }>;
}

/**
 * Builds the view-only payload. Copies an explicit whitelist of fields, so
 * even if the repository select is widened later nothing else (NIC/passport,
 * bank, salary, address) can leak through.
 */
export function buildPreviousEmploymentView(
  row: PreviousEmploymentRow,
  orgNames: { divisionName: string | null; subdivisionName: string | null },
) {
  const resignation = row.resignations?.[0] ?? null;
  return {
    employeeId: row.employeeId,
    employeeNo: row.employeeNo,
    designation: row.designation?.title ?? null,
    divisionCode: row.divisionCode,
    divisionName: orgNames.divisionName,
    subdivisionCode: row.subdivisionCode,
    subdivisionName: orgNames.subdivisionName,
    commencementDate: row.commencementDate,
    joiningDate: row.joiningDate,
    contractEndDate: row.contractEndDate,
    lastWorkingDay:
      resignation?.discontinuation?.lastWorkingDay ??
      resignation?.confirmedLwd ??
      row.dateOfInactive,
    dateOfInactive: row.dateOfInactive,
    employmentStatus: row.employmentStatus,
    exitReason: resignation?.reason ?? row.reasonForInactive,
    remark: row.remark,
    isBlacklisted: row.isBlacklisted,
    blacklistReason: row.blacklistReason,
    blacklistedAt: row.blacklistedAt,
    rejoinHistory: (row.rejoins ?? []).map((r) => ({
      rejoinDate: r.rejoinDate,
      previousInactiveDate: r.previousInactiveDate,
      previousSubdivisionCode: r.previousSubdivisionCode,
      previousDesignationId: r.previousDesignationId,
      remarks: r.remarks,
    })),
  };
}
