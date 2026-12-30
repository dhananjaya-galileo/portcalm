import fs from "fs/promises";
import { BaseService } from "../../../core/BaseService";
import { OnboardingDraftRepository } from "../repositories/onboardingDraft.repository";
import { S3Service } from "../../../services/s3.service";
import {
  FIELD_TO_DOCUMENT_TYPE,
  DOCUMENT_TYPES,
} from "../../../config/documentTypes.config";
import {
  OnboardingDraftStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const DRAFT_RETENTION_DAYS = 90;

export class OnboardingDraftService extends BaseService {
  private draftRepository = new OnboardingDraftRepository();
  private s3Service = new S3Service();

  async getCurrentDraft(userId: string) {
    const draft = await this.draftRepository.findActiveByUserId(userId);
    if (!draft) return null;

    return this.serializeDraft(draft);
  }

  async upsertDraft(
    userId: string,
    payload: {
      formData: Record<string, unknown>;
      currentStep: string;
      completedSteps: string[];
      partiallyFilledSteps: string[];
      uiState?: Record<string, unknown> | null;
    },
  ) {
    const sanitizedFormData = this.sanitizeFormData(payload.formData);

    const draft = await this.draftRepository.upsertForUser(userId, {
      formData: sanitizedFormData as Prisma.InputJsonValue,
      currentStep: payload.currentStep,
      completedSteps: payload.completedSteps as Prisma.InputJsonValue,
      partiallyFilledSteps:
        payload.partiallyFilledSteps as Prisma.InputJsonValue,
      uiState: (payload.uiState ?? null) as Prisma.InputJsonValue,
    });

    return this.serializeDraft(draft);
  }

  async uploadDocument(
    userId: string,
    file: Express.Multer.File,
    metadata: {
      fieldName: string;
      documentType: string;
      relationWithCandidate?: string;
      memberName?: string;
    },
  ) {
    const documentType = this.resolveDocumentType(
      metadata.fieldName,
      metadata.documentType,
    );

    if (!documentType) {
      await this.safeUnlink(file.path);
      this.throwError(`Unsupported document field: ${metadata.fieldName}`, 400);
    }

    let draft = await this.draftRepository.findActiveByUserId(userId);
    if (!draft) {
      draft = await this.draftRepository.upsertForUser(userId, {
        formData: {} as Prisma.InputJsonValue,
        currentStep: "personal",
        completedSteps: [] as Prisma.InputJsonValue,
        partiallyFilledSteps: [] as Prisma.InputJsonValue,
        uiState: null,
      });
    }

    const fileBuffer = await fs.readFile(file.path);
    const extension = file.originalname.includes(".")
      ? file.originalname.split(".").pop()
      : "pdf";

    const s3Key = this.s3Service.generateEntityKey(
      "onboarding-drafts",
      draft.id,
      metadata.fieldName,
      undefined,
      extension,
    );

    const existingDoc = draft.documents?.find(
      (doc) => doc.fieldName === metadata.fieldName,
    );
    if (existingDoc?.fileKey) {
      try {
        await this.s3Service.deleteFile(existingDoc.fileKey);
      } catch {
        // Continue — a new object will be uploaded below.
      }
    }

    try {
      await this.s3Service.uploadFile({
        key: s3Key,
        body: fileBuffer,
        contentType: file.mimetype,
        metadata: {
          originalName: file.originalname,
          fieldName: metadata.fieldName,
          documentType,
          uploadedBy: userId,
          draftId: draft.id,
        },
      });

      const saved = await this.draftRepository.upsertDocument(
        draft.id,
        metadata.fieldName,
        {
          documentType,
          fileName: file.originalname,
          fileKey: s3Key,
          fileSize: file.size,
          mimeType: file.mimetype,
          relationWithCandidate: metadata.relationWithCandidate,
          memberName: metadata.memberName,
        },
      );

      await this.draftRepository.upsertForUser(userId, {
        formData: ((draft.formData as Record<string, unknown>) ??
          {}) as Prisma.InputJsonValue,
        currentStep: draft.currentStep,
        completedSteps: ((draft.completedSteps as string[]) ??
          []) as Prisma.InputJsonValue,
        partiallyFilledSteps: ((draft.partiallyFilledSteps as string[]) ??
          []) as Prisma.InputJsonValue,
        uiState: ((draft.uiState as Record<string, unknown> | null) ??
          null) as Prisma.InputJsonValue,
      });

      return {
        draftId: draft.id,
        document: this.serializeDocument(saved),
      };
    } finally {
      await this.safeUnlink(file.path);
    }
  }

  async deleteDocument(userId: string, documentId: string) {
    const document = await this.draftRepository.findDocumentById(
      documentId,
      userId,
    );
    this.ensureExists(document, "Draft document not found", 404);

    try {
      await this.s3Service.deleteFile(document!.fileKey);
    } catch {
      // Continue even if S3 delete fails; DB row must still be removed.
    }

    await this.draftRepository.deleteDocument(documentId, document!.draftId);
    return { success: true };
  }

  async getDocumentPreviewUrl(userId: string, documentId: string) {
    const document = await this.draftRepository.findDocumentById(
      documentId,
      userId,
    );
    this.ensureExists(document, "Draft document not found", 404);

    const url = await this.s3Service.getSignedDownloadUrl(document!.fileKey);
    return {
      url,
      document: this.serializeDocument(document!),
    };
  }

  async streamDocument(userId: string, documentId: string) {
    const document = await this.draftRepository.findDocumentById(
      documentId,
      userId,
    );
    this.ensureExists(document, "Draft document not found", 404);

    const exists = await this.s3Service.fileExists(document!.fileKey);
    if (!exists) {
      await this.draftRepository.deleteDocument(documentId, document!.draftId);
      throw new ErrorHandler(
        "Draft document file is missing from storage. Remove and re-upload the document.",
        404,
      );
    }

    const { stream, contentType, contentLength } =
      await this.s3Service.getFileStreamByPath(document!.fileKey);

    return {
      stream,
      contentType:
        document!.mimeType || contentType || "application/octet-stream",
      contentLength,
      fileName: document!.fileName,
    };
  }

  async discardDraft(userId: string) {
    const draft = await this.draftRepository.findActiveByUserId(userId);
    if (!draft) return { success: true };

    await Promise.all(
      draft.documents.map(async (doc) => {
        try {
          await this.s3Service.deleteFile(doc.fileKey);
        } catch {
          // ignore
        }
      }),
    );

    // Delete document DB rows so stale keys cannot resurface if the same
    // draft record is later reactivated by a new upsert (upsert is keyed by userId).
    await this.draftRepository.clearDocuments(draft.id);

    await this.draftRepository.discardForUser(userId);
    return { success: true };
  }

  async getDraftFieldNamesForValidation(
    draftId: string,
    userId: string,
    bulkRowNumber?: number,
  ) {
    const draft = await this.draftRepository.findByIdForUser(draftId, userId);
    if (!draft) return new Set<string>();

    const names = new Set<string>();
    for (const doc of draft.documents) {
      const parsed = this.parseBulkDraftFieldName(doc.fieldName);
      if (parsed) {
        if (bulkRowNumber != null && parsed.rowNumber === bulkRowNumber) {
          names.add(parsed.baseFieldName);
        }
        continue;
      }
      if (bulkRowNumber == null) {
        names.add(doc.fieldName);
      }
    }
    return names;
  }

  async applyDraftDocumentsToCandidate(params: {
    draftId: string;
    userId: string;
    candidateId: string;
    relationToVisaId: Map<string, string>;
    uploadedFieldNames: Set<string>;
    bulkRowNumber?: number;
    tx: any;
  }) {
    const {
      draftId,
      userId,
      candidateId,
      relationToVisaId,
      uploadedFieldNames,
      bulkRowNumber,
      tx,
    } = params;

    const draft = await this.draftRepository.findByIdForUser(draftId, userId);
    if (!draft) return;

    const DEPENDANT_FIELD_TO_RELATION: Record<string, string> = {
      [DOCUMENT_TYPES.PASSPORT_SPOUSE]: "SPOUSE",
      [DOCUMENT_TYPES.PASSPORT_SPOUSE_PAGES]: "SPOUSE",
      [DOCUMENT_TYPES.POLICE_CLEARANCE_SPOUSE]: "SPOUSE",
      [DOCUMENT_TYPES.PASSPORT_CHILD]: "CHILDREN",
      [DOCUMENT_TYPES.PASSPORT_CHILD_PAGES]: "CHILDREN",
      [DOCUMENT_TYPES.POLICE_CLEARANCE_CHILD]: "CHILDREN",
      [DOCUMENT_TYPES.PASSPORT_DEPENDENT]: "DEPENDENT",
      [DOCUMENT_TYPES.PASSPORT_DEPENDENT_PAGES]: "DEPENDENT",
      [DOCUMENT_TYPES.POLICE_CLEARANCE_DEPENDENT]: "DEPENDENT",
    };

    let draftDocs = draft.documents ?? [];
    if (bulkRowNumber != null) {
      draftDocs = draftDocs.filter((doc) => {
        const parsed = this.parseBulkDraftFieldName(doc.fieldName);
        return parsed?.rowNumber === bulkRowNumber;
      });
    }

    const docsToApply: typeof draftDocs = [];
    for (const doc of draftDocs) {
      const storageField = this.getDraftStorageFieldName(doc.fieldName);
      if (
        uploadedFieldNames.has(doc.fieldName) ||
        uploadedFieldNames.has(storageField)
      ) {
        continue;
      }

      const exists = await this.s3Service.fileExists(doc.fileKey);
      if (!exists) {
        await tx.candidateOnboardingDraftDocument.delete({
          where: { id: doc.id },
        });
        continue;
      }
      docsToApply.push(doc);
    }

    if (docsToApply.length === 0) {
      if (bulkRowNumber == null) {
        await tx.candidateOnboardingDraft.update({
          where: { id: draft.id },
          data: { status: OnboardingDraftStatus.SUBMITTED },
        });
        await tx.candidateOnboardingDraftDocument.deleteMany({
          where: { draftId: draft.id },
        });
      }
      return;
    }

    const dbRows: Array<{
      candidateId: string;
      documentType: string;
      fileKey: string;
      fileName: string;
      fileSize: number | null;
      visaImmigrationId?: string;
    }> = [];

    for (const doc of docsToApply) {
      const storageField = this.getDraftStorageFieldName(doc.fieldName);
      const dependantRelation = DEPENDANT_FIELD_TO_RELATION[storageField];
      const visaImmigrationId = dependantRelation
        ? relationToVisaId.get(dependantRelation)
        : undefined;

      const destinationKey = visaImmigrationId
        ? this.s3Service.generateEntityKey(
            "visa-immigration",
            visaImmigrationId,
            storageField,
          )
        : this.s3Service.generateEntityKey(
            "candidates",
            candidateId,
            storageField,
          );

      await this.relocateDraftFile(doc.fileKey, destinationKey);

      dbRows.push({
        candidateId,
        documentType: doc.documentType,
        fileKey: destinationKey,
        fileName:
          storageField === DOCUMENT_TYPES.OTHER_DOCUMENT
            ? doc.fileName
            : storageField,
        fileSize: doc.fileSize,
        visaImmigrationId,
      });
    }

    if (dbRows.length > 0) {
      await tx.candidateDocument.createMany({ data: dbRows });
    }

    if (bulkRowNumber != null) {
      await tx.candidateOnboardingDraftDocument.deleteMany({
        where: { id: { in: docsToApply.map((doc) => doc.id) } },
      });
      const remaining = await tx.candidateOnboardingDraftDocument.count({
        where: { draftId: draft.id },
      });
      if (remaining === 0) {
        await tx.candidateOnboardingDraft.update({
          where: { id: draft.id },
          data: { status: OnboardingDraftStatus.SUBMITTED },
        });
      }
      return;
    }

    await tx.candidateOnboardingDraft.update({
      where: { id: draft.id },
      data: { status: OnboardingDraftStatus.SUBMITTED },
    });
  }

  private async relocateDraftFile(sourceKey: string, destinationKey: string) {
    const sourceExists = await this.s3Service.fileExists(sourceKey);
    if (sourceExists) {
      await this.s3Service.copyFile(sourceKey, destinationKey);
      try {
        await this.s3Service.deleteFile(sourceKey);
      } catch {
        // Destination copy succeeded; a stale source object is non-fatal.
      }
      return;
    }

    const destinationExists = await this.s3Service.fileExists(destinationKey);
    if (destinationExists) {
      // Idempotent retry after a prior partial submit moved the object.
      return;
    }

    throw new ErrorHandler(
      "A draft document file is missing from storage. Remove that document in bulk onboarding, upload it again, then resubmit.",
      400,
    );
  }

  private parseBulkDraftFieldName(
    fieldName: string,
  ): { rowNumber: number; baseFieldName: string } | null {
    const match = fieldName.match(/^BULK-R(\d+)-(.+)$/);
    if (!match) return null;
    return { rowNumber: Number(match[1]), baseFieldName: match[2]! };
  }

  private getDraftStorageFieldName(fieldName: string): string {
    return this.parseBulkDraftFieldName(fieldName)?.baseFieldName ?? fieldName;
  }

  private resolveDocumentType(fieldName: string, fallbackType: string) {
    const baseFieldName = this.getDraftStorageFieldName(fieldName);
    return (
      FIELD_TO_DOCUMENT_TYPE[baseFieldName] ??
      FIELD_TO_DOCUMENT_TYPE[fieldName] ??
      fallbackType
    );
  }

  private sanitizeFormData(formData: Record<string, unknown>) {
    const clone = { ...formData };
    delete clone.passportPhoto;
    delete clone.profilePhoto;
    delete clone.documents;

    if (Array.isArray(clone.previousEmployments)) {
      clone.previousEmployments = clone.previousEmployments;
    }

    return clone;
  }

  private serializeDraft(draft: any) {
    const expiresAt = new Date(draft.createdAt);
    expiresAt.setDate(expiresAt.getDate() + DRAFT_RETENTION_DAYS);

    return {
      id: draft.id,
      formData: draft.formData ?? {},
      currentStep: draft.currentStep,
      completedSteps: draft.completedSteps ?? [],
      partiallyFilledSteps: draft.partiallyFilledSteps ?? [],
      uiState: draft.uiState ?? null,
      lastSavedAt: draft.lastSavedAt,
      createdAt: draft.createdAt,
      expiresAt,
      documents: (draft.documents ?? []).map((doc: any) =>
        this.serializeDocument(doc),
      ),
    };
  }

  private serializeDocument(doc: any) {
    return {
      id: doc.id,
      fieldName: doc.fieldName,
      documentType: doc.documentType,
      fileName: doc.fileName,
      fileSize: doc.fileSize,
      mimeType: doc.mimeType,
      relationWithCandidate: doc.relationWithCandidate,
      memberName: doc.memberName,
      uploadedAt: doc.uploadedAt,
    };
  }

  private async safeUnlink(filePath: string) {
    try {
      await fs.unlink(filePath);
    } catch {
      // ignore
    }
  }
}
