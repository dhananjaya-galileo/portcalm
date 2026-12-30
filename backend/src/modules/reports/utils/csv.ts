/** RFC 4180 CSV with a UTF-8 BOM so Excel opens non-ASCII names correctly. */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): Buffer {
  const cell = (value: string | number | null | undefined) => {
    if (value === null || value === undefined) return "";
    let text = String(value);
    // Neutralise spreadsheet formula injection (=, +, -, @ at the start).
    if (/^[=+\-@]/.test(text) && typeof value !== "number") text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [headers, ...rows].map((r) => r.map(cell).join(","));
  return Buffer.from(`﻿${lines.join("\r\n")}\r\n`, "utf8");
}
