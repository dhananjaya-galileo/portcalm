import { Router } from "express";
import { CandidateController } from "../controllers/candidate.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import {
  validate,
  validateMultipartData,
  validateQuery,
} from "../../../middlewares/validate.middleware";
import { DivisionDashboardStatsQuerySchema } from "../validators/divisionDashboardStats.schema";
import { CreateCandidateSchema } from "../validators/candidate.schema";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { UpdateCandidateSchema } from "../validators/updateCandidate.schema";
import { CandidateFormUpdateSchema } from "../validators/candidateFormUpdate.schema";
import {
  ActOnCancelOrWithdrawApprovalSchema,
  CancelOrWithdrawSchema,
  ReopenCandidateSchema,
  RestoreCandidateSchema,
} from "../validators/cancelOrWithdraw.schema";
import { MarkInductionCompleteSchema } from "../validators/markInductionComplete.schema";
import { BulkInductionBookingSchema } from "../validators/bulkInductionBooking.schema";
import { PcecCoverLetterUploadSchema } from "../validators/pcecCoverLetterUpload.schema";
import { CANCEL_WITHDRAW_ROLES } from "../constants/cancelWithdrawRoles";
import { RESTORE_ENDPOINT_ROLES } from "../utils/restoreGuard";
import {
  handleMulterError,
  handleMulterErrorLargeFile,
  // upload,
  // uploadFields,
  uploadLocalStorage,
  uploadLocalStorageLargeFile,
  validateRequiredFiles,
} from "../../../middlewares/upload.middleware";
import { DivisionController } from "../controllers/division.controller";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { S3Service } from "../../../services/s3.service";
import { validateDocumentAccess } from "../../../middlewares/documentAccess.middleware";
import path from "path";
import { OnboardingReviewerController } from "../controllers/onbonardingReviewer.controller";
import { ExecutiveStatsCardQuerySchema } from "../validators/divisionDashboardStats.schema";

const router = Router({ mergeParams: true });
const candidateController = new CandidateController();
const divisionController = new DivisionController();
const onboardingReviewerController = new OnboardingReviewerController();

