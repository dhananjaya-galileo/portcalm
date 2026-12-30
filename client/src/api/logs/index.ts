const BASE_URL = process.env.NEXT_PUBLIC_API_URL as string;

export interface AvailableLog {
  date: string;
  hours: string[];
  source: "local";
}

export interface LogStreamParams {
  date: string;
  hour: string;
  type: "combined" | "error" | "exceptions" | "rejections";
  files: number;
}

export async function getAvailableLogs(): Promise<AvailableLog[]> {
  const res = await fetch(`${BASE_URL}/logs/available`, {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch available logs");
  const body = await res.json();
  return body.data ?? [];
}

/**
 * Streams log content from the server chunk by chunk.
 * The server decompresses gzip on its side — the client receives plain text.
 *
 * @param params   Filter params (date, hour, type, files)
 * @param onChunk  Called each time a new chunk of text arrives
 * @param signal   Optional AbortSignal to cancel mid-stream
 */
export async function streamLogs(
  params: LogStreamParams,
  onChunk: (text: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const query = new URLSearchParams({
    date: params.date,
    hour: params.hour,
    type: params.type,
    files: String(params.files),
  });

  const res = await fetch(`${BASE_URL}/logs/stream?${query}`, {
    method: "GET",
    headers: { Accept: "text/plain" },
    credentials: "include",
    signal,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Request failed (${res.status})`);
  }

  if (!res.body) throw new Error("No response body");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk(decoder.decode(value, { stream: true }));
  }
}
