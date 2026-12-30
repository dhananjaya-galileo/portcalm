import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import { CandidateRepository } from "../repositories/candidate.repository";
import { PoliceClearanceRepository } from "../repositories/policeClearance.repository";
import { prisma } from "../../../lib/prisma";
import { prepareEmbassySelections } from "../../embassy/embassy.selection";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { AppNotificationService, PENDING_REDIRECT_BY_ROLE } from "./onboarding.notification.service";
import {
  // CandidateResponseDto,
  CreateCandidateDto,
  EntryType,
  UpdateCandidateDto,
} from "../dtos/candidate.dto";
import { CandidateMapper } from "../dtos/candidate.mapper";
import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { HTTP_STATUS } from "../../../utils/errorCodes";
import { filterTimelineForRole } from "../../../utils/rehireVisibility.utils";
import { slugify } from "../../../utils/stringFormat.util";
import { recalculateContractEndDate } from "../../../utils/date";
import {
  ApprovalAction,
  OnboardingStatus,
  CandidateScope,
  LeBatchPurpose,
  LeBatchType,
  Prisma,
  ResignationStatus,
  CandidateEventType,
  EventStatus,
} from "../../../../prisma/generated/prisma/client";
import { OfferLetterChangeRequestService } from "./offerLetterChangeRequest.service";
import { AuthService } from "../../user/services/auth.service";
import { ENV } from "../../../config/env";
import { S3Service } from "../../../services/s3.service";
import { Logger } from "../../../utils/logger";
import fs from "fs/promises";
import {
  DOCUMENT_TYPES,
  FIELD_TO_DOCUMENT_TYPE,
} from "../../../config/documentTypes.config";
import {
  adminRepository,
  UserRepository,
} from "../../user/repositories/user.repository";
import { DepartmentRepository } from "../repositories/department.repository";
import { EmployeeRepository } from "../repositories/employee.repository.ts";
import { RehireExemptionRepository } from "../repositories/rehireExemption.repository";
import { CandidateCoolingPeriodRepository } from "../repositories/candidateCoolingPeriod.repository";
//import { CandidateService } from "./candidate.service";
import { CandidateService } from "../services/candidate.service";
import { resolveAllowedDocTypes } from "../../../utils/documentAccess.utils";
import { LeWorkOrderRepository } from "../../visa/repository/leWorkorder.repository";
import { HcuWorkOrderRepository } from "../../visa/repository/hcuWorkorder.repository";
import { candidateAlreadyInHcuBatchError } from "../../../utils/hcuBatch.util";
import { DieRequestRepository } from "../../visa/repository/dieRequest.repository";
import { LeReapplyHistoryRepository } from "../repositories/leReapplyHistory.repository";
import { PcecCoverLetterApprovalRepository } from "../repositories/pcecCoverLetterApproval.repository";
import { PcecApprovalStatus, ResubmissionStatus, WoResubmissionStatus } from "../../../../prisma/generated/prisma/client";
import { ConfigRepository } from "../../config/repository/config.repository";
import { DieRequestService } from "../../visa/services/dieRequest.service";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { DivisionHeadApprovalService } from "../../hris/services/division-head-approval.service";
import emailQueueService from "../../../services/queues/emailQueue.service";
import { OnboardingDraftService } from "./onboardingDraft.service";
import { arrivalLetterService } from "../../arrivalLetter/services/arrivalLetter.service";
import { randomInt } from "crypto";
import { generatePassword, syncWordPressUser } from "../../../services/wordpress.service";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";

export class DivisionService extends BaseService {
  private candidateRepository = new CandidateRepository();
  private policeClearanceRepository = new PoliceClearanceRepository();
  private pcecApprovalRepository = new PcecCoverLetterApprovalRepository();
  private dieRequestRepository = new DieRequestRepository();
  private dieRequestService = new DieRequestService();
  private divisionRepository = new DivisionsRepository();
  private workflowRepository = new WorkflowRepository();
  private s3Service = new S3Service();
  private userRepository = new UserRepository();
  private departmentRepository = new DepartmentRepository();
  private employeeRepository = new EmployeeRepository();
  private rehireExemptionRepository = new RehireExemptionRepository();
  private configRepository = new ConfigRepository();
  private coolingPeriodRepository = new CandidateCoolingPeriodRepository();
  private appNotificationService = new AppNotificationService();
  private leWorkOrderRepository = new LeWorkOrderRepository();
  private hcuWorkOrderRepository = new HcuWorkOrderRepository();
  private hrisApprovalService = new DivisionHeadApprovalService();
  private leReapplyHistoryRepository = new LeReapplyHistoryRepository();
  private onboardingDraftService = new OnboardingDraftService();

  async getDivisionByDivisionCode(divisionCode: string) {
    if (!divisionCode || divisionCode.trim() === "") {
      throw new ErrorHandler("Division code is required", 400);
    }

    const division =
      await this.divisionRepository.getDivisionByCode(divisionCode);

    if (!division) {
      throw new ErrorHandler(
        `Division with code '${divisionCode}' not found`,
        HTTP_STATUS.NOT_FOUND,
      );
    }

    return division;
  }

  /**
   * Runs all pre-submission checks before a candidate is created.
   * Throws with appropriate HTTP status if any check fails.
   */
  async validateCandidatePreConditions(params: {
    email?: string;
    contactNumber?: string;
    nicOrPassport?: string;
    tinNumber?: string;
  }) {
    const { email, contactNumber, nicOrPassport, tinNumber } = params;

    // 1. not joined check
    const coolingRecord =
      (email
        ? await this.coolingPeriodRepository.findActiveByEmail(email)
        : null) ??
      (contactNumber
        ? await this.coolingPeriodRepository.findActiveByPhone(contactNumber)
        : null) ??
      (nicOrPassport
        ? await this.coolingPeriodRepository.findActiveByNicOrPassport(
          nicOrPassport,
        )
        : null);

    if (coolingRecord) {
      const blockedUntil = coolingRecord.blockedUntil
        ? new Date(coolingRecord.blockedUntil).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
        : "a future date";
      throw new ErrorHandler(
        `This candidate is in a not joined until ${blockedUntil}. Reason: ${coolingRecord.blockedReason ?? "Not specified"}.`,
        409,
      );
    }

    // 2. Existing candidate duplicate check — block for pure candidates,
    //    pass through for employee matches so the rejoin flow can handle them.
    const existingCheck = await this.checkExistingRecord({
      email,
      contactNumber,
      nicOrPassport,
      tinNumber,
    });
    if (existingCheck.exists && existingCheck.source === "candidate") {
      let statusLabel = "In Process";
      if (existingCheck.candidateId) {
        const form = await this.workflowRepository.getOnboardingForm(
          existingCheck.candidateId,
        );
        if (form) {
          switch (form.status) {
            case OnboardingStatus.PENDING:
              statusLabel = "Pending";
              break;
            case OnboardingStatus.IN_PROGRESS:
              statusLabel = "In Process";
              break;
            case OnboardingStatus.APPROVED:
              statusLabel = "Approved";
              break;
            case OnboardingStatus.REJECTED:
              statusLabel = "Rejected";
              break;
            case OnboardingStatus.CANCELLED:
              statusLabel = "Cancelled";
              break;
          }
        }
      }

      throw new ErrorHandler(
        `Offered for Another Division – ${statusLabel} – Candidate has already been offered a position, and the onboarding process is currently ongoing with another division.`,
        409,
      );
    }
  }

  /**
   * Blocks a rehire attempt when the employee is blacklisted, or when their prior
   * rehire request was permanently rejected and 12 months haven't passed since
   * resignation — unless a matching APPROVED, unconsumed RehireExemptionRequest exists.
   * Throws with 403 if the employee is not yet eligible.
   */
  private async assertRehireEligible(
    existingEmployee: {
      id: string;
      dateOfInactive?: Date | null;
      contractEndDate?: Date | null;
      isBlacklisted?: boolean | null;
      blacklistReason?: string | null;
    },
    tx: Prisma.TransactionClient,
  ) {
    if (existingEmployee.isBlacklisted) {
      const exemption =
        await this.rehireExemptionRepository.findApprovedUnconsumedExemption(
          existingEmployee.id,
          "BLACKLIST",
          tx,
        );
      if (!exemption) {
        throw new ErrorHandler(
          `This employee is blacklisted${existingEmployee.blacklistReason ? ` (${existingEmployee.blacklistReason})` : ""} and is not eligible for rehire unless an exemption is approved.`,
          403,
        );
      }
      return;
    }

    const priorForm = await this.workflowRepository.getOnboardingForm(
      existingEmployee.id,
      tx,
    );
    if (priorForm && (priorForm as any).isPermanentlyRejected) {
      const resignationDate = existingEmployee.dateOfInactive
        ? new Date(existingEmployee.dateOfInactive)
        : existingEmployee.contractEndDate
          ? new Date(existingEmployee.contractEndDate)
          : null;
      const monthsSinceResignation = resignationDate
        ? (new Date().getTime() - resignationDate.getTime()) /
        (1000 * 60 * 60 * 24 * 30.44)
        : Infinity;
      if (monthsSinceResignation < 12) {
        const exemption =
          await this.rehireExemptionRepository.findApprovedUnconsumedExemption(
            existingEmployee.id,
            "TWELVE_MONTH_RESTRICTION",
            tx,
          );
        if (!exemption) {
          throw new ErrorHandler(
            "This employee's prior rejoin request was permanently rejected and cannot be resubmitted until 12 months from resignation, unless an exception is approved.",
            403,
          );
        }
      }
    }
  }

