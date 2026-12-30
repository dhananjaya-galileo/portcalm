// utils/file-cleanup.util.ts
import fs from "fs/promises";
import path from "path";
import { Logger } from "./logger";

const logger = Logger.getInstance();

export class FileCleanupUtil {
  /**
   * Clean up old temp files (older than 1 hour)
   */
  static async cleanupTempFiles(tempDir: string = "./uploads/temp") {
    try {
      const files = await fs.readdir(tempDir);
      const now = Date.now();
      const oneHour = 60 * 60 * 1000;

      for (const file of files) {
        const filePath = path.join(tempDir, file);
        const stats = await fs.stat(filePath);

        if (now - stats.mtimeMs > oneHour) {
          await fs.unlink(filePath);
          logger.info(`Cleaned up old temp file: ${file}`);
        }
      }
    } catch (error) {
      logger.error("Error cleaning up temp files:", error);
    }
  }
}

// Run cleanup periodically (e.g., in your app initialization)
setInterval(() => {
  FileCleanupUtil.cleanupTempFiles();
}, 30 * 60 * 1000); // Every 30 minutes
