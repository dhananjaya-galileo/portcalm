export const CANCEL_WITHDRAW_TAG_REGEX =
  /(?:__|_)(?:CANCEL(?:LED)?|WITHDRAW(?:N)?)(?:__|_)\d+$/i;

/**
 * Returns true if a string has already been tagged with a cancel/withdraw suffix.
 */
export function isTaggedCancelWithdraw(value?: string | null): boolean {
  if (!value) return false;
  return CANCEL_WITHDRAW_TAG_REGEX.test(value);
}

/**
 * Strips the cancel/withdraw suffix from a string to restore its original value.
 */
export function stripCancelWithdrawTag(value?: string | null): string {
  if (!value) return "";
  return value.replace(CANCEL_WITHDRAW_TAG_REGEX, "");
}

/**
 * Appends a controlled cancel/withdraw tag to a unique string field.
 * Format: `<original>__<TYPE>__<timestamp>`
 * If already tagged, returns the value as-is to avoid duplicate tagging.
 */
export function applyCancelWithdrawTag(
  value: string,
  type: "CANCEL" | "WITHDRAW" | string = "CANCEL",
  timestamp: number = Date.now(),
): string {
  if (!value || isTaggedCancelWithdraw(value)) {
    return value;
  }
  const normalizedType =
    type.toUpperCase() === "WITHDRAW" ? "WITHDRAWN" : "CANCELLED";
  return `${value}__${normalizedType}__${timestamp}`;
}

export interface CandidateUniqueFields {
  nicOrPassport: string;
  email: string;
  contactNumber: string;
  tinNumber?: string | null;
  employeeId?: string | null;
}

/**
 * Applies controlled tags to all unique columns of a candidate or employee.
 */
export function tagUniqueFields<T extends CandidateUniqueFields>(
  data: T,
  type: "CANCEL" | "WITHDRAW" | string = "CANCEL",
  timestamp: number = Date.now(),
): {
  nicOrPassport: string;
  email: string;
  contactNumber: string;
  tinNumber?: string | null;
  employeeId?: string | null;
} {
  return {
    nicOrPassport: applyCancelWithdrawTag(data.nicOrPassport, type, timestamp),
    email: applyCancelWithdrawTag(data.email, type, timestamp),
    contactNumber: applyCancelWithdrawTag(data.contactNumber, type, timestamp),
    tinNumber: data.tinNumber
      ? applyCancelWithdrawTag(data.tinNumber, type, timestamp)
      : data.tinNumber,
    employeeId: data.employeeId
      ? applyCancelWithdrawTag(data.employeeId, type, timestamp)
      : data.employeeId,
  };
}

/**
 * Extracts and restores original unique columns of a tagged candidate or employee.
 */
export function untagUniqueFields<T extends CandidateUniqueFields>(
  data: T,
): {
  nicOrPassport: string;
  email: string;
  contactNumber: string;
  tinNumber?: string | null;
  employeeId?: string | null;
} {
  return {
    nicOrPassport: stripCancelWithdrawTag(data.nicOrPassport),
    email: stripCancelWithdrawTag(data.email),
    contactNumber: stripCancelWithdrawTag(data.contactNumber),
    tinNumber: data.tinNumber ? stripCancelWithdrawTag(data.tinNumber) : null,
    employeeId: data.employeeId ? stripCancelWithdrawTag(data.employeeId) : null,
  };
}
