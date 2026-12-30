import { CandidateRepository } from "../repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import { CandidateCoolingPeriodRepository } from "../repositories/candidateCoolingPeriod.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { assertFileTypeForDocument, replacementFileKey } from "../../../utils/documentFileType.util";


import { MarkInductionCompleteInput } from "../validators/markInductionComplete.schema";
import { BulkInductionBookingInput } from "../validators/bulkInductionBooking.schema";
import { prisma } from "../../../lib/prisma";
import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { resolveAllowedDocTypes } from "../../../utils/documentAccess.utils";
import { filterTimelineForRole } from "../../../utils/rehireVisibility.utils";
import {
  REJOIN_HRBP_STEP_OFFSET,
  REHIRE_REOPEN_GM_HR_STEP_OFFSET,
} from "../../../constants/rehireCompliance.constants";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { HTTP_STATUS } from "../../../utils/errorCodes";
import { formatAddress } from "../../../utils/address.util";
import {
  ApprovalAction,
  CancelOrWithdrawRequestStatus,
  CancelOrWithdrawType,
  Candidate,
  CandidateType,
  CandidateEventType,
  EventStatus,
  OnboardingStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { S3Service } from "../../../services/s3.service";
import { PDFCompressionService } from "../../../services/pdfCompression.service";
import { ENV } from "../../../config/env";
import { readFile, unlink } from "fs/promises";
import { writeFileSync, existsSync, unlinkSync } from "fs";
import { Readable } from "stream";
import { randomUUID } from "crypto";
// import { CandidateCreationAuditService } from "../../audit/services/candidateCreationAudit.service";
// import { GenerateOfferLetterDto } from "../../visa-reports/dtos/offerLetter.dto";
import { DieRequestRepository } from "../../visa/repository/dieRequest.repository";
import { LeWorkOrderRepository } from "../../visa/repository/leWorkorder.repository";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";
import { HcuWorkOrderService } from "../../visa/services/hcuWorkorder.service";
import { RvWorkOrderService } from "../../visa/services/rvWorkorder.service";
import { PcecRepository } from "../../visa/repository/pcec.repository";
import { HcuWorkOrderRepository } from "../../visa/repository/hcuWorkorder.repository";
import { RvWorkOrderRepository } from "../../visa/repository/rvWorkorder.repository";
import { RvRequestRepository } from "../../visa/repository/rvRequest.repository";
import {
  DOCUMENT_TYPES,
  COMMON_REQUIRED_DOCUMENTS,
  EXPAT_REQUIRED_DOCUMENTS,
  LOCAL_REQUIRED_DOCUMENTS,
  FIELD_TO_DOCUMENT_TYPE,
} from "../../../config/documentTypes.config";
import fs from "fs/promises";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { PcecCoverLetterApprovalRepository } from "../repositories/pcecCoverLetterApproval.repository";
import { PcecApprovalStatus } from "../../../../prisma/generated/prisma/client";
import {
  AppNotificationService,
  getUserIdsByRole,
} from "./onboarding.notification.service";
import { assertCandidateWorkflowActive } from "../utils/workflowGuards";
import {
  buildLocalOnboardingTimeline,
  buildExpatOnboardingTimeline,
  FormInput as TimelineFormInput,
  OnboardingTimelineResult,
} from "../utils/onboardingTimeline";
import {
  CANCEL_WITHDRAW_ROLES,
  getRequiredApproverForCancel,
  isDivisionScopedCancelRole,
  requiresDivisionHeadApprovalForCancel,
} from "../constants/cancelWithdrawRoles";
import {
  tagUniqueFields,
  untagUniqueFields,
  stripCancelWithdrawTag,
  isTaggedCancelWithdraw,
} from "../utils/cancelWithdrawTagger";
import { CandidateCancelOrWithdrawRepository } from "../repositories/candidateCancelOrWithdraw.repository";
import { CandidateRestoreRepository } from "../repositories/candidateRestore.repository";
import { CandidateReOnboardingRepository } from "../repositories/candidateReOnboarding.repository";
import {
  DIRECT_RESTORE_ROLES,
  getRestoreBlockReason,
} from "../utils/restoreGuard";
import path from "path";
import {
  buildDateParts,
} from "../../../utils/date";
import { DocumentService } from "../../templateEngine/services/document.service";
import { DepartmentRepository } from "../repositories/department.repository";
import { DeclinedCandidateArchiveService } from "./declinedCandidateArchive.service";
import {
  syncWordPressUser,
  syncExistingWordPressUser,
  generatePassword,
} from "../../../services/wordpress.service";
import { randomInt } from "crypto";
import { Logger } from "../../../utils/logger";
import { EmployeeRepository } from "../repositories/employee.repository.ts";
import { resolveOrgUnitNames } from "../../../utils/orgUnitNames";
import {
  buildPreviousEmploymentView,
  canViewPreviousEmployment,
} from "./previousEmployment.util";

const logger = Logger.getInstance();

export class CandidateService extends BaseService {
  private candidateRepository = new CandidateRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private pcecApprovalRepository = new PcecCoverLetterApprovalRepository();
  private divisionRepository = new DivisionsRepository();
  private dieRequestRepository = new DieRequestRepository();
  private leWorkOrderRepository = new LeWorkOrderRepository();
  private leWorkOrderService = new LeWorkOrderService();
  private hcuWorkOrderService = new HcuWorkOrderService();
  private rvWorkOrderService = new RvWorkOrderService();
  private pcecRepository = new PcecRepository();
  private hcuWorkOrderRepository = new HcuWorkOrderRepository();
  private rvWorkOrderRepository = new RvWorkOrderRepository();
  private rvRequestRepository = new RvRequestRepository();
  private workflowRepository = new WorkflowRepository();
  private cancelOrWithdrawRepository = new CandidateCancelOrWithdrawRepository();
  private candidateRestoreRepository = new CandidateRestoreRepository();
  private candidateReOnboardingRepository = new CandidateReOnboardingRepository();
  private appNotificationService = new AppNotificationService();
  private coolingPeriodRepository = new CandidateCoolingPeriodRepository();
  private s3Service = new S3Service();
  private departmentRepository = new DepartmentRepository();
  private declinedCandidateArchiveService = new DeclinedCandidateArchiveService();
  private employeeRepository = new EmployeeRepository();

  /**
   * View-only previous employment for a rejoiner. Returns null unless the
   * form is a rejoin AND the viewer holds one of the explicit roles
   * (Onboarding Reviewer / Approver / GM HR / Super Admin).
   */
  async getPreviousEmploymentForViewer(
    candidateId: string,
    isRejoin: boolean,
    user?: { role: Role },
  ) {
    if (!isRejoin || !user || !canViewPreviousEmployment(user.role)) {
      return null;
    }
    const row =
      await this.employeeRepository.findPreviousEmploymentSummary(candidateId);
    if (!row) return null;
    const orgNames = await resolveOrgUnitNames(
      row.divisionCode,
      row.subdivisionCode,
    );
    return buildPreviousEmploymentView(row, orgNames);
  }

  async getCandidateById(
    id: string,
    user?: {
      id: string;
      role: Role;
      email: string;
    },
  ) {
    // Filter documents at the DB level by the requesting user's role
    const allowedDocTypes = user
      ? await resolveAllowedDocTypes(user.role, id)
      : undefined;

    // Get candidate basic details with document filtering applied at query time
    const candidate = await this.candidateRepository.findById(id, undefined, {
      allowedDocTypes,
    });

    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    // Latest LE batch this candidate is currently assigned to, if any
    const latestLeBatch =
      await this.leWorkOrderRepository.findBatchByCandidateId(id);
    const leBatch = latestLeBatch
      ? {
        batchNo: latestLeBatch.batchNo,
        batchType: latestLeBatch.batchType,
        purpose: latestLeBatch.purpose,
        status: latestLeBatch.status,
        batchDate: latestLeBatch.batchDate,
      }
      : null;

    // Status of the visa-status-timeline milestone documents (PCEC cover
    // letter, LE cover letter, invitation letter). Looked up independently
    // of the role-based document filter above: some roles (e.g. Division
    // ER/Head) aren't allowed to see/download these files, but the
    // uploaded/approved *status* still has to feed the timeline correctly.
    const timelineDocs = await this.candidateRepository.findDocumentStatusByTypes(
      id,
      [
        DOCUMENT_TYPES.PCEC_COVER_LETTER,
        DOCUMENT_TYPES.LE_COVER_LETTER,
        DOCUMENT_TYPES.INVITATION_LETTER,
        DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
        DOCUMENT_TYPES.POLICE_CLEARANCE,
        DOCUMENT_TYPES.BANK_DETAILS,
        DOCUMENT_TYPES.GRAMASEVAKA_REPORT,
        DOCUMENT_TYPES.EMPLOYEE_PROVIDENT_FUND,
        DOCUMENT_TYPES.EMPLOYEE_TRUST_FUND,
        DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
      ],
    );
    const isDocUploaded = (type: string) => timelineDocs.some((d) => d.documentType === type);
    const isDocApproved = (type: string) =>
      !!timelineDocs.find((d) => d.documentType === type)?.isApproved;

    // PCEC cover letter document: whether it's uploaded, and whether the
    // Division has approved it (CandidateDocument.isApproved)
    const pcecCoverLetterDoc = timelineDocs.find(
      (d) => d.documentType === DOCUMENT_TYPES.PCEC_COVER_LETTER,
    );
    // WO confirmation (PcecCoverLetterApproval) status — same record that
    // drives the Division ER "WO Confirmation" Pending/Approved/Cancelled tabs
    const pcecApproval =
      await this.pcecApprovalRepository.findByCandidateId(id);
    const pcecCoverLetter = {
      uploaded: !!pcecCoverLetterDoc,
      isApproved: !!pcecCoverLetterDoc?.isApproved,
      approvalStatus: pcecApproval?.status ?? null,
      isHold: !!pcecCoverLetterDoc?.isHold,
    };

    // LE cover letter document: whether it's uploaded
    const leCoverLetterDoc = timelineDocs.find(
      (d) => d.documentType === DOCUMENT_TYPES.LE_COVER_LETTER,
    );
    const leCoverLetter = {
      uploaded: !!leCoverLetterDoc,
    };

    // Invitation letter document: whether it's uploaded, and whether the
    // Division has approved it (CandidateDocument.isApproved)
    const invitationLetterDoc = timelineDocs.find(
      (d) => d.documentType === DOCUMENT_TYPES.INVITATION_LETTER,
    );
    const invitationLetter = {
      uploaded: !!invitationLetterDoc,
      isApproved: !!invitationLetterDoc?.isApproved,
      approvedAt: invitationLetterDoc?.approvedAt ?? null,
    };

    // Latest PCEC batch this candidate is currently assigned to, if any
    const latestPcecBatch =
      await this.pcecRepository.findBatchByCandidateId(id);
    const pcecBatch = latestPcecBatch
      ? {
        requestNo: latestPcecBatch.requestNo,
        batchType: latestPcecBatch.batchType,
        purpose: latestPcecBatch.purpose,
        status: latestPcecBatch.status,
        createdAt: latestPcecBatch.createdAt,
      }
      : null;

    // Latest DIE batch this candidate is currently assigned to, if any
    const latestDieBatch =
      await this.dieRequestRepository.findBatchByCandidateId(id);
    const dieBatch = latestDieBatch
      ? {
        pcecRefNo: latestDieBatch.pcecRefNo,
        batchType: latestDieBatch.batchType,
        status: latestDieBatch.status,
        createdAt: latestDieBatch.createdAt,
      }
      : null;

    // Latest HCU batch this candidate is currently assigned to, if any
    const latestHcuBatch =
      await this.hcuWorkOrderRepository.findBatchByCandidateId(id);
    const hcuBatch = latestHcuBatch
      ? {
        batchNo: latestHcuBatch.batchNo,
        batchType: latestHcuBatch.batchType,
        purpose: latestHcuBatch.purpose,
        status: latestHcuBatch.status,
        batchDate: latestHcuBatch.batchDate,
      }
      : null;

    // Latest RV batch this candidate is currently assigned to, if any
    const latestRvBatch =
      await this.rvWorkOrderRepository.findBatchByCandidateId(id);
    const rvBatch = latestRvBatch
      ? {
        batchNo: latestRvBatch.batchNo,
        batchType: latestRvBatch.batchType,
        purpose: latestRvBatch.purpose,
        status: latestRvBatch.status,
        batchDate: latestRvBatch.batchDate,
      }
      : null;

    // Latest RV request batch this candidate is currently assigned to, if any
    const latestRvRequestBatch =
      await this.rvRequestRepository.findBatchByCandidateId(id);
    const rvRequestBatch = latestRvRequestBatch
      ? {
        requestNo: latestRvRequestBatch.requestNo,
        batchType: latestRvRequestBatch.batchType,
        purpose: latestRvRequestBatch.purpose,
        status: latestRvRequestBatch.status,
        createdAt: latestRvRequestBatch.createdAt,
      }
      : null;

    // HCU booking: the slot(s) Division proposed, and whether the Visa
    // team has since confirmed a slot and uploaded the booking document
    const selfVisaImmigration =
      candidate.visaImmigration?.find(
        (vi: { relationWithCandidate?: string | null }) =>
          !vi.relationWithCandidate || vi.relationWithCandidate === "SELF",
      ) ?? candidate.visaImmigration?.[0];
    const hcuBookingDocumentUploaded = (candidate.documents ?? []).some(
      (d: { documentType?: string | null }) =>
        d.documentType === DOCUMENT_TYPES.HEALTH_CHECK_BOOKING,
    );
    const hcuBooking = {
      scheduledDate: selfVisaImmigration?.healthCheckAppointment ?? null,
      scheduledTimeSlots:
        selfVisaImmigration?.healthCheckAppointmentTime ?? null,
      confirmedSlot: selfVisaImmigration?.hcuBookedAppointmentTime ?? null,
      // Uploading the booking document is what the Visa team does to
      // confirm a slot, so treat the document as proof of confirmation
      // even if the underlying flag hasn't been backfilled/synced.
      visaTeamConfirmed:
        !!selfVisaImmigration?.hcuAppointmentConfirm ||
        hcuBookingDocumentUploaded,
      slotNotAvailable: !!selfVisaImmigration?.hcuSlotNotAvailable,
      bookingDocumentUploaded: hcuBookingDocumentUploaded,
      resultStatus: selfVisaImmigration?.healthCheckResultStatus ?? null,
    };
    const hcuResultDoc = timelineDocs
      .filter((d) => d.documentType === DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT)
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())[0];

    // Contract end date adjustment: subtract 1 day only for expats

    const adjustedContractEndDate = candidate.contractEndDate
      ? new Date(candidate.contractEndDate)
      : null;

    if (adjustedContractEndDate) {
      adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
    }


    //find subdivision name by subdivision code
    const subdivision = candidate.subdivisionCode
      ? await prisma.subDivisions.findUnique({
        where: {
          lobCode: candidate.subdivisionCode,
        },
        select: {
          lobName: true,
        },
      })
      : null;

    // Get onboarding form with timeline and workflow steps
    const form = await this.workflowRepository.getCandidateWithTimelineById(id);

    const filteredDocuments = candidate.documents ?? [];

    const joiningConfirmation =
      await this.candidateRepository.getJoiningConfirmation(id);

    // By the "Passport Acknowledged" stage the candidate has already become
    // an employee (Employee.id is the same uuid as the original Candidate.id
    // — see employeeMasterData.repository.ts's addEmployeeDocument), so the
    // acknowledgement letter lives in EmployeeDocument, not CandidateDocument.
    const passportAcknowledgementDoc =
      await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
        DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
        id,
      );
    const reqDieRvDoc =
      await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
        DOCUMENT_TYPES.REQUEST_DIE_RV,
        id,
      );
    // RV stamping happens after the candidate has become an employee, so
    // residenceVisaIssuedDate is written onto EmployeeVisaImmigration, not
    // CandidateVisaImmigration — same dual-table pattern as above.
    const selfEmployeeVisaImmigration =
      await this.employeeMasterDataRepository.findVisaImmigrationByEmployeeId(id);
    // For expats the General Employment Contract gets generated/signed on
    // the Employee record (see GeneralContractRepository.getEmployeesPaginated,
    // which reads Employee.documents) — same dual-table pattern as above.
    const generalContractEmployeeDoc =
      await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
        DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        id,
      );

    // Onboarding Timeline tab: derives the Local (13-stage) or Expat
    // (23-stage) stepper from the same candidate/batch/document state every
    // other onboarding page already reads — see utils/onboardingTimeline.ts.
    const buildOnboardingTimeline = (
      formInput: TimelineFormInput,
      offerStatus: "PENDING" | "ACCEPTED" | "REJECTED",
    ) => {
      const epfEtfDocsUploaded =
        isDocUploaded(DOCUMENT_TYPES.EMPLOYEE_PROVIDENT_FUND) &&
        isDocUploaded(DOCUMENT_TYPES.EMPLOYEE_TRUST_FUND);
      const epfEtfRegistered =
        isDocApproved(DOCUMENT_TYPES.EMPLOYEE_PROVIDENT_FUND) &&
        isDocApproved(DOCUMENT_TYPES.EMPLOYEE_TRUST_FUND);
      const generalContractApproved =
        isDocApproved(DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT) ||
        !!generalContractEmployeeDoc?.isApproved;

      // PCBPO-internal stages (LE/HCU/RV petty cash approval chain) aren't
      // shown to Division ER/Head — they're the division side of the
      // process, not the finance approval chain behind it.
      const hideInternalStages =
        user?.role === Role.DIVISION_ER || user?.role === Role.DIVISION_HEAD;
      const dropInternal = (result: OnboardingTimelineResult) => {
        // Stage "reached" flags aren't strictly sequential (a later stage can
        // flip true before an earlier one does) — e.g. RV got stamped before
        // induction was scheduled. Division ER/Head only ever see progress
        // capped at their current stage, so staff need a nudge to go close
        // out the earlier pending stage(s) the Division is actually waiting on.
        const currentIdxRaw = result.stages.findIndex((s) => s.status === "current");
        const outOfOrder =
          currentIdxRaw !== -1 &&
          result.stages.slice(currentIdxRaw + 1).some((s) => s.status === "done");

        if (!hideInternalStages) {
          if (!outOfOrder) return result;
          return {
            ...result,
            tags: [
              ...result.tags,
              {
                key: "OUT_OF_ORDER_COMPLETION",
                label:
                  "A later stage was completed before an earlier pending stage. Divisions only see progress up to the earliest pending stage — please complete the pending stage(s) above to keep it in sync.",
              },
            ],
          };
        }

        const stages = result.stages.filter((s) => !s.internal);
        // Dropping an internal stage can remove the one marked "current"
        // (e.g. the LE/HCU/RV petty cash approval chain) — promote the next
        // visible stage so the timeline still shows something as pending.
        if (!stages.some((s) => s.status === "current")) {
          const idx = stages.findIndex((s) => s.status === "upcoming");
          if (idx !== -1) stages[idx] = { ...stages[idx], status: "current" };
        }
        // Same out-of-order reached flags as above — Division ER/Head
        // shouldn't see a later "done" marker past their current stage.
        const currentIdx = stages.findIndex((s) => s.status === "current");
        if (currentIdx !== -1) {
          for (let i = currentIdx + 1; i < stages.length; i++) {
            if (stages[i].status === "done") {
              stages[i] = { ...stages[i], status: "upcoming" };
            }
          }
        }
        return { ...result, stages };
      };

      if (!candidate.isExpat) {
        const offerLetterLocalDoc = timelineDocs.find(
          (d) => d.documentType === DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
        );
        const generalContractDoc = timelineDocs.find(
          (d) => d.documentType === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        );
        return dropInternal(buildLocalOnboardingTimeline({
          form: formInput,
          offerStatus,
          candidateCreatedAt: candidate.createdAt ?? null,
          offerLetterUploadedAt: offerLetterLocalDoc?.uploadedAt ?? null,
          offerLetterSigned: isDocApproved(DOCUMENT_TYPES.OFFER_LETTER_LOCAL),
          offerLetterApprovedAt: offerLetterLocalDoc?.approvedAt ?? null,
          divisionErMarkJoined: !!candidate.divisionErMarkJoined,
          joiningDate: candidate.joiningDate ?? null,
          joiningConfirmation: joiningConfirmation
            ? {
              divisionHeadConfirmed: joiningConfirmation.divisionHeadConfirmed,
              hrbpConfirmed: joiningConfirmation.hrbpConfirmed,
            }
            : null,
          divisionHeadConfirmedAt: joiningConfirmation?.divisionHeadConfirmedAt ?? null,
          hrbpConfirmedAt: joiningConfirmation?.hrbpConfirmedAt ?? null,
          onBoardingReviewerConfirmed: !!candidate.onBoardingReviewerConfirmed,
          generalContractUploadedAt: generalContractDoc?.uploadedAt ?? null,
          generalContractApproved,
          generalContractApprovedAt:
            generalContractDoc?.approvedAt ?? generalContractEmployeeDoc?.approvedAt ?? null,
          inductionDate: candidate.inductionDate ?? null,
          inductionBooked: !!candidate.inductionBooked,
          inductionBookedDate: candidate.inductionBookedDate ?? null,
          inductionCompleted: !!candidate.inductionCompleted,
          policeClearanceUploaded: isDocUploaded(DOCUMENT_TYPES.POLICE_CLEARANCE),
          gramaSevakaUploaded: isDocUploaded(DOCUMENT_TYPES.GRAMASEVAKA_REPORT),
          bankDetailsUploaded: isDocUploaded(DOCUMENT_TYPES.BANK_DETAILS),
          epfEtfDocsUploaded,
          epfEtfRegistered,
        }));
      }

      return dropInternal(buildExpatOnboardingTimeline({
        form: formInput,
        candidateCreatedAt: candidate.createdAt ?? null,
        pcecBatchApproved: !!latestPcecBatch?.isApproved,
        lePettyCashStatus: (latestLeBatch as any)?.pettyCash?.status ?? null,
        lePettyCashIssuedAt: (latestLeBatch as any)?.pettyCash?.issuedAt ?? null,
        pcecCoverLetterApprovalStatus: pcecApproval?.status ?? null,
        pcecCoverLetterReviewedAt: pcecApproval?.reviewedAt ?? null,
        pcecCoverLetterUploadedAt: pcecApproval?.uploadedAt ?? null,
        leCoverLetterUploaded: leCoverLetter.uploaded,
        invitationLetterApproved: invitationLetter.isApproved,
        invitationLetterApprovedAt: invitationLetter.approvedAt,
        dieBatch: latestDieBatch
          ? { status: latestDieBatch.status, isApproved: latestDieBatch.isApproved }
          : null,
        // Division ER's updateFlightAndHealthCheck writes flight fields onto
        // the Candidate row itself (only arrivalDateTime is mirrored onto
        // CandidateVisaImmigration.arrivalDateToSriLanka) — read them from
        // candidate, not selfVisaImmigration.
        flightDetailsEntered: !!(candidate.flightNumber || candidate.departureDateTime),
        // Same dual-write as above: arrivalDateTime is mirrored onto
        // CandidateVisaImmigration.arrivalDateToSriLanka, but division.controller.ts's
        // own "has arrived" check (getCandidatesWithLeVisaIssuedByUserScope) ORs both
        // fields rather than trusting the mirror alone — match that here.
        arrivalDateToSriLanka:
          selfVisaImmigration?.arrivalDateToSriLanka ?? candidate.arrivalDateTime ?? null,
        hcuScheduledDate: hcuBooking.scheduledDate,
        hcuVisaTeamConfirmed: hcuBooking.visaTeamConfirmed,
        hcuPettyCashStatus: (latestHcuBatch as any)?.pettyCash?.status ?? null,
        hcuPettyCashIssuedAt: (latestHcuBatch as any)?.pettyCash?.issuedAt ?? null,
        hcuResultStatus: hcuBooking.resultStatus,
        hcuResultDocUploadedAt: hcuResultDoc?.uploadedAt ?? null,
        isPassportHandOvered: !!candidate.isPassportHandOvered,
        passportAcknowledgementIssued: !!passportAcknowledgementDoc,
        passportAcknowledgementIssuedAt: passportAcknowledgementDoc?.uploadedAt ?? null,
        reqDieRvApproved: !!reqDieRvDoc?.isApproved,
        reqDieRvApprovedAt: reqDieRvDoc?.approvedAt ?? null,
        rvPettyCashStatus: (latestRvBatch as any)?.pettyCash?.status ?? null,
        rvPettyCashIssuedAt: (latestRvBatch as any)?.pettyCash?.issuedAt ?? null,
        residenceVisaIssuedDate:
          selfEmployeeVisaImmigration?.residenceVisaIssuedDate ??
          selfVisaImmigration?.residenceVisaIssuedDate ??
          null,
        generalContractApproved,
        generalContractApprovedAt: generalContractEmployeeDoc?.approvedAt ?? null,
        divisionErMarkJoined: !!candidate.divisionErMarkJoined,
        inductionDate: candidate.inductionDate ?? null,
        inductionBooked: !!candidate.inductionBooked,
        inductionBookedDate: candidate.inductionBookedDate ?? null,
        inductionCompleted: !!candidate.inductionCompleted,
        policeClearanceUploaded: isDocUploaded(DOCUMENT_TYPES.POLICE_CLEARANCE),
        epfEtfDocsUploaded,
        epfEtfRegistered,
      }));
    };

    if (!form) {
      const documentsWithUrl = filteredDocuments.length
        ? await Promise.all(
          filteredDocuments.map(
            async (doc: {
              id: string;
              fileKey: string;
              [key: string]: unknown;
            }) => {
              try {
                const fileUrl = await this.s3Service.getCandidateDownloadUrl({
                  candidateId: id,
                  fileRecord: { candidateId: id, s3Key: doc.fileKey },
                  expiresIn: 3600,
                });
                return { ...doc, fileUrl };
              } catch {
                return { ...doc, fileUrl: null };
              }
            },
          ),
        )
        : [];
      const hasOfferLetterGenerated =
        await this.candidateRepository.hasOfferLetterGenerated(
          id,
          !!(candidate as { isExpat?: boolean }).isExpat,
        );
      

      return {
        ...candidate,
        contractEndDate: adjustedContractEndDate,
        subdivisionName: subdivision?.lobName ?? "",
        designation: candidate.designation?.title ?? "",
        documents: documentsWithUrl.length
          ? documentsWithUrl
          : filteredDocuments,
        timeline: [],
        currentStep: null,
        offerStatus: "PENDING" as const,
        onboardingTimeline: buildOnboardingTimeline(
          { status: "PENDING", currentStepOrder: 0, currentRole: null, transactions: [] },
          "PENDING",
        ),
        hasOfferLetterGenerated,
        leBatch,
        leCoverLetter,
        invitationLetter,
        pcecCoverLetter,
        pcecBatch,
        dieBatch,
        hcuBatch,
        hcuBooking,
        rvBatch,
        rvRequestBatch,
      };
    }

    // Offer status: has candidate accepted/rejected the offer?
    const candidateOfferTransaction =
      await this.workflowRepository.getTheLastApprovalTransaction(
        id,
        Role.CANDIDATE,
      );
    let offerStatus: "PENDING" | "ACCEPTED" | "REJECTED" = "PENDING";
    if (candidateOfferTransaction?.action === ApprovalAction.APPROVED) {
      offerStatus = "ACCEPTED";
    } else if (candidateOfferTransaction?.action === ApprovalAction.REJECTED) {
      offerStatus = "REJECTED";
    }

    // Get current step
    const currentStep = form.workflow.steps.find(
      (step) => step.stepOrder === form.currentStepOrder,
    );

    // Add signed fileUrl to each document for View/Download in the UI
    const documentsWithUrl = filteredDocuments.length
      ? await Promise.all(
        filteredDocuments.map(
          async (doc: {
            id: string;
            fileKey: string;
            [key: string]: unknown;
          }) => {
            try {
              const fileUrl = await this.s3Service.getCandidateDownloadUrl({
                candidateId: id,
                fileRecord: { candidateId: id, s3Key: doc.fileKey },
                expiresIn: 3600,
              });
              return { ...doc, fileUrl };
            } catch {
              return { ...doc, fileUrl: null };
            }
          },
        ),
      )
      : [];

    const hasOfferLetterGenerated =
      await this.candidateRepository.hasOfferLetterGenerated(
        id,
        !!(candidate as { isExpat?: boolean }).isExpat,
      );

    

    const creator = await prisma.user.findUnique({
      where: { id: form.createdBy },
      select: { role: true },
    });
    const createdByRole = creator?.role ?? null;
    const correctionForDivisionHead = createdByRole === Role.DIVISION_HEAD;

    // Resolve who currently holds each pending step's role, so the timeline
    // can show who a PENDING entry is waiting on.
    //
    // A rejoin's virtual HRBP / Previous Division Head steps are acted on by
    // the PREVIOUS subdivision's users (see getRejoinPendingApprovals), so
    // those must be resolved against previousSubdivisionCode — resolving them
    // against the candidate's new subdivision names the wrong person.
    const previousSubdivisionCode: string | null =
      (form as any).previousSubdivisionCode ?? null;
    const isPreviousDivisionStep = (stepOrder: number) =>
      !!(form as any).isRejoin &&
      !!previousSubdivisionCode &&
      stepOrder >= REJOIN_HRBP_STEP_OFFSET &&
      stepOrder < REHIRE_REOPEN_GM_HR_STEP_OFFSET;
    const pendingWithKey = (t: { role: string; stepOrder: number }) =>
      `${t.role}:${isPreviousDivisionStep(t.stepOrder) ? "previous" : "current"}`;

    const pendingTargets = new Map<string, { role: string; previous: boolean }>();
    form.transactions
      .filter((t) => t.action === "PENDING")
      .forEach((t) =>
        pendingTargets.set(pendingWithKey(t), {
          role: t.role,
          previous: isPreviousDivisionStep(t.stepOrder),
        }),
      );
    const pendingWithByRole = new Map<
      string,
      { id: string; name: string | null; email: string }[]
    >();
    // The CANDIDATE step is pending on this specific candidate, not on
    // "whoever holds the CANDIDATE role" (that would be every candidate in
    // the system, since it isn't a division-scoped role).
    const toResolve: [string, { role: string; previous: boolean }][] = [];
    pendingTargets.forEach((target, key) => {
      if (target.role === Role.CANDIDATE) {
        pendingWithByRole.set(key, [
          { id: candidate.id, name: candidate.fullName, email: candidate.email },
        ]);
      } else {
        toResolve.push([key, target]);
      }
    });
    if (toResolve.length > 0) {
      const roleUserIds = await Promise.all(
        toResolve.map(([, target]) =>
          target.previous
            ? getUserIdsByRole(
              target.role,
              undefined,
              previousSubdivisionCode ?? undefined,
            )
            : getUserIdsByRole(
              target.role,
              candidate.divisionCode,
              candidate.subdivisionCode ?? undefined,
            ),
        ),
      );
      const allUserIds = Array.from(new Set(roleUserIds.flat()));
      const users = await this.workflowRepository.getUsersByIds(allUserIds);
      const usersById = new Map(users.map((u) => [u.id, u]));
      toResolve.forEach(([key], i) => {
        pendingWithByRole.set(
          key,
          roleUserIds[i]
            .map((id) => usersById.get(id))
            .filter((u): u is NonNullable<typeof u> => u != null),
        );
      });
    }

    const previousEmployment = await this.getPreviousEmploymentForViewer(
      id,
      !!(form as any).isRejoin,
      user,
    );

    return {
      ...candidate,
      contractEndDate: adjustedContractEndDate,
      subdivisionName: subdivision?.lobName ?? "",
      designation: candidate.designation?.title ?? "",
      previousEmployment,
      documents: documentsWithUrl.length ? documentsWithUrl : filteredDocuments,
      status: form.status,
      applicantType: form.applicantType,
      offerStatus,
      hasOfferLetterGenerated,
      createdByRole,
      correctionForDivisionHead,
      // currentStepOrder: form.currentStepOrder,
      currentStep: currentStep
        ? {
          id: currentStep.id,
          stepOrder: currentStep.stepOrder,
          role: currentStep.role,
          conditionField: currentStep.conditionField,
          conditionValue: currentStep.conditionValue,
        }
        : null,
      onboardingTimeline: buildOnboardingTimeline(
        {
          status: form.status,
          currentStepOrder: form.currentStepOrder,
          currentRole: currentStep?.role ?? null,
          transactions: form.transactions,
        },
        offerStatus,
      ),
      timeline: (() => {
        const txs = filterTimelineForRole(
          form.transactions,
          user?.role,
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
            pendingWith:
              transaction.action === "PENDING"
                ? (pendingWithByRole.get(pendingWithKey(transaction)) ?? [])
                : undefined,
          }))
          .sort(
            (a, b) =>
              new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime(),
          );
      })(),
      workflow: {
        id: form.workflow.id,
        code: form.workflow.code,
        name: form.workflow.name,
      },
      editable: form.createdBy === user?.id,
      leBatch,
      leCoverLetter,
      invitationLetter,
      pcecCoverLetter,
      pcecBatch,
      dieBatch,
      hcuBatch,
      hcuBooking,
      rvBatch,
      rvRequestBatch,
      pendingCancelWithdrawRequest: await (async () => {
        const req = await this.cancelOrWithdrawRepository.findPendingByFormId(id);
        if (!req) return null;
        const isReopen =
          req.reason.startsWith("[REOPEN]") ||
          form.status === OnboardingStatus.CANCELLED;
        const isDhApproved = req.comment?.includes("[DH_APPROVED]") ?? false;
        return {
          id: req.id,
          type: req.type,
          reason: req.reason,
          isReopen,
          isDhApproved,
          createdAt: req.createdAt,
        };
      })(),
    };
  }

  async deleteCandidate(id: string) {
    return this.candidateRepository.deleteWithAllRelations(id);
  }

  async markInductionComplete(
    candidateId: string,
    payload: MarkInductionCompleteInput,
    actor?: { id: string; role: string },
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const updateData: Prisma.CandidateUpdateInput = {};
    (updateData as Record<string, unknown>).inductionCompleted =
      payload.inductionCompleted;
    (updateData as Record<string, unknown>).inductionDate =
      payload.inductionCompleted ? (payload.inductionDate ?? null) : null;

    // Update Candidate
    const result = await this.candidateRepository.update(
      candidateId,
      updateData,
    );

    // Update Employee (if exists)
    try {
      const employee = await prisma.employee.findUnique({
        where: { id: candidateId },
      });
      if (employee) {
        await prisma.employee.update({
          where: { id: candidateId },
          data: {
            inductionCompleted: payload.inductionCompleted,
            inductionDate: payload.inductionCompleted
              ? (payload.inductionDate ?? null)
              : null,
          },
        });
      }
    } catch (err) {
      console.error(
        "[CandidateService] Failed to update Employee induction status:",
        err,
      );
    }

    // Write timeline entry in ApprovalTransaction
    try {
      const onboardingForm =
        await this.workflowRepository.getOnboardingForm(candidateId);
      if (onboardingForm && actor) {
        await this.workflowRepository.createApprovalTransaction({
          formId: candidateId,
          stepOrder: 99, // Ad-hoc step order for induction completion
          role: actor.role,
          action: payload.inductionCompleted
            ? ApprovalAction.APPROVED
            : ApprovalAction.PENDING,
          actedBy: actor.id,
          comment: payload.inductionCompleted
            ? `Induction marked as completed. Conducted Date: ${payload.inductionDate ? new Date(payload.inductionDate).toLocaleDateString() : "N/A"}`
            : `Induction completion cleared`,
        });
      }
    } catch (err) {
      console.error(
        "[CandidateService] Failed to create induction timeline transaction:",
        err,
      );
    }

    return result;
  }

  async bulkInductionBooking(
    payload: BulkInductionBookingInput,
    actor?: { id: string; role: string },
  ) {
    const { candidateIds, inductionBookedDate, inductionBookingNotes } =
      payload;

    const bookedCandidates: {
      id: string;
      fullName: string | null;
      employeeNo: string | null;
      employeeId: string | null;
      email: string | null;
      contactNumber: string | null;
      nicOrPassport: string | null;
      positionAppliedFor: string | null;
      divisionCode: string | null;
      subdivisionCode: string | null;
    }[] = [];

    const result = await this.executeInTransaction(async (tx) => {
      for (const candidateId of candidateIds) {
        // 1. Update Candidate
        const updatedCandidate = await tx.candidate.update({
          where: { id: candidateId },
          data: {
            inductionBooked: true,
            inductionBookedDate,
            inductionBookingNotes,
          },
          select: {
            id: true,
            fullName: true,
            employeeNo: true,
            employeeId: true,
            email: true,
            contactNumber: true,
            nicOrPassport: true,
            positionAppliedFor: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        });
        bookedCandidates.push(updatedCandidate);

        // 2. Update Employee (if exists)
        const employee = await tx.employee.findUnique({
          where: { id: candidateId },
        });
        if (employee) {
          await tx.employee.update({
            where: { id: candidateId },
            data: {
              inductionBooked: true,
              inductionBookedDate,
              inductionBookingNotes,
            },
          });
        }

        // 3. Log to timeline (ApprovalTransaction)
        const onboardingForm = await tx.onboardingForm.findUnique({
          where: { id: candidateId },
        });
        if (onboardingForm && actor) {
          await tx.approvalTransaction.create({
            data: {
              formId: candidateId,
              stepOrder: 98, // Ad-hoc step order for booking
              role: actor.role,
              action: ApprovalAction.APPROVED,
              actedBy: actor.id,
              comment: `Induction booked for ${new Date(inductionBookedDate).toLocaleDateString()}. Notes: ${inductionBookingNotes || "None"}`,
            },
          });
        }
      }
      return { success: true };
    });

    // Notify Onboarding Reviewer & Approver once booking is committed
    const bookedDateLabel = new Date(inductionBookedDate).toLocaleDateString();
    for (const candidate of bookedCandidates) {
      const candidateName = candidate.fullName ?? "A candidate";
      const detailParts = [
        candidate.employeeId || candidate.employeeNo
          ? `ID: ${candidate.employeeId || candidate.employeeNo}`
          : null,
        candidate.positionAppliedFor,
        candidate.divisionCode
          ? `${candidate.divisionCode}${candidate.subdivisionCode ? ` / ${candidate.subdivisionCode}` : ""}`
          : null,
        candidate.nicOrPassport ? `NIC/Passport: ${candidate.nicOrPassport}` : null,
        candidate.email,
        candidate.contactNumber,
      ].filter(Boolean);
      const notifyPayload = {
        title: "Induction Session Booked",
        message: `Induction session booked for ${candidateName} on ${bookedDateLabel}. Mark it as completed once the session is conducted.${
          detailParts.length > 0 ? `\n\nCandidate Details: ${detailParts.join(" | ")}` : ""
        }`,
        candidateId: candidate.id,
        candidateName: candidate.fullName ?? undefined,
        divisionCode: candidate.divisionCode ?? undefined,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
        event: "INDUCTION_BOOKED",
        redirectUrl: "/onboarding/induction",
      };

      try {
        await Promise.all([
          this.appNotificationService.notifyRole(
            Role.ONBOARDING_REVIEWER,
            notifyPayload,
          ),
          this.appNotificationService.notifyRole(
            Role.ONBOARDING_APPROVER,
            notifyPayload,
          ),
        ]);
      } catch (err) {
        console.error(
          "[CandidateService] Failed to notify induction booking:",
          err,
        );
      }
    }

    return result;
  }

  async getInductionCandidatesForOnboarding(user?: {
    id: string;
    role: string;
  }) {
    // Division ER should only see candidates belonging to their assigned
    // division/subdivision — not every candidate in the system.
    if (user?.role === Role.DIVISION_ER) {
      const { productCodes, lobCodes } =
        await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
          user.id,
        );
      return this.candidateRepository.getInductionCandidatesForOnboarding({
        divisionCode: productCodes,
        subDivisionCode: lobCodes,
      });
    }

    return this.candidateRepository.getInductionCandidatesForOnboarding();
  }

  async listCandidates(params?: { skip?: number; take?: number }) {
    return this.candidateRepository.findAll(params);
  }

  async submitCandidateForm(userId: string, role: string, candidateId: string) {
    await this.workflowRepository.getCandidateIdsByUserId(userId);
    const candidateForm =
      await this.workflowRepository.getOnboardingForm(candidateId);
    if (!candidateForm) {
      throw new ErrorHandler("Candidate form not found", 400);
    }
    return this.executeInTransaction(async (tx) => {
      const updatedCandidate =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateForm.id,
            stepOrder: 0,
            role: role,
            action: "APPROVED",
            actedBy: userId,
            // comment,
          },
          tx,
        );
      const nextStep = await this.workflowRepository.getNextStep(
        candidateForm.workflowId,
        updatedCandidate.stepOrder,
      );

      if (nextStep) {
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
      } else {
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "APPROVED",
          tx,
        );
      }
      return candidateForm;
    });
  }

  async getAllCandidateForOnboarding(
    userId: string,
    role: string,
    status?: ApprovalAction,
  ) {
    const getCurrentStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "LOCAL_ONBOARDING_PROCESSING",
        role,
      });

    // Get form IDs that are at, have passed, or been returned at the current step
    const relevantFormIds =
      await this.workflowRepository.getFormsAtOrPassedOrReturnedStep(
        role,
        getCurrentStep.stepOrder,
        "LOCAL",
      );

    if (relevantFormIds.length === 0) {
      return [];
    }

    const candidatesRaw =
      await this.candidateRepository.getAllCandidatesByIdsWithProfilePhoto(
        relevantFormIds,
      );

    const candidates = await Promise.all(
      candidatesRaw.map(
        async (c: {
          id: string;
          documents?: Array<{ fileKey: string }>;
          [key: string]: unknown;
        }) => {
          const profileDoc = c.documents?.[0];
          let profilePhotoUrl: string | null = null;
          if (profileDoc?.fileKey) {
            try {
              profilePhotoUrl = await this.s3Service.getCandidateDownloadUrl({
                candidateId: c.id,
                fileRecord: { candidateId: c.id, s3Key: profileDoc.fileKey },
                expiresIn: 3600,
              });
            } catch {
              /* ignore */
            }
          }
          const { documents: _documents, ...rest } = c;
          return { ...rest, profilePhotoUrl };
        },
      ),
    );

    if (status) {
      let filteredCandidates;
      if (status === "PENDING") {
        filteredCandidates =
          await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: relevantFormIds,
            currentStepOrder: getCurrentStep.stepOrder,
          });
      } else {
        filteredCandidates =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            relevantFormIds,
            role,
            status,
          );
      }

      const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

      const matchedCandidates = candidates.filter((candidate) =>
        formIdSet.has(candidate.id),
      );

      return matchedCandidates;
    }

    // Get onboarding forms for status mapping
    const onboardingForms =
      await this.workflowRepository.getFormsByCandidateType("LOCAL");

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

      return {
        ...candidate,
        status: form.status,
      };
    });
  }

  async getOnboardingReviewerCandidatesPaginated(
    role: string,
    params: {
      page: number;
      limit: number;
      search?: string;
      status?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      employmentType?: string;
      createdFrom?: Date;
      createdTo?: Date;
      /** Only these candidates (the records behind a dashboard stat card). */
      onlyIds?: string[];
    },
  ) {
    const {
      page,
      limit,
      search,
      status,
      divisionCode,
      subdivisionCode,
      employmentType,
      createdFrom,
      createdTo,
    } = params;

    const currentStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "LOCAL_ONBOARDING_PROCESSING",
        role,
      });

    // Base scope: a stat card's candidates, else all form IDs at or past the
    // current role's step.
    let relevantFormIds =
      params.onlyIds ??
      (await this.workflowRepository.getFormsAtOrPassedOrReturnedStep(
        role,
        currentStep.stepOrder,
        "LOCAL",
      ));

    // Status filter narrows the base scope
    if (status) {
      if (status === "PENDING") {
        const matched =
          await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: relevantFormIds,
            currentStepOrder: currentStep.stepOrder,
          });
        relevantFormIds = matched.map((f) => f.formId);
      } else {
        const matched =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            relevantFormIds,
            role,
            status as any,
          );
        relevantFormIds = matched.map((f) => f.formId);
      }
    }

    // Day / month filter — scoped to the Division Head's APPROVED transaction date.
    if (createdFrom || createdTo) {
      relevantFormIds =
        await this.workflowRepository.getFormIdsApprovedByDivisionHeadInDateRange(
          createdFrom,
          createdTo,
          relevantFormIds,
        );
    }

    const { items, total } =
      await this.candidateRepository.getPaginatedByFormIds({
        formIds: relevantFormIds,
        search,
        divisionCode,
        subdivisionCode,
        employmentType,
        createdFrom,
        createdTo,
        page,
        limit,
      });

    // From a stat card the list can mix candidates still waiting at this step
    // with ones that have moved on; flag the waiting ones (same check as the
    // Pending list) so they can still be opened for action.
    const pendingHere = params.onlyIds
      ? new Set(
        (
          await this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: items.map((c: any) => c.id),
            currentStepOrder: currentStep.stepOrder,
          })
        ).map((f) => f.formId),
      )
      : null;

    // Generate presigned S3 URLs for profile photos on current page only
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
            // non-fatal
          }
        }
        return {
          ...rest,
          profilePhotoUrl,
          ...(pendingHere && { pendingAtYourStep: pendingHere.has(c.id) }),
        };
      }),
    );

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return { data, total, page, limit, totalPages };
  }

  async getOnboardingReviewerCandidatesMetadata(role: string) {
    const currentStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "LOCAL_ONBOARDING_PROCESSING",
        role,
      });

    const relevantFormIds =
      await this.workflowRepository.getFormsAtOrPassedOrReturnedStep(
        role,
        currentStep.stepOrder,
        "LOCAL",
      );

    return this.candidateRepository.getMetadataByFormIds(relevantFormIds);
  }

  async getOfferLetter(candidateId: string, _loggedInUserName?: string) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("CANDIDATE_NOT_FOUND", 404);
    }

    const isExpat = !!candidate.isExpat;
    const targetDocType = isExpat
      ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
      : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;
    const offerLetterDoc = candidate.documents
      ?.filter((doc) => doc.documentType === targetDocType)
      .sort(
        (a, b) =>
          new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
      )[0];
    const documentType = targetDocType;
    const key = offerLetterDoc?.fileKey ?? "";

    console.log("key", offerLetterDoc?.fileKey);

    try {
      const result = await this.s3Service.getFileStreamByPath(key);
      // Ensure document record exists (handles case where file was uploaded by approver but doc was never added)
      const hasDoc = await this.candidateRepository.hasOfferLetterGenerated(
        candidateId,
        isExpat,
      );
      if (!hasDoc) {
        await this.candidateRepository.addCandidateDocument(candidateId, {
          documentType,
          fileName: `${documentType}`,
          fileKey: key,
          mimeType: "application/pdf",
        });
      }
      return result;
    } catch (err: unknown) {
      const raw = err as { name?: string; Code?: string; message?: string };
      const message =
        (err instanceof Error ? err.message : raw?.message) ?? String(err);
      const msg = (message ?? "").toLowerCase();
      const isNoSuchKey =
        raw?.name === "NoSuchKey" ||
        raw?.Code === "NoSuchKey" ||
        msg.includes("does not exist") ||
        msg.includes("nosuchkey") ||
        (msg.includes("key") && msg.includes("not exist"));

      if (isNoSuchKey) {
        throw new ErrorHandler(
          "Offer letter has not been generated yet for this candidate.",
          404,
        );
      }
      throw err;
    }
  }

  /**
   * Get offer letter for onboarding reviewer.
   * Allowed only when: (1) candidate has accepted the offer, and (2) Division ER has marked joined.
   */
  async getOfferLetterForOnboardingReviewer(
    candidateId: string,
    loggedInUserName?: string,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const lastCandidateTx =
      await this.workflowRepository.getTheLastApprovalTransaction(
        candidateId,
        Role.CANDIDATE,
      );
    if (lastCandidateTx?.action !== ApprovalAction.APPROVED) {
      throw new ErrorHandler(
        "Offer letter can be shown only after the candidate has accepted the offer.",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    const { divisionErMarkJoined } =
      await this.candidateRepository.isdivisionErJoined(candidateId);
    if (!divisionErMarkJoined) {
      throw new ErrorHandler(
        "Offer letter can be shown only after Division ER has marked the candidate as joined.",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    return this.getOfferLetter(candidateId, loggedInUserName);
  }

  /**
   * Bank/reference/emergency-contact/skills/health details and (for local
   * candidates) Police Clearance are filled by the candidate only after they
   * have accepted the offer letter.
   */
  private async isOfferAccepted(candidateId: string) {
    const candidateOfferTransaction =
      await this.workflowRepository.getTheLastApprovalTransaction(
        candidateId,
        Role.CANDIDATE,
      );
    return candidateOfferTransaction?.action === ApprovalAction.APPROVED;
  }

  /**
   * For expatriate candidates, bank/reference/emergency-contact/skills details are
   * visible and editable only after the General Employment Contract has been issued.
   */
  async isGeneralContractIssued(
    candidateId: string,
    employeeId?: string | null,
  ): Promise<boolean> {
    const doc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      },
    });
    if (doc) return true;

    const empDoc = await prisma.employeeDocument.findFirst({
      where: {
        OR: [
          { employee: { candidateId } },
          ...(employeeId ? [{ employee: { employeeId } }] : []),
        ],
        documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      },
    });
    return !!empDoc;
  }

  async isGeneralContractApproved(
    candidateId: string,
    employeeId?: string | null,
  ): Promise<boolean> {
    const doc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        isApproved: true,
      },
    });
    if (doc) return true;

    const empDoc = await prisma.employeeDocument.findFirst({
      where: {
        OR: [
          { employee: { candidateId } },
          ...(employeeId ? [{ employee: { employeeId } }] : []),
        ],
        documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        isApproved: true,
      },
    });
    return !!empDoc;
  }

  async uploadFiles(
    email: string,
    userId: string,
    role: string,
    files?: {
      bankDetails?: Express.Multer.File[];
      addressProof?: Express.Multer.File[];
      policeClearance?: Express.Multer.File[];
      otherDocuments?: Express.Multer.File[];
      [key: string]: Express.Multer.File[] | undefined;
    },
    visaIdMap?: Record<string, string>,
  ) {
    const getCandidate = await this.candidateRepository.findByEmail(email);

    if (!getCandidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const candidateId = getCandidate.id;

    if (
      !getCandidate.isExpat &&
      files?.policeClearance?.length &&
      !(await this.isOfferAccepted(candidateId))
    ) {
      throw new ErrorHandler(
        "Police Clearance can only be uploaded after you have accepted your offer letter",
        403,
      );
    }

    // Map dependent PC field names to relation types (same pattern as createCandidate)
    const DEPENDANT_PC_FIELD_TO_RELATION: Record<string, string> = {
      [DOCUMENT_TYPES.POLICE_CLEARANCE_SPOUSE]: "SPOUSE",
      [DOCUMENT_TYPES.POLICE_CLEARANCE_CHILD]: "CHILDREN",
      [DOCUMENT_TYPES.POLICE_CLEARANCE_DEPENDENT]: "DEPENDENT",
    };

    // Build relation → visaImmigrationId map from candidate's visa records
    const visaData =
      await this.candidateRepository.getVisaImmigrationByCandidateId(
        candidateId,
      );
    const relationToVisaId = new Map<string, string>();
    for (const vi of visaData?.visaImmigration ?? []) {
      if (vi.relationWithCandidate) {
        relationToVisaId.set(vi.relationWithCandidate, vi.id);
      }
    }

    const documentsToInsert: Array<{
      candidateId: string;
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      notes?: string;
      visaImmigrationId?: string;
    }> = [];

    const documentsToUpdate: Array<{
      id: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      isRejected: boolean;
    }> = [];

    const tempFiles: string[] = [];

    const uploadDoc = async (
      fileArray: Express.Multer.File[] | undefined,
      docType: string,
      fieldname: string,
      visaImmigrationId?: string,
    ) => {
      if (!fileArray?.length) return;

      const file = fileArray[0];
      // Dependent files use visa-immigration/{visaImmigrationId} path,
      // candidate files use candidates/{candidateId} path
      const s3Key = visaImmigrationId
        ? this.s3Service.generateEntityKey(
          "visa-immigration",
          visaImmigrationId,
          fieldname,
        )
        : this.s3Service.generateEntityKey(
          "candidates",
          candidateId,
          fieldname,
        );

      // Look up any existing document record:
      // - For dependents: match by docType + visaImmigrationId
      // - For candidate (self): match by docType + candidateId + visaImmigrationId IS NULL
      const existing = visaImmigrationId
        ? await this.candidateRepository.findDocumentByDocTypeAndVisaId(
          docType,
          visaImmigrationId,
        )
        : await this.candidateRepository.findDocumentByDocTypeAndCandidateId(
          docType,
          candidateId,
        );

      console.log("Existing document record:", existing);

      console.log("docType:", docType);
      console.log("visaImmigrationId:", visaImmigrationId);
      console.log("existing:", existing);

      if (existing?.isApproved) {
        throw new ErrorHandler(
          `Document of type "${docType}" already exists and has been approved. It cannot be replaced.`,
          400,
        );
      }

      let body = file.buffer ?? (await fs.readFile(file.path));
      if (file.path) tempFiles.push(file.path);

      // Track the actual size to store in DB (will be updated after compression)
      let actualFileSize = body.length;

      // Compress passport page PDFs before upload to save S3 space
      if (
        file.mimetype === "application/pdf" &&
        PDFCompressionService.isPassportDocument(docType)
      ) {
        const originalSize = body.length;
        try {
          const compressionResult =
            await PDFCompressionService.compressPassportPDF(body);
          body = compressionResult.compressedBuffer as any;
          actualFileSize = body.length; // Use compressed size
          console.log(
            `[Passport Compression] ${docType}: ${(originalSize / 1024 / 1024).toFixed(2)}MB → ${(actualFileSize / 1024 / 1024).toFixed(2)}MB`,
          );
        } catch (error) {
          console.warn(`[Passport Compression Failed] ${docType}:`, error);
          // Continue with uncompressed file if compression fails
        }
      }

      await this.s3Service.uploadFile({
        key: s3Key,
        body,
        contentType: file.mimetype,
        metadata: {
          uploadedBy: userId,
          role,
          fieldName: fieldname,
          documentType: docType,
        },
      });

      if (existing) {
        // Overwrite the existing unapproved document record
        documentsToUpdate.push({
          id: existing.id,
          fileName: visaImmigrationId ? fieldname : docType,
          fileKey: s3Key,
          fileSize: actualFileSize, // Store compressed size
          // Re-upload clears a prior rejection, moving the doc back to Pending
          isRejected: false,
        });
      } else {
        documentsToInsert.push({
          candidateId,
          documentType: docType,
          fileName: visaImmigrationId ? fieldname : `${docType}`,
          fileKey: s3Key,
          fileSize: actualFileSize, // Store compressed size
          notes: "",
          visaImmigrationId,
        });
      }
    };

    // Upload static candidate documents
    await uploadDoc(
      files?.bankDetails,
      DOCUMENT_TYPES.BANK_DETAILS,
      DOCUMENT_TYPES.BANK_DETAILS,
    );
    await uploadDoc(
      files?.addressProof,
      DOCUMENT_TYPES.ADDRESS_PROOF,
      DOCUMENT_TYPES.ADDRESS_PROOF,
    );
    await uploadDoc(
      files?.policeClearance,
      DOCUMENT_TYPES.POLICE_CLEARANCE,
      DOCUMENT_TYPES.POLICE_CLEARANCE,
    );
    await uploadDoc(
      files?.otherDocuments,
      DOCUMENT_TYPES.OTHER_DOCUMENTS,
      DOCUMENT_TYPES.OTHER_DOCUMENTS,
    );
    await uploadDoc(
      files?.["birthCertificate"],
      DOCUMENT_TYPES.BIRTH_CERTIFICATE,
      DOCUMENT_TYPES.BIRTH_CERTIFICATE,
    );
    await uploadDoc(
      files?.["educationCertificate"],
      DOCUMENT_TYPES.EDUCATIONAL_CERTIFICATES,
      DOCUMENT_TYPES.EDUCATIONAL_CERTIFICATES,
    );
    await uploadDoc(
      files?.["gramasevaka"],
      DOCUMENT_TYPES.GRAMASEVAKA_REPORT,
      DOCUMENT_TYPES.GRAMASEVAKA_REPORT,
    );

    // Build a set of valid visaImmigrationIds for this candidate (for validation)
    const validVisaIds = new Set(relationToVisaId.values());

    // Upload dependent police clearance files
    // Prefer the visaImmigrationId sent in the request body; fall back to relation lookup
    for (const [fieldname, relation] of Object.entries(
      DEPENDANT_PC_FIELD_TO_RELATION,
    )) {
      const depFiles = files?.[fieldname];
      if (!depFiles?.length) continue;

      const bodyVisaId = visaIdMap?.[fieldname];
      if (bodyVisaId && !validVisaIds.has(bodyVisaId)) {
        throw new ErrorHandler(
          `Invalid visaImmigrationId for field ${fieldname}`,
          400,
        );
      }

      const visaImmigrationId = bodyVisaId ?? relationToVisaId.get(relation);
      if (!visaImmigrationId) {
        throw new ErrorHandler(
          `No ${relation} dependent found for this candidate to upload police clearance`,
          400,
        );
      }

      await uploadDoc(
        depFiles,
        DOCUMENT_TYPES.POLICE_CLEARANCE,
        fieldname,
        visaImmigrationId,
      );
    }

    if (documentsToInsert.length) {
      await this.candidateRepository.addManyDocument(documentsToInsert);
    }

    for (const doc of documentsToUpdate) {
      await this.candidateRepository.updateDocument(doc.id, {
        fileName: doc.fileName,
        fileKey: doc.fileKey,
        fileSize: doc.fileSize,
        isRejected: doc.isRejected,
      });
    }

    // Mark policeClearanceCertificate as true if police clearance was uploaded
    if (files?.policeClearance?.length) {
      await this.candidateRepository.update(candidateId, {
        policeClearanceCertificate: true,
      });
    }

    // Clean up temp files from disk storage
    for (const tempPath of tempFiles) {
      fs.unlink(tempPath).catch(() => { });
    }

    return {
      success: true,
      uploaded: documentsToInsert.length + documentsToUpdate.length,
    };
  }

  async approve(
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
    signatureFile?: Express.Multer.File,
  ) {
    const divisionsRepository = new DivisionsRepository();
    const getCandidate = await this.candidateRepository.findByEmail(
      approvedBy.email,
    );

    if (!getCandidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const candidateId = getCandidate.id;
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    await this.ensureOfferNotYetResponded(candidateId);

    let getAllEmails: {
      lobCode: string;
      hrbpEmail: string | null;
      hrbpHeadEmail: string | null;
      divisionErEmail: string | null;
      divisionHeadEmail: string | null;
    } | null = null;

    if (candidate.subdivisionCode)
      getAllEmails = await divisionsRepository.getAllSubdivisionEmailsByLobCode(
        candidate.subdivisionCode,
      );

    let divisionDetails: {
      productCode: string;
      divisionHeadEmail: string | null;
    } | null = null;

    if (getAllEmails && getAllEmails.divisionErEmail == null) {
      divisionDetails = await divisionsRepository.getCompanyEmailByProductCode(
        candidate.divisionCode,
      );
    }

    // if (divisionDetails?.divisionHeadEmail === null) {
    //   throw new ErrorHandler("Division Head Email is required", 400);
    // }

    const result = await this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );

      if (!form) throw new ErrorHandler("Candidate not found", 400);

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      // console.log(form?.workflowId);
      // console.log(currentStep?.currentStepOrder);

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form?.workflowId as string,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

      const updatedCandidate =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateId,
            stepOrder: getCurrentWorkflowRole.stepOrder,
            role: approvedBy.role,
            action: "APPROVED",
            actedBy: approvedBy.id,
            comment,
          },
          tx,
        );

      if (!form) {
        throw new ErrorHandler("Form not found", 404);
      }

      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedCandidate.stepOrder,
        tx,
      );

      if (nextStep) {
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
            // comment,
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

        // 🔔 Notify GM (Final Approval Required)
        
        

        // if (nextStep.role === Role.GM) {
        //   title = "Candidate Accepted Offer – Final Approval Required";
        //   message = `${candidate.fullName} has accepted the offer letter. Please review and provide final GM approval to complete onboarding.`;
        // } else {
        //   // fallback safety
        //   title = "Candidate Accepted Offer";
        //   message = `${candidate.fullName} has accepted the offer letter and is pending your approval.`;
        // }

        // await this.appNotificationService.notifyRole(nextStep.role, {
        //   title,
        //   message: `${candidate.fullName} has accepted the offer letter and is pending your approval.`,
        //   candidateId,
        //   candidateName: candidate.fullName,
        //   approverName: candidate.fullName,
        //   event: "CANDIDATE_ACCEPTED_OFFER",
        //   redirectUrl: `/gm/approval/${candidateId}`,
        //   divisionCode: candidate.divisionCode,
        // });
      } else {
        // ⚠️ Safety fallback (should not happen in your workflow)
        await this.workflowRepository.updateFormStatus(form.id, "APPROVED", tx);
      }

      await emailQueueService.queueOfferAcceptance({
        email:
          getAllEmails?.divisionErEmail ??
          divisionDetails?.divisionHeadEmail ??
          candidate?.email,
        candidateName: candidate?.fullName,
      });

      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: "Candidate has accepted the request",
        message: `${candidate.fullName} has accepted the contract & has not joined yet. Please review and take necessary actions.`,
        candidateId: candidateId,
        candidateName: candidate.fullName,
        approverName: candidate.fullName,
        event: "CANDIDATE_ACCEPTED_REQUEST",
        redirectUrl: `/division-er/candidates/${candidateId}`,
        divisionCode: candidate?.divisionCode,
      });

      // Example: pretend DB update succeeded
      return updatedCandidate;
    });

    // Generate signed acceptance PDF for local candidates.
    // The DOCX in S3 still has acceptance placeholders from the SM approval step;
    // we fill them in now (with the candidate's signature) and overwrite with the final PDF.
    if (result && candidate && !candidate.isExpat) {
      let signatureTempPath: string | undefined;
      let tempDocxPath: string | undefined;

      try {
        if (signatureFile) {
          signatureTempPath = path.resolve(
            __dirname,
            `temp_candidate_sign_${randomUUID()}.png`,
          );
          writeFileSync(
            signatureTempPath,
            signatureFile.buffer ?? (await readFile(signatureFile.path)),
          );
        }

        const targetDocType = DOCUMENT_TYPES.OFFER_LETTER_LOCAL;
        const offerLetterDoc = candidate.documents
          ?.filter((doc) => doc.documentType === targetDocType)
          .sort(
            (a, b) =>
              new Date(b.uploadedAt).getTime() -
              new Date(a.uploadedAt).getTime(),
          )[0];

        if (offerLetterDoc?.fileKey) {
          const { buffer: docxBuffer } = await this.s3Service.getFileByKey(
            offerLetterDoc.fileKey,
          );

          // Skip if already a PDF (candidate approved before or re-approved)
          const alreadyPdf =
            docxBuffer[0] === 0x25 &&
            docxBuffer[1] === 0x50 &&
            docxBuffer[2] === 0x44 &&
            docxBuffer[3] === 0x46;

          if (!alreadyPdf) {
            tempDocxPath = path.resolve(
              __dirname,
              `temp_offer_letter_acceptance_${randomUUID()}.docx`,
            );
            writeFileSync(tempDocxPath, docxBuffer);

            const acceptanceDateParts = buildDateParts(new Date());
            const commencementDateParts = buildDateParts(
              new Date(candidate.commencementDate ?? Date.now()),
            );
            const acceptanceDateStr = `${acceptanceDateParts.day}${acceptanceDateParts.suffix} ${acceptanceDateParts.monthyear}`;
            const commencementDateStr = `${commencementDateParts.day}${commencementDateParts.suffix} ${commencementDateParts.monthyear}`;

            const signedPdfBuffer =
              await DocumentService.generatePdfWithSignature(
                tempDocxPath,
                {
                  candidate_name: candidate.fullName ?? "",
                  commencement_date: commencementDateStr,
                  acceptance_date: acceptanceDateStr,
                },
                signatureTempPath
                  ? { candidate_signature: signatureTempPath }
                  : undefined,
              );

            await this.s3Service.uploadFile({
              key: offerLetterDoc.fileKey,
              body: signedPdfBuffer,
              contentType: "application/pdf",
            });

            await this.candidateRepository.addCandidateDocument(candidateId, {
              documentType: DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
              fileName: `${DOCUMENT_TYPES.OFFER_LETTER_LOCAL}`,
              fileKey: offerLetterDoc.fileKey,
              fileSize: signedPdfBuffer.length,
              mimeType: "application/pdf",
              isApproved: true,
              // Converting DOCX -> PDF here isn't a new approval — preserve whoever
              // already signed it (e.g. via signAndApproveOfferLetter) so the
              // Signatory Documents "Approved" tab doesn't lose attribution.
              approvedBy: offerLetterDoc.approvedBy ?? undefined,
            });
          }
        }
      } catch (err) {
        console.error(
          "Failed to generate acceptance PDF for candidate:",
          candidateId,
          err,
        );
      } finally {
        if (signatureTempPath && existsSync(signatureTempPath))
          unlinkSync(signatureTempPath);
        if (tempDocxPath && existsSync(tempDocxPath)) unlinkSync(tempDocxPath);
      }
    }

    // 🌐 CALM / WORDPRESS LMS SYNC (locals only)
    // Expats are synced to CALM later, when their PCEC batch is generated
    // (PcecService.generatePcecBatchesFromLeBatch), not on offer acceptance.
    if (result && candidate && !candidate.isExpat) {
      this.syncLocalCandidateToWordPress(candidateId).catch((err) => {
        logger.error("WordPress sync failed for candidate", {
          candidateId,
          message: err instanceof Error ? err.message : String(err),
        });
      });
    }

    return result;
  }

  async reject(
    rejectedBy: { id: string; role: Role; email: string },
    comment: string,
  ) {
    const divisionsRepository = new DivisionsRepository();
    const getCandidate = await this.candidateRepository.findByEmail(
      rejectedBy.email,
    );

    if (!getCandidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const candidateId = getCandidate.id;
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    await this.ensureOfferNotYetResponded(candidateId);

    let getAllEmails: {
      lobCode: string;
      hrbpEmail: string | null;
      hrbpHeadEmail: string | null;
      divisionErEmail: string | null;
      divisionHeadEmail: string | null;
    } | null = null;

    if (getCandidate.subdivisionCode)
      getAllEmails = await divisionsRepository.getAllSubdivisionEmailsByLobCode(
        getCandidate.subdivisionCode,
      );

    let divisionDetails: {
      productCode: string;
      divisionHeadEmail: string | null;
    } | null = null;

    if (getAllEmails && getAllEmails.divisionErEmail === null) {
      divisionDetails = await divisionsRepository.getCompanyEmailByProductCode(
        getCandidate.divisionCode,
      );
    }

    // if (divisionDetails && divisionDetails?.divisionHeadEmail === null) {
    //   throw new ErrorHandler("Division Head Email is required", 400);
    // }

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

    await emailQueueService.queueOfferRejection({
      email:
        getAllEmails?.divisionErEmail ??
        divisionDetails?.divisionHeadEmail ??
        getCandidate.email,
      candidateName: getCandidate.fullName,
    });

    // Candidate declined their offer: snapshot everything tied to them into
    // DeclinedCandidateArchive, then delete the candidate (and everything
    // linked to them) entirely.
    await this.declinedCandidateArchiveService.archiveAndPurge(candidateId, {
      reason: comment,
      declinedBy: rejectedBy.id,
    });

    // Example: pretend DB update succeeded
    return updatedCandidate;
  }

  private async assertCancelOrWithdrawAccess(
    candidate: {
      divisionCode: string;
      subdivisionCode: string | null;
    },
    user: { id: string; role: Role },
  ) {
    if (!CANCEL_WITHDRAW_ROLES.includes(user.role)) {
      throw new ErrorHandler(
        "You are not authorized to cancel or withdraw this candidate",
        403,
      );
    }

    if (user.role === Role.SUPER_ADMIN) return;

    if (!isDivisionScopedCancelRole(user.role)) {
      return;
    }

    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        user.id,
      );

    const divisionAllowed = (productCodes ?? []).includes(
      candidate.divisionCode,
    );
    if (!divisionAllowed) {
      throw new ErrorHandler("You are not authorized for this division", 403);
    }

    if (
      [Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD].includes(user.role) &&
      candidate.subdivisionCode &&
      lobCodes?.length &&
      !lobCodes.includes(candidate.subdivisionCode)
    ) {
      throw new ErrorHandler(
        "You are not authorized for this subdivision",
        403,
      );
    }
  }

  /**
   * Cancel or withdraw an onboarding candidate (local or expat).
   * Sets form status to CANCELLED and deactivates the candidate user account.
   */
  async cancelOrWithdrawCandidate(
    candidateId: string,
    actedBy: { id: string; role: Role; email: string },
    reason: string,
    type: "CANCEL" | "WITHDRAW" = "CANCEL",
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }
    if (!reason?.trim()) {
      throw new ErrorHandler("Reason is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate || candidate.isDeleted) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) {
      throw new ErrorHandler("Onboarding form not found", 404);
    }

    if (form.status === OnboardingStatus.CANCELLED) {
      throw new ErrorHandler(
        "Candidate is already cancelled or withdrawn",
        400,
      );
    }

    if (form.status === OnboardingStatus.APPROVED) {
      throw new ErrorHandler(
        "Cannot cancel or withdraw a candidate who has completed onboarding",
        400,
      );
    }

    await this.assertCancelOrWithdrawAccess(
      {
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode,
      },
      actedBy,
    );

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);
    const stepOrder = currentStep?.currentStepOrder ?? form.currentStepOrder;
    const actionLabel = type === "WITHDRAW" ? "Withdrawn" : "Cancelled";
    const comment = `[${actionLabel}] ${reason.trim()}`;

    const isExpat = Boolean(
      candidate.isExpat || form.candidateType === CandidateType.EXPAT,
    );
    const requiredApproverRole = getRequiredApproverForCancel(actedBy.role, isExpat);

    if (requiredApproverRole) {
      const existingPending =
        await this.cancelOrWithdrawRepository.findPendingByFormId(candidateId);
      if (existingPending) {
        throw new ErrorHandler(
          "A cancellation/withdrawal request is already pending approval for this candidate.",
          409,
        );
      }

      await this.cancelOrWithdrawRepository.createRequest(
        candidateId,
        actedBy.id,
        reason.trim(),
        type === "WITHDRAW" ? CancelOrWithdrawType.WITHDRAW : CancelOrWithdrawType.CANCEL,
      );

      let approverLabel = "Division Head";
      let redirectUrl = "/division-head/cancel-withdraw-approvals";
      if (requiredApproverRole === Role.VISA_TEAM_HEAD) {
        approverLabel = "Visa Head";
        redirectUrl = "/visa/team-head/cancel-withdraw-approvals";
      } else if (requiredApproverRole === Role.ONBOARDING_HEAD) {
        approverLabel = "Onboarding Head";
        redirectUrl = "/onboarding/cancel-withdraw-approvals";
      }

      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder,
        role: actedBy.role,
        action: ApprovalAction.PENDING,
        actedBy: actedBy.id,
        comment: `[${actionLabel} requested] ${reason.trim()} — pending ${approverLabel} approval.`,
      });

      // 1. Notify the required approver
      await this.appNotificationService.notifyRole(requiredApproverRole, {
        title: `${actionLabel} Approval Required`,
        message: `${candidate.fullName}'s ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} request requires your approval.`,
        candidateId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_CANCEL_OR_WITHDRAW_REQUESTED",
        redirectUrl,
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      // 2. Notify informed teams based on rule requirements
      if (
        actedBy.role === Role.DIVISION_ER ||
        actedBy.role === Role.HRBP ||
        actedBy.role === Role.HRBP_HEAD
      ) {
        // Division ER initiates:
        // Visa Head / Onboarding Team / HRBP to be notified based on application type
        if (isExpat) {
          await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
            title: `Candidate ${actionLabel} Requested`,
            message: `Division ER has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for expat candidate ${candidate.fullName} (pending Division Head approval).`,
            candidateId,
            candidateName: candidate.fullName,
            event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
            divisionCode: candidate.divisionCode,
            subdivisionCode: candidate.subdivisionCode ?? undefined,
          });
          await this.appNotificationService.notifyRole(Role.VISA_TEAM, {
            title: `Candidate ${actionLabel} Requested`,
            message: `Division ER has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for expat candidate ${candidate.fullName} (pending Division Head approval).`,
            candidateId,
            candidateName: candidate.fullName,
            event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
            divisionCode: candidate.divisionCode,
            subdivisionCode: candidate.subdivisionCode ?? undefined,
          });
        } else {
          for (const onbRole of [
            Role.ONBOARDING_HEAD,
            Role.ONBOARDING_APPROVER,
            Role.ONBOARDING_REVIEWER,
          ]) {
            await this.appNotificationService.notifyRole(onbRole, {
              title: `Candidate ${actionLabel} Requested`,
              message: `Division ER has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for local candidate ${candidate.fullName} (pending Division Head approval).`,
              candidateId,
              candidateName: candidate.fullName,
              event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
              divisionCode: candidate.divisionCode,
              subdivisionCode: candidate.subdivisionCode ?? undefined,
            });
          }
        }
        await this.appNotificationService.notifyRole(Role.HRBP, {
          title: `Candidate ${actionLabel} Requested`,
          message: `Division ER has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for candidate ${candidate.fullName} (pending Division Head approval).`,
          candidateId,
          candidateName: candidate.fullName,
          event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
        });
      } else if (actedBy.role === Role.DIVISION_HEAD) {
        // Division Head initiates:
        if (isExpat) {
          // Inform Visa Team & HRBP
          await this.appNotificationService.notifyRole(Role.VISA_TEAM, {
            title: `Candidate ${actionLabel} Requested`,
            message: `Division Head has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for expat candidate ${candidate.fullName} (pending Visa Head approval).`,
            candidateId,
            candidateName: candidate.fullName,
            event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
            divisionCode: candidate.divisionCode,
            subdivisionCode: candidate.subdivisionCode ?? undefined,
          });
          await this.appNotificationService.notifyRole(Role.HRBP, {
            title: `Candidate ${actionLabel} Requested`,
            message: `Division Head has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for expat candidate ${candidate.fullName} (pending Visa Head approval).`,
            candidateId,
            candidateName: candidate.fullName,
            event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
            divisionCode: candidate.divisionCode,
            subdivisionCode: candidate.subdivisionCode ?? undefined,
          });
        } else {
          // Inform Onboarding Team & HRBP
          for (const onbRole of [Role.ONBOARDING_APPROVER, Role.ONBOARDING_REVIEWER]) {
            await this.appNotificationService.notifyRole(onbRole, {
              title: `Candidate ${actionLabel} Requested`,
              message: `Division Head has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for local candidate ${candidate.fullName} (pending Onboarding Head approval).`,
              candidateId,
              candidateName: candidate.fullName,
              event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
              divisionCode: candidate.divisionCode,
              subdivisionCode: candidate.subdivisionCode ?? undefined,
            });
          }
          await this.appNotificationService.notifyRole(Role.HRBP, {
            title: `Candidate ${actionLabel} Requested`,
            message: `Division Head has requested ${type === "WITHDRAW" ? "withdrawal" : "cancellation"} for local candidate ${candidate.fullName} (pending Onboarding Head approval).`,
            candidateId,
            candidateName: candidate.fullName,
            event: "CANDIDATE_CANCEL_OR_WITHDRAW_INFORMED",
            divisionCode: candidate.divisionCode,
            subdivisionCode: candidate.subdivisionCode ?? undefined,
          });
        }
      }

      return {
        candidateId,
        status: form.status,
        type,
        message: `${actionLabel} request submitted. Pending ${approverLabel} approval.`,
      };
    }

    await prisma.$transaction(async (tx) => {
      const txClient = tx as unknown as Prisma.TransactionClient;

      // await this.workflowRepository.removePendingApprovalTransactions(
      //   candidateId,
      //   txClient,
      // );

      if (isExpat) {
        await this.leWorkOrderService.handleCandidateCancelOrWithdraw(
          candidateId,
          txClient,
        );
        await this.hcuWorkOrderService.handleCandidateCancelOrWithdraw(
          candidateId,
          txClient,
        );
        await this.rvWorkOrderService.handleCandidateCancelOrWithdraw(
          candidateId,
          txClient,
        );
      }

      await this.workflowRepository.updateFormStatus(
        candidateId,
        OnboardingStatus.CANCELLED,
        txClient,
      );

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidateId,
          stepOrder,
          role: actedBy.role,
          action: ApprovalAction.CANCELLED,
          actedBy: actedBy.id,
          comment,
        },
        txClient,
      );

      const cancelTimestamp = Date.now();
      const tagged = tagUniqueFields(
        {
          nicOrPassport: candidate.nicOrPassport,
          email: candidate.email,
          contactNumber: candidate.contactNumber,
          tinNumber: candidate.tinNumber,
          employeeId: candidate.employeeId,
        },
        type,
        cancelTimestamp,
      );

      // 1. Tag Candidate unique columns and inactivate candidate
      await txClient.candidate.update({
        where: { id: candidateId },
        data: {
          ...tagged,
          activeCarder: false,
        },
      });

      // 2. Tag Employee unique columns if employee record exists and inactivate employee
      const existingEmployee = await txClient.employee.findFirst({
        where: {
          OR: [
            { id: candidateId },
            { candidateId },
            { nicOrPassport: candidate.nicOrPassport },
          ],
        },
      });

      if (existingEmployee) {
        const taggedEmployee = tagUniqueFields(
          {
            nicOrPassport: existingEmployee.nicOrPassport,
            email: existingEmployee.email,
            contactNumber: existingEmployee.contactNumber,
            tinNumber: existingEmployee.tinNumber,
            employeeId: existingEmployee.employeeId,
          },
          type,
          cancelTimestamp,
        );

        await txClient.employee.update({
          where: { id: existingEmployee.id },
          data: {
            ...taggedEmployee,
            activeCarder: false,
            dateOfInactive: new Date(),
            reasonForInactive: type === "WITHDRAW" ? "WITHDRAWN" : "CANCELLED",
          },
        });
      } else {
        await txClient.employee.updateMany({
          where: { OR: [{ id: candidateId }, { candidateId }] },
          data: {
            ...tagged,
            activeCarder: false,
            dateOfInactive: new Date(),
            reasonForInactive: type === "WITHDRAW" ? "WITHDRAWN" : "CANCELLED",
          },
        });
      }

      // 3. Tag User email and deactivate user account
      await txClient.user.updateMany({
        where: { email: candidate.email },
        data: {
          email: tagged.email,
          isActive: false,
        },
      });
    });

    return {
      candidateId,
      status: OnboardingStatus.CANCELLED,
      type,
      message: `Candidate ${type === "WITHDRAW" ? "withdrawn" : "cancelled"} successfully`,
    };
  }

  /** List pending cancel/withdraw requests for the current user's role. */
  async getPendingCancelOrWithdrawApprovals(
    userId: string,
    role: Role = Role.DIVISION_HEAD,
    params?: { page?: number; limit?: number; category?: "REOPEN" | "CANCEL_WITHDRAW" },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const category = params?.category;

    let result: { requests: any[]; totalCount: number };

    if (role === Role.DIVISION_HEAD) {
      const { productCodes, lobCodes } =
        await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(userId);
      result = await this.cancelOrWithdrawRepository.getPendingForDivisions(
        productCodes ?? [],
        lobCodes ?? [],
        { page, limit, category },
      );
    } else if (role === Role.VISA_TEAM_HEAD) {
      result = await this.cancelOrWithdrawRepository.getPendingForVisaHead({ page, limit, category });
    } else if (role === Role.ONBOARDING_HEAD || role === Role.ONBOARDING_APPROVER) {
      result = await this.cancelOrWithdrawRepository.getPendingForOnboardingHead({ page, limit, category });
    } else if (role === Role.SUPER_ADMIN) {
      result = await this.cancelOrWithdrawRepository.getPendingForSuperAdmin({ page, limit, category });
    } else {
      result = { requests: [], totalCount: 0 };
    }

    return {
      requests: result.requests,
      pagination: {
        page,
        limit,
        totalCount: result.totalCount,
        totalPages: Math.ceil(result.totalCount / limit) || 1,
      },
    };
  }

  /**
   * Approve or reject a pending cancel/withdraw request.
   * Authorization:
   * - Division ER / HRBP request -> Division Head approval
   * - Division Head request (Expat) -> Visa Head approval
   * - Division Head request (Local) -> Onboarding Head approval
   * - Super Admin can act on any request.
   */
  async actOnCancelOrWithdrawApproval(
    requestId: string,
    action: "APPROVE" | "REJECT",
    actedBy: { id: string; role: Role },
    comment?: string,
  ) {
    const request = await this.cancelOrWithdrawRepository.findForAction(requestId);
    if (!request) {
      throw new ErrorHandler("Cancellation/withdrawal request not found", 404);
    }
    if (request.status !== CancelOrWithdrawRequestStatus.PENDING) {
      throw new ErrorHandler("This request has already been resolved", 409);
    }

    const candidate = await this.candidateRepository.findById(request.formId);
    if (!candidate || candidate.isDeleted) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const isReopen =
      request.form.status === OnboardingStatus.CANCELLED ||
      request.reason.startsWith("[REOPEN]");

    const requesterRole = (request.requestedByUser?.userRoles?.[0]?.role?.name ||
      request.requestedByUser?.role) as Role | undefined;
    const isExpat = Boolean(
      candidate.isExpat || request.form.candidateType === CandidateType.EXPAT,
    );

    const isDhApproved = Boolean(request.comment?.includes("[DH_APPROVED]"));
    const isReopenPendingDivisionHead =
      isReopen && requesterRole === Role.DIVISION_ER && !isDhApproved;

    const requiredApprover = isReopen
      ? isReopenPendingDivisionHead
        ? Role.DIVISION_HEAD
        : isExpat
          ? Role.VISA_TEAM_HEAD
          : Role.ONBOARDING_HEAD
      : requesterRole
        ? getRequiredApproverForCancel(requesterRole, isExpat)
        : Role.DIVISION_HEAD;

    const isAuthorized =
      actedBy.role === Role.SUPER_ADMIN ||
      actedBy.role === requiredApprover ||
      (requiredApprover === Role.ONBOARDING_HEAD &&
        (actedBy.role === Role.ONBOARDING_APPROVER || actedBy.role === Role.ONBOARDING_HEAD));

    if (!isAuthorized) {
      throw new ErrorHandler(
        `Only ${requiredApprover} can act on this request`,
        403,
      );
    }

    if (actedBy.role === Role.DIVISION_HEAD) {
      const { productCodes, lobCodes } =
        await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(actedBy.id);
      if (!(productCodes ?? []).includes(candidate.divisionCode)) {
        throw new ErrorHandler("You are not authorized for this division", 403);
      }
      if (
        candidate.subdivisionCode &&
        lobCodes?.length &&
        !lobCodes.includes(candidate.subdivisionCode)
      ) {
        throw new ErrorHandler(
          "You are not authorized for this subdivision",
          403,
        );
      }
    }

    const actionLabel = request.type === "WITHDRAW" ? "Withdrawn" : "Cancelled";
    const approverTitle =
      actedBy.role === Role.VISA_TEAM_HEAD
        ? "Visa Head"
        : actedBy.role === Role.ONBOARDING_HEAD || actedBy.role === Role.ONBOARDING_APPROVER
          ? "Onboarding Head"
          : "Division Head";

    // =========================================================================
    // REOPEN REQUEST HANDLING
    // =========================================================================
    if (isReopen) {
      // Step 1: Reopen requested by Division ER and acted upon by Division Head
      if (
        isReopenPendingDivisionHead &&
        (actedBy.role === Role.DIVISION_HEAD || actedBy.role === Role.SUPER_ADMIN)
      ) {
        if (action === "REJECT") {
          await prisma.$transaction(async (tx) => {
            const txClient = tx as unknown as Prisma.TransactionClient;
            await this.cancelOrWithdrawRepository.reject(
              requestId,
              actedBy.id,
              comment,
              txClient,
            );
            await this.workflowRepository.createTimelineEntry(
              {
                formId: request.formId,
                stepOrder: request.form.currentStepOrder,
                role: actedBy.role,
                action: ApprovalAction.REJECTED,
                actedBy: actedBy.id,
                comment: comment
                  ? `Reopen request rejected by Division Head. ${comment.trim()}`
                  : `Reopen request rejected by Division Head.`,
              },
              txClient,
            );
          });

          await this.appNotificationService.notifyUserById(request.requestedBy, {
            title: "Candidate Reopen Request Rejected",
            message: `Division Head has rejected your request to reopen the application for ${candidate.fullName}.${comment ? ` Reason: ${comment}` : ""}`,
            candidateId: request.formId,
            candidateName: candidate.fullName,
            event: "CANDIDATE_REOPEN_REJECTED",
            divisionCode: candidate.divisionCode,
          });

          return {
            requestId,
            candidateId: request.formId,
            status: OnboardingStatus.CANCELLED,
            type: request.type,
            action: "REJECT",
            message: "Reopen request rejected by Division Head",
          };
        }

        // Division Head APPROVES Step 1: Forward to Visa Team Head (Expat) or Onboarding Head (Local)
        const nextApproverRole = isExpat ? Role.VISA_TEAM_HEAD : Role.ONBOARDING_HEAD;
        const nextApproverTitle = isExpat ? "Visa Team Head" : "Onboarding Team Head";
        const redirectUrl = isExpat
          ? "/visa/team-head/reopen-approvals"
          : "/onboarding/reopen-approvals";

        await prisma.$transaction(async (tx) => {
          const txClient = tx as unknown as Prisma.TransactionClient;
          await this.cancelOrWithdrawRepository.approveByDivisionHead(
            requestId,
            actedBy.id,
            comment,
            txClient,
          );
          await this.workflowRepository.createTimelineEntry(
            {
              formId: request.formId,
              stepOrder: request.form.currentStepOrder,
              role: actedBy.role,
              action: ApprovalAction.APPROVED,
              actedBy: actedBy.id,
              comment: comment
                ? `[Reopen approved by Division Head] ${comment.trim()} — forwarded to ${nextApproverTitle} for final approval.`
                : `[Reopen approved by Division Head] Forwarded to ${nextApproverTitle} for final approval.`,
            },
            txClient,
          );
        });

        // Notify final approver
        await this.appNotificationService.notifyRole(nextApproverRole, {
          title: "Application Reopen Approval Required",
          message: `Division Head has approved reopening the application for ${candidate.fullName}. Your final approval is required.`,
          candidateId: request.formId,
          candidateName: candidate.fullName,
          event: "CANDIDATE_REOPEN_REQUESTED",
          redirectUrl,
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
        });

        // Notify Division ER
        await this.appNotificationService.notifyUserById(request.requestedBy, {
          title: "Reopen Request Approved by Division Head",
          message: `Division Head has approved your reopen request for ${candidate.fullName}. It is now forwarded to ${nextApproverTitle} for final approval.`,
          candidateId: request.formId,
          candidateName: candidate.fullName,
          event: "CANDIDATE_REOPEN_FORWARDED",
          divisionCode: candidate.divisionCode,
        });

        // Notify HRBP
        await this.appNotificationService.notifyRole(Role.HRBP, {
          title: "Reopen Request Forwarded",
          message: `Division Head has approved reopening the application for ${candidate.fullName} (pending ${nextApproverTitle} final approval).`,
          candidateId: request.formId,
          candidateName: candidate.fullName,
          event: "CANDIDATE_REOPEN_FORWARDED",
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
        });

        return {
          requestId,
          candidateId: request.formId,
          status: "PENDING_FINAL_APPROVAL",
          approver: nextApproverTitle,
          message: `Reopen request approved by Division Head. Forwarded to ${nextApproverTitle} for final approval.`,
        };
      }

      // Step 2 / Final Approval (by Visa Team Head or Onboarding Head)
      if (action === "REJECT") {
        await prisma.$transaction(async (tx) => {
          const txClient = tx as unknown as Prisma.TransactionClient;
          await this.cancelOrWithdrawRepository.reject(
            requestId,
            actedBy.id,
            comment,
            txClient,
          );
          await this.workflowRepository.createTimelineEntry(
            {
              formId: request.formId,
              stepOrder: request.form.currentStepOrder,
              role: actedBy.role,
              action: ApprovalAction.REJECTED,
              actedBy: actedBy.id,
              comment: comment
                ? `Reopen request rejected by ${approverTitle}. ${comment.trim()}`
                : `Reopen request rejected by ${approverTitle}.`,
            },
            txClient,
          );
        });

        await this.appNotificationService.notifyUserById(request.requestedBy, {
          title: "Candidate Reopen Request Rejected",
          message: `${approverTitle} has rejected your request to reopen the application for ${candidate.fullName}.${comment ? ` Reason: ${comment}` : ""}`,
          candidateId: request.formId,
          candidateName: candidate.fullName,
          event: "CANDIDATE_REOPEN_REJECTED",
          divisionCode: candidate.divisionCode,
        });

        if (requesterRole === Role.DIVISION_ER) {
          await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
            title: "Candidate Reopen Request Rejected",
            message: `${approverTitle} has rejected the request to reopen the application for ${candidate.fullName}.${comment ? ` Reason: ${comment}` : ""}`,
            candidateId: request.formId,
            candidateName: candidate.fullName,
            event: "CANDIDATE_REOPEN_REJECTED",
            divisionCode: candidate.divisionCode,
            subdivisionCode: candidate.subdivisionCode ?? undefined,
          });
        }

        return {
          requestId,
          candidateId: request.formId,
          status: OnboardingStatus.CANCELLED,
          type: request.type,
          action: "REJECT",
          message: `Reopen request rejected by ${approverTitle}`,
        };
      }

      // Reopen APPROVE: re-check the point of no return (a request may have been
      // submitted before the guard existed), then execute restore logic
      await this.assertRestoreAllowed(candidate, request.form, "REOPEN_APPROVAL");

      const hasCancelTag =
        isTaggedCancelWithdraw(candidate.nicOrPassport) ||
        isTaggedCancelWithdraw(candidate.email) ||
        isTaggedCancelWithdraw(candidate.contactNumber) ||
        isTaggedCancelWithdraw(candidate.tinNumber) ||
        isTaggedCancelWithdraw(candidate.employeeId);

      const original = untagUniqueFields({
        nicOrPassport: candidate.nicOrPassport,
        email: candidate.email,
        contactNumber: candidate.contactNumber,
        tinNumber: candidate.tinNumber,
        employeeId: candidate.employeeId,
      });

      if (hasCancelTag) {
        await this.assertNoUniqueCollisions(candidate.id, original);
      }

      await prisma.$transaction(async (tx) => {
        const txClient = tx as unknown as Prisma.TransactionClient;

        await this.cancelOrWithdrawRepository.approve(
          requestId,
          actedBy.id,
          txClient,
        );

        // Restore tagged credentials and reactivate candidate, employee and user login
        await this.candidateRestoreRepository.restoreCredentials(
          request.formId,
          txClient,
        );

        // Check if the candidate had already completed onboarding (APPROVED) before cancellation
        const lastNonCancelTx = await txClient.approvalTransaction.findFirst({
          where: {
            formId: request.formId,
            NOT: [
              { action: ApprovalAction.CANCELLED },
              { comment: { contains: "[Cancelled" } },
              { comment: { contains: "[Withdrawn" } },
              { comment: { contains: "[Reopen" } },
            ],
          },
          orderBy: { actedAt: "desc" },
        });

        const workflowSteps = await txClient.workflowStep.findMany({
          where: { workflowId: request.form.workflowId },
          orderBy: { stepOrder: "desc" },
          take: 1,
        });
        const maxStepOrder = workflowSteps[0]?.stepOrder ?? request.form.currentStepOrder;
        const wasApprovedBeforeCancel =
          lastNonCancelTx?.action === ApprovalAction.APPROVED &&
          request.form.currentStepOrder >= maxStepOrder;

        if (wasApprovedBeforeCancel) {
          await txClient.onboardingForm.update({
            where: { id: request.formId },
            data: { status: OnboardingStatus.APPROVED },
          });

          await this.workflowRepository.createTimelineEntry(
            {
              formId: request.formId,
              stepOrder: request.form.currentStepOrder,
              role: actedBy.role,
              action: ApprovalAction.RESUBMITTED,
              actedBy: actedBy.id,
              comment: `[Reopened] Candidate application reopened and restored to APPROVED status by ${approverTitle}.${comment ? ` Note: ${comment.trim()}` : ""}`,
            },
            txClient,
          );
        } else {
          await this.workflowRepository.reactivateFormInProgress(
            request.formId,
            txClient,
          );

          await this.workflowRepository.createTimelineEntry(
            {
              formId: request.formId,
              stepOrder: request.form.currentStepOrder,
              role: actedBy.role,
              action: ApprovalAction.RESUBMITTED,
              actedBy: actedBy.id,
              comment: `[Reopened] Candidate application reopened and resumed by ${approverTitle}.${comment ? ` Note: ${comment.trim()}` : ""}`,
            },
            txClient,
          );

          // Route the reopened form back to the last active onboarding step before cancellation/withdrawal
          const resumedStep = await this.workflowRepository.getWorkFlowStepByCurrentStep(
            request.form.currentStepOrder,
            request.form.workflowId,
            txClient,
          );
          let resumedRole = resumedStep?.role;
          if (!resumedRole) {
            const lastNormalPending = await txClient.approvalTransaction.findFirst({
              where: {
                formId: request.formId,
                action: ApprovalAction.PENDING,
                NOT: [
                  { comment: { contains: "[Cancelled" } },
                  { comment: { contains: "[Withdrawn" } },
                  { comment: { contains: "[Reopen" } },
                ],
              },
              orderBy: { actedAt: "desc" },
            });
            resumedRole = lastNormalPending?.role;
          }

          if (resumedRole) {
            await this.workflowRepository.createTimelineEntry(
              {
                formId: request.formId,
                stepOrder: request.form.currentStepOrder,
                role: resumedRole,
                action: ApprovalAction.PENDING,
                actedBy: actedBy.id,
                comment: `Application reopened — resumed at Step ${request.form.currentStepOrder} (${resumedRole}).`,
              },
              txClient,
            );
          }
        }
      });

      // Direct notification to requester
      await this.appNotificationService.notifyUserById(request.requestedBy, {
        title: "Candidate Reopen Approved",
        message: `Your request to reopen the application for ${candidate.fullName} has been approved by ${approverTitle}.`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_REOPEN_APPROVED",
        divisionCode: candidate.divisionCode,
      });

      // Notify division roles
      await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
        title: "Candidate Application Reopened",
        message: `${candidate.fullName}'s application has been reopened and resumed by ${approverTitle}.`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_RESTORED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });
      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: "Candidate Application Reopened",
        message: `${candidate.fullName}'s application has been reopened and resumed by ${approverTitle}.`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_RESTORED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });
      await this.appNotificationService.notifyRole(Role.HRBP, {
        title: "Candidate Application Reopened",
        message: `${candidate.fullName}'s application has been reopened and resumed by ${approverTitle}.`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_RESTORED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      return {
        requestId,
        candidateId: request.formId,
        status: OnboardingStatus.IN_PROGRESS,
        type: request.type,
        action: "APPROVE",
        message: `Candidate application reopened and resumed successfully by ${approverTitle}`,
      };
    }

    if (action === "REJECT") {
      await prisma.$transaction(async (tx) => {
        const txClient = tx as unknown as Prisma.TransactionClient;

        await this.cancelOrWithdrawRepository.reject(
          requestId,
          actedBy.id,
          comment,
          txClient,
        );

        await this.workflowRepository.createApprovalTransaction(
          {
            formId: request.formId,
            stepOrder: request.form.currentStepOrder,
            role: actedBy.role,
            action: ApprovalAction.REJECTED,
            actedBy: actedBy.id,
            comment: comment
              ? `${actionLabel} request rejected by ${approverTitle}. ${comment}`
              : `${actionLabel} request rejected by ${approverTitle}.`,
          },
          txClient,
        );
      });

      // Direct notification to requester
      await this.appNotificationService.notifyUserById(request.requestedBy, {
        title: `Candidate ${actionLabel} Rejected`,
        message: `${approverTitle} has rejected your ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} request for candidate ${candidate.fullName}. ${comment ? `Reason: ${comment}` : ""}`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_CANCEL_OR_WITHDRAW_REJECTED",
        divisionCode: candidate.divisionCode,
      });

      // Notify requester and relevant roles
      if (requesterRole === Role.DIVISION_HEAD) {
        await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
          title: `Candidate ${actionLabel} Rejected`,
          message: `${approverTitle} has rejected the ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} request for candidate ${candidate.fullName}. ${comment ? `Reason: ${comment}` : ""}`,
          candidateId: request.formId,
          candidateName: candidate.fullName,
          event: "CANDIDATE_CANCEL_OR_WITHDRAW_REJECTED",
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
        });
      }
      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: `Candidate ${actionLabel} Rejected`,
        message: `${approverTitle} has rejected the ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} request for candidate ${candidate.fullName}. ${comment ? `Reason: ${comment}` : ""}`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_CANCEL_OR_WITHDRAW_REJECTED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });
      await this.appNotificationService.notifyRole(Role.HRBP, {
        title: `Candidate ${actionLabel} Rejected`,
        message: `${approverTitle} has rejected the ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} request for candidate ${candidate.fullName}. ${comment ? `Reason: ${comment}` : ""}`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_CANCEL_OR_WITHDRAW_REJECTED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      return {
        requestId,
        candidateId: request.formId,
        message: `${actionLabel} request rejected.`,
      };
    }

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(request.formId);
    const stepOrder = currentStep?.currentStepOrder ?? request.form.currentStepOrder;

    await prisma.$transaction(async (tx) => {
      const txClient = tx as unknown as Prisma.TransactionClient;

      if (isExpat) {
        await this.leWorkOrderService.handleCandidateCancelOrWithdraw(
          request.formId,
          txClient,
        );
        await this.hcuWorkOrderService.handleCandidateCancelOrWithdraw(
          request.formId,
          txClient,
        );
        await this.rvWorkOrderService.handleCandidateCancelOrWithdraw(
          request.formId,
          txClient,
        );
      }

      await this.workflowRepository.updateFormStatus(
        request.formId,
        OnboardingStatus.CANCELLED,
        txClient,
      );

      await this.cancelOrWithdrawRepository.approve(requestId, actedBy.id, txClient);

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: request.formId,
          stepOrder,
          role: actedBy.role,
          action: ApprovalAction.CANCELLED,
          actedBy: actedBy.id,
          comment: `[${actionLabel}] ${request.reason} (approved by ${approverTitle})`,
        },
        txClient,
      );

      const cancelTimestamp = Date.now();
      const tagged = tagUniqueFields(
        {
          nicOrPassport: candidate.nicOrPassport,
          email: candidate.email,
          contactNumber: candidate.contactNumber,
          tinNumber: candidate.tinNumber,
          employeeId: candidate.employeeId,
        },
        request.type,
        cancelTimestamp,
      );

      // 1. Tag Candidate unique columns and inactivate candidate
      await txClient.candidate.update({
        where: { id: request.formId },
        data: {
          ...tagged,
          activeCarder: false,
        },
      });

      // 2. Tag Employee unique columns if employee record exists and inactivate employee
      const existingEmployee = await txClient.employee.findFirst({
        where: {
          OR: [
            { id: request.formId },
            { candidateId: request.formId },
            { nicOrPassport: candidate.nicOrPassport },
          ],
        },
      });

      if (existingEmployee) {
        const taggedEmployee = tagUniqueFields(
          {
            nicOrPassport: existingEmployee.nicOrPassport,
            email: existingEmployee.email,
            contactNumber: existingEmployee.contactNumber,
            tinNumber: existingEmployee.tinNumber,
            employeeId: existingEmployee.employeeId,
          },
          request.type,
          cancelTimestamp,
        );

        await txClient.employee.update({
          where: { id: existingEmployee.id },
          data: {
            ...taggedEmployee,
            activeCarder: false,
            dateOfInactive: new Date(),
            reasonForInactive: request.type === "WITHDRAW" ? "WITHDRAWN" : "CANCELLED",
          },
        });
      } else {
        await txClient.employee.updateMany({
          where: { OR: [{ id: request.formId }, { candidateId: request.formId }] },
          data: {
            ...tagged,
            activeCarder: false,
            dateOfInactive: new Date(),
            reasonForInactive: request.type === "WITHDRAW" ? "WITHDRAWN" : "CANCELLED",
          },
        });
      }

      // 3. Tag User email and deactivate user account
      await txClient.user.updateMany({
        where: { email: candidate.email },
        data: {
          email: tagged.email,
          isActive: false,
        },
      });
    });

    // Direct notification to requester
    await this.appNotificationService.notifyUserById(request.requestedBy, {
      title: `Candidate ${actionLabel} Approved`,
      message: `Your ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} request for candidate ${candidate.fullName} has been approved by ${approverTitle}.`,
      candidateId: request.formId,
      candidateName: candidate.fullName,
      event: "CANDIDATE_CANCEL_OR_WITHDRAW_COMPLETED",
      divisionCode: candidate.divisionCode,
    });

    // Notify parties of completed withdrawal approval
    if (isExpat) {
      await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: `Candidate ${actionLabel} Approved`,
        message: `${candidate.fullName}'s ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} has been approved by ${approverTitle}.`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_CANCEL_OR_WITHDRAW_COMPLETED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });
      await this.appNotificationService.notifyRole(Role.VISA_TEAM, {
        title: `Candidate ${actionLabel} Approved`,
        message: `${candidate.fullName}'s ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} has been approved by ${approverTitle}.`,
        candidateId: request.formId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_CANCEL_OR_WITHDRAW_COMPLETED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });
    } else {
      for (const onbRole of [
        Role.ONBOARDING_HEAD,
        Role.ONBOARDING_APPROVER,
        Role.ONBOARDING_REVIEWER,
      ]) {
        await this.appNotificationService.notifyRole(onbRole, {
          title: `Candidate ${actionLabel} Approved`,
          message: `${candidate.fullName}'s ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} has been approved by ${approverTitle}.`,
          candidateId: request.formId,
          candidateName: candidate.fullName,
          event: "CANDIDATE_CANCEL_OR_WITHDRAW_COMPLETED",
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
        });
      }
    }
    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: `Candidate ${actionLabel} Approved`,
      message: `${candidate.fullName}'s ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} has been approved by ${approverTitle}.`,
      candidateId: request.formId,
      candidateName: candidate.fullName,
      event: "CANDIDATE_CANCEL_OR_WITHDRAW_COMPLETED",
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });
    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: `Candidate ${actionLabel} Approved`,
      message: `${candidate.fullName}'s ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} has been approved by ${approverTitle}.`,
      candidateId: request.formId,
      candidateName: candidate.fullName,
      event: "CANDIDATE_CANCEL_OR_WITHDRAW_COMPLETED",
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });
    await this.appNotificationService.notifyRole(Role.HRBP, {
      title: `Candidate ${actionLabel} Approved`,
      message: `${candidate.fullName}'s ${request.type === "WITHDRAW" ? "withdrawal" : "cancellation"} has been approved by ${approverTitle}.`,
      candidateId: request.formId,
      candidateName: candidate.fullName,
      event: "CANDIDATE_CANCEL_OR_WITHDRAW_COMPLETED",
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });

    return {
      candidateId: request.formId,
      status: OnboardingStatus.CANCELLED,
      type: request.type,
      message: `Candidate ${request.type === "WITHDRAW" ? "withdrawn" : "cancelled"} successfully`,
    };
  }

  /**
   * Point-of-no-return check for restore and reopen (PP-725, PP-1354): after the
   * Offer Letter (local) or LE (expat) has been issued, the Re-Onboarding approval
   * flow must be used instead of a direct restore.
   */
  private async assertRestoreAllowed(
    candidate: { id: string; isExpat?: boolean | null; isLeVisaIssued?: boolean | null },
    form: { candidateType?: string | null },
    mode: "DIRECT" | "REOPEN_APPROVAL",
  ) {
    const isExpat = Boolean(
      candidate.isExpat || form.candidateType === CandidateType.EXPAT,
    );
    const reason = getRestoreBlockReason({
      mode,
      isExpat,
      hasLocalOfferLetter: isExpat
        ? false
        : await this.candidateRepository.hasOfferLetterGenerated(candidate.id, false),
      isLeVisaIssued: Boolean(candidate.isLeVisaIssued),
      hasPendingReOnboarding: Boolean(
        await this.candidateReOnboardingRepository.findPendingEvent(candidate.id),
      ),
    });
    if (reason) throw new ErrorHandler(reason, 400);
  }

  /**
   * Pre-flight collision checks across Candidate, Employee, and User tables
   * to ensure restored credentials will not violate unique constraints.
   */
  private async assertNoUniqueCollisions(
    candidateId: string,
    original: {
      nicOrPassport: string;
      email: string;
      contactNumber: string;
      tinNumber?: string | null;
      employeeId?: string | null;
    },
  ) {
    await this.candidateRestoreRepository.assertNoUniqueCollisions(
      candidateId,
      original,
    );
  }

  /**
   * Submit a reopen request for a withdrawn application.
   * Can be initiated by Division ER or Division Head.
   * Routed for approval to:
   * - Visa Team Head, for Expat
   * - Onboarding Team Head, for Local
   */
  async reopenCandidate(
    candidateId: string,
    reason: string,
    actedBy: { id: string; role: Role; email?: string },
  ): Promise<{ candidateId: string; status: string; approver?: string; message: string }> {
    if (actedBy.role === Role.SUPER_ADMIN) {
      return this.restoreCandidate(candidateId, actedBy, { reason });
    }

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!reason || !reason.trim()) {
      throw new ErrorHandler("Remark/reason stating why the application is being reopened is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate || candidate.isDeleted) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    if (
      form.status !== OnboardingStatus.CANCELLED &&
      form.status !== OnboardingStatus.REJECTED
    ) {
      throw new ErrorHandler(
        `Only a withdrawn or cancelled application can be reopened (current status: ${form.status})`,
        400,
      );
    }

    await this.assertCancelOrWithdrawAccess(
      {
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode,
      },
      actedBy,
    );

    await this.assertRestoreAllowed(candidate, form, "REOPEN_APPROVAL");

    const isExpat = Boolean(
      candidate.isExpat || form.candidateType === CandidateType.EXPAT,
    );

    // Check if a reopen request is already pending
    const existingPending =
      await this.cancelOrWithdrawRepository.findPendingByFormId(candidateId);
    if (existingPending) {
      throw new ErrorHandler(
        "A reopen request is already pending approval for this candidate.",
        409,
      );
    }

    const isDivisionEr = actedBy.role === Role.DIVISION_ER;
    const requiredApproverRole = isDivisionEr
      ? Role.DIVISION_HEAD
      : isExpat
        ? Role.VISA_TEAM_HEAD
        : Role.ONBOARDING_HEAD;
    const approverLabel = isDivisionEr
      ? "Division Head"
      : isExpat
        ? "Visa Team Head"
        : "Onboarding Team Head";
    const redirectUrl = isDivisionEr
      ? "/division-head/reopen-approvals"
      : isExpat
        ? "/visa/team-head/reopen-approvals"
        : "/onboarding/reopen-approvals";

    await prisma.$transaction(async (tx) => {
      const txClient = tx as unknown as Prisma.TransactionClient;
      await this.cancelOrWithdrawRepository.createRequest(
        candidateId,
        actedBy.id,
        `[REOPEN] ${reason.trim()}`,
        CancelOrWithdrawType.WITHDRAW,
        txClient,
      );

      await this.workflowRepository.createTimelineEntry(
        {
          formId: candidateId,
          stepOrder: form.currentStepOrder,
          role: actedBy.role,
          action: ApprovalAction.RESUBMITTED,
          actedBy: actedBy.id,
          comment: isDivisionEr
            ? `[Reopen requested] ${reason.trim()} — pending Division Head approval (then ${isExpat ? "Visa Team Head" : "Onboarding Team Head"}).`
            : `[Reopen requested] ${reason.trim()} — pending ${approverLabel} approval.`,
        },
        txClient,
      );
    });

    if (isDivisionEr) {
      // 1. Notify Division Head of the candidate's division
      await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
        title: "Application Reopen Approval Required",
        message: `Division ER has requested to reopen the withdrawn application for ${candidate.fullName}. Your approval is required before forwarding to ${isExpat ? "Visa Team Head" : "Onboarding Team Head"}.`,
        candidateId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_REOPEN_REQUESTED",
        redirectUrl,
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      // 2. Notify HRBP
      await this.appNotificationService.notifyRole(Role.HRBP, {
        title: "Application Reopen Requested",
        message: `Division ER has requested to reopen the withdrawn application for ${candidate.fullName} (pending Division Head approval).`,
        candidateId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_REOPEN_REQUESTED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      return {
        candidateId,
        status: "PENDING_APPROVAL",
        approver: approverLabel,
        message: `Reopen request submitted successfully. Pending approval from Division Head.`,
      };
    } else {
      // Division Head requested: notify final approver directly
      await this.appNotificationService.notifyRole(requiredApproverRole, {
        title: "Application Reopen Approval Required",
        message: `Division Head has requested to reopen the withdrawn application for ${candidate.fullName}. Your approval is required.`,
        candidateId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_REOPEN_REQUESTED",
        redirectUrl,
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: "Application Reopen Requested",
        message: `Division Head has requested to reopen the withdrawn application for ${candidate.fullName} (pending ${approverLabel} approval).`,
        candidateId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_REOPEN_REQUESTED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      await this.appNotificationService.notifyRole(Role.HRBP, {
        title: "Application Reopen Requested",
        message: `Division Head has requested to reopen the withdrawn application for ${candidate.fullName} (pending ${approverLabel} approval).`,
        candidateId,
        candidateName: candidate.fullName,
        event: "CANDIDATE_REOPEN_REQUESTED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });

      return {
        candidateId,
        status: "PENDING_APPROVAL",
        approver: approverLabel,
        message: `Reopen request submitted successfully. Pending approval from ${approverLabel}.`,
      };
    }
  }

  /**
   * Restores a withdrawn/cancelled application and resumes it at the same
   * workflow step it was at before withdrawal.
   * If initiated by Division ER or Division Head, routes through reopen approval.
   * If initiated by Super Admin, restores directly.
   */
  async restoreCandidate(
    candidateId: string,
    actedBy: { id: string; role: Role; email?: string },
    options?: { reason?: string },
  ): Promise<{ candidateId: string; status: string; approver?: string; message: string }> {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    // Division ER or Division Head must submit a reopen request for approval
    if (
      actedBy.role === Role.DIVISION_ER ||
      actedBy.role === Role.DIVISION_HEAD
    ) {
      return this.reopenCandidate(
        candidateId,
        options?.reason || "Application reopen requested",
        actedBy,
      );
    }

    if (!DIRECT_RESTORE_ROLES.includes(actedBy.role)) {
      throw new ErrorHandler("You are not authorized to restore this application", 403);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate || candidate.isDeleted) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) {
      throw new ErrorHandler("Onboarding form not found", 404);
    }

    if (
      form.status !== OnboardingStatus.CANCELLED &&
      form.status !== OnboardingStatus.REJECTED
    ) {
      throw new ErrorHandler(
        "Only a cancelled or withdrawn application can be restored",
        400,
      );
    }

    // Onboarding Head is not part of the cancel/withdraw roles and is not division
    // scoped, so it skips that check; every other direct-restore role goes through it.
    if (actedBy.role !== Role.ONBOARDING_HEAD) {
      await this.assertCancelOrWithdrawAccess(
        {
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode,
        },
        actedBy,
      );
    }

    await this.assertRestoreAllowed(candidate, form, "DIRECT");

    const hasCancelTag =
      isTaggedCancelWithdraw(candidate.nicOrPassport) ||
      isTaggedCancelWithdraw(candidate.email) ||
      isTaggedCancelWithdraw(candidate.contactNumber) ||
      isTaggedCancelWithdraw(candidate.tinNumber) ||
      isTaggedCancelWithdraw(candidate.employeeId);

    // Extract original untagged credentials
    const original = untagUniqueFields({
      nicOrPassport: candidate.nicOrPassport,
      email: candidate.email,
      contactNumber: candidate.contactNumber,
      tinNumber: candidate.tinNumber,
      employeeId: candidate.employeeId,
    });

    if (hasCancelTag) {
      await this.assertNoUniqueCollisions(candidateId, original);
    }

    // =========================================================================
    // RESTORE TRANSACTION
    // =========================================================================
    await prisma.$transaction(async (tx) => {
      const txClient = tx as unknown as Prisma.TransactionClient;

      // Restore tagged credentials and reactivate candidate, employee and user login
      await this.candidateRestoreRepository.restoreCredentials(
        candidateId,
        txClient,
      );

      // 4. Auto-approve any pending reopen request so it doesn't linger in queues
      await txClient.candidateCancelOrWithdrawRequest.updateMany({
        where: {
          formId: candidateId,
          status: CancelOrWithdrawRequestStatus.PENDING,
          reason: { startsWith: "[REOPEN]" },
        },
        data: {
          status: CancelOrWithdrawRequestStatus.APPROVED,
          decidedBy: actedBy.id,
          decidedAt: new Date(),
          comment: `[Restored directly by ${actedBy.role}]`,
        },
      });

      await this.workflowRepository.reactivateFormInProgress(
        candidateId,
        txClient,
      );

      await this.workflowRepository.createTimelineEntry(
        {
          formId: candidateId,
          stepOrder: form.currentStepOrder,
          role: actedBy.role,
          action: ApprovalAction.RESUBMITTED,
          actedBy: actedBy.id,
          comment: `[Restored] Candidate application restored from ${form.status} status by ${actedBy.role}. Unique credentials restored.`,
        },
        txClient,
      );

      const resumedStep = await this.workflowRepository.getWorkFlowStepByCurrentStep(
        form.currentStepOrder,
        form.workflowId,
        txClient,
      );
      let resumedRole = resumedStep?.role;
      if (!resumedRole) {
        const lastNormalPending = await txClient.approvalTransaction.findFirst({
          where: {
            formId: candidateId,
            action: ApprovalAction.PENDING,
            NOT: [
              { comment: { contains: "[Cancelled" } },
              { comment: { contains: "[Withdrawn" } },
              { comment: { contains: "[Reopen" } },
            ],
          },
          orderBy: { actedAt: "desc" },
        });
        resumedRole = lastNormalPending?.role;
      }

      if (resumedRole) {
        await this.workflowRepository.createTimelineEntry(
          {
            formId: candidateId,
            stepOrder: form.currentStepOrder,
            role: resumedRole,
            action: ApprovalAction.PENDING,
            actedBy: actedBy.id,
            comment: `Application restored — resumed at Step ${form.currentStepOrder} (${resumedRole}).`,
          },
          txClient,
        );
      }
    });

    // Notify relevant division roles
    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: "Candidate Restored",
      message: `${candidate.fullName}'s application has been restored from ${form.status} status by ${actedBy.role}.`,
      candidateId,
      candidateName: candidate.fullName,
      event: "CANDIDATE_RESTORED",
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });
    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "Candidate Restored",
      message: `${candidate.fullName}'s application has been restored from ${form.status} status by ${actedBy.role}.`,
      candidateId,
      candidateName: candidate.fullName,
      event: "CANDIDATE_RESTORED",
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });
    await this.appNotificationService.notifyRole(Role.HRBP, {
      title: "Candidate Restored",
      message: `${candidate.fullName}'s application has been restored from ${form.status} status by ${actedBy.role}.`,
      candidateId,
      candidateName: candidate.fullName,
      event: "CANDIDATE_RESTORED",
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });

    return {
      candidateId,
      status: OnboardingStatus.IN_PROGRESS,
      message: "Candidate application restored successfully",
    };
  }

  /**
   * 🌐 Sync a candidate to CALM / WordPress LMS. Called on offer acceptance and
   * on "joined" for LOCAL candidates only; expats are synced when their PCEC
   * batch is generated (see PcecService).
   * Courses and group come from syncWordPressUser (course matrix +
   * assignMissingCourses + subdivision group). Nothing is hard-coded here.
   */
  async syncLocalCandidateToWordPress(candidateId: string) {
    try {
      const candidate: any =
        await this.candidateRepository.findById(candidateId);
      if (!candidate) return;

      const username =
        candidate.email.split("@")[0].replace(/\+/g, "_") + randomInt(1000);
      const password = generatePassword();

      let companyName = "";
      if (candidate.divisionCode) {
        const division = await prisma.divisions.findUnique({
          where: { productCode: candidate.divisionCode as string },
        });
        companyName = division?.companyName ?? "";
      }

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
        logger.warn("CALM sync finished with problems", {
          candidateId,
          errors: result.errors,
        });
      } else {
        logger.info("Synced candidate to WP", {
          candidateId,
          isNewUser: result.isNewUser,
        });
      }
    } catch (err: any) {
      logger.error("Failed to sync candidate to WordPress:", {
        candidateId,
        message: err?.message,
      });
      throw err;
    }
  }

  /**
   * Get all candidates who have accepted the offer (for onboarding reviewer).
   * Uses approval transactions to find who accepted (CANDIDATE APPROVED), then loads candidates and forms.
   * Supports pagination, search (name/email/designation), and status filter (all/confirmed/pending).
   */
  async getAllOfferAcceptedCandidates(
    userId: string,
    role: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      status?: "all" | "confirmed" | "pending";
      divisionCode?: string;
      subdivisionCode?: string;
      /** When true, return all matching rows (no pagination). Used for client-side filtering. */
      all?: boolean;
    },
  ) {
    if (role !== Role.ONBOARDING_REVIEWER) {
      throw new ErrorHandler(
        "Forbidden: this API is for onboarding reviewer only",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    const candidateIds =
      await this.workflowRepository.getFormIdsWhereCandidateAcceptedOffer();
    if (candidateIds.length === 0) {
      return {
        data: [],
        approvedOfferLettersBySubdivision: [],
        filterOptions: { divisions: [], subdivisions: [] },
        totalCount: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      };
    }

    const [candidates, forms] = await Promise.all([
      this.candidateRepository.getAllCandidatesByIds(candidateIds),
      this.workflowRepository.getLocalFormsByCandidateIds(candidateIds),
    ]);
    const formMap = new Map(forms.map((f) => [f.id, f]));

    const candidateIdList = candidates.map((c) => c.id);
    const [candidateLastTxs, reviewerLastTxs] = await Promise.all([
      this.workflowRepository.getLastApprovalTransactionPerFormByRole(
        candidateIdList,
        Role.CANDIDATE,
      ),
      this.workflowRepository.getLastApprovalTransactionPerFormByRole(
        candidateIdList,
        Role.ONBOARDING_REVIEWER,
      ),
    ]);
    const candidateTxByForm = new Map(
      candidateLastTxs.map((tx) => [tx.formId, tx]),
    );
    const reviewerTxByForm = new Map(
      reviewerLastTxs.map((tx) => [tx.formId, tx]),
    );

    // Once onboarding is confirmed, the joining date lives on the Employee
    // record (Employee.id === Candidate.id) — surface that instead of the
    // now-stale Candidate.joiningDate for confirmed rows.
    const confirmedIds = candidates
      .filter((c) => c.onBoardingReviewerConfirmed)
      .map((c) => c.id);
    const employeeJoiningDates =
      await this.employeeMasterDataRepository.findJoiningDatesByIds(
        confirmedIds,
      );
    const employeeJoiningDateMap = new Map(
      employeeJoiningDates.map((e) => [e.id, e.joiningDate]),
    );

    const rows: Array<{
      id: string;
      fullName: string | null;
      email: string;
      nicOrPassport?: string | null;
      designation: string | null;
      status: string;
      offerStatus: "accepted";
      divisionCode: string | null;
      subdivisionCode: string | null;
      divisionErMarkJoined: boolean;
      divisionHeadConfirmed: boolean;
      hrbpConfirmed: boolean;
      onBoardingReviewerConfirmed: boolean;
      reviewerStatus: "pending" | "approved";
      offerRespondedAt?: Date | null;
      currentStepOrder: number;
      joiningDate: Date | null;
    }> = [];

    for (const candidate of candidates) {
      const form = formMap.get(candidate.id);
      const candidateTx = candidateTxByForm.get(candidate.id);
      const reviewerTx = reviewerTxByForm.get(candidate.id);
      const reviewerStatus: "pending" | "approved" =
        reviewerTx?.action === ApprovalAction.APPROVED ? "approved" : "pending";

      rows.push({
        ...candidate,
        designation: candidate.designation?.title ?? null,
        status: form?.status ?? "IN_PROGRESS",
        offerStatus: "accepted",
        divisionCode: candidate.divisionCode ?? null,
        subdivisionCode: candidate.subdivisionCode ?? null,
        divisionErMarkJoined: candidate.divisionErMarkJoined ?? false,
        divisionHeadConfirmed:
          candidate.joiningConfirmation?.divisionHeadConfirmed ?? false,
        hrbpConfirmed: candidate.joiningConfirmation?.hrbpConfirmed ?? false,
        onBoardingReviewerConfirmed:
          candidate.onBoardingReviewerConfirmed ?? false,
        reviewerStatus,
        joiningDate:
          employeeJoiningDateMap.get(candidate.id) ??
          candidate.joiningDate ??
          null,
        offerRespondedAt: candidateTx?.actedAt ?? null,
        currentStepOrder: form?.currentStepOrder ?? 0,
      });
    }

    // Only candidates already marked as joined by Division ER are eligible for
    // onboarding reviewer confirmation — filter the list down to that set.
    const joinedRows = rows.filter((row) => row.divisionErMarkJoined === true);

    const filterOptions =
      await this.buildOfferAcceptedFilterOptions(joinedRows);

    // Apply filters
    let filtered = joinedRows;

    if (params?.divisionCode) {
      filtered = filtered.filter(
        (row) => row.divisionCode === params.divisionCode,
      );
    }

    if (params?.subdivisionCode) {
      filtered = filtered.filter(
        (row) => row.subdivisionCode === params.subdivisionCode,
      );
    }

    const searchTrim = params?.search?.trim().toLowerCase();
    if (searchTrim) {
      filtered = filtered.filter((row) => {
        const name = (row.fullName ?? "").toLowerCase();
        const email = row.email ?? "";
        const nicOrPassport = (row.nicOrPassport ?? "").toLowerCase();
        const designation = (row.designation ?? "").toLowerCase();
        return (
          name.includes(searchTrim) ||
          email.includes(searchTrim) ||
          nicOrPassport.includes(searchTrim) ||
          designation.includes(searchTrim)
        );
      });
    }

    const statusFilter = params?.status ?? "all";
    if (statusFilter === "confirmed") {
      filtered = filtered.filter((row) => row.onBoardingReviewerConfirmed);
    } else if (statusFilter === "pending") {
      filtered = filtered.filter((row) => !row.onBoardingReviewerConfirmed);
    }

    // Sort by offerRespondedAt desc (most recent first)
    filtered.sort((a, b) => {
      const aDate = a.offerRespondedAt
        ? new Date(a.offerRespondedAt).getTime()
        : 0;
      const bDate = b.offerRespondedAt
        ? new Date(b.offerRespondedAt).getTime()
        : 0;
      return bDate - aDate;
    });

    const approvedOfferLettersBySubdivision =
      await this.buildSubdivisionCountRows(
        filtered.map((row) => row.subdivisionCode),
      );

    const totalCount = filtered.length;
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(50, Math.max(5, params?.limit ?? 10));

    if (params?.all) {
      return {
        data: filtered,
        approvedOfferLettersBySubdivision,
        filterOptions,
        totalCount,
        page: 1,
        limit: totalCount,
        totalPages: 1,
      };
    }

    const skip = (page - 1) * limit;
    const paginatedData = filtered.slice(skip, skip + limit);

    return {
      data: paginatedData,
      approvedOfferLettersBySubdivision,
      filterOptions,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  /** Division / subdivision dropdown options for offer-accepted filters. */
  private async buildOfferAcceptedFilterOptions(
    rows: Array<{
      divisionCode?: string | null;
      subdivisionCode?: string | null;
    }>,
  ) {
    const divisionCodes = [
      ...new Set(
        rows
          .map((row) => row.divisionCode)
          .filter((code): code is string => Boolean(code)),
      ),
    ];
    const subdivisionCodes = [
      ...new Set(
        rows
          .map((row) => row.subdivisionCode)
          .filter((code): code is string => Boolean(code)),
      ),
    ];

    const [divisions, subdivisions] = await Promise.all([
      divisionCodes.length > 0
        ? prisma.divisions.findMany({
          where: { productCode: { in: divisionCodes } },
          select: { productCode: true, companyName: true },
        })
        : Promise.resolve([]),
      subdivisionCodes.length > 0
        ? prisma.subDivisions.findMany({
          where: { lobCode: { in: subdivisionCodes } },
          select: {
            lobCode: true,
            lobName: true,
            division: { select: { productCode: true } },
          },
        })
        : Promise.resolve([]),
    ]);

    return {
      divisions: divisions
        .map((division) => ({
          code: division.productCode,
          name: division.companyName,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      subdivisions: subdivisions
        .map((sub) => ({
          code: sub.lobCode,
          name: sub.lobName,
          divisionCode: sub.division.productCode,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  /** Group candidate subdivision codes into named count rows. */
  private async buildSubdivisionCountRows(
    subdivisionCodes: Array<string | null | undefined>,
  ): Promise<
    Array<{
      subdivisionCode: string | null;
      subdivisionName: string;
      count: number;
    }>
  > {
    if (subdivisionCodes.length === 0) return [];

    const countBySubdivision = new Map<string, number>();
    for (const subdivisionCode of subdivisionCodes) {
      const key = subdivisionCode ?? "__UNASSIGNED__";
      countBySubdivision.set(key, (countBySubdivision.get(key) ?? 0) + 1);
    }

    const distinctSubdivisionCodes = [...countBySubdivision.keys()].filter(
      (code) => code !== "__UNASSIGNED__",
    );
    const subdivisions =
      distinctSubdivisionCodes.length > 0
        ? await prisma.subDivisions.findMany({
          where: { lobCode: { in: distinctSubdivisionCodes } },
          select: { lobCode: true, lobName: true },
        })
        : [];
    const nameByCode = new Map(
      subdivisions.map((sub) => [sub.lobCode, sub.lobName]),
    );

    const rows = [...countBySubdivision.entries()].map(([code, count]) => {
      if (code === "__UNASSIGNED__") {
        return {
          subdivisionCode: null,
          subdivisionName: "Unassigned",
          count,
        };
      }
      return {
        subdivisionCode: code,
        subdivisionName: nameByCode.get(code) ?? code,
        count,
      };
    });

    rows.sort(
      (a, b) =>
        b.count - a.count || a.subdivisionName.localeCompare(b.subdivisionName),
    );

    return rows;
  }

  /**
   * Onboarding reviewer dashboard summary: counts and recent activity.
   * Uses same source as get-all-candidates (getAllCandidateForOnboarding) so counts match "Total Candidates" list.
   * If step-based list is empty, falls back to all local forms so the dashboard still shows counts.
   */
  async getOnboardingReviewerDashboardSummary(userId: string, role: string) {
    if (role !== Role.ONBOARDING_REVIEWER) {
      throw new ErrorHandler(
        "Forbidden: this API is for onboarding reviewer only",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    let list = await this.getAllCandidateForOnboarding(userId, role);
    let scopeIds = list.map((c) => c.id);

    // Fallback: if no forms at reviewer step, use all local forms so dashboard shows something
    if (scopeIds.length === 0) {
      const localForms =
        await this.workflowRepository.getFormsByCandidateType("LOCAL");
      scopeIds = localForms.map((f) => f.id);
    }

    let pending = 0;
    let approved = 0;
    let reverted = 0;
    let recentTransactions: Awaited<
      ReturnType<typeof this.workflowRepository.getRecentApprovalTransactions>
    > = [];

    const reviewerStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "LOCAL_ONBOARDING_PROCESSING",
        role: Role.ONBOARDING_REVIEWER,
      });

    if (scopeIds.length > 0) {
      const [pendingForms, approvedTxs, returnedTxs, recent] =
        await Promise.all([
          this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: scopeIds,
            currentStepOrder: reviewerStep.stepOrder,
          }),
          this.workflowRepository.getLastApprovalTransactionPerForm(
            scopeIds,
            Role.ONBOARDING_REVIEWER,
            ApprovalAction.APPROVED,
          ),
          this.workflowRepository.getLastApprovalTransactionPerForm(
            scopeIds,
            Role.ONBOARDING_REVIEWER,
            ApprovalAction.RETURNED,
          ),
          this.workflowRepository.getRecentApprovalTransactions(scopeIds, 10),
        ]);
      pending = pendingForms.length;
      approved = approvedTxs.length;
      reverted = returnedTxs.length;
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

    const total = scopeIds.length;

    return {
      counts: { total, pending, approved, reverted },
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Onboarding approver dashboard summary: counts and recent activity.
   * Uses same source as get-all-candidates (getAllCandidateForOnboarding) so counts match "Total Candidates" list.
   * If step-based list is empty, falls back to all local forms so the dashboard still shows counts.
   */
  async getOnboardingApproverDashboardSummary(userId: string, role: string) {
    if (role !== Role.ONBOARDING_APPROVER) {
      throw new ErrorHandler(
        "Forbidden: this API is for onboarding approver only",
        HTTP_STATUS.FORBIDDEN,
      );
    }

    let list = await this.getAllCandidateForOnboarding(userId, role);
    let scopeIds = list.map((c) => c.id);

    // Fallback: if no forms at approver step, use all local forms so dashboard shows something
    if (scopeIds.length === 0) {
      const localForms =
        await this.workflowRepository.getFormsByCandidateType("LOCAL");
      scopeIds = localForms.map((f) => f.id);
    }

    let pending = 0;
    let approved = 0;
    let reverted = 0;
    let recentTransactions: Awaited<
      ReturnType<typeof this.workflowRepository.getRecentApprovalTransactions>
    > = [];

    const approverStep =
      await this.workflowRepository.getWorkflowStepByCodeAndRole({
        workflowCode: "LOCAL_ONBOARDING_PROCESSING",
        role: Role.ONBOARDING_APPROVER,
      });

    if (scopeIds.length > 0) {
      const [pendingForms, approvedTxs, returnedTxs, recent] =
        await Promise.all([
          this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
            formIds: scopeIds,
            currentStepOrder: approverStep.stepOrder,
          }),
          this.workflowRepository.getLastApprovalTransactionPerForm(
            scopeIds,
            Role.ONBOARDING_APPROVER,
            ApprovalAction.APPROVED,
          ),
          this.workflowRepository.getLastApprovalTransactionPerForm(
            scopeIds,
            Role.ONBOARDING_APPROVER,
            ApprovalAction.RETURNED,
          ),
          this.workflowRepository.getRecentApprovalTransactions(scopeIds, 10),
        ]);
      pending = pendingForms.length;
      approved = approvedTxs.length;
      reverted = returnedTxs.length;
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

    const total = scopeIds.length;

    return {
      counts: { total, pending, approved, reverted },
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Executive dashboard counts for SENIOR_MANAGER_HR or GM.
   * Pending = forms currently at this step (same source as "Pending" tab).
   * Approved/reverted = from last transaction by this role per form.
   */
  async getExecutiveDashboardCounts(
    scopeIds: string[],
    role: string,
  ): Promise<{
    total: number;
    pending: number;
    approved: number;
    reverted: number;
  }> {
    const total = scopeIds.length;
    if (scopeIds.length === 0) {
      return { total: 0, pending: 0, approved: 0, reverted: 0 };
    }

    const step = await this.workflowRepository.getWorkflowStepByCodeAndRole({
      workflowCode: "LOCAL_ONBOARDING_PROCESSING",
      role,
    });

    const [pendingForms, lastTxs] = await Promise.all([
      this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
        formIds: scopeIds,
        currentStepOrder: step.stepOrder,
      }),
      this.workflowRepository.getLastApprovalTransactionPerFormByRole(
        scopeIds,
        role,
      ),
    ]);

    const approvedFormIds = new Set(
      lastTxs
        .filter((tx) => tx.action === ApprovalAction.APPROVED)
        .map((tx) => tx.formId),
    );
    const pending = pendingForms.filter(
      (p) => !approvedFormIds.has(p.formId),
    ).length;
    let approved = approvedFormIds.size;
    let reverted = 0;
    for (const tx of lastTxs) {
      if (
        tx.action === ApprovalAction.RETURNED ||
        tx.action === ApprovalAction.REJECTED
      )
        reverted += 1;
    }

    return { total, pending, approved, reverted };
  }

  /**
   * Get recent approval transactions for given form IDs, mapped to dashboard activity shape.
   * Used by executive dashboard summary (and any other role that needs activity by form IDs).
   */
  async getRecentActivityByFormIds(
    formIds: string[],
    limit: number = 10,
  ): Promise<
    Array<{
      id: string;
      candidateId: string;
      candidateName: string;
      formStatus: string | null;
      action: string;
      role: string;
      actedBy: { id: string; name: string; email: string } | null;
      actedAt: string;
      comment?: string;
    }>
  > {
    const recentTransactions =
      await this.workflowRepository.getRecentApprovalTransactions(
        formIds,
        limit,
      );
    type TxWithRelations = (typeof recentTransactions)[number] & {
      form?: { candidateName: string; status: string } | null;
      user?: { id: string; name: string; email: string } | null;
    };
    return (recentTransactions as TxWithRelations[]).map((tx) => ({
      id: tx.id,
      candidateId: tx.formId,
      candidateName: tx.form?.candidateName ?? "",
      formStatus: tx.form?.status ?? null,
      action: tx.action,
      role: tx.role,
      actedBy: tx.user
        ? { id: tx.user.id, name: tx.user.name, email: tx.user.email }
        : null,
      actedAt:
        tx.actedAt instanceof Date
          ? tx.actedAt.toISOString()
          : String(tx.actedAt),
      comment: tx.comment ?? undefined,
    }));
  }

  /** Division ER: get candidates by offer status (accept | pending | reject | all). */
  async getDivisionErCandidatesByOfferStatus(
    userId: string,
    statusQuery?: "accept" | "pending" | "reject" | "all",
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const allCandidates =
      await this.candidateRepository.getAllCandidatesByDivisionAndSubDevonsCode(
        productCodes,
        lobCodes,
      );

    const candidateIds = allCandidates.map((c) => c.id);
    const forms =
      await this.workflowRepository.getLocalFormsByCandidateIds(candidateIds);

    const formMap = new Map(forms.map((f) => [f.id, f]));

    const activeCoolingPeriods =
      await this.coolingPeriodRepository.findActiveByCandidateIds(candidateIds);
    const blockedCandidateIds = new Set(
      activeCoolingPeriods.map((cp) => cp.candidateId).filter(Boolean),
    );

    const rows: Array<{
      offerStatus: "accepted" | "pending" | "rejected";
      status: string;
      divisionErMarkJoined: boolean | null;
      isInCoolingPeriod: boolean;
      [key: string]: unknown;
    }> = [];

    for (const candidate of allCandidates) {
      const form = formMap.get(candidate.id);
      if (!form) continue;

      // 1. Requirement: Candidate must have been APPROVED by the Senior Manager HR
      const smHrApprovedTx =
        await this.workflowRepository.getTheLastApprovalTransaction(
          candidate.id,
          Role.SENIOR_MANAGER_HR,
        );

      // If not yet approved by Senior Manager HR, don't include them in the offer list/counts
      if (
        !smHrApprovedTx ||
        smHrApprovedTx.action !== ApprovalAction.APPROVED
      ) {
        continue;
      }

      // 2. Requirement: Candidate must have a signed/approved Offer Letter document
      const docType = candidate.isExpat
        ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
        : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;

      const hasApprovedOffer = await prisma.candidateDocument.findFirst({
        where: {
          candidateId: candidate.id,
          documentType: docType,
          isApproved: true,
          visaImmigrationId: null,
        },
      });

      // If no signed offer letter exists yet, don't include them in the counts
      if (!hasApprovedOffer) {
        continue;
      }

      let offerStatus: "accepted" | "pending" | "rejected" = "pending";
      const candidateTx =
        await this.workflowRepository.getTheLastApprovalTransaction(
          candidate.id,
          Role.CANDIDATE,
        );
      if (candidateTx?.action === ApprovalAction.APPROVED) {
        offerStatus = "accepted";
      } else if (candidateTx?.action === ApprovalAction.REJECTED) {
        offerStatus = "rejected";
      }

      const row = {
        ...candidate,
        status: form.status,
        offerStatus,
        divisionErMarkJoined:
          (candidate as { divisionErMarkJoined?: boolean | null })
            .divisionErMarkJoined ?? null,
        isInCoolingPeriod: blockedCandidateIds.has(candidate.id),
      };

      const statusFilter = (statusQuery || "all").toLowerCase();
      if (statusFilter === "all") {
        rows.push(row);
      } else if (statusFilter === "accept" && offerStatus === "accepted") {
        rows.push(row);
      } else if (statusFilter === "pending" && offerStatus === "pending") {
        rows.push(row);
      } else if (statusFilter === "reject" && offerStatus === "rejected") {
        rows.push(row);
      }
    }

    return rows;
  }

  async getCandidateByEmail(userId: string, email: string) {
    const candidate =
      await this.candidateRepository.findByEmailWithProfile(email);
    // console.log("candidate", candidate);
    if (!candidate) return null;

    const generalContractIssued = candidate.isExpat
      ? await this.isGeneralContractIssued(candidate.id, candidate.employeeId)
      : false;
    const generalContractApproved = candidate.isExpat
      ? await this.isGeneralContractApproved(candidate.id, candidate.employeeId)
      : false;

    const form = await this.workflowRepository.getOnboardingForm(candidate.id);
    if (!form) {
      return {
        ...candidate,
        offerStatus: "PENDING" as const,
        generalContractIssued,
        generalContractApproved,
      };
    }

    const candidateOfferTransaction =
      await this.workflowRepository.getTheLastApprovalTransaction(
        candidate.id,
        Role.CANDIDATE,
      );

    if (!candidateOfferTransaction) {
      return {
        ...candidate,
        offerStatus: "PENDING" as const,
        generalContractIssued,
        generalContractApproved,
      };
    }

    if (candidateOfferTransaction.action === ApprovalAction.APPROVED) {
      return {
        ...candidate,
        offerStatus: "ACCEPTED" as const,
        offerRespondedAt: candidateOfferTransaction.actedAt,
        offerRejectComment: null,
        generalContractIssued,
        generalContractApproved,
      };
    }

    if (candidateOfferTransaction.action === ApprovalAction.REJECTED) {
      return {
        ...candidate,
        offerStatus: "REJECTED" as const,
        offerRespondedAt: candidateOfferTransaction.actedAt,
        offerRejectComment: candidateOfferTransaction.comment ?? null,
        generalContractIssued,
        generalContractApproved,
      };
    }

    return {
      ...candidate,
      offerStatus: "PENDING" as const,
      generalContractIssued,
      generalContractApproved,
    };
  }

  /** Get application status for candidate self-service (offer status, onboarding progress, workflow steps). */
  async getApplicationStatus(email: string) {
    const candidate =
      await this.candidateRepository.findByEmailWithProfile(email);
    if (!candidate) return null;

    const form = await this.workflowRepository.getOnboardingForm(candidate.id);
    const candidateOfferTransaction =
      await this.workflowRepository.getTheLastApprovalTransaction(
        candidate.id,
        Role.CANDIDATE,
      );

    let offerStatus: "PENDING" | "ACCEPTED" | "REJECTED" = "PENDING";
    let offerRespondedAt: Date | null = null;
    if (candidateOfferTransaction?.action === ApprovalAction.APPROVED) {
      offerStatus = "ACCEPTED";
      offerRespondedAt = candidateOfferTransaction.actedAt;
    } else if (candidateOfferTransaction?.action === ApprovalAction.REJECTED) {
      offerStatus = "REJECTED";
      offerRespondedAt = candidateOfferTransaction.actedAt;
    }

    if (!form) {
      return {
        candidateId: candidate.id,
        fullName: candidate.fullName,
        offerStatus,
        offerRespondedAt,
        applicationStatus: null,
        currentStep: null,
        workflowSteps: [],
        recentActivity: [],
      };
    }

    const completedStepOrders = new Set(
      form.transactions
        .filter((tx) => tx.action === ApprovalAction.APPROVED)
        .map((tx) => tx.stepOrder),
    );

    const workflowSteps = (form.workflow?.steps ?? []).map((step) => ({
      stepOrder: step.stepOrder,
      role: step.role,
      completed: completedStepOrders.has(step.stepOrder),
      isCurrent: step.stepOrder === form.currentStepOrder,
    }));

    const currentStep = form.workflow?.steps?.find(
      (s) => s.stepOrder === form.currentStepOrder,
    )
      ? {
        stepOrder: form.currentStepOrder,
        role: form.workflow.steps.find(
          (s) => s.stepOrder === form.currentStepOrder,
        )?.role,
      }
      : null;

    const recentActivity = form.transactions
      .slice(-5)
      .reverse()
      .map((tx) => ({
        role: tx.role,
        action: tx.action,
        actedAt: tx.actedAt,
      }));

    return {
      candidateId: candidate.id,
      fullName: candidate.fullName,
      offerStatus,
      offerRespondedAt,
      applicationStatus: form.status as string,
      currentStep,
      workflowSteps,
      recentActivity,
    };
  }

  private async ensureOfferNotYetResponded(candidateId: string) {
    const existing =
      await this.workflowRepository.getTheLastApprovalTransaction(
        candidateId,
        Role.CANDIDATE,
      );
    if (
      existing &&
      (existing.action === ApprovalAction.APPROVED ||
        existing.action === ApprovalAction.REJECTED)
    ) {
      throw new ErrorHandler(
        "You have already responded to this offer. The decision cannot be changed.",
        400,
      );
    }
  }

  async getOfferLetterByCandidate(candidateId: string) {
    try {
      const candidate = await this.candidateRepository.findById(candidateId);
      if (!candidate) {
        throw new ErrorHandler("Candidate not found", 404);
      }
      if (!candidate.isExpat) {
        const isApproveBySeniorManagerHr =
          await this.workflowRepository.isFormApprovedBySeniorManagerHR(
            candidateId,
          );
        if (!isApproveBySeniorManagerHr) {
          throw new ErrorHandler(
            "Offer letter has not been generated yet for this candidate.",
            404,
          );
        }
      }
      const targetDocType = candidate.isExpat
        ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
        : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;
      const offerLetterDoc = candidate.documents
        ?.filter((doc) => doc.documentType === targetDocType)
        .sort(
          (a, b) =>
            new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
        )[0];
      let key = offerLetterDoc?.fileKey ?? "";
      let previewCandidate = candidate;

      // While an offer letter change request is PENDING (before Senior Manager HR
      // signs & reissues, or before rejection), keep displaying the original
      // offer letter and original commencement date to the candidate.
      const pendingChangeReq =
        await prisma.candidateOfferLetterChangeRequest.findFirst({
          where: {
            event: {
              candidateId,
              eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
              status: EventStatus.PENDING,
            },
          },
          orderBy: { createdAt: "desc" },
        });
      if (pendingChangeReq) {
        const prevState = pendingChangeReq.previousFormState as {
          previousOfferLetterKey?: string;
        } | null;
        if (prevState?.previousOfferLetterKey) {
          key = prevState.previousOfferLetterKey;
        }
        const prevCand = pendingChangeReq.previousCandidateData as {
          commencementDate?: string;
        } | null;
        if (prevCand?.commencementDate) {
          previewCandidate = {
            ...candidate,
            commencementDate: new Date(prevCand.commencementDate),
          };
        }
      }

      // The S3 key extension doesn't reflect the real content — offer letters
      // are keyed with a fixed ".pdf" name even while the underlying file is
      // still a .docx pending candidate response — so sniff the actual bytes
      // instead, same as the accept()/reject() flow does above.
      const { buffer: rawBuffer } = await this.s3Service.getFileByKey(key);
      return await this.renderOfferLetterPreview(previewCandidate, rawBuffer);
    } catch (err: unknown) {
      const raw = err as { name?: string; Code?: string; message?: string };
      const message =
        (err instanceof Error ? err.message : raw?.message) ?? String(err);
      const msg = (message ?? "").toLowerCase();
      const isNoSuchKey =
        raw?.name === "NoSuchKey" ||
        raw?.Code === "NoSuchKey" ||
        msg.includes("does not exist") ||
        msg.includes("nosuchkey") ||
        (msg.includes("key") && msg.includes("not exist"));
      if (isNoSuchKey) {
        throw new ErrorHandler(
          "Offer letter has not been generated yet for this candidate.",
          404,
        );
      }
      throw err;
    }
  }

  /**
   * Renders an offer letter buffer for read-only viewing: if it's already the
   * signed PDF (candidate has responded), streams it as-is. If it's still the
   * pending .docx, fills in fields already known (candidate name, commencement
   * date) and blanks the rest (acceptance date, signature) in-memory only —
   * never writes back to S3 — so pre-acceptance previews never show raw
   * Docxtemplater tags like <%candidate_name%>.
   */
  private async renderOfferLetterPreview(
    candidate: { commencementDate: Date | null; fullName: string | null },
    rawBuffer: Buffer,
  ): Promise<{
    stream: Readable;
    contentType: string;
    contentLength: number;
  }> {
    const isAlreadyPdf =
      rawBuffer[0] === 0x25 &&
      rawBuffer[1] === 0x50 &&
      rawBuffer[2] === 0x44 &&
      rawBuffer[3] === 0x46;

    if (isAlreadyPdf) {
      const stream = new Readable();
      stream.push(rawBuffer);
      stream.push(null);
      return {
        stream,
        contentType: "application/pdf",
        contentLength: rawBuffer.length,
      };
    }

    const tempDocxPath = path.resolve(
      `temp_offer_letter_preview_${randomUUID()}.docx`,
    );
    writeFileSync(tempDocxPath, rawBuffer);

    try {
      const commencementDateParts = buildDateParts(
        new Date(candidate.commencementDate ?? Date.now()),
      );
      const commencementDateStr = `${commencementDateParts.day}${commencementDateParts.suffix} ${commencementDateParts.monthyear}`;

      const previewBuffer = DocumentService.generateDocxBuffer(tempDocxPath, {
        candidate_name: candidate.fullName ?? "",
        commencement_date: commencementDateStr,
        acceptance_date: "",
        "%candidate_signature": "",
      });

      const previewDocxPath = path.resolve(
        `temp_offer_letter_preview_render_${randomUUID()}.docx`,
      );
      writeFileSync(previewDocxPath, previewBuffer);

      try {
        const pdfBuffer =
          await DocumentService.convertDocxPathToPdf(previewDocxPath);
        const stream = new Readable();
        stream.push(pdfBuffer);
        stream.push(null);
        return {
          stream,
          contentType: "application/pdf",
          contentLength: pdfBuffer.length,
        };
      } finally {
        if (existsSync(previewDocxPath)) unlinkSync(previewDocxPath);
      }
    } finally {
      if (existsSync(tempDocxPath)) unlinkSync(tempDocxPath);
    }
  }

  /**
   * Shared file-serving path for the candidate documents tab's View/Download
   * buttons. Offer-letter documents (matched by the S3 key's own
   * candidates/<id>/OFFER-LOCAL|OFFER-EXPAT_ naming convention, the same
   * convention documentAccess.middleware.ts already relies on) get the same
   * placeholder-safe preview as getOfferLetterByCandidate; every other
   * document type falls through to the existing generic S3 stream unchanged.
   */
  async getFileForViewOrDownload(key: string): Promise<{
    stream: Readable;
    contentType?: string;
    contentLength?: number;
  }> {
    const offerLetterMatch = key.match(
      /candidates\/([^/]+)\/(OFFER-LOCAL|OFFER-EXPAT)_/i,
    );

    if (offerLetterMatch) {
      const candidateId = offerLetterMatch[1];
      const candidate = await this.candidateRepository.findById(candidateId);
      if (candidate) {
        const { buffer: rawBuffer } = await this.s3Service.getFileByKey(key);
        return this.renderOfferLetterPreview(candidate, rawBuffer);
      }
    }

    return this.s3Service.getFileStreamByPath(key);
  }

  async getAllDocuments(candidateId: string, role?: Role) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const allDocuments =
      await this.candidateRepository.getDocumentsByCandidateId(candidateId);

    const allowedDocTypes = role
      ? await resolveAllowedDocTypes(role, candidateId)
      : null;
    const documents = allowedDocTypes
      ? allDocuments.filter((doc) => allowedDocTypes.has(doc.documentType))
      : allDocuments;

    const approverIds = [
      ...new Set(
        documents.map((d) => d.approvedBy).filter((id): id is string => !!id),
      ),
    ];
    const approverRoleMap: Record<string, string> =
      approverIds.length > 0
        ? (
          await prisma.user.findMany({
            where: { id: { in: approverIds } },
            select: { id: true, role: true },
          })
        ).reduce<Record<string, string>>((acc, u) => {
          acc[u.id] = u.role;
          return acc;
        }, {})
        : {};

    const documentsWithUrl = await Promise.all(
      documents.map(async (doc) => {
        try {
          const fileUrl = await this.s3Service.getCandidateDownloadUrl({
            candidateId,
            fileRecord: { candidateId, s3Key: doc.fileKey },
            expiresIn: 3600,
          });
          return {
            ...doc,
            fileUrl,
            approvedByRole: doc.approvedBy
              ? (approverRoleMap[doc.approvedBy] ?? null)
              : null,
          };
        } catch {
          return {
            ...doc,
            fileUrl: null,
            approvedByRole: doc.approvedBy
              ? (approverRoleMap[doc.approvedBy] ?? null)
              : null,
          };
        }
      }),
    );

    // Build required documents checklist based on candidate type
    const requiredTypes = [
      ...COMMON_REQUIRED_DOCUMENTS,
      ...(candidate.isExpat
        ? EXPAT_REQUIRED_DOCUMENTS
        : LOCAL_REQUIRED_DOCUMENTS),
    ];

    const uploadedTypes = new Set(documents.map((d) => d.documentType));

    const documentChecklist = requiredTypes.map((docType) => ({
      documentType: docType,
      uploaded: uploadedTypes.has(docType),
    }));

    return {
      documents: documentsWithUrl,
      documentChecklist,
    };
  }

  async updateDocument(
    candidateId: string,
    documentId: string,
    userId: string,
    role: string,
    file: Express.Multer.File,
    documentType?: string,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const existingDoc =
      await this.candidateRepository.getDocumentById(documentId);
    if (!existingDoc || existingDoc.candidateId !== candidateId) {
      throw new ErrorHandler("Document not found for this candidate", 404);
    }

    const replaceableTypes = new Set(Object.values(FIELD_TO_DOCUMENT_TYPE));
    if (!replaceableTypes.has(existingDoc.documentType as any)) {
      throw new ErrorHandler("This document type cannot be replaced", 400);
    }

    const docType = documentType || existingDoc.documentType;

    let body = file.buffer ?? (await fs.readFile(file.path));

    // Compress passport page PDFs before upload to save S3 space
    if (
      file.mimetype === "application/pdf" &&
      PDFCompressionService.isPassportDocument(docType)
    ) {
      const originalSize = body.length;
      try {
        const compressionResult =
          await PDFCompressionService.compressPassportPDF(body);
        body = compressionResult.compressedBuffer as any;
        console.log(
          `[Passport Compression] ${docType}: ${(originalSize / 1024 / 1024).toFixed(2)}MB → ${(body.length / 1024 / 1024).toFixed(2)}MB`,
        );
      } catch (error) {
        console.warn(`[Passport Compression Failed] ${docType}:`, error);
        // Continue with uncompressed file if compression fails
      }
    }

    await this.s3Service.uploadFile({
      key: existingDoc.fileKey,
      body,
      contentType: file.mimetype,
      metadata: {
        uploadedBy: userId,
        role,
      },
    });

    if (file.path) {
      fs.unlink(file.path).catch(() => { });
    }

    const updated = await this.candidateRepository.updateDocument(documentId, {
      documentType: existingDoc.documentType,
      fileName:
        existingDoc.documentType === "OD"
          ? file.originalname
          : existingDoc.fileName,
      fileKey: existingDoc.fileKey,
      fileSize: file.size,
      mimeType: file.mimetype,
    });

    return updated;
  }

  /**
   * Super Admin only: replaces any candidate document, regardless of type —
   * skips the FIELD_TO_DOCUMENT_TYPE whitelist that `updateDocument` enforces
   * for Division ER/Head, since Super Admin needs to be able to fix
   * system-generated documents (cover letters, VISA-PROC-CON, etc.) too.
   */
  async replaceDocumentAsSuperAdmin(
    candidateId: string,
    documentId: string,
    userId: string,
    role: string,
    file: Express.Multer.File,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const existingDoc =
      await this.candidateRepository.getDocumentById(documentId);
    if (!existingDoc || existingDoc.candidateId !== candidateId) {
      throw new ErrorHandler("Document not found for this candidate", 404);
    }

    assertFileTypeForDocument(existingDoc.documentType, file.mimetype);

    const body = file.buffer ?? (await fs.readFile(file.path));

    // New key only when the file type changes (e.g. PNG over a PDF); the old object is left
    // in place because the matching employee document may still point at it.
    const newKey = replacementFileKey(existingDoc.fileKey, file.mimetype);

    await this.s3Service.uploadFile({
      key: newKey,
      body,
      contentType: file.mimetype,
      metadata: {
        uploadedBy: userId,
        role,
      },
    });

    if (file.path) {
      fs.unlink(file.path).catch(() => { });
    }

    return this.candidateRepository.updateDocument(documentId, {
      fileKey: newKey,
      fileName: file.originalname,
      fileSize: file.size,
      mimeType: file.mimetype,
    });
  }

  async updateProfilePhoto(
    documentId: string,
    userId: string,
    role: string,
    email: string,
    file: Express.Multer.File,
  ) {
    const candidate = await this.candidateRepository.findByEmail(email);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const existingDoc =
      await this.candidateRepository.getDocumentById(documentId);

    if (!existingDoc || existingDoc.candidateId !== candidate.id) {
      throw new ErrorHandler("Document not found for this candidate", 404);
    }

    if (existingDoc.documentType !== DOCUMENT_TYPES.PROFILE_PHOTO) {
      throw new ErrorHandler("Only profile photo can be updated", 400);
    }

    // Offer letter approval validation
    const offerDocType = candidate.isExpat
      ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
      : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;

    const hasApprovedOffer = await prisma.candidateDocument.findFirst({
      where: {
        candidateId: candidate.id,
        documentType: offerDocType,
        isApproved: true,
        visaImmigrationId: null,
      },
    });

    if (!hasApprovedOffer) {
      throw new ErrorHandler(
        "Profile photo can only be updated after the offer letter is approved.",
        403,
      );
    }

    const body = file.buffer ?? (await fs.readFile(file.path));

    await this.s3Service.uploadFile({
      key: existingDoc.fileKey,
      body,
      contentType: file.mimetype,
      metadata: {
        uploadedBy: userId,
        role,
      },
    });

    if (file.path) {
      fs.unlink(file.path).catch(() => { });
    }

    return this.candidateRepository.updateDocument(documentId, {
      documentType: existingDoc.documentType,
      fileName: existingDoc.fileName,
      fileKey: existingDoc.fileKey,
      fileSize: file.size,
      mimeType: file.mimetype,
    });
  }

  async addDocument(
    candidateId: string,
    userId: string,
    role: string,
    file: Express.Multer.File,
    documentType: string,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const s3Key = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      documentType,
    );

    let body = file.buffer ?? (await fs.readFile(file.path));

    // Compress passport page PDFs before upload to save S3 space
    if (
      file.mimetype === "application/pdf" &&
      PDFCompressionService.isPassportDocument(documentType)
    ) {
      const originalSize = body.length;
      try {
        const compressionResult =
          await PDFCompressionService.compressPassportPDF(body);
        body = compressionResult.compressedBuffer as any;
        console.log(
          `[Passport Compression] ${documentType}: ${(originalSize / 1024 / 1024).toFixed(2)}MB → ${(body.length / 1024 / 1024).toFixed(2)}MB`,
        );
      } catch (error) {
        console.warn(`[Passport Compression Failed] ${documentType}:`, error);
        // Continue with uncompressed file if compression fails
      }
    }

    await this.s3Service.uploadFile({
      key: s3Key,
      body,
      contentType: file.mimetype,
      metadata: {
        uploadedBy: userId,
        role,
      },
    });

    if (file.path) {
      fs.unlink(file.path).catch(() => { });
    }

    if (documentType === DOCUMENT_TYPES.POLICE_CLEARANCE) {
      await this.candidateRepository.update(candidateId, {
        policeClearanceCertificate: true,
      });
    }

    const document = await this.candidateRepository.addCandidateDocument(
      candidateId,
      {
        documentType,
        fileName: documentType === "OD" ? file.originalname : `${documentType}`,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      },
    );

    return document;
  }

  async getCandidateWithDependant(candidateId: string) {
    const candidate =
      await this.candidateRepository.getVisaImmigrationByCandidateId(
        candidateId,
      );
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }
    return candidate;
  }

  async getDependentsByEmail(email: string) {
    const candidate = await this.candidateRepository.findByEmail(email);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const visaData =
      await this.candidateRepository.getVisaImmigrationByCandidateId(
        candidate.id,
      );

    const dependents = (visaData?.visaImmigration ?? []).filter(
      (vi) => vi.relationWithCandidate !== "SELF",
    );

    return { candidateId: candidate.id, dependents };
  }

  async updateCandidateRequestNo(candidateId: string) {
    return await this.candidateRepository.updateCandidateRequestNo(candidateId);
  }

  async uploadPcecCoverLetter(
    candidateId: string,
    dieRequestBatchId: string,
    file: Express.Multer.File,
  ) {
    // Add the candidate to the DIE batch the upload was made from, not the
    // newest open batch (another batch may have been opened since)
    const dieBatch =
      await this.dieRequestRepository.findBatchById(dieRequestBatchId);
    if (!dieBatch) throw new ErrorHandler("DIE batch not found", 404);
    if (dieBatch.status !== "OPEN")
      throw new ErrorHandler("DIE batch is not open", 400);
    if (dieBatch.batchType !== "CANDIDATE")
      throw new ErrorHandler("DIE batch is not a candidate batch", 400);

    const candidate = await this.candidateRepository.findById(candidateId);

    const fileBuffer = await readFile(file.path);

    // Candidate's own S3 key
    const s3Key = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      DOCUMENT_TYPES.PCEC_COVER_LETTER,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });

    // // Non-SELF visa immigration dependents
    // const dependents = (candidate?.visaImmigration ?? []).filter(
    //   (vi) => vi.relationWithCandidate !== "SELF",
    // );

    // // Upload the same file for each dependent under their own S3 key
    // const dependentUploads = await Promise.all(
    //   dependents.map(async (vi) => {
    //     const depKey = this.s3Service.generateEntityKey(
    //       "visa-immigration",
    //       vi.id,
    //       DOCUMENT_TYPES.PCEC_COVER_LETTER,
    //     );
    //     await this.s3Service.uploadFile({
    //       key: depKey,
    //       body: fileBuffer,
    //       contentType: file.mimetype,
    //     });
    //     return { viId: vi.id, depKey };
    //   }),
    // );

    await unlink(file.path);

    const uploadedAt = new Date();
    const result = await this.executeInTransaction(async (tx) => {
      // Candidate's document
      await tx.candidateDocument.create({
        data: {
          candidateId,
          documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
          fileName: file.originalname,
          fileKey: s3Key,
          fileSize: file.size,
        },
      });

      // Dependents' documents + mark isPcecCleared
      // if (dependentUploads.length > 0) {
      //   await tx.candidateDocument.createMany({
      //     data: dependentUploads.map(({ viId, depKey }) => ({
      //       candidateId,
      //       visaImmigrationId: viId,
      //       documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
      //       fileName: file.originalname,
      //       fileKey: depKey,
      //       fileSize: file.size,
      //     })),
      //   });

      //   await tx.candidateVisaImmigration.updateMany({
      //     where: { id: { in: dependentUploads.map((d) => d.viId) } },
      //     data: { isPcecCleared: true },
      //   });
      // }

      await tx.candidate.update({
        where: { id: candidateId },
        data: { isPcecCleared: true },
      });

      await this.dieRequestRepository.addCandidateToBatch(
        dieBatch.id,
        candidateId,
        tx,
      );

      return {
        candidateId,
        documentKey: s3Key,
        isPcecCleared: true,
        dieRequestBatchId: dieBatch.id,
      };
    });

    await this.pcecApprovalRepository.upsert({
      candidateId,
      divisionCode: candidate!.divisionCode,
      subdivisionCode: candidate?.subdivisionCode ?? null,
      uploadedAt,
    });

    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "PCEC Cover Letter Uploaded",
      message: `A PCEC cover letter has been uploaded for ${candidate?.fullName}. It is awaiting your approval.`,
      candidateId,
      event: "PCEC_COVER_LETTER_UPLOADED",
      divisionCode: candidate!.divisionCode,
      subdivisionCode: candidate?.subdivisionCode ?? undefined,
      redirectUrl: `/division-er/pcec-approval`,
    });

    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: "PCEC Cover Letter Uploaded",
      message: `A PCEC cover letter has been uploaded for ${candidate?.fullName}. It is awaiting your approval.`,
      candidateId,
      event: "PCEC_COVER_LETTER_UPLOADED",
      divisionCode: candidate!.divisionCode,
      subdivisionCode: candidate?.subdivisionCode ?? undefined,
      redirectUrl: `/division-head/pcec-approval`,
    });

    let subdivisionEmails: {
      hrbpEmail: string | null;
      hrbpHeadEmail: string | null;
      divisionErEmail: string | null;
      divisionHeadEmail: string | null;
    } | null = null;

    if (candidate!.subdivisionCode) {
      subdivisionEmails =
        await this.divisionRepository.getAllSubdivisionEmailsByLobCode(
          candidate!.subdivisionCode,
        );
    }

    const pcecEmailRecipients = [
      subdivisionEmails?.divisionErEmail,
      subdivisionEmails?.divisionHeadEmail,
      subdivisionEmails?.hrbpEmail,
      subdivisionEmails?.hrbpHeadEmail,
    ].filter((e): e is string => !!e);

    if (pcecEmailRecipients.length > 0) {
      await emailQueueService.queuePcecRecommendationReceived({
        email: pcecEmailRecipients,
        employeeName: candidate!.fullName,
      });
    }

    // await queuePcecCoverLetterApproval(candidateId, uploadedAt);

    return result;
  }

  /** Called by the BullMQ worker after the 3-hour delay. Only acts if the
   *  division-er has not already approved or rejected the record. */
  async approvePcecCoverLetterDocuments(candidateId: string): Promise<void> {
    const record =
      await this.pcecApprovalRepository.findByCandidateId(candidateId);
    if (!record || record.status !== PcecApprovalStatus.PENDING) return;

    await this.candidateRepository.approvePcecCoverLetterDocuments(candidateId);
    await this.pcecApprovalRepository.updateStatus(
      candidateId,
      PcecApprovalStatus.APPROVED,
    );
  }

  async uploadEntryVisaEmbassyStamp(
    candidateId: string,
    file: Express.Multer.File,
    dependentFiles: Record<string, Express.Multer.File> = {},
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    // Fetch existing documents and visa data for validation
    const [existingDocuments, visaData] = await Promise.all([
      this.candidateRepository.getDocumentsByCandidateId(candidateId),
      this.candidateRepository.getVisaImmigrationByCandidateId(candidateId),
    ]);

    const isValidEntryType =
      candidate.entryType === "POEA" || candidate.entryType === "ENTRY_VISA";
    const invitationLetterDoc = existingDocuments.find(
      (d) =>
        d.documentType === DOCUMENT_TYPES.INVITATION_LETTER && d.isApproved,
    );
    const hasInvitationLetter = !!invitationLetterDoc;

    const leCoverLetterDoc = existingDocuments.find(
      (d) => d.documentType === DOCUMENT_TYPES.LE_COVER_LETTER,
    );
    const hasLeCoverLetter = !!leCoverLetterDoc;

    // Only POEA / ENTRY_VISA candidates are allowed AND Invitation Letter must be generated first
    if (!isValidEntryType) {
      throw new ErrorHandler(
        "Upload not allowed: candidate entry type must be POEA or Entry Visa",
        403,
      );
    }
    if (!hasInvitationLetter) {
      throw new ErrorHandler(
        "Upload not allowed: Invitation Letter must be generated and approved before uploading Entry Visa Embassy Stamp",
        400,
      );
    }

    if (!hasLeCoverLetter) {
      throw new ErrorHandler(
        "Upload not allowed: LE Cover Letter must be generated and approved before uploading Entry Visa Embassy Stamp",
        400,
      );
    }

    // Upload must happen within 30 days of Invitation Letter generation
    if (invitationLetterDoc) {
      const daysSinceInvitation =
        (Date.now() - new Date(invitationLetterDoc.uploadedAt).getTime()) /
        (1000 * 60 * 60 * 24);
      if (daysSinceInvitation > 30) {
        throw new ErrorHandler(
          "Upload not allowed: Invitation Letter was generated more than 30 days ago",
          400,
        );
      }
    }

    // Block re-upload if any document being submitted is already approved (check before S3 uploads)
    const ownStampDoc = existingDocuments.find(
      (d) =>
        d.documentType === DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP &&
        !d.visaImmigrationId,
    );
    if (ownStampDoc?.isApproved) {
      throw new ErrorHandler(
        "Entry Visa Embassy Stamp has already been approved and cannot be replaced",
        400,
      );
    }
    for (const relation of Object.keys(dependentFiles)) {
      const vi = (visaData?.visaImmigration ?? []).find(
        (v) => v.relationWithCandidate === relation,
      );
      if (!vi) continue;
      const depStampDoc = existingDocuments.find(
        (d) =>
          d.documentType === DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP &&
          d.visaImmigrationId === vi.id,
      );
      if (depStampDoc?.isApproved) {
        throw new ErrorHandler(
          `Entry Visa Embassy Stamp for ${vi.passportFullName ?? relation} has already been approved and cannot be replaced`,
          400,
        );
      }
    }

    // Upload candidate's own file
    const fileBuffer = await readFile(file.path);
    const s3Key = this.s3Service.generateEntityKey(
      "candidates",
      candidateId,
      DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
    );
    await this.s3Service.uploadFile({
      key: s3Key,
      body: fileBuffer,
      contentType: file.mimetype,
    });
    await unlink(file.path);

    // Build relation → visaImmigrationId / name maps from candidate's visa records
    const relationToVisaId = new Map<string, string>();
    const relationToName = new Map<string, string>();
    for (const vi of visaData?.visaImmigration ?? []) {
      if (vi.relationWithCandidate && vi.relationWithCandidate !== "SELF") {
        relationToVisaId.set(vi.relationWithCandidate, vi.id);
        relationToName.set(vi.relationWithCandidate, vi.passportFullName);
      }
    }

    // Upload each dependent's own file
    const dependentUploads: Array<{
      viId: string;
      depKey: string;
      fileName: string;
      fileSize: number;
      mimetype: string;
    }> = [];
    for (const [relation, depFile] of Object.entries(dependentFiles)) {
      const viId = relationToVisaId.get(relation);
      if (!viId) continue;

      const depBuffer = await readFile(depFile.path);
      const depKey = this.s3Service.generateEntityKey(
        "visa-immigration",
        viId,
        DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
      );
      await this.s3Service.uploadFile({
        key: depKey,
        body: depBuffer,
        contentType: depFile.mimetype,
      });
      await unlink(depFile.path);
      const depName = relationToName.get(relation) ?? relation;
      dependentUploads.push({
        viId,
        depKey,
        fileName: `${depName}_${DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP}`,
        fileSize: depFile.size,
        mimetype: depFile.mimetype,
      });
    }

    const result = await this.executeInTransaction(async (tx) => {
      // Candidate's own document — allow re-upload only if not yet approved
      const existingDoc = await tx.candidateDocument.findFirst({
        where: {
          candidateId,
          documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
          visaImmigrationId: null,
        },
      });
      if (existingDoc?.isApproved) {
        throw new ErrorHandler(
          "Entry Visa Embassy Stamp has already been approved and cannot be replaced",
          400,
        );
      }

      const docData = {
        fileName: `${candidate.fullName}_${DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP}`,
        fileKey: s3Key,
        fileSize: file.size,
        isRejected: false,
      };
      const document = existingDoc
        ? await tx.candidateDocument.update({
          where: { id: existingDoc.id },
          data: docData,
        })
        : await tx.candidateDocument.create({
          data: {
            candidateId,
            documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
            ...docData,
          },
        });

      // Dependent documents — upsert each, block if already approved
      let dependentsUploaded = 0;
      for (const { viId, depKey, fileName, fileSize } of dependentUploads) {
        const existingDep = await tx.candidateDocument.findFirst({
          where: {
            visaImmigrationId: viId,
            documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
          },
        });
        if (existingDep?.isApproved) {
          throw new ErrorHandler(
            "One or more dependent Entry Visa Embassy Stamps have already been approved and cannot be replaced",
            400,
          );
        }

        if (existingDep) {
          await tx.candidateDocument.update({
            where: { id: existingDep.id },
            data: { fileName, fileKey: depKey, fileSize, isRejected: false },
          });
        } else {
          await tx.candidateDocument.create({
            data: {
              candidateId,
              visaImmigrationId: viId,
              documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
              fileName,
              fileKey: depKey,
              fileSize,
            },
          });
        }
        dependentsUploaded++;
      }

      return { documentId: document.id, dependentsUploaded };
    });

    return {
      candidateId,
      documentId: result.documentId,
      documentKey: s3Key,
      dependentsUploaded: result.dependentsUploaded,
    };
  }

  async updateCandidateForm(
    email: string,
    data: {
      emergencyContacts?: any[];
      languageSkills?: any[];
      computerSkills?: any[];
      educations?: any[];
      personalReferences?: any[];
      previousEmployments?: any[];
      bankName?: string;
      bankAccountNumber?: string;
      accountHolderName?: string;
      bankBranch?: string;
      bankCode?: string;
      branchCode?: string;
      swiftCode?: string;
      physicalDisability?: string;
      majorIllnesses?: string;
      pcbDateOfAppointment?: Date;
      pcbPosition?: string;
      pcbDivision?: string;
    },
  ) {
    const candidate = await this.candidateRepository.findByEmail(email);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    await assertCandidateWorkflowActive(this.workflowRepository, candidate.id);

    if (candidate.isExpat) {
      const contractIssued = await this.isGeneralContractIssued(
        candidate.id,
        candidate.employeeId,
      );
      if (!contractIssued) {
        throw new ErrorHandler(
          "These details can only be filled in after your General Contract has been issued",
          403,
        );
      }
    } else if (!(await this.isOfferAccepted(candidate.id))) {
      throw new ErrorHandler(
        "These details can only be filled in after you have accepted your offer letter",
        403,
      );
    }

    const updateInput: Prisma.CandidateUpdateInput = {};

    // Bank / Employee Details
    if (data.bankName !== undefined) updateInput.bankName = data.bankName;
    if (data.bankAccountNumber !== undefined)
      updateInput.bankAccountNumber = data.bankAccountNumber;
    if (data.accountHolderName !== undefined)
      updateInput.accountHolderName = data.accountHolderName;
    if (data.bankBranch !== undefined) updateInput.bankBranch = data.bankBranch;
    if (data.bankCode !== undefined) updateInput.bankCode = data.bankCode;
    if (data.branchCode !== undefined) updateInput.branchCode = data.branchCode;
    if (data.swiftCode !== undefined) updateInput.swiftCode = data.swiftCode;

    // Health Declaration
    if (data.physicalDisability !== undefined)
      updateInput.physicalDisability = data.physicalDisability;
    if (data.majorIllnesses !== undefined)
      updateInput.majorIllnesses = data.majorIllnesses;

    // Previous Employment with Port City BPO
    if (data.pcbDateOfAppointment !== undefined)
      updateInput.pcbDateOfAppointment = new Date(data.pcbDateOfAppointment);
    if (data.pcbPosition !== undefined)
      updateInput.pcbPosition = data.pcbPosition;
    if (data.pcbDivision !== undefined)
      updateInput.pcbDivision = data.pcbDivision;

    // Emergency Contacts - Full replace
    if (data.emergencyContacts !== undefined) {
      updateInput.emergencyContacts = {
        deleteMany: {},
        create: data.emergencyContacts.map((c: any) => ({
          emergencyContactName: c.emergencyContactName,
          emergencyRelationship: c.emergencyRelationship,
          emergencyAddress: c.emergencyAddress,
          emergencyEmail: c.emergencyEmail,
          emergencyOfficeNo: c.emergencyOfficeNo,
          emergencyMobileNo: c.emergencyMobileNo,
        })),
      };
    }

    // Language Skills - Full replace
    if (data.languageSkills !== undefined) {
      updateInput.languageSkills = {
        deleteMany: {},
        create: data.languageSkills.map((s: any) => ({
          language: s.language,
          speak: s.speak,
          speakLevel: s.speakLevel,
          read: s.read,
          readLevel: s.readLevel,
          write: s.write,
          writeLevel: s.writeLevel,
        })),
      };
    }

    // Computer Skills - Full replace
    if (data.computerSkills !== undefined) {
      updateInput.computerSkills = {
        deleteMany: {},
        create: data.computerSkills.map((s: any) => ({
          skillName: s.skillName,
          proficiency: s.proficiency,
        })),
      };
    }

    // Education - Full replace
    if (data.educations !== undefined) {
      updateInput.educations = {
        deleteMany: {},
        create: data.educations.map((e: any) => ({
          educationType: e.educationType,
          institution: e.institution,
          yearFrom: new Date(e.yearFrom),
          yearTo: e.yearTo ? new Date(e.yearTo) : undefined,
        })),
      };
    }

    // Personal References - Full replace
    if (data.personalReferences !== undefined) {
      updateInput.personalReferences = {
        deleteMany: {},
        create: data.personalReferences.map((r: any) => ({
          name: r.name,
          designation: r.designation,
          contactNo: r.contactNo,
          emailAddress: r.emailAddress,
          isFormerEmployer: r.isFormerEmployer ?? false,
        })),
      };
    }

    // Previous Employments - Full replace
    if (data.previousEmployments !== undefined) {
      updateInput.previousEmployments = {
        deleteMany: {},
        create: data.previousEmployments.map((p: any) => ({
          companyName: p.companyName,
          employmentPeriod: p.employmentPeriod,
          reasonOfLeaving: p.reasonOfLeaving,
        })),
      };
    }

    const updated = await this.candidateRepository.update(
      candidate.id,
      updateInput,
    );

    const wpPayload = {
      ...updated,
      email: updated.email,
      first_name:
        (updated as any).calledName ||
        (updated as any).fullName ||
        (updated as any).firstName ||
        (updated as any).name ||
        "User",
      last_name: (updated as any).lastName || "",
      full_name: (updated as any).fullName || (updated as any).name || "",
      display_name: (updated as any).fullName || (updated as any).name || "",
    };

    // Update-only: a form save must never create a WP user.
    void syncExistingWordPressUser(wpPayload).catch((err: any) => {
      logger.error("Failed to sync candidate update to WordPress", {
        message: err?.message,
      });
    });

    return updated;
  }

  async getLeVisaIssuedCandidatesWithPendingInviteLetter(params?: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    return this.candidateRepository.getLeVisaIssuedCandidatesWithPendingInviteLetter(
      params,
    );
  }

  async getLeVisaIssuedCandidatesWithApprovedInviteLetter(params: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    return this.candidateRepository.getLeVisaIssuedCandidatesWithApprovedInviteLetter(
      params,
    );
  }

  async getInvitationLetterDownloadUrl(candidateId: string): Promise<string> {
    const documents =
      await this.candidateRepository.getDocumentsByCandidateId(candidateId);
    const inviteDoc = documents.find(
      (d) => d.documentType === DOCUMENT_TYPES.INVITATION_LETTER,
    );
    if (!inviteDoc?.fileKey) {
      throw new ErrorHandler(
        "Invitation letter not found for this candidate",
        404,
      );
    }
    return this.s3Service.getCandidateDownloadUrl({
      candidateId,
      fileRecord: { candidateId, s3Key: inviteDoc.fileKey },
      expiresIn: 3600,
    });
  }

  async getHcuClearedAndLeVisaIssuedCandidates() {
    return this.candidateRepository.getHcuClearedAndLeVisaIssuedCandidates();
  }

  async getRvVisaIssuedCandidatesWithPendingApproval(params?: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    return this.candidateRepository.getRvVisaIssuedCandidatesWithPendingApproval(
      params,
    );
  }

  async getRvVisaIssuedCandidatesWithApprovedRvRequest(params: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    return this.candidateRepository.getRvVisaIssuedCandidatesWithApprovedRvRequest(
      params,
    );
  }

  async checkPoliceClearanceStatus(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId, tx);
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    console.log("Checking police clearance for candidate:", {
      candidateId,
      fullName: candidate.fullName,
      isExpat: candidate.isExpat,
    });

    // if (!candidate.isExpat) {
    //   throw new ErrorHandler(
    //     "Police clearance check is only applicable for expat candidates",
    //     400,
    //   );
    // }

    // Get all visa immigration records (SELF, SPOUSE, CHILDREN, DEPENDENT)
    const visaData =
      await this.candidateRepository.getVisaImmigrationByCandidateId(
        candidateId,
        tx,
      );
    const visaRecords = visaData?.visaImmigration ?? [];

    // Get all documents for this candidate (including dependent documents linked via visaImmigrationId)
    const documents =
      await this.candidateRepository.getDocumentsByCandidateId(
        candidateId,
        tx,
      );

    // Check main candidate police clearance
    const candidateHasPoliceClearance = documents.some(
      (doc) =>
        doc.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE &&
        !doc.visaImmigrationId,
    );

    // console.log("Candidate has police clearance:", {
    //   candidateHasPoliceClearance,
    // });

    // console.log("Visa records for candidate:", {
    //   visaRecords,
    // });

    // console.log("Documents for candidate:", {
    //   documents,
    // })

    // Check police clearance for each dependent (spouse, child, dependent)
    const dependentStatuses = visaRecords
      .filter((vi) => vi.relationWithCandidate !== "SELF")
      .map((vi) => {
        const hasPoliceClearance = documents.some(
          (doc) =>
            doc.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE &&
            (doc.visaImmigrationId === vi.id || doc.fileKey.includes(vi.id)),
        );

        return {
          relation: vi.relationWithCandidate,
          fullName: vi.passportFullName,
          passportNumber: vi.passportNumber,
          hasPoliceClearance,
        };
      });

    const allCleared =
      candidateHasPoliceClearance &&
      dependentStatuses.every((d) => d.hasPoliceClearance);

    return {
      candidateId,
      candidateName: candidate.fullName,
      candidateHasPoliceClearance,
      dependents: dependentStatuses,
      allCleared,
    };
  }
}