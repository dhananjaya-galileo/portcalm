import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BaseService } from "../../../core/BaseService";
import {
  CandidateEventType,
  OfferChangeType,
  EventStatus,
  ApprovalAction,
} from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { CandidateRepository } from "../repositories/candidate.repository";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { AppNotificationService } from "./onboarding.notification.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

const CREATOR_CAPABLE_ROLES: string[] = [Role.DIVISION_ER, Role.DIVISION_HEAD];

// A deliberately invented "role" value — never a real Role enum member,
// never checked by requireRole/auth — used only as the `role` field on the
// RETURNED marker transaction that makes a request surface in the creator's
// "Corrections" list (workflowRepository.getIncomingCorrectionFormIds just
// needs a role that isn't the recipient's, per its `causeTx.role !==
// recipientRole` check — ApprovalTransaction.role is a plain string column,
// not enum-constrained). Using an invented value here — rather than
// Role.CANDIDATE — is deliberate: Role.CANDIDATE would collide with
// offerStatus derivation, which keys off the *latest* transaction for role
// CANDIDATE regardless of step or action (see submitByCandidate for the bug
// that caused: the offer status flipped back to PENDING the instant a
// request was submitted, prompting the candidate to re-accept before the
// request had even reached their step again).
const CHANGE_REQUEST_MARKER_ROLE = "CANDIDATE_CHANGE_REQUEST";

const REJECT_CAPABLE_ROLES: string[] = [
  Role.DIVISION_HEAD,
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_APPROVER,
  Role.ONBOARDING_HEAD,
];

const CHANGE_TYPE_LABELS: Record<string, string> = {
  DATE_OF_JOINING: "Date of Joining change",
  DESIGNATION: "Designation change",
  SALARY: "Salary change",
  CONTRACT_PERIOD: "Contract Period change",
  OTHER: "Other changes",
};

interface PreviousFormState {
  currentStepOrder: number;
  status: string;
  previousOfferLetterKey?: string;
}

interface PreviousCandidateSnapshot {
  positionAppliedFor?: string;
  divisionCode?: string;
  subdivisionCode?: string | null;
  departmentId?: string;
  designationId?: string;
  grade?: string;
  employmentType?: string;
  commencementDate?: string;
  joiningDate?: string | null;
  contractEndDate?: string;
  probationPeriod?: string;
  shiftTime?: string;
  workLocation?: string;
  basicSalary?: string;
  epfEtfDeduction?: string | null;
  otherAllowance?: string | null;
  currencyType?: string;
}

export interface OfferLetterChangeActor {
  id: string;
  role: string;
  email: string;
  name: string;
}

export interface SubmitOfferLetterChangeRequestPayload {
  changeType: OfferChangeType;
  requestedDetails: string;
}

/**
 * Candidate-initiated corrections to an already-accepted offer letter.
 *
 * Rather than a separate approval engine, a submitted request resets the
 * candidate's *original* OnboardingForm back to whichever role actually
 * onboarded (created) this candidate — Division ER or Division Head, mirrors
 * seniorManagerHr.service.ts::_processCandidateCorrection's "routeToCreator"
 * pattern — then lets it walk forward through the existing remaining steps
 * (Onboarding Reviewer -> Onboarding Approver, which regenerates the offer
 * letter -> Senior Manager HR, which signs -> Candidate, which re-accepts ->
 * GM, which re-approves) pages, completely unmodified. Only the entry point
 * (this service's submit) and the creator's one linear "edit and forward"
 * step are new — everything after that reuses the existing per-role
 * services/pages as-is.
 */
export class OfferLetterChangeRequestService extends BaseService {
  private candidateRepository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private userRepository = new UserRepository();
  private appNotificationService = new AppNotificationService();

