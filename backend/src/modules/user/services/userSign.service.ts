import fs from "fs";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { S3Service } from "../../../services/s3.service";
import { prisma } from "../../../lib/prisma";

const SIGN_KEY_PREFIX = "user";
const SIGN_DOC_TYPE = "sign";

export class UserSignService {
  private s3Service = new S3Service();

  private generateNewSignKey(userId: string, ext: string = "png"): string {
    return this.s3Service.generateEntityKey(
      SIGN_KEY_PREFIX,
      userId,
      SIGN_DOC_TYPE,
      undefined,
      ext
    );
  }

  /** Fetch the stored sign document for a user from the DB (fileKey contains "sign"). */
  private async getSignDocument(userId: string) {
    return prisma.userDocument.findFirst({
      where: {
        userId,
        fileKey: { contains: "sign" },
        isDeleted: false,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async listByUserId(userId: string) {
    const doc = await this.getSignDocument(userId);
    if (!doc) return [];
    const fileUrl = await this.s3Service.getSignedDownloadUrl(doc.fileKey, 3600);
    return [{ id: userId, fileName: doc.fileName, fileKey: doc.fileKey, fileUrl }];
  }

  async getViewUrl(userId: string) {
    const doc = await this.getSignDocument(userId);
    if (!doc) throw new ErrorHandler("Sign not found", 404);
    const url = await this.s3Service.getSignedDownloadUrl(doc.fileKey, 300);
    return { url, signedUrl: url };
  }

  async uploadSign(userId: string, file: Express.Multer.File) {
    const ext = (file.originalname.split(".").pop() || "png").toLowerCase();
    const safeExt = ["png", "jpg", "jpeg"].includes(ext) ? ext : "png";
    const key = this.generateNewSignKey(userId, safeExt);

    const buffer = file.buffer ?? (file.path ? fs.readFileSync(file.path) : null);
    if (!buffer) throw new ErrorHandler("No file data", 400);

    await this.s3Service.uploadFile({
      key,
      body: buffer,
      contentType: file.mimetype,
    });

    // Replace existing sign document record
    await prisma.userDocument.deleteMany({
      where: { userId, fileKey: { contains: "sign" } },
    });
    await prisma.userDocument.create({
      data: {
        userId,
        fileName: file.originalname,
        fileKey: key,
        fileSize: buffer.length,
        mimeType: file.mimetype,
      },
    });

    const fileUrl = await this.s3Service.getSignedDownloadUrl(key, 3600);
    return { id: userId, fileName: file.originalname, fileKey: key, fileUrl };
  }

  async replaceSign(userId: string, file: Express.Multer.File) {
    return this.uploadSign(userId, file);
  }

  /**
   * Get the sign image buffer from S3 for PDF generation (e.g. offer letter approval).
   * Returns null if user has not uploaded a sign in profile.
   */
  async getUserSignBuffer(userId: string): Promise<Buffer | null> {
    const doc = await this.getSignDocument(userId);
    if (!doc) return null;
    const { buffer } = await this.s3Service.getFileByKey(doc.fileKey);
    return buffer;
  }
}
