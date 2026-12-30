import { S3Service } from "../../../services/s3.service";
import { UserDocumentRepository } from "../repositories/userDocument.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const s3Service = new S3Service();

export class UserDocumentService {
  private repository = new UserDocumentRepository();


  async uploadDocument(userId: string, file: Express.Multer.File) {
    const ext = (file.originalname.split(".").pop() || "png").toLowerCase();
    const safeExt = ["png", "jpg", "jpeg"].includes(ext) ? ext : "png";
    const s3Key = s3Service.generateEntityKey(
      "user",
      userId,
      "sign",
      undefined,
      safeExt,
    );

    await s3Service.uploadFile({
      key: s3Key,
      body: file.buffer,
      contentType: file.mimetype,
    });

    return this.repository.create({
      user: { connect: { id: userId } },
      fileName: file.originalname,
      fileKey: s3Key,
      fileSize: file.size,
      mimeType: file.mimetype,
      createdBy: userId,
    });
  }

  async getDocuments(userId: string) {
    return this.repository.findByUserId(userId);
  }

  async viewDocument(id: string, userId: string) {
    const doc = await this.repository.findById(id);
    if (!doc) throw new ErrorHandler("Document not found", 404);
    if (doc.userId !== userId) throw new ErrorHandler("Access denied", 403);

    const url = await s3Service.getSignedDownloadUrl(doc.fileKey, 300);
    return {
      document: {
        id: doc.id,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        fileSize: doc.fileSize,
        notes: doc.notes,
        isApproved: doc.isApproved,
        createdAt: doc.createdAt,
      },
      url,
    };
  }

  async editDocument(
    id: string,
    userId: string,
    data: { fileName?: string; notes?: string },
    file?: Express.Multer.File
  ) {
    const doc = await this.repository.findById(id);
    if (!doc) throw new ErrorHandler("Document not found", 404);
    if (doc.userId !== userId) throw new ErrorHandler("Access denied", 403);

    const updateData: any = {
      updatedAt: new Date(),
      updatedBy: userId,
    };

    if (data.fileName) updateData.fileName = data.fileName;
    if (data.notes !== undefined) updateData.notes = data.notes;

    if (file) {
      // Replace the file: delete old one, upload new one
      await s3Service.deleteFile(doc.fileKey);

      const ext = (file.originalname.split(".").pop() || "png").toLowerCase();
      const safeExt = ["png", "jpg", "jpeg"].includes(ext) ? ext : "png";
      const s3Key = s3Service.generateEntityKey(
        "user",
        userId,
        "sign",
        undefined,
        safeExt,
      );
      await s3Service.uploadFile({
        key: s3Key,
        body: file.buffer,
        contentType: file.mimetype,
      });

      updateData.fileKey = s3Key;
      updateData.fileName = data.fileName || file.originalname;
      updateData.fileSize = file.size;
      updateData.mimeType = file.mimetype;
    }

    return this.repository.update(id, updateData);
  }

  async deleteDocument(id: string, userId: string) {
    const doc = await this.repository.findById(id);
    if (!doc) throw new ErrorHandler("Document not found", 404);
    if (doc.userId !== userId) throw new ErrorHandler("Access denied", 403);

    await s3Service.deleteFile(doc.fileKey);
    return this.repository.softDelete(id, userId);
  }
}