  async createCandidate(
    data: CreateCandidateDto,
    user: { id: string; role: Role; email: string },
    files?: Express.Multer.File[],
  ) {
    await this.validateCandidatePreConditions({
      email: data.email,
      contactNumber: data.contactNumber,
      nicOrPassport: data.nicOrPassport,
      tinNumber: data.tinNumber,
    });

    return this.executeInTransaction(async (tx: Prisma.TransactionClient) => {
      data.visaImmigration = await prepareEmbassySelections(
        data.visaImmigration,
        user.role,
        tx,
      );

      const userExistInDivision = await this.divisionRepository.hasUserAccess(
        user.id,
        tx,
      );

      if (!userExistInDivision) {
        throw new ErrorHandler("User is not assigned to any division", 400);
      }

      // ── REJOIN CHECK ──────────────────────────────────────────────────────────
      // Match employee by NIC/passport only.
      const existingEmployee = await this.employeeRepository.findRejoinMatchByNic(
        data.nicOrPassport,
      );

      if (existingEmployee) {
        // Still active in a division — cannot rejoin until resigned
        if (existingEmployee.activeCarder === true) {
          throw new ErrorHandler(
            `Current staff member actively employed in the company.`,
            400,
          );
        }

        // Blacklist / permanent-rejection lockout gates — block regardless of
        // whether the caller has confirmed "proceed", unless an approved
        // exemption exists for this employee.
        await this.assertRehireEligible(existingEmployee, tx);

        // Inactive employee → check 12-month cooling period from resignation date
        const resignationDate = existingEmployee.dateOfInactive
          ? new Date(existingEmployee.dateOfInactive)
          : existingEmployee.contractEndDate
            ? new Date(existingEmployee.contractEndDate)
            : null;

        let isWithin12MonthsOfResignation = false;
        let eligibleDateStr = "";
        if (resignationDate) {
          const monthsSinceResignation =
            (new Date().getTime() - resignationDate.getTime()) /
            (1000 * 60 * 60 * 24 * 30.44);
          if (monthsSinceResignation < 12) {
            isWithin12MonthsOfResignation = true;
            const eligibleFrom = new Date(resignationDate);
            eligibleFrom.setFullYear(eligibleFrom.getFullYear() + 1);
            eligibleDateStr = eligibleFrom.toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            });
          }
        }

        // Auto-calculate previous service duration
        const start = existingEmployee.commencementDate
          ? new Date(existingEmployee.commencementDate)
          : null;
        const end = resignationDate ?? new Date();
        const servedOneYearOrMore = start
          ? end.getTime() - start.getTime() >= 365 * 24 * 60 * 60 * 1000
          : true;
        const autoServiceYears = servedOneYearOrMore ? 2 : 1;

        // First submission — return soft alert so the frontend can confirm
        if (!data.rejoin?.proceedDespiteExisting) {
          if (isWithin12MonthsOfResignation) {
            return {
              alert: true,
              rehireRestricted: true,
              message: `This employee has not completed the mandatory 12-month rehire compliance period (eligible from ${eligibleDateStr}). Proceeding will route this request through the Rehire Compliance Approval Workflow (Current Division Head → HRBP of Previous Division → Previous Division Head) before standard onboarding can continue.`,
              existingEmployee: { id: existingEmployee.id },
              eligibleFrom: eligibleDateStr,
            };
          }
          return {
            alert: true,
            message: `This employee previously worked in subdivision ${existingEmployee.subdivisionCode ?? existingEmployee.divisionCode} and has resigned. Do you want to proceed with rejoining?`,
            existingEmployee: { id: existingEmployee.id },
            serviceYearsInPrevious: autoServiceYears,
          };
        }

        // User confirmed — check whether a candidate record already exists for this employee
        const existingCandidateRecord = await this.candidateRepository.findById(
          existingEmployee.id,
          tx,
        );
        if (existingCandidateRecord) {
          // Candidate in DB: only allow update/reset if their previous onboarding was approved
          const form = await this.workflowRepository.getOnboardingForm(
            existingEmployee.id,
            tx,
          );
          if (form && form.status !== OnboardingStatus.APPROVED) {
            if (
              form.status === OnboardingStatus.REJECTED &&
              isWithin12MonthsOfResignation
            ) {
              // Still within the restricted window — a rejected
              // rehire-restricted request can only proceed via Reopen (or an
              // approved exemption, already checked by assertRehireEligible
              // above for the permanently-rejected case).
              if (!(form as any).isPermanentlyRejected) {
                throw new ErrorHandler(
                  "This rehire request was rejected under the rehire compliance workflow. Use the Reopen action on the rejected request instead of submitting a new onboarding request.",
                  409,
                );
              }
              // isPermanentlyRejected + still within 12 months but we got
              // here: assertRehireEligible confirmed an approved exemption
              // exists — fall through to handleRejoin to reset the form.
            } else if (form.status === OnboardingStatus.REJECTED) {
              // 12 months have now passed since resignation — the employee
              // is simply eligible again. Fall through to handleRejoin,
              // which resets this form for a fresh, standard attempt
              // (isRehireRestricted will recompute to false below).
            } else {
              throw new ErrorHandler(
                "This person is already in a rejoin onboarding process and has not been approved yet.",
                409,
              );
            }
          }
        }
        // No candidate record — fall through to handleRejoin to create fresh
      }

      const isRejoin = !!(
        existingEmployee && data.rejoin?.proceedDespiteExisting
      );
      const start = existingEmployee?.commencementDate
        ? new Date(existingEmployee.commencementDate)
        : null;
      const end = existingEmployee?.dateOfInactive
        ? new Date(existingEmployee.dateOfInactive)
        : existingEmployee?.contractEndDate
          ? new Date(existingEmployee.contractEndDate)
          : new Date();
      const servedOneYearOrMore = start
        ? end.getTime() - start.getTime() >= 365 * 24 * 60 * 60 * 1000
        : true;
      const isHrbpRequired = isRejoin && !servedOneYearOrMore;

      // Rehire compliance: employee resigned less than 12 months ago and the
      // Division ER proceeded past the warning — routes through the special
      // approval chain instead of the standard workflow's next step.
      const rehireResignationDate = existingEmployee?.dateOfInactive
        ? new Date(existingEmployee.dateOfInactive)
        : existingEmployee?.contractEndDate
          ? new Date(existingEmployee.contractEndDate)
          : null;
      const monthsSinceResignationAtSubmission = rehireResignationDate
        ? (new Date().getTime() - rehireResignationDate.getTime()) /
        (1000 * 60 * 60 * 24 * 30.44)
        : null;
      const isRehireRestricted =
        isRejoin &&
        monthsSinceResignationAtSubmission !== null &&
        monthsSinceResignationAtSubmission < 12;
      // ─────────────────────────────────────────────────────────────────────────

      if (!isRejoin) {
        const emailExists = await adminRepository.emailExists(data.email);
        if (emailExists) {
          throw new ErrorHandler("Email already registered", 400);
        }
      }

      // For a rejoin, the submitted NIC/passport is expected to match the
      // existing employee's own record — that's how the rejoin was detected.
      // But email/TIN/contact number/etc. may have been re-entered and could
      // collide with a completely different, unrelated person. Rather than
      // skipping these checks outright for rejoins (which risks a raw DB
      // unique-constraint crash later, or silently corrupting someone else's
      // record), we still check them — just excluding a match against the
      // rejoining employee's own record.
      const assertNotUsedByAnotherRecord = (
        exists: { id: string } | null,
        fieldLabel: string,
      ) => {
        if (exists && (!existingEmployee || exists.id !== existingEmployee.id)) {
          throw new ErrorHandler(
            `This ${fieldLabel} is already associated with another employee or candidate record. Please verify and correct the value before submitting.`,
            409,
          );
        }
      };

      let workflowCode: string;

      if (data.isExpat) {
        // Use data from DTO instead of candidateCreated
        if (data.entryType === "ENTRY_VISA" || data.entryType === "LE") {
          console.log("ENTRY VISA OR LE detected");
          workflowCode = "VISA_PROCESSING_LE_ENTRY_VISA";
        } else if (data.entryType === "POEA") {
          console.log("POEA detected");
          workflowCode = "VISA_PROCESSING_POEA";
        } else {
          // Default workflow for expat if entryType is not specified or doesn't match
          throw new ErrorHandler(
            "Invalid entry type for expat candidate. Must be ENTRY_VISA, LE, or POEA",
            400,
          );
        }
      } else {
        // For local candidates, use local onboarding workflow
        workflowCode = "LOCAL_ONBOARDING_PROCESSING";
      }

      // Ensure workflowCode is defined
      if (!workflowCode) {
        throw new ErrorHandler(
          "Could not determine workflow for candidate",
          500,
        );
      }

      // Uniqueness guards. NIC/passport is skipped for rejoins — it's expected
      // to match the rejoining employee's own record. Every other field is
      // still checked (for both new candidates and rejoins), excluding a
      // match against the rejoining employee's own record where applicable.
      if (!isRejoin && data.nicOrPassport) {
        const exists = await this.candidateRepository.findByNicOrPassportNumber(
          data.nicOrPassport,
          tx,
        );
        if (exists) throw new ErrorHandler("NIC or passport already exists", 400);
      }

      if (data.email) {
        const exists = await this.candidateRepository.findByEmail(
          data.email,
          tx,
        );
        assertNotUsedByAnotherRecord(exists, "email address");
      }

      if (data.tinNumber) {
        const exists = await this.candidateRepository.findByTinNumber(
          data.tinNumber,
          tx,
        );
        assertNotUsedByAnotherRecord(exists, "TIN number");
      }

      if (data.contactNumber) {
        const exists = await this.candidateRepository.findByContactNumber(
          data.contactNumber,
          tx,
        );
        assertNotUsedByAnotherRecord(exists, "contact number");
      }

      if (data.visaImmigration && data.visaImmigration.length > 0) {
        for (const visa of data.visaImmigration) {
          const exists =
            await this.candidateRepository.findByPassportNumberInVisaEmigration(
              visa.passportNumber,
              tx,
            );
          assertNotUsedByAnotherRecord(
            exists ? { id: exists.candidateId } : null,
            "visa/immigration passport number",
          );

          if (visa.residenceVisaNumber) {
            const rvNumberExists = await this.candidateRepository.findByRVNumber(
              visa.residenceVisaNumber,
              tx,
            );
            assertNotUsedByAnotherRecord(
              rvNumberExists ? { id: rvNumberExists.candidateId } : null,
              "Residence Visa (RV) number",
            );
          }
        }
      }

      // Transform DTO to Prisma input format
      const prismaInput = CandidateMapper.toCreateInput({ ...data });

      if (prismaInput.employeeId) {
        const exists = await this.candidateRepository.findByEmployeeId(
          prismaInput.employeeId,
          tx,
        );
        assertNotUsedByAnotherRecord(exists, "Employee ID");
      }

      if (prismaInput.employeeNo) {
        const exists = await this.candidateRepository.findByEmployeeNo(
          prismaInput.employeeNo,
          tx,
        );
        assertNotUsedByAnotherRecord(exists, "Employee number");
      }

      // Rejoin: update or create candidate using the employee UUID; New: create fresh record
      let candidateCreated: any;
      if (isRejoin && existingEmployee) {
        // Always use the employee UUID — Employee.id === Candidate.id always
        candidateCreated = await this.handleRejoin(
          existingEmployee,
          data,
          user,
          tx,
        );
      } else {
        candidateCreated = await this.candidateRepository.create(
          prismaInput,
          { includeRelations: true },
          tx,
        );
        // New candidate: create user account. No reset-password email is
        // sent here — the candidate gets one reset link later, alongside the
        // signed offer letter, once SM/GM approves the offer (see
        // seniorManagerHr.service.ts).
        await AuthService.createUser({
          dto: {
            name: candidateCreated.fullName,
            email: candidateCreated.email,
            role: Role.CANDIDATE,
            phone: candidateCreated.contactNumber,
          },
          creator: user,
          tx,
        });
      }

      if (!candidateCreated) {
        throw new ErrorHandler("Failed to create or update candidate", 500);
      }

      // Build a lookup of relationWithCandidate → visaImmigrationId for this candidate
      const DEPENDANT_FIELD_TO_RELATION: Record<string, string> = {
        [DOCUMENT_TYPES.PASSPORT_SPOUSE]: "SPOUSE",
        [DOCUMENT_TYPES.PASSPORT_SPOUSE_PAGES]: "SPOUSE",
        [DOCUMENT_TYPES.POLICE_CLEARANCE_SPOUSE]: "SPOUSE",
        [DOCUMENT_TYPES.PASSPORT_CHILD]: "CHILDREN",
        [DOCUMENT_TYPES.PASSPORT_CHILD_PAGES]: "CHILDREN",
        [DOCUMENT_TYPES.POLICE_CLEARANCE_CHILD]: "CHILDREN",
        [DOCUMENT_TYPES.PASSPORT_DEPENDENT]: "DEPENDENT",
        [DOCUMENT_TYPES.PASSPORT_DEPENDENT_PAGES]: "DEPENDENT",
        [DOCUMENT_TYPES.POLICE_CLEARANCE_DEPENDENT]: "DEPENDENT",
      };

      // Map relation → visaImmigrationId from the created candidate's visa records
      const relationToVisaId = new Map<string, string>();
      for (const vi of candidateCreated.visaImmigration ?? []) {
        if (vi.relationWithCandidate) {
          relationToVisaId.set(vi.relationWithCandidate, vi.id);
        }
      }

      if (files && files.length > 0) {
        try {
          const uploadPromises = files.map(async (file, _index) => {
            // Read file from local storage
            const fileBuffer = await fs.readFile(file.path);

            // Get document type code from field name
            const documentType = FIELD_TO_DOCUMENT_TYPE[file.fieldname];

            if (!documentType) {
              console.warn(
                `Unknown field name: ${file.fieldname}, skipping file`,
              );
              await fs.unlink(file.path); // Clean up
              return null;
            }

            // Determine owner before generating key so dependant files use their own path
            const dependantRelation =
              DEPENDANT_FIELD_TO_RELATION[file.fieldname];
            const visaImmigrationId = dependantRelation
              ? relationToVisaId.get(dependantRelation)
              : undefined;

            // Use fieldname (not documentType) in the key — multiple dependant roles
            // share the same documentType (e.g. PASSPORT-SPOUSE → "PASSPORT") which
            // would produce duplicate fileKeys. Each fieldname is role-unique.
            const s3Key = visaImmigrationId
              ? this.s3Service.generateEntityKey(
                "visa-immigration",
                visaImmigrationId,
                `${file.fieldname}`,
              )
              : this.s3Service.generateEntityKey(
                "candidates",
                candidateCreated.id,
                `${file.fieldname}`,
              );

            // Upload to S3
            await this.s3Service.uploadFile({
              key: s3Key,
              body: fileBuffer,
              contentType: file.mimetype,
              metadata: {
                originalName: file.originalname,
                fieldName: file.fieldname,
                documentType: documentType,
                uploadedBy: user.id,
                candidateId: candidateCreated.id,
                uploadedAt: new Date().toISOString(),
              },
            });

            // Delete local file after successful upload
            await fs.unlink(file.path);

            const relationToVisaRecord = new Map<
              string,
              { id: string; fullName?: string }
            >();

            for (const vi of candidateCreated.visaImmigration ?? []) {
              if (vi.relationWithCandidate) {
                relationToVisaRecord.set(vi.relationWithCandidate, {
                  id: vi.id,
                  fullName: vi.passportFullName, // make sure this field exists
                });
              }
            }

            const data = {
              candidateId: candidateCreated.id,
              documentType,
              fileKey: s3Key,
              fileName:
                file.fieldname === "OD" ? file.originalname : file.fieldname,
              fileSize: file.size,
              visaImmigrationId,
              // Documents uploaded on the division registration form are
              // auto-approved: this route is restricted to DIVISION_ER /
              // DIVISION_HEAD (see candidate.routes.ts), who are trusted to
              // vet documents before submitting them.
              isApproved: true,
              approvedBy: user.id,
              approvedAt: new Date(),
            };

            console.log("Uploaded file:", data);

            return data;
          });

          const results = await Promise.all(uploadPromises);
          const dbData = results.filter((result) => result !== null);

          if (dbData.length > 0) {
            // Set policeClearanceCertificate based on whether POLICE_CLEARANCE document was uploaded
            const hasPoliceClearance = dbData.some(
              (doc) =>
                doc.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE &&
                !doc.visaImmigrationId,
            );
            await this.candidateRepository.update(
              candidateCreated.id,
              { policeClearanceCertificate: hasPoliceClearance },
              tx,
            );
            await this.candidateRepository.addManyDocument(dbData, tx);
          }
        } catch (error) {
          // Clean up local files if S3 upload fails
          await Promise.all(
            files.map((file) =>
              fs
                .unlink(file.path)
                .catch((err) =>
                  console.error(`Failed to delete ${file.path}:`, err),
                ),
            ),
          );
          throw error; // Re-throw to trigger transaction rollback
        }
      }

      const uploadedFieldNames = new Set(
        (files ?? []).map((file) => file.fieldname),
      );

      if (data.draftId) {
        await this.onboardingDraftService.applyDraftDocumentsToCandidate({
          draftId: data.draftId,
          userId: user.id,
          candidateId: candidateCreated.id,
          relationToVisaId,
          uploadedFieldNames,
          bulkRowNumber: data.bulkRowNumber,
          tx,
        });

        const policeClearanceFieldNames =
          data.bulkRowNumber != null
            ? [
              `BULK-R${data.bulkRowNumber}-${DOCUMENT_TYPES.POLICE_CLEARANCE}`,
            ]
            : [DOCUMENT_TYPES.POLICE_CLEARANCE];

        const draftHasPoliceClearance =
          await tx.candidateOnboardingDraftDocument.findFirst({
            where: {
              draftId: data.draftId,
              fieldName: { in: policeClearanceFieldNames },
            },
          });

        if (
          draftHasPoliceClearance &&
          !uploadedFieldNames.has(DOCUMENT_TYPES.POLICE_CLEARANCE)
        ) {
          await this.candidateRepository.update(
            candidateCreated.id,
            { policeClearanceCertificate: true },
            tx,
          );
        }
      }

      const workflow = await this.workflowRepository.getWorkflowByCode(
        workflowCode,
        tx,
      );

      if (!workflow) {
        throw new ErrorHandler("Workflow not found", HTTP_STATUS.NOT_FOUND);
      }

      const getStep =
        await this.workflowRepository.getWorkflowStepByCodeAndRole({
          workflowCode: workflow.code,
          role: user.role,
        });

      if (workflow) {
        // For rejoin: the OnboardingForm already exists — reset and update it
        // For new candidate: create fresh
        const existingForm = isRejoin
          ? await this.workflowRepository.getOnboardingForm(
            candidateCreated.id,
            tx,
          )
          : null;

        const form = existingForm
          ? await this.workflowRepository.updateOnboardingForm(
            candidateCreated.id,
            {
              candidateName: candidateCreated.fullName,
              candidateType: candidateCreated.isExpat ? "EXPAT" : "LOCAL",
              workflowId: workflow.id,
              currentStepOrder: 1,
              status: "IN_PROGRESS",
              isRejoin: true,
              isHrbpRequired,
              isRehireRestricted,
              // Resetting for a fresh attempt (e.g. after a permanent
              // rejection's 12-month lockout has passed, or an exemption was
              // approved) — clear the prior attempt's rehire-chain state.
              divisionHeadStepOrder: null,
              reopenCount: 0,
              isPermanentlyRejected: false,
              previousSubdivisionCode:
                existingEmployee?.subdivisionCode ?? null,
              linkedEmployeeId: existingEmployee?.id ?? null,
            },
            tx,
          )
          : await this.workflowRepository.createOnboardingForm(
            {
              id: candidateCreated.id,
              candidateName: candidateCreated.fullName,
              candidateType: candidateCreated.isExpat ? "EXPAT" : "LOCAL",
              workflowId: workflow.id,
              actedBy: user.id,
              isRejoin,
              isHrbpRequired,
              isRehireRestricted,
              previousSubdivisionCode: isRejoin
                ? (existingEmployee?.subdivisionCode ?? undefined)
                : undefined,
              linkedEmployeeId: isRejoin ? existingEmployee?.id : undefined,
            },
            tx,
          );

        if (isRejoin && existingEmployee) {
          // Consume any approved exemption that unblocked this attempt so it
          // cannot be reused for a future rehire event.
          const exemptionType = existingEmployee.isBlacklisted
            ? "BLACKLIST"
            : "TWELVE_MONTH_RESTRICTION";
          const exemption =
            await this.rehireExemptionRepository.findApprovedUnconsumedExemption(
              existingEmployee.id,
              exemptionType,
              tx,
            );
          if (exemption) {
            await this.rehireExemptionRepository.markConsumed(
              exemption.id,
              form.id,
              tx,
            );
          }
        }

        const updatedCandidate =
          await this.workflowRepository.createApprovalTransaction(
            {
              formId: form.id,
              stepOrder: getStep.stepOrder,
              role: user.role,
              action: "APPROVED",
              actedBy: user.id,
              // comment,
            },
            tx,
          );

        // If the creator is DIVISION_HEAD (self-approving their own step by
        // creating the request directly, bypassing Division ER), a
        // rehire-restricted or short-tenure rejoin must still route to the
        // HRBP of the previous subdivision here — this is the only place
        // that would ever happen for a Division-Head-direct submission,
        // since `approve()` (where this same routing also lives) never gets
        // called in that path.
        const routedToHrbp = await this.routeRejoinAfterDivisionHeadApproval(
          form as any,
          getStep.stepOrder,
          user.role,
          user.id,
          candidateCreated.id,
          candidateCreated.fullName,
          tx,
        );

        if (!routedToHrbp) {
          const nextStep = await this.workflowRepository.getNextStep(
            form.workflowId,
            updatedCandidate.stepOrder,
            tx,
          );

          if (nextStep) {
            // Same detour as approve(): a Division-Head-direct submission
            // self-approves the DIVISION_HEAD step above, so an expat
            // candidate missing police clearance must be routed to Visa
            // Team Head here too, since approve() never runs in this path.
            let stepRole = nextStep.role as Role;
            let stepComment: string | undefined;
            if (
              candidateCreated.isExpat &&
              (nextStep.role === Role.VISA_REVIEWER ||
                nextStep.role === Role.POEA_VISA_PROCESSOR)
            ) {
              const clearanceStatus = await new CandidateService().checkPoliceClearanceStatus(
                candidateCreated.id,
                tx,
              );
              if (!clearanceStatus.allCleared) {
                stepRole = Role.VISA_TEAM_HEAD;
                stepComment =
                  "Document Signing";
              }
            }

            await this.workflowRepository.createApprovalTransaction(
              {
                formId: form.id,
                stepOrder: nextStep.stepOrder,
                role: stepRole,
                action: "PENDING",
                actedBy: user.id,
                comment: stepComment,
              },
              tx,
            );
            await this.workflowRepository.updateFormStatus(
              updatedCandidate.formId,
              "IN_PROGRESS",
              tx,
            );
            await this.workflowRepository.updateFormStep(
              updatedCandidate.formId,
              nextStep.stepOrder,
              tx,
            );
            if (nextStep.role === Role.DIVISION_HEAD) {
              await this.appNotificationService.notifyDivisionHead(
                candidateCreated.fullName,
                candidateCreated.id,
                candidateCreated.divisionCode,
                candidateCreated.subdivisionCode,
              );
            }
          } else {
            await this.workflowRepository.updateFormStatus(
              updatedCandidate.formId,
              "APPROVED",
              tx,
            );
          }
        }
      }

      return candidateCreated;
    });
  }

  /**
   * Handles all rejoin-specific steps inside the transaction:
   * 1. Full-replace update of the candidate record
   * 2. Log EmployeeRejoin history
   * 3. Sync updated name / email / phone to the existing User account
   */
  private async handleRejoin(
    existingEmployee: any,
    data: CreateCandidateDto,
    user: { id: string; role: Role; email: string },
    tx: Prisma.TransactionClient,
  ): Promise<any> {
    // Employee.id === Candidate.id — always use the employee UUID
    const candidateId = existingEmployee.id;

    // 1. Update existing candidate record (or create one if it was never recorded)
    const existingCandidate = await this.candidateRepository.findById(
      candidateId,
      tx,
    );
    if (existingCandidate) {
      // Full-replace update — every field written, missing optionals cleared to null
      await this.candidateRepository.update(
        candidateId,
        CandidateMapper.toFullReplaceInput({ ...data }),
        tx,
      );
      // Delete existing candidate documents for a clean new cycle
      await tx.candidateDocument.deleteMany({ where: { candidateId } });
    } else {
      // Employee has no candidate record — create one with the employee UUID
      const createInput = CandidateMapper.toCreateInput({ ...data }) as any;
      createInput.id = candidateId;
      await this.candidateRepository.create(
        createInput,
        { includeRelations: false },
        tx,
      );
    }

    const candidateCreated = await this.candidateRepository.findById(
      candidateId,
      tx,
    );

    if (!candidateCreated) {
      throw new ErrorHandler("Failed to update candidate for rejoin", 500);
    }

    // 2. Log rejoin history
    await tx.employeeRejoin.create({
      data: {
        employeeId: existingEmployee.id,
        employeeNo: existingEmployee.employeeNo ?? "",
        rejoinDate: new Date(),
        previousInactiveDate: existingEmployee.dateOfInactive ?? null,
        previousSubdivisionCode: existingEmployee.subdivisionCode ?? null,
        previousDesignationId: existingEmployee.designationId ?? null,
        remarks: `Rejoining to subdivision ${data.subdivisionCode ?? ""}`,
      },
    });

    // 3. Sync User account — update name, email, phone if changed
    const userRepo = new UserRepository();
    const existingUser = await userRepo.findUniqueByEmail(
      existingEmployee.email,
      tx,
    );

    if (existingUser) {
      const newEmail = candidateCreated.email;

      if (
        newEmail &&
        newEmail.toLowerCase() !== existingUser.email.toLowerCase()
      ) {
        const emailTaken = await adminRepository.emailExists(newEmail, tx);
        if (emailTaken) {
          throw new ErrorHandler(
            `Cannot update user email: ${newEmail} is already registered to another account`,
            400,
          );
        }
      }

      await userRepo.update(
        existingUser.id,
        {
          name: candidateCreated.fullName,
          email: newEmail,
          phone: candidateCreated.contactNumber ?? existingUser.phone,
          role: Role.CANDIDATE,
        },
        tx,
      );
    }

    return candidateCreated;
  }

  async updateCandidate(
    id: string,
    data: UpdateCandidateDto,
    divisionEr: { id: string; role: string; email: string },
  ) {
    if (!id) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const updatedCandidate = await this.executeInTransaction(async (tx) => {
      data.visaImmigration = await prepareEmbassySelections(
        data.visaImmigration,
        divisionEr.role,
        tx,
      );

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        id,
        tx,
      );

      const form = await this.workflowRepository.getOnboardingForm(id, tx);

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form?.workflowId as string,
          tx,
        );

      console.log("getCurrentWorkflowRole", getCurrentWorkflowRole);

      console.log(
        "getCurrentWorkflowRole?.role !== divisionEr.role",
        getCurrentWorkflowRole?.role !== divisionEr.role,
      );

      if (getCurrentWorkflowRole?.role !== divisionEr.role) {
        throw new ErrorHandler("Candidate is not in division er review", 400);
      }
      const updatedCandidate =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: id,
            stepOrder: getCurrentWorkflowRole.stepOrder,
            role: divisionEr.role,
            action: "RETURNED",
            actedBy: divisionEr.id,
            // comment,
          },
          tx,
        );

      if (form) {
        const senderData =
          await this.workflowRepository.getLastReturnedTransaction(
            id as string,
          );

        if (!senderData) {
          throw new ErrorHandler("Sender data not found", 400);
        }

        const senderATData =
          await this.workflowRepository.createApprovalTransaction(
            {
              formId: form.id,
              stepOrder: senderData.stepOrder,
              role: senderData.role,
              action: "PENDING",
              actedBy: divisionEr.id,
              // comment,
            },
            tx,
          );

        // console.log("senderATData", senderATData);

        if (senderATData.stepOrder) {
          await this.workflowRepository.updateFormStatus(
            updatedCandidate.formId,
            "IN_PROGRESS",
            tx,
          );
          await this.workflowRepository.updateFormStep(
            updatedCandidate.formId,
            senderATData.stepOrder,
            tx,
          );
        } else {
          await this.workflowRepository.updateFormStatus(
            updatedCandidate.formId,
            "APPROVED",
            tx,
          );
        }
      }

      // Fetch current candidate once for all field change checks
      const needsFieldCheck =
        data.email ||
        data.contactNumber ||
        data.nicOrPassport ||
        data.tinNumber;
      const currentCandidate = needsFieldCheck
        ? await this.candidateRepository.findById(id, tx)
        : null;
      if (needsFieldCheck && !currentCandidate)
        throw new ErrorHandler("Candidate not found", 404);

      // If email is being changed, validate and update User table first
      if (data.email) {
        const oldEmail = currentCandidate!.email;
        const newEmail = data.email;

        if (oldEmail !== newEmail) {
          // Check if new email already taken by another candidate
          const existingCandidate = await this.candidateRepository.findByEmail(
            newEmail,
            tx,
          );
          if (existingCandidate && existingCandidate.id !== id) {
            throw new ErrorHandler(
              "Email already in use by another candidate",
              400,
            );
          }

          // Check if new email already taken by an employee
          const existingEmployee = await this.employeeRepository.findByEmail(
            newEmail,
            tx,
          );
          if (existingEmployee) {
            throw new ErrorHandler("Email already in use by an employee", 400);
          }

          // Check if new email is in an active not joined
          const coolingRecord =
            await this.coolingPeriodRepository.findActiveByEmail(newEmail, tx);
          if (coolingRecord) {
            throw new ErrorHandler(
              "The email is currently in use by an blocked candidate",
              400,
            );
          }

          // Check if new email already taken by another user
          const existingUser = await this.userRepository.findUserByEmail(
            newEmail,
            tx,
          );
          if (existingUser) {
            throw new ErrorHandler(
              "Email already exists for another user",
              400,
            );
          }

          // If candidate has a linked user account, update it too
          const linkedUser = await this.userRepository.findUserByEmail(
            oldEmail,
            tx,
          );
          if (linkedUser) {
            await this.userRepository.updateUserEmail(
              linkedUser.id,
              newEmail,
              tx,
            );
          }
        }
      }

      // If contactNumber is being changed, check employee and not joined
      if (
        data.contactNumber &&
        currentCandidate!.contactNumber !== data.contactNumber
      ) {
        const existingEmployee =
          await this.employeeRepository.findByContactNumber(data.contactNumber);
        if (existingEmployee) {
          throw new ErrorHandler(
            "Contact number already in use by an employee",
            400,
          );
        }

        const coolingRecord =
          await this.coolingPeriodRepository.findActiveByPhone(
            data.contactNumber,
            tx,
          );
        if (coolingRecord) {
          throw new ErrorHandler(
            "The contact number is currently in use by an blocked candidate",
            400,
          );
        }
      }

      // If nicOrPassport is being changed, check employee and not joined
      if (
        data.nicOrPassport &&
        currentCandidate!.nicOrPassport !== data.nicOrPassport
      ) {
        const existingEmployee =
          await this.employeeRepository.findByNicOrPassport(data.nicOrPassport);
        if (existingEmployee) {
          throw new ErrorHandler(
            "NIC/Passport already in use by an employee",
            400,
          );
        }

        const coolingRecord =
          await this.coolingPeriodRepository.findActiveByNicOrPassport(
            data.nicOrPassport,
            tx,
          );
        if (coolingRecord) {
          throw new ErrorHandler(
            "The nicOrPassport is currently in use by an blocked candidate",
            400,
          );
        }
      }

      // If tinNumber is being changed, check employee (no not joined tracking for TIN)
      if (data.tinNumber && currentCandidate!.tinNumber !== data.tinNumber) {
        const existingEmployee = await this.employeeRepository.findByTinNumber(
          data.tinNumber,
        );
        if (existingEmployee) {
          throw new ErrorHandler(
            "TIN number already in use by an employee",
            400,
          );
        }
      }

      // Saved visa & immigration rows, so the update can edit them in place
      // instead of recreating them (which would drop their linked documents).
      const existingVisaImmigration =
        data.visaImmigration !== undefined
          ? ((
              currentCandidate ??
              (await this.candidateRepository.findById(id, tx))
            )?.visaImmigration ?? [])
          : [];
      const updateCandidateData = CandidateMapper.toUpdateInput(
        data,
        existingVisaImmigration,
      );

      const candidateUpdateResult = await this.candidateRepository.update(
        id,
        updateCandidateData,
        tx,
      );

      return candidateUpdateResult;
    });

    // const wpPayload = {
    //   ...updatedCandidate,
    //   ...data,
    //   email: updatedCandidate.email || data.email,
    //   first_name:
    //     (updatedCandidate as any).calledName ||
    //     (updatedCandidate as any).fullName ||
    //     (data as any).first_name ||
    //     (data as any).firstName ||
    //     (updatedCandidate as any).firstName ||
    //     (updatedCandidate as any).name ||
    //     "User",
    //   last_name:
    //     (updatedCandidate as any).lastName ||
    //     (data as any).last_name ||
    //     (data as any).lastName ||
    //     "",
    //   full_name:
    //     (updatedCandidate as any).fullName ||
    //     (data as any).full_name ||
    //     (data as any).fullName ||
    //     (updatedCandidate as any).name ||
    //     "",
    //   display_name:
    //     (updatedCandidate as any).fullName ||
    //     (data as any).full_name ||
    //     (data as any).fullName ||
    //     (updatedCandidate as any).name ||
    //     "",
    // };

    // void syncWordPressUser(wpPayload).catch((err: any) => {
    //   console.error("Failed to sync updated candidate to WordPress", err);
    // });

    return updatedCandidate;
  }

  async getAllCandidatesWithTimeLine(
    userId: string,
    role: string,
    status?: ApprovalAction,
    activeCarderOnly = false,
  ) {
    // console.log("getAllCandidatesWithTimeLine", userId, role, status);
    // Get onboarding forms with timeline and workflow steps
    // const onboardingForms =
    //   await this.workflowRepository.getCandidatesWithTimeline(userId);

    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    // console.log("productcodes", productCodes);
    // console.log("lobcodes", lobCodes);

    const candidatesRaw =
      await this.candidateRepository.getAllCandidatesByDivisionAndSubDevonsCode(
        productCodes,
        lobCodes,
      );

    // Enrich with profile photo URL (passport-size) for avatar display
    let candidates = await Promise.all(
      candidatesRaw.map(
        async (c: {
          id: string;
          documents?: Array<{ fileKey: string }>;
          activeCarder?: boolean | null;
          [key: string]: unknown;
        }) => {
          const profileDoc = c.documents?.[0];
          let profilePhotoUrl: string | null = null;
          if (profileDoc?.fileKey) {
            try {
              profilePhotoUrl = await this.s3Service.getCandidateDownloadUrl({
                candidateId: c.id,
                fileRecord: {
                  candidateId: c.id,
                  s3Key: profileDoc.fileKey,
                },
                expiresIn: 3600,
              });
            } catch {
              // ignore
            }
          }
          const { documents: _documents, ...rest } = c;
          return { ...rest, profilePhotoUrl };
        },
      ),
    );

    if (activeCarderOnly) {
      candidates = candidates.filter(
        (c) => (c as { activeCarder?: boolean | null }).activeCarder === true,
      );
    }

    const candidateIds = candidates.map((candidate) => candidate.id);

    const onboardingForms =
      await this.workflowRepository.getFormsWithFullHistoryByIds(candidateIds);

    // const getCurrentStep =
    //   await this.workflowRepository.getWorkflowStepByCodeAndRole({
    //     workflowCode: "LOCAL_ONBOARDING_PROCESSING",
    //     role,
    //   });

    const getCurrentStep = role === Role.DIVISION_ER ? 0 : 1;

    if (status && !activeCarderOnly) {
      let filteredCandidates;
      if (status === "PENDING") {
        // Pending includes every form currently at this step needing action —
        // including ones also flagged as "incoming correction" — matching the
        // dashboard summary and the /pending list.
        filteredCandidates =
          await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: candidateIds,
            currentStepOrder: getCurrentStep,
          });
      } else if (
        role === Role.DIVISION_HEAD &&
        status === ("CORRECTION_REQUESTED" as ApprovalAction)
      ) {
        const correctionFormIds =
          await this.workflowRepository.getIncomingCorrectionFormIds(
            candidateIds,
            getCurrentStep,
            Role.DIVISION_HEAD,
          );
        filteredCandidates = correctionFormIds.map((formId) => ({ formId }));
      } else {
        // When Division ER asks for RETURNED: forms returned by Division Head, Onboarding Reviewer, or other upstream roles
        if (role === Role.DIVISION_ER && status === "RETURNED") {
          const rolesThatCanReturn = [
            Role.DIVISION_HEAD,
            Role.ONBOARDING_REVIEWER,
            Role.ONBOARDING_APPROVER,
            Role.SENIOR_MANAGER_HR,
            Role.GM,
          ];
          const returnedFormIds = new Set<string>();
          for (const r of rolesThatCanReturn) {
            const lastTxs =
              await this.workflowRepository.getLastApprovalTransactionPerFormByRole(
                candidateIds,
                r,
              );
            for (const tx of lastTxs) {
              if (tx.action === ApprovalAction.RETURNED) {
                returnedFormIds.add(tx.formId);
              }
            }
          }
          const formsAtStep0 =
            await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep(
              {
                formIds: candidateIds,
                currentStepOrder: 0,
              },
            );
          const divisionHeadCreated =
            await this.workflowRepository.getFormIdsCreatedByUserRoles(
              candidateIds,
              [Role.DIVISION_HEAD],
            );
          filteredCandidates = formsAtStep0.filter(
            (f) =>
              returnedFormIds.has(f.formId) &&
              !divisionHeadCreated.has(f.formId),
          );
        } else {
          filteredCandidates =
            await this.workflowRepository.getLastApprovalTransactionPerForm(
              candidateIds,
              role,
              status,
            );
        }
      }

      const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

      const matchedCandidates = candidates.filter((candidate) =>
        formIdSet.has(candidate.id),
      );
      // console.log(matchedCandidates);

      // return matchedCandidates;

      return matchedCandidates.map((candidate) => {
        const form = onboardingForms.find((f) => f.id === candidate.id);

        if (!form) {
          return {
            ...candidate,
            timeline: [],
            currentStep: null,
          };
        }

        return {
          ...candidate,
          status: form.status,
          timeline: (() => {
            const txs = filterTimelineForRole(
              form.transactions,
              role,
              (form as any).divisionHeadStepOrder,
              (form as any).isRehireRestricted,
              (form as any).isRejoin,
            );
            return txs
              .map((transaction) => ({
                id: transaction.id,
                stepOrder: transaction.stepOrder,
                role: transaction.role,
                action: transaction.action,
                comment: transaction.comment,
                actedAt: transaction.actedAt,
                actedBy: {
                  id: transaction.user.id,
                  name: transaction.user.name,
                  email: transaction.user.email,
                },
              }))
              .sort(
                (a, b) =>
                  new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime(),
              );
          })(),
          // workflow: {
          //   id: form.workflow.id,
          //   code: form.workflow.code,
          //   name: form.workflow.name,
          // },
        };
      });
    }

    // Merge the data with approval flow information
    return candidates.map((candidate) => {
      const form = onboardingForms.find((f) => f.id === candidate.id);

      if (!form) {
        return {
          ...candidate,
          timeline: [],
          currentStep: null,
        };
      }

      // Get current step
      // const currentStep = form.workflow.steps.find(
      //   (step) => step.stepOrder === form.currentStepOrder,
      // );

      return {
        ...candidate,
        status: form.status,
        // currentStepOrder: form.currentStepOrder,
        // currentStep: currentStep
        //   ? {
        //       id: currentStep.id,
        //       stepOrder: currentStep.stepOrder,
        //       role: currentStep.role,
        //       conditionField: currentStep.conditionField,
        //       conditionValue: currentStep.conditionValue,
        //     }
        //   : null,
        // timeline: form.transactions.map((transaction) => ({
        //   id: transaction.id,
        //   stepOrder: transaction.stepOrder,
        //   role: transaction.role,
        //   action: transaction.action,
        //   comment: transaction.comment,
        //   actedAt: transaction.actedAt,
        //   actedBy: {
        //     id: transaction.user.id,
        //     name: transaction.user.name,
        //     email: transaction.user.email,
        //   },
        // })),
        // workflow: {
        //   id: form.workflow.id,
        //   code: form.workflow.code,
        //   name: form.workflow.name,
        // },
      };
    });
  }

  // ─── SERVICE: Division ER Service ──────────────────────────────────────────

  async getDivisionErCandidatesPaginated(
    userId: string,
    params: {
      page: number;
      limit: number;
      search?: string;
      isExpat?: boolean;
      workflowStatus?: string;
      approvedByRole?: string;
      returnedByRole?: string;
      contractStatus?: "active" | "inactive";
      activeCarder?: boolean;
      pendingAtStep?: number;
      divisionCode?: string;
      subDivisionCode?: string;
      employmentType?: string;
      formStatus?: string;
      createdFrom?: Date;
      createdTo?: Date;
      /** Only these candidates (the records behind a dashboard stat card). */
      statsCandidateIds?: string[];
    },
  ) {
    const { statsCandidateIds, ...listParams } = params;
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    let preResolvedCandidateIds: string[] | undefined;
    if (params.formStatus === "CORRECTION_REQUESTED") {
      const allScoped = await prisma.candidate.findMany({
        where: {
          isDeleted: false,
          divisionCode: { in: filteredProductCodes },
          ...(filteredLobCodes.length > 0 ? { subdivisionCode: { in: filteredLobCodes } } : {}),
        },
        select: { id: true },
      });
      const allIds = allScoped.map((c) => c.id);
      preResolvedCandidateIds = await this.workflowRepository.getIncomingCorrectionFormIds(
        allIds,
        1,
        Role.DIVISION_HEAD,
      );
    }
    if (statsCandidateIds) {
      const correctionIds = preResolvedCandidateIds && new Set(preResolvedCandidateIds);
      preResolvedCandidateIds = correctionIds
        ? statsCandidateIds.filter((id) => correctionIds.has(id))
        : statsCandidateIds;
    }

    // 🔥 Fetch paginated data
    const { items, total } = await this.candidateRepository.getPaginatedByDivisionScope({
      productCodes: filteredProductCodes,
      lobCodes: filteredLobCodes,
      ...listParams,
      preResolvedCandidateIds,
    });

    // 🔥 Fetch filter options (independent of pagination)
    const filterOptions = await this.candidateRepository.getFilterOptions({
      productCodes: filteredProductCodes,
      lobCodes: filteredLobCodes,
      search: params.search,
      isExpat: params.isExpat,
      workflowStatus: params.workflowStatus,
      approvedByRole: params.approvedByRole,
      returnedByRole: params.returnedByRole,
      contractStatus: params.contractStatus,
      activeCarder: params.activeCarder,
      pendingAtStep: params.pendingAtStep,
      divisionCode: params.divisionCode,
      subDivisionCode: params.subDivisionCode,
      employmentType: params.employmentType,
      preResolvedCandidateIds,
      createdFrom: params.createdFrom,
      createdTo: params.createdTo,
    });

    // Get names for current page items (for display)
    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      items.map((item: any) => item.divisionCode),
      items.map((item: any) => item.subdivisionCode),
    );

    // Fetch OnboardingForm statuses for current page only
    const candidateIds = items.map((c: any) => c.id);
    const forms =
      candidateIds.length > 0
        ? await prisma.onboardingForm.findMany({
          where: { id: { in: candidateIds } },
          select: { id: true, status: true, currentStepOrder: true },
        })
        : [];
    const statusMap = new Map(forms.map((f) => [f.id, f.status]));
    const stepMap = new Map(forms.map((f) => [f.id, f.currentStepOrder]));

    // Generate presigned S3 URLs only for current page candidates
    const data = await Promise.all(
      items.map(async (c: any) => {
        const { documents, ...rest } = c;
        let profilePhotoUrl: string | null = null;
        const profileDoc = documents?.[0];
        if (profileDoc?.fileKey) {
          try {
            profilePhotoUrl = await this.s3Service.getCandidateDownloadUrl({
              candidateId: c.id,
              fileRecord: { candidateId: c.id, s3Key: profileDoc.fileKey },
              expiresIn: 3600,
            });
          } catch {
            // ignore — missing S3 object is non-fatal
          }
        }
        return {
          ...rest,
          divisionName: divisionMap[c.divisionCode ?? ""] ?? null,
          subDivisionName: subdivisionMap[c.subdivisionCode ?? ""] ?? null,
          profilePhotoUrl,
          status: statusMap.get(c.id) ?? null,
          currentStepOrder: stepMap.get(c.id) ?? null,
        };
      }),
    );

    const totalPages = Math.max(1, Math.ceil(total / params.limit));

    return {
      data,
      total,
      page: params.page,
      limit: params.limit,
      totalPages,
      // 🔥 Return filter options from ALL data (not just current page)
      divisions: filterOptions.divisions,
      subdivisionOptions: filterOptions.subdivisionOptions,
    };
  }

  async getCandidatesMetadata(userId: string) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    return this.candidateRepository.getCandidateScopeMetadata(filteredProductCodes, filteredLobCodes);
  }

  async getCandidatesWithLeVisaIssued(
    divisionCode?: string,
    subdivisionCode?: string,
  ) {
    return await this.candidateRepository.getCandidatesWithLeVisaIssued(
      divisionCode,
      subdivisionCode,
    );
  }

  /** Paginated LE visa issued candidates scoped to the user's division(s). Used by Division ER / Division Head le-arrival-hcu page. */
  async getCandidatesWithLeVisaIssuedByUserScopePaginated(
    userId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
    } = {},
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const scopeAssigned = filteredProductCodes.length > 0;

    if (!scopeAssigned) {
      return {
        candidates: [],
        totalCount: 0,
        totalPages: 0,
        statusCounts: { pending: 0, booked: 0, slotNotAvailable: 0 },
        scopeAssigned: false,
      };
    }

    const result = await this.candidateRepository.getCandidatesWithLeVisaIssuedByScopePaginated(
      filteredProductCodes,
      filteredLobCodes,
      params,
    );

    type Doc = { documentType: string; fileKey?: string | null };
    const candidates = result.candidates.map((c) => {
      const docs = (c as typeof c & { documents?: Doc[] }).documents ?? [];
      const hcuBookingFileKey = docs.find((d) => d.documentType === DOCUMENT_TYPES.AIR_TICKET)?.fileKey ?? null;
      const selfVi = (c.visaImmigration as Array<Record<string, unknown>>)?.[0] ?? null;
      const { visaImmigration: _vi, documents: _docs, ...rest } = c as typeof c & {
        visaImmigration?: unknown;
        documents?: unknown;
      };
      return {
        ...rest,
        healthCheckAppointment: (selfVi?.healthCheckAppointment as unknown) ?? null,
        healthCheckAppointmentTime: (selfVi?.healthCheckAppointmentTime as unknown) ?? null,
        hcuBookedAppointmentTime: (selfVi?.hcuBookedAppointmentTime as unknown) ?? null,
        healthCheckResultStatus: (selfVi?.healthCheckResultStatus as unknown) ?? null,
        arrivalDateToSriLanka: (selfVi?.arrivalDateToSriLanka as unknown) ?? null,
        landingEndorsementIssuedDate: (selfVi?.landingEndorsementIssuedDate as unknown) ?? null,
        landingEndorsementReissuedDate: (selfVi?.landingEndorsementReissuedDate as unknown) ?? null,
        hcuBookingFileKey,
      };
    });

    return {
      candidates,
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      statusCounts: result.statusCounts,
      scopeAssigned: true,
      pagination: {
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
    };
  }

  async getEmployeesWithLeVisaIssuedByUserScopePaginated(
    userId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
    } = {},
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const scopeAssigned = filteredProductCodes.length > 0;

    if (!scopeAssigned) {
      return {
        employees: [],
        totalCount: 0,
        totalPages: 0,
        statusCounts: { pending: 0, booked: 0, slotNotAvailable: 0 },
        scopeAssigned: false,
        pagination: { page: params.page ?? 1, limit: params.limit ?? 25, totalCount: 0, totalPages: 0 },
      };
    }

    const result = await this.candidateRepository.getEmployeesWithLeVisaIssuedByScopePaginated(
      filteredProductCodes,
      filteredLobCodes,
      params,
    );

    const employees = result.employees.map((e) => {
      const vi = e.visaImmigration?.[0] ?? null;
      const { visaImmigration: _vi, ...rest } = e as typeof e & { visaImmigration?: unknown };
      return {
        ...rest,
        healthCheckAppointment: (vi as any)?.healthCheckAppointment ?? null,
        healthCheckAppointmentTime: (vi as any)?.healthCheckAppointmentTime ?? null,
        hcuBookedAppointmentTime: (vi as any)?.hcuBookedAppointmentTime ?? null,
        landingEndorsementIssuedDate: (vi as any)?.landingEndorsementIssuedDate ?? null,
        landingEndorsementReissuedDate: (vi as any)?.landingEndorsementReissuedDate ?? null,
      };
    });

    return {
      employees,
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      statusCounts: result.statusCounts,
      scopeAssigned: true,
      pagination: {
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
    };
  }

  /** LE visa issued employees' dependants scoped to the user's division(s), paginated. Used by Division ER / Division Head. */
  async getDependantsWithLeVisaIssuedByUserScopePaginated(
    userId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
    } = {},
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const scopeAssigned = filteredProductCodes.length > 0;

    if (!scopeAssigned) {
      return {
        dependants: [],
        totalCount: 0,
        totalPages: 0,
        statusCounts: { pending: 0, booked: 0, slotNotAvailable: 0 },
        scopeAssigned: false,
        pagination: { page: params.page ?? 1, limit: params.limit ?? 25, totalCount: 0, totalPages: 0 },
      };
    }

    const result = await this.candidateRepository.getDependantsWithLeVisaIssuedByScopePaginated(
      filteredProductCodes,
      filteredLobCodes,
      params,
    );

    return {
      dependants: result.dependants,
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      statusCounts: result.statusCounts,
      scopeAssigned: true,
      pagination: {
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
    };
  }

  /** LE visa issued candidates scoped to the user's division(s). Used by Division ER / Division Head. */
  async getCandidatesWithLeVisaIssuedByUserScope(userId: string) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const scopeAssigned = filteredProductCodes.length > 0;
    const candidates =
      await this.candidateRepository.getCandidatesWithLeVisaIssuedByScope(
        filteredProductCodes,
        filteredLobCodes,
      );
    type Doc = { documentType: string; fileKey?: string | null };
    type Immigrant = { documents?: Doc[] } & Record<string, unknown>;
    const isPaymentSlip = (d: Doc) =>
      d.documentType === DOCUMENT_TYPES.LE_PAYMENT_SLIP ||
      d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP;
    const hcuBookingDoc = (d: Doc) =>
      d.documentType === DOCUMENT_TYPES.AIR_TICKET;

    const mappedCandidates = candidates.map((c) => {
      const candidateDocs = (c as { documents?: Doc[] }).documents ?? [];
      const hasPaymentSlip = candidateDocs.some(isPaymentSlip);
      const hcuBookingFileKey =
        candidateDocs.find(hcuBookingDoc)?.fileKey ?? null;

      const {
        documents: _doc,
        visaImmigration: rawImmigrants,
        ...rest
      } = c as typeof c & { documents?: Doc[]; visaImmigration?: Immigrant[] };

      const rawList = rawImmigrants ?? [];
      const selfImmigrant =
        rawList.find(
          (i) =>
            i.relationWithCandidate === "SELF" ||
            i.relationWithCandidate === null,
        ) ?? rawList[0];
      const {
        id: _selfId,
        documents: _selfDoc,
        relationWithCandidate: _rel,
        hcuAppointmentConfirm: _viHcu,
        ...selfVisaInfo
      } = (selfImmigrant ?? {}) as Immigrant & {
        id?: unknown;
        healthCheckAppointment?: unknown;
        healthCheckAppointmentTime?: unknown;
        healthCheckResultStatus?: unknown;
        arrivalDateToSriLanka?: unknown;
        relationWithCandidate?: unknown;
        hcuAppointmentConfirm?: unknown;
      };

      const visaImmigration = rawList
        .filter(
          (i) =>
            i.relationWithCandidate !== "SELF" &&
            i.relationWithCandidate !== null,
        )
        .map(({ documents: immigrantDocs, ...immigrant }) => ({
          ...immigrant,
          hasPaymentSlip: (immigrantDocs ?? []).some(isPaymentSlip),
        }));

      return {
        ...rest,
        ...selfVisaInfo,
        visaImmigration,
        hasPaymentSlip,
        hcuAppointmentConfirm: rest.hcuAppointmentConfirm,
        hcuBookingFileKey,
      };
    });

    return { candidates: mappedCandidates, scopeAssigned };
  }

  async markDivisionErJoined(
    candidateId: string,
    joiningDate: Date,
    actedBy: { id: string; role: Role },
  ) {
    // Get candidate details first
    const candidate = await this.candidateRepository.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler(`Candidate not found with ID: ${candidateId}`, 404);
    }

    const newContractEndDate =
      candidate.commencementDate && candidate.contractEndDate
        ? recalculateContractEndDate(
            candidate.commencementDate,
            candidate.contractEndDate,
            joiningDate,
          )
        : undefined;

    // Mark as joined
    const result = await this.candidateRepository.markDivisionErJoined(
      candidateId,
      joiningDate,
      newContractEndDate,
    );

   // 🌐 WORDPRESS LMS SYNC FOR LOCAL CANDIDATES (fire-and-forget)
