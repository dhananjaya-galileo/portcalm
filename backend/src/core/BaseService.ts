import { Record } from "@prisma/client/runtime/client";
import { prisma } from "../lib/prisma";
import ErrorHandler from "../middlewares/errorHandler.middleware";
import { Prisma } from "../../prisma/generated/prisma/client";

export abstract class BaseService {
  // A message with a client status (below 500) is meant for the user, so it must be an ErrorHandler:
  // the error handler shows the message of ErrorHandler errors only. 500 stays a plain Error (generic text).
  protected throwError(message: string, statusCode = 500, errors?: any): never {
    if (statusCode < 500) {
      const handled: any = new ErrorHandler(message, statusCode);
      handled.errors = errors;
      throw handled;
    }
    const error: any = new Error(message);
    error.statusCode = statusCode;
    error.errors = errors;
    throw error;
  }

  protected ensureExists<T>(
    entity: T | null,
    message = "Resource not found",
    statusCode = 404,
  ): T {
    if (!entity) {
      this.throwError(message, statusCode);
    }
    return entity;
  }

  protected getPaginationParams(query: any) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Number(query.limit) || 10, 100);
    const skip = (page - 1) * limit;

    return { page, limit, skip };
  }

  async executeInTransaction<T>(
    callback: (tx: any) => Promise<T>,
    context?: string, // Optional context for better error messages
  ): Promise<T> {
    try {
      return await prisma.$transaction(
        async (tx) => {
          return await callback(tx);
        },
        {
          timeout: 60000, // ✅ 60 seconds (increase as needed)
          maxWait: 5000, // optional
        },
      );
    } catch (error) {
      if (this.shouldFallbackToRegularExecution(error)) {
        console.warn(
          `Transaction startup failed${context ? ` for ${context}` : ""}; retrying without transaction`,
          {
            error: error instanceof Error ? error.message : error,
            context,
            timestamp: new Date().toISOString(),
          },
        );
        return await callback(undefined as any);
      }

      // Log the error for debugging
      console.error(`Transaction failed${context ? ` in ${context}` : ""}:`, {
        error: error instanceof Error ? error.message : error,
        stack: error instanceof Error ? error.stack : undefined,
        context,
        timestamp: new Date().toISOString(),
      });

      // Re-throw custom errors as-is (like ErrorHandler)
      if (error instanceof ErrorHandler) {
        throw error;
      }

      // Handle Prisma-specific errors
      if (error) {
        console.error("Error code:", error);
        throw this.handlePrismaError(error, context);
      }

      // Handle other errors
      throw new ErrorHandler(
        `Transaction failed${context ? ` during ${context}` : ""}: ${error instanceof Error ? error.message : "Unknown error"
        }`,
        500,
      );
    }
  }

  private shouldFallbackToRegularExecution(error: unknown): boolean {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    const prismaError = error as Prisma.PrismaClientKnownRequestError | undefined;

    return (
      prismaError?.code === "P2028" ||
      message.includes("unable to start a transaction") ||
      message.includes("transaction api error") ||
      message.includes("timed out") ||
      message.includes("connect")
    );
  }

  /**
   * Converts Prisma error codes to user-friendly messages
   */
  private handlePrismaError(
    error: unknown,
    context?: string,
  ): ErrorHandler {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const errorMap: Record<
        string,
        { message: string; status: number }
      > = {
        P2002: { message: "A record with this data already exists", status: 409 },
        P2025: { message: "Record not found", status: 404 },
        P2003: { message: "Foreign key constraint failed", status: 400 },
        P2014: { message: "Invalid relation reference", status: 400 },
        P2034: { message: "Transaction conflict - please try again", status: 409 },
      };

      const errorInfo =
        errorMap[error.code] ?? {
          message: "Something went wrong",
          status: 500,
        };

      return new ErrorHandler(
        `${errorInfo.message}${context ? ` during ${context}` : ""}`,
        errorInfo.status,
      );
    }

    const message = error instanceof Error ? error.message : "Unexpected error";
    return new ErrorHandler(message, 500);
  }
}
