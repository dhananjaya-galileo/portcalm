"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, FileBarChart, Loader2, Pencil, Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  createSavedCustomReport,
  deleteSavedCustomReport,
  getSavedCustomReports,
  type SavedCustomReport,
} from "@/api/custom-reports";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ui } from "./styles";

const DATASET_LABELS: Record<string, string> = {
  WORK_ITEMS: "Work Items",
  EMPLOYEES: "Employees",
};

function formatDateTime(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "Name (copy)", "Name (copy 2)", … — the first one not already taken. */
function copyName(name: string, taken: Set<string>) {
  const base = `${name} (copy`;
  for (let i = 1; ; i++) {
    const candidate = i === 1 ? `${base})` : `${base} ${i})`;
    if (!taken.has(candidate.toLowerCase())) return candidate.slice(0, 120);
  }
}

/** The analyst's own saved custom reports ("My Reports"). */
export default function CustomReportsList({ basePath }: { basePath: string }) {
  const router = useRouter();
  const [reports, setReports] = useState<SavedCustomReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SavedCustomReport | null>(null);

  // State is only set once the request settles, so this is safe to call from an effect.
  const fetchReports = useCallback(
    () =>
      getSavedCustomReports()
        .then((rs) => {
          setReports(rs);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : "Failed to load saved reports"))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  const load = () => {
    setLoading(true);
    return fetchReports();
  };

  const duplicate = async (report: SavedCustomReport) => {
    setBusyId(report.id);
    try {
      const taken = new Set(reports.map((r) => r.name.toLowerCase()));
      const copy = await createSavedCustomReport(copyName(report.name, taken), report.config);
      toast.success(`Saved as "${copy.name}"`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to duplicate report");
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    const report = toDelete;
    setToDelete(null);
    setBusyId(report.id);
    try {
      await deleteSavedCustomReport(report.id);
      toast.success(`Deleted "${report.name}"`);
      setReports((rs) => rs.filter((r) => r.id !== report.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete report");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Custom Reports</h1>
          <p className="mt-1 text-sm text-gray-500">
            Build your own reports — pick columns, filter, group and sort — then save them to run again on live data.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className={ui.outlineBtn} onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button asChild className={ui.primaryBtn}>
            <Link href={`${basePath}/new`}>
              <Plus className="mr-2 h-4 w-4" />
              New Report
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      )}

      <div className={`${ui.card} overflow-hidden`}>
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading saved reports…
          </div>
        ) : reports.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <FileBarChart className="h-10 w-10 text-gray-300" />
            <div>
              <p className="font-medium text-gray-900">No saved reports yet</p>
              <p className="text-sm text-gray-500">Create one to see it here.</p>
            </div>
            <Button asChild size="sm" className={ui.primaryBtn}>
              <Link href={`${basePath}/new`}>
                <Plus className="mr-2 h-4 w-4" />
                New Report
              </Link>
            </Button>
          </div>
        ) : (
          <Table>
            <TableHeader className="bg-gray-50">
              <TableRow className="border-gray-200 hover:bg-gray-50">
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-gray-500">Report Name</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wide text-gray-500">Data</TableHead>
                <TableHead className="hidden text-xs font-semibold uppercase tracking-wide text-gray-500 md:table-cell">
                  Columns
                </TableHead>
                <TableHead className="hidden text-xs font-semibold uppercase tracking-wide text-gray-500 md:table-cell">
                  Last Updated
                </TableHead>
                <TableHead className="text-right text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.map((r) => (
                <TableRow key={r.id} className="border-gray-100 hover:bg-gray-50">
                  <TableCell className="font-medium">
                    <Link href={`${basePath}/${r.id}`} className="text-blue-700 hover:underline">
                      {r.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge className="border-blue-200 bg-blue-50 font-medium text-blue-700">
                      {DATASET_LABELS[r.dataset] ?? r.dataset}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-gray-600">{r.config.columns.length}</TableCell>
                  <TableCell className="hidden md:table-cell text-gray-600">{formatDateTime(r.updatedAt)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-blue-200 bg-white text-blue-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
                        onClick={() => router.push(`${basePath}/${r.id}?run=1`)}
                      >
                        <Play className="mr-1 h-3.5 w-3.5" /> Run
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Edit"
                        className={ui.ghostBtn}
                        onClick={() => router.push(`${basePath}/${r.id}`)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Duplicate"
                        className={ui.ghostBtn}
                        disabled={busyId === r.id}
                        onClick={() => void duplicate(r)}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Delete"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        disabled={busyId === r.id}
                        onClick={() => setToDelete(r)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent className="border-gray-200 bg-white sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-900">Delete this report?</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-600">
              &ldquo;{toDelete?.name}&rdquo; will be removed from your saved reports. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={ui.outlineBtn}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => void confirmDelete()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
