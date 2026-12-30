"use client";

import { useState, useEffect, useCallback } from "react";
import {
  UserCheck,
  Loader2,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  Building,
  CheckCircle,
  Clock,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  getDivisionHeadJoinedCandidates,
  confirmDivisionHeadJoined,
  type DivisionHeadJoinedCandidate,
} from "@/api/division-head";

const PER_PAGE = 10;

export default function DivisionHeadJoinedCandidatesPage() {
  const [rows, setRows] = useState<DivisionHeadJoinedCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDivisionHeadJoinedCandidates({
        page: currentPage,
        limit: PER_PAGE,
        search: search.trim() || undefined,
      });
      if (res?.success) {
        setRows(res.data.items);
        setTotalPages(res.data.totalPages);
        setTotalItems(res.data.total);
      }
    } catch {
      toast.error("Failed to load joined candidates");
    } finally {
      setLoading(false);
    }
  }, [currentPage, search]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  const handleConfirm = async (candidateId: string) => {
    setConfirmingId(candidateId);
    try {
      await confirmDivisionHeadJoined(candidateId);
      toast.success("Candidate confirmed. HRBP has been notified.");
      await fetchRows();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to confirm candidate");
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-lg bg-emerald-100 flex items-center justify-center">
              <UserCheck className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Joined Candidates
              </h1>
              <p className="text-gray-600 text-sm mt-1">
                Candidates marked joined by Division ER — confirm to route them to HRBP.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search by name, email, division..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-9"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-lg"
              onClick={fetchRows}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Division</TableHead>
                <TableHead>Joining Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-slate-400">
                    Loading...
                  </TableCell>
                </TableRow>
              )}
              {!loading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-slate-400">
                    No joined candidates found.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium text-gray-900">{row.name}</TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 text-xs text-gray-600">
                        <Mail className="h-3.5 w-3.5 text-gray-400" />
                        {row.email}
                      </div>
                      {row.contactNumber && (
                        <div className="flex items-center gap-1.5 text-xs text-gray-600">
                          <Phone className="h-3.5 w-3.5 text-gray-400" />
                          {row.contactNumber}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-gray-700">
                    {row.designation?.title ?? "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5 text-xs text-gray-600">
                      <Building className="h-3.5 w-3.5 text-gray-400" />
                      {row.divisionName ?? row.divisionCode}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-gray-700">
                    {row.joiningDate
                      ? new Date(row.joiningDate).toLocaleDateString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {row.divisionHeadConfirmed ? (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle className="h-3 w-3" /> Confirmed
                      </Badge>
                    ) : (
                      <Badge className="gap-1 border-amber-200 bg-amber-100 text-amber-800">
                        <Clock className="h-3 w-3" /> Pending
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {!row.divisionHeadConfirmed ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 rounded-lg border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        disabled={confirmingId === row.id}
                        onClick={() => handleConfirm(row.id)}
                      >
                        {confirmingId === row.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5" />
                        )}
                        Confirm
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3">
            <span className="text-sm text-slate-600">
              {totalItems} candidate{totalItems === 1 ? "" : "s"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1 rounded-lg"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="min-w-[100px] text-center text-sm text-slate-600">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="gap-1 rounded-lg"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
