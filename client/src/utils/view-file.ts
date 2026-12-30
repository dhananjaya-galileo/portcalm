/**
 * Secures document viewing by fetching via the httpOnly auth cookie and
 * creating a local blob URL. Prevents "No token provided" errors when
 * using simple <a> tags.
 */
export async function viewFileByKey(key: string) {
  if (!key) return;

  try {
    const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

    const response = await fetch(`${BASE_URL}/file/view?key=${encodeURIComponent(key)}`, {
      credentials: "include",
    });

    if (!response.ok) {
        throw new Error("Failed to fetch document");
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    
    // Clean up memory after a small delay
    setTimeout(() => URL.revokeObjectURL(url), 100);
  } catch (err) {
    console.error("View file error:", err);
    throw err;
  }
}


