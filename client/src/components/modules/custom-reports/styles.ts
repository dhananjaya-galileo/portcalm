/**
 * Explicit colours for the custom-reports UI. The app has no shadcn theme tokens
 * (bg-primary, bg-background, border colour…), so components must set them.
 */
export const ui = {
  card: "rounded-xl border border-gray-200 bg-white shadow-sm",
  primaryBtn: "bg-blue-600 text-white shadow-sm hover:bg-blue-700 disabled:bg-blue-400",
  outlineBtn: "border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900",
  ghostBtn: "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
  field: "border-gray-300 bg-white",
  checkbox:
    "border-gray-300 data-[state=checked]:border-blue-600 data-[state=checked]:bg-blue-600 data-[state=checked]:text-white",
  popover: "border border-gray-200 bg-white shadow-lg",
  sectionTitle: "text-sm font-semibold uppercase tracking-wide text-gray-700",
} as const;
