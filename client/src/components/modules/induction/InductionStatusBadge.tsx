"use client";

import { Badge } from "@/components/ui/badge";
import type {
  InductionAcknowledgmentStatus,
  InductionBookingStatus,
  InductionEmployeeStatus,
} from "./types";

export function downloadBlobFile(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function BookingStatusBadge({ status }: { status: InductionBookingStatus }) {
  const styles: Record<InductionBookingStatus, { label: string; className: string }> = {
    NOT_BOOKED: {
      label: "Not booked",
      className: "bg-slate-100 text-slate-700 border-slate-200",
    },
    BOOKING_REQUESTED: {
      label: "Booking requested",
      className: "bg-amber-50 text-amber-700 border-amber-200",
    },
    PENDING_CONFIRMATION: {
      label: "Pending confirmation",
      className: "bg-indigo-50 text-indigo-700 border-indigo-200",
    },
    CONFIRMED: {
      label: "Confirmed",
      className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    REASSIGNED: {
      label: "Reassigned (awaiting acceptance)",
      className: "bg-purple-50 text-purple-700 border-purple-200",
    },
    PENDING_CANCELLATION_APPROVAL: {
      label: "Pending cancellation approval",
      className: "bg-orange-50 text-orange-700 border-orange-200",
    },
  };

  const meta = styles[status] ?? {
    label: status,
    className: "bg-slate-100 text-slate-700",
  };
  return (
    <Badge variant="outline" className={`font-medium ${meta.className}`}>
      {meta.label}
    </Badge>
  );
}

export function EmployeeInductionStatusBadge({
  status,
  isOverdue,
}: {
  status: InductionEmployeeStatus;
  isOverdue?: boolean;
}) {
  if (status === "COMPLETED") {
    return (
      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
        Completed
      </Badge>
    );
  }
  return (
    <div className="flex items-center gap-1.5">
      <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-200">
        Not completed
      </Badge>
      {isOverdue && (
        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
          Overdue
        </Badge>
      )}
    </div>
  );
}

export function AcknowledgmentStatusBadge({
  status,
}: {
  status: InductionAcknowledgmentStatus;
}) {
  if (status === "ACKNOWLEDGED") {
    return (
      <Badge variant="outline" className="bg-teal-50 text-teal-700 border-teal-200">
        Acknowledged
      </Badge>
    );
  }
  if (status === "PENDING") {
    return (
      <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
        Pending ack
      </Badge>
    );
  }
  return <span className="text-xs text-slate-400">—</span>;
}
