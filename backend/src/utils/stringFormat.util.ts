import { formatAddress } from "./address.util";

export function toTitleCase(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

export function capitalizeWords(str: string): string {
  if (!str) return str;
  return str
    .toLowerCase()
    .replace(/(^|\s)([a-z])/g, (_, boundary, letter) => boundary + letter.toUpperCase());
}

export function formatDepartmentName(name?: string | null): string {
  return name ? name.replace(/_/g, " ") : "";
}

export function slugify(str: string): string {
  if (!str) return str;
  return str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function splitAddress(address: string): string[] {
  const formatted = formatAddress(address);
  const parts = formatted.split(",").map((s) => s.trim()).filter(Boolean);
  const groups: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    groups.push(parts.slice(i, i + 2).join(", "));
  }
  return groups.map((group, index) =>
    index < groups.length - 1 ? group + "," : group
  );
}

/**
 * Address lines for split-date letters (PP-566): same lines as splitAddress,
 * with the last line ending in exactly one full stop.
 */
export function splitAddressWithFullStop(address: string): string[] {
  return splitAddress(address).map((line, i, all) =>
    i === all.length - 1 ? `${line.replace(/[.,\s]+$/, "")}.` : line,
  );
}
