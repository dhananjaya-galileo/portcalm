import { NotificationRepository } from "../repository/notification.repository";

import { getIO } from "../../../socket/socket";
import { NotificationFilterDTO } from "../dto/create-notification.dto";

export class NotificationService {
  private repository = new NotificationRepository();

  async getUserNotifications(userId: string, query: NotificationFilterDTO) {
    const {
      isRead,
      type,
      priority,
      startDate,
      endDate,
      limit = "50",
      offset = "0",
    } = query;

    const where: any = { userId };

    if (isRead !== undefined) {
      where.isRead = isRead === "true";
    }

    if (type) where.type = type;
    if (priority) where.priority = priority;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const take = parseInt(limit);
    const skip = parseInt(offset);

    const [notifications, total, unreadCount] = await Promise.all([
      this.repository.findMany(where, take, skip),
      this.repository.count(where),
      this.repository.count({ userId, isRead: false }),
    ]);

    return {
      data: notifications,
      pagination: {
        total,
        limit: take,
        offset: skip,
        hasMore: skip + notifications.length < total,
      },
      unreadCount,
    };
  }

  async markAsRead(notificationId: string, userId: string) {
    return this.repository.update(notificationId, userId);
  }

  async markAllAsRead(userId: string) {
    const result = await this.repository.updateMany(userId);
    return result.count;
  }

  async getStats(userId: string) {
    const [total, unread, byType, byPriority] = await Promise.all([
      this.repository.count({ userId }),
      this.repository.count({ userId, isRead: false }),
      this.repository.groupBy("type", userId),
      this.repository.groupBy("priority", userId),
    ]);

    return {
      total,
      unread,
      read: total - unread,
      byType: byType.reduce((acc: any, curr) => {
        acc[curr.type] = curr._count;
        return acc;
      }, {}),
      byPriority: byPriority.reduce((acc: any, curr) => {
        acc[curr.priority] = curr._count;
        return acc;
      }, {}),
    };
  }

  async createForUsers(userIds: string[], data: any) {
    const notifications = await this.repository.createForUsers(userIds, data);

    // 🔥 Socket emit moved to service layer (business logic)
    const io = getIO();

    userIds.forEach((userId, index) => {
      io.to(userId).emit("notification", notifications[index]);
    });

    return notifications;
  }
}