if (result && !candidate.isExpat) {
  new CandidateService()
    .syncLocalCandidateToWordPress(candidateId)
    .catch((err: unknown) => {
      console.error(
        "WordPress sync failed for candidate:",
        candidateId,
        err instanceof Error ? err.message : String(err),
      );
    });
}
    // Send notification to Division Head for joining confirmation
    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: "Candidate Joined - Confirmation Pending",
      message: `${candidate.fullName} has joined. Please confirm at the earliest.`,
      candidateId: candidateId,
      event: "DIVISION_HEAD_CONFIRM_JOINED",
      redirectUrl: `/division-head/joined-candidates`,
      divisionCode: candidate.divisionCode,
    });

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    const stepOrder = form?.currentStepOrder ?? 0;

    await this.workflowRepository.createApprovalTransaction({
      formId: candidateId,
      stepOrder,
      role: actedBy.role,
      action: ApprovalAction.APPROVED,
      actedBy: actedBy.id,
      comment: `Division ER marked candidate as joined on ${new Date(joiningDate).toLocaleDateString()}.`,
    });

    await this.workflowRepository.createTimelineEntry({
      formId: candidateId,
      stepOrder,
      role: Role.ONBOARDING_REVIEWER,
      action: ApprovalAction.PENDING,
      actedBy: actedBy.id,
      comment: "Pending Onboarding Reviewer: generate the contract letter.",
    });

    // Send notification to onboarding reviewer
    await this.appNotificationService.notifyRole(Role.ONBOARDING_REVIEWER, {
      title: "Contract Letter Generation Pending",
      message: `${candidate.fullName} has joined. Please generate the contract letter at the earliest.`,
      candidateId: candidateId,
      event: "DIVISION_HEAD_CONFIRM_JOINED",
      redirectUrl: `/division-head/joined-candidates`,
      divisionCode: candidate.divisionCode,
    });

    // Allowance letter is only relevant if the Division ER actually
    // submitted allowance details — no allowances means nothing for HR
    // Ops/Payroll/HRBP to review, so skip these notifications entirely.
    if (candidate.allowances && candidate.allowances.length > 0) {
      await this.appNotificationService.notifyRole(Role.HR_OPS, {
        title: "Allowance Review Pending",
        message: `${candidate.fullName} has joined with allowance details. Please review and confirm the allowance letter.`,
        candidateId: candidateId,
        event: "ALLOWANCE_REVIEW_PENDING",
        redirectUrl: `/hr-ops/onboarding-allowance-review`,
        divisionCode: candidate.divisionCode,
      });
      await this.appNotificationService.notifyRole(Role.PAYROLL_TEAM, {
        title: "New Allowance Letter Pending",
        message: `An allowance letter for ${candidate.fullName} is pending HR Ops review.`,
        candidateId: candidateId,
        event: "ALLOWANCE_REVIEW_PENDING",
        divisionCode: candidate.divisionCode,
      });
      await this.appNotificationService.notifyRole(Role.HRBP, {
        title: "New Allowance Letter Pending",
        message: `An allowance letter for ${candidate.fullName} is pending HR Ops review.`,
        candidateId: candidateId,
        event: "ALLOWANCE_REVIEW_PENDING",
        divisionCode: candidate.divisionCode,
      });
    }

    // 🔥 Update sidebar stats for roles that track "Offer Accepted" / joined candidates
    try {
      const stats = await this.hrisApprovalService.getSidebarStats();
      emitSidebarStatsUpdate(
        [Role.HR_MANAGER, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER],
        stats,
      );
    } catch (err) {
      console.error(
        "[DivisionService] Failed to emit sidebar stats update:",
        err,
      );
    }

    return result;
  }

  async confirmDivisionHeadJoined(candidateId: string, confirmedByUserId?: string) {
    const candidate = await this.candidateRepository.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler(`Candidate not found with ID: ${candidateId}`, 404);
    }

    const result = await this.candidateRepository.confirmDivisionHeadJoined(
      candidateId,
      confirmedByUserId,
    );

    // Send notification to HRBP for joining confirmation
    await this.appNotificationService.notifyRole(Role.HRBP, {
      title: "Candidate Joined - HRBP Confirmation Pending",
      message: `${candidate.fullName} has been confirmed by Division Head. Please confirm at the earliest.`,
      candidateId: candidateId,
      event: "HRBP_CONFIRM_JOINED",
      redirectUrl: `/hrbp/marked-joined`,
      divisionCode: candidate.divisionCode,
    });

    try {
      const stats = await this.hrisApprovalService.getSidebarStats();
      emitSidebarStatsUpdate(
        [Role.HR_MANAGER, Role.DIVISION_HEAD, Role.HRBP],
        stats,
      );
    } catch (err) {
      console.error(
        "[DivisionService] Failed to emit sidebar stats update:",
        err,
      );
    }

    return result;
  }

  async getDivisionHeadJoinedCandidates(
    userId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
    },
  ) {
    if (!userId) {
      throw new ErrorHandler("USER_ID_REQUIRED", 400);
    }

    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const candidates = await this.candidateRepository.findJoinedCandidatesForDivisionHead(
      productCodes,
      lobCodes,
    );

    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      candidates.map((candidate) => candidate.divisionCode),
      candidates.map((candidate) => candidate.subdivisionCode),
    );

    let rows = candidates.map((c) => ({
      id: c.id,
      name: c.fullName,
      email: c.email,
      contactNumber: c.contactNumber,
      designation: c.designation,
      employmentType: c.employmentType,
      divisionCode: c.divisionCode,
      subDivisionCode: c.subdivisionCode,
      subDivisionName: subdivisionMap[c.subdivisionCode ?? ""] ?? null,
      divisionName: divisionMap[c.divisionCode ?? ""] ?? null,
      isExpat: c.isExpat ?? false,
      commencementDate: c.commencementDate,
      joiningDate: c.joiningDate,
      divisionHeadConfirmed: c.joiningConfirmation?.divisionHeadConfirmed ?? false,
      hrbpConfirmed: c.joiningConfirmation?.hrbpConfirmed ?? false,
      joinedAt: c.updatedAt,
    }));

    if (params?.search?.trim()) {
      const term = params.search.trim().toLowerCase();
      rows = rows.filter(
        (row) =>
          row.name?.toLowerCase().includes(term) ||
          row.email?.toLowerCase().includes(term) ||
          row.contactNumber?.toLowerCase().includes(term) ||
          row.divisionCode?.toLowerCase().includes(term) ||
          row.subDivisionCode?.toLowerCase().includes(term),
      );
    }

    const total = rows.length;
    const page = params?.page && params.page > 0 ? params.page : 1;
    const limit = params?.limit && params.limit > 0 ? params.limit : 10;
    const totalPages = total > 0 ? Math.ceil(total / limit) : 1;
    const start = (page - 1) * limit;
    const items = rows.slice(start, start + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async updateDivisionErJoiningDate(
    candidateId: string,
    joiningDate: Date,
    role: Role,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler(`Candidate not found with ID: ${candidateId}`, 404);
    }

    if (!candidate.commencementDate) {
      throw new ErrorHandler(
        "Candidate has no commencement date on record",
        400,
      );
    }

    // Division ER may update the joining date within 7 calendar days of the
    // commencement date; Division Head has a longer, 14-day window.
    const maxDays = role === Role.DIVISION_HEAD ? 14 : 7;
    const deadline = new Date(candidate.commencementDate);
    deadline.setDate(deadline.getDate() + maxDays);
    deadline.setHours(23, 59, 59, 999);

    if (new Date() > deadline) {
      throw new ErrorHandler(
        `The window to update the joining date has expired (${maxDays} calendar days from the commencement date)`,
        403,
      );
    }

    const newContractEndDate = candidate.contractEndDate
      ? recalculateContractEndDate(
          candidate.commencementDate,
          candidate.contractEndDate,
          joiningDate,
        )
      : undefined;

    return await this.candidateRepository.updateDivisionErJoiningDate(
      candidateId,
      joiningDate,
      newContractEndDate,
    );
  }

  /**
   * Check if a person already exists in the candidate or employee database
   * by email, contact number, NIC/Passport, or TIN number.
   */
  async checkExistingRecord(params: {
    email?: string;
    contactNumber?: string;
    nicOrPassport?: string;
    tinNumber?: string;
  }): Promise<{
    exists: boolean;
    source: "candidate" | "employee" | null;
    fullName: string | null;
    matchedField: string | null;
    candidateId: string | null;
    divisionCode: string | null;
    isActiveStaff: boolean;
  }> {
    const { email, contactNumber, nicOrPassport, tinNumber } = params;

    // Helper: when a candidate is found, check if there is also a resigned employee
    // with the same ID (Employee.id === Candidate.id always). If so, surface as
    // "employee" so the rejoin flow is triggered instead of blocking.
    const resolveSource = async (
      c: { id: string; fullName?: string | null; divisionCode?: string },
      matchedField: string,
    ) => {
      const emp = await this.employeeRepository.findById(c.id);
      if (emp) {
        if (emp.activeCarder === true) {
          return {
            exists: true,
            source: "employee" as const,
            fullName: emp.fullName ?? c.fullName ?? null,
            matchedField,
            candidateId: null,
            divisionCode: null,
            isActiveStaff: true,
          };
        }
        // Resigned (or any non-active) employee — allow rejoin
        return {
          exists: true,
          source: "employee" as const,
          fullName: emp.fullName ?? c.fullName ?? null,
          matchedField,
          candidateId: null,
          divisionCode: null,
          isActiveStaff: false,
        };
      }
      // Pure candidate (never converted to employee) — block as duplicate
      return {
        exists: true,
        source: "candidate" as const,
        fullName: c.fullName ?? null,
        matchedField,
        candidateId: c.id,
        divisionCode: c.divisionCode ?? null,
        isActiveStaff: false,
      };
    };

    // Check candidate DB first
    if (email) {
      const c = await this.candidateRepository.findByEmail(email);
      if (c) return resolveSource(c, "email");
    }
    if (contactNumber) {
      const c =
        await this.candidateRepository.findByContactNumber(contactNumber);
      if (c) return resolveSource(c, "contact number");
    }
    if (nicOrPassport) {
      const c =
        await this.candidateRepository.findByNicOrPassportNumber(nicOrPassport);
      if (c) return resolveSource(c, "NIC/Passport");
    }
    if (tinNumber) {
      const c = await this.candidateRepository.findByTinNumber(tinNumber);
      if (c) return resolveSource(c, "TIN number");
    }

    // Check employee DB (for employees who may not have a candidate record)
    if (email) {
      const e = await this.employeeRepository.findByEmail(email);
      if (e)
        return {
          exists: true,
          source: "employee",
          fullName: e.fullName ?? null,
          matchedField: "email",
          candidateId: null,
          divisionCode: null,
          isActiveStaff: e.activeCarder === true,
        };
    }
    if (contactNumber) {
      const e =
        await this.employeeRepository.findByContactNumber(contactNumber);
      if (e)
        return {
          exists: true,
          source: "employee",
          fullName: e.fullName ?? null,
          matchedField: "contact number",
          candidateId: null,
          divisionCode: null,
          isActiveStaff: e.activeCarder === true,
        };
    }
    if (nicOrPassport) {
      const e =
        await this.employeeRepository.findByNicOrPassport(nicOrPassport);
      if (e)
        return {
          exists: true,
          source: "employee",
          fullName: e.fullName ?? null,
          matchedField: "NIC/Passport",
          candidateId: null,
          divisionCode: null,
          isActiveStaff: e.activeCarder === true,
        };
    }
    if (tinNumber) {
      const e = await this.employeeRepository.findByTinNumber(tinNumber);
      if (e)
        return {
          exists: true,
          source: "employee",
          fullName: e.fullName ?? null,
          matchedField: "TIN number",
          candidateId: null,
          divisionCode: null,
          isActiveStaff: e.activeCarder === true,
        };
    }

    return { exists: false, source: null, fullName: null, matchedField: null, candidateId: null, divisionCode: null, isActiveStaff: false };
  }

  /**
   * Division head dashboard summary: counts must match the same logic as
   * getAllCandidatesWithTimeLine so pending/approved/reverted match the list views.
   */
  async getDashboardSummary(
    user: { id: string; role: Role; email: string },
    /** Narrower scope, already checked against the user's own. */
    scope?: { productCodes: string[]; lobCodes: string[] },
  ) {
    const { productCodes, lobCodes } =
      scope ??
      (await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        user.id,
      ));

    const candidateIds =
      await this.candidateRepository.getCandidateIdsByDivisionScope(
        productCodes,
        lobCodes,
      );

    const total = candidateIds.length;

    // Use same logic as getAllCandidatesWithTimeLine for division head counts
    // so dashboard numbers match the lists when user clicks Pending / Approved / Reverted
    let pending = 0;
    let approved = 0;
    let reverted = 0;
    let correctionRequested = 0;
    let inProgress = 0;
    let rejected = 0;
    let cancelled = 0;
    let recentTransactions: Awaited<
      ReturnType<typeof this.workflowRepository.getRecentApprovalTransactions>
    > = [];

    if (candidateIds.length > 0) {
      // Mirror getAllCandidatesWithTimeLine: DIVISION_ER uses step 0, others use step 1
      const stepOrder = user.role === Role.DIVISION_ER ? 0 : 1;
      // For "Awaiting Corrections": forms at step 0 returned by Division Head, Onboarding Reviewer, or other upstream roles
      const returnedPromise =
        user.role === Role.DIVISION_ER
          ? (async () => {
            const rolesThatCanReturn = [
              Role.DIVISION_HEAD,
              Role.ONBOARDING_REVIEWER,
              Role.ONBOARDING_APPROVER,
              Role.SENIOR_MANAGER_HR,
              Role.GM,
              Role.VISA_REVIEWER,
              Role.VISA_APPROVER,
            ];
            const returnedFormIds = new Set<string>();
            for (const r of rolesThatCanReturn) {
              const lastTxs =
                await this.workflowRepository.getLastApprovalTransactionPerFormByRole(
                  candidateIds,
                  r,
                );
              for (const tx of lastTxs) {
                if (tx.action === ApprovalAction.RETURNED) {
                  returnedFormIds.add(tx.formId);
                }
              }
            }
            const formsAtStep0 =
              await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep(
                { formIds: candidateIds, currentStepOrder: 0 },
              );
            const divisionHeadCreated =
              await this.workflowRepository.getFormIdsCreatedByUserRoles(
                candidateIds,
                [Role.DIVISION_HEAD],
              );
            return formsAtStep0.filter(
              (f) =>
                returnedFormIds.has(f.formId) &&
                !divisionHeadCreated.has(f.formId),
            );
          })()
          : this.workflowRepository.getLastApprovalTransactionPerForm(
            candidateIds,
            user.role,
            ApprovalAction.RETURNED,
          );
      const correctionRequestedPromise =
        user.role === Role.DIVISION_HEAD
          ? this.workflowRepository.getIncomingCorrectionFormIds(
            candidateIds,
            stepOrder,
            Role.DIVISION_HEAD,
          )
          : Promise.resolve([]);
      const [
        pendingForms,
        approvedTxs,
        returnedTxs,
        correctionIds,
        statusCounts,
        recent,
      ] = await Promise.all([
        this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
          formIds: candidateIds,
          currentStepOrder: stepOrder,
        }),
        this.workflowRepository.getLastApprovalTransactionPerForm(
          candidateIds,
          user.role,
          ApprovalAction.APPROVED,
        ),
        returnedPromise,
        correctionRequestedPromise,
        this.workflowRepository.getFormCountsByStatus(candidateIds),
        this.workflowRepository.getRecentApprovalTransactions(candidateIds, 10),
      ]);
      // "Pending Review" counts every form currently sitting at this step
      // needing action, matching the /pending list. "Request for Correction"
      // is a separate callout on top of that (a form can be both at once) —
      // it isn't a bucket that removes items from "Pending".
      pending = pendingForms.length;
      approved = approvedTxs.length;
      reverted = returnedTxs.length;
      correctionRequested = correctionIds.length;
      inProgress = statusCounts.IN_PROGRESS ?? 0;
      rejected = statusCounts.REJECTED ?? 0;
      cancelled = statusCounts.CANCELLED ?? 0;
      recentTransactions = recent;
    }

    type TxWithRelations = (typeof recentTransactions)[number] & {
      form?: { candidateName: string; status: string } | null;
      user?: { id: string; name: string; email: string } | null;
    };
    const recentActivity = (recentTransactions as TxWithRelations[]).map(
      (tx) => ({
        id: tx.id,
        candidateId: tx.formId,
        candidateName: tx.form?.candidateName ?? "",
        formStatus: tx.form?.status ?? null,
        action: tx.action,
        role: tx.role,
        actedBy: tx.user
          ? { id: tx.user.id, name: tx.user.name, email: tx.user.email }
          : null,
        actedAt: tx.actedAt,
        comment: tx.comment ?? undefined,
      }),
    );

    const activeCarder =
      await this.candidateRepository.countActiveCarderByDivisionScope(
        productCodes,
        lobCodes,
      );

    return {
      counts: {
        total,
        pending,
        inProgress,
        approved,
        rejected,
        cancelled,
        reverted,
        correctionRequested,
        active: inProgress + approved,
        activeCarder,
      },
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }

  async updateFlightAndHealthCheck(
    candidateId: string,
    data: {
      flightNumber?: string | null;
      departureDateTime?: Date | null;
      arrivalDateTime?: Date | null;
      departureLocation?: string | null;
      arrivalLocation?: string | null;
      arrivalTime?: string | null;
      healthCheckAppointment?: Date | null;
      healthCheckAppointmentTime?: string | null;
      healthCheckResultStatus?: string | null;
      scope?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    },
    user?: any,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const toDayUtc = (d: Date | string) => {
      const dt = new Date(d);
      return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
    };

    const validateCommencement = (
      commencementDate: Date | null | undefined,
      arrivalDate: Date | null | undefined,
      hcDate: Date | null | undefined,
    ) => {
      if (!commencementDate) return;
      const commDay = toDayUtc(commencementDate);
      if (arrivalDate && toDayUtc(arrivalDate) < commDay) {
        throw new ErrorHandler(
          "Arrival date must be on or after the commencement date specified by the division.",
          400,
        );
      }
      if (hcDate && toDayUtc(hcDate) < commDay) {
        throw new ErrorHandler(
          "Health check appointment date must be on or after the commencement date specified by the division.",
          400,
        );
      }
    };

    const validateLeExpiry = (
      leIssuedDate: Date | null | undefined,
      arrivalDate: Date | null | undefined,
    ) => {
      if (!leIssuedDate || !arrivalDate) return;
      const leExpiry = new Date(new Date(leIssuedDate).getTime() + 30 * 24 * 60 * 60 * 1000);
      if (toDayUtc(arrivalDate) > toDayUtc(leExpiry)) {
        throw new ErrorHandler(
          "Arrival date cannot be after the Landing Endorsement expiry date. Please initiate the LE Reapply process.",
          400,
        );
      }
    };

    const triggerLetterUpdate = async (
      arrDate: Date,
      scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
    ) => {
      try {
        await arrivalLetterService.handleArrivalDetailsChanged(
          arrDate,
          {
            id: user?.id || "",
            name: user?.name || "Division ER",
            role: user?.role || "DIVISION_ER",
          },
          { scope, id: candidateId },
        );
      } catch (err) {
        console.warn("[ArrivalLetter] Auto-trigger letter error:", err);
      }
    };

    /* ── EMPLOYEE batch: update flight + health check fields ── */
    if (data.scope === "EMPLOYEE") {
      const employee = await this.employeeRepository.findById(candidateId);
      if (!employee) throw new ErrorHandler("Employee not found", 404);

      validateCommencement(employee.commencementDate, data.arrivalDateTime, data.healthCheckAppointment);

      const empVi = await prisma.employeeVisaImmigration.findFirst({
        where: { employeeId: candidateId, relationWithCandidate: "SELF" },
      });
      const leDate = empVi?.landingEndorsementReissuedDate || empVi?.landingEndorsementIssuedDate;
      validateLeExpiry(leDate, data.arrivalDateTime);

      const isDivEr = user?.role === Role.DIVISION_ER;
      const flightApprovalStatus = isDivEr ? "PENDING_APPROVAL" : "APPROVED";

      // Update flight fields directly on employee
      const employeeUpdate: Record<string, unknown> = {};
      if (data.flightNumber !== undefined) employeeUpdate.flightNumber = data.flightNumber;
      if (data.departureDateTime !== undefined) employeeUpdate.departureDateTime = data.departureDateTime;
      if (data.arrivalDateTime !== undefined) employeeUpdate.arrivalDateTime = data.arrivalDateTime;
      if (data.departureLocation !== undefined) employeeUpdate.departureLocation = data.departureLocation;
      if (data.arrivalLocation !== undefined) employeeUpdate.arrivalLocation = data.arrivalLocation;
      if (data.arrivalTime !== undefined) (employeeUpdate as any).arrivalTime = data.arrivalTime;
      employeeUpdate.flightApprovalStatus = flightApprovalStatus;
      if (isDivEr) {
        employeeUpdate.flightRejectionReason = null;
      }

      // Clear slot-not-available when Division ER saves new health check slots
      if (data.healthCheckAppointmentTime !== undefined && data.healthCheckAppointmentTime !== null) {
        employeeUpdate.hcuSlotNotAvailable = false;
      }

      if (Object.keys(employeeUpdate).length > 0) {
        await this.employeeRepository.update(candidateId, employeeUpdate as any);
      }

      // Update health check fields on visa immigration
      const visaUpdate: Record<string, unknown> = {};
      if (data.healthCheckAppointment !== undefined)
        visaUpdate.healthCheckAppointment = data.healthCheckAppointment;
      if (data.healthCheckAppointmentTime !== undefined)
        visaUpdate.healthCheckAppointmentTime = data.healthCheckAppointmentTime;
      if (data.arrivalTime !== undefined) (visaUpdate as any).arrivalTime = data.arrivalTime;
      visaUpdate.flightApprovalStatus = flightApprovalStatus;
      if (isDivEr) {
        visaUpdate.flightRejectionReason = null;
      }

      if (Object.keys(visaUpdate).length > 0) {
        await prisma.employeeVisaImmigration.updateMany({
          where: { employeeId: candidateId },
          data: visaUpdate,
        });
      }

      if (isDivEr) {
        await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
          title: "Arrival Details Pending Approval",
          message: `Arrival details updated for employee ${(employee as any).fullName || (employee as any).name || "Employee"}. Pending your approval.`,
          candidateId: candidateId,
          event: "ARRIVAL_DETAILS_APPROVAL_REQUIRED",
          redirectUrl: `/division-head/le-arrival-hcu`,
        });
      } else if (data.arrivalDateTime) {
        await triggerLetterUpdate(new Date(data.arrivalDateTime), "EMPLOYEE");
      }

      return { success: true };
    }

    /* ── DEPENDANT: update flight + health check fields directly on the dependant's visa immigration row ── */
    if (data.scope === "DEPENDANT") {
      const visaImmigration = await prisma.employeeVisaImmigration.findUnique({
        where: { id: candidateId },
        include: { employee: true },
      });
      if (!visaImmigration) throw new ErrorHandler("Dependant not found", 404);

      validateCommencement(
        visaImmigration.employee?.commencementDate,
        data.arrivalDateTime,
        data.healthCheckAppointment,
      );

      const leDate = visaImmigration.landingEndorsementReissuedDate || visaImmigration.landingEndorsementIssuedDate;
      validateLeExpiry(leDate, data.arrivalDateTime);

      const isDivEr = user?.role === Role.DIVISION_ER;
      const flightApprovalStatus = isDivEr ? "PENDING_APPROVAL" : "APPROVED";

      const visaUpdate: Record<string, unknown> = {};
      if (data.flightNumber !== undefined) visaUpdate.flightNumber = data.flightNumber;
      if (data.departureDateTime !== undefined) visaUpdate.departureDateTime = data.departureDateTime;
      if (data.arrivalDateTime !== undefined) visaUpdate.arrivalDateTime = data.arrivalDateTime;
      if (data.departureLocation !== undefined) visaUpdate.departureLocation = data.departureLocation;
      if (data.arrivalLocation !== undefined) visaUpdate.arrivalLocation = data.arrivalLocation;
      if (data.arrivalTime !== undefined) (visaUpdate as any).arrivalTime = data.arrivalTime;
      if (data.healthCheckAppointment !== undefined) visaUpdate.healthCheckAppointment = data.healthCheckAppointment;
      if (data.healthCheckAppointmentTime !== undefined) visaUpdate.healthCheckAppointmentTime = data.healthCheckAppointmentTime;
      (visaUpdate as any).flightApprovalStatus = flightApprovalStatus;
      if (isDivEr) {
        (visaUpdate as any).flightRejectionReason = null;
      }

      // Clear slot-not-available when Division ER saves new health check slots
      if (data.healthCheckAppointmentTime !== undefined && data.healthCheckAppointmentTime !== null) {
        visaUpdate.hcuSlotNotAvailable = false;
      }

      if (Object.keys(visaUpdate).length > 0) {
        await prisma.employeeVisaImmigration.update({
          where: { id: candidateId },
          data: visaUpdate,
        });
      }

      if (isDivEr) {
        await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
          title: "Arrival Details Pending Approval",
          message: `Arrival details updated for dependant. Pending your approval.`,
          candidateId: candidateId,
          event: "ARRIVAL_DETAILS_APPROVAL_REQUIRED",
          redirectUrl: `/division-head/le-arrival-hcu`,
        });
      } else if (data.arrivalDateTime) {
        await triggerLetterUpdate(new Date(data.arrivalDateTime), "DEPENDANT");
      }

      return { success: true };
    }

    console.log("scope : ", data.scope);

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    validateCommencement(
      candidate.commencementDate,
      data.arrivalDateTime,
      data.healthCheckAppointment,
    );

    const allVisaImmigrations =
      await this.candidateRepository.findAllVisaImmigrationsByCandidateId(
        candidateId,
      );

    const selfVi = allVisaImmigrations?.find(
      (vi) => vi.relationWithCandidate === "SELF" || vi.relationWithCandidate == null,
    );

    const candLeDate =
      selfVi?.landingEndorsementReissuedDate || selfVi?.landingEndorsementIssuedDate;
    validateLeExpiry(candLeDate, data.arrivalDateTime);

    const visaWithDate =
      selfVi &&
        (selfVi.landingEndorsementIssuedDate != null ||
          selfVi.landingEndorsementReissuedDate != null ||
          selfVi.entryVisaIssuedDate != null ||
          selfVi.entryVisaReissuedDate != null ||
          selfVi.poeaClearanceDate != null)
        ? selfVi
        : null;

    if (!visaWithDate) {
      throw new ErrorHandler(
        "Candidate is not issued any of the required visas (LE, Entry, or POEA).",
        400,
      );
    }

    // ── Entry Visa Embassy Stamp check (POEA & ENTRY_VISA only) ─────────
    if (
      candidate.entryType === EntryType.POEA ||
      candidate.entryType === EntryType.ENTRY_VISA
    ) {
      // Check main candidate stamp
      const embassyStampDoc = await prisma.candidateDocument.findFirst({
        where: {
          candidateId,
          documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
          visaImmigrationId: null,
        },
      });

      if (!embassyStampDoc) {
        throw new ErrorHandler(
          "Entry Visa Embassy Stamp has not been uploaded by the candidate. Please ask the candidate to upload it before proceeding.",
          400,
        );
      }

      if (!embassyStampDoc.isApproved) {
        throw new ErrorHandler(
          "The entry visa embassy stamp has not yet been approved. Please approve it before uploading the booking details and scheduling the health check.",
          400,
        );
      }

    }

    // Update flight details on Candidate
    const {
      healthCheckAppointment,
      healthCheckAppointmentTime,
      healthCheckResultStatus,
      scope: _scope,
      ...flightData
    } = data;

    const hasFlightData = Object.values(flightData).some(
      (v) => v !== undefined,
    );
    

    let updatedCandidate = candidate;
    let updatedVisaImmigration = null;

    const isDivEr = user?.role === Role.DIVISION_ER;
    const flightApprovalStatus = isDivEr ? "PENDING_APPROVAL" : "APPROVED";

    if (hasFlightData) {
      updatedCandidate = await this.candidateRepository.update(
        candidateId,
        {
          ...flightData,
          flightApprovalStatus,
          ...(isDivEr ? { flightRejectionReason: null } : {}),
        } as any,
      );
    }

    // Clear slot-not-available flag when Division ER saves new health check slots
    if (healthCheckAppointmentTime !== undefined && healthCheckAppointmentTime !== null) {
      await this.candidateRepository.update(candidateId, { hcuSlotNotAvailable: false });
    }

    // Build visa immigration update: health check fields + arrival date sync
    const visaImmigrationUpdate: Record<string, unknown> = {};
    if (healthCheckAppointment !== undefined)
      visaImmigrationUpdate.healthCheckAppointment = healthCheckAppointment;
    if (healthCheckAppointmentTime !== undefined)
      visaImmigrationUpdate.healthCheckAppointmentTime =
        healthCheckAppointmentTime;
    if (healthCheckResultStatus !== undefined)
      visaImmigrationUpdate.healthCheckResultStatus = healthCheckResultStatus;
    if (flightData.arrivalDateTime !== undefined)
      visaImmigrationUpdate.arrivalDateToSriLanka = flightData.arrivalDateTime;
    if (data.arrivalTime !== undefined)
      (visaImmigrationUpdate as any).arrivalTime = data.arrivalTime;
    visaImmigrationUpdate.flightApprovalStatus = flightApprovalStatus;
    if (isDivEr) {
      visaImmigrationUpdate.flightRejectionReason = null;
    }

    if (Object.keys(visaImmigrationUpdate).length > 0) {
      updatedVisaImmigration =
        await this.candidateRepository.updateSelfVisaImmigrationByCandidateId(
          candidateId,
          visaImmigrationUpdate,
        );
    }

    // =======================================================
    // 🔔 NOTIFY VISA TEAM HEAD TO GENERATE RV REQUEST
    // =======================================================

    await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
      title: "Flight & Health Check Updated",
      message: `Flight and health check details have been updated for ${candidate.fullName}. Please generate the RV request to proceed.`,
      candidateId: candidateId,
      event: "GENERATE_RV_REQUEST_REQUIRED",
      redirectUrl: `/visa/team-head/rv-request-batch`,
    });

    if (data.arrivalDateTime != null && !data.healthCheckAppointment) {
      const emailRecipients: string[] = [];

      if (candidate.email) emailRecipients.push(candidate.email);

      if (candidate.subdivisionCode) {
        const subdivisionEmails =
          await this.divisionRepository.getAllSubdivisionEmailsByLobCode(
            candidate.subdivisionCode,
          );
        const sdEmails = [
          subdivisionEmails?.hrbpEmail,
          subdivisionEmails?.hrbpHeadEmail,
          subdivisionEmails?.divisionErEmail,
          subdivisionEmails?.divisionHeadEmail,
        ].filter((e): e is string => !!e);
        emailRecipients.push(...sdEmails);
      }

      if (emailRecipients.length > 0) {
        await emailQueueService.queueHealthCheckAssessmentUpdate({
          email: emailRecipients,
          employeeName: candidate.fullName,
        });
      }
    }

    if (isDivEr) {
      await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
        title: "Arrival Details Pending Approval",
        message: `Arrival details updated for candidate ${candidate.fullName}. Pending your approval.`,
        candidateId: candidateId,
        event: "ARRIVAL_DETAILS_APPROVAL_REQUIRED",
        redirectUrl: `/division-head/le-arrival-hcu`,
      });
    } else if (data.arrivalDateTime) {
      await triggerLetterUpdate(new Date(data.arrivalDateTime), "CANDIDATE");
    }

    return {
      candidate: updatedCandidate,
      visaImmigration: updatedVisaImmigration,
    };
  }

  async approveArrivalDetails(
    id: string,
    scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
    user?: any,
  ) {
    const actor = {
      id: user?.id || "",
      name: user?.name || "Division Head",
      role: user?.role || "DIVISION_HEAD",
    };

    let arrivalDate: Date | null = null;
    let personName = "";

    if (scope === "EMPLOYEE") {
      const emp = await this.employeeRepository.findById(id);
      if (!emp) throw new ErrorHandler("Employee not found", 404);
      personName = (emp as any).fullName || (emp as any).name || "Employee";
      arrivalDate = emp.arrivalDateTime ? new Date(emp.arrivalDateTime) : null;
      await this.employeeRepository.update(id, {
        flightApprovalStatus: "APPROVED",
        flightRejectionReason: null,
      } as any);
      await prisma.employeeVisaImmigration.updateMany({
        where: { employeeId: id },
        data: { flightApprovalStatus: "APPROVED", flightRejectionReason: null } as any,
      });
    } else if (scope === "DEPENDANT") {
      const vi = await prisma.employeeVisaImmigration.findUnique({
        where: { id },
        include: { employee: true },
      });
      if (!vi) throw new ErrorHandler("Dependant not found", 404);
      personName = `${(vi as any).firstName || ""} ${(vi as any).lastName || ""}`.trim() || "Dependant";
      arrivalDate = vi.arrivalDateTime ? new Date(vi.arrivalDateTime) : null;
      await prisma.employeeVisaImmigration.update({
        where: { id },
        data: { flightApprovalStatus: "APPROVED", flightRejectionReason: null } as any,
      });
    } else {
      const cand = await this.candidateRepository.findById(id);
      if (!cand) throw new ErrorHandler("Candidate not found", 404);
      personName = cand.fullName;
      arrivalDate = cand.arrivalDateTime ? new Date(cand.arrivalDateTime) : null;
      await this.candidateRepository.update(id, {
        flightApprovalStatus: "APPROVED",
        flightRejectionReason: null,
      } as any);
      await this.candidateRepository.updateManyVisaImmigrationByCandidateId(id, {
        flightApprovalStatus: "APPROVED",
        flightRejectionReason: null,
      } as any);
    }

    if (arrivalDate) {
      try {
        await arrivalLetterService.handleArrivalDetailsChanged(arrivalDate, actor, { scope, id });
      } catch (err) {
        console.warn("[approveArrivalDetails] Auto-trigger letter error:", err);
      }
    }

    await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
      title: "Arrival Details Approved by Division Head",
      message: `Arrival details for ${personName} have been approved by Division Head (${actor.name}).`,
      candidateId: id,
      event: "ARRIVAL_DETAILS_APPROVED",
      redirectUrl: `/visa/team/arrival-letters`,
    });

    return { success: true, message: "Arrival details approved successfully" };
  }

  async rejectArrivalDetails(
    id: string,
    reason: string,
    scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
    user?: any,
  ) {
    if (!reason || !reason.trim()) {
      throw new ErrorHandler("Rejection reason is required", 400);
    }
    const actorName = user?.name || "Division Head";
    let personName = "";

    if (scope === "EMPLOYEE") {
      const emp = await this.employeeRepository.findById(id);
      if (!emp) throw new ErrorHandler("Employee not found", 404);
      personName = (emp as any).fullName || (emp as any).name || "Employee";
      await this.employeeRepository.update(id, {
        flightApprovalStatus: "REJECTED",
        flightRejectionReason: reason.trim(),
      } as any);
      await prisma.employeeVisaImmigration.updateMany({
        where: { employeeId: id },
        data: { flightApprovalStatus: "REJECTED", flightRejectionReason: reason.trim() } as any,
      });
    } else if (scope === "DEPENDANT") {
      const vi = await prisma.employeeVisaImmigration.findUnique({
        where: { id },
        include: { employee: true },
      });
      if (!vi) throw new ErrorHandler("Dependant not found", 404);
      personName = `${(vi as any).firstName || ""} ${(vi as any).lastName || ""}`.trim() || "Dependant";
      await prisma.employeeVisaImmigration.update({
        where: { id },
        data: { flightApprovalStatus: "REJECTED", flightRejectionReason: reason.trim() } as any,
      });
    } else {
      const cand = await this.candidateRepository.findById(id);
      if (!cand) throw new ErrorHandler("Candidate not found", 404);
      personName = cand.fullName;
      await this.candidateRepository.update(id, {
        flightApprovalStatus: "REJECTED",
        flightRejectionReason: reason.trim(),
      } as any);
      await this.candidateRepository.updateManyVisaImmigrationByCandidateId(id, {
        flightApprovalStatus: "REJECTED",
        flightRejectionReason: reason.trim(),
      } as any);
    }

    // Rejected details are no longer valid: take the person off any upcoming letter that still lists them.
    try {
      await arrivalLetterService.removePersonFromUpcomingLetters(
        { scope, id },
        { id: user?.id || "", name: actorName, role: user?.role || "DIVISION_HEAD" },
      );
    } catch (err) {
      console.warn("[rejectArrivalDetails] Arrival letter cleanup error:", err);
    }

    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "Arrival Details Rejected",
      message: `Arrival details for ${personName} were rejected by ${actorName}. Reason: ${reason.trim()}`,
      candidateId: id,
      event: "ARRIVAL_DETAILS_REJECTED",
      redirectUrl: `/division-er/le-arrival-hcu`,
    });

    return { success: true, message: "Arrival details rejected" };
  }

  async markPersonNotArrived(
    id: string,
    data: {
      revisedArrivalDateTime: string;
      revisedHealthCheckAppointment?: string;
      revisedHealthCheckAppointmentTime?: string;
      flightNumber?: string;
      arrivalTime?: string;
      departureDateTime?: string;
      departureLocation?: string;
      arrivalLocation?: string;
      scope?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    },
    user?: any,
  ) {
    if (!id) throw new ErrorHandler("ID is required", 400);
    if (!data.revisedArrivalDateTime) {
      throw new ErrorHandler("Revised arrival date is required", 400);
    }

    const scope = data.scope || "CANDIDATE";
    const revisedDate = new Date(data.revisedArrivalDateTime);
    const toDayUtc = (d: Date | string) => {
      const dt = new Date(d);
      return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
    };

    let leIssuedDate: Date | null = null;
    let personName = "";

    if (scope === "CANDIDATE") {
      const cand = await this.candidateRepository.findById(id);
      if (!cand) throw new ErrorHandler("Candidate not found", 404);
      personName = cand.fullName;
      const selfVi = cand.visaImmigration?.find(
        (v) => v.relationWithCandidate === "SELF" || v.relationWithCandidate == null,
      ) ?? cand.visaImmigration?.[0];
      leIssuedDate = selfVi?.landingEndorsementReissuedDate || selfVi?.landingEndorsementIssuedDate || null;

      // Check LE Expiry
      if (leIssuedDate) {
        const leExpiry = new Date(new Date(leIssuedDate).getTime() + 30 * 24 * 60 * 60 * 1000);
        if (toDayUtc(revisedDate) > toDayUtc(leExpiry)) {
          // EXCEEDS LE VALIDITY -> Initiate LE Reapplication workflow!
          await this.markCandidateLeReapply(id);

          await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
            title: "LE Reapplication Initiated (Arrival Exceeded Validity)",
            message: `Revised arrival date for ${personName} exceeds LE validity. Automatic LE reapplication triggered.`,
            candidateId: id,
            event: "LE_REAPPLY_TRIGGERED",
            redirectUrl: `/visa/team-head/le-batch`,
          });
          await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
            title: "LE Reapplication Initiated",
            message: `Revised arrival date for ${personName} exceeds LE validity. Automatic LE reapplication triggered.`,
            candidateId: id,
            event: "LE_REAPPLY_TRIGGERED",
            redirectUrl: `/division-er/le-reapply`,
          });

          return {
            leReapplyTriggered: true,
            message: `Revised arrival date exceeds LE validity period (${leExpiry.toISOString().split("T")[0]}). Automatic LE reapplication has been initiated.`,
          };
        }
      }

      // Within validity: update arrival and health check details, set status PENDING_APPROVAL for Division Head
      await this.updateFlightAndHealthCheck(
        id,
        {
          arrivalDateTime: new Date(data.revisedArrivalDateTime),
          arrivalTime: data.arrivalTime,
          flightNumber: data.flightNumber,
          departureDateTime: data.departureDateTime ? new Date(data.departureDateTime) : undefined,
          departureLocation: data.departureLocation,
          arrivalLocation: data.arrivalLocation,
          healthCheckAppointment: data.revisedHealthCheckAppointment ? new Date(data.revisedHealthCheckAppointment) : undefined,
          healthCheckAppointmentTime: data.revisedHealthCheckAppointmentTime,
          scope: "CANDIDATE",
        },
        user,
      );

      // Set arrivalStatus to ARRIVAL_NOT_CONFIRMED
      await this.candidateRepository.update(id, {
        arrivalStatus: "ARRIVAL_NOT_CONFIRMED",
        flightApprovalStatus: "PENDING_APPROVAL",
      } as any);

      return {
        leReapplyTriggered: false,
        success: true,
        message: "Revised arrival details saved and routed to Division Head for approval.",
      };
    } else if (scope === "EMPLOYEE") {
      const emp = await this.employeeRepository.findById(id);
      if (!emp) throw new ErrorHandler("Employee not found", 404);
      personName = (emp as any).fullName || (emp as any).name || "Employee";
      const empVi = await prisma.employeeVisaImmigration.findFirst({
        where: { employeeId: id, relationWithCandidate: "SELF" },
      });
      leIssuedDate = empVi?.landingEndorsementReissuedDate || empVi?.landingEndorsementIssuedDate || null;

      if (leIssuedDate) {
        const leExpiry = new Date(new Date(leIssuedDate).getTime() + 30 * 24 * 60 * 60 * 1000);
        if (toDayUtc(revisedDate) > toDayUtc(leExpiry)) {
          return {
            leReapplyTriggered: true,
            message: `Revised arrival date exceeds LE validity period (${leExpiry.toISOString().split("T")[0]}). Please initiate LE reapplication for employee.`,
          };
        }
      }

      await this.updateFlightAndHealthCheck(
        id,
        {
          arrivalDateTime: new Date(data.revisedArrivalDateTime),
          arrivalTime: data.arrivalTime,
          flightNumber: data.flightNumber,
          departureDateTime: data.departureDateTime ? new Date(data.departureDateTime) : undefined,
          departureLocation: data.departureLocation,
          arrivalLocation: data.arrivalLocation,
          healthCheckAppointment: data.revisedHealthCheckAppointment ? new Date(data.revisedHealthCheckAppointment) : undefined,
          healthCheckAppointmentTime: data.revisedHealthCheckAppointmentTime,
          scope: "EMPLOYEE",
        },
        user,
      );

      await this.employeeRepository.update(id, {
        arrivalStatus: "ARRIVAL_NOT_CONFIRMED",
        flightApprovalStatus: "PENDING_APPROVAL",
      } as any);

      return {
        leReapplyTriggered: false,
        success: true,
        message: "Revised arrival details saved and routed to Division Head for approval.",
      };
    } else {
      // DEPENDANT
      await this.updateFlightAndHealthCheck(
        id,
        {
          arrivalDateTime: new Date(data.revisedArrivalDateTime),
          arrivalTime: data.arrivalTime,
          flightNumber: data.flightNumber,
          healthCheckAppointment: data.revisedHealthCheckAppointment ? new Date(data.revisedHealthCheckAppointment) : undefined,
          healthCheckAppointmentTime: data.revisedHealthCheckAppointmentTime,
          scope: "DEPENDANT",
        },
        user,
      );

      await prisma.employeeVisaImmigration.update({
        where: { id },
        data: {
          arrivalStatus: "ARRIVAL_NOT_CONFIRMED",
          flightApprovalStatus: "PENDING_APPROVAL",
        } as any,
      });

      return {
        leReapplyTriggered: false,
        success: true,
        message: "Revised arrival details saved and routed to Division Head for approval.",
      };
    }
  }

  async resetHcuAppointmentConfirm(candidateId: string, batchType?: string) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (batchType === "EMPLOYEE") {
      const employee = await this.employeeRepository.findById(candidateId);
      if (!employee) throw new ErrorHandler("Employee not found", 404);

      await this.employeeRepository.update(candidateId, {
        hcuAppointmentConfirm: false,
        hcuSlotNotAvailable: true,
      } as any);

      // Fetch all visa immigrations to process individually
      await prisma.employeeVisaImmigration.findMany({
        where: { employeeId: candidateId },
      });

      await prisma.employeeVisaImmigration.updateMany({
        where: { employeeId: candidateId },
        data: {
          healthCheckAppointment: null,
          healthCheckAppointmentTime: null,
          hcuBookedAppointmentTime: null,
          hcuAppointmentConfirm: false,
        },
      });

      return this.employeeRepository.findById(candidateId);
    }

    if (batchType === "DEPENDANT") {
      const visaImmigration = await prisma.employeeVisaImmigration.findUnique({
        where: { id: candidateId },
      });
      if (!visaImmigration) throw new ErrorHandler("Dependant not found", 404);

      return prisma.employeeVisaImmigration.update({
        where: { id: candidateId },
        data: {
          hcuAppointmentConfirm: false,
          hcuSlotNotAvailable: true,
          healthCheckAppointment: null,
          healthCheckAppointmentTime: null,
          hcuBookedAppointmentTime: null,
        },
      });
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    // A stale page can still show "Slot N/A" after the slot was confirmed. Resetting then
    // would let the candidate be confirmed again into a second batch, so refuse it.
    const existingBatchItem = await this.hcuWorkOrderRepository.findCandidateBatchItem(candidateId);
    if (existingBatchItem) {
      throw candidateAlreadyInHcuBatchError(existingBatchItem.batch.batchNo);
    }

    await this.candidateRepository.update(candidateId, {
      hcuAppointmentConfirm: false,
      hcuSlotNotAvailable: true,
    });

    // Clear health check so candidate drops out of HCU list until Division ER updates time
    await this.candidateRepository.updateManyVisaImmigrationByCandidateId(
      candidateId,
      {
        healthCheckAppointment: null,
        healthCheckAppointmentTime: null,
        hcuBookedAppointmentTime: null,
      },
    );

    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "HCU Appointment Reset",
      message: `${candidate.fullName}'s HCU appointment confirmation has been reset because the slot is not available. Please update a new health check appointment time.`,
      candidateId: candidateId,
      event: "UPDATE_HCU_APPOINTMENT",
      redirectUrl: `/division-er/le-arrival-hcu`,
    });

    return this.candidateRepository.findById(candidateId);
  }

  async getCandidatesForHcuAppointment(
    hcuAppointmentConfirm: boolean,
    divisionCode?: string,
    subdivisionCode?: string,
  ) {
    return this.candidateRepository.getCandidatesForHcuAppointment(
      hcuAppointmentConfirm,
      divisionCode,
      subdivisionCode,
    );
  }

  /**
   * LE completed candidates with arrival + health data, ready for Visa Team Head to book HCU.
   */
  async getLeCompletedCandidatesForHcuBooking() {
    return this.candidateRepository.getLeCompletedCandidatesForHcuBooking();
  }

  /**
   * Paginated candidates where Div ER filled arrival + health check schedule.
   * Used by Visa Team / Visa Team Head for HCU booking confirmation.
   */
  async getCandidatesForHcuSlotConfirmPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    statusFilter?: "pending" | "confirmed" | "all";
  }) {
    return this.candidateRepository.getCandidatesForHcuSlotConfirmPaginated(params);
  }

  async getEmployeesForHcuSlotConfirmPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    statusFilter?: "pending" | "confirmed" | "all";
  }) {
    return this.candidateRepository.getEmployeesForHcuSlotConfirmPaginated(params);
  }

  async getDependantsForHcuSlotConfirmPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    statusFilter?: "pending" | "confirmed" | "all";
  }) {
    return this.candidateRepository.getDependantsForHcuSlotConfirmPaginated(params);
  }

  /**
   * Candidates with HCU booking confirmed, ready for Visa Team to update HCU status (passed report + receipt).
   */
  async getHcuStatusUpdateCandidates() {
    return this.candidateRepository.getHcuStatusUpdateCandidates();
  }

  async getSubDivisionByLobCode(lobCode: string) {
    if (!lobCode || lobCode.trim() === "") {
      throw new ErrorHandler("LOB code is required", 400);
    }

    const subDivision =
      await this.divisionRepository.getSubDivisionByLobCode(lobCode);

    if (!subDivision) {
      throw new ErrorHandler(
        `Subdivision with LOB code '${lobCode}' not found`,
        HTTP_STATUS.NOT_FOUND,
      );
    }

    return subDivision;
  }

  async getMySubdivisionRange(userId: string) {
    const subDivision =
      await this.divisionRepository.getSubDivisionByDivisionErId(userId);

    if (!subDivision) {
      throw new ErrorHandler(
        "You are not assigned to any subdivision",
        HTTP_STATUS.NOT_FOUND,
      );
    }

    return {
      id: subDivision.id,
      lobCode: subDivision.lobCode,
      lobName: subDivision.lobName,
      employeeNoStart: subDivision.employeeNoStart,
      employeeNoEnd: subDivision.employeeNoEnd,
      hasRange:
        subDivision.employeeNoStart !== null &&
        subDivision.employeeNoEnd !== null,
    };
  }

  async getEmployeesByDepartmentForDivisionER(
    userId: string,
    departmentId: string,
  ) {
    if (!departmentId) {
      throw new ErrorHandler("Department ID is required", 400);
    }

    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    return this.employeeRepository.getEmployeesByDepartmentAndDivisionScope(
      departmentId,
      productCodes,
      lobCodes,
    );
  }

  async assignSupervisor(
    userId: string,
    data: {
      supervisorEmail: string;
      subordinateIds: string[];
      departmentId: string;
    },
  ) {
    const { supervisorEmail, subordinateIds, departmentId } = data;

    if (!supervisorEmail || !subordinateIds?.length) {
      throw new ErrorHandler(
        "Supervisor email and subordinate IDs are required",
        400,
      );
    }

    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const supervisor =
      await this.userRepository.findUserByEmail(supervisorEmail);

    if (!supervisor) {
      throw new ErrorHandler("Supervisor not found", 404);
    }

    // ✅ Mark employee as supervisor
    await prisma.employee.update({
      where: { email: supervisorEmail },
      data: { isSupervisor: true },
    });

    return this.userRepository.assignSupervisorToEmployees(
      supervisor.id,
      subordinateIds,
      departmentId,
      productCodes?.[0] || "",
      lobCodes?.[0] || "",
    );
  }

  async getSupervisorTree(userId: string, supervisorId: string) {
    if (!supervisorId) {
      throw new ErrorHandler("Supervisor ID is required", 400);
    }

    // Optional: validate division access
    const hasAccess = await this.divisionRepository.hasUserAccess(userId);

    if (!hasAccess) {
      throw new ErrorHandler("User not authorized for this division", 403);
    }

    // return this.userRepository.getSupervisorHierarchy(supervisorId);
    return 1;
  }

  /**
   * If this form is a rejoin awaiting the HRBP-virtual-step gate (either the
   * pre-existing short-tenure `isHrbpRequired` flag, or the `isRehireRestricted`
   * rehire-compliance flag) and the step that was just approved is
   * DIVISION_HEAD, routes to the HRBP of the previous subdivision instead of
   * the real next step. Shared by `approve()` (Division ER creates, Division
   * Head approves later) and `createCandidate()` (Division Head creates and
   * self-approves their own step in the same request) — without this, a
   * Division-Head-direct submission would skip the special approval chain
   * entirely, since it never calls `approve()`.
   *
   * Returns true if it handled the routing (caller should stop), false if the
   * caller should proceed with normal next-step resolution.
   */
  private async routeRejoinAfterDivisionHeadApproval(
    form: {
      id: string;
      previousSubdivisionCode?: string | null;
      isRejoin?: boolean;
      isHrbpRequired?: boolean;
      isRehireRestricted?: boolean;
      divisionHeadStepOrder?: number | null;
    },
    approvedStepOrder: number,
    approvedByRole: Role,
    approvedById: string,
    candidateId: string,
    candidateFullName: string,
    tx: Prisma.TransactionClient,
  ): Promise<boolean> {
    if (
      !form.isRejoin ||
      (!form.isHrbpRequired && !form.isRehireRestricted) ||
      approvedByRole !== Role.DIVISION_HEAD
    ) {
      return false;
    }

    // Snapshot the real DIVISION_HEAD stepOrder once — every later virtual
    // step (HRBP, Previous Division Head, the reopen chain) resumes off this
    // snapshot instead of re-deriving it via subtraction.
    if (form.divisionHeadStepOrder == null) {
      await this.workflowRepository.updateOnboardingForm(
        form.id,
        { divisionHeadStepOrder: approvedStepOrder },
        tx,
      );
    }

    const hrbpVirtualStep = approvedStepOrder + 500;

    await this.workflowRepository.createApprovalTransaction(
      {
        formId: form.id,
        stepOrder: hrbpVirtualStep,
        role: Role.HRBP,
        action: "PENDING",
        actedBy: approvedById,
      },
      tx,
    );

    await this.workflowRepository.updateFormStep(form.id, hrbpVirtualStep, tx);
    await this.workflowRepository.updateFormStatus(form.id, "IN_PROGRESS", tx);

    await this.appNotificationService.notifyHrbpOfPreviousSubdivision(
      candidateFullName,
      candidateId,
      form.previousSubdivisionCode ?? "",
    );

    await this.candidateRepository.approveDocuments(
      candidateId,
      [
        DOCUMENT_TYPES.POLICE_CLEARANCE,
        DOCUMENT_TYPES.PASSPORT,
        DOCUMENT_TYPES.PASSPORT_PAGES,
        DOCUMENT_TYPES.NIC,
        DOCUMENT_TYPES.CV,
        DOCUMENT_TYPES.BIO_DATA,
        DOCUMENT_TYPES.AFFIDAVIT,
        DOCUMENT_TYPES.MARRIAGE_CERTIFICATE,
        DOCUMENT_TYPES.BIRTH_CERTIFICATE,
      ],
      tx,
    );

    return true;
  }

  async approve(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    return this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );
      if (!form) throw new ErrorHandler("Form not found", 404);

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const currentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form.workflowId,
          tx,
        );

      if (currentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

      // ✅ Approve current step
      const updatedTransaction =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: currentWorkflowRole.stepOrder,
            role: approvedBy.role,
            action: "APPROVED",
            actedBy: approvedBy.id,
            comment,
          },
          tx,
        );

      // Rejoin: after Division Head approves, route to HRBP of previous subdivision
      // (either the pre-existing short-tenure gate, or the new rehire-compliance
      // restriction — both funnel through the same HRBP virtual step).
      const routedToHrbp = await this.routeRejoinAfterDivisionHeadApproval(
        form as any,
        currentWorkflowRole.stepOrder,
        approvedBy.role,
        approvedBy.id,
        candidateId,
        candidate.fullName,
        tx,
      );
      if (routedToHrbp) {
        return updatedTransaction;
      }

      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedTransaction.stepOrder,
        tx,
      );

      if (nextStep) {
        // Expat candidates missing their (or a dependent's) police clearance
        // skip Visa Reviewer/POEA Visa Processor and go to Visa Team Head
        // first, at the same step order, so Visa Team Head can resolve the
        // missing clearance before the review proceeds.
        let stepRole = nextStep.role as Role;
        let stepComment: string | undefined;
        if (
          candidate.isExpat &&
          (nextStep.role === Role.VISA_REVIEWER ||
            nextStep.role === Role.POEA_VISA_PROCESSOR)
        ) {
          const clearanceStatus =
            await new CandidateService().checkPoliceClearanceStatus(
              candidateId,
              tx,
            );
          if (!clearanceStatus.allCleared) {
            stepRole = Role.VISA_TEAM_HEAD;
            stepComment =
              "Document Signing";
          }
        }

        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: stepRole,
            action: "PENDING",
            actedBy: approvedBy.id,
            comment: stepComment,
          },
          tx,
        );

        await this.workflowRepository.updateFormStep(
          form.id,
          nextStep.stepOrder,
          tx,
        );

        await this.workflowRepository.updateFormStatus(
          form.id,
          "IN_PROGRESS",
          tx,
        );

        // 🔔 Notify next role
        await this.appNotificationService.notifyRole(stepRole, {
          title: "Candidate Awaiting Your Approval",
          message: `${candidate.fullName} is pending your approval after being approved by ${approvedBy.name}.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "NEXT_APPROVAL_STEP",
          divisionCode: candidate.divisionCode,
          redirectUrl:
            PENDING_REDIRECT_BY_ROLE[stepRole]?.(candidateId, candidate.fullName) ??
            `/visa/reviewer/pending/${candidateId}?name=${encodeURIComponent(slugify(candidate.fullName))}`,
        });
      }

      await this.candidateRepository.approveDocuments(
        candidateId,
        [
          DOCUMENT_TYPES.POLICE_CLEARANCE,
          DOCUMENT_TYPES.PASSPORT,
          DOCUMENT_TYPES.PASSPORT_PAGES,
          DOCUMENT_TYPES.NIC,
          DOCUMENT_TYPES.CV,
          DOCUMENT_TYPES.BIO_DATA,
          DOCUMENT_TYPES.AFFIDAVIT,
          DOCUMENT_TYPES.MARRIAGE_CERTIFICATE,
          DOCUMENT_TYPES.BIRTH_CERTIFICATE,
        ],
        tx,
      );

      // Send notification emails based on candidate type
      if (candidate.subdivisionCode) {
        const subdivisionEmails =
          await this.divisionRepository.getAllSubdivisionEmailsByLobCode(
            candidate.subdivisionCode,
          );

        const subdivisionRecipients = [
          subdivisionEmails?.hrbpEmail,
          subdivisionEmails?.hrbpHeadEmail,
          subdivisionEmails?.divisionErEmail,
          subdivisionEmails?.divisionHeadEmail,
        ].filter((email): email is string => !!email);

        if (candidate.isExpat) {
          if (subdivisionRecipients.length > 0) {
            await emailQueueService.queueEmployeeVisaSubmission({
              email: subdivisionRecipients,
              employeeName: candidate.fullName,
            });
          }
        } else {
          // LOCAL candidate: also include onboarding reviewer and approver emails
          const onboardingUsers = await prisma.user.findMany({
            where: {
              role: {
                in: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER],
              },
              isActive: true,
            },
            select: { email: true },
          });

          const onboardingEmails = onboardingUsers
            .map((u) => u.email)
            .filter((e): e is string => Boolean(e));

          const toEmails = [
            ...new Set([...subdivisionRecipients, ...onboardingEmails]),
          ];

          if (toEmails.length > 0) {
            await emailQueueService.queueEmployeeInfoPendingProcessing({
              email: toEmails,
              employeeName: candidate.fullName,
            });
          }
        }
      }

      return updatedTransaction;
    });
  }

  async reject(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);

    const getCurrentWorkflowRole =
      await this.workflowRepository.getWorkFlowStepByCurrentStep(
        currentStep?.currentStepOrder as number,
        form?.workflowId as string,
      );

    if (getCurrentWorkflowRole?.role !== rejectedBy.role) {
      throw candidateNotInReviewError(rejectedBy.role);
    }

    const activeChangeRequest = await prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
        status: EventStatus.PENDING,
      },
    });
    if (activeChangeRequest) {
      const changeRequestService = new OfferLetterChangeRequestService();
      return changeRequestService.rejectChangeRequest(
        candidateId,
        rejectedBy,
        comment,
      );
    }

    const updatedCandidate =
      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: getCurrentWorkflowRole.stepOrder,
        role: rejectedBy.role,
        action: "REJECTED",
        actedBy: rejectedBy.id,
        comment,
      });

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    await this.workflowRepository.updateFormStatus(
      updatedCandidate.formId,
      "REJECTED",
    );

    // Example: pretend DB update succeeded
    return updatedCandidate;
  }

  async requestCorrection(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);

    const getCurrentWorkflowRole =
      await this.workflowRepository.getWorkFlowStepByCurrentStep(
        currentStep?.currentStepOrder as number,
        form?.workflowId as string,
      );

    if (getCurrentWorkflowRole?.role !== rejectedBy.role) {
      throw candidateNotInReviewError(rejectedBy.role);
    }

    const activeChangeRequest = await prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
        status: EventStatus.PENDING,
      },
    });
    if (activeChangeRequest) {
      const changeRequestService = new OfferLetterChangeRequestService();
      return changeRequestService.rejectChangeRequest(
        candidateId,
        rejectedBy,
        comment,
      );
    }

    const updatedCandidate =
      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: getCurrentWorkflowRole.stepOrder,
        role: rejectedBy.role,
        action: "RETURNED",
        actedBy: rejectedBy.id,
        comment,
      });

    const getOnboardingForm =
      await this.workflowRepository.getOnboardingForm(candidateId);

    const getUser = await this.userRepository.findById(
      getOnboardingForm?.createdBy as string,
    );

    const getStep = await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: getOnboardingForm?.workflow.code as string,
      role: getUser?.role as string,
    });

    await this.workflowRepository.createApprovalTransaction({
      formId: candidateId,
      stepOrder: getStep.stepOrder,
      role: getStep.role,
      action: "PENDING",
      actedBy: rejectedBy.id,
      comment,
    });

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    await this.workflowRepository.updateFormStep(updatedCandidate.formId, 0);

    // 🔍 Get candidate details
    const candidate = await this.candidateRepository.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "Correction Request Received",
      message: `A correction has been requested for ${candidate.nameWithInitials}. Please review the comments and update the onboarding details.`,
      candidateId: candidateId,
      event: "CORRECTION_REQUESTED",
      redirectUrl: `/division-er/candidates/${candidateId}`,
      divisionCode: candidate.divisionCode,
    });
    return updatedCandidate;
  }

  async resolveCorrection(
    candidateId: string,
    resolvedBy: { id: string; role: Role },
  ) {
    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Form not found", 404);

    if (form.currentStepOrder !== 0) {
      return { alreadyAdvanced: true };
    }

    const returnedTx =
      await this.workflowRepository.getLastReturnedTransaction(candidateId);
    if (!returnedTx) {
      return { alreadyAdvanced: true };
    }

    const targetStepOrder = returnedTx.stepOrder;

    const targetStep =
      await this.workflowRepository.getWorkFlowStepByCurrentStep(
        targetStepOrder,
        form.workflowId,
      );

    if (!targetStep)
      throw new ErrorHandler("Target workflow step not found", 404);

    await prisma.$transaction(async (tx) => {
      const txClient = tx as unknown as Prisma.TransactionClient;

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidateId,
          stepOrder: 0,
          role: resolvedBy.role,
          action: "APPROVED",
          actedBy: resolvedBy.id,
          comment: "Correction resolved – documents updated",
        },
        txClient,
      );

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidateId,
          stepOrder: targetStepOrder,
          role: targetStep.role,
          action: "PENDING",
          actedBy: resolvedBy.id,
          comment: "Awaiting re-review after correction",
        },
        txClient,
      );

      await this.workflowRepository.updateFormStep(
        candidateId,
        targetStepOrder,
        txClient,
      );
    });

    return { resolved: true };
  }

  async getReview(
    candidateId: string,
    user: { id: string; role: Role; email: string },
  ) {
    const allowedDocTypes = user
      ? await resolveAllowedDocTypes(user.role, candidateId)
      : undefined;

    // Get candidate basic details with document filtering applied at query time
    const candidate = await this.candidateRepository.findById(
      candidateId,
      undefined,
      {
        allowedDocTypes,
      },
    );

    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    return candidate;
  }
  /** Get all supervisor-subordinate assignments for Division ER scope */
  async getAssignedSupervisors(userId: string) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    if (!productCodes?.length) {
      return [];
    }

    const mappings = await prisma.supervisorMapping.findMany({
      where: {
        divisionCode: { in: productCodes },
        ...(lobCodes?.length ? { subdivisionCode: { in: lobCodes } } : {}),
      },
      include: {
        supervisor: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        subordinate: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            email: true,
            isExpat: true,
            designation: {
              select: { id: true, title: true },
            },
            department: {
              select: { id: true, name: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return mappings;
  }

  /** Get all candidates in the user's division scope who have uploaded ENTRY_VISA_EMBASSY_STAMP. */
  async getCandidatesWithEntryVisaEmbassyStamp(userId: string) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const scopeAssigned = filteredProductCodes.length > 0;

    const candidates =
      await this.candidateRepository.getCandidatesWithEntryVisaEmbassyStampByScope(
        filteredProductCodes,
        filteredLobCodes,
      );

    // Build a map of visaImmigrationId → dependent info for easy lookup
    const result = candidates.map((c) => {
      const allDocs =
        (
          c as typeof c & {
            documents?: Array<{
              id: string;
              documentType: string;
              fileName: string;
              fileKey: string;
              isApproved: boolean;
              visaImmigrationId: string | null;
              uploadedAt: Date;
            }>;
          }
        ).documents ?? [];

      const visaList =
        (
          c as typeof c & {
            visaImmigration?: Array<{
              id: string;
              relationWithCandidate: string | null;
              passportFullName: string | null;
            }>;
          }
        ).visaImmigration ?? [];

      const viMap = new Map(visaList.map((vi) => [vi.id, vi]));

      const ownDoc = allDocs.find((d) => !d.visaImmigrationId) ?? null;
      const dependentDocs = allDocs
        .filter((d) => !!d.visaImmigrationId)
        .map((d) => ({
          ...d,
          dependent: viMap.get(d.visaImmigrationId!) ?? null,
        }));

      const {
        documents: _docs,
        visaImmigration: _vi,
        ...rest
      } = c as typeof c & {
        documents?: unknown;
        visaImmigration?: unknown;
      };

      return {
        ...rest,
        ownDoc,
        dependentDocs,
      };
    });

    return { candidates: result, scopeAssigned };
  }

  /** Approve ENTRY_VISA_EMBASSY_STAMP for a candidate (own + all dependents). */
  async approveEntryVisaEmbassyStamp(candidateId: string) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const updated =
      await this.candidateRepository.approveEntryVisaEmbassyStamp(candidateId);

    return { candidateId, updated: updated.count };
  }

  /** Mark a candidate for LE reapply: update all VI records, set leReapplyDate, add to LE batch. */
  async markCandidateLeReapply(
    candidateId: string,
    newCommencementDate?: string,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    // Capture the SELF VI's current landingEndorsementIssuedDate before it is cleared
    const selfVI =
      candidate.visaImmigration?.find(
        (v) =>
          v.relationWithCandidate === "SELF" ||
          v.relationWithCandidate === null,
      ) ?? candidate.visaImmigration?.[0];
    const prevLeIssueDate = selfVI?.landingEndorsementIssuedDate ?? null;

    // Update landingEndorsementType to REAPPLY and clear landingEndorsementIssuedDate
    // for SELF and all dependents in one query
    await this.candidateRepository.updateManyVisaImmigrationByCandidateId(
      candidateId,
      {
        landingEndorsementType: "REAPPLY",
        landingEndorsementIssuedDate: null,
      },
    );

    // Record reapply date on the candidate and optionally update commencement date
    await this.candidateRepository.update(candidateId, {
      leReapplyDate: new Date(),
      isLeVisaIssued: false,
      ...(newCommencementDate && {
        commencementDate: new Date(newCommencementDate),
      }),
    });

    // Add candidate to the open LE batch for their division.
    // Uses LeWorkOrderRepository directly to avoid circular dependency
    // (LeWorkOrderService → DivisionService).
    const division = await this.getDivisionByDivisionCode(
      candidate.divisionCode,
    );

    // Resolve subdivisionId from subdivisionCode (lobCode)
    let subdivisionId: string | undefined;
    if (candidate.subdivisionCode) {
      const sub = await this.divisionRepository.getSubDivisionByLobCode(
        candidate.subdivisionCode,
      );
      subdivisionId = sub?.id;
    }

    // Save reapply history record
    await this.leReapplyHistoryRepository.create({
      candidateName: candidate.fullName,
      email: candidate.email,
      entryType: candidate.entryType ?? undefined,
      prevLeIssueDate: prevLeIssueDate ?? undefined,
      reapplyDate: new Date(),
      divisionId: division.id,
      subdivisionId: subdivisionId ?? undefined,
    });
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let workOrder = await this.leWorkOrderRepository.findOpenWorkOrder(
      division.id,
      subdivisionId!,
    );
    if (!workOrder) {
      workOrder = await this.leWorkOrderRepository.createWorkOrder({
        divisionId: division.id,
        subDivisionId: subdivisionId!,
        date: today,
      });
    }

    const candidateScope =
      candidate.entryType === "POEA"
        ? CandidateScope.POEA_ONLY
        : CandidateScope.ALL_NON_POEA;

    // Serialize find-or-create-batch under a lock keyed to this division+subdivision+scope+day
    // so this path can't race with concurrent bulk approvals/reapply/restamping hitting the
    // same LE batch and each minting their own single-item batch.
    const lockKey = `le-batch:${division.id}:${subdivisionId}:${candidateScope}:${LeBatchType.CANDIDATE}:${LeBatchPurpose.ONBOARDING}:${today.toISOString().slice(0, 10)}`;
    const workOrderId = workOrder.id;
    const maxBatchSize = await this.configRepository.getBatchEntryLimit();

    await this.leWorkOrderRepository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.leWorkOrderRepository.findOpenBatchForSubDivision(
        division.id,
        candidateScope,
        LeBatchType.CANDIDATE,
        LeBatchPurpose.ONBOARDING,
        subdivisionId,
        tx,
        maxBatchSize,
      );
      if (!batch || batch._count.items >= maxBatchSize) {
        const lastBatch = await this.leWorkOrderRepository.getLastBatch(tx);
        const months = [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "May",
          "Jun",
          "Jul",
          "Aug",
          "Sep",
          "Oct",
          "Nov",
          "Dec",
        ];
        const seq = lastBatch ? parseInt(lastBatch.batchNo.split("/")[3]) + 1 : 1;
        const batchNo = `PCBPO/VP/${months[today.getMonth()]}/${String(seq).padStart(5, "0")}`;
        batch = {
          ...(await this.leWorkOrderRepository.createBatch(
            {
              divisionId: division.id,
              subDivisionId: subdivisionId,
              leWorkOrderId: workOrderId,
              batchNo,
              batchDate: today,
              createdBy: "system",
              batchType: LeBatchType.CANDIDATE,
              purpose: LeBatchPurpose.ONBOARDING,
              candidateScope,
            },
            tx,
          )),
          _count: { items: 0 },
        };
      }

      await this.leWorkOrderRepository.addCandidateToBatch(
        {
          batchId: batch.id,
          candidateId,
          amount: 56,
          glCode: "5250610027044",
        },
        tx,
      );
    });

    return { candidateId };
  }

  /** Candidates eligible for LE reapply scoped to the user's division/subdivision. */
  async getLeReapplyCandidates(
    userId: string,
    opts: { page: number; limit: number; search?: string },
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getErSubdivisionScope(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const { candidates, totalCount } =
      await this.candidateRepository.getLeReapplyCandidatesByScope(
        filteredProductCodes,
        filteredLobCodes,
        opts,
      );

    const totalPages = Math.ceil(totalCount / opts.limit) || 1;
    return {
      candidates,
      totalCount,
      totalPages,
      scopeAssigned: filteredProductCodes.length > 0,
    };
  }

  /** Get LE reapply history for the logged-in user's division/subdivision with pagination. */
  async getLeReapplyHistory(
    userId: string,
    opts: { page: number; limit: number },
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    if (filteredProductCodes.length === 0) {
      return { records: [], totalCount: 0, totalPages: 0 };
    }

    // Resolve division IDs from product codes
    const divisions = await Promise.all(
      filteredProductCodes.map((code) => this.getDivisionByDivisionCode(code)),
    );
    const divisionId = divisions[0].id;

    // Optionally scope to subdivision
    let subdivisionId: string | undefined;
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    if (filteredLobCodes.length === 1) {
      const sub = await this.divisionRepository.getSubDivisionByLobCode(
        filteredLobCodes[0],
      );
      subdivisionId = sub?.id;
    }

    const { records, totalCount } =
      await this.leReapplyHistoryRepository.findByDivision(divisionId, {
        subdivisionId,
        page: opts.page,
        limit: opts.limit,
      });

    return {
      records,
      totalCount,
      totalPages: Math.ceil(totalCount / opts.limit),
    };
  }

  /** Reject ENTRY_VISA_EMBASSY_STAMP for a candidate (own + all dependents). */
  async rejectEntryVisaEmbassyStamp(candidateId: string) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const updated =
      await this.candidateRepository.rejectEntryVisaEmbassyStamp(candidateId);

    return { candidateId, updated: updated.count };
  }
  async getPendingResignationCount(
    status: string,
    userId: string,
  ): Promise<number> {
    if (!status || typeof status !== "string") {
      throw new ErrorHandler("Invalid resignation status", 400);
    }

    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const where: Prisma.EmployeeResignationWhereInput = {
      status: status as ResignationStatus,
    };

    const employeeFilter: Prisma.EmployeeWhereInput = {};

    if (productCodes.length > 0) {
      employeeFilter.divisionCode = { in: productCodes };
    }

    if (lobCodes.length > 0) {
      employeeFilter.subdivisionCode = { in: lobCodes };
    }

    if (Object.keys(employeeFilter).length > 0) {
      where.employee = employeeFilter;
    }

    return prisma.employeeResignation.count({ where });
  }

  async getPendingDiscontinuationCount(userId: string): Promise<number> {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const where: any = {
      status: "PENDING_CHECKLIST",
      OR: [
        { isAssetsReturned: false },
        { isDivFormalitiesDone: false },
        { isExitInterviewDone: false },
      ],
    };

    if (productCodes.length > 0) {
      where.employee = {
        divisionCode: { in: productCodes },
      };
    }

    if (lobCodes.length > 0) {
      where.employee = {
        ...where.employee,
        subdivisionCode: { in: lobCodes },
      };
    }

    return prisma.employeeDiscontinuation.count({ where });
  }

  async getPendingBehavioralIssuesCount(userId: string): Promise<number> {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const where: any = {
      status: "PENDING_INITIAL_APPROVAL",
    };

    if (productCodes.length > 0) {
      where.employee = {
        divisionCode: { in: productCodes },
      };
    }

    if (lobCodes.length > 0) {
      where.employee = {
        ...where.employee,
        subdivisionCode: { in: lobCodes },
      };
    }

    return prisma.behavioralIssue.count({ where });
  }

  async getPendingUnauthorizedAbsenceCount(userId: string): Promise<number> {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const where: any = {
      status: { in: ["CONTACT_PENDING", "REJECTED_PENDING_ER_CLOSURE"] },
    };

    if (productCodes.length > 0) {
      where.employee = {
        divisionCode: { in: productCodes },
      };
    }

    if (lobCodes.length > 0) {
      where.employee = {
        ...where.employee,
        subdivisionCode: { in: lobCodes },
      };
    }

    return prisma.unauthorizedAbsenceCase.count({ where });
  }

  /* -------------------------------------------------------------------------- */
  /*                       PCEC COVER LETTER APPROVAL                           */
  /* -------------------------------------------------------------------------- */

  async getPcecApprovals(
    userId: string,
    status?: PcecApprovalStatus,
    page: number = 1,
    limit: number = 10,
    search?: string,
    role?: Role,
  ) {
    const isUnscoped =
      role === Role.VISA_TEAM_HEAD ||
      role === Role.VISA_TEAM ||
      role === Role.SUPER_ADMIN;

    if (isUnscoped) {
      const { data, total } = await this.pcecApprovalRepository.findByScope(
        [],
        [],
        status,
        page,
        limit,
        search,
        true,
      );
      return { data, total, scopeAssigned: true };
    }

    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const filteredProductCodes = productCodes.filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = lobCodes.filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const { data, total } = await this.pcecApprovalRepository.findByScope(
      filteredProductCodes,
      filteredLobCodes,
      status,
      page,
      limit,
      search,
    );

    return { data, total, scopeAssigned: filteredProductCodes.length > 0 };
  }

  /** Non-blocking sync to CALM / WordPress LMS after PCEC cover letter approval. */
  private async syncCandidateToCalm(candidate: any) {
    if (!candidate?.email) return;

    const logger = Logger.getInstance();
    try {
      logger.info("[WP PCEC approval sync] Processing candidate", { email: candidate.email });

      let companyName = "";
      if (candidate.divisionCode) {
        const division = await prisma.divisions.findUnique({
          where: { productCode: candidate.divisionCode },
        });
        companyName = division?.companyName ?? "";
      }

      const password = generatePassword();
      const username =
        candidate.email.split("@")[0].replace(/\+/g, "_") + randomInt(1000);
      const emergency = candidate.emergencyContacts?.[0];

      const result = await syncWordPressUser({
        ...candidate,
        email: candidate.email,
        first_name: candidate.calledName || candidate.fullName || "User",
        last_name: "",
        designation: candidate.designation?.title ?? "",
        company: companyName,
        emergency_email: emergency?.emergencyEmail || "",
        emergency_phone: emergency?.emergencyMobileNo || "",
        emergency_relation: emergency?.emergencyRelationship || "",
        username,
        password,
      });

      // Password is only applied when the WP user is created.
      if (result.isNewUser) {
        await emailQueueService.queueWordPressCredentials({
          email: candidate.email,
          username,
          password,
          loginUrl: `${ENV.WP_URL}/wp-login.php`,
        });
      }

      if (result.errors.length > 0) {
        logger.warn("[WP PCEC approval sync] Finished with problems", {
          email: candidate.email,
          errors: result.errors,
        });
      } else {
        logger.info("[WP PCEC approval sync] Successfully synced WP user", {
          email: candidate.email,
          isNewUser: result.isNewUser,
        });
      }
    } catch (err: any) {
      logger.error("[WP PCEC approval sync] Failed to sync user to WordPress:", {
        error: err?.response?.data || err?.message,
      });
    }
  }

  async approvePcecCoverLetter(candidateId: string, reviewedBy: string) {
    const record =
      await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record)
      throw new ErrorHandler(
        "No pending PCEC approval found for this candidate",
        404,
      );
    if (record.status !== PcecApprovalStatus.PENDING) {
      throw new ErrorHandler(
        `PCEC cover letter already ${record.status.toLowerCase()}`,
        400,
      );
    }

    await this.candidateRepository.approvePcecCoverLetterDocuments(candidateId);
    await this.pcecApprovalRepository.updateStatus(
      candidateId,
      PcecApprovalStatus.APPROVED,
      reviewedBy,
    );

    const candidate = await this.candidateRepository.findById(candidateId);

    void this.syncCandidateToCalm(candidate);

    await Promise.all([
      this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "WO Confirmation Approved — LE/EV Process",
        message: `The WO confirmation for ${candidate?.fullName ?? "a candidate"} has been approved and is ready for processing.`,
        candidateId,
        event: "PCEC_COVER_LETTER_APPROVED",
        redirectUrl: `/visa/team-head/pcec`,
      }),
      this.appNotificationService.notifyRole(Role.VISA_TEAM, {
        title: "WO Confirmation Approved — LE/EV Process",
        message: `The WO confirmation for ${candidate?.fullName ?? "a candidate"} has been approved and is ready for processing.`,
        candidateId,
        event: "PCEC_COVER_LETTER_APPROVED",
        redirectUrl: `/visa/team-head/pcec`,
      }),
    ]);

    return { candidateId, status: PcecApprovalStatus.APPROVED };
  }

  /**
   * Create a WorkOrderResubmission record when Hold or Reject is triggered.
   * - If initiated by DIVISION_ER -> status PENDING_DIV_HEAD (Div Head approves -> Visa Head approves).
   * - If initiated by DIVISION_HEAD -> status PENDING_VISA_HEAD (goes straight to Visa Head).
   */
  private async createWoResubmissionRecord(
    tx: Prisma.TransactionClient,
    params: {
      candidateId: string;
      triggerAction: "HOLD" | "REJECT";
      actor: { id: string; role: Role; name: string };
      notes?: string;
    },
  ) {
    const { candidateId, triggerAction, actor, notes } = params;
    const pcecRecord = await tx.pcecCoverLetterApproval.findUnique({
      where: { candidateId },
    });
    const uploadDate = pcecRecord?.uploadedAt
      ? new Date(pcecRecord.uploadedAt)
      : pcecRecord?.createdAt
        ? new Date(pcecRecord.createdAt)
        : new Date();
    const daysElapsed = Math.max(
      0,
      Math.floor((Date.now() - uploadDate.getTime()) / (1000 * 60 * 60 * 24)),
    );
    const isOver60Days = daysElapsed > 60;

    const pcecDoc = await tx.candidateDocument.findFirst({
      where: { candidateId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
      select: { fileKey: true },
    });

    const openBatchItem = await tx.dieRequestCandidate.findFirst({
      where: {
        candidateId,
        dieRequestBatch: { status: "OPEN" },
      },
      select: { dieRequestBatchId: true },
      orderBy: { createdAt: "desc" },
    });

    const isDivHead = actor.role === Role.DIVISION_HEAD;
    const now = new Date();

    return tx.workOrderResubmission.create({
      data: {
        candidateId,
        triggerAction,
        initiatedBy: actor.id,
        initiatedByName: actor.name,
        initiatedRole: actor.role,
        initiatedAt: now,
        divHeadApprovedBy: isDivHead ? actor.id : null,
        divHeadApprovedName: isDivHead ? actor.name : null,
        divHeadApprovedAt: isDivHead ? now : null,
        status: isDivHead
          ? WoResubmissionStatus.PENDING_VISA_HEAD
          : WoResubmissionStatus.PENDING_DIV_HEAD,
        isOver60Days,
        daysElapsed,
        notes: notes ?? null,
        oldCoverLetterKey: pcecDoc?.fileKey ?? null,
        sourceDieBatchId: openBatchItem?.dieRequestBatchId ?? null,
      },
    });
  }

  async rejectPcecCoverLetter(
    candidateId: string,
    reviewedBy: string | { id: string; role: Role; name: string },
    notes?: string,
  ) {
    const actor =
      typeof reviewedBy === "string"
        ? { id: reviewedBy, role: Role.DIVISION_ER, name: "Division" }
        : reviewedBy;

    const record =
      await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record)
      throw new ErrorHandler(
        "No pending PCEC approval found for this candidate",
        404,
      );
    if (record.status !== PcecApprovalStatus.PENDING) {
      throw new ErrorHandler(
        `PCEC cover letter already ${record.status.toLowerCase()}`,
        400,
      );
    }

    const resubmission = await this.executeInTransaction(async (tx) => {
      await this.pcecApprovalRepository.updateStatus(
        candidateId,
        PcecApprovalStatus.REJECTED,
        actor.id,
        notes,
        tx,
      );

      return this.createWoResubmissionRecord(tx, {
        candidateId,
        triggerAction: "REJECT",
        actor,
        notes,
      });
    });

    const candidate = await this.candidateRepository.findById(candidateId);
    const nextRole =
      actor.role === Role.DIVISION_HEAD ? Role.VISA_TEAM_HEAD : Role.DIVISION_HEAD;
    await this.appNotificationService.notifyRole(nextRole, {
      title: "WO Rejected — Resubmission Approval Required",
      message: `${actor.name} rejected WO for ${candidate?.fullName ?? candidateId}. Please review for Resubmission of Work Order.`,
      candidateId,
      candidateName: candidate?.fullName,
      approverName: actor.name,
      event: "WO_RESUBMISSION_REQUESTED",
      redirectUrl:
        nextRole === Role.VISA_TEAM_HEAD
          ? `/visa/team-head/wo-resubmissions`
          : `/division-head/pcec-approval`,
    });

    return { candidateId, status: PcecApprovalStatus.REJECTED, resubmissionId: resubmission.id };
  }

  async holdPcecCoverLetter(
    candidateId: string,
    actor?: { id: string; role: Role; name: string },
  ) {
    const record =
      await this.pcecApprovalRepository.findByCandidateId(candidateId);

    if (!record) {
      throw new ErrorHandler(
        "No pending PCEC approval found for this candidate",
        404,
      );
    }

    if (record.status !== PcecApprovalStatus.PENDING) {
      throw new ErrorHandler(
        `PCEC cover letter already ${record.status.toLowerCase()}`,
        400,
      );
    }

    const effectiveActor = actor ?? { id: "system", role: Role.DIVISION_ER, name: "Division" };

    const resubmission = await this.executeInTransaction(async (tx) => {
      await this.candidateRepository.markPcecCoverLetterAsHold(
        candidateId,
        tx,
      );

      return this.createWoResubmissionRecord(tx, {
        candidateId,
        triggerAction: "HOLD",
        actor: effectiveActor,
      });
    });

    const candidate = await this.candidateRepository.findById(candidateId);
    const nextRole =
      effectiveActor.role === Role.DIVISION_HEAD ? Role.VISA_TEAM_HEAD : Role.DIVISION_HEAD;
    await this.appNotificationService.notifyRole(nextRole, {
      title: "WO Placed on Hold — Resubmission Approval Required",
      message: `${effectiveActor.name} placed WO on Hold for ${candidate?.fullName ?? candidateId}. Please review for Resubmission of Work Order.`,
      candidateId,
      candidateName: candidate?.fullName,
      approverName: effectiveActor.name,
      event: "WO_RESUBMISSION_REQUESTED",
      redirectUrl:
        nextRole === Role.VISA_TEAM_HEAD
          ? `/visa/team-head/wo-resubmissions`
          : `/division-head/pcec-approval`,
    });

    return {
      candidateId,
      status: record.status, // remains PENDING
      resubmissionId: resubmission.id,
    };
  }


  async resumePcecCoverLetter(
    candidateId: string,
  ) {
    const record =
      await this.pcecApprovalRepository.findByCandidateId(candidateId);

    if (!record) {
      throw new ErrorHandler(
        "No PCEC approval found for this candidate",
        404,
      );
    }

    // Only lifts the hold; the candidate is not put back into any DIE batch
    await this.executeInTransaction(async (tx) => {
      await this.candidateRepository.resumePcecCoverLetter(
        candidateId,
        tx,
      );
    });

    return {
      candidateId,
      status: record.status, // remains unchanged
    };
  }

  async requestPcecResubmission(
    candidateId: string,
    requestedBy: { id: string; role: Role; name: string },
    reason: string,
  ) {
    if (!reason || !reason.trim()) {
      throw new ErrorHandler("Reason is mandatory for requesting resubmission", 400);
    }

    const record = await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record) {
      throw new ErrorHandler("No PCEC approval found for this candidate", 404);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const doc = await prisma.candidateDocument.findFirst({
      where: { candidateId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
    });
    const isHold = !!record.heldAt || (doc?.isHold ?? false);
    const isRejected = record.status === PcecApprovalStatus.REJECTED || (doc?.isRejected ?? false);

    if (!isHold && !isRejected) {
      throw new ErrorHandler(
        "Resubmission can only be requested for applications that are on Hold or Rejected",
        400,
      );
    }

    // 60-day rule: Resubmission requests can be initiated within 60 days from the date
    // of receiving the PCEC Cover Letter upload request.
    const uploadDate = record.uploadedAt ? new Date(record.uploadedAt) : new Date(record.createdAt);
    const daysElapsed = Math.floor((Date.now() - uploadDate.getTime()) / (1000 * 60 * 60 * 24));

    if (daysElapsed > 60) {
      throw new ErrorHandler(
        "Resubmission request exceeds 60 days limit from the PCEC Cover Letter upload date. This application must be treated as a reapplication under Scenario 03.",
        400,
      );
    }

    await this.pcecApprovalRepository.updateResubmission(candidateId, {
      resubmissionStatus: ResubmissionStatus.PENDING_DIV_HEAD,
      resubmissionReason: reason.trim(),
      resubmissionRequestedAt: new Date(),
    });

    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: "WO Resubmission Request",
      message: `${requestedBy.name} has requested WO resubmission for candidate ${candidate.fullName}. Reason: ${reason}. Please review for approval.`,
      candidateId,
      candidateName: candidate.fullName,
      approverName: requestedBy.name,
      event: "WO_RESUBMISSION_REQUESTED",
      redirectUrl: `/division-head/pcec-approval`,
    });

    return {
      candidateId,
      resubmissionStatus: ResubmissionStatus.PENDING_DIV_HEAD,
      message: "Resubmission request submitted successfully to Division Head",
    };
  }

  async reviewPcecResubmissionDivHead(
    candidateId: string,
    reviewedBy: { id: string; role: Role; name: string },
    action: "APPROVE" | "REJECT",
    notes?: string,
  ) {
    const record = await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record) throw new ErrorHandler("No PCEC approval found for this candidate", 404);

    if (record.resubmissionStatus !== ResubmissionStatus.PENDING_DIV_HEAD) {
      throw new ErrorHandler("This application is not pending Division Head resubmission approval", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);

    if (action === "REJECT") {
      await this.pcecApprovalRepository.updateResubmission(candidateId, {
        resubmissionStatus: ResubmissionStatus.REJECTED,
        resubmissionNotes: notes,
      });

      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: "WO Resubmission Rejected",
        message: `Division Head ${reviewedBy.name} rejected the resubmission request for ${candidate?.fullName ?? candidateId}.${notes ? ` Notes: ${notes}` : ""}`,
        candidateId,
        candidateName: candidate?.fullName,
        approverName: reviewedBy.name,
        event: "WO_RESUBMISSION_REJECTED",
        redirectUrl: `/division-er/pcec-approval`,
      });

      return { candidateId, resubmissionStatus: ResubmissionStatus.REJECTED };
    }

    // APPROVE -> route to Visa Team Head
    await this.pcecApprovalRepository.updateResubmission(candidateId, {
      resubmissionStatus: ResubmissionStatus.PENDING_VISA_HEAD,
      resubmissionNotes: notes,
    });

    await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
      title: "WO Resubmission — Division Head Approved",
      message: `Division Head ${reviewedBy.name} approved resubmission for candidate ${candidate?.fullName ?? candidateId}. Awaiting your approval.`,
      candidateId,
      candidateName: candidate?.fullName,
      approverName: reviewedBy.name,
      event: "WO_RESUBMISSION_DIV_HEAD_APPROVED",
      redirectUrl: `/visa/team-head/pcec`,
    });

    return { candidateId, resubmissionStatus: ResubmissionStatus.PENDING_VISA_HEAD };
  }

  async reviewPcecResubmissionVisaHead(
    candidateId: string,
    reviewedBy: { id: string; role: Role; name: string },
    action: "APPROVE" | "REJECT",
    notes?: string,
  ) {
    const record = await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record) throw new ErrorHandler("No PCEC approval found for this candidate", 404);

    if (record.resubmissionStatus !== ResubmissionStatus.PENDING_VISA_HEAD) {
      throw new ErrorHandler("This application is not pending Visa Team Head resubmission approval", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);

    if (action === "REJECT") {
      await this.pcecApprovalRepository.updateResubmission(candidateId, {
        resubmissionStatus: ResubmissionStatus.REJECTED,
        resubmissionNotes: notes,
      });

      await Promise.all([
        this.appNotificationService.notifyRole(Role.DIVISION_ER, {
          title: "WO Resubmission Rejected by Visa Team Head",
          message: `Visa Team Head ${reviewedBy.name} rejected the resubmission for ${candidate?.fullName ?? candidateId}.${notes ? ` Notes: ${notes}` : ""}`,
          candidateId,
          candidateName: candidate?.fullName,
          approverName: reviewedBy.name,
          event: "WO_RESUBMISSION_REJECTED",
          redirectUrl: `/division-er/pcec-approval`,
        }),
        this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
          title: "WO Resubmission Rejected by Visa Team Head",
          message: `Visa Team Head ${reviewedBy.name} rejected the resubmission for ${candidate?.fullName ?? candidateId}.${notes ? ` Notes: ${notes}` : ""}`,
          candidateId,
          candidateName: candidate?.fullName,
          approverName: reviewedBy.name,
          event: "WO_RESUBMISSION_REJECTED",
          redirectUrl: `/division-head/pcec-approval`,
        }),
      ]);

      return { candidateId, resubmissionStatus: ResubmissionStatus.REJECTED };
    }

    // APPROVE -> Reopen application for Division ER
    await this.pcecApprovalRepository.updateResubmission(candidateId, {
      resubmissionStatus: ResubmissionStatus.REOPENED,
      resubmissionNotes: notes,
    });

    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "WO Resubmission Approved — Application Reopened",
      message: `Visa Team Head ${reviewedBy.name} approved the resubmission for ${candidate?.fullName ?? candidateId}. The application has been reopened. Please update the required information and resubmit for Division Head approval.`,
      candidateId,
      candidateName: candidate?.fullName,
      approverName: reviewedBy.name,
      event: "WO_RESUBMISSION_REOPENED",
      redirectUrl: `/division-er/pcec-approval`,
    });

    return { candidateId, resubmissionStatus: ResubmissionStatus.REOPENED };
  }

  async resubmitPcecByDivisionEr(
    candidateId: string,
    submittedBy: { id: string; role: Role; name: string },
    payload: { commencementDate?: string; notes?: string },
  ) {
    const record = await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record) throw new ErrorHandler("No PCEC approval found for this candidate", 404);

    if (record.resubmissionStatus !== ResubmissionStatus.REOPENED) {
      throw new ErrorHandler("Application must be in REOPENED status to resubmit", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    if (payload.commencementDate) {
      await prisma.candidate.update({
        where: { id: candidateId },
        data: {
          commencementDate: new Date(payload.commencementDate),
        },
      });
    }

    await this.pcecApprovalRepository.updateResubmission(candidateId, {
      resubmissionStatus: ResubmissionStatus.PENDING_FINAL_DIV_HEAD,
      resubmissionNotes: payload.notes,
    });

    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: "WO Resubmission Updated — Final Approval Required",
      message: `Division ER ${submittedBy.name} has updated candidate ${candidate.fullName} and resubmitted for your final approval.`,
      candidateId,
      candidateName: candidate.fullName,
      approverName: submittedBy.name,
      event: "WO_RESUBMISSION_FINAL_PENDING",
      redirectUrl: `/division-head/pcec-approval`,
    });

    return { candidateId, resubmissionStatus: ResubmissionStatus.PENDING_FINAL_DIV_HEAD };
  }

  async finalApprovePcecResubmissionDivHead(
    candidateId: string,
    approvedBy: { id: string; role: Role; name: string },
    notes?: string,
  ) {
    const record = await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record) throw new ErrorHandler("No PCEC approval found for this candidate", 404);

    if (record.resubmissionStatus !== ResubmissionStatus.PENDING_FINAL_DIV_HEAD) {
      throw new ErrorHandler("Application is not pending final Division Head approval", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    await this.executeInTransaction(async (tx) => {
      // 1. Mark PCEC approval as approved and clear hold
      await tx.pcecCoverLetterApproval.update({
        where: { candidateId },
        data: {
          status: PcecApprovalStatus.APPROVED,
          resubmissionStatus: ResubmissionStatus.APPROVED,
          reviewedBy: approvedBy.id,
          reviewedAt: new Date(),
          heldAt: null,
          notes: notes ?? null,
        },
      });

      // 2. Clear hold and approve candidate documents
      await tx.candidateDocument.updateMany({
        where: { candidateId, documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
        data: {
          isHold: false,
          isApproved: true,
          isRejected: false,
        },
      });
    });

    // 3. Sync candidate to CALM / WordPress LMS (non-blocking)
    void this.syncCandidateToCalm(candidate);

    // 3. If candidate is in a DIE request batch that already had letters generated, regenerate the letter
    // keeping the reference number and updating the issue date.
    try {
      const dieCandidate = await prisma.dieRequestCandidate.findFirst({
        where: { candidateId },
        select: {
          dieRequestBatchId: true,
          dieRequestBatch: {
            select: { id: true, requestLetterKey: true, documentKeys: true },
          },
        },
      });
      if (
        dieCandidate?.dieRequestBatchId &&
        (dieCandidate.dieRequestBatch.requestLetterKey ||
          (dieCandidate.dieRequestBatch.documentKeys &&
            dieCandidate.dieRequestBatch.documentKeys.length > 0))
      ) {
        await this.dieRequestService.generateRequestLetterToDie(
          dieCandidate.dieRequestBatchId,
          true,
        );
      }
    } catch (err) {
      console.error("Failed to regenerate DIE request letter after resubmission approval:", err);
    }

    // 4. Notify Visa Team and Visa Team Head
    await Promise.all([
      this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "WO Confirmation Approved — LE/EV Process",
        message: `The WO confirmation for ${candidate.fullName} has received final approval and is ready for visa processing.`,
        candidateId,
        candidateName: candidate.fullName,
        approverName: approvedBy.name,
        event: "PCEC_COVER_LETTER_APPROVED",
        redirectUrl: `/visa/team-head/pcec`,
      }),
      this.appNotificationService.notifyRole(Role.VISA_TEAM, {
        title: "WO Confirmation Approved — LE/EV Process",
        message: `The WO confirmation for ${candidate.fullName} has received final approval and is ready for visa processing.`,
        candidateId,
        candidateName: candidate.fullName,
        approverName: approvedBy.name,
        event: "PCEC_COVER_LETTER_APPROVED",
        redirectUrl: `/visa/team-head/pcec`,
      }),
    ]);

    return {
      candidateId,
      status: PcecApprovalStatus.APPROVED,
      resubmissionStatus: ResubmissionStatus.APPROVED,
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                    WORK ORDER RESUBMISSION (NEW TABLE)                     */
  /* -------------------------------------------------------------------------- */

  async getWorkOrderResubmissions(userId: string, role: Role) {
    const isVisaOrAdmin =
      role === Role.VISA_TEAM_HEAD ||
      role === Role.VISA_TEAM ||
      role === Role.SUPER_ADMIN;

    let whereClause: Prisma.WorkOrderResubmissionWhereInput = {};
    if (!isVisaOrAdmin) {
      const { productCodes, lobCodes } =
        await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
          userId,
        );
      whereClause = {
        candidate: {
          divisionCode: { in: productCodes },
          ...(lobCodes.length > 0 ? { subdivisionCode: { in: lobCodes } } : {}),
        },
      };
    }

    const rows = await prisma.workOrderResubmission.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      include: {
        candidate: {
          select: {
            id: true,
            fullName: true,
            nicOrPassport: true,
            nationality: true,
            entryType: true,
            divisionCode: true,
            subdivisionCode: true,
            commencementDate: true,
            contractEndDate: true,
            designation: { select: { title: true } },
            pcecCoverLetterApproval: {
              select: { status: true, uploadedAt: true, heldAt: true },
            },
          },
        },
      },
    });

    return rows;
  }

  async reviewWorkOrderResubmission(
    resubmissionId: string,
    actor: { id: string; role: Role; name: string },
    action: "APPROVE" | "REJECT",
    notes?: string,
  ) {
    const record = await prisma.workOrderResubmission.findUnique({
      where: { id: resubmissionId },
      include: {
        candidate: {
          select: {
            id: true,
            fullName: true,
            divisionCode: true,
            subdivisionCode: true,
            entryType: true,
            commencementDate: true,
            contractEndDate: true,
          },
        },
      },
    });
    if (!record) throw new ErrorHandler("WorkOrderResubmission record not found", 404);

    if (record.status === WoResubmissionStatus.PENDING_DIV_HEAD) {
      if (actor.role !== Role.DIVISION_HEAD && actor.role !== Role.SUPER_ADMIN) {
        throw new ErrorHandler("Only Division Head can review this step", 403);
      }
      if (action === "REJECT") {
        const updated = await prisma.workOrderResubmission.update({
          where: { id: resubmissionId },
          data: {
            status: WoResubmissionStatus.REJECTED,
            divHeadApprovedBy: actor.id,
            divHeadApprovedName: actor.name,
            divHeadApprovedAt: new Date(),
            notes: notes ?? record.notes,
          },
        });
        return updated;
      }
      const updated = await prisma.workOrderResubmission.update({
        where: { id: resubmissionId },
        data: {
          status: WoResubmissionStatus.PENDING_VISA_HEAD,
          divHeadApprovedBy: actor.id,
          divHeadApprovedName: actor.name,
          divHeadApprovedAt: new Date(),
          notes: notes ?? record.notes,
        },
      });
      await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "WO Resubmission — Division Head Approved",
        message: `Division Head ${actor.name} approved resubmission for ${record.candidate.fullName}. Awaiting Visa Team Head approval.`,
        candidateId: record.candidateId,
        candidateName: record.candidate.fullName,
        approverName: actor.name,
        event: "WO_RESUBMISSION_DIV_HEAD_APPROVED",
        redirectUrl: `/visa/team-head/pcec`,
      });
      return updated;
    }

    if (record.status === WoResubmissionStatus.PENDING_VISA_HEAD) {
      if (actor.role !== Role.VISA_TEAM_HEAD && actor.role !== Role.SUPER_ADMIN) {
        throw new ErrorHandler("Only Visa Team Head can review this step", 403);
      }
      if (action === "REJECT") {
        return prisma.workOrderResubmission.update({
          where: { id: resubmissionId },
          data: {
            status: WoResubmissionStatus.REJECTED,
            visaHeadApprovedBy: actor.id,
            visaHeadApprovedName: actor.name,
            visaHeadApprovedAt: new Date(),
            notes: notes ?? record.notes,
          },
        });
      }
      const updated = await prisma.workOrderResubmission.update({
        where: { id: resubmissionId },
        data: {
          status: WoResubmissionStatus.READY_FOR_RESUBMISSION,
          visaHeadApprovedBy: actor.id,
          visaHeadApprovedName: actor.name,
          visaHeadApprovedAt: new Date(),
          notes: notes ?? record.notes,
        },
      });
      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: "WO Resubmission Ready",
        message: `Visa Team Head ${actor.name} approved ${record.candidate.fullName}. Candidate is now visible in Resubmission of Work Order.`,
        candidateId: record.candidateId,
        candidateName: record.candidate.fullName,
        approverName: actor.name,
        event: "WO_RESUBMISSION_REOPENED",
        redirectUrl: `/division-er/pcec-approval`,
      });
      return updated;
    }

    if (record.status === WoResubmissionStatus.RESUBMISSION_PENDING_DIV_HEAD) {
      if (actor.role !== Role.DIVISION_HEAD && actor.role !== Role.SUPER_ADMIN) {
        throw new ErrorHandler("Only Division Head can review this resubmission request", 403);
      }
      if (action === "REJECT") {
        return prisma.workOrderResubmission.update({
          where: { id: resubmissionId },
          data: {
            status: WoResubmissionStatus.REJECTED,
            divHeadApprovedBy: actor.id,
            divHeadApprovedName: actor.name,
            divHeadApprovedAt: new Date(),
            notes: notes ?? record.notes,
          },
        });
      }
      const nextDivApprovedStatus =
        record.isOver60Days && record.newCommencementDate
          ? WoResubmissionStatus.PENDING_VISA_HEAD_OVER_60
          : WoResubmissionStatus.RESUBMISSION_PENDING_VISA_HEAD;

      const updated = await prisma.workOrderResubmission.update({
        where: { id: resubmissionId },
        data: {
          status: nextDivApprovedStatus,
          divHeadApprovedBy: actor.id,
          divHeadApprovedName: actor.name,
          divHeadApprovedAt: new Date(),
          notes: notes ?? record.notes,
        },
      });
      await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "WO Resubmission — Division Head Approved",
        message: `Division Head ${actor.name} approved Stage 2 resubmission for ${record.candidate.fullName}. Awaiting Visa Team Head approval.`,
        candidateId: record.candidateId,
        candidateName: record.candidate.fullName,
        approverName: actor.name,
        event: "WO_RESUBMISSION_DIV_HEAD_APPROVED",
        redirectUrl: `/visa/team-head/wo-resubmissions`,
      });
      return updated;
    }

    if (record.status === WoResubmissionStatus.RESUBMISSION_PENDING_VISA_HEAD) {
      if (actor.role !== Role.VISA_TEAM_HEAD && actor.role !== Role.SUPER_ADMIN) {
        throw new ErrorHandler("Only Visa Team Head can review this resubmission request", 403);
      }
      if (action === "REJECT") {
        return prisma.workOrderResubmission.update({
          where: { id: resubmissionId },
          data: {
            status: WoResubmissionStatus.REJECTED,
            visaHeadApprovedBy: actor.id,
            visaHeadApprovedName: actor.name,
            visaHeadApprovedAt: new Date(),
            notes: notes ?? record.notes,
          },
        });
      }
      const updated = await prisma.workOrderResubmission.update({
        where: { id: resubmissionId },
        data: {
          status: WoResubmissionStatus.RESUBMISSION_APPROVED,
          visaHeadApprovedBy: actor.id,
          visaHeadApprovedName: actor.name,
          visaHeadApprovedAt: new Date(),
          notes: notes ?? record.notes,
        },
      });
      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: "WO Resubmission Approved — Action Required",
        message: `Visa Team Head ${actor.name} approved resubmission for ${record.candidate.fullName}. Please complete the 60-day resubmission action.`,
        candidateId: record.candidateId,
        candidateName: record.candidate.fullName,
        approverName: actor.name,
        event: "WO_RESUBMISSION_REOPENED",
        redirectUrl: `/division-er/pcec-approval`,
      });
      return updated;
    }

    if (record.status === WoResubmissionStatus.PENDING_VISA_HEAD_OVER_60) {
      if (actor.role !== Role.VISA_TEAM_HEAD && actor.role !== Role.SUPER_ADMIN) {
        throw new ErrorHandler("Only Visa Team Head can review this step", 403);
      }
      if (action === "REJECT") {
        return prisma.workOrderResubmission.update({
          where: { id: resubmissionId },
          data: {
            status: WoResubmissionStatus.REJECTED,
            visaHeadApprovedBy: actor.id,
            visaHeadApprovedName: actor.name,
            visaHeadApprovedAt: new Date(),
            notes: notes ?? record.notes,
          },
        });
      }

      if (!record.newCommencementDate) {
        throw new ErrorHandler("New commencement date is missing on this > 60 days resubmission", 400);
      }

      // 1. Recalculate contractEndDate (preserving visa/contract duration) & update candidate
      const cand = record.candidate;
      const newCommencement = new Date(record.newCommencementDate);
      const newContractEndDate =
        cand.commencementDate && cand.contractEndDate
          ? recalculateContractEndDate(
              cand.commencementDate,
              cand.contractEndDate,
              newCommencement,
            )
          : cand.contractEndDate ?? undefined;

      await prisma.$transaction(async (tx) => {
        await tx.candidate.update({
          where: { id: cand.id },
          data: {
            commencementDate: newCommencement,
            ...(newContractEndDate ? { contractEndDate: newContractEndDate } : {}),
            isPcecCleared: false,
            isLeVisaIssued: false,
            leReapplyDate: new Date(),
          },
        });
        await tx.candidateVisaImmigration.updateMany({
          where: { candidateId: cand.id },
          data: {
            landingEndorsementType: "REAPPLY",
            landingEndorsementIssuedDate: null,
          },
        });
      });

      // 2. Record Visa Head approval on WorkOrderResubmission; letters & Proceed to LE happen in the modal
      const updated = await prisma.workOrderResubmission.update({
        where: { id: resubmissionId },
        data: {
          visaHeadApprovedBy: actor.id,
          visaHeadApprovedName: actor.name,
          visaHeadApprovedAt: new Date(),
          notes: notes ?? record.notes,
        },
      });
      return {
        ...updated,
        updatedCommencementDate: newCommencement,
        updatedContractEndDate: newContractEndDate ?? cand.contractEndDate,
      };
    }

    throw new ErrorHandler(`Resubmission in status ${record.status} cannot be reviewed here`, 400);
  }

  async generateWoResubmissionOver60Letter(
    resubmissionId: string,
    type: "CONTRACT" | "RECOMMENDATION",
  ) {
    const record = await prisma.workOrderResubmission.findUnique({
      where: { id: resubmissionId },
      select: { id: true, candidateId: true, status: true },
    });
    if (!record) throw new ErrorHandler("WorkOrderResubmission record not found", 404);
    if (record.status !== WoResubmissionStatus.PENDING_VISA_HEAD_OVER_60) {
      throw new ErrorHandler("Resubmission is not in >60 days Visa Head approval stage", 400);
    }

    const { LeWorkOrderService } = await import("../../visa/services/leWorkorder.service");
    const leService = new LeWorkOrderService();
    if (type === "CONTRACT") {
      return leService.generateCandidateVisaProcessContract(record.candidateId);
    }
    return leService.generateCandidateRecommendationLetter(record.candidateId);
  }

  async proceedWoResubmissionOver60ToLe(
    resubmissionId: string,
    actor: { id: string; role: Role; name: string },
  ) {
    const record = await prisma.workOrderResubmission.findUnique({
      where: { id: resubmissionId },
      include: {
        candidate: {
          select: {
            id: true,
            fullName: true,
            divisionCode: true,
            subdivisionCode: true,
            entryType: true,
          },
        },
      },
    });
    if (!record) throw new ErrorHandler("WorkOrderResubmission record not found", 404);
    if (record.status !== WoResubmissionStatus.PENDING_VISA_HEAD_OVER_60) {
      throw new ErrorHandler("Resubmission is not ready to proceed to LE", 400);
    }

    const cand = record.candidate;
    const division = await this.getDivisionByDivisionCode(cand.divisionCode);
    let subdivisionId: string | undefined;
    if (cand.subdivisionCode) {
      const sub = await this.divisionRepository.getSubDivisionByLobCode(cand.subdivisionCode);
      subdivisionId = sub?.id;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let workOrder = await this.leWorkOrderRepository.findOpenWorkOrder(
      division.id,
      subdivisionId!,
    );
    if (!workOrder) {
      workOrder = await this.leWorkOrderRepository.createWorkOrder({
        divisionId: division.id,
        subDivisionId: subdivisionId!,
        date: today,
      });
    }
    const candidateScope =
      cand.entryType === "POEA"
        ? CandidateScope.POEA_ONLY
        : CandidateScope.ALL_NON_POEA;

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const newLeBatch = await prisma.$transaction(async (tx) => {
      const lastBatch = await this.leWorkOrderRepository.getLastBatch(tx);
      const seq = lastBatch ? parseInt(lastBatch.batchNo.split("/")[3]) + 1 : 1;
      const batchNo = `PCBPO/VP/${months[today.getMonth()]}/${String(seq).padStart(5, "0")}`;
      const createdBatch = await this.leWorkOrderRepository.createBatch(
        {
          divisionId: division.id,
          subDivisionId: subdivisionId,
          leWorkOrderId: workOrder!.id,
          batchNo,
          batchDate: today,
          createdBy: actor.id,
          batchType: LeBatchType.CANDIDATE,
          purpose: LeBatchPurpose.ONBOARDING,
          candidateScope,
        },
        tx,
      );
      await this.leWorkOrderRepository.addCandidateToBatch(
        {
          batchId: createdBatch.id,
          candidateId: cand.id,
          amount: 56,
          glCode: "5250610027044",
        },
        tx,
      );
      return createdBatch;
    });

    const updated = await prisma.workOrderResubmission.update({
      where: { id: resubmissionId },
      data: {
        status: WoResubmissionStatus.COMPLETED,
        leBatchId: newLeBatch.id,
      },
    });

    return {
      ...updated,
      leBatchNo: newLeBatch.batchNo,
    };
  }

  async initiateStage2WoResubmission(
    resubmissionId: string,
    reason: string,
    actor: { id: string; role: Role; name: string },
  ) {
    if (!reason || !reason.trim()) {
      throw new ErrorHandler("Reason is mandatory for resubmission", 400);
    }
    const record = await prisma.workOrderResubmission.findUnique({
      where: { id: resubmissionId },
      include: { candidate: { select: { id: true, fullName: true } } },
    });
    if (!record) throw new ErrorHandler("WorkOrderResubmission record not found", 404);
    if (record.status !== WoResubmissionStatus.READY_FOR_RESUBMISSION) {
      throw new ErrorHandler("Application must be in READY_FOR_RESUBMISSION status", 400);
    }

    const isDivHead = actor.role === Role.DIVISION_HEAD || actor.role === Role.SUPER_ADMIN;
    const nextStatus = isDivHead
      ? WoResubmissionStatus.RESUBMISSION_PENDING_VISA_HEAD
      : WoResubmissionStatus.RESUBMISSION_PENDING_DIV_HEAD;

    const updated = await prisma.workOrderResubmission.update({
      where: { id: resubmissionId },
      data: {
        reason: reason.trim(),
        status: nextStatus,
        ...(isDivHead
          ? {
              divHeadApprovedBy: actor.id,
              divHeadApprovedName: actor.name,
              divHeadApprovedAt: new Date(),
            }
          : {}),
      },
    });

    const targetRole = isDivHead ? Role.VISA_TEAM_HEAD : Role.DIVISION_HEAD;
    await this.appNotificationService.notifyRole(targetRole, {
      title: "WO Resubmission Requested",
      message: `${actor.name} initiated resubmission for ${record.candidate.fullName}. Reason: ${reason.trim()}`,
      candidateId: record.candidateId,
      candidateName: record.candidate.fullName,
      approverName: actor.name,
      event: "WO_RESUBMISSION_REQUESTED",
      redirectUrl:
        targetRole === Role.VISA_TEAM_HEAD
          ? `/visa/team-head/pcec`
          : `/division-head/pcec-approval`,
    });

    return updated;
  }

  async getMatchingOpenDieBatchesForResubmission(resubmissionId: string) {
    const record = await prisma.workOrderResubmission.findUnique({
      where: { id: resubmissionId },
      select: { id: true, candidateId: true, oldCoverLetterKey: true },
    });
    if (!record) throw new ErrorHandler("WorkOrderResubmission record not found", 404);

    const maxBatchSize = await this.configRepository.getBatchEntryLimit();
    const batches = await prisma.dieRequestBatch.findMany({
      where: { status: "OPEN", batchType: "CANDIDATE" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        pcecRefNo: true,
        batchType: true,
        coverLetterKey: true,
        createdAt: true,
        _count: { select: { candidates: true } },
      },
    });

    return batches.map((b) => ({
      id: b.id,
      pcecRefNo: b.pcecRefNo,
      batchType: b.batchType,
      coverLetterKey: b.coverLetterKey,
      entryCount: b._count.candidates,
      maxBatchSize,
      coverLetterMatches:
        !record.oldCoverLetterKey ||
        !b.coverLetterKey ||
        b.coverLetterKey === record.oldCoverLetterKey,
    }));
  }

  async submitWoResubmissionUnder60(
    resubmissionId: string,
    targetDieBatchId: string,
    actor: { id: string; role: Role; name: string },
  ) {
    const record = await prisma.workOrderResubmission.findUnique({
      where: { id: resubmissionId },
      include: { candidate: { select: { id: true, fullName: true } } },
    });
    if (!record) throw new ErrorHandler("WorkOrderResubmission record not found", 404);
    if (record.status !== WoResubmissionStatus.RESUBMISSION_APPROVED) {
      throw new ErrorHandler("Resubmission must be approved by Division Head and Visa Team Head before adding to DIE batch", 400);
    }
    if (record.isOver60Days) {
      throw new ErrorHandler("Resubmission exceeds 60 days — please submit a new commencement date", 400);
    }

    const targetBatch = await prisma.dieRequestBatch.findUnique({
      where: { id: targetDieBatchId },
      select: {
        id: true,
        status: true,
        batchType: true,
        pcecRefNo: true,
        coverLetterKey: true,
        requestLetterKey: true,
        documentKeys: true,
        _count: { select: { candidates: true } },
      },
    });
    if (!targetBatch) throw new ErrorHandler("Target DIE batch not found", 404);
    if (targetBatch.status !== "OPEN") throw new ErrorHandler("Target DIE batch is not open", 400);
    if (targetBatch.batchType !== "CANDIDATE") {
      throw new ErrorHandler("Target DIE batch must have batch type CANDIDATE", 400);
    }

    const maxBatchSize = await this.configRepository.getBatchEntryLimit();
    if (targetBatch._count.candidates >= maxBatchSize) {
      throw new ErrorHandler(`Target DIE batch has reached the maximum limit of ${maxBatchSize}`, 400);
    }

    if (
      record.oldCoverLetterKey &&
      targetBatch.coverLetterKey &&
      targetBatch.coverLetterKey !== record.oldCoverLetterKey
    ) {
      throw new ErrorHandler(
        "Blocked: Target DIE batch cover letter does not match the candidate's PCEC cover letter.",
        400,
      );
    }

    await prisma.$transaction(async (tx) => {
      if (record.sourceDieBatchId && record.sourceDieBatchId !== targetDieBatchId) {
        await tx.dieRequestCandidate.deleteMany({
          where: {
            dieRequestBatchId: record.sourceDieBatchId,
            candidateId: record.candidateId,
            dieRequestBatch: { status: "OPEN" },
          },
        });
      }

      const existingEntry = await tx.dieRequestCandidate.findFirst({
        where: { dieRequestBatchId: targetDieBatchId, candidateId: record.candidateId },
      });
      if (!existingEntry) {
        await tx.dieRequestCandidate.create({
          data: { dieRequestBatchId: targetDieBatchId, candidateId: record.candidateId },
        });
      }

      await tx.pcecCoverLetterApproval.updateMany({
        where: { candidateId: record.candidateId },
        data: {
          status: PcecApprovalStatus.APPROVED,
          resubmissionStatus: ResubmissionStatus.APPROVED,
          reviewedBy: actor.id,
          reviewedAt: new Date(),
          heldAt: null,
        },
      });

      await tx.candidateDocument.updateMany({
        where: {
          candidateId: record.candidateId,
          documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
        },
        data: { isApproved: true, isHold: false, isRejected: false },
      });

      await tx.candidate.update({
        where: { id: record.candidateId },
        data: { isPcecCleared: true },
      });

      await tx.workOrderResubmission.update({
        where: { id: resubmissionId },
        data: {
          status: WoResubmissionStatus.COMPLETED,
          targetDieBatchId,
        },
      });
    });

    if (
      targetBatch.requestLetterKey ||
      (targetBatch.documentKeys && targetBatch.documentKeys.length > 0)
    ) {
      try {
        await this.dieRequestService.generateRequestLetterToDie(targetDieBatchId, true);
      } catch (err) {
        console.error("Failed to regenerate DIE request letter after <=60d resubmission:", err);
      }
    }

    await Promise.all([
      this.appNotificationService.notifyRole(Role.VISA_TEAM, {
        title: "WO Resubmission Added to DIE Batch",
        message: `${record.candidate.fullName} was resubmitted with old cover letter into DIE batch ${targetBatch.pcecRefNo}.`,
        candidateId: record.candidateId,
        candidateName: record.candidate.fullName,
        event: "PCEC_COVER_LETTER_APPROVED",
        redirectUrl: `/visa/team-head/die/view/${targetDieBatchId}`,
      }),
      this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "WO Resubmission Added to DIE Batch",
        message: `${record.candidate.fullName} was resubmitted with old cover letter into DIE batch ${targetBatch.pcecRefNo}.`,
        candidateId: record.candidateId,
        candidateName: record.candidate.fullName,
        event: "PCEC_COVER_LETTER_APPROVED",
        redirectUrl: `/visa/team-head/die/view/${targetDieBatchId}`,
      }),
    ]);

    return { resubmissionId, targetDieBatchId, status: WoResubmissionStatus.COMPLETED };
  }

  async submitWoResubmissionOver60(
    resubmissionId: string,
    newCommencementDate: string,
    notes: string | undefined,
    actor: { id: string; role: Role; name: string },
  ) {
    const record = await prisma.workOrderResubmission.findUnique({
      where: { id: resubmissionId },
      include: { candidate: { select: { id: true, fullName: true } } },
    });
    if (!record) throw new ErrorHandler("WorkOrderResubmission record not found", 404);
    if (
      record.status !== WoResubmissionStatus.READY_FOR_RESUBMISSION &&
      record.status !== WoResubmissionStatus.RESUBMISSION_APPROVED
    ) {
      throw new ErrorHandler("Application must be ready for resubmission before entering new commencement date", 400);
    }
    if (!record.isOver60Days) {
      throw new ErrorHandler("This resubmission is within 60 days — use Add to DIE Batch", 400);
    }
    if (!newCommencementDate || isNaN(Date.parse(newCommencementDate))) {
      throw new ErrorHandler("A valid new commencement date is required", 400);
    }

    const isDivHead = actor.role === Role.DIVISION_HEAD || actor.role === Role.SUPER_ADMIN;
    const nextStatus = isDivHead
      ? WoResubmissionStatus.PENDING_VISA_HEAD_OVER_60
      : WoResubmissionStatus.RESUBMISSION_PENDING_DIV_HEAD;

    const updated = await prisma.workOrderResubmission.update({
      where: { id: resubmissionId },
      data: {
        newCommencementDate: new Date(newCommencementDate),
        notes: notes ?? record.notes,
        status: nextStatus,
        ...(isDivHead
          ? {
              divHeadApprovedBy: actor.id,
              divHeadApprovedName: actor.name,
              divHeadApprovedAt: new Date(),
            }
          : {}),
      },
    });

    const targetRole = isDivHead ? Role.VISA_TEAM_HEAD : Role.DIVISION_HEAD;
    await this.appNotificationService.notifyRole(targetRole, {
      title: "WO Resubmission (> 60 Days) — Approval Required",
      message: `${actor.name} submitted new commencement date (${newCommencementDate.slice(0, 10)}) for ${record.candidate.fullName}. Awaiting ${isDivHead ? "Visa Team Head" : "Division Head"} approval.`,
      candidateId: record.candidateId,
      candidateName: record.candidate.fullName,
      approverName: actor.name,
      event: "WO_RESUBMISSION_OVER_60_PENDING",
      redirectUrl:
        targetRole === Role.VISA_TEAM_HEAD
          ? `/visa/team-head/wo-resubmissions`
          : `/division-head/pcec-approval`,
    });

    return updated;
  }



  async getRvPendingCount(userId: string) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const where: Prisma.CandidateWhereInput = {
      isDeleted: false,
      isRvIssued: true,
      documents: {
        some: {
          OR: [
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV },
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT },
          ],
          isApproved: false,
        },
      },
    };

    if (productCodes.length > 0) {
      where.divisionCode = { in: productCodes };
    }

    if (lobCodes.length > 0) {
      where.subdivisionCode = { in: (lobCodes as string[]).filter((c) => !!c) };
    }

    return prisma.candidate.count({ where });
  }

  async getTotalRvPendingCount(userId: string) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const [candidateCount, employeeCount] = await Promise.all([
      prisma.candidate.count({
        where: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          ...(lobCodes?.length
            ? {
              subdivisionCode: {
                in: (lobCodes as string[]).filter((c) => !!c),
              },
            }
            : {}),
          isRvIssued: true,
          documents: {
            some: {
              OR: [
                { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV },
                { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT },
              ],
              isApproved: false,
            },
          },
        },
      }),
      prisma.employee.count({
        where: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          ...(lobCodes?.length
            ? {
              subdivisionCode: {
                in: (lobCodes as string[]).filter((c) => !!c),
              },
            }
            : {}),
          isRvIssued: true,
          documents: {
            some: {
              OR: [
                { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV },
                { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT },
              ],
              isApproved: false,
            },
          },
        },
      }),
    ]);

    return candidateCount + employeeCount;
  }

  /* -------------------------------------------------------------------------- */
  /*              POLICE CLEARANCE UPLOAD / APPROVE / REJECT                    */
  /* -------------------------------------------------------------------------- */

  async getPoliceClearanceDocuments(userId: string, candidateId: string) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const scopeWhere: any =
      filteredLobCodes.length > 0
        ? { divisionCode: { in: filteredProductCodes }, subdivisionCode: { in: filteredLobCodes } }
        : { divisionCode: { in: filteredProductCodes } };

    const candidate = await prisma.candidate.findFirst({
      where: { id: candidateId, isDeleted: false, ...scopeWhere },
      select: {
        id: true,
        fullName: true,
        policeClearanceCertificate: true,
        documents: {
          where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE, visaImmigrationId: null },
          orderBy: { uploadedAt: "desc" },
          take: 1,
          select: { id: true, fileName: true, fileKey: true, isApproved: true, isRejected: true, notes: true, uploadedAt: true, approvedBy: true, approvedAt: true },
        },
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          select: {
            id: true,
            passportFullName: true,
            relationWithCandidate: true,
            documents: {
              where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
              orderBy: { uploadedAt: "desc" },
              take: 1,
              select: { id: true, fileName: true, fileKey: true, isApproved: true, isRejected: true, notes: true, uploadedAt: true, approvedBy: true, approvedAt: true },
            },
          },
        },
      },
    });

    if (!candidate) throw new ErrorHandler("Candidate not found in your division", 404);

    return {
      candidateId: candidate.id,
      fullName: candidate.fullName,
      self: { document: candidate.documents[0] ?? null },
      dependents: candidate.visaImmigration.map((vi) => ({
        visaImmigrationId: vi.id,
        name: vi.passportFullName,
        relation: vi.relationWithCandidate,
        document: vi.documents[0] ?? null,
      })),
    };
  }

  async uploadPoliceClearance(
    userId: string,
    candidateId: string,
    file: Express.Multer.File,
    visaImmigrationId?: string,
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const scopeWhere: any =
      filteredLobCodes.length > 0
        ? { divisionCode: { in: filteredProductCodes }, subdivisionCode: { in: filteredLobCodes } }
        : { divisionCode: { in: filteredProductCodes } };

    const candidate = await prisma.candidate.findFirst({
      where: { id: candidateId, isDeleted: false, ...scopeWhere },
      select: { id: true },
    });

    if (!candidate) {
      await fs.unlink(file.path).catch(() => { });
      throw new ErrorHandler("Candidate not found in your division", 404);
    }

    // Find the existing police clearance document (replace = new file, new S3 key, old file kept)
    const existingDoc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
        visaImmigrationId: visaImmigrationId ?? null,
      },
      orderBy: { uploadedAt: "desc" },
      select: { id: true, fileKey: true },
    });

    const fileBuffer = await fs.readFile(file.path);
    const extension = file.originalname.split(".").pop() ?? "pdf";

    // Always a new key: a replaced (e.g. newly attested) report must not overwrite the first one.
    const s3Key = visaImmigrationId
      ? this.s3Service.generateEntityKey("visa-immigration", visaImmigrationId, DOCUMENT_TYPES.POLICE_CLEARANCE, undefined, extension)
      : this.s3Service.generateEntityKey("candidates", candidateId, DOCUMENT_TYPES.POLICE_CLEARANCE, undefined, extension);

    try {
      await this.s3Service.uploadFile({
        key: s3Key,
        body: fileBuffer,
        contentType: file.mimetype,
        metadata: {
          originalName: file.originalname,
          documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
          uploadedBy: userId,
          candidateId,
          ...(visaImmigrationId ? { visaImmigrationId } : {}),
        },
      });
    } finally {
      await fs.unlink(file.path).catch(() => { });
    }

    // If replacing: update the existing record (reset approval, new file metadata)
    if (existingDoc) {
      const document = await prisma.candidateDocument.update({
        where: { id: existingDoc.id },
        data: {
          fileKey: s3Key,
          fileSize: file.size,
          mimeType: file.mimetype,
          isApproved: false,
          isRejected: false,
          approvedBy: null,
          approvedAt: null,
          notes: null,
          uploadedAt: new Date(),
        },
      });

      if (!visaImmigrationId) {
        await prisma.candidate.update({
          where: { id: candidateId },
          data: { policeClearanceCertificate: true },
        });
      }

      // Audit trail: the replaced file stays in S3 under its old key.
      Logger.getInstance().info("Police clearance replaced", {
        documentId: existingDoc.id,
        candidateId,
        visaImmigrationId: visaImmigrationId ?? null,
        previousFileKey: existingDoc.fileKey,
        newFileKey: s3Key,
        replacedBy: userId,
      });

      return { document };
    }

    const document = await this.candidateRepository.addCandidateDocument(
      candidateId,
      {
        documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
        fileName: DOCUMENT_TYPES.POLICE_CLEARANCE,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
      visaImmigrationId,
    );

    if (!visaImmigrationId) {
      await prisma.candidate.update({
        where: { id: candidateId },
        data: { policeClearanceCertificate: true },
      });
    }

    return { document };
  }

  /** The document must belong to a candidate in the caller's division, else 404. */
  private async assertPoliceDocScope(
    userId: string,
    doc: { candidateId: string | null; visaImmigrationId: string | null },
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const candidateId = await this.policeClearanceRepository.findCandidateIdInScope(
      doc,
      (productCodes ?? []).filter((c): c is string => typeof c === "string" && c.length > 0),
      (lobCodes ?? []).filter((c): c is string => typeof c === "string" && c.length > 0),
    );
    if (!candidateId) throw new ErrorHandler("Document not found in your division", 404);
  }

  async approvePoliceClearance(userId: string, documentId: string) {
    const doc = await prisma.candidateDocument.findUnique({ where: { id: documentId } });
    if (!doc) throw new ErrorHandler("Document not found", 404);
    if (doc.documentType !== DOCUMENT_TYPES.POLICE_CLEARANCE)
      throw new ErrorHandler("Document is not a police clearance", 400);
    await this.assertPoliceDocScope(userId, doc);

    const updated = await prisma.candidateDocument.update({
      where: { id: documentId },
      data: { isApproved: true, isRejected: false, approvedBy: userId, approvedAt: new Date(), notes: null },
    });

    if (!doc.visaImmigrationId && doc.candidateId) {
      await prisma.candidate.update({
        where: { id: doc.candidateId },
        data: { policeClearanceCertificate: true },
      });
    }

    return updated;
  }

  async rejectPoliceClearance(userId: string, documentId: string, notes?: string) {
    const doc = await prisma.candidateDocument.findUnique({
      where: { id: documentId },
      select: { id: true, documentType: true, candidateId: true, visaImmigrationId: true },
    });
    if (!doc) throw new ErrorHandler("Document not found", 404);
    if (doc.documentType !== DOCUMENT_TYPES.POLICE_CLEARANCE)
      throw new ErrorHandler("Document is not a police clearance", 400);
    await this.assertPoliceDocScope(userId, doc);

    const updated = await prisma.candidateDocument.update({
      where: { id: documentId },
      data: { isRejected: true, isApproved: false, notes: notes ?? null },
    });

    // Reset the candidate flag so they need to re-upload
    if (!doc.visaImmigrationId && doc.candidateId) {
      await prisma.candidate.update({
        where: { id: doc.candidateId },
        data: { policeClearanceCertificate: false },
      });
    }

    return updated;
  }

  /* -------------------------------------------------------------------------- */
  /*                    POLICE CLEARANCE CANDIDATES                             */
  /* -------------------------------------------------------------------------- */

  async getPoliceClearanceCandidates(
    userId: string,
    page: number = 1,
    limit: number = 10,
    search?: string,
    status: "missing" | "approved" = "missing",
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    if (!filteredProductCodes.length) {
      return { data: [], total: 0, scopeAssigned: false };
    }

    const scopeWhere: any = filteredLobCodes.length > 0
      ? { divisionCode: { in: filteredProductCodes }, subdivisionCode: { in: filteredLobCodes } }
      : { divisionCode: { in: filteredProductCodes } };

    // Note: `visaImmigration` includes a "SELF" row for the candidate's own visa record
    // (their own police clearance document is attached directly via visaImmigrationId: null,
    // not to that row) — dependent checks must exclude it or every candidate would spuriously
    // look like they have "a dependent missing clearance".
    const clearanceCondition: any =
      status === "approved"
        ? {
          // Candidate's own clearance is approved AND every dependent's clearance is approved too.
          AND: [
            {
              documents: {
                some: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE, isApproved: true, visaImmigrationId: null },
              },
            },
            {
              visaImmigration: {
                none: {
                  relationWithCandidate: { not: "SELF" },
                  documents: {
                    none: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE, isApproved: true },
                  },
                },
              },
            },
          ],
        }
        : {
          // Candidate is missing their own clearance OR has a dependent missing theirs.
          // We check actual document approval rather than the policeClearanceCertificate
          // flag, which is only updated on upload/reject (not on approve) and can be stale
          // in either direction. Covers: missing, pending review, and rejected cases.
          OR: [
            // Self: no approved police clearance document exists
            {
              documents: {
                none: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE, isApproved: true, visaImmigrationId: null },
              },
            },
            // Dependent: no approved police clearance document (catches missing/pending/rejected)
            {
              visaImmigration: {
                some: {
                  relationWithCandidate: { not: "SELF" },
                  documents: {
                    none: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE, isApproved: true },
                  },
                },
              },
            },
          ],
        };

    const andConditions: any[] = [
      scopeWhere,
      { isDeleted: false },
      // Police clearance is only required for expat candidates
      { isExpat: true },
      clearanceCondition,
    ];

    if (search?.trim()) {
      andConditions.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { contactNumber: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const where = { AND: andConditions };

    const [candidates, total] = await Promise.all([
      prisma.candidate.findMany({
        where,
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          hrNo: true,
          fullName: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: { select: { id: true, title: true } },
          divisionCode: true,
          subdivisionCode: true,
          isExpat: true,
          nicOrPassport: true,
          nationality: true,
          commencementDate: true,
          policeClearanceCertificate: true,
          createdAt: true,
          documents: {
            where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE, visaImmigrationId: null },
            orderBy: { uploadedAt: "desc" as const },
            take: 1,
            select: { id: true, isApproved: true, isRejected: true },
          },
          visaImmigration: {
            where: { relationWithCandidate: { not: "SELF" } },
            select: {
              id: true,
              passportFullName: true,
              relationWithCandidate: true,
              documents: {
                where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
                orderBy: { uploadedAt: "desc" as const },
                take: 1,
                select: { id: true, isApproved: true, isRejected: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.candidate.count({ where }),
    ]);

    // Annotate each candidate with clearance status for self and dependents
    const data = candidates.map((c) => {
      const selfDoc = c.documents[0] ?? null;
      // Derive status from the actual document, not the potentially-stale flag
      const mainClearanceStatus: "MISSING" | "REJECTED" | "PENDING" | "APPROVED" = !selfDoc
        ? "MISSING"
        : selfDoc.isRejected
          ? "REJECTED"
          : selfDoc.isApproved
            ? "APPROVED"
            : "PENDING";
      const mainMissingClearance = !selfDoc?.isApproved;

      const { documents: _selfDocs, ...rest } = c;

      const dependentsClearance = c.visaImmigration.map((vi) => {
        const doc = vi.documents[0] ?? null;
        const status: "MISSING" | "REJECTED" | "PENDING" | "APPROVED" = !doc
          ? "MISSING"
          : doc.isRejected
            ? "REJECTED"
            : doc.isApproved
              ? "APPROVED"
              : "PENDING";
        return {
          id: vi.id,
          name: vi.passportFullName,
          relation: vi.relationWithCandidate,
          status,
        };
      });

      return {
        ...rest,
        mainMissingClearance,
        mainClearanceStatus,
        dependentsMissingClearance: dependentsClearance.filter((d) => d.status !== "APPROVED"),
        dependentsClearance,
      };
    });

    return { data, total, scopeAssigned: true };
  }
}
