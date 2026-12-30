"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useNotificationStore } from "@/store/notification/notification.store";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  AlertCircle,
  Clock,
  Info,
  CheckCircle,
  ChevronRight,
  CheckCheck,
  XCircle,
  AlertTriangle,
  MessageSquare,
  Calendar,
  UserPlus,
  Mail,
  Check,
  Eye,
  BellOff,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export default function NotificationsPage() {
  const {
    notifications,
    isLoading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
  } = useNotificationStore();
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread" | "read">("all");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const toggleExpand = (id: string, isRead: boolean) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        if (!isRead) markAsRead(id);
      }
      return next;
    });
  };

  const handleNotificationClick = async (notification: any) => {
    if (!notification.isRead) {
      await markAsRead(notification.id);
    }
    const redirectUrl = notification.metadata?.redirectUrl;
    if (redirectUrl) {
      router.push(redirectUrl);
    } else {
      toggleExpand(notification.id, notification.isRead);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const getNotificationIcon = (
    isRead: boolean,
    type: string,
    priority: string,
  ) => {
    // Different icons for read vs unread
    if (isRead) {
      // For read notifications, use a checkmark or eye icon to indicate seen
      // You can choose which one you prefer:

      // Option 1: Check circle (indicates done/read)
      return <CheckCircle className="h-5 w-5 text-gray-400" />;

      // Option 2: Eye icon (indicates seen)
      // return <Eye className="h-5 w-5 text-gray-400" />;

      // Option 3: Bell with slash (indicates no longer active)
      // return <BellOff className="h-5 w-5 text-gray-400" />;

      // Option 4: Simple check
      // return <Check className="h-5 w-5 text-gray-400" />;
    } else {
      // Unread notifications use mail icon
      return <Mail className="h-5 w-5 text-blue-500" />;
    }
  };

  const getPriorityStyles = (priority: string) => {
    switch (priority) {
      case "high":
        return {
          badge: "bg-red-50 text-red-700 border-red-200",
          dot: "bg-red-500",
        };
      case "medium":
        return {
          badge: "bg-yellow-50 text-yellow-700 border-yellow-200",
          dot: "bg-yellow-500",
        };
      default:
        return {
          badge: "bg-blue-50 text-blue-700 border-blue-200",
          dot: "bg-blue-500",
        };
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === "unread") return !n.isRead;
    if (filter === "read") return n.isRead;
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const readCount = notifications.filter((n) => n.isRead).length;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 py-6">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          {/* Simple header matching profile page */}
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-gray-900">
              Notifications
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Stay updated with your latest activities
            </p>
          </div>

          {/* Filter tabs skeleton */}
          <div className="flex gap-2 mb-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-9 w-20 bg-gray-200 rounded-lg animate-pulse"
              />
            ))}
          </div>

          {/* Notifications list skeleton */}
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="bg-white rounded-lg border border-gray-200 p-5"
              >
                <div className="flex gap-4">
                  <div className="h-10 w-10 bg-gray-200 rounded-lg animate-pulse" />
                  <div className="flex-1">
                    <div className="flex items-start justify-between mb-2">
                      <div className="h-5 w-48 bg-gray-200 rounded animate-pulse" />
                      <div className="h-4 w-20 bg-gray-200 rounded animate-pulse" />
                    </div>
                    <div className="h-4 w-full bg-gray-200 rounded animate-pulse mb-2" />
                    <div className="h-3 w-32 bg-gray-200 rounded animate-pulse" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Simple header matching profile page */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">
              Notifications
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Stay updated with your latest activities
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={() => markAllAsRead()}
              className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:text-gray-900 bg-white rounded-lg border border-gray-200 hover:border-gray-300 transition-colors"
            >
              <CheckCheck className="h-4 w-4" />
              Mark all as read
            </button>
          )}
        </div>

        {/* Filter tabs - matching the design in your screenshot */}
        <div className="flex items-center gap-2 mb-6">
          <button
            onClick={() => setFilter("all")}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${filter === "all"
              ? "bg-blue-600 text-white"
              : "bg-white text-gray-600 hover:text-gray-900 border border-gray-200 hover:border-gray-300"
              }`}
          >
            All
            {notifications.length > 0 && (
              <span
                className={`ml-2 text-xs ${filter === "all"
                  ? "bg-blue-500 text-white"
                  : "bg-gray-200 text-gray-700"
                  } px-1.5 py-0.5 rounded-full`}
              >
                {notifications.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setFilter("unread")}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors relative ${filter === "unread"
              ? "bg-blue-600 text-white"
              : "bg-white text-gray-600 hover:text-gray-900 border border-gray-200 hover:border-gray-300"
              }`}
          >
            Unread
            {unreadCount > 0 && (
              <span
                className={`ml-2 text-xs ${filter === "unread"
                  ? "bg-blue-500"
                  : "bg-gray-200 text-gray-700"
                  } px-1.5 py-0.5 rounded-full`}
              >
                {unreadCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setFilter("read")}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${filter === "read"
              ? "bg-blue-600 text-white"
              : "bg-white text-gray-600 hover:text-gray-900 border border-gray-200 hover:border-gray-300"
              }`}
          >
            Read
            {readCount > 0 && (
              <span
                className={`ml-2 text-xs ${filter === "read"
                  ? "bg-blue-500"
                  : "bg-gray-200 text-gray-700"
                  } px-1.5 py-0.5 rounded-full`}
              >
                {readCount}
              </span>
            )}
          </button>
        </div>

        {/* Notifications list */}
        {filteredNotifications.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
            <div className="flex flex-col items-center">
              <div className="h-16 w-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <Bell className="h-8 w-8 text-gray-400" />
              </div>
              <h3 className="text-base font-medium text-gray-900 mb-1">
                {filter === "all"
                  ? "No notifications yet"
                  : filter === "unread"
                    ? "No unread notifications"
                    : "No read notifications"}
              </h3>
              <p className="text-sm text-gray-500">
                {filter === "all"
                  ? "When you get notifications, they'll appear here"
                  : filter === "unread"
                    ? "You've caught up with all your notifications"
                    : "You haven't marked any notifications as read yet"}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotifications.map((notification) => {
              const priorityStyles = getPriorityStyles(notification.priority);

              return (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={`
                    bg-white rounded-lg border transition-all cursor-pointer
                    hover:shadow-md hover:border-gray-300
                    ${!notification.isRead
                      ? "border-l-4 border-l-blue-500 shadow-sm"
                      : "border-gray-200 opacity-80 hover:opacity-100"
                    }
                    ${expandedIds.has(notification.id) ? "ring-1 ring-blue-100" : ""}
                  `}
                >
                  <div className="p-5">
                    <div className="flex gap-4">
                      {/* Icon with priority dot */}
                      <div className="relative">
                        <div
                          className={`
                          h-10 w-10 rounded-lg flex items-center justify-center
                          ${!notification.isRead ? "bg-blue-50" : "bg-gray-50"}
                        `}
                        >
                          {getNotificationIcon(
                            notification.isRead,
                            notification.type,
                            notification.priority,
                          )}
                        </div>
                        {!notification.isRead && (
                          <span
                            className={`
                            absolute -top-1 -right-1 h-3 w-3 rounded-full
                            ${priorityStyles.dot}
                          `}
                          />
                        )}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <h3
                                className={`
                                text-sm
                                ${!notification.isRead ? "font-semibold text-gray-900" : "font-medium text-gray-700"}
                              `}
                              >
                                {notification.title}
                              </h3>
                              <span
                                className={`
                                text-[10px] font-medium px-2 py-0.5 rounded-full border
                                ${priorityStyles.badge}
                              `}
                              >
                                {notification.priority.charAt(0).toUpperCase() +
                                  notification.priority.slice(1)}
                              </span>
                            </div>

                            {notification.metadata?.approverName && (
                              <p className="text-xs font-semibold text-blue-600 uppercase tracking-tight mb-1">
                                Approver: {notification.metadata.approverName}
                              </p>
                            )}

                            <p className="text-sm text-gray-600 mb-2 whitespace-pre-line">
                              {notification.isRead || expandedIds.has(notification.id)
                                ? notification.message
                                : notification.message.split(" ").slice(0, 3).join(" ") + (notification.message.split(" ").length > 3 ? "..." : "")}
                            </p>

                            {(notification.isRead || expandedIds.has(notification.id)) &&
                              Array.isArray(notification.metadata?.participants) &&
                              notification.metadata.participants.length > 0 && (
                                <div className="mb-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700 space-y-1.5">
                                  <p className="font-semibold text-slate-900">
                                    Candidate / Employee Details ({notification.metadata.participants.length})
                                  </p>
                                  <div className="space-y-1">
                                    {notification.metadata.participants.map((p: any, idx: number) => (
                                      <div
                                        key={`${p.requestId || idx}`}
                                        className="rounded border border-slate-200/80 bg-white px-2.5 py-1.5"
                                      >
                                        <span className="font-semibold text-slate-900">{p.fullName}</span>
                                        {(p.employeeIdCode || p.employeeNo) && (
                                          <span className="text-slate-500"> · ID: {p.employeeIdCode || p.employeeNo}</span>
                                        )}
                                        <span className="text-slate-500">
                                          {" "}· {p.recordKind} · {p.localOrExpat} · {p.inductionType}
                                        </span>
                                        <div className="text-[11px] text-slate-500">
                                          {[
                                            `${p.divisionName} / ${p.subdivisionName}`,
                                            p.designation,
                                            p.nicOrPassport ? `NIC/Passport: ${p.nicOrPassport}` : null,
                                            p.email,
                                            p.contactNumber,
                                            p.dueDate ? `Due: ${p.dueDate}` : null,
                                          ]
                                            .filter(Boolean)
                                            .join(" · ")}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                            <div className="flex items-center gap-3 text-xs text-gray-400">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5" />
                                {formatDistanceToNow(
                                  new Date(notification.createdAt),
                                  {
                                    addSuffix: true,
                                  },
                                )}
                              </span>
                              {notification.candidateName && (
                                <>
                                  <span>•</span>
                                  <span className="text-gray-500">
                                    {notification.candidateName}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Expansion arrow */}
                          <div className="flex-shrink-0 mt-1">
                            {expandedIds.has(notification.id) ? (
                              <ChevronUp className="h-5 w-5 text-blue-500" />
                            ) : (
                              <ChevronDown className={`h-5 w-5 ${!notification.isRead ? "text-gray-600" : "text-gray-400"}`} />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Summary footer - matching profile page style */}
        {notifications.length > 0 && (
          <div className="mt-6 pt-4 border-t border-gray-200">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">
                Showing {filteredNotifications.length} of {notifications.length}{" "}
                notifications
              </span>
              {unreadCount > 0 && (
                <span className="text-blue-600 font-medium">
                  {unreadCount} unread
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
