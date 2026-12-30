import { Prisma } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class PasswordResetTokenRepository {
  /**
   * Create a new password reset token
   */
  static async create(data: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.passwordResetToken.create({
      data: {
        userId: data.userId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
      },
    });
  }

  /**
   * Find a valid (not used, not expired) token by hash
   */
  static async findValidByTokenHash(tokenHash: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.passwordResetToken.findFirst({
      where: {
        tokenHash,
        used: false,
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        user: true,
      },
    });
  }

  /**
   * Mark token as used
   */
  static async markAsUsed(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.passwordResetToken.update({
      where: { id },
      data: { used: true },
    });
  }

  /**
   * Invalidate all existing tokens for a user
   * (recommended before creating a new token)
   */
  static async invalidateByUserId(userId: string) {
    return prisma.passwordResetToken.updateMany({
      where: {
        userId,
        used: false,
      },
      data: {
        used: true,
      },
    });
  }

  /**
   * Delete expired tokens (optional cleanup job)
   */
  static async deleteExpired() {
    return prisma.passwordResetToken.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  }
}
