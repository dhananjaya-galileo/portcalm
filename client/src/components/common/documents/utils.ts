import { format } from "date-fns";
import { parseLocalDate } from "@/utils/date-format";
import { formatAddress } from "@/utils/address";

export function displayValue(value: unknown, field?: string): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (field === "dateOfBirth") {
    const date = parseLocalDate(value);
    return !date ? "-" : format(date, "PPP");
  }
  if (field === "permanentAddress" || field === "residentialAddress") {
    return formatAddress(String(value)) || "-";
  }
  return String(value);
}