router.post(
  "/division/registration",
  authenticate,
  // upload.array("pdfs", 15),
  // validate(CreateCandidateSchema),
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorageLargeFile.fields([
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_SPOUSE, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_CHILD, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_DEPENDENT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_SPOUSE, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_CHILD, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_DEPENDENT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_SPOUSE_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_CHILD_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.PASSPORT_DEPENDENT_PAGES, maxCount: 1 },
    { name: DOCUMENT_TYPES.NIC, maxCount: 1 },
    { name: DOCUMENT_TYPES.BIO_DATA, maxCount: 1 },
    { name: DOCUMENT_TYPES.CV, maxCount: 1 },
    { name: DOCUMENT_TYPES.BIRTH_CERTIFICATE, maxCount: 1 },
    { name: DOCUMENT_TYPES.AFFIDAVIT, maxCount: 1 },
    { name: DOCUMENT_TYPES.PROFILE_PHOTO, maxCount: 1 },
    { name: DOCUMENT_TYPES.MARRIAGE_CERTIFICATE, maxCount: 1 },
    { name: DOCUMENT_TYPES.OTHER_DOCUMENT, maxCount: 5 },
    { name: DOCUMENT_TYPES.TB_CERTIFICATE, maxCount: 1 },
    { name: DOCUMENT_TYPES.HIV_CERTIFICATE, maxCount: 1 },
    { name: DOCUMENT_TYPES.SERVICE_LETTER, maxCount: 1 },
    { name: DOCUMENT_TYPES.BANK_STATEMENT, maxCount: 1 },
    { name: DOCUMENT_TYPES.BANK_PASSBOOK, maxCount: 1 },
  ]),
  handleMulterErrorLargeFile,
  validateRequiredFiles,
  validateMultipartData(CreateCandidateSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    // console.log("Uploaded files:", req.files);
    // console.log("Validated data:", req.body);
    const data = await divisionController.create(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/candidates-paginated",
  authenticate,
  requireRole([Role.ONBOARDING_APPROVER, Role.ONBOARDING_REVIEWER]),
  validateQuery(ExecutiveStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.getCandidatesPaginated(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/candidates-meta",
  authenticate,
  requireRole([Role.ONBOARDING_APPROVER, Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.getCandidatesMetadataForReviewer(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([
    // Role.DIVISION_ER,
    // Role.DIVISION_HEAD,
    Role.ONBOARDING_APPROVER,
    Role.ONBOARDING_REVIEWER,
    // Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
    // Role.GM,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getAllCandidates(req, res);
    res.status(200).json(data);
  }),
);

// Candidate self-service routes MUST be before /:id so "get-candidate-by-email" is not matched as :id
const CANDIDATE_SELF_SERVICE_ROLES = [Role.CANDIDATE, Role.SUPER_ADMIN];

router.get(
  "/get-candidate-by-email",
  authenticate,
  requireRole(CANDIDATE_SELF_SERVICE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getCandidate(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/application-status",
  authenticate,
  requireRole(CANDIDATE_SELF_SERVICE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getApplicationStatus(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-offer-letter",
  authenticate,
  requireRole(CANDIDATE_SELF_SERVICE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    await candidateController.getOfferLetter(req, res);
  }),
);

router.get(
  "/hcu-cleared-le-visa-issued",
  authenticate,
  requireRole([
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data =
      await candidateController.getHcuClearedAndLeVisaIssuedCandidates(
        req,
        res,
      );
    res.status(200).json(data);
  }),
);

router.get(
  "/le-visa-issued-pending-approval",
  authenticate,
  requireRole([
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data =
      await candidateController.getLeVisaIssuedCandidatesWithPendingInviteLetter(
        req,
        res,
      );
    res.status(200).json(data);
  }),
);

router.get(
  "/le-visa-issued-approved-invite-letters",
  authenticate,
  requireRole([
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data =
      await candidateController.getLeVisaIssuedCandidatesWithApprovedInviteLetter(
        req,
        res,
      );
    res.status(200).json(data);
  }),
);

router.get(
  "/onboarding-reviewer/get-all-accepted-candidates",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getAllOfferAcceptedCandidates(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/onboarding-reviewer/dashboard-stats",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.getOnboardingRoleDashboardStats(
      req,
      res,
    );
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/onboarding-reviewer/dashboard-summary",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data =
      await candidateController.getOnboardingReviewerDashboardSummary(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/onboarding-reviewer/sidebar-stats",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingReviewerController.getSidebarStats(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/onboarding-approver/dashboard-stats",
  authenticate,
  requireRole([Role.ONBOARDING_APPROVER]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.getOnboardingRoleDashboardStats(
      req,
      res,
    );
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/onboarding-approver/dashboard-summary",
  authenticate,
  requireRole([Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data =
      await candidateController.getOnboardingApproverDashboardSummary(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/induction-candidates",
  authenticate,
  requireRole([
    Role.DIVISION_ER,
    Role.ONBOARDING_APPROVER,
    Role.ONBOARDING_REVIEWER,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.getInductionCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/:candidateId/invitation-letter-url",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SENIOR_MANAGER_HR]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getInvitationLetterDownloadUrl(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/:candidateId/documents",
  authenticate,
  requireRole([
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.ONBOARDING_APPROVER,
    Role.ONBOARDING_REVIEWER,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
    Role.GM,
    Role.GENERAL_HR_MANAGER,
    Role.CEO,
    Role.COO,
    Role.VISA_REVIEWER,
    Role.VISA_TEAM_HEAD,
    Role.POEA_VISA_PROCESSOR,
    Role.CANDIDATE,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getAllDocuments(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:candidateId/documents",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorageLargeFile.single("file"),
  handleMulterErrorLargeFile,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.addDocument(req, res);
    res.status(201).json(data);
  }),
);

router.put(
  "/:candidateId/documents/:documentId",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorageLargeFile.single("file"),
  handleMulterErrorLargeFile,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.updateDocument(req, res);
    res.status(200).json(data);
  }),
);

// Super Admin only: replace any candidate document regardless of type,
// bypassing the FIELD_TO_DOCUMENT_TYPE whitelist used above.
router.put(
  "/:candidateId/documents/:documentId/super-admin-replace",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  uploadLocalStorage.single("file"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.replaceDocumentAsSuperAdmin(req, res);
    res.status(200).json(data);
  }),
);

//candidate profile photo update route
router.put(
  "/documents/profile-photo/:documentId",
  authenticate,
  requireRole([Role.CANDIDATE]),
  uploadLocalStorageLargeFile.single("file"),
  handleMulterErrorLargeFile,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.updateProfilePhoto(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:candidateId/submit",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.submitCandidateForm(req, res);
    res.status(200).json(data);
  }),
);

// router.delete(
//   "/:id",
//     authenticate,
//     requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
//   AsyncErrorHandler.wrap(async (req, res, next) => {
//     const data = await controller.delete(req, res);
//     res.status(200).json(data);
//   })
// );

router.put(
  "/update-form",
  authenticate,
  requireRole([Role.CANDIDATE]),
  validate(CandidateFormUpdateSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.updateCandidateForm(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/dependents",
  authenticate,
  requireRole([Role.CANDIDATE]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getDependents(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/uploads",
  authenticate,
  requireRole([Role.CANDIDATE]),
  uploadLocalStorage.fields([
    { name: "bankDetails", maxCount: 1 },
    { name: "addressProof", maxCount: 1 },
    { name: "policeClearance", maxCount: 1 },
    { name: "otherDocuments", maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_SPOUSE, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_CHILD, maxCount: 1 },
    { name: DOCUMENT_TYPES.POLICE_CLEARANCE_DEPENDENT, maxCount: 1 },
    { name: "birthCertificate", maxCount: 1 },
    { name: "educationCertificate", maxCount: 1 },
    { name: "gramasevaka", maxCount: 1 },
  ]),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.uploadFiles(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/upload-entry-visa-embassy-stamp",
  authenticate,
  requireRole([Role.CANDIDATE]),
  uploadLocalStorage.fields([
    { name: "entryVisaEmbassyStamp", maxCount: 1 }, // candidate (required)
    { name: "entryVisaEmbassyStamp_SPOUSE", maxCount: 1 }, // spouse (optional)
    { name: "entryVisaEmbassyStamp_CHILD", maxCount: 1 }, // child (optional)
    { name: "entryVisaEmbassyStamp_DEPENDENT", maxCount: 1 }, // dependent (optional)
  ]),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.uploadEntryVisaEmbassyStamp(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.post(
  "/approve",
  authenticate,
  requireRole(CANDIDATE_SELF_SERVICE_ROLES),
  uploadLocalStorage.single("signature"),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.approve(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/reject",
  authenticate,
  requireRole(CANDIDATE_SELF_SERVICE_ROLES),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.reject(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:candidateId/pcec-cover-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM]),
  uploadLocalStorage.single("pcecCoverLetter"),
  handleMulterError,
  validate(PcecCoverLetterUploadSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await candidateController.uploadPcecCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

// ----------------------------------
// FILE VIEW & DOWNLOAD (S3 URL never exposed — backend proxies the stream)
// ----------------------------------

const s3Service = new S3Service();

router.get(
  "/file/view",
  authenticate,
  validateDocumentAccess(),
  AsyncErrorHandler.wrap(async (req, res) => {
    const s3Key = (res.locals.fileKey as string | undefined) ?? (req.query.key as string);

    const { stream, contentType, contentLength } =
      await s3Service.getFileStreamByPath(s3Key);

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

    const { stream, contentType, contentLength } =
      await s3Service.getFileStreamByPath(s3Key);

    const filename = path.basename(s3Key);

    res.setHeader("Content-Type", contentType ?? "application/octet-stream");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    stream.pipe(res);
  }),
);

router.get(
  "/cancel-withdraw-approvals",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.DIVISION_HEAD,
    Role.VISA_TEAM_HEAD,
    Role.ONBOARDING_HEAD,
    Role.ONBOARDING_APPROVER,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.getCancelOrWithdrawApprovals(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/cancel-withdraw-approvals/:requestId/act",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.DIVISION_HEAD,
    Role.VISA_TEAM_HEAD,
    Role.ONBOARDING_HEAD,
    Role.ONBOARDING_APPROVER,
  ]),
  validate(ActOnCancelOrWithdrawApprovalSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.actOnCancelOrWithdrawApproval(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:id/cancel-or-withdraw",
  authenticate,
  requireRole(CANCEL_WITHDRAW_ROLES),
  validate(CancelOrWithdrawSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.cancelOrWithdraw(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:id/restore",
  authenticate,
  requireRole(RESTORE_ENDPOINT_ROLES),
  validate(RestoreCandidateSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.restoreCandidate(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:id/reopen",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  validate(ReopenCandidateSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.reopenCandidate(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/induction-completion",
  authenticate,
  requireRole([Role.ONBOARDING_APPROVER, Role.ONBOARDING_REVIEWER]),
  validate(MarkInductionCompleteSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.markInductionComplete(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/bulk-induction-booking",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(BulkInductionBookingSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.bulkInductionBooking(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/:id",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.ONBOARDING_APPROVER,
    Role.ONBOARDING_REVIEWER,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
    Role.GM,
    Role.GENERAL_HR_MANAGER,
    Role.CEO,
    Role.COO,
    Role.VISA_REVIEWER,
    Role.VISA_TEAM_HEAD,
    Role.VISA_TEAM,
    Role.POEA_VISA_PROCESSOR,
    Role.HR_DATA_ANALYST,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await candidateController.getById(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/:id",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  validate(UpdateCandidateSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.update(req, res);
    res.status(200).json(data);
  }),
);




export default router;
