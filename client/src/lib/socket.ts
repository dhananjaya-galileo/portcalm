import { io, Socket } from "socket.io-client";

interface Notification {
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

class SocketService {
  private socket: Socket | null = null;
  private listeners: Map<string, Function[]> = new Map();

  connect(userId: string) {
    if (this.socket?.connected) return;

    // Use SOCKET_URL which points to port 5000
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;

    if (!socketUrl) {
      console.error("❌ NEXT_PUBLIC_SOCKET_URL is not defined");
      return;
    }


    this.socket = io(socketUrl, {
      transports: ["websocket"],
      timeout: 10000,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on("connect", () => {
      this.socket?.emit("join-room", userId);
    });

    this.socket.on("pending-notifications", (notifications: Notification[]) => {
      this.emit("pending-notifications", notifications);
    });

    this.socket.on("new-notification", (notification: Notification) => {
      this.emit("new-notification", notification);
    });

    // 📊 Sidebar stats real-time updates (role-based badge counts)
    this.socket.on("sidebar-stats-update", (stats: Record<string, number>) => {
      this.emit("sidebar-stats-update", stats);
    });

    this.socket.on("connect_error", (error) => {
      console.error("❌ Socket connection error:", {
        message: error.message,
      });
      console.error("Make sure backend is running on http://localhost:5000");
    });

    this.socket.on("disconnect", (reason) => {
    });
  }

  /**
   * Join the role-based sidebar stats room so the server can push
   * "sidebar-stats-update" events targeted at users of this role.
   */
  joinSidebar(userId: string, role: string) {
    if (!this.socket?.connected) {
      // Retry once connected
      this.socket?.once("connect", () => {
        this.socket?.emit("join-sidebar", { userId, role });
      });
      return;
    }
    this.socket.emit("join-sidebar", { userId, role });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  on(event: string, callback: Function) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)?.push(callback);
  }

  off(event: string, callback?: Function) {
    if (callback) {
      const callbacks = this.listeners.get(event) || [];
      this.listeners.set(
        event,
        callbacks.filter((cb) => cb !== callback)
      );
    } else {
      this.listeners.delete(event);
    }
  }

  private emit(event: string, data: any) {
    const callbacks = this.listeners.get(event) || [];
    callbacks.forEach((callback) => callback(data));
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }
}

export const socketService = new SocketService();