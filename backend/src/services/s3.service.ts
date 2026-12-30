import {
  PutObjectCommand,
  GetObjectCommand,
  S3Client,
  CopyObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { hasPdfSignature } from "../utils/pdf-buffer.util";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3Client } from "../config/s3.config";
import { Readable } from "stream";
import { v4 as uuidv4 } from "uuid";
import path from "path";
import {
  writeFileSync,
  existsSync,
  unlinkSync,
} from "fs";
import { DocumentService } from "../modules/templateEngine/services/document.service";

export class S3Service {
  private readonly bucket: string;
  private readonly client: S3Client;
  private readonly prefix: string;

  constructor(bucket?: string, client?: S3Client) {
    this.bucket = bucket || process.env.AWS_BUCKET_NAME!;
    this.client = client || s3Client;

    this.prefix = process.env.AWS_BUCKET_PREFIX || "";

    if (!this.bucket) {
      throw new Error("AWS_BUCKET_NAME is not defined");
    }
  }

  // ----------------------------------
  // KEY GENERATION (CORE LOGIC)
  // ----------------------------------

  public generateEntityKey(
    entitySuffix: string,
    entityId: string,
    documentType: string,
    index?: number,
    extension?: string,
  ): string {
    const ext = extension ? `.${extension}` : ".pdf";

    const sanitizedSuffix = entitySuffix
      ? entitySuffix.replace(/[^a-zA-Z0-9_-]/g, "")
      : "";
    // Document types such as "Education Certificates (GCE O/L, GCE A/L, ...)" contain "/".
    // Inside an S3 key that creates extra folders, so anything that reads the file name from
    // the key (basename / split("/").pop()) saw only the tail: "L, and other educational
    // certificates)" (PP-1333). Keep the type readable but keep it to one path segment.
    const safeDocumentType = documentType.replace(/[\\/]+/g, "-");
    const finalDocumentType =
      index && index > 0 ? `${safeDocumentType}-${index}` : safeDocumentType;

    const basePath = `${sanitizedSuffix}/${entityId}/${finalDocumentType}_${Date.now()}${ext}`;

    return this.prefix ? `${this.prefix}/${basePath}` : basePath;
  }

  private validateKey(key: string) {
    if (!key) {
      throw new Error("S3 key cannot be empty");
    }

    if (key.includes("..")) {
      throw new Error("Invalid S3 key path");
    }

    if (key.startsWith("/")) {
      throw new Error("S3 key should not start with a slash");
    }
  }

  // ----------------------------------
  // UPLOAD FLOW
  // ----------------------------------

  public async createUploadRequest(params: {
    entitySuffix: string;
    entityId: string;
    documentType: string;
    contentType: string;
    expiresIn?: number;
  }) {
    const {
      entitySuffix,
      entityId,
      documentType,
      contentType,
      expiresIn = 300,
    } = params;

    const key = this.generateEntityKey(entitySuffix, entityId, documentType);

    const uploadUrl = await this.getSignedUploadUrl(
      key,
      contentType,
      expiresIn,
    );

    return {
      fileId: path.basename(key, path.extname(key)),
      s3Key: key,
      uploadUrl,
    };
  }

  // ----------------------------------
  // SERVER SIDE DIRECT UPLOAD (OPTIONAL)
  // ----------------------------------

  public async uploadFile(params: {
    key: string;
    body: Buffer;
    contentType: string;
    metadata?: Record<string, string>;
  }) {
    const { key, body, contentType, metadata } = params;

    this.validateKey(key);

    try {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        Metadata: { ...metadata, originalName: encodeURIComponent(metadata?.originalname || '') },
        ContentDisposition: "inline",
      });

      const response = await this.client.send(command);

