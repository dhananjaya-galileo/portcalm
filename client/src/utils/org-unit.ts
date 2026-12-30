/** Reference UI: `8005 — KW IT HARDWARE SDN BHD` */
export function formatOrgUnitDisplay(
  code?: string | null,
  name?: string | null,
): string {
  if (!code && !name) return "—";
  if (name && name !== code) return `${code} — ${name}`;
  return code || name || "—";
}
