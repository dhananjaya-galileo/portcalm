"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  Plane,
  Calendar,
  AlertTriangle,
  User,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getHrbpArrivals,
  confirmHrbpArrival,
  rejectHrbpArrival,
} from "@/api/division-er";

type ArrivedPerson = {
  id: string;
  fullName: string;
  email: string | null;
  passportNumber: string | null;
  nationality: string | null;
  designation: string | null;
  flightNumber: string | null;
  arrivalDateTime: string | null;
  healthCheckAppointment: string | null;
  healthCheckAppointmentTime: string | null;
  arrivalStatus: string | null;
  hrbpConfirmed?: boolean | null;
  hrbpRejectionReason?: string | null;
  scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  divisionCode: string | null;
  subdivisionCode: string | null;
};

export default function HrbpArrivalsPage() {
  const [data, setData] = useState<ArrivedPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Reject dialog
  const [rejectDialog, setRejectDialog] = useState<{
    open: boolean;
    person: ArrivedPerson | null;
    reason: string;
  }>({
    open: false,
    person: null,
    reason: "",
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = (await getHrbpArrivals({
        search: search.trim() || undefined,
        status: statusFilter,
      })) as { success: boolean; data: ArrivedPerson[] };
      if (res?.success && Array.isArray(res.data)) {
        setData(res.data);
      } else if (Array.isArray(res)) {
        setData(res as any);
      } else {
        setData([]);
      }
    } catch {
      toast.error("Failed to load arrivals queue");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredData = useMemo(() => {
    return data.filter((row) => {
      if (statusFilter === "CONFIRMED") return !!row.hrbpConfirmed;
      if (statusFilter === "REJECTED") return !row.hrbpConfirmed && !!row.hrbpRejectionReason;
      if (statusFilter === "PENDING") return !row.hrbpConfirmed && !row.hrbpRejectionReason;
      return true;
    });
  }, [data, statusFilter]);

  const handleConfirm = async (person: ArrivedPerson) => {
    setActionLoadingId(person.id);
    try {
      const res = (await confirmHrbpArrival(person.id, person.scope)) as any;
      if (res?.success) {
        toast.success(`Arrival confirmed for ${person.fullName}`);
        fetchData();
      } else {
        toast.error(res?.message || "Failed to confirm arrival");
      }
    } catch {
      toast.error("Failed to confirm arrival");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectDialog.person) return;
    if (!rejectDialog.reason.trim()) {
      toast.error("Rejection reason is mandatory");
      return;
    }
    setActionLoadingId(rejectDialog.person.id);
    try {
      const res = (await rejectHrbpArrival(
        rejectDialog.person.id,
        rejectDialog.reason.trim(),
        rejectDialog.person.scope,
      )) as any;
      if (res?.success) {
        toast.success(`Arrival rejected for ${rejectDialog.person.fullName}. Reopened for Division ER.`);
        setRejectDialog({ open: false, person: null, reason: "" });
        fetchData();
      } else {
        toast.error(res?.message || "Failed to reject arrival");
      }
    } catch {
      toast.error("Failed to reject arrival");
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatDate = (val?: string | null) => {
    if (!val) return "-";
    const d = new Date(val);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatDateTime = (val?: string | null) => {
    if (!val) return "-";
    const d = new Date(val);
    if (isNaN(d.getTime())) return "-";
    return `${d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })} ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <Plane className="h-6 w-6 text-blue-600" />
            Arrival Confirmations (HRBP)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Review and confirm physical arrivals recorded by Division ER. Expatriate official Date of Joining (DOJ) automatically synchronizes with Health Check appointment.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={fetchData}
          disabled={loading}
          className="gap-2 shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by name, email, or passport..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-10"
          />
        </div>
        <div className="flex items-center gap-2">
          {["ALL", "PENDING", "CONFIRMED", "REJECTED"].map((st) => (
            <Button
              key={st}
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              onClick={() => setStatusFilter(st)}
              className={statusFilter === st ? "bg-blue-600 hover:bg-blue-700" : ""}
            >
              {st === "ALL" ? "All Arrivals" : st.charAt(0) + st.slice(1).toLowerCase()}
            </Button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="font-semibold text-slate-700">Candidate / Employee</TableHead>
              <TableHead className="font-semibold text-slate-700">Passport & Country</TableHead>
              <TableHead className="font-semibold text-slate-700">Flight & Arrival</TableHead>
              <TableHead className="font-semibold text-slate-700">Actual Arrival Recorded</TableHead>
              <TableHead className="font-semibold text-slate-700">Health Check (Official DOJ)</TableHead>
              <TableHead className="font-semibold text-slate-700">HRBP Status</TableHead>
              <TableHead className="text-right font-semibold text-slate-700">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-36 text-center text-slate-500">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                    <span>Loading arrivals...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : filteredData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-36 text-center text-slate-500">
                  No arrival records found matching your filters.
                </TableCell>
              </TableRow>
            ) : (
              filteredData.map((row) => (
                <TableRow key={`${row.scope}-${row.id}`} className="hover:bg-slate-50/70">
                  <TableCell>
                    <div className="font-medium text-slate-900">{row.fullName}</div>
                    <div className="text-xs text-slate-500">{row.email || "No email"}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {row.designation || "Expatriate"} &bull; {row.divisionCode || "Division"}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium text-slate-800">{row.passportNumber || "-"}</div>
                    <div className="text-xs text-slate-500">{row.nationality || "Foreign"}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm text-slate-800 font-medium">
                      {row.flightNumber ? `Flight ${row.flightNumber}` : "Flight -"}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-semibold text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {formatDateTime(row.arrivalDateTime)}
                    </div>
                    <div className="text-xs text-slate-500">Recorded arrival</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium text-blue-700 flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-blue-600" />
                      {formatDate(row.healthCheckAppointment)}
                    </div>
                    {row.healthCheckAppointmentTime && (
                      <div className="text-xs text-slate-500">{row.healthCheckAppointmentTime}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.hrbpConfirmed ? (
                      <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                        Confirmed
                      </Badge>
                    ) : row.hrbpRejectionReason ? (
                      <div>
                        <Badge className="bg-rose-500/15 text-rose-700 border-rose-200">
                          Rejected
                        </Badge>
                        <div className="text-xs text-rose-600 max-w-[180px] truncate mt-1" title={row.hrbpRejectionReason}>
                          Reason: {row.hrbpRejectionReason}
                        </div>
                      </div>
                    ) : (
                      <Badge className="bg-amber-500/15 text-amber-700 border-amber-200">
                        Pending Confirmation
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      {!row.hrbpConfirmed && (
                        <Button
                          size="sm"
                          disabled={actionLoadingId === row.id}
                          onClick={() => handleConfirm(row)}
                          className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs rounded-lg h-8 text-xs font-medium"
                        >
                          {actionLoadingId === row.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Confirm</span>
                            </>
                          )}
                        </Button>
                      )}
                      {(!row.hrbpRejectionReason || row.hrbpConfirmed) && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actionLoadingId === row.id}
                          onClick={() =>
                            setRejectDialog({
                              open: true,
                              person: row,
                              reason: "",
                            })
                          }
                          className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800 rounded-lg h-8 text-xs font-medium"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Reject Reason Dialog */}
      <Dialog
        open={rejectDialog.open}
        onOpenChange={(open) => !actionLoadingId && setRejectDialog((p) => ({ ...p, open }))}
      >
        <DialogContent className="max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6">
          <DialogHeader className="pb-3 border-b border-slate-100">
            <DialogTitle className="text-lg font-semibold text-rose-700 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-600" />
              Reject Arrival Confirmation
            </DialogTitle>
            <DialogDescription className="text-slate-600 text-sm mt-1">
              Please specify the mandatory reason for rejecting this arrival. The request will return to Division ER with the arrival status reopened, and the Visa Team will be notified.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
              <div><strong>Person:</strong> {rejectDialog.person?.fullName}</div>
              <div><strong>Passport:</strong> {rejectDialog.person?.passportNumber || "-"}</div>
              <div><strong>Recorded Date:</strong> {formatDateTime(rejectDialog.person?.arrivalDateTime)}</div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                Mandatory Rejection Reason <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                placeholder="Explain why the arrival status is rejected (e.g. incorrect arrival date, flight delayed, employee has not reported, etc.)..."
                value={rejectDialog.reason}
                onChange={(e) => setRejectDialog((p) => ({ ...p, reason: e.target.value }))}
                className="min-h-[100px] text-sm"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-slate-100">
            <Button
              variant="outline"
              disabled={actionLoadingId === rejectDialog.person?.id}
              onClick={() => setRejectDialog({ open: false, person: null, reason: "" })}
            >
              Cancel
            </Button>
            <Button
              disabled={actionLoadingId === rejectDialog.person?.id || !rejectDialog.reason.trim()}
              onClick={handleReject}
              className="bg-rose-600 hover:bg-rose-700 text-white gap-2"
            >
              {actionLoadingId === rejectDialog.person?.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

