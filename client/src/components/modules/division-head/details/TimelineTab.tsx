import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  CheckCircle2,
  Circle,
  Flag,
  AlertTriangle,
  History,
  MessageSquare,
  XCircle,
  Clock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { sortTimelineNewestFirst } from "@/utils/onboarding-timeline";
import BatchDetailsTabs, {
  type BatchDetailsData,
} from "@/components/common/batch-details/BatchDetailsTabs";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";

interface TimelineStage {
  key: string;
  label: string;
  pendingWith: string;
  status: "done" | "current" | "upcoming";
  internal?: boolean;
  statusLabel?: string | null;
  completedAt?: string | null;
}

interface TimelineTag {
  key: string;
  label: string;
}

interface TimelineException {
  key: string;
  label: string;
  pendingWith: string;
  comment?: string | null;
}

interface OnboardingTimelineData {
  stages: TimelineStage[];
  tags: TimelineTag[];
  exception: TimelineException | null;
}

// Callers pass their own candidate shape here (division-er's ApiCandidate,
// division-head's VisaStatusTimelineCandidate, the shared OnboardingCandidateData,
// etc.) — these overlap but aren't identical (e.g. pcecBatch.status is a plain
// string in some, a literal union in others), so this stays loose and the one
// place that needs the strict shape (BatchDetailsTabs) casts at the call site.
interface TimelineTabProps {
  timeline: any[];
  data?:
  | (Record<string, unknown> & {
    onboardingTimeline?: OnboardingTimelineData | null;
  })
  | null;
}

