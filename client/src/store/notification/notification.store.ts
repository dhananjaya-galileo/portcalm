import { create } from "zustand";
import { socketService } from "@/lib/socket";
import { fetchData, submitFormData } from "../../api/index";

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  priority: string;
  isRead: boolean;
  isActionRequired: boolean;
  createdAt: string;
  metadata?: any;
  employeeId?: string;
  candidateName?: string;
}

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  setNotifications: (notifications: Notification[]) => void;
  addNotification: (notification: Notification) => void;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  fetchNotifications: () => Promise<void>;
  fetchStats: () => Promise<void>;
  initializeSocket: (userId: string) => void;
  disconnectSocket: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  error: null,

  setNotifications: (notifications) => {
    // Ensure we're working with an array
    const notificationArray = Array.isArray(notifications) ? notifications : [];
    set({
      notifications: notificationArray,
      unreadCount: notificationArray.filter((n) => !n.isRead).length,
    });
  },

  addNotification: (notification) => {
    set((state) => {
      const exists = state.notifications.some((n) => n.id === notification.id);

      if (exists) return state; // 🚀 prevent duplicate

      return {
        notifications: [notification, ...state.notifications],
        unreadCount: state.unreadCount + 1,
      };
    });
  },

  markAsRead: async (notificationId) => {
    try {
      // Using fetchData with PATCH method
      await fetchData({
        endpoint: `/hris/notifications/${notificationId}/read`,
        method: "PATCH",
        responseType: "json",
      });

      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? { ...n, isRead: true } : n,
        ),
        unreadCount: Math.max(0, state.unreadCount - 1),
      }));
    } catch (error) {
      console.error("Failed to mark as read:", error);
    }
  },

  markAllAsRead: async () => {
    try {
      const response = await submitFormData({
        endpoint: "/hris/notifications/mark-all-read",
        formData: new FormData(),
        responseType: "json",
      });

      if (response.status === 200) {
        set((state) => ({
          notifications: state.notifications.map((n) => ({
            ...n,
            isRead: true,
          })),
          unreadCount: 0,
        }));
      }
    } catch (error) {
      console.error("Failed to mark all as read:", error);
    }
  },

  fetchNotifications: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await fetchData({
        endpoint: "/hris/notifications/",
        method: "GET",
        responseType: "json",
      });

      // Check if data has a notifications property (common API pattern)
      let notifications = data;
      if (data && typeof data === "object") {
        // If data has a notifications array property, use that
        if (Array.isArray(data.notifications)) {
          notifications = data.notifications;
        }
        // If data has a data property that's an array, use that
        else if (data.data && Array.isArray(data.data)) {
          notifications = data.data;
        }
        // If data itself is not an array but we got some other response format
        else if (!Array.isArray(data)) {
          console.warn("Unexpected API response format:", data);
          notifications = [];
        }
      }

      get().setNotifications(notifications);
    } catch (error) {
      set({ error: "Failed to fetch notifications" });
      console.error("Failed to fetch notifications:", error);
    } finally {
      set({ isLoading: false });
    }
  },

  fetchStats: async () => {
    try {
      const stats = await fetchData({
        endpoint: "/hris/notifications/stats",
        method: "GET",
        responseType: "json",
      });

      // Handle different response formats
      if (stats && typeof stats === "object") {
        // If stats has unreadCount property
        if ("unreadCount" in stats) {
          set({ unreadCount: stats.unreadCount });
        }
        // If stats itself is a number
        else if (typeof stats === "number") {
          set({ unreadCount: stats });
        }
        // If stats has data property with unreadCount
        else if (stats.data && "unreadCount" in stats.data) {
          set({ unreadCount: stats.data.unreadCount });
        }
      }
    } catch (error) {
      console.error("Failed to fetch stats:", error);
    }
  },

  initializeSocket: (userId: string) => {
    if (socketService.isConnected()) return; // 🚀 prevent re-init

    socketService.connect(userId);

    const handleNew = (notification: Notification) => {
      get().addNotification(notification);
    };

    const handlePending = (notifications: Notification[]) => {
      get().setNotifications(notifications);
    };

    socketService.on("new-notification", handleNew);
    socketService.on("pending-notifications", handlePending);
  },

  disconnectSocket: () => {
    socketService.disconnect();
  },
}));
