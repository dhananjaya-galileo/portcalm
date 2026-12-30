// ============ User Group Repository ============

import { prisma } from "../../../lib/prisma";

class UserGroupRepository {
  async create(name: string, userIds: string[]) {
    return prisma.userGroup.create({
      data: {
        name,
        users: { connect: userIds.map((id) => ({ id })) },
      },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  async findAll() {
    return prisma.userGroup.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  async findById(id: string) {
    return prisma.userGroup.findUnique({
      where: { id },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  async addUsers(id: string, userIds: string[]) {
    return prisma.userGroup.update({
      where: { id },
      data: { users: { connect: userIds.map((userId) => ({ id: userId })) } },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  async removeUser(id: string, userId: string) {
    return prisma.userGroup.update({
      where: { id },
      data: { users: { disconnect: { id: userId } } },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }
}

export const userGroupRepository = new UserGroupRepository();
