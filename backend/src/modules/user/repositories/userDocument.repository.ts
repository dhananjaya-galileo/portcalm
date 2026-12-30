import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";

export class UserDocumentRepository {
  async create(data: Prisma.UserDocumentCreateInput) {
    return prisma.userDocument.create({ data });
  }

  async findById(id: string) {
    return prisma.userDocument.findFirst({
      where: { id, isDeleted: false },
    });
  }

  async findByUserId(userId: string) {
    return prisma.userDocument.findMany({
      where: { userId, isDeleted: false },
      orderBy: { createdAt: "desc" },
    });
  }

  async update(id: string, data: Prisma.UserDocumentUpdateInput) {
    return prisma.userDocument.update({ where: { id }, data });
  }

  async softDelete(id: string, deletedBy: string) {
    return prisma.userDocument.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        deletedBy,
      },
    });
  }
}