export default function TimelineTab({ timeline = [], data }: TimelineTabProps) {
  const [showApprovalHistory, setShowApprovalHistory] = useState(false);
  const onboardingTimeline = data?.onboardingTimeline;

  if (!onboardingTimeline) {
    return (
      <div className="text-center py-12 bg-white rounded-lg border">
        <div className="mx-auto w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
          <History className="h-8 w-8 text-gray-400" />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Timeline Available
        </h3>
        <p className="text-gray-500">No onboarding timeline recorded yet.</p>
      </div>
    );
  }

  const { stages, tags, exception } = onboardingTimeline;
  const commentedTransactions = useMemo(
    () => sortTimelineNewestFirst(timeline).filter((t: any) => t.comment),
    [timeline],
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={() => setShowApprovalHistory(true)}
        >
          View Approval History
        </Button>
      </div>

      {stages.map((stage, index) => {
        const isDone = stage.status === "done";
        const isCurrent = stage.status === "current";
        return (
          <div key={stage.key} className="relative">
            <div className="flex gap-4">
              <div className="flex flex-col items-center">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center border-2 flex-shrink-0 ${
                    isDone
                      ? "border-green-600 text-green-600 bg-green-50"
                      : isCurrent
                        ? "border-indigo-600 text-indigo-600 bg-indigo-50"
                        : "border-gray-300 text-gray-300"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Circle className={`h-3 w-3 ${isCurrent ? "fill-indigo-600" : ""}`} />
                  )}
                </div>
                {index < stages.length - 1 && (
                  <div className="flex-1 w-0.5 bg-gray-200 my-2" />
                )}
              </div>

              <div
                className={`flex-1 pb-4 ${isCurrent ? "rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 -mt-1" : ""
                  }`}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-sm font-medium ${isDone
                        ? "text-gray-900"
                        : isCurrent
                          ? "text-indigo-900"
                          : "text-gray-400"
                      }`}
                  >
                    {stage.label}
                  </span>
                  {stage.internal && (
                    <Badge
                      variant="outline"
                      className="text-[10px] text-gray-500 border-gray-300"
                    >
                      Internal · PCBPO staff only
                    </Badge>
                  )}
                  {stage.statusLabel && (
                    <Badge
                      variant="outline"
                      className="text-[10px] text-indigo-600 border-indigo-300"
                    >
                      {stage.statusLabel}
                    </Badge>
                  )}
                </div>
                <p
                  className={`text-xs mt-0.5 ${isCurrent ? "text-indigo-700" : "text-gray-500"
                    }`}
                >
                  {isDone ? "Handled by" : "Pending with"}:{" "}
                  <span className="font-medium">{stage.pendingWith}</span>
                </p>
                {isDone && stage.completedAt && (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {format(new Date(stage.completedAt), "dd MMM yyyy, HH:mm")}
                  </p>
                )}
                {isCurrent && (
                  <p className="text-[11px] text-indigo-600 font-medium mt-1">
                    Current stage
                  </p>
                )}

                {isCurrent && tags.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {tags.map((tag) => (
                      <div
                        key={tag.key}
                        className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5"
                      >
                        <Flag className="h-3.5 w-3.5 text-amber-600 mt-0.5 flex-shrink-0" />
                        <span className="text-xs text-amber-800">{tag.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {exception && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-orange-600 mt-0.5 flex-shrink-0" />
            <div>
              <span className="text-[10px] font-semibold text-orange-700 uppercase tracking-wide">
                Exception
              </span>
              <p className="text-sm font-medium text-orange-900 mt-0.5">
                {exception.label}
              </p>
              <p className="text-xs text-orange-700 mt-0.5">
                Pending with: {exception.pendingWith}
              </p>
              {exception.comment && (
                <p className="text-xs text-orange-800 mt-1">{exception.comment}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {commentedTransactions.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Exception Stage (shown only off the main path)
          </p>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {commentedTransactions.map((t: any) => (
              <div key={t.id} className="rounded-lg border border-orange-200 bg-orange-50 p-4">
                <div className="flex items-start gap-2">
                  <MessageSquare className="h-4 w-4 text-orange-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-orange-900">
                      {t.action} · {t.role}
                    </p>
                    <p className="text-xs text-orange-700 mt-0.5">
                      {t.actedBy?.name ?? "—"}
                      {t.actedAt && ` · ${format(new Date(t.actedAt), "dd MMM yyyy, HH:mm")}`}
                    </p>
                    <p className="text-xs text-orange-800 mt-1">Comment: {t.comment}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog open={showApprovalHistory} onOpenChange={setShowApprovalHistory}>
        <DialogContent className="sm:max-w-[50vw] h-[70vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Approval History</DialogTitle>
          </DialogHeader>
          <ApprovalHistoryList timeline={timeline} data={data} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ApprovalHistoryList({
  timeline,
  data,
}: {
  timeline: any[];
  data?: Record<string, unknown> | null;
}) {
  const [selectedEntry, setSelectedEntry] = useState<any | null>(null);
  const sortedTimeline = useMemo(() => sortTimelineNewestFirst(timeline), [timeline]);
  const role = useAuthStore((s) => s.auth?.user?.role);
  const canViewBatchDetails = role === Role.VISA_TEAM || role === Role.VISA_TEAM_HEAD;

  if (sortedTimeline.length === 0) {
    return <p className="text-sm text-gray-500 py-6 text-center">No approval history recorded yet.</p>;
  }

  const getActionIcon = (action: string) => {
    switch (action) {
      case "APPROVED":
        return CheckCircle2;
      case "REJECTED":
        return XCircle;
      case "RETURNED":
        return Clock;
      default:
        return Clock;
    }
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case "APPROVED":
        return "text-green-600";
      case "REJECTED":
        return "text-red-600";
      case "RETURNED":
        return "text-amber-600";
      case "PENDING":
        return "text-blue-600";
      default:
        return "text-gray-600";
    }
  };

  const initials = (name?: string | null) =>
    name?.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);

  return (
    <div className="space-y-4">
      {sortedTimeline.map((t: any, index: number) => {
        const ActionIcon = getActionIcon(t.action);
        const isPendingAtVisaTeam =
          t.action === "PENDING" && String(t.role || "").toUpperCase() === "VISA_TEAM";

        return (
          <div key={t.id} className="relative">
            <div className="flex gap-4">
              <div className="flex flex-col items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${getActionColor(t.action)} border-current`}
                >
                  <ActionIcon className="h-5 w-5" />
                </div>
                {index < sortedTimeline.length - 1 && (
                  <div className="flex-1 w-0.5 bg-gray-200 my-2" />
                )}
              </div>

              <div className="flex-1 pb-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`${getActionColor(t.action)} border-current`}>
                        {t.action}
                      </Badge>
                      <span className="text-sm text-gray-500">
                        Step {t.stepOrder} • {t.role}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      {t.actedAt ? format(new Date(t.actedAt), "PPpp") : "-"}
                    </p>
                  </div>

                  {t.action !== "PENDING" && t.actedBy && (
                    <div className="flex items-center gap-2">
                      <Avatar className="h-6 w-6">
                        <AvatarFallback className="text-xs">{initials(t.actedBy.name)}</AvatarFallback>
                      </Avatar>
                      <span className="text-xs text-gray-600">{t.actedBy.name}</span>
                    </div>
                  )}
                  {t.action === "PENDING" && t.pendingWith?.length > 0 && (
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-[10px] text-gray-400 uppercase tracking-wide">
                          Pending with
                        </span>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="text-xs bg-blue-50 text-blue-600">
                              {initials(t.pendingWith[0].name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-xs text-gray-600">
                            {t.pendingWith.map((u: { name?: string | null }) => u.name ?? "-").join(", ")}
                          </span>
                        </div>
                      </div>
                      {isPendingAtVisaTeam && canViewBatchDetails && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => setSelectedEntry(t)}
                        >
                          View Details
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {t.comment && (
                  <div className="mt-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-start gap-2">
                      <MessageSquare className="h-4 w-4 text-amber-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <span className="text-xs font-medium text-amber-800 mb-1 block">COMMENT</span>
                        <p className="text-sm text-gray-900">{t.comment}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}

      <Dialog open={selectedEntry !== null} onOpenChange={(open) => !open && setSelectedEntry(null)}>
        <DialogContent className="sm:max-w-[60vw] h-[70vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Batch Details</DialogTitle>
          </DialogHeader>
          {selectedEntry && (
            <div className="space-y-6 text-sm">
              <BatchDetailsTabs data={data as BatchDetailsData | null | undefined} />

              {selectedEntry.comment != null && selectedEntry.comment !== "" && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="flex items-start gap-2">
                    <MessageSquare className="h-4 w-4 text-amber-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <span className="text-xs font-medium text-amber-800 mb-1 block">Comment</span>
                      <p className="text-gray-900">{selectedEntry.comment}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
