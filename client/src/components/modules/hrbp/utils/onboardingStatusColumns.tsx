import { Badge } from "@/components/ui/badge";

// Offer Letter Status / Onboarding Status columns for the HRBP Local and Expat
// onboarding pages. Values are derived by the backend
// (onboardingStatusColumns.utils.ts) so the table and Excel export match.

export const OFFER_LETTER_STATUS_OPTIONS = [
  { value: "all", label: "All Offer Statuses" },
  { value: "NOT_SENT", label: "Not Sent" },
  { value: "SENT", label: "Sent" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "REJECTED", label: "Rejected" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const ONBOARDING_STATUS_OPTIONS = [
  { value: "all", label: "All Onboarding Statuses" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "REJECTED", label: "Rejected" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "ONBOARDED", label: "Onboarded" },
];

// Local adds "Joined" (Division ER marked as joined, GM not approved yet)
export const LOCAL_ONBOARDING_STATUS_OPTIONS = [
  ...ONBOARDING_STATUS_OPTIONS.slice(0, 2),
  { value: "JOINED", label: "Joined" },
  ...ONBOARDING_STATUS_OPTIONS.slice(2),
];

const STATUS_BADGE_COLORS: Record<string, string> = {
  SENT: "bg-blue-100 text-blue-800 border-blue-200",
  ACCEPTED: "bg-green-100 text-green-800 border-green-200",
  IN_PROGRESS: "bg-amber-100 text-amber-800 border-amber-200",
  JOINED: "bg-teal-100 text-teal-800 border-teal-200",
  ONBOARDED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  REJECTED: "bg-red-100 text-red-800 border-red-200",
  CANCELLED: "bg-gray-100 text-gray-800 border-gray-200",
};

/** "IN_PROGRESS" → "In Progress"; empty → "-" (same labels as the Excel export). */
export function formatStatusColumnLabel(value?: string | null): string {
  if (!value) return "-";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function StatusColumnBadge({
  value,
  label,
  size = "sm",
}: {
  value?: string | null;
  // Shown before the value, e.g. "Onboarding: In Progress" (detail page header)
  label?: string;
  size?: "sm" | "lg";
}) {
  if (!value && !label) return <span className="text-gray-400 text-sm">-</span>;
  const shape =
    size === "lg"
      ? "inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium"
      : "rounded-md text-xs font-medium py-1 px-2.5";
  const color =
    (value && STATUS_BADGE_COLORS[value]) ??
    "bg-gray-100 text-gray-800 border-gray-200";
  return (
    <Badge variant="outline" className={`${shape} ${color}`}>
      {label ? `${label}: ` : ""}
      {formatStatusColumnLabel(value)}
    </Badge>
  );
}
