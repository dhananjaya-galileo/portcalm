import { Request, Response, NextFunction } from "express";
import ErrorHandler from "./errorHandler.middleware";
import {
  PrismaClientKnownRequestError,
  PrismaClientValidationError,
} from "@prisma/client/runtime/client";
import { ZodError } from "zod";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

class GlobalErrorHandler {
  public handle(err: any, req: Request, res: Response, _next: NextFunction): void {
    // Handle Prisma known errors globally
    logger.error(`[${req.method} ${req.originalUrl}] ${err.message || err}`, {
      statusCode: err.statusCode,
      stack: err.stack,
    });

    // Handle Prisma known errors globally
    if (err instanceof PrismaClientKnownRequestError) {
      switch (err.code) {
        case "P2002": {
          const fields = (err.meta?.target as string[]) ?? [];
          const fieldName = fields.length ? fields.join(", ") : "value";
          res.status(409).json({
            status: 409,
            success: false,
            message: `A record with this ${fieldName} already exists. Please use a different value.`,
          });
          return;
        }
        case "P2025":
          res.status(404).json({
            status: 404,
            success: false,
            message: "The requested record was not found.",
          });
          return;
        case "P2003":
          res.status(400).json({
            status: 400,
            success: false,
            message: "This action cannot be completed because the record is linked to other records, or it references a record that does not exist.",
          });
          return;
        case "P2014":
          res.status(400).json({
            status: 400,
            success: false,
            message: "Cannot delete this record as it is linked to other records.",
          });
          return;
        case "P2016":
          res.status(400).json({
            status: 400,
            success: false,
            message: "A required field is missing. Please check your request.",
          });
          return;
      }
    }

    // Handle Prisma validation errors (wrong field types, missing required fields)
    if (err instanceof PrismaClientValidationError) {
      res.status(400).json({
        status: 400,
        success: false,
        message: "Invalid data provided. Please check all required fields.",
      });
      return;
    }

    // Handle Zod validation errors that bubble up without going through validate middleware
    if (err instanceof ZodError) {
      const messages = err.issues.map((issue) => {
        const field = issue.path.join(".");
        return field ? `${field}: ${issue.message}` : issue.message;
      });
      res.status(400).json({
        status: 400,
        success: false,
        message: messages.join("; "),
      });
      return;
    }

    // Allowlist: only the app's own ErrorHandler errors carry a hand-written, safe
    // message. Everything else (runtime errors, library/Prisma/subprocess errors,
    // plain `new Error(...)`) gets a generic message in every environment. The real
    // error is already logged above, server-side only.
    if (err instanceof ErrorHandler) {
      res.status(err.statusCode).json({
        status: err.statusCode,
        success: false,
        message: err.message || "Internal Server Error",
      });
      return;
    }

    res.status(500).json({
      status: 500,
      success: false,
      message: "Internal Server Error",
    });
  }
}

export default new GlobalErrorHandler().handle;