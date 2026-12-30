/**
 * "/" and "\" in an upload name are read as folder separators (busboy keeps only the text after
 * the last one). Keep the whole name as one segment so "KYC Document (PP/DL/NIC)" is not cut to "NIC)".
 */
export function toSingleSegmentName(name: string): string {
  return (name ?? "").replace(/[\\/]+/g, "-").trim();
}
