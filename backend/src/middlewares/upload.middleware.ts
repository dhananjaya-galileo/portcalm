// upload.middleware.ts
import multer from "multer";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";
import path from "path";
import fs from "fs";
import ErrorHandler from "./errorHandler.middleware";
import { Logger } from "../utils/logger";
import { toSingleSegmentName } from "../utils/fileName.util";

const logger = Logger.getInstance();

// Ensure upload directory exists
const uploadDir = "./uploads/temp";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename with timestamp
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const sanitizedOriginalName = file.originalname.replace(
      /[^a-zA-Z0-9.-]/g,
      "_",
    );
    cb(null, `${file.fieldname}-${uniqueSuffix}-${sanitizedOriginalName}`);
  },
});

// File filter for validation
const fileFilter = (req: any, file: any, cb: any) => {
  // preservePath (below) keeps "/" in the name; make it one segment before anything else reads it.
  file.originalname = toSingleSegmentName(file.originalname);
  const allowedMimeTypes = [
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/jpg",
  ];

  const allowedExtensions = [".pdf", ".png", ".jpg", ".jpeg"];
  const fileExtension = path.extname(file.originalname).toLowerCase();

  if (
    allowedMimeTypes.includes(file.mimetype) &&
    allowedExtensions.includes(fileExtension)
  ) {
    cb(null, true);
  } else {
    cb(
      new ErrorHandler("Invalid file type. Only PDF, PNG, JPG, JPEG allowed.", 400),
      false,
    );
  }
};

// Configure multer with limits
export const uploadLocalStorage = multer({
  storage: storage,
  fileFilter: fileFilter,
  // Without this busboy keeps only the text after the last "/" of the file name.
  preservePath: true,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max file size
    files: 20, // Maximum total files across all fields
  },
});

// Configure multer with 20MB limit for passport pages
export const uploadLocalStorageLargeFile = multer({
  storage: storage,
  fileFilter: fileFilter,
  // Without this busboy keeps only the text after the last "/" of the file name.
  preservePath: true,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20MB max file size for passport pages
    files: 20, // Maximum total files across all fields
  },
});

// In-memory upload for small files that are read straight from `file.buffer`
// (for example an approver's signature image). Same type filter and size cap as the
// disk uploads above, one file per request. Use `memoryUploadSingle(field)` in routes.
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1,
  },
});

export const memoryUploadSingle =
  (fieldName: string) => (req: any, res: any, next: any) =>
    memoryUpload.single(fieldName)(req, res, (err: any) =>
      err ? createHandleMulterError(5)(err, req, res, next) : next(),
    );

// Error handling middleware with configurable error message
export const createHandleMulterError = (maxSizeMB: number = 5) => {
  return (err: any, req: any, res: any, next: any) => {
    if (err instanceof multer.MulterError) {
      switch (err.code) {
        case "LIMIT_FILE_SIZE":
          return res.status(400).json({
            success: false,
            error: `File too large. Maximum size is ${maxSizeMB}MB per file.`,
          });
        case "LIMIT_FILE_COUNT":
          return res.status(400).json({
            success: false,
            error: "Too many files. Maximum is 20 files total.",
          });
        case "LIMIT_UNEXPECTED_FILE":
          return res.status(400).json({
            success: false,
            error: `Unexpected field: ${err.field}`,
          });
        default:
          // Other MulterError codes (LIMIT_PART_COUNT, LIMIT_FIELD_COUNT, etc.) carry
          // static, multer-authored messages — safe to return as-is.
          return res.status(400).json({
            success: false,
            error: err.message,
          });
      }
    } else if (err instanceof ErrorHandler) {
      // Errors we threw ourselves (e.g. fileFilter) carry a safe, hand-written message.
      return res.status(err.statusCode).json({
        success: false,
        error: err.message,
      });
    } else if (err) {
      // Anything else (disk I/O errors, etc.) may carry raw OS/file-path details — never
      // forward it to the client.
      logger.error(`[UPLOAD] Unexpected upload error: ${err.message}`, { stack: err.stack });
      return res.status(400).json({
        success: false,
        error: "Error uploading file.",
      });
    }
    next();
  };
};

// Default error handling for 5MB files
export const handleMulterError = createHandleMulterError(5);

// Error handling for 20MB files (passport pages)
export const handleMulterErrorLargeFile = createHandleMulterError(20);

function parseMultipartPayload(req: any) {
  try {
    if (typeof req.body?.data === "string") {
      return JSON.parse(req.body.data);
    }
    if (typeof req.body?.data === "object") {
      return req.body.data;
    }
  } catch {
    // ignore
  }
  return req.body || {};
}

function hasUploadedOrDraftFile(
  files: { [fieldname: string]: Express.Multer.File[] } | undefined,
  draftFieldNames: Set<string>,
  fieldName: string,
) {
  return !!files?.[fieldName]?.length || draftFieldNames.has(fieldName);
}

