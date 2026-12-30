import fs from "fs";
import path from "path";
import zlib from "zlib";
import { Readable } from "stream";
import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { s3Client } from "../config/s3.config";
import { Logger } from "../utils/logger";
import { Response } from "express";

const logger = Logger.getInstance();
const LOG_DIR = path.join(process.cwd(), "logs");

function s3LogPrefix(): string {
  const base = "system-logs";
  const bucketPrefix = (process.env.AWS_BUCKET_PREFIX || "").replace(/^\/+|\/+$/g, "");
  return bucketPrefix ? `${bucketPrefix}/${base}` : base;
}

export class LogArchivalService {
  private readonly bucket: string;

  constructor() {
    this.bucket = process.env.AWS_BUCKET_NAME!;
    if (!this.bucket) throw new Error("AWS_BUCKET_NAME is not defined");
  }

  // ── Local helpers ──────────────────────────────────────────────────────────

  getLocalLogDates(): string[] {
    if (!fs.existsSync(LOG_DIR)) return [];
    return fs
      .readdirSync(LOG_DIR)
      .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f))
      .sort();
  }

  getLocalLogHours(date: string): string[] {
    const dateDir = path.join(LOG_DIR, date);
    if (!fs.existsSync(dateDir)) return [];
    return fs
      .readdirSync(dateDir)
      .filter((h) => /^\d{2}$/.test(h))
      .sort();
  }

  getLocalLogFiles(date: string, hour: string, type: string): string[] {
    const hourDir = path.join(LOG_DIR, date, hour);
    if (!fs.existsSync(hourDir)) return [];
    return fs
      .readdirSync(hourDir)
      .filter((f) => f.startsWith(type))
      .map((f) => path.join(hourDir, f))
      .sort();
  }

  private localDateString(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  /** True if the given date is still within the 3-day local retention window */
  isWithinRetentionWindow(date: string): boolean {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 2);
    return date >= this.localDateString(cutoff);
  }

  /** Dates that are older than `days` days */
  getDatesOlderThan(days: number): string[] {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = this.localDateString(cutoff);
    return this.getLocalLogDates().filter((d) => d < cutoffStr);
  }

  // ── S3 helpers ─────────────────────────────────────────────────────────────

  private buildS3Key(date: string, hour: string, filename: string): string {
    return `${s3LogPrefix()}/${date}/${hour}/${filename}`;
  }

  async existsInS3(date: string, hour: string, filename: string): Promise<boolean> {
    const s3Name = filename.endsWith(".gz") ? filename : `${filename}.gz`;
    try {
      await s3Client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: this.buildS3Key(date, hour, s3Name) })
      );
      return true;
    } catch {
      return false;
    }
  }

  async listS3LogFiles(date: string, hour: string): Promise<string[]> {
    const prefix = this.buildS3Key(date, hour, "");
    const result = await s3Client.send(
      new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix })
    );
    return (result.Contents ?? [])
      .map((obj) => path.basename(obj.Key!))
      .sort();
  }

  // ── Upload ─────────────────────────────────────────────────────────────────

  async uploadFileToS3(localPath: string, date: string, hour: string): Promise<void> {
    const filename = path.basename(localPath);
    const s3Name = filename.endsWith(".gz") ? filename : `${filename}.gz`;
    const key = this.buildS3Key(date, hour, s3Name);

    const fileStream = fs.createReadStream(localPath);
    const body = filename.endsWith(".gz")
      ? fileStream
      : fileStream.pipe(zlib.createGzip({ level: 9 }));

    const upload = new Upload({
      client: s3Client,
      queueSize: 4,       // 4 concurrent parts
      partSize: 5 * 1024 * 1024, // 5 MB per part (S3 minimum)
      leavePartsOnError: false,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: "application/gzip",
      },
    });

    await upload.done();
    logger.info(`[LogArchival] Uploaded ${filename} → s3://${this.bucket}/${key}`);
  }

  async uploadDateLogsToS3(date: string): Promise<{ uploaded: number; failed: number }> {
    const hours = this.getLocalLogHours(date);
    let uploaded = 0;
    let failed = 0;

    for (const hour of hours) {
      const hourDir = path.join(LOG_DIR, date, hour);
      const files = fs.readdirSync(hourDir);

      for (const filename of files) {
        const filePath = path.join(hourDir, filename);
        if (fs.statSync(filePath).isFile()) {
          try {
            await this.uploadFileToS3(filePath, date, hour);
            uploaded++;
          } catch (err: any) {
            failed++;
            logger.error(`[LogArchival] Failed to upload ${filePath}`, { error: err.message });
          }
        }
      }
    }

    return { uploaded, failed };
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  async isDateFullyBackedUp(date: string): Promise<boolean> {
    const hours = this.getLocalLogHours(date);
    if (hours.length === 0) return true;

    for (const hour of hours) {
      const hourDir = path.join(LOG_DIR, date, hour);
      const files = fs
        .readdirSync(hourDir)
        .filter((f) => fs.statSync(path.join(hourDir, f)).isFile());

      for (const filename of files) {
        if (!(await this.existsInS3(date, hour, filename))) return false;
      }
    }
    return true;
  }

  deleteLocalDateLogs(date: string): void {
    const dateDir = path.join(LOG_DIR, date);
    if (!fs.existsSync(dateDir)) return;
    fs.rmSync(dateDir, { recursive: true, force: true });
    logger.info(`[LogArchival] Deleted local logs for ${date}`);
  }

  // ── Stream local ───────────────────────────────────────────────────────────

  async streamLocalLogs(
    date: string,
    hour: string,
    type: "combined" | "error" | "exceptions" | "rejections",
    maxFiles: number,
    res: Response
  ): Promise<void> {
    const files = this.getLocalLogFiles(date, hour, type).slice(0, maxFiles);

    if (files.length === 0) {
      res.status(404).json({ success: false, message: "No local log files found" });
      return;
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Transfer-Encoding", "chunked");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="logs-${date}-${hour}-${type}.txt"`
    );

    for (const filePath of files) {
      await new Promise<void>((resolve, reject) => {
        const fileStream = fs.createReadStream(filePath);
        const source: NodeJS.ReadableStream = filePath.endsWith(".gz")
          ? fileStream.pipe(zlib.createGunzip())
          : fileStream;
        source.on("data", (chunk) => res.write(chunk));
        source.on("end", resolve);
        source.on("error", reject);
      });
      res.write("\n");
    }

    res.end();
  }

  // ── Stream from S3 ─────────────────────────────────────────────────────────

  async streamS3Logs(
    date: string,
    hour: string,
    type: "combined" | "error" | "exceptions" | "rejections",
    maxFiles: number,
    res: Response
  ): Promise<void> {
    const allFiles = await this.listS3LogFiles(date, hour);
    const matching = allFiles.filter((f) => f.startsWith(type)).slice(0, maxFiles);

    if (matching.length === 0) {
      res.status(404).json({ success: false, message: "No log files found in S3 for the given parameters" });
      return;
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Transfer-Encoding", "chunked");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="logs-${date}-${hour}-${type}.txt"`
    );

    for (const filename of matching) {
      const key = this.buildS3Key(date, hour, filename);

      const result = await s3Client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      const s3Stream = result.Body as Readable;
      const decompressed = s3Stream.pipe(zlib.createGunzip());

      await new Promise<void>((resolve, reject) => {
        decompressed.on("data", (chunk) => res.write(chunk));
        decompressed.on("end", resolve);
        decompressed.on("error", reject);
      });

      res.write("\n");
    }

    res.end();
  }
}
