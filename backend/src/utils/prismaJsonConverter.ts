import { Prisma } from "../../prisma/generated/prisma/client";


export class PrismaJsonConverter {
  /**
   * Convert any value to Prisma.InputJsonValue
   * Returns empty object for null/undefined values to satisfy type constraints
   */
  static toJson<T>(value: T): Prisma.InputJsonValue {
    const safeValue = value === null || value === undefined ? {} : value;
    return JSON.parse(JSON.stringify(safeValue));
  }
  
  /**
   * Convert with custom fallback
   */
  static toJsonWithFallback<T>(
    value: T, 
    fallback: Prisma.InputJsonValue = {}
  ): Prisma.InputJsonValue {
    if (value === null || value === undefined) {
      return fallback;
    }
    return JSON.parse(JSON.stringify(value));
  }
}