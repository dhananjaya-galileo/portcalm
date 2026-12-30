import { Request, Response, NextFunction } from "express";
import { LogArchivalService } from "../../../services/logArchival.service";
import { Logger } from "../../../utils/logger";
import { LogStreamQuery } from "../validators/log.schema";

const logger = Logger.getInstance();
const archivalService = new LogArchivalService();

export class LogController {
  /**
   * GET /logs/stream?date=YYYY-MM-DD&hour=HH&type=combined|error|exceptions|rejections&files=N
   *
   * Checks local storage first (3-day retention window). Falls back to S3
   * if the date is older. Decompresses on the server and streams plain text
   * to the client — S3 is never exposed directly.
   */
  async streamLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { date, hour, type, files } = req.query as unknown as LogStreamQuery;
      const maxFiles = Math.min(Number(files) || 10, 50);
      const logType = (["combined", "error", "exceptions", "rejections"].includes(type)
        ? type
        : "combined") as "combined" | "error" | "exceptions" | "rejections";

      const hasLocal =
        archivalService.isWithinRetentionWindow(date) &&
        archivalService.getLocalLogFiles(date, hour, logType).length > 0;

      if (hasLocal) {
        logger.info(`[LogController] Serving from local: ${date}/${hour}/${logType}`);
        await archivalService.streamLocalLogs(date, hour, logType, maxFiles, res);
      } else {
        logger.info(`[LogController] Serving from S3: ${date}/${hour}/${logType}`);
        await archivalService.streamS3Logs(date, hour, logType, maxFiles, res);
      }
    } catch (err: any) {
      if (res.headersSent) {
        logger.error("[LogController] Stream error after headers sent", { error: err.message });
        res.end();
      } else {
        next(err);
      }
    }
  }

  /**
   * GET /logs/available
   *
   * Returns the list of dates and hours available in local storage so the
   * admin UI can populate its date/hour picker.
   */
  async listAvailableLogs(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const dates = archivalService.getLocalLogDates();
      const data = dates.map((date) => ({
        date,
        hours: archivalService.getLocalLogHours(date),
        source: "local",
      }));

      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
}

export const logController = new LogController();
