export type NoticeStage = "FIRST" | "FINAL" | "TERMINATION";

/** Which notice stage a status belongs to, or null if the case isn't in a stage-specific state. */
export function getNoticeStage(status: string): NoticeStage | null {
  if (status.startsWith("FIRST_NOTICE")) return "FIRST";
  if (status.startsWith("FINAL_NOTICE") || status === "REGISTERED_POST_SENT") return "FINAL";
  if (status.startsWith("TERMINATION")) return "TERMINATION";
  return null;
}

export function getAbsenceStatusBadge(status: string): { label: string; className: string } {
  const map: Record<string, { label: string; className: string }> = {
    CONTACT_PENDING: {
      label: "Contact Pending",
      className: "bg-gray-50 text-gray-700 border-gray-100",
    },
    CONTACT_ATTEMPTED: {
      label: "Contact Attempted",
      className: "bg-amber-50 text-amber-700 border-amber-100",
    },
    FIRST_NOTICE_PENDING_DH_APPROVAL: {
      label: "First Notice — Pending Division Head Approval",
      className: "bg-blue-50 text-blue-700 border-blue-100",
    },
    FIRST_NOTICE_PENDING_HR_PROCESSING: {
      label: "First Notice — Pending HR Ops",
      className: "bg-blue-50 text-blue-700 border-blue-100",
    },
    FIRST_NOTICE_PENDING_GM_APPROVAL: {
      label: "First Notice — Pending GM Approval",
      className: "bg-purple-50 text-purple-700 border-purple-100",
    },
    FIRST_NOTICE_ISSUED: {
      label: "First Notice Issued",
      className: "bg-indigo-50 text-indigo-700 border-indigo-100",
    },
    FINAL_NOTICE_PENDING_DH_APPROVAL: {
      label: "Final Warning Notice — Pending Division Head Approval",
      className: "bg-orange-50 text-orange-700 border-orange-100",
    },
    FINAL_NOTICE_PENDING_HR_PROCESSING: {
      label: "Final Warning Notice — Pending HR Ops",
      className: "bg-orange-50 text-orange-700 border-orange-100",
    },
    FINAL_NOTICE_PENDING_GM_APPROVAL: {
      label: "Final Warning Notice — Pending GM Approval",
      className: "bg-purple-50 text-purple-700 border-purple-100",
    },
    FINAL_NOTICE_ISSUED: {
      label: "Final Warning Notice Issued",
      className: "bg-rose-50 text-rose-700 border-rose-100",
    },
    REGISTERED_POST_SENT: {
      label: "Registered Post Sent",
      className: "bg-rose-50 text-rose-700 border-rose-100",
    },
    TERMINATION_PENDING_HR_PROCESSING: {
      label: "Termination — Pending HR Ops",
      className: "bg-red-50 text-red-700 border-red-100",
    },
    TERMINATION_PENDING_GM_APPROVAL: {
      label: "Termination — Pending GM Approval",
      className: "bg-red-50 text-red-700 border-red-100",
    },
    CLOSED_RETURNED_TO_WORK: {
      label: "Closed — Returned to Work",
      className: "bg-emerald-50 text-emerald-700 border-emerald-100",
    },
    CLOSED_TERMINATED: {
      label: "Closed — Terminated",
      className: "bg-gray-800 text-white border-gray-800",
    },
    REJECTED_PENDING_ER_CLOSURE: {
      label: "Rejected — Pending Division ER Closure",
      className: "bg-rose-50 text-rose-700 border-rose-100",
    },
    CLOSED_REJECTED: {
      label: "Closed — Rejected",
      className: "bg-gray-500 text-white border-gray-500",
    },
  };

  return (
    map[status] ?? {
      label: status.replace(/_/g, " "),
      className: "bg-gray-50 text-gray-700 border-gray-100",
    }
  );
}

export function isCaseClosed(status: string): boolean {
  return (
    status === "CLOSED_RETURNED_TO_WORK" ||
    status === "CLOSED_TERMINATED" ||
    status === "CLOSED_REJECTED"
  );
}
