/**
 * EPF / ETF tracking on the HRBP dashboard.
 *
 * Three independent items an HRBP marks per employee: EPF form submitted,
 * EPF registered, B Card updated. Employees who joined on or after the
 * tracking start date (go-live) are tracked from scratch. Earlier joiners are
 * shown as done, without writing any data, so HRBPs don't start with a
 * backlog; an HRBP can still re-open an item for one of them if there is a
 * real gap.
 */

export const EPF_ITEMS = ["FORM", "REGISTERED", "BCARD"] as const;
export type EpfItem = (typeof EPF_ITEMS)[number];

export const EPF_ITEM_LABELS: Record<EpfItem, string> = {
  FORM: "EPF Form Submitted",
  REGISTERED: "EPF Registered",
  BCARD: "B Card Updated",
};

/** EmployeeEpfTracking columns behind each item. */
export const EPF_ITEM_FIELDS: Record<EpfItem, { flag: string; at: string; by: string }> = {
  FORM: { flag: "isFormSubmitted", at: "formSubmittedAt", by: "formSubmittedBy" },
  REGISTERED: { flag: "isRegistered", at: "registeredAt", by: "registeredBy" },
  BCARD: { flag: "isBCardUpdated", at: "bCardUpdatedAt", by: "bCardUpdatedBy" },
};

/** Usual order; marking out of order is allowed but returns a soft warning. */
export const EPF_ITEM_PREVIOUS: Partial<Record<EpfItem, EpfItem>> = {
  REGISTERED: "FORM",
  BCARD: "REGISTERED",
};

// SystemConfig keys (read and written through ConfigRepository).
export const EPF_CONFIG_KEYS = {
  START_DATE: "EPF_TRACKING_START_DATE",
  FORM_DAYS: "EPF_TRACKING_FORM_DUE_DAYS",
  REGISTERED_DAYS: "EPF_TRACKING_REGISTERED_DUE_DAYS",
  BCARD_DAYS: "EPF_TRACKING_BCARD_DUE_DAYS",
} as const;

/** Days after joining each item is due, unless overridden in settings. */
export const EPF_DEFAULT_DUE_DAYS: Record<EpfItem, number> = {
  FORM: 7,
  REGISTERED: 30,
  BCARD: 45,
};

export const EPF_TRACKING_STAGES = [
  "PENDING",
  "ALL_COMPLETED",
  "FORM_PENDING",
  "REGISTRATION_PENDING",
  "BCARD_PENDING",
  "DUE_TODAY",
  "OVERDUE",
  "EXISTING_EMPLOYEE",
] as const;

export const EPF_TRACKING_STAGE_LABELS: Record<(typeof EPF_TRACKING_STAGES)[number], string> = {
  PENDING: "Pending (any item)",
  ALL_COMPLETED: "All Completed",
  FORM_PENDING: "EPF Form Not Submitted",
  REGISTRATION_PENDING: "Not Yet Registered",
  BCARD_PENDING: "B Card Not Updated",
  DUE_TODAY: "Due Today",
  OVERDUE: "Overdue",
  EXISTING_EMPLOYEE: "Existing Employees",
};

export const EPF_PENDING_STAGE: Record<EpfItem, string> = {
  FORM: "FORM_PENDING",
  REGISTERED: "REGISTRATION_PENDING",
  BCARD: "BCARD_PENDING",
};
