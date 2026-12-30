/**
 * Download a file from a URL by fetching as blob and triggering a download.
 * Use this for cross-origin URLs (e.g. S3 signed URLs) where the download
 * attribute on <a> is ignored by browsers.
 */
export async function downloadFileFromUrl(
  url: string,
  fileName: string
): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${response.statusText}`);

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = fileName || "document";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}

/**
 * Download a file via the authenticated /file/download endpoint.
 * Pass `fileName` without extension — the backend appends .pdf or .docx
 * based on the actual S3 content type.
 */
export async function downloadFileByKey(
  key: string,
  fileName: string,
): Promise<void> {
  const { downloadDocumentByKey } = await import("@/api/executives");

  const sanitized = fileName.replace(/[/\\?%*:|"<>]/g, "_");
  const blob = await downloadDocumentByKey(key, sanitized);

  const BLOB_TYPE_EXT: Record<string, string> = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "application/pdf": ".pdf",
  };
  const ext = BLOB_TYPE_EXT[blob.type] ?? ".pdf";

  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = `${sanitized}${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}

/**
 * View a file via the authenticated /file/view?key= endpoint.
 * Opens the file in a new tab using a Blob URL.
 */
export async function viewFileByKey(
  key: string,
): Promise<void> {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(
    `${BASE_URL}/file/view?key=${encodeURIComponent(key)}`,
    { credentials: "include" },
  );

  if (!response.ok) throw new Error(`View failed: ${response.statusText}`);

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);

  // Open in new tab
  window.open(blobUrl, "_blank");

  // Note: We can't easily revoke the URL here because it needs to stay active for the new tab.
  // Browsers usually clean these up when the tab is closed or the parent page is unloaded.
}
