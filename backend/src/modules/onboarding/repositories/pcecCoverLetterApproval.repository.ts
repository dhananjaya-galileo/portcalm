import type { Prisma } from "../../../../prisma/generated/prisma/client";
import { PcecApprovalStatus, ResubmissionStatus } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

export class PcecCoverLetterApprovalRepository {
  /** Upsert an approval record when a cover letter is uploaded (resets if re-uploaded). */
  async upsert(data: {
    candidateId: string;
    divisionCode: string;
    subdivisionCode: string | null;
    uploadedAt: Date;
  }) {
    const expiresAt = new Date(data.uploadedAt.getTime() + THREE_HOURS_MS);

    return prisma.pcecCoverLetterApproval.upsert({
      where: { candidateId: data.candidateId },
      create: {
        candidateId: data.candidateId,
        divisionCode: data.divisionCode,
        subdivisionCode: data.subdivisionCode,
        uploadedAt: data.uploadedAt,
        expiresAt,
        status: PcecApprovalStatus.PENDING,
      },
      update: {
        divisionCode: data.divisionCode,
        subdivisionCode: data.subdivisionCode,
        uploadedAt: data.uploadedAt,
        expiresAt,
        status: PcecApprovalStatus.PENDING,
        reviewedBy: null,
        reviewedAt: null,
        notes: null,
      },
    });
  }

  async findByCandidateId(candidateId: string) {
    return prisma.pcecCoverLetterApproval.findUnique({
      where: { candidateId },
    });
  }

  /** One approval row per candidate (candidateId is unique on this model) for
   *  many candidates in one query. Used to batch-compute onboarding timeline
   *  stages for list-page stage filters. */
  async findByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.pcecCoverLetterApproval.findMany({
      where: { candidateId: { in: candidateIds } },
    });
  }

  async holdTimer(candidateId: string) {
    return prisma.pcecCoverLetterApproval.update({
      where: { candidateId },
      data: { heldAt: new Date() },
    });
  }

  async resumeTimer(candidateId: string, heldAt: Date) {
    const heldDurationMs = Date.now() - heldAt.getTime();
    const record = await prisma.pcecCoverLetterApproval.findUnique({
      where: { candidateId },
      select: { expiresAt: true },
    });
    if (!record) throw new ErrorHandler("Record not found", 404);
    const expiresAt = new Date(record.expiresAt.getTime() + heldDurationMs);
    return prisma.pcecCoverLetterApproval.update({
      where: { candidateId },
      data: { expiresAt, heldAt: null },
    });
  }

  async updateStatus(
    candidateId: string,
    status: PcecApprovalStatus,
    reviewedBy?: string | null,
    notes?: string | null,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.pcecCoverLetterApproval.update({
      where: { candidateId },
      data: {
        status,
        reviewedBy: reviewedBy ?? null,
        reviewedAt: new Date(),
        notes: notes ?? null,
      },
    });
  }

  async updateResubmission(
    candidateId: string,
    data: {
      resubmissionStatus: ResubmissionStatus;
      resubmissionReason?: string | null;
      resubmissionNotes?: string | null;
      resubmissionRequestedAt?: Date | null;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.pcecCoverLetterApproval.update({
      where: { candidateId },
      data: {
        resubmissionStatus: data.resubmissionStatus,
        ...(data.resubmissionReason !== undefined
          ? { resubmissionReason: data.resubmissionReason }
          : {}),
        ...(data.resubmissionNotes !== undefined
          ? { resubmissionNotes: data.resubmissionNotes }
          : {}),
        ...(data.resubmissionRequestedAt !== undefined
          ? { resubmissionRequestedAt: data.resubmissionRequestedAt }
          : {}),
      },
    });
  }

  /** Fetch records within the given division/subdivision scope.
   *  Supports server-side pagination and search. */
  async findByScope(
    productCodes: string[],
    lobCodes: string[],
    status?: PcecApprovalStatus,
    page: number = 1,
    limit: number = 10,
    search?: string,
    unscoped: boolean = false,
  ) {
    if (!unscoped && !productCodes.length) return { data: [], total: 0 };

    const scopeWhere = unscoped
      ? {}
      : lobCodes.length > 0
        ? {
            divisionCode: { in: productCodes },
            OR: [
              { subdivisionCode: { in: lobCodes } },
              { subdivisionCode: null },
            ],
          }
        : { divisionCode: { in: productCodes } };

    const searchWhere = search?.trim()
      ? {
          candidate: {
            OR: [
              { fullName: { contains: search.trim(), mode: "insensitive" as const } },
              { employeeId: { contains: search.trim(), mode: "insensitive" as const } },
              { employeeNo: { contains: search.trim(), mode: "insensitive" as const } },
              { email: { contains: search.trim(), mode: "insensitive" as const } },
              { nicOrPassport: { contains: search.trim(), mode: "insensitive" as const } },
            ],
          },
        }
      : {};

    const where: Prisma.PcecCoverLetterApprovalWhereInput = {
      ...scopeWhere,
      ...(status ? { status } : {}),
      AND: [
        { candidate: { isDeleted: false } },
        ...(search?.trim() ? [searchWhere] : []),
      ],
    };

    const skip = (page - 1) * limit;

    const [data, total] = await prisma.$transaction([
      prisma.pcecCoverLetterApproval.findMany({
        where,
        orderBy: { uploadedAt: "desc" },
        skip,
        take: limit,
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              employeeNo: true,
              positionAppliedFor: true,
              divisionCode: true,
              subdivisionCode: true,
              designation: { select: { id: true, title: true } },
              workOrderResubmissions: {
                orderBy: { createdAt: "desc" },
                take: 1,
                select: { id: true, status: true, triggerAction: true },
              },
              documents: {
                where: { documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
                select: {
                  id: true,
                  documentType: true,
                  fileName: true,
                  fileKey: true,
                  isApproved: true,
                  isRejected: true,
                  visaImmigrationId: true,
                  uploadedAt: true,
                  isHold: true,
                },
              },
              visaImmigration: {
                where: {
                  OR: [
                    { relationWithCandidate: "SELF" },
                    { relationWithCandidate: null },
                  ],
                },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportFullName: true,
                  passportNumber: true,
                  passportNationality: true,
                  arrivalDateToSriLanka: true,
                },
              },
            },
          },
        },
      }),
      prisma.pcecCoverLetterApproval.count({ where }),
    ]);
    const formattedData = data.map((item) => ({
      ...item,
      isHold:
        item.candidate.documents.find(
          (doc) => doc.documentType === DOCUMENT_TYPES.PCEC_COVER_LETTER,
        )?.isHold ?? false,
    }));

    return { data: formattedData, total };
  }
}
