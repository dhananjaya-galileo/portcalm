"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, FileText, Loader2, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/utils/downloadBlob";

/** Today (YYYY-MM-DD) in the timezone the backend reports group by. */
export function reportTodayKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Report filters that stay applied across visits until the user clears
 * them. `loaded` is false until the saved filters have been read, so pages
 * don't fire a request with the defaults first.
 */
export function usePersistedFilters<T extends object>(storageKey: string, defaults: T) {
  const [filters, setFilters] = useState<T>(defaults);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) setFilters({ ...defaults, ...JSON.parse(raw) });
    } catch {
      // Fall back to defaults.
    }
    setLoaded(true);
    // Only on mount — defaults are a fresh object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(filters));
    } catch {
      // Persistence is a convenience only.
    }
  }, [storageKey, filters, loaded]);

  return { filters, setFilters, loaded };
}

/**
 * Keeps URL-query filters (the shared list views keep theirs in the URL)
 * applied until cleared: every change is saved, and arriving on the page
 * with no query (e.g. from the sidebar) restores the last one. Clearing the
 * filters empties the URL, which is saved too, so nothing comes back.
 */
export function usePersistUrlQuery(storageKey: string) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const restored = useRef(false);

  useEffect(() => {
    if (!restored.current) {
      restored.current = true;
      if (!query) {
        try {
          const saved = window.localStorage.getItem(storageKey);
          if (saved) router.replace(`${pathname}?${saved}`);
        } catch {
          // Persistence is a convenience only.
        }
        return;
      }
    }
    try {
      window.localStorage.setItem(storageKey, query);
    } catch {
      // Persistence is a convenience only.
    }
  }, [query, pathname, router, storageKey]);

  return searchParams;
}

/** Refresh + (optional) PDF + Excel buttons shared by the Client Service pages. */
export function ReportActions({
  loading,
  canExport,
  onRefresh,
  exportFile,
  filePrefix,
  showRefresh = true,
}: {
  loading: boolean;
  canExport: boolean;
  onRefresh: () => void;
  /** False when the page's own view already renders a Refresh button. */
  showRefresh?: boolean;
  /** Omit for pages with no download. */
  exportFile?: (format: "xlsx" | "pdf") => Promise<Blob>;
  filePrefix: string;
}) {
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);

  const handleDownload = async (format: "xlsx" | "pdf") => {
    if (!exportFile) return;
    setExporting(format);
    try {
      const blob = await exportFile(format);
      downloadBlob(blob, `${filePrefix}_${reportTodayKey()}.${format}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to download report");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {showRefresh && (
        <Button variant="outline" className="gap-2" onClick={onRefresh} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      )}
      {exportFile && (
        <>
      <Button
        variant="outline"
        className="gap-2"
        onClick={() => handleDownload("pdf")}
        disabled={!!exporting || !canExport}
      >
        {exporting === "pdf" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <FileText className="h-4 w-4" />
        )}
        PDF
      </Button>
      <Button
        className="gap-2"
        onClick={() => handleDownload("xlsx")}
        disabled={!!exporting || !canExport}
      >
        {exporting === "xlsx" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        Excel
      </Button>
        </>
      )}
    </div>
  );
}