  async submitByCandidate(
    actor: OfferLetterChangeActor,
    payload: SubmitOfferLetterChangeRequestPayload,
  ) {
    const candidate = await this.candidateRepository.findByEmail(actor.email);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    if (candidate.isExpat) {
      throw new ErrorHandler(
        "Offer letter change requests are only available for local candidates",
        400,
      );
    }
    if (candidate.divisionErMarkJoined) {
      throw new ErrorHandler(
        "You have already been marked as joined; change requests are no longer available",
        400,
      );
    }

    const offerTransaction = await this.workflowRepository.getTheLastApprovalTransaction(
      candidate.id,
      Role.CANDIDATE,
    );
    if (!offerTransaction) {
      throw new ErrorHandler(
        "Offer letter has not been issued yet; change requests are available once the offer letter is issued",
        400,
      );
    }
    if (offerTransaction.action === ApprovalAction.REJECTED) {
      throw new ErrorHandler(
        "Change requests are not available after declining an offer letter",
        400,
      );
    }
    if (
      offerTransaction.action !== ApprovalAction.PENDING &&
      offerTransaction.action !== ApprovalAction.APPROVED
    ) {
      throw new ErrorHandler(
        "Offer letter change request is not available at this stage",
        400,
      );
    }

    const form = await this.workflowRepository.getOnboardingForm(candidate.id);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    const existingPendingEvent = await prisma.candidateEvent.findFirst({
      where: {
        candidateId: candidate.id,
        eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
        status: EventStatus.PENDING,
      },
    });
    if (existingPendingEvent) {
      throw new ErrorHandler(
        "You already have a pending change request. Please wait for it to be resolved.",
        409,
      );
    }

    const candidateStep = form.workflow.steps.find((s) => s.role === Role.CANDIDATE);
    const candidateStepOrder = candidateStep?.stepOrder ?? 5;

    // A change request is "in progress" whenever the form has been reset
    // behind the candidate's own step and hasn't made it back yet.
    if (form.status === "IN_PROGRESS" && form.currentStepOrder < candidateStepOrder) {
      throw new ErrorHandler(
        "You already have a pending change request. Please wait for it to be resolved.",
        409,
      );
    }

    // Route to whichever role actually onboarded (created) this candidate —
    // usually Division ER, but Division Head created some candidates
    // directly — not a hardcoded Division ER step.
    const creator = await this.userRepository.findById(form.createdBy);
    const creatorRole = creator?.role && CREATOR_CAPABLE_ROLES.includes(creator.role)
      ? creator.role
      : Role.DIVISION_ER;
    const creatorStep = form.workflow.steps.find((s) => s.role === creatorRole);
    if (!creatorStep) {
      throw new ErrorHandler(
        `${creatorRole} is not part of this candidate's workflow`,
        500,
      );
    }

    const previousFormState: PreviousFormState = {
      currentStepOrder: form.currentStepOrder,
      status: form.status,
    };

    const result = await this.executeInTransaction(async (tx) => {
      const event = await tx.candidateEvent.create({
        data: {
          candidateId: candidate.id,
          eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
          createdBy: actor.id,
          status: EventStatus.PENDING,
        },
      });

      await tx.candidateOfferLetterChangeRequest.create({
        data: {
          eventId: event.id,
          changeType: payload.changeType,
          requestedDetails: payload.requestedDetails,
          previousFormState: previousFormState as unknown as Prisma.InputJsonValue,
        },
      });

      // Deliberately does NOT check hasApprovedOfferLetter — that guard
      // blocks *staff*-initiated corrections after signing; this is the
      // candidate-initiated path that's supposed to be allowed exactly then.
      const changeTypeLabel = CHANGE_TYPE_LABELS[payload.changeType] ?? payload.changeType;
      const comment = `Candidate requested a change (${changeTypeLabel}): ${payload.requestedDetails}`;

      // A RETURNED marker recorded just before the creator's PENDING
      // transaction is what makes this request surface in the creator's
      // "Corrections" list rather than the plain Pending one — see
      // CHANGE_REQUEST_MARKER_ROLE for why its role is a synthetic value,
      // not Role.CANDIDATE.
      if (candidateStep) {
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidate.id,
            stepOrder: candidateStep.stepOrder,
            role: CHANGE_REQUEST_MARKER_ROLE,
            action: "RETURNED",
            actedBy: actor.id,
            comment,
          },
          tx,
        );
      }

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidate.id,
          stepOrder: creatorStep.stepOrder,
          role: creatorRole,
          action: "PENDING",
          actedBy: actor.id,
          comment,
        },
        tx,
      );
      await this.workflowRepository.updateFormStep(candidate.id, creatorStep.stepOrder, tx);

      return event;
    });

    await this.appNotificationService.notifyRole(creatorRole as Role, {
      title: "Offer Letter Change Request",
      message: `${candidate.fullName} has requested a change to their offer letter. Please review and update their details.`,
      candidateId: candidate.id,
      candidateName: candidate.fullName,
      event: "OFFER_LETTER_CHANGE_REQUEST",
      divisionCode: candidate.divisionCode,
    });

    return {
      success: true,
      message: `Change request submitted. It has been routed to ${creatorRole === Role.DIVISION_HEAD ? "Division Head" : "Division ER"} for review.`,
      data: { eventId: result.id },
    };
  }

  /**
   * The creator's (Division ER or Division Head, whichever onboarded this
   * candidate) step: apply the candidate's data corrections and forward to
   * the next workflow step. Mirrors the linear-advance pattern already used
   * by onboarding.approver.service.ts::approve() — not the existing
   * division.service.ts::updateCandidate(), which assumes a prior
   * "returned to me" transaction to send back to (there isn't one here,
   * since this reset originates from the candidate, not a downstream bounce
   * back), and would throw "Sender data not found" for a candidate who's
   * never been through a correction cycle before.
   */
  async editAndAdvanceByCreator(
    candidateId: string,
    actor: OfferLetterChangeActor,
    candidateUpdateData: Prisma.CandidateUpdateInput,
    comment?: string,
  ) {
    if (!CREATOR_CAPABLE_ROLES.includes(actor.role)) {
      throw new ErrorHandler(
        "Only Division ER or Division Head can perform this action",
        403,
      );
    }

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    const currentWorkflowStep = form.workflow.steps.find(
      (s) => s.stepOrder === form.currentStepOrder,
    );
    if (currentWorkflowStep?.role !== actor.role) {
      throw new ErrorHandler(
        `This candidate is not currently pending ${actor.role} review`,
        400,
      );
    }

    const nextStep = await this.workflowRepository.getNextStep(
      form.workflowId,
      currentWorkflowStep.stepOrder,
    );
    if (!nextStep) {
      throw new ErrorHandler(
        `No approval step configured after ${actor.role}`,
        400,
      );
    }

    const result = await this.executeInTransaction(async (tx) => {
      if (Object.keys(candidateUpdateData).length > 0) {
        const activeReq = await tx.candidateOfferLetterChangeRequest.findFirst({
          where: {
            previousCandidateData: { equals: Prisma.DbNull },
            event: {
              candidateId,
              eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
              status: EventStatus.PENDING,
            },
          },
          orderBy: { createdAt: "desc" },
        });
        if (activeReq) {
          const existingCandidate = await tx.candidate.findUnique({
            where: { id: candidateId },
          });
          if (existingCandidate) {
            const snapshot: PreviousCandidateSnapshot = {
              positionAppliedFor: existingCandidate.positionAppliedFor,
              divisionCode: existingCandidate.divisionCode,
              subdivisionCode: existingCandidate.subdivisionCode,
              departmentId: existingCandidate.departmentId,
              designationId: existingCandidate.designationId,
              grade: existingCandidate.grade,
              employmentType: existingCandidate.employmentType,
              commencementDate: existingCandidate.commencementDate?.toISOString(),
              joiningDate: existingCandidate.joiningDate?.toISOString() ?? null,
              contractEndDate: existingCandidate.contractEndDate?.toISOString(),
              probationPeriod: existingCandidate.probationPeriod,
              shiftTime: existingCandidate.shiftTime,
              workLocation: existingCandidate.workLocation,
              basicSalary: existingCandidate.basicSalary,
              epfEtfDeduction: existingCandidate.epfEtfDeduction,
              otherAllowance: existingCandidate.otherAllowance,
              currencyType: existingCandidate.currencyType,
            };
            await tx.candidateOfferLetterChangeRequest.update({
              where: { id: activeReq.id },
              data: {
                previousCandidateData: snapshot as unknown as Prisma.InputJsonValue,
              },
            });
          }
        }
        // Never wipe out or re-create system-generated offer/contract documents
        // when Division ER saves the edit form during a change request:
        // excluding them from deleteMany preserves OFFER-LOCAL, and excluding
        // them from create prevents a P2002 unique-fileKey collision when the
        // edit form includes them in dto.documents.
        if (
          candidateUpdateData.documents &&
          typeof candidateUpdateData.documents === "object"
        ) {
          const systemDocTypes: string[] = [
            DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
            DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
            DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
            DOCUMENT_TYPES.CENTRAL_TEAM_CONTRACT,
          ];
          const docsOp = candidateUpdateData.documents as {
            deleteMany?: unknown;
            create?: Array<{ documentType: string }>;
          };
          if ("deleteMany" in docsOp) {
            docsOp.deleteMany = {
              documentType: { notIn: systemDocTypes },
            };
          }
          if (Array.isArray(docsOp.create)) {
            docsOp.create = docsOp.create.filter(
              (d) => !systemDocTypes.includes(d.documentType),
            );
          }
        }
        await this.candidateRepository.update(candidateId, candidateUpdateData, tx);
      }

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidateId,
          stepOrder: currentWorkflowStep.stepOrder,
          role: actor.role,
          action: "APPROVED",
          actedBy: actor.id,
          comment,
        },
        tx,
      );
      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidateId,
          stepOrder: nextStep.stepOrder,
          role: nextStep.role,
          action: "PENDING",
          actedBy: actor.id,
        },
        tx,
      );
      await this.workflowRepository.updateFormStep(candidateId, nextStep.stepOrder, tx);

      return {
        success: true,
        message: `Updated and forwarded to ${nextStep.role}.`,
      };
    });

    const candidate = await this.candidateRepository.findById(candidateId);
    if (candidate) {
      await this.appNotificationService.notifyRole(nextStep.role as Role, {
        title: "Offer Letter Change Request Pending Approval",
        message: `${candidate.fullName}'s offer letter change request has been updated and forwarded for your approval.`,
        candidateId: candidate.id,
        candidateName: candidate.fullName,
        event: "OFFER_LETTER_CHANGE_REQUEST",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });
    }

    return result;
  }

  /**
   * Reject an active offer letter change request (Division Head, Onboarding
   * Reviewer, Onboarding Approver, or Onboarding Head).
   *
   * Restores the candidate's original fields and OnboardingForm step/status so
   * the original offer letter remains completely unchanged, closes the change
   * request event as REJECTED, and notifies the relevant stakeholders.
   */
  async rejectChangeRequest(
    candidateId: string,
    actor: { id: string; role: string; email?: string; name?: string },
    comment: string,
  ) {
    if (!REJECT_CAPABLE_ROLES.includes(actor.role)) {
      throw new ErrorHandler(
        "Only Division Head, Onboarding Reviewer, Onboarding Approver, or Onboarding Head can reject an offer letter change request",
        403,
      );
    }
    if (!comment || !comment.trim()) {
      throw new ErrorHandler("Rejection reason is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const activeEvent = await prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
        status: EventStatus.PENDING,
      },
      include: { offerLetterChangeRequest: true },
      orderBy: { createdAt: "desc" },
    });

    if (!activeEvent || !activeEvent.offerLetterChangeRequest) {
      throw new ErrorHandler(
        "No active offer letter change request found for this candidate",
        404,
      );
    }

    const changeReq = activeEvent.offerLetterChangeRequest;
    const prevForm = changeReq.previousFormState as PreviousFormState | null;
    const prevCandidate =
      changeReq.previousCandidateData as PreviousCandidateSnapshot | null;

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    const candidateStepOrder =
      form?.workflow.steps.find((s) => s.role === Role.CANDIDATE)?.stepOrder ?? 5;

    await this.executeInTransaction(async (tx) => {
      if (prevCandidate) {
        await tx.candidate.update({
          where: { id: candidateId },
          data: {
            ...(prevCandidate.positionAppliedFor !== undefined && {
              positionAppliedFor: prevCandidate.positionAppliedFor,
            }),
            ...(prevCandidate.divisionCode !== undefined && {
              divisionCode: prevCandidate.divisionCode,
            }),
            ...(prevCandidate.subdivisionCode !== undefined && {
              subdivisionCode: prevCandidate.subdivisionCode,
            }),
            ...(prevCandidate.departmentId !== undefined && {
              departmentId: prevCandidate.departmentId,
            }),
            ...(prevCandidate.designationId !== undefined && {
              designationId: prevCandidate.designationId,
            }),
            ...(prevCandidate.grade !== undefined && {
              grade: prevCandidate.grade,
            }),
            ...(prevCandidate.employmentType !== undefined && {
              employmentType: prevCandidate.employmentType as Prisma.CandidateUpdateInput["employmentType"],
            }),
            ...(prevCandidate.commencementDate && {
              commencementDate: new Date(prevCandidate.commencementDate),
            }),
            ...(prevCandidate.joiningDate !== undefined && {
              joiningDate: prevCandidate.joiningDate
                ? new Date(prevCandidate.joiningDate)
                : null,
            }),
            ...(prevCandidate.contractEndDate && {
              contractEndDate: new Date(prevCandidate.contractEndDate),
            }),
            ...(prevCandidate.probationPeriod !== undefined && {
              probationPeriod: prevCandidate.probationPeriod,
            }),
            ...(prevCandidate.shiftTime !== undefined && {
              shiftTime: prevCandidate.shiftTime,
            }),
            ...(prevCandidate.workLocation !== undefined && {
              workLocation: prevCandidate.workLocation,
            }),
            ...(prevCandidate.basicSalary !== undefined && {
              basicSalary: prevCandidate.basicSalary,
            }),
            ...(prevCandidate.epfEtfDeduction !== undefined && {
              epfEtfDeduction: prevCandidate.epfEtfDeduction,
            }),
            ...(prevCandidate.otherAllowance !== undefined && {
              otherAllowance: prevCandidate.otherAllowance,
            }),
            ...(prevCandidate.currencyType !== undefined && {
              currencyType: prevCandidate.currencyType,
            }),
          },
        });
      }

      if (form) {
        const restoreStepOrder = prevForm?.currentStepOrder ?? candidateStepOrder;
        const restoreStatus = prevForm?.status ?? "IN_PROGRESS";
        await tx.onboardingForm.update({
          where: { id: candidateId },
          data: {
            currentStepOrder: restoreStepOrder,
            status: restoreStatus as Prisma.OnboardingFormUpdateInput["status"],
          },
        });
      }

      if (prevForm?.previousOfferLetterKey) {
        await tx.candidateDocument.updateMany({
          where: {
            candidateId,
            documentType: DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
          },
          data: {
            fileKey: prevForm.previousOfferLetterKey,
          },
        });
      }

      await tx.candidateEvent.update({
        where: { id: activeEvent.id },
        data: { status: EventStatus.REJECTED },
      });

      await tx.candidateOfferLetterChangeRequest.update({
        where: { id: changeReq.id },
        data: {
          rejectionReason: comment.trim(),
          rejectedBy: actor.id,
          rejectedAt: new Date(),
        },
      });

      if (form) {
        const changeTypeLabel =
          CHANGE_TYPE_LABELS[changeReq.changeType] ?? changeReq.changeType;
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateId,
            stepOrder: form.currentStepOrder,
            role: CHANGE_REQUEST_MARKER_ROLE,
            action: "REJECTED",
            actedBy: actor.id,
            comment: `Offer letter change request (${changeTypeLabel}) rejected by ${actor.role}: ${comment.trim()}`,
          },
          tx,
        );
      }
    });

    const changeTypeLabel =
      CHANGE_TYPE_LABELS[changeReq.changeType] ?? changeReq.changeType;
    const rejectorName = actor.name || actor.role;

    await this.appNotificationService.notifyUserById(activeEvent.createdBy, {
      title: "Offer Letter Change Request Rejected",
      message: `Your ${changeTypeLabel} request was rejected by ${rejectorName}. Reason: ${comment.trim()}. Your original offer letter remains unchanged.`,
      candidateId: candidate.id,
      candidateName: candidate.fullName,
      event: "OFFER_LETTER_CHANGE_REQUEST_REJECTED",
      redirectUrl: "/candidate/dashboard",
    });

    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "Offer Letter Change Request Rejected",
      message: `${candidate.fullName}'s ${changeTypeLabel} request was rejected by ${rejectorName}. Reason: ${comment.trim()}.`,
      candidateId: candidate.id,
      candidateName: candidate.fullName,
      event: "OFFER_LETTER_CHANGE_REQUEST_REJECTED",
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });

    if (actor.role !== Role.DIVISION_HEAD) {
      await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
        title: "Offer Letter Change Request Rejected",
        message: `${candidate.fullName}'s ${changeTypeLabel} request was rejected by ${rejectorName}. Reason: ${comment.trim()}.`,
        candidateId: candidate.id,
        candidateName: candidate.fullName,
        event: "OFFER_LETTER_CHANGE_REQUEST_REJECTED",
        divisionCode: candidate.divisionCode,
        subdivisionCode: candidate.subdivisionCode ?? undefined,
      });
    }

    return {
      success: true,
      message:
        "Offer letter change request rejected. Original offer letter remains unchanged.",
    };
  }

  /** Whether the candidate has an active change request, can submit one, or had one rejected. */
  async getMyActiveRequest(candidateEmail: string) {
    const candidate = await this.candidateRepository.findByEmail(candidateEmail);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepository.getOnboardingForm(candidate.id);
    const offerTransaction =
      await this.workflowRepository.getTheLastApprovalTransaction(
        candidate.id,
        Role.CANDIDATE,
      );

    const canRequestChange =
      !candidate.isExpat &&
      !candidate.divisionErMarkJoined &&
      !!offerTransaction &&
      (offerTransaction.action === ApprovalAction.PENDING ||
        offerTransaction.action === ApprovalAction.APPROVED);

    const activeRequest = await prisma.candidateOfferLetterChangeRequest.findFirst({
      where: {
        event: {
          candidateId: candidate.id,
          eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
          status: EventStatus.PENDING,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (activeRequest && form) {
      const pendingStep = form.workflow.steps.find(
        (s) => s.stepOrder === form.currentStepOrder,
      );

      return {
        inProgress: true,
        canRequestChange: false,
        changeType: activeRequest.changeType,
        requestedDetails: activeRequest.requestedDetails,
        pendingRole: pendingStep?.role ?? null,
      };
    }

    const latestResolved = await prisma.candidateOfferLetterChangeRequest.findFirst({
      where: {
        event: {
          candidateId: candidate.id,
          eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
          status: { in: [EventStatus.APPROVED, EventStatus.REJECTED] },
        },
      },
      include: { event: { select: { status: true } } },
      orderBy: { createdAt: "desc" },
    });

    const lastRejected =
      latestResolved?.event.status === EventStatus.REJECTED
        ? latestResolved
        : null;

    return {
      inProgress: false,
      canRequestChange,
      lastRejectedRequest: lastRejected
        ? {
            changeType: lastRejected.changeType,
            requestedDetails: lastRejected.requestedDetails,
            rejectionReason: lastRejected.rejectionReason,
            rejectedAt: lastRejected.rejectedAt,
          }
        : null,
    };
  }

  /**
   * Returns the active PENDING offer letter change request for the given
   * candidate (if any), so Division ER, Division Head, Onboarding Reviewer,
   * and Onboarding Approver can see what the candidate requested and act on it.
   */
  async getActiveRequestForCandidate(candidateId: string) {
    return prisma.candidateOfferLetterChangeRequest.findFirst({
      where: {
        event: {
          candidateId,
          eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
          status: EventStatus.PENDING,
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }
}