export const validateRequiredFiles = async (req: any, res: any, next: any) => {
  const files = req.files as
    | { [fieldname: string]: Express.Multer.File[] }
    | undefined;

  const payload = parseMultipartPayload(req);
  const isExpat = payload.isExpat === true || payload.isExpat === "true";
  const missing: string[] = [];

  let draftFieldNames = new Set<string>();
  const draftId = payload.draftId as string | undefined;
  const bulkRowNumberRaw = payload.bulkRowNumber;
  const bulkRowNumber =
    bulkRowNumberRaw !== undefined && bulkRowNumberRaw !== null
      ? Number(bulkRowNumberRaw)
      : undefined;
  const userId = req.user?.id as string | undefined;

  if (draftId && userId) {
    const { OnboardingDraftService } = await import(
      "../modules/onboarding/services/onboardingDraft.service"
    );
    const draftService = new OnboardingDraftService();
    draftFieldNames = await draftService.getDraftFieldNamesForValidation(
      draftId,
      userId,
      Number.isFinite(bulkRowNumber) ? bulkRowNumber : undefined,
    );
  }

  if (!isExpat) {
    if (
      !hasUploadedOrDraftFile(
        files,
        draftFieldNames,
        DOCUMENT_TYPES.PROFILE_PHOTO,
      )
    ) {
      missing.push(DOCUMENT_TYPES.PROFILE_PHOTO);
    }
    if (!hasUploadedOrDraftFile(files, draftFieldNames, DOCUMENT_TYPES.CV)) {
      missing.push(DOCUMENT_TYPES.CV);
    }
    if (
      !hasUploadedOrDraftFile(files, draftFieldNames, DOCUMENT_TYPES.NIC) &&
      !hasUploadedOrDraftFile(files, draftFieldNames, DOCUMENT_TYPES.PASSPORT)
    ) {
      missing.push(`${DOCUMENT_TYPES.NIC} or ${DOCUMENT_TYPES.PASSPORT}`);
    }
  } else {
    if (
      !hasUploadedOrDraftFile(files, draftFieldNames, DOCUMENT_TYPES.PASSPORT)
    ) {
      missing.push(DOCUMENT_TYPES.PASSPORT);
    }
    if (
      !hasUploadedOrDraftFile(
        files,
        draftFieldNames,
        DOCUMENT_TYPES.PASSPORT_PAGES,
      )
    ) {
      missing.push(DOCUMENT_TYPES.PASSPORT_PAGES);
    }
    if (
      !hasUploadedOrDraftFile(
        files,
        draftFieldNames,
        DOCUMENT_TYPES.PROFILE_PHOTO,
      )
    ) {
      missing.push(DOCUMENT_TYPES.PROFILE_PHOTO);
    }

    const visaImmigration = payload.visaImmigration;
    if (Array.isArray(visaImmigration)) {
      const relations = visaImmigration.map(
        (v: any) => v.relationWithCandidate,
      );

      if (
        relations.includes("SPOUSE") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.MARRIAGE_CERTIFICATE,
        )
      ) {
        missing.push(DOCUMENT_TYPES.MARRIAGE_CERTIFICATE);
      }
      if (
        relations.includes("SPOUSE") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.PASSPORT_SPOUSE,
        )
      ) {
        missing.push(DOCUMENT_TYPES.PASSPORT_SPOUSE);
      }
      if (
        relations.includes("SPOUSE") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.PASSPORT_SPOUSE_PAGES,
        )
      ) {
        missing.push(DOCUMENT_TYPES.PASSPORT_SPOUSE_PAGES);
      }
      if (
        relations.includes("CHILDREN") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.BIRTH_CERTIFICATE,
        )
      ) {
        missing.push(DOCUMENT_TYPES.BIRTH_CERTIFICATE);
      }
      if (
        relations.includes("CHILDREN") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.PASSPORT_CHILD,
        )
      ) {
        missing.push(DOCUMENT_TYPES.PASSPORT_CHILD);
      }
      if (
        relations.includes("CHILDREN") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.PASSPORT_CHILD_PAGES,
        )
      ) {
        missing.push(DOCUMENT_TYPES.PASSPORT_CHILD_PAGES);
      }
      if (
        relations.includes("DEPENDENT") &&
        !hasUploadedOrDraftFile(files, draftFieldNames, DOCUMENT_TYPES.AFFIDAVIT)
      ) {
        missing.push(DOCUMENT_TYPES.AFFIDAVIT);
      }
      if (
        relations.includes("DEPENDENT") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.PASSPORT_DEPENDENT,
        )
      ) {
        missing.push(DOCUMENT_TYPES.PASSPORT_DEPENDENT);
      }
      if (
        relations.includes("DEPENDENT") &&
        !hasUploadedOrDraftFile(
          files,
          draftFieldNames,
          DOCUMENT_TYPES.PASSPORT_DEPENDENT_PAGES,
        )
      ) {
        missing.push(DOCUMENT_TYPES.PASSPORT_DEPENDENT_PAGES);
      }
    }
  }

  if (missing.length > 0) {
    return res.status(400).json({
      success: false,
      error: `Missing required file(s): ${missing.join(", ")}`,
    });
  }

  next();
};
