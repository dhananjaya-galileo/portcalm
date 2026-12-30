"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ChevronRight, MessageSquare } from "lucide-react";
import { slugify } from "@/utils/slug-id";
import PaginationComponent from "./ui/PaginationComponent";

export type RecentActivityItem = {
  id: string;
  candidateId: string;
  candidateName: string;
  formStatus: string | null;
  action: string;
  role: string;
  actedBy: { id: string; name: string; email: string } | null;
  actedAt: string;
  comment?: string;
};

const ACTION_LABELS: Record<string, string> = {
  APPROVED: "Approved",
  REJECTED: "Rejected",
  RETURNED: "Returned",
  PENDING: "Pending",
  CANCELLED: "Cancelled",
};

const ACTION_COLORS: Record<string, string> = {
  APPROVED: "bg-emerald-100 text-emerald-700",
  REJECTED: "bg-rose-100 text-rose-700",
  RETURNED: "bg-amber-100 text-amber-700",
  PENDING: "bg-blue-100 text-blue-700",
  CANCELLED: "bg-gray-100 text-gray-700",
};

const STATUS_COLORS: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  RETURNED: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING: "bg-blue-50 text-blue-700 border-blue-200",
  IN_PROGRESS: "bg-indigo-50 text-indigo-700 border-indigo-200",
};

const ROLE_LABELS: Record<string, string> = {
  GM: "GM",
  SENIOR_MANAGER_HR: "Senior Manager HR",
  ONBOARDING_REVIEWER: "Onboarding Reviewer",
  ONBOARDING_APPROVER: "Onboarding Approver",
  DIVISION_HEAD: "Division Head",
  DIVISION_ER: "Division ER",
  CANDIDATE: "Candidate",
  FINANCE: "Finance",
  HCU: "HCU",
};

const MAX_VISIBLE = 5;

type Props = {
  items: RecentActivityItem[];
  onCandidateClick?: (candidateId: string, candidateName?: string) => void;
  maxItems?: number;
  showPagination?: boolean;
  defaultPerPage?: number;
  perPageOptions?: number[];
};

export default function RecentActivity({
  items,
  onCandidateClick,
  maxItems = MAX_VISIBLE,
  showPagination = false,
  defaultPerPage = 5,
  perPageOptions = [5, 10, 20],
}: Props) {
  const router = useRouter();
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(defaultPerPage);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const visibleItems = useMemo(() => {
    if (showPagination) {
      return items.slice(startIndex, startIndex + itemsPerPage);
    }
    return items.slice(0, maxItems);
  }, [items, showPagination, maxItems, startIndex, itemsPerPage]);

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value);
    setCurrentPage(1);
  };

  const handleClick = (item: RecentActivityItem) => {
    const nameParam = item.candidateName
      ? `?name=${encodeURIComponent(slugify(item.candidateName))}`
      : "";
    if (onCandidateClick) {
      onCandidateClick(item.candidateId, item.candidateName);
    } else {
      router.push(`/division-head/total/${item.candidateId}${nameParam}`);
    }
  };

  const getInitials = (name: string) =>
    name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

  const formatRole = (role: string) =>
    ROLE_LABELS[role] ?? role.replace(/_/g, " ");

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-900">Recent Activity</h2>
        {items.length > 0 && (
          <span className="text-xs font-medium px-2.5 py-0.5 bg-blue-100 text-blue-800 rounded-full">
            {items.length} updates
          </span>
        )}
      </div>

      <div className="space-y-3">
        {visibleItems.length === 0 ? (
          <p className="text-sm text-gray-500 py-3 text-center">
            No recent activity
          </p>
        ) : (
          visibleItems.map((item) => (
            <div
              key={item.id}
              onClick={() => handleClick(item)}
              className="group cursor-pointer p-4 rounded-xl border border-gray-100 hover:border-gray-200 hover:bg-gray-50 transition-all"
            >
              {/* Top row: avatar + candidate name + form status + chevron */}
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-semibold">
                  {getInitials(item.candidateName || "?")}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900 text-sm truncate">
                      {item.candidateName || "Unknown"}
                    </p>
                    {item.formStatus && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          STATUS_COLORS[item.formStatus] ??
                          "bg-gray-50 text-gray-600 border-gray-200"
                        }`}
                      >
                        {item.formStatus.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>

                  {/* Role → Action */}
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-xs text-gray-500 font-medium">
                      {formatRole(item.role)}
                    </span>
                    <span className="text-gray-300 text-xs">→</span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        ACTION_COLORS[item.action] ??
                        "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {ACTION_LABELS[item.action] ?? item.action}
                    </span>
                  </div>

                  {/* Acted by + time */}
                  {item.actedBy && (
                    <p className="text-xs text-gray-400 mt-1 truncate">
                      by{" "}
                      <span className="text-gray-600 font-medium">
                        {item.actedBy.name}
                      </span>
                      {" · "}
                      {formatDistanceToNow(new Date(item.actedAt), {
                        addSuffix: true,
                      })}
                    </p>
                  )}

                  {/* Comment */}
                  {item.comment && (
                    <div className="flex items-start gap-1.5 mt-2 text-xs text-gray-500 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
                      <MessageSquare className="h-3 w-3 text-amber-500 mt-0.5 shrink-0" />
                      <span className="line-clamp-2">{item.comment}</span>
                    </div>
                  )}
                </div>
                <ChevronRight className="h-4 w-4 text-gray-400 shrink-0 mt-1" />
              </div>
            </div>
          ))
        )}
      </div>

      {showPagination && items.length > 0 && (
        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={handleItemsPerPageChange}
          itemsPerPageOptions={perPageOptions}
          showItemsPerPage={true}
          showInfo={true}
          className="mt-4 rounded-b-2xl border-t border-gray-100"
        />
      )}
    </div>
  );
}
