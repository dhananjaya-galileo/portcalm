import express, { Router } from "express";
import path from "path";
import userRoutes from "../modules/user/routes/index";
import onboardingRoutes from "../modules/onboarding/routes/index";
import dependantOnboardingRoutes from "../modules/dependantOnboarding/routes/dependantOnboarding.routes";
import visaRoutes from "../modules/visa/routes/index";
import centralEmployeeRoutes from "../modules/employeeMasterData/routes/centralEmployee.routes";
import employeeMDRoutes from "../modules/employeeMasterData/routes/employeeMD.routes";
import employeeChangeRequestRoutes from "../modules/employeeMasterData/routes/employeeChangeRequest.routes";
import hrisRoutes from "../modules/hris/routes";
import forexRateRoutes from "../modules/forexRate/forexRate.routes";
import embassyRoutes from "../modules/embassy/embassy.routes";
import mailResilienceRoutes from "../modules/mailResilience/routes/mailResilience.routes";
import mailResilienceWebhookRoutes from "../modules/mailResilience/routes/mailResilienceWebhook.routes";
import pettyCashRoutes from "../modules/pettyCash/routes/pettyCash.routes";
import configRoutes from "../modules/config/routes/config.routes";
import auditRoutes from "../modules/audit/routes/audit.routes";
import billingRoutes from "../modules/billing/routes";
import payrollRoutes from "../modules/payroll/routes/index";
import officialLetterRoutes from "../modules/officialLetter/routes/officialLetter.routes";
import arrivalLetterRoutes from "../modules/arrivalLetter/routes/arrivalLetter.routes";
import documentSignatoryRuleRoutes from "../modules/documentSignatory/routes/documentSignatoryRule.routes";
import transferRoutes from "../modules/transfer/routes/index";
import logRoutes from "../modules/appLogs/routes/log.routes";
import { authenticate } from "../middlewares/auth.middleware";
import { validateDocumentAccess } from "../middlewares/documentAccess.middleware";
import { S3Service } from "../services/s3.service";
import { AsyncErrorHandler } from "../middlewares/catchAsyncError.middleware";
import { DocumentService } from "../modules/templateEngine/services/document.service";
import { PDFCompressionService } from "../services/pdfCompression.service";
import * as os from "os";
import * as fs from "fs";
import { randomUUID } from "crypto";
import { Logger } from "../utils/logger";
import { CandidateService } from "../modules/onboarding/services/candidate.service";

const logger = Logger.getInstance();

const s3Service = new S3Service();
const candidateService = new CandidateService();

// Matches candidate offer-letter S3 keys (e.g. "candidates/<id>/OFFER-LOCAL_<ts>.pdf").
// Pre-acceptance, these are still raw .docx files with unresolved Docxtemplater
// placeholder tags; getFileForViewOrDownload renders a placeholder-safe preview
// for them and falls through to the normal path for every other document type.
const OFFER_LETTER_KEY_PATTERN = /candidates\/[^/]+\/(OFFER-LOCAL|OFFER-EXPAT)_/i;

