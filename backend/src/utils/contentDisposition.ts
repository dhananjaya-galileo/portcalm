/**
 * Builds a safe Content-Disposition value for a download.
 *
 * Putting a raw file name in the header breaks when it holds characters outside Latin-1
 * (Node throws "Invalid character in header content" and the download fails) or a double
 * quote / CR / LF (header injection). We send an ASCII fallback plus the RFC 5987
 * `filename*` form so browsers still show the real name.
 */
export function contentDisposition(
  fileName: string | null | undefined,
  type: "inline" | "attachment" = "inline",
): string {
  const name = (fileName ?? "").replace(/[\r\n]+/g, " ").trim() || "document";
  const ascii = name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
