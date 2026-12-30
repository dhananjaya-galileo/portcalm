/**
 * Canonical form of a storage key received on /file/view and /file/download.
 * The same value is used to authorise the request and to serve the file.
 */
export function canonicalKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim(); // Express has already decoded the query string once
  if (!key || key.startsWith("/") || key.includes("..") || key.includes("\\")) {
    return null;
  }
  return key;
}

/**
 * Every spelling of the key the file route may try when it reads the file:
 * as sent, URL-decoded (once or twice), with and without the bucket prefix.
 * The owner lookup must cover all of them.
 */
export function keyVariants(key: string, prefix: string): string[] {
  const out = new Set<string>([key]);
  try {
    const once = decodeURIComponent(key);
    out.add(once);
    try {
      out.add(decodeURIComponent(once));
    } catch {
      // keep what we have
    }
  } catch {
    // keep as is
  }
  const p = prefix.replace(/^\/+|\/+$/g, "");
  if (p) {
    for (const k of [...out]) {
      out.add(k.startsWith(`${p}/`) ? k.slice(p.length + 1) : `${p}/${k}`);
    }
  }
  return [...out].filter((k) => k.length > 0 && !k.includes(".."));
}