async function getFileStreamWithKeyFallback(rawKey: string) {
  const key = String(rawKey || "").trim();
  const bucketPrefix = (process.env.AWS_BUCKET_PREFIX || "").replace(
    /^\/+|\/+$/g,
    "",
  );

  const candidates: string[] = [];
  const pushKey = (k: string) => {
    const normalized = k.trim();
    if (!normalized) return;
    if (!candidates.includes(normalized)) candidates.push(normalized);
  };

  pushKey(key);
  try {
    const decoded = decodeURIComponent(key);
    pushKey(decoded);
    try {
      pushKey(decodeURIComponent(decoded));
    } catch {
      // ignore invalid nested encoding
    }
  } catch {
    // ignore malformed encoding
  }

  if (bucketPrefix) {
    for (const k of [...candidates]) {
      if (!k.startsWith(`${bucketPrefix}/`)) {
        pushKey(`${bucketPrefix}/${k}`);
      } else {
        pushKey(k.slice(bucketPrefix.length + 1));
      }
    }
  }

  let lastError: unknown = null;
  for (const candidateKey of candidates) {
    try {
      return await s3Service.getFileStreamByPath(candidateKey);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError;
}

import { hasPdfSignature } from "../utils/pdf-buffer.util";
import onboardingReportsRoutes from "../modules/reports/routes/onboardingReports.routes";
import adminReportsRoutes from "../modules/adminReports/routes/adminReports.routes";
import customReportRoutes from "../modules/reports/routes/customReport.routes";
import revenueReportEmailRoutes from "../modules/revenueReportEmail/routes/revenueReportEmail.routes";
import wordpressRoutes from "../modules/wordpress/routes/wordpress.routes";
import inductionRoutes from "../modules/induction/routes/induction.routes";
import { redactUrl } from "../utils/redactUrl";

// Optional: Add request logging middleware
const requestLogger = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) => {
  logger.info(`${req.method} ${redactUrl(req.url)}`);
  next();
};

const router: Router = express.Router();

// Apply request logger to all routes (optional)
router.use(requestLogger);

// Public routes (no authentication required)
// router.use('/auth', authRoutes);

// Protected routes (authentication required)
router.use("/users", userRoutes);

router.use("/visa", visaRoutes);

// router.use("/contracts-reports", localContractRoutes);

// router.use("/reports-generation", reportGenerationRoutes);

// router.use('/divisions', authenticate, divisionRoutes);
// router.use('/candidates', authenticate, candidateRoutes);
router.use("/onboarding", onboardingRoutes);
router.use("/onboarding", onboardingReportsRoutes);
router.use("/onboarding", dependantOnboardingRoutes);

router.use("/admin-reports", adminReportsRoutes);
router.use("/revenue-report-email", revenueReportEmailRoutes);
router.use("/arrival-letters", arrivalLetterRoutes);

// HR Data Analyst — custom report builder
router.use("/custom-reports", customReportRoutes);

router.use("/hris", hrisRoutes);

router.use("/central-employee", centralEmployeeRoutes);

router.use("/employee-master-data", employeeMDRoutes);

router.use("/employee-change-requests", employeeChangeRequestRoutes);

router.use("/forex-rate", forexRateRoutes);
router.use("/embassies", embassyRoutes);
router.use("/mail-resilience", mailResilienceRoutes);
router.use("/mail-resilience/webhooks", mailResilienceWebhookRoutes);

router.use("/petty-cash", pettyCashRoutes);

router.use("/config", configRoutes);

router.use("/audit-logs", auditRoutes);
router.use("/logs", logRoutes);

router.use("/billing", billingRoutes);

router.use("/official-letter", officialLetterRoutes);

router.use("/document-signatory-rules", documentSignatoryRuleRoutes);

router.use("/transfer", transferRoutes);

router.use("/", payrollRoutes);

router.use("/wordpress", wordpressRoutes);

router.use("/induction", inductionRoutes);

// Health check endpoint
router.get("/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    timestamp: new Date().toISOString(),
    service: "Backend API",
  });
});

