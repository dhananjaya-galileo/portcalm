import {
  MailSuppression,
  MailSuppressionReason,
  MailSuppressionSource,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

const BLOCKING_REASONS: MailSuppressionReason[] = [
  "HARD_BOUNCE",
  "COMPLAINT",
  "BLOCKED",
  "INVALID",
  "SUPPRESSED",
];

export class MailSuppressionRepository {
  async findByEmail(email: string): Promise<MailSuppression | null> {
    return prisma.mailSuppression.findUnique({ where: { email } });
  }

  async findActiveBlockingByEmails(emails: string[]): Promise<{ email: string }[]> {
    if (emails.length === 0) return [];
    return prisma.mailSuppression.findMany({
      where: {
        email: { in: emails },
        active: true,
        reason: { in: BLOCKING_REASONS },
      },
      select: { email: true },
    });
  }

  async create(data: {
    email: string;
    reason: MailSuppressionReason;
    source: MailSuppressionSource;
    rawEventType?: string;
    rawPayload?: Prisma.InputJsonValue;
  }): Promise<MailSuppression> {
    return prisma.mailSuppression.create({
      data: {
        email: data.email,
        reason: data.reason,
        source: data.source,
        rawEventType: data.rawEventType,
        rawPayload: data.rawPayload,
      },
    });
  }

  async updateHit(
    email: string,
    data: {
      reason?: MailSuppressionReason;
      source: MailSuppressionSource;
      rawEventType?: string;
      rawPayload?: Prisma.InputJsonValue;
      active: boolean;
    },
  ): Promise<MailSuppression> {
    return prisma.mailSuppression.update({
      where: { email },
      data: {
        ...(data.reason && { reason: data.reason }),
        source: data.source,
        rawEventType: data.rawEventType,
        rawPayload: data.rawPayload,
        active: data.active,
        lastSeenAt: new Date(),
        hitCount: { increment: 1 },
      },
    });
  }

  async setActive(email: string, active: boolean): Promise<MailSuppression> {
    return prisma.mailSuppression.update({
      where: { email },
      data: { active, lastSeenAt: new Date() },
    });
  }

  async findAll(params: {
    skip?: number;
    take?: number;
    where?: Prisma.MailSuppressionWhereInput;
  }): Promise<MailSuppression[]> {
    return prisma.mailSuppression.findMany({
      skip: params.skip,
      take: params.take,
      where: params.where,
      orderBy: { lastSeenAt: "desc" },
    });
  }

  async count(where?: Prisma.MailSuppressionWhereInput): Promise<number> {
    return prisma.mailSuppression.count({ where });
  }
}
