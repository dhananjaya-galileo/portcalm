import {
  Prisma,
  RefreshToken,
} from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient, prisma } from "../../../lib/prisma"; // Adjust path if needed

class RefreshTokenRepository extends BaseRepository<RefreshToken> {
  /**
   * Create a new refresh token
   */
  async create(data: {
    token: string;
    userId: string;
    expiresAt: Date;
  }, tx?: Prisma.TransactionClient): Promise<RefreshToken> {
    const client = getPrismaClient(tx);
    return await client.refreshToken.create({
      data: {
        token: data.token,
        userId: data.userId,
        expiresAt: data.expiresAt,
      },
    });
  }

  /**
   * Find a refresh token by its value
   */
  async findByToken(token: string): Promise<RefreshToken | null> {
    return await prisma.refreshToken.findUnique({
      where: { token },
    });
  }

  /**
   * Find all refresh tokens for a user
   */
  async findByUserId(userId: string): Promise<RefreshToken[]> {
    return await prisma.refreshToken.findMany({
      where: { userId },
    });
  }

  /**
   * Revoke a single refresh token
   */
  async revokeByToken(
    token: string,
    tx?: Prisma.TransactionClient,
  ): Promise<RefreshToken> {
    const client = getPrismaClient(tx);
    return await client.refreshToken.update({
      where: { token },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Revoke all active refresh tokens for a user
   */
  async revokeAllByUserId(userId: string): Promise<Prisma.BatchPayload> {
    return await prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Delete all expired or revoked tokens (global cleanup)
   */
  async deleteExpiredAndRevoked(): Promise<Prisma.BatchPayload> {
    return await prisma.refreshToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lte: new Date() } }, { revokedAt: { not: null } }],
      },
    });
  }

  /**
   * Cleanup expired/revoked tokens for a specific user
   */
  async cleanupForUser(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Prisma.BatchPayload> {
    const client = getPrismaClient(tx);
    return await client.refreshToken.deleteMany({
      where: {
        userId,
        OR: [{ expiresAt: { lte: new Date() } }, { revokedAt: { not: null } }],
      },
    });
  }

  /**
   * Check if a refresh token is valid (not revoked and not expired)
   */
  async isValid(token: string): Promise<boolean> {
    const refreshToken = await this.findByToken(token);
    if (!refreshToken) return false;

    const now = new Date();
    return refreshToken.revokedAt === null && refreshToken.expiresAt > now;
  }

  /**
   * Non-revoked, non-expired session tokens for a user.
   */
  async findActiveSessionsForUser(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<RefreshToken[]> {
    const client = getPrismaClient(tx);
    const now = new Date();
    return await client.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    });
  }

  /**
   * Whether the user has any non-revoked, non-expired session token.
   */
  async hasActiveSession(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);
    const now = new Date();
    const count = await client.refreshToken.count({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    });
    return count > 0;
  }
}

export default new RefreshTokenRepository();
