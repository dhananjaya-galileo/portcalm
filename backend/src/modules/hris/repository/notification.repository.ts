import { prisma } from "../../../lib/prisma";
import { CreateNotificationDTO } from "../dto/create-notification.dto";

export class NotificationRepository {
  async createForUsers(
    userIds: string[],
    notificationData: Omit<CreateNotificationDTO, "userId">,
  ) {
    const uniqueUserIds = [...new Set(userIds)];

    return prisma.$transaction(
      uniqueUserIds.map((userId) =>
        prisma.notification.create({
          data: {
            userId,
            ...notificationData,
            metadata: notificationData.metadata || {},
          },
        }),
      ),
    );
  }

  async findMany(where: any, take: number, skip: number) {
    return prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take,
      skip,
    });
  }

  async count(where: any) {
    return prisma.notification.count({ where });
  }

  async update(notificationId: string, userId: string) {
    return prisma.notification.update({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
  }

  async updateMany(userId: string) {
    return prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  async groupBy(field: "type" | "priority", userId: string) {
    return prisma.notification.groupBy({
      by: [field],
      where: { userId },
      _count: true,
    });
  }
}