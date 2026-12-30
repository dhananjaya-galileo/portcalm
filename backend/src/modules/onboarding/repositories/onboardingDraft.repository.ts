import { BaseRepository } from "../../../core/BaseRepository";
import { prisma } from "../../../lib/prisma";
import { OnboardingDraftStatus, Prisma } from "../../../../prisma/generated/prisma/client";

export class OnboardingDraftRepository extends BaseRepository<any> {
  constructor() {
    super();
    this.model = prisma.candidateOnboardingDraft;
  }

  findActiveByUserId(userId: string) {
    return prisma.candidateOnboardingDraft.findFirst({
      where: { userId, status: OnboardingDraftStatus.ACTIVE },
      include: { documents: { orderBy: { uploadedAt: "asc" } } },
    });
  }

  findByIdForUser(id: string, userId: string) {
    return prisma.candidateOnboardingDraft.findFirst({
      where: { id, userId, status: OnboardingDraftStatus.ACTIVE },
      include: { documents: { orderBy: { uploadedAt: "asc" } } },
    });
  }

  upsertForUser(
    userId: string,
    data: {
      formData: Prisma.InputJsonValue;
      currentStep: string;
      completedSteps: Prisma.InputJsonValue;
      partiallyFilledSteps: Prisma.InputJsonValue;
      uiState?: Prisma.InputJsonValue | null;
    },
  ) {
    return prisma.candidateOnboardingDraft.upsert({
      where: { userId },
      create: {
        userId,
        formData: data.formData,
        currentStep: data.currentStep,
        completedSteps: data.completedSteps,
        partiallyFilledSteps: data.partiallyFilledSteps,
        uiState: data.uiState ?? undefined,
        status: OnboardingDraftStatus.ACTIVE,
        lastSavedAt: new Date(),
      },
      update: {
        formData: data.formData,
        currentStep: data.currentStep,
        completedSteps: data.completedSteps,
        partiallyFilledSteps: data.partiallyFilledSteps,
        uiState: data.uiState ?? undefined,
        status: OnboardingDraftStatus.ACTIVE,
        lastSavedAt: new Date(),
      },
      include: { documents: { orderBy: { uploadedAt: "asc" } } },
    });
  }

  markSubmitted(id: string) {
    return prisma.candidateOnboardingDraft.update({
      where: { id },
      data: { status: OnboardingDraftStatus.SUBMITTED },
    });
  }

  discardForUser(userId: string) {
    return prisma.$transaction(async (tx) => {
      const active = await tx.candidateOnboardingDraft.findFirst({
        where: { userId, status: OnboardingDraftStatus.ACTIVE },
        select: { id: true },
      });
      if (active) {
        await tx.candidateOnboardingDraftDocument.deleteMany({
          where: { draftId: active.id },
        });
      }
      return tx.candidateOnboardingDraft.updateMany({
        where: { userId, status: OnboardingDraftStatus.ACTIVE },
        data: { status: OnboardingDraftStatus.DISCARDED },
      });
    });
  }

  deleteDocument(documentId: string, draftId: string) {
    return prisma.candidateOnboardingDraftDocument.deleteMany({
      where: { id: documentId, draftId },
    });
  }

  findDocumentById(documentId: string, userId: string) {
    return prisma.candidateOnboardingDraftDocument.findFirst({
      where: {
        id: documentId,
        draft: { userId, status: OnboardingDraftStatus.ACTIVE },
      },
    });
  }

  upsertDocument(
    draftId: string,
    fieldName: string,
    data: {
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      mimeType?: string;
      relationWithCandidate?: string;
      memberName?: string;
    },
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.candidateOnboardingDraftDocument.deleteMany({
        where: { draftId, fieldName },
      });

      return tx.candidateOnboardingDraftDocument.create({
        data: {
          draftId,
          fieldName,
          ...data,
        },
      });
    });
  }

  clearDocuments(draftId: string) {
    return prisma.candidateOnboardingDraftDocument.deleteMany({
      where: { draftId },
    });
  }

  listDocumentFieldNames(draftId: string) {
    return prisma.candidateOnboardingDraftDocument.findMany({
      where: { draftId },
      select: { fieldName: true },
    });
  }
}
