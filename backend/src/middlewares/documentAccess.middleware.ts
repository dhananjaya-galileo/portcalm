import { Request, Response, NextFunction } from "express";
import { JwtPayload } from "jsonwebtoken";
import { Role } from "../config/roles";
import { UserRequest } from "../types/express";
import { ROLE_DOCUMENT_ACCESS } from "../config/documentAccess.config";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";
import {
  canDivisionRoleAccessOfferLetterFile,
  isDivisionRole,
  isOfferLetterDocType,
} from "../utils/documentAccess.utils";
import { Logger } from "../utils/logger";
import { ENV } from "../config/env";
import { canonicalKey, keyVariants } from "../utils/documentKey";
import { canAccessOwner } from "../services/documentAccess.service";

const logger = Logger.getInstance();

export const validateDocumentAccess = () => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const rawKey = req.query.key;
    if (!rawKey || typeof rawKey !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "Missing 'key' query parameter" });
    }

    let resolvedKey = String(rawKey).trim();
    try {
      resolvedKey = decodeURIComponent(resolvedKey);
      try {
        resolvedKey = decodeURIComponent(resolvedKey);
      } catch {
        // ignore nested decode errors
      }
    } catch {
      // keep raw key when decode fails
    }

    // Extract filename from S3 key (handling both / and \ just in case)
    let docName = resolvedKey.split(/[/\\]/).pop() || "";

    // Recursively strip extensions like .pdf, .pdf.pdf, etc.
    while (docName.includes(".") && docName.lastIndexOf(".") > 0) {
      docName = docName.substring(0, docName.lastIndexOf("."));
    }

    // Normalize for mapping
    const result = docName
      .toUpperCase()
      .replace(/^SIGNED_/i, "") // Strip SIGNED_ prefix
      .replace(/_\d+(_\d+)*$/, "") // Strip one or more trailing timestamps
      .trim();

    const user = (req as UserRequest).user as JwtPayload & { role: Role };

    const allowedDocs = ROLE_DOCUMENT_ACCESS[user.role];
    if (!allowedDocs) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to access this document",
      });
    }

    logger.info(`[DocumentAccess] User: ${user.role}, docName: ${docName}, normalized: ${result}`);

    let mappedDocType = result;
    // Mapping for dynamically generated filenames
    if (result.includes("SERVICE_LETTER")) {
      mappedDocType = DOCUMENT_TYPES.SERVICE_LETTER;
    } else if (result.includes("CONFIRMATION_OF_ALLOWANCE_ENTITLEMENT")) {
      mappedDocType = DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT;
    } else if (result.includes("CONFIRMATION_OF_PROBATION_AND_SALARY_INCREMENT")) {
      mappedDocType = DOCUMENT_TYPES.CONFIRM_PROBATION_SALARY;
    } else if (result.includes("CONFIRMATION_OF_PROBATION")) {
      mappedDocType = DOCUMENT_TYPES.CONFIRM_PROBATION;
    } else if (result.includes("CONFIRMATION_OF_SALARY_INCREMENT")) {
      mappedDocType = DOCUMENT_TYPES.CONFIRM_SALARY_INCREMENT;
    } else if (result.includes("PROMOTION_WITH_SALARY_INCREMENT") || result.includes("PERF_PROMO") || result.includes("PERF-PROMO")) {
      mappedDocType = DOCUMENT_TYPES.PROMOTION_WITH_SALARY;
    } else if (result.includes("TERMINATION_DETAILED")) {
      mappedDocType = DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED;
    } else if (result.includes("TERMINATION")) {
      mappedDocType = DOCUMENT_TYPES.TERMINATION_LETTER;
    } else if (result.includes("VISA_CANCELLATION_REQUEST") || result === "SIGNED-REQUEST-LETTER") {
      mappedDocType = DOCUMENT_TYPES.VISA_CANCELLATION_REQUEST;
    } else if (result.includes("CONTRACT_RENEWAL") || result.includes("GENERAL_EMPLOYMENT_CONTRACT") || result.includes("GENERAL-EMPLOYMENT-CONTRACT")) {
      mappedDocType = DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT;
    } else if (result.includes("PERF-ADHOC") || result.includes("PERF_ADHOC") || result.includes("ADHOC-LETTER") || result.includes("ADHOC_LETTER") || result.includes("ADHOC")) {
      mappedDocType = DOCUMENT_TYPES.PERFORMANCE_ADHOC;
    } else if (result.includes("RESIGNATION_LETTER")) {
      mappedDocType = DOCUMENT_TYPES.RESIGNATION_LETTER;
    } else if (result.includes("FIRST_WARNING")) {
      mappedDocType = DOCUMENT_TYPES.FIRST_WARNING_LETTER;
    } else if (result.includes("SUSPENSION")) {
      mappedDocType = DOCUMENT_TYPES.SUSPENSION_LETTER;
    } else if (result.includes("CESSATION_OF_EMPLOYMENT")) {
      mappedDocType = DOCUMENT_TYPES.CESSATION_OF_EMPLOYMENT;
    } else if (result.includes("WARNING_LETTER_TEMPLATE_POOR_ATTENDANCE") || result.includes("POOR_ATTENDANCE")) {
      mappedDocType = DOCUMENT_TYPES.WARNING_POOR_ATTENDANCE;
    }

    let typeAllowed = allowedDocs.has(mappedDocType);
    if (typeAllowed) {
      logger.info(`Access GRANTED for role ${user.role} to document type ${mappedDocType}`);
    }

    // Division ER/Head: offer letters only after Sr. Manager HR signs (isApproved on document)
    if (
      !typeAllowed &&
      isDivisionRole(user.role) &&
      isOfferLetterDocType(mappedDocType) &&
      (await canDivisionRoleAccessOfferLetterFile(resolvedKey))
    ) {
      logger.info(
        `Access GRANTED for role ${user.role} to signed offer letter ${mappedDocType}`,
      );
      typeAllowed = true;
    }

    if (typeAllowed) {
      // Owner check: the type is allowed, now is it THIS person's file?
      // In "log" mode a failed check is only recorded; "enforce" returns 403.
      // The file route serves res.locals.fileKey, the same key checked here.
      const key = canonicalKey(rawKey);
      let ownerOk = false;
      let reason = "unsafe-key";
      try {
        if (key) {
          const decision = await canAccessOwner(
            { id: user.id, email: user.email, role: user.role },
            keyVariants(key, process.env.AWS_BUCKET_PREFIX || ""),
            mappedDocType,
          );
          ownerOk = decision.allowed;
          reason = decision.reason;
        }
      } catch (err) {
        reason = "check-error";
        logger.error("[DocumentAccess] owner check error", {
          userId: user.id,
          role: user.role,
          docType: mappedDocType,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      if (!ownerOk) {
        logger.warn("[DocumentAccess] owner check failed", {
          userId: user.id,
          role: user.role,
          docType: mappedDocType,
          reason,
          mode: ENV.DOCUMENT_ACCESS_MODE,
        });
        if (ENV.DOCUMENT_ACCESS_MODE === "enforce") {
          return res.status(403).json({
            success: false,
            message: "You are not allowed to access this document",
          });
        }
      }
      res.locals.fileKey = rawKey.trim();
      return next();
    }

    logger.warn(`Access DENIED for role ${user.role}. Mapped type: ${mappedDocType}, Original: ${result}`);
    logger.info("Allowed types for this role:", Array.from(allowedDocs));
    return res.status(403).json({
      success: false,
      message: "You are not allowed to access this document",
    });
  };
};