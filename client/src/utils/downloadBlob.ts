export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function downloadBlobWithDisposition(blob: Blob, disposition?: string | null) {
  const fallback = `export_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const match = disposition?.match(/filename="?([^";]+)"?/i);
  downloadBlob(blob, match?.[1] ?? fallback);
}
