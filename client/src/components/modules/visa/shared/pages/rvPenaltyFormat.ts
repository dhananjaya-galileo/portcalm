import type { VisaPenalty } from "@/api/visa-head";

export const WAIVER_REASON_LABELS: Record<
  NonNullable<VisaPenalty["suggestedWaiverReason"]>,
  string
> = {
  VISA_TEAM_DELAY: "Visa team delay",
};

export const PENALTY_TYPE_LABELS: Record<VisaPenalty["penaltyType"], string> = {
  RV: "RV (First Issuance)",
  RRV: "RRV (Renewal)",
  BALANCE_PERIOD: "Balance Period",
};

/** Short label for badges. */
export const PENALTY_TYPE_SHORT_LABELS: Record<VisaPenalty["penaltyType"], string> = {
  RV: "RV",
  RRV: "RRV",
  BALANCE_PERIOD: "Balance",
};

export function formatPenaltyDate(val: string | null | undefined) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

/** Overstay penalties are always charged in USD (Gazette 2337/10). */
export const PENALTY_CURRENCY = "USD";

export function formatPenaltyAmount(p: Pick<VisaPenalty, "penaltyAmount">) {
  return `${PENALTY_CURRENCY} ${p.penaltyAmount.toLocaleString("en-US")}`;
}

/** "<message>. Penalty: USD 250 (12 days overdue)", or null when there is no penalty. */
export function penaltyNotice(
  message: string,
  penalty: Pick<VisaPenalty, "penaltyAmount" | "overdueDays"> | null | undefined,
) {
  return penalty
    ? `${message}. Penalty: ${formatPenaltyAmount(penalty)} (${penalty.overdueDays} days overdue)`
    : null;
}

/**
 * Status badge. Cleared isn't a stored status: it's an active penalty that has
 * been billed to the division.
 */
export function penaltyStatusBadge(p: Pick<VisaPenalty, "status" | "isBilled">) {
  if (p.status === "WAIVED") return { label: "Waived", className: "bg-slate-100 text-slate-700" };
  if (p.isBilled) return { label: "Cleared", className: "bg-emerald-100 text-emerald-800" };
  return { label: "Active", className: "bg-rose-100 text-rose-800" };
}

/**
 * What the deadline is based on: arrival for RV, the expiring RV for RRV, the
 * 6-month RV for the balance period.
 */
export function penaltyBasis(p: Pick<VisaPenalty, "penaltyType" | "arrivalDate" | "visaExpiryDate">) {
  if (p.penaltyType === "RV") return { label: "Arrival", date: p.arrivalDate };
  if (p.penaltyType === "BALANCE_PERIOD") return { label: "6-month RV expiry", date: p.visaExpiryDate };
  return { label: "RV expiry", date: p.visaExpiryDate };
}
