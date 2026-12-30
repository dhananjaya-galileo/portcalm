"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Terminal,
  RefreshCw,
  Download,
  Trash2,
  StopCircle,
  Search,
  ChevronUp,
  ChevronDown,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useVirtualizer } from "@tanstack/react-virtual";
import { getAvailableLogs, streamLogs, type AvailableLog } from "@/api/logs";

// ── Types ──────────────────────────────────────────────────────────────────

interface AnsiSegment {
  text: string;
  color?: string;
  bold?: boolean;
}

interface ParsedLine {
  raw: string;
  segments: AnsiSegment[];
  plain: string;
}

interface SearchMatch {
  start: number;
  end: number;
  index: number; // global index across all lines
}

// ── Log line formatter ─────────────────────────────────────────────────────

/** ISO timestamp → local "YYYY-MM-DD HH:mm:ss" */
function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
      `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    );
  } catch {
    return iso;
  }
}

// ANSI colour codes injected around the [level] badge
const LEVEL_ANSI: Record<string, string> = {
  error:   "\x1b[31m",
  warn:    "\x1b[33m",
  info:    "\x1b[32m",
  http:    "\x1b[36m",
  debug:   "\x1b[34m",
  verbose: "\x1b[35m",
};
const ANSI_RESET = "\x1b[0m";

/**
 * Try to parse one line as a Winston JSON log entry and reformat it as:
 *   2026-04-09 00:36:12 [info]: message {extraMeta}
 */
function formatLogLine(raw: string): string {
  const line = raw.trim();
  if (!line) return "";
  try {
    const obj = JSON.parse(line);
    if (
      obj &&
      typeof obj.level === "string" &&
      typeof obj.timestamp === "string" &&
      obj.message !== undefined
    ) {
      const ts = formatTimestamp(obj.timestamp);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { timestamp: _t, level, message, ...rest } = obj;
      const meta =
        Object.keys(rest).length > 0 ? " " + JSON.stringify(rest) : "";
      const ansi = LEVEL_ANSI[level.toLowerCase()] ?? "";
      const badge = ansi ? `${ansi}[${level}]${ANSI_RESET}` : `[${level}]`;
      return `${ts} ${badge}: ${message}${meta}`;
    }
  } catch {
    // not JSON — use as-is
  }
  return line;
}

// ── ANSI parser ────────────────────────────────────────────────────────────

const ANSI_COLORS: Record<number, string> = {
  30: "#9ca3af",
  31: "#f87171",
  32: "#4ade80",
  33: "#facc15",
  34: "#60a5fa",
  35: "#c084fc",
  36: "#22d3ee",
  37: "#f3f4f6",
  90: "#6b7280",
  91: "#fca5a5",
  92: "#86efac",
  93: "#fde047",
  94: "#93c5fd",
  95: "#d8b4fe",
  96: "#67e8f9",
  97: "#ffffff",
};

/** Split raw text (possibly containing ANSI escape codes) into styled segments. */
function parseAnsi(raw: string): AnsiSegment[] {
  // Match both the real ESC byte (\x1b) and the JSON-encoded literal (\u001b)
  // eslint-disable-next-line no-control-regex
  const RE = /(?:\x1b|\\u001b)\[([0-9;]*)m/g;
  const out: AnsiSegment[] = [];
  let color: string | undefined;
  let bold = false;
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = RE.exec(raw)) !== null) {
    if (m.index > cursor) {
      out.push({ text: raw.slice(cursor, m.index), color, bold });
    }
    const codes = m[1] ? m[1].split(";").map(Number) : [0];
    for (const code of codes) {
      if (code === 0) { color = undefined; bold = false; }
      else if (code === 1) { bold = true; }
      else if (ANSI_COLORS[code]) { color = ANSI_COLORS[code]; }
    }
    cursor = m.index + m[0].length;
  }

  if (cursor < raw.length) {
    out.push({ text: raw.slice(cursor), color, bold });
  }
  return out;
}

/** Parse a single raw log line into a renderable ParsedLine. */
function parseLine(raw: string): ParsedLine {
  const formatted = formatLogLine(raw);
  const segments = parseAnsi(formatted);
  const plain = segments.map((s) => s.text).join("");
  return { raw, segments, plain };
}

// ── Line renderer (ANSI colors + search highlights) ───────────────────────

function renderLineSegments(
  segments: AnsiSegment[],
  matches: SearchMatch[],
  activeGlobalIdx: number
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let pos = 0;

  for (let si = 0; si < segments.length; si++) {
    const seg = segments[si];
    const segEnd = pos + seg.text.length;
    const style: React.CSSProperties = {
      color: seg.color,
      fontWeight: seg.bold ? "bold" : undefined,
    };

    const overlapping = matches.filter((m) => m.end > pos && m.start < segEnd);

    if (overlapping.length === 0) {
      nodes.push(
        <span key={si} style={style}>
          {seg.text}
        </span>
      );
    } else {
      const parts: React.ReactNode[] = [];
      let segCursor = 0;

      for (const match of overlapping) {
        const mStart = Math.max(0, match.start - pos);
        const mEnd = Math.min(seg.text.length, match.end - pos);

        if (mStart > segCursor) {
          parts.push(seg.text.slice(segCursor, mStart));
        }

        const isActive = match.index === activeGlobalIdx;
        parts.push(
          <mark
            key={`mk-${match.index}`}
            className={
              isActive
                ? "rounded-sm px-0.5 bg-orange-400 text-gray-900 ring-1 ring-orange-300"
                : "rounded-sm px-0.5 bg-yellow-300 text-gray-900"
            }
          >
            {seg.text.slice(mStart, mEnd)}
          </mark>
        );
        segCursor = mEnd;
      }

      if (segCursor < seg.text.length) {
        parts.push(seg.text.slice(segCursor));
      }

      nodes.push(
        <span key={si} style={style}>
          {parts}
        </span>
      );
    }

    pos = segEnd;
  }

  return nodes;
}

// ── Misc helpers ───────────────────────────────────────────────────────────

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

function currentHourStr() {
  return String(new Date().getHours()).padStart(2, "0");
}

// ── Page component ─────────────────────────────────────────────────────────

export default function SystemLogsPage() {
  // filters
  const [date, setDate] = useState(todayStr());
  const [hour, setHour] = useState(currentHourStr());
  const [type, setType] = useState<"combined" | "error" | "exceptions" | "rejections">("combined");
  const [files, setFiles] = useState(10);

  // available local dates
  const [available, setAvailable] = useState<AvailableLog[]>([]);
  const [availableLoading, setAvailableLoading] = useState(false);

  // parsed log lines — replaces the single `logContent` string
  const [parsedLines, setParsedLines] = useState<ParsedLine[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  // search
  const [search, setSearch] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const abortRef = useRef<AbortController | null>(null);
  const logBoxRef = useRef<HTMLDivElement>(null);

  // chunk batching — accumulate raw text between flush ticks
  const chunkBufferRef = useRef("");
  const incompleteLineRef = useRef(""); // trailing text with no newline yet
  const flushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Defer search so the expensive match computation doesn't block keystrokes
  const deferredSearch = useDeferredValue(search);

  // ── virtualizer ───────────────────────────────────────────────────────────

  const rowVirtualizer = useVirtualizer({
    count: parsedLines.length,
    getScrollElement: () => logBoxRef.current,
    estimateSize: () => 22,   // ~1 line at text-xs leading-relaxed
    overscan: 15,
  });

  // ── search derived state ──────────────────────────────────────────────────

  /** Map from line index → all match positions within that line */
  const lineMatches = useMemo<Map<number, SearchMatch[]>>(() => {
    if (!deferredSearch.trim()) return new Map();
    const q = deferredSearch.toLowerCase();
    const map = new Map<number, SearchMatch[]>();
    let globalIdx = 0;
    parsedLines.forEach((line, li) => {
      const lowerPlain = line.plain.toLowerCase();
      const positions: SearchMatch[] = [];
      let idx = 0;
      while ((idx = lowerPlain.indexOf(q, idx)) !== -1) {
        positions.push({ start: idx, end: idx + q.length, index: globalIdx++ });
        idx += q.length;
      }
      if (positions.length > 0) map.set(li, positions);
    });
    return map;
  }, [parsedLines, deferredSearch]);

  /** Flat list of every match (lineIdx + globalIdx) in document order */
  const allMatches = useMemo<Array<{ lineIdx: number; index: number }>>(() => {
    const all: Array<{ lineIdx: number; index: number }> = [];
    lineMatches.forEach((matches, lineIdx) => {
      matches.forEach((m) => all.push({ lineIdx, index: m.index }));
    });
    return all;
  }, [lineMatches]);

  const matchCount = allMatches.length;

  // reset active match index when query or content changes
  useEffect(() => setMatchIndex(0), [search, parsedLines.length]);

  // scroll virtualizer to the line that contains the active match
  useEffect(() => {
    if (!search || matchCount === 0) return;
    const activeMatch = allMatches[matchIndex];
    if (activeMatch) {
      rowVirtualizer.scrollToIndex(activeMatch.lineIdx, {
        align: "center",
        behavior: "smooth",
      });
      setAutoScroll(false);
    }
  // rowVirtualizer intentionally omitted — it is always fresh on each render
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchIndex, search, matchCount]);

  // auto-scroll to bottom while streaming
  useEffect(() => {
    if (autoScroll && parsedLines.length > 0) {
      rowVirtualizer.scrollToIndex(parsedLines.length - 1, { align: "end" });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsedLines.length, autoScroll]);

  // load available local dates on mount
  useEffect(() => {
    setAvailableLoading(true);
    getAvailableLogs()
      .then(setAvailable)
      .catch(() => {})
      .finally(() => setAvailableLoading(false));
  }, []);

  // Ctrl/Cmd+F → focus search; Esc → clear search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "f" && parsedLines.length > 0) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
      if (
        e.key === "Escape" &&
        document.activeElement === searchInputRef.current
      ) {
        setSearch("");
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [parsedLines.length]);

  // ── chunk batching ────────────────────────────────────────────────────────

  /**
   * Parse all complete lines sitting in the buffer and append them to state.
   * Incomplete trailing text (no newline yet) stays in incompleteLineRef.
   */
  const flushBuffer = useCallback(() => {
    const text = incompleteLineRef.current + chunkBufferRef.current;
    chunkBufferRef.current = "";
    if (!text) return;

    const parts = text.split("\n");
    // Last element may be an incomplete line (no trailing \n yet)
    incompleteLineRef.current = parts[parts.length - 1];
    const completeLines = parts.slice(0, -1);

    if (completeLines.length === 0) return;

    const newLines = completeLines.map(parseLine);
    setParsedLines((prev) => [...prev, ...newLines]);
  }, []);

  // ── stream handlers ───────────────────────────────────────────────────────

  const handleFetch = useCallback(async () => {
    if (streaming) return;
    if (!date || !hour) {
      toast.error("Please select a date and hour");
      return;
    }

    setParsedLines([]);
    setSearch("");
    chunkBufferRef.current = "";
    incompleteLineRef.current = "";
    setStreaming(true);
    setAutoScroll(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    // Flush accumulated chunks to state every 100 ms instead of on every chunk
    flushTimerRef.current = setInterval(flushBuffer, 100);

    try {
      await streamLogs(
        { date, hour, type, files },
        (chunk) => { chunkBufferRef.current += chunk; },
        ctrl.signal
      );
    } catch (err: any) {
      if (err.name !== "AbortError")
        toast.error(err.message || "Failed to load logs");
    } finally {
      if (flushTimerRef.current) {
        clearInterval(flushTimerRef.current);
        flushTimerRef.current = null;
      }

      // Flush all buffered complete lines (handles the case where the stream
      // finished before the first 100ms tick ever fired — e.g. a 3MB file
      // that arrives in one shot would otherwise be treated as 1 line).
      flushBuffer();

      // After flushBuffer, incompleteLineRef holds only a true trailing fragment
      // (a line with no terminating \n). Emit it as the final line.
      const trailing = incompleteLineRef.current;
      incompleteLineRef.current = "";
      if (trailing.trim()) {
        setParsedLines((prev) => [...prev, parseLine(trailing)]);
      }

      setStreaming(false);
      abortRef.current = null;
    }
  }, [date, hour, type, files, streaming, flushBuffer]);

  const handleStop = () => abortRef.current?.abort();

  const handleClear = () => {
    setParsedLines([]);
    setSearch("");
    chunkBufferRef.current = "";
    incompleteLineRef.current = "";
  };

  const handleDownload = () => {
    if (parsedLines.length === 0) return;
    const content = parsedLines.map((l) => l.raw).join("\n");
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `logs-${date}-${hour}-${type}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const prevMatch = () =>
    setMatchIndex((i) => (i - 1 + matchCount) % matchCount);
  const nextMatch = () => setMatchIndex((i) => (i + 1) % matchCount);

  // ── derived ───────────────────────────────────────────────────────────────

  const hoursForDate = available.find((a) => a.date === date)?.hours ?? [];
  const hasLogs = parsedLines.length > 0;
  const activeGlobalIdx = allMatches[matchIndex]?.index ?? -1;
  const totalSizeKb = (
    parsedLines.reduce((acc, l) => acc + l.raw.length + 1, 0) / 1024
  ).toFixed(1);

  // ── JSX ───────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">System Logs</h1>
        <p className="text-gray-600 mt-1">
          Browse server logs by date and hour. Recent logs (last 3 days) are
          served from local storage; older logs are fetched and decompressed
          from S3.
        </p>
      </div>

      {/* Filter card */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">Filters</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date
            </label>
            <input
              type="date"
              value={date}
              max={todayStr()}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {hoursForDate.length > 0 && (
              <p className="mt-1 text-xs text-green-600">
                Local hours: {hoursForDate.join(", ")}
              </p>
            )}
          </div>

          {/* Hour */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Hour (24-hour)
            </label>
            <select
              value={hour}
              onChange={(e) => setHour(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}:00 – {h}:59{hoursForDate.includes(h) ? " ✓" : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Log Type
            </label>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { value: "combined",   label: "Combined",   active: "bg-blue-600 text-white",   dot: "bg-blue-400"   },
                  { value: "error",      label: "Error",      active: "bg-red-600 text-white",    dot: "bg-red-400"    },
                  { value: "exceptions", label: "Exceptions", active: "bg-orange-500 text-white", dot: "bg-orange-400" },
                  { value: "rejections", label: "Rejections", active: "bg-purple-600 text-white", dot: "bg-purple-400" },
                ] as const
              ).map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    type === t.value
                      ? `${t.active} border-transparent`
                      : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <span className={`inline-block w-1.5 h-1.5 rounded-full ${type === t.value ? "bg-white" : t.dot}`} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Files */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Max Files (1–50)
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={files}
              onChange={(e) =>
                setFiles(Math.min(50, Math.max(1, Number(e.target.value))))
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 mt-5">
          <button
            type="button"
            onClick={handleFetch}
            disabled={streaming}
            className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Terminal size={16} />
            {streaming ? "Streaming…" : "Fetch Logs"}
          </button>

          {streaming && (
            <button
              type="button"
              onClick={handleStop}
              className="flex items-center gap-2 px-4 py-2 bg-red-100 text-red-700 text-sm font-medium rounded-lg hover:bg-red-200 transition-colors"
            >
              <StopCircle size={16} />
              Stop
            </button>
          )}

          {hasLogs && !streaming && (
            <>
              <button
                type="button"
                onClick={handleFetch}
                className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors"
              >
                <RefreshCw size={16} />
                Refresh
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors"
              >
                <Download size={16} />
                Download
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors"
              >
                <Trash2 size={16} />
                Clear
              </button>
            </>
          )}

          <div className="ml-auto flex items-center gap-2">
            <input
              id="autoscroll"
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="rounded border-gray-300"
            />
            <label
              htmlFor="autoscroll"
              className="text-sm text-gray-600 select-none"
            >
              Auto-scroll
            </label>
          </div>
        </div>
      </div>

      {/* Available local dates */}
      {available.length > 0 && !availableLoading && (
        <div className="bg-white rounded-xl shadow p-4">
          <p className="text-sm font-medium text-gray-700 mb-2">
            Dates available in local storage
          </p>
          <div className="flex flex-wrap gap-2">
            {available.map((a) => (
              <button
                key={a.date}
                type="button"
                onClick={() => setDate(a.date)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  date === a.date
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-gray-700 border-gray-300 hover:border-blue-400"
                }`}
              >
                {a.date}
                <span className="ml-1 text-gray-400 text-[10px]">
                  ({a.hours.length}h)
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Log viewer */}
      <div className="bg-gray-900 rounded-xl shadow overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-3 px-4 py-2 bg-gray-800 border-b border-gray-700">
          {/* Left: path + live dot */}
          <div className="flex items-center gap-2 text-gray-400 text-sm shrink-0">
            <Terminal size={14} />
            <span>
              {date} / {hour}:00 / {type}
            </span>
            {streaming && (
              <span className="flex items-center gap-1 text-green-400">
                <span className="inline-block w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                live
              </span>
            )}
          </div>

          {/* Search bar */}
          {hasLogs && (
            <div className="flex items-center gap-1">
              <div className="relative flex items-center">
                <Search
                  size={13}
                  className="absolute left-2 text-gray-500 pointer-events-none"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.shiftKey ? prevMatch() : nextMatch();
                    }
                  }}
                  placeholder="Search… (Ctrl+F)"
                  className="pl-7 pr-7 py-1 w-52 rounded bg-gray-700 text-gray-100 text-xs placeholder-gray-500 border border-gray-600 focus:outline-none focus:border-blue-500"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2 text-gray-500 hover:text-gray-300"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {search && (
                <>
                  <span className="text-xs text-gray-400 shrink-0 min-w-13 text-center">
                    {matchCount === 0
                      ? "no match"
                      : `${matchIndex + 1} / ${matchCount}`}
                  </span>
                  <button
                    type="button"
                    onClick={prevMatch}
                    disabled={matchCount === 0}
                    title="Previous (Shift+Enter)"
                    className="p-1 rounded text-gray-400 hover:text-gray-100 hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={nextMatch}
                    disabled={matchCount === 0}
                    title="Next (Enter)"
                    className="p-1 rounded text-gray-400 hover:text-gray-100 hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronDown size={14} />
                  </button>
                </>
              )}
            </div>
          )}

          {/* Line count + size */}
          {hasLogs && !search && (
            <span className="text-gray-500 text-xs shrink-0 ml-auto">
              {parsedLines.length.toLocaleString()} lines · {totalSizeKb} KB
            </span>
          )}
        </div>

        {/* Content — virtualised log viewer */}
        <div
          ref={logBoxRef}
          className="h-[60vh] overflow-y-auto p-4 font-mono text-xs text-gray-100 leading-relaxed"
          onScroll={(e) => {
            const el = e.currentTarget;
            const atBottom =
              el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            setAutoScroll(atBottom);
          }}
        >
          {!hasLogs ? (
            <span className="text-gray-500">
              {streaming
                ? "Loading…"
                : "Select filters above and click Fetch Logs to view log content."}
            </span>
          ) : (
            <div
              style={{
                height: rowVirtualizer.getTotalSize(),
                position: "relative",
              }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const line = parsedLines[virtualRow.index];
                const rowMatchList = lineMatches.get(virtualRow.index) ?? [];
                return (
                  <div
                    key={virtualRow.key}
                    data-index={virtualRow.index}
                    ref={rowVirtualizer.measureElement}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className="whitespace-pre-wrap break-all py-px"
                  >
                    {line.segments.length === 0 ? (
                      // empty line — preserve vertical space
                      <span className="text-gray-700">&#8203;</span>
                    ) : (
                      renderLineSegments(
                        line.segments,
                        rowMatchList,
                        activeGlobalIdx
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