      return {
        key,
        etag: response.ETag,
      };
    } catch (error: any) {
      throw new Error(`S3 upload failed: ${error.message}`);
    }
  }

  public async getSignedUploadUrl(
    key: string,
    contentType?: string,
    expiresIn: number = 300,
  ): Promise<string> {
    this.validateKey(key);

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });

    return getSignedUrl(this.client, command, { expiresIn });
  }

  // ----------------------------------
  // DOWNLOAD FLOW (SECURE)
  // ----------------------------------

  public async getCandidateDownloadUrl(params: {
    candidateId: string;
    fileRecord: { candidateId: string; s3Key: string };
    expiresIn?: number;
  }): Promise<string> {
    const { candidateId, fileRecord, expiresIn = 300 } = params;

    // Strict ownership validation
    if (fileRecord.candidateId !== candidateId) {
      throw new Error("Unauthorized access to file");
    }

    return this.getSignedDownloadUrl(fileRecord.s3Key, expiresIn);
  }

  public async getSignedDownloadUrl(
    key: string,
    expiresIn: number = 300,
    filename?: string,
  ): Promise<string> {
    this.validateKey(key);

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(filename && {
        ResponseContentDisposition: `attachment; filename="${filename}"`,
      }),
    });

    return getSignedUrl(this.client, command, { expiresIn });
  }


  // ----------------------------------
  // UTILITIES
  // ----------------------------------

  public async fileExists(key: string): Promise<boolean> {
    this.validateKey(key);

    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      await this.client.send(command);
      return true;
    } catch {
      return false;
    }
  }

  public async copyFile(sourceKey: string, destinationKey: string) {
    this.validateKey(sourceKey);
    this.validateKey(destinationKey);

    try {
      const copyCommand = new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: encodeURIComponent(`${this.bucket}/${sourceKey}`),
        Key: destinationKey,
      });

      await this.client.send(copyCommand);
    } catch (error: any) {
      throw new Error(`File copy failed: ${error.message}`);
    }
  }

  public async moveFile(sourceKey: string, destinationKey: string) {
    this.validateKey(sourceKey);
    this.validateKey(destinationKey);

    try {
      await this.copyFile(sourceKey, destinationKey);

      const deleteCommand = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: sourceKey,
      });

      await this.client.send(deleteCommand);
    } catch (error: any) {
      throw new Error(`File move failed: ${error.message}`);
    }
  }

  public async deleteFile(key: string) {
    this.validateKey(key);

    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      await this.client.send(command);
    } catch (error: any) {
      throw new Error(`File delete failed: ${error.message}`);
    }
  }

  public async getFileStreamByPath(
    key: string,
    options?: { convertDocxToPdf?: boolean },
  ): Promise<{
    stream: Readable;
    contentType?: string;
    contentLength?: number;
  }> {
    this.validateKey(key);
    const convertDocxToPdf = options?.convertDocxToPdf !== false;

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    const response = await this.client.send(command);

    if (!response.Body) {
      throw new Error("File not found in S3");
    }

    const isDocx =
      response.ContentType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      key.toLowerCase().endsWith(".docx");

    /* =========================================================
       NORMAL FILE (PDF/IMG/etc) → return S3 stream directly
    ========================================================= */

    if (!isDocx || !convertDocxToPdf) {
      return {
        stream: response.Body as Readable,
        contentType: response.ContentType,
        contentLength: response.ContentLength,
      };
    }

    /* =========================================================
       DOCX → PDF CONVERSION (CRITICAL FIX)
       Must return FILE STREAM, not Buffer stream
    ========================================================= */

    const s3Stream = response.Body as Readable;
    const chunks: Buffer[] = [];

    for await (const chunk of s3Stream) {
      chunks.push(Buffer.from(chunk));
    }

    const docxBuffer = Buffer.concat(chunks);

    // A signed official letter is stored as a PDF under its ".docx" key: serve it as it is.
    if (hasPdfSignature(docxBuffer)) {
      const passthrough = new Readable();
      passthrough.push(docxBuffer);
      passthrough.push(null);
      return {
        stream: passthrough,
        contentType: "application/pdf",
        contentLength: docxBuffer.length,
      };
    }

    const id = uuidv4();
    const tempDocx = path.resolve(`temp_${id}.docx`);

    writeFileSync(tempDocx, docxBuffer);

    try {
      DocumentService.blankUnfilledTagsInFile(tempDocx);
      const pdfBuffer = await DocumentService.convertDocxPathToPdf(tempDocx);
      unlinkSync(tempDocx);

      const pdfStream = new Readable();
      pdfStream.push(pdfBuffer);
      pdfStream.push(null);

      return {
        stream: pdfStream,
        contentType: "application/pdf",
        contentLength: pdfBuffer.length,
      };
    } catch (err) {
      if (existsSync(tempDocx)) unlinkSync(tempDocx);
      throw err;
    }
  }

  public async getFileStreamRawByPath(key: string): Promise<{
    stream: Readable;
    contentType?: string;
    contentLength?: number;
  }> {
    this.validateKey(key);

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    const response = await this.client.send(command);

    if (!response.Body) {
      throw new Error("File not found in S3");
    }

    return {
      stream: response.Body as Readable,
      contentType: response.ContentType,
      contentLength: response.ContentLength,
    };
  }

  public async getFileByKey(key: string): Promise<{
    buffer: Buffer;
    contentType?: string;
    contentLength?: number;
  }> {
    this.validateKey(key);

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    try {
      const response = await this.client.send(command);

      if (!response.Body) {
        throw new Error("File not found in S3");
      }

      // Convert stream to buffer
      const stream = response.Body as Readable;
      const chunks: Buffer[] = [];

      for await (const chunk of stream) {
        chunks.push(Buffer.from(chunk));
      }

      const buffer = Buffer.concat(chunks);

      return {
        buffer,
        contentType: response.ContentType,
        contentLength: response.ContentLength,
      };
    } catch (error: any) {
      throw new Error(`Failed to fetch file from S3: ${error.message}`);
    }
  }

  // ----------------------------------
  // GETTERS
  // ----------------------------------

  public getBucket(): string {
    return this.bucket;
  }

  public getClient(): S3Client {
    return this.client;
  }
}
