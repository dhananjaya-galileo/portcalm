import { NextFunction, Request, Response } from "express";
import { ZodError, ZodSchema } from "zod";
import { BulkSignSignatoryDocumentsSchema } from "../modules/onboarding/validators/bulkSignSignatoryDocuments.schema";

// "SERVICE_FEE" -> "Service Fee", "feeName" -> "Fee Name"
const toTitleCase = (str: string) =>
  str
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

// For a feeConfiguration row, prefer its custom name, else its fee type label.
const describeFeeConfigItem = (item: any): string | null => {
  if (!item) return null;
  if (item.feeType === "CUSTOM" && item.feeName) return item.feeName;
  if (item.feeType) return toTitleCase(item.feeType);
  return null;
};

// Builds field errors keyed by the FULL path (e.g. "feeConfiguration.0.periodicity")
// instead of Zod's flatten(), which collapses nested/array paths down to just the
// top-level field name and loses which exact item/field failed. For flat fields
// (path length 1, e.g. "email") the key is unchanged.
//
// `data` is the raw (pre-validation) request payload, used only to resolve a
// human-readable label for known nested structures (currently feeConfiguration
// rows) in the message string — e.g. "Service Fee Periodicity" instead of
// "feeConfiguration.1.periodicity".
const formatZodError = (error: ZodError, data?: any) => {
  const formErrors: string[] = [];
  const fieldErrors: Record<string, string[]> = {};
  const friendlyMsgs: string[] = [];

  for (const issue of error.issues) {
    if (issue.path.length === 0) {
      formErrors.push(issue.message);
      friendlyMsgs.push(issue.message);
      continue;
    }

    const fullPath = issue.path.join(".");
    if (!fieldErrors[fullPath]) fieldErrors[fullPath] = [];
    fieldErrors[fullPath].push(issue.message);

    let label = fullPath;
    if (issue.path[0] === "feeConfiguration" && typeof issue.path[1] === "number") {
      const item = data?.feeConfiguration?.[issue.path[1]];
      const desc = describeFeeConfigItem(item);
      if (desc) {
        const restField = issue.path.slice(2).join(".");
        label = restField ? `${desc} ${toTitleCase(restField)}` : desc;
      }
    }
    friendlyMsgs.push(`${label}: ${issue.message}`);
  }

  return {
    errors: { formErrors, fieldErrors },
    message: friendlyMsgs.length > 0 ? friendlyMsgs.join("; ") : "Validation failed",
  };
};

export const validate =
  (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const { message, errors } = formatZodError(error, req.body);
        return res.status(400).json({
          success: false,
          message,
          errors,
        });
      }
      next(error);
    }
  };

export const validateQuery =
  (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = schema.parse(req.query);
      // Express 5 keeps query params as strings; assign does not override them.
      Object.defineProperty(req, "query", {
        value: parsed,
        writable: true,
        configurable: true,
        enumerable: true,
      });
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const { message, errors } = formatZodError(error);
        return res.status(400).json({
          success: false,
          message,
          errors,
        });
      }
      next(error);
    }
  };

export const validateParams =
  (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    try {
      req.params = schema.parse(req.params) as Request["params"];
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const { message, errors } = formatZodError(error);
        return res.status(400).json({
          success: false,
          message,
          errors,
        });
      }
      next(error);
    }
  };

export const validateMultipartData =
  (schema: ZodSchema) =>
  (req: Request, res: Response, next: NextFunction) => {
    let payload: any;
    try {
      // 1️Parse JSON from "data" field
      if (typeof req.body.data === "string") {
        payload = JSON.parse(req.body.data);
      } else if (typeof req.body.data === "object") {
        payload = req.body.data;
      } else {
        return res.status(400).json({
          success: false,
          message: "Invalid data format. Expected JSON in 'data' field",
        });
      }

      //  Inject S3 file info into documents BEFORE Zod validation
      if (
        req.files &&
        Array.isArray(req.files) &&
        payload.documents &&
        Array.isArray(payload.documents)
      ) {
        const files = req.files as Express.MulterS3.File[];

        payload.documents = payload.documents.map((doc: any, index: number) => {
          const file = files[index];

          if (!file) {
            throw new Error(`Missing file for document index ${index}`);
          }

          return {
            ...doc,
            fileUrl: file.location,
            fileSize: file.size,
            mimeType: file.mimetype,
          };
        });
      }

      //  NOW validate with Zod
      const validatedData = schema.parse(payload);

      //  Replace req.body with validated data
      req.body = validatedData;

      next();
    } catch (error) {
      if (error instanceof SyntaxError) {
        return res.status(400).json({
          success: false,
          message: "Invalid JSON format in 'data' field",
        });
      }

      if (error instanceof ZodError) {
        const { message, errors } = formatZodError(error, payload);
        return res.status(400).json({
          success: false,
          message,
          errors,
        });
      }

      next(error);
    }
  };

/**
 * Validates the multipart `items` field on the bulk-sign endpoint.
 * Parses the JSON string, validates with Zod, deduplicates, and replaces
 * req.body.items with the cleaned array so the controller needs no manual checks.
 */
export const validateBulkSign = (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = BulkSignSignatoryDocumentsSchema.parse({
      items: req.body.items,
    });
    req.body.items = parsed.items;
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      const { message, errors } = formatZodError(error);
      return res.status(400).json({ success: false, message, errors });
    }
    next(error);
  }
};
