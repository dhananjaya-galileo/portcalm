// src/utils/logger.ts

import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import fs from "fs";
import path from "path";

function safeStringify(obj: any): string {
  const seen = new WeakSet();
  return JSON.stringify(obj, (_key, value) => {
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) return "[Circular]";
      seen.add(value);
    }
    return value;
  });
}

const logDir = path.join(process.cwd(), "logs");
const auditDir = path.join(logDir, ".audit");
if (!fs.existsSync(auditDir)) {
  fs.mkdirSync(auditDir, { recursive: true });
}

const ensureCurrentHourlyLogDir = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hour = String(now.getHours()).padStart(2, "0");
  const hourlyDir = path.join(logDir, `${year}-${month}-${day}`, hour);
  if (!fs.existsSync(hourlyDir)) {
    fs.mkdirSync(hourlyDir, { recursive: true });
  }
};
ensureCurrentHourlyLogDir();

export class Logger {
  private static instance: Logger;
  private logger: winston.Logger;

  private constructor() {
    const isProduction = process.env.NODE_ENV === "production";

    const consoleFormat = winston.format.combine(
      winston.format.colorize(),
      winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
      winston.format.printf(
        ({ timestamp, level, message, ...meta }) =>
          `${timestamp} [${level}]: ${message} ${Object.keys(meta).length ? safeStringify(meta) : ""
          }`
      )
    );

    const fileFormat = winston.format.combine(
      winston.format.timestamp(),
      winston.format.json()
    );

    const rotateOptions = (name: string) => ({
      filename: path.join(logDir, "%DATE%", `${name}.log`),
      datePattern: "YYYY-MM-DD/HH",
      auditFile: path.join(auditDir, `${name}-audit.json`),
      zippedArchive: true,
      maxSize: "20m",
      maxFiles: "30d",
      createSymlink: false,
      mkdir: true,
      format: fileFormat,
    });

    this.logger = winston.createLogger({
      level: isProduction ? "info" : "debug",
      transports: [
        new winston.transports.Console({
          format: consoleFormat,
        }),
        new DailyRotateFile({ ...rotateOptions("error"), level: "error" }),
        new DailyRotateFile(rotateOptions("combined")),
      ],
      exceptionHandlers: [
        new winston.transports.Console({ format: consoleFormat }),
        new DailyRotateFile({ ...rotateOptions("exceptions"), level: "error" }),
      ],
      rejectionHandlers: [
        new winston.transports.Console({ format: consoleFormat }),
        new DailyRotateFile({ ...rotateOptions("rejections"), level: "error" }),
      ],
    });
  }

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  public info(message: string, meta?: any): void {
    this.logger.info(message, meta);
  }

  public error(message: string, meta?: any): void {
    this.logger.error(message, meta);
  }

  public warn(message: string, meta?: any): void {
    this.logger.warn(message, meta);
  }

  public debug(message: string, meta?: any): void {
    this.logger.info(message, meta);
  }

  // Helper to get the underlying winston logger (useful for morgan stream)
  public getWinstonLogger(): winston.Logger {
    return this.logger;
  }
}