router.get(
  "/file/view",
  authenticate,
  validateDocumentAccess(),
  AsyncErrorHandler.wrap(async (req, res) => {
    const s3Key = (res.locals.fileKey as string | undefined) ?? (req.query.key as string);

    if (OFFER_LETTER_KEY_PATTERN.test(s3Key)) {
      const { stream, contentType, contentLength } =
        await candidateService.getFileForViewOrDownload(s3Key);

      res.setHeader("Content-Type", contentType ?? "application/pdf");
      if (contentLength) {
        res.setHeader("Content-Length", contentLength.toString());
      }
      res.setHeader("Content-Disposition", "inline");
      stream.pipe(res);
      return;
    }

    if (s3Key.toLowerCase().endsWith(".docx")) {
      const { buffer } = await s3Service.getFileByKey(s3Key);

      // A signed official letter is a PDF stored under its ".docx" key: send it as it is.
      if (hasPdfSignature(buffer)) {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "inline");
        res.send(buffer);
        return;
      }

      const tempDocx = path.join(os.tmpdir(), `view_conv_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocx, buffer);

      try {
        DocumentService.blankUnfilledTagsInFile(tempDocx);
        const pdfBuffer = await DocumentService.convertDocxPathToPdf(tempDocx);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "inline");
        res.send(pdfBuffer);
      } catch (err) {
        logger.error("DOCX conversion failed in view route:", err);
        res.status(500).json({ success: false, message: "Failed to convert document for viewing" });
      } finally {
        if (fs.existsSync(tempDocx)) fs.unlinkSync(tempDocx);
      }
      return;
    }

    const shouldCompress = req.query.compress === "true";
    if (shouldCompress) {
      try {
        const { buffer } = await s3Service.getFileByKey(s3Key);
        const header = buffer.subarray(0, 5).toString("utf8");
        const isPdf = header === "%PDF-";
        if (isPdf) {
          const { compressedBuffer } =
            await PDFCompressionService.compressPassportPDF(buffer);
          res.setHeader("Content-Type", "application/pdf");
          res.setHeader("Content-Length", compressedBuffer.length.toString());
          res.setHeader("Content-Disposition", "inline");
          res.send(compressedBuffer);
          return;
        }
      } catch (err) {
        logger.error("PDF compression failed in view route:", err);
        // Fallback to streaming original file on error
      }
    }

    const { stream, contentType, contentLength } =
      await getFileStreamWithKeyFallback(s3Key);

    res.setHeader("Content-Type", contentType ?? "application/pdf");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }
    res.setHeader("Content-Disposition", "inline");

    stream.pipe(res);
  }),
);

router.get(
  "/file/download",
  authenticate,
  validateDocumentAccess(),
  AsyncErrorHandler.wrap(async (req, res) => {
    const s3Key = (res.locals.fileKey as string | undefined) ?? (req.query.key as string);
    // Strip characters that could break out of the Content-Disposition header.
    const customFilename = (
      (req.query.fileName as string) || (req.query.filename as string)
    )?.replace(/["\\/;\r\n]/g, "_");

    if (OFFER_LETTER_KEY_PATTERN.test(s3Key)) {
      const { stream, contentType, contentLength } =
        await candidateService.getFileForViewOrDownload(s3Key);

      const filename = customFilename
        ? `${customFilename}.pdf`
        : path.basename(s3Key);

      res.setHeader("Content-Type", contentType ?? "application/pdf");
      if (contentLength) {
        res.setHeader("Content-Length", contentLength.toString());
      }
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      stream.pipe(res);
      return;
    }

    const { stream, contentType, contentLength } =
      await getFileStreamWithKeyFallback(s3Key);

    // If a custom name was provided (without extension), append the correct
    // extension based on the actual content type returned from S3.
    let filename: string;
    if (customFilename) {
      const CONTENT_TYPE_EXT: Record<string, string> = {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/jpg": ".jpg",
        "image/webp": ".webp",
        "image/gif": ".gif",
        "application/pdf": ".pdf",
      };
      const ext = CONTENT_TYPE_EXT[contentType ?? ""] ?? ".pdf";
      filename = `${customFilename}${ext}`;
    } else {
      filename = path.basename(s3Key);
    }

    const shouldCompress = req.query.compress === "true";
    if (shouldCompress) {
      try {
        const { buffer } = await s3Service.getFileByKey(s3Key);
        const header = buffer.subarray(0, 5).toString("utf8");
        const isPdf = header === "%PDF-";
        if (isPdf) {
          const { compressedBuffer } =
            await PDFCompressionService.compressPassportPDF(buffer);
          res.setHeader("Content-Type", "application/pdf");
          res.setHeader("Content-Length", compressedBuffer.length.toString());
          res.setHeader(
            "Content-Disposition",
            `attachment; filename="compressed_${filename}"`,
          );
          res.send(compressedBuffer);
          return;
        }
      } catch (err) {
        logger.error("PDF compression failed in download route:", err);
        // Fallback to streaming original file on error
      }
    }

    // console.log("filename", filename);

    res.setHeader("Content-Type", contentType ?? "application/octet-stream");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    stream.pipe(res);
  }),
);


// 404 handler for undefined routes
// router.use('*', (req, res) => {
//   res.status(404).json({
//     success: false,
//     message: `Route ${req.originalUrl} not found`,
//   });
// });

export default router;
