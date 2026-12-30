"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Loader2, RefreshCw } from "lucide-react";

import { getInductionAuditTrail } from "@/api/induction";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatShortDate } from "./InductionStatusBadge";

export default function InductionAuditTab() {
  const [loading, setLoading] = useState(true);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [reminderLogs, setReminderLogs] = useState<any[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditLimit, setAuditLimit] = useState(15);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [reminderPage, setReminderPage] = useState(1);
  const [reminderLimit, setReminderLimit] = useState(15);
  const [reminderTotal, setReminderTotal] = useState(0);
  const [reminderTotalPages, setReminderTotalPages] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getInductionAuditTrail({
        auditPage,
        auditLimit,
        reminderPage,
        reminderLimit,
      });
      setAuditLogs(res.data?.auditLogs || []);
      setReminderLogs(res.data?.reminderLogs || []);
      setAuditTotal(res.data?.auditPagination?.total ?? res.data?.auditLogs?.length ?? 0);
      setAuditTotalPages(res.data?.auditPagination?.totalPages ?? 1);
      setReminderTotal(
        res.data?.reminderPagination?.total ?? res.data?.reminderLogs?.length ?? 0,
      );
      setReminderTotalPages(res.data?.reminderPagination?.totalPages ?? 1);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load audit trail");
    } finally {
      setLoading(false);
    }
  }, [auditPage, auditLimit, reminderPage, reminderLimit]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={loadLogs}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh Logs
        </Button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">
          Reminder & Escalation Delivery Log ({reminderTotal})
        </h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sent At</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Reminder Type</TableHead>
                <TableHead>Recipients</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reminderLogs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-xs text-slate-400">
                    No reminders logged yet for your assigned sub-divisions.
                  </TableCell>
                </TableRow>
              ) : (
                reminderLogs.map((log) => {
                  const person = log.request?.employee ?? log.request?.candidate;
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs">{formatShortDate(log.sentAt)}</TableCell>
                      <TableCell className="text-xs font-medium">
                        {person?.fullName || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[11px]">
                          {log.reminderType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {(log.recipientRoles || []).join(", ")}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            log.status === "SENT"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }
                        >
                          {log.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        {reminderTotal > 0 && (
          <PaginationComponent
            className="mt-3"
            currentPage={reminderPage}
            totalPages={reminderTotalPages}
            itemsPerPage={reminderLimit}
            totalItems={reminderTotal}
            itemsPerPageOptions={[10, 15, 25, 50]}
            onPageChange={setReminderPage}
            onItemsPerPageChange={(val) => {
              setReminderLimit(val);
              setReminderPage(1);
            }}
          />
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">
          Booking, Decision & Attendance Audit Trail ({auditTotal})
        </h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Reason / Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {auditLogs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-xs text-slate-400">
                    No audit activity recorded yet for your assigned sub-divisions. If you expected to see activity, ask your administrator to check your sub-division assignment.
                  </TableCell>
                </TableRow>
              ) : (
                auditLogs.map((log) => {
                  const person = log.request?.employee ?? log.request?.candidate;
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs">{formatShortDate(log.createdAt)}</TableCell>
                      <TableCell className="text-xs font-medium">
                        {person?.fullName || "System / Config"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[11px]">
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {log.actorName || log.actorRole || "System"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {log.reason || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        {auditTotal > 0 && (
          <PaginationComponent
            className="mt-3"
            currentPage={auditPage}
            totalPages={auditTotalPages}
            itemsPerPage={auditLimit}
            totalItems={auditTotal}
            itemsPerPageOptions={[10, 15, 25, 50]}
            onPageChange={setAuditPage}
            onItemsPerPageChange={(val) => {
              setAuditLimit(val);
              setAuditPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}
