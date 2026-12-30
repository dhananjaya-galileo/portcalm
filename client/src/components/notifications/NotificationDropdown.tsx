"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  CheckCheck,
  Clock,
  AlertCircle,
  Info,
  Mail,
  MailOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useNotificationStore } from "@/store/notification/notification.store";
import { useAuthStore } from "@/store/auth/auth.store";
import { formatDistanceToNow } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";

export function NotificationDropdown() {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    fetchNotifications,
    fetchStats,
    initializeSocket,
    disconnectSocket,
  } = useNotificationStore();

  const { auth } = useAuthStore();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!auth?.user?.id) return;

    fetchNotifications();
    initializeSocket(auth.user.id);

    return () => {
      disconnectSocket();
    };
  }, [auth?.user?.id, fetchNotifications, initializeSocket, disconnectSocket]);

  const getNotificationIcon = (
    isRead: boolean,
    type: string,
    priority: string,
  ) => {
    // Use message envelope icons for all notifications
    // Different icons for read vs unread
    if (isRead) {
      return <MailOpen className="h-4 w-4 text-gray-400" />;
    } else {
      return <Mail className="h-4 w-4 text-blue-500" />;
    }
  };

  const handleMarkAllAsRead = async () => {
    await markAllAsRead();
  };

  const handleViewAll = () => {
    router.push("/notifications");
    setOpen(false);
  };

  const handleNotificationClick = async (notification: (typeof notifications)[0]) => {
    if (!notification.isRead) {
      await markAsRead(notification.id);
    }
    const url = notification.metadata?.redirectUrl;
    if (url) {
      router.push(url);
      setOpen(false);
    }
  };

  // Determine if we need scrolling (more than 3 notifications)
  const needsScrolling = notifications.length > 3;
  // Display only first 5 notifications as before
  const displayedNotifications = notifications.slice(0, 5);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-lg hover:bg-gray-100"
        >
          <Bell className="h-4 w-4 text-gray-600" />
          {unreadCount > 0 && (
            <Badge className="absolute -top-0.5 -right-0.5 h-5 w-5 rounded-full p-0 text-[10px] flex items-center justify-center bg-red-500 border border-white text-white animate-pulse">
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-96 overflow-hidden rounded-xl border border-gray-200 p-0 shadow-lg"
      >
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-gray-50 to-slate-50 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900">Notifications</span>
            {unreadCount > 0 && (
              <Badge variant="secondary" className="text-xs font-medium">
                {unreadCount} new
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50"
              onClick={handleMarkAllAsRead}
            >
              <CheckCheck className="h-3 w-3 mr-1" />
              Mark all read
            </Button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
            <Bell className="h-8 w-8 text-gray-300 mb-2" />
            <p className="text-sm text-gray-500">No notifications yet</p>
            <p className="text-xs text-gray-400 mt-1">
              We'll notify you when something arrives
            </p>
          </div>
        ) : (
          <>
            {needsScrolling ? (
              <ScrollArea className="max-h-[300px] overflow-y-auto">
                <div className="p-1">
                  {displayedNotifications.map((notification) => (
                    <div
                      key={notification.id}
                      onClick={() => handleNotificationClick(notification)}
                      className={cn(
                        "flex items-start gap-3 py-3 px-3 rounded-lg",
                        notification.metadata?.redirectUrl ? "cursor-pointer hover:bg-gray-100" : "cursor-default",
                        !notification.isRead && "bg-blue-50/50",
                      )}
                    >
                      <div className="flex-shrink-0 mt-0.5">
                        {getNotificationIcon(
                          notification.isRead,
                          notification.type,
                          notification.priority,
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={cn(
                              "text-sm",
                              !notification.isRead
                                ? "font-semibold text-gray-900"
                                : "font-medium text-gray-700",
                            )}
                          >
                            {notification.title}
                          </p>
                          {!notification.isRead && (
                            <div className="flex-shrink-0">
                              <div className="h-2 w-2 rounded-full bg-red-600" />
                            </div>
                          )}
                        </div>
                        {notification.metadata?.approverName && (
                          <p className="text-[10px] font-semibold text-blue-600 uppercase tracking-wider mt-0.5">
                            Approver: {notification.metadata.approverName}
                          </p>
                        )}
                        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                          {notification.message}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <p className="text-xs text-gray-400">
                            {formatDistanceToNow(new Date(notification.createdAt), {
                              addSuffix: true,
                            })}
                          </p>
                          {notification.candidateName && (
                            <>
                              <span className="text-gray-300">•</span>
                              <p className="text-[10px] font-medium text-gray-500">
                                {notification.candidateName}
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            ) : (
              <div className="p-1">
                {displayedNotifications.map((notification) => (
                  <div
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                    className={cn(
                      "flex items-start gap-3 py-3 px-3 rounded-lg",
                      notification.metadata?.redirectUrl ? "cursor-pointer hover:bg-gray-100" : "cursor-default",
                      !notification.isRead && "bg-blue-50/50",
                    )}
                  >
                    <div className="flex-shrink-0 mt-0.5">
                      {getNotificationIcon(
                        notification.isRead,
                        notification.type,
                        notification.priority,
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "text-sm",
                            !notification.isRead
                              ? "font-semibold text-gray-900"
                              : "font-medium text-gray-700",
                          )}
                        >
                          {notification.title}
                        </p>
                        {!notification.isRead && (
                          <div className="flex-shrink-0">
                            <div className="h-2 w-2 rounded-full bg-red-600" />
                          </div>
                        )}
                      </div>
                      {notification.metadata?.approverName && (
                        <p className="text-[10px] font-semibold text-blue-600 uppercase tracking-wider mt-0.5">
                          Approver: {notification.metadata.approverName}
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                        {notification.message}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-xs text-gray-400">
                          {formatDistanceToNow(new Date(notification.createdAt), {
                            addSuffix: true,
                          })}
                        </p>
                        {notification.candidateName && (
                          <>
                            <span className="text-gray-300">•</span>
                            <p className="text-[10px] font-medium text-gray-500">
                              {notification.candidateName}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-blue-600 font-medium cursor-pointer justify-center py-3 hover:bg-blue-50"
          onClick={handleViewAll}
        >
          View all notifications
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
