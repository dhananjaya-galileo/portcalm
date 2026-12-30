// candidateRestamping.service.ts
import { readFileSync, unlinkSync, existsSync } from "fs";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { S3Service } from "../../../services/s3.service";
import {
  CandidateEventType,
  ApprovalStatus,
  EventStatus,
  LeBatchPurpose,
} from "../../../../prisma/generated/prisma/enums";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { CandidateRepository } from "../repositories/candidate.repository";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";

export interface UploadedLocalFile {
  localPath: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface CandidateRestampingPayload {
  visaImmigrationId: string;
  passportNumber: string;
  passportFullName: string;
  passportNationality: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportComments?: string | null;
  file?: UploadedLocalFile;
}

export class CandidateRestampingService {
  private s3Service = new S3Service();
  private divisionsRepository = new DivisionsRepository();
  private candidateRepository = new CandidateRepository();
  private leWorkOrderService = new LeWorkOrderService();

  async submitRestamping(
    candidateId: string,
    createdBy: string,
    payload: CandidateRestampingPayload,
  ) {
    const {
      visaImmigrationId,
      passportNumber,
      passportFullName,
      passportNationality,
      passportPlaceIssued,
      passportDateIssued,
      passportDateExpiry,
      passportComments,
      file,
    } = payload;

    // 1. Verify the visa immigration record belongs to this candidate
    const visaImmigration = await prisma.candidateVisaImmigration.findFirst({
      where: { id: visaImmigrationId, candidateId },
    });
    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this candidate",
        404,
      );
    }

    // 2. Block if already has a pending restamp request for this visa immigration
    const pendingRequest = await prisma.candidateRestampRequest.findFirst({
      where: {
        visaImmigrationId,
        isApplied: false,
        event: { status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] } },
      },
    });
    if (pendingRequest) {
      throw new ErrorHandler(
        "A restamping request for this passport is already pending approval. Please wait for it to be resolved.",
        409,
      );
    }

    // 3. Find active RESTAMPING candidate approval template
    const template = await prisma.candidateApprovalTemplate.findFirst({
      where: { eventType: CandidateEventType.RESTAMPING, isActive: true },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });
    if (!template) {
      throw new ErrorHandler(
        "No active approval template found for RESTAMPING. Please configure one in Approval settings.",
        400,
      );
    }
    if (!template.steps || template.steps.length === 0) {
      throw new ErrorHandler(
        "The RESTAMPING approval template has no steps configured.",
        400,
      );
    }

    const firstStep = template.steps[0];

    // 4. Check if there is an existing active event to reuse
    const existingEvent = await prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.RESTAMPING,
        status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      },
    });

    // 5. Upload file to S3 before the DB transaction
    let s3Key: string | undefined;
    let s3FileName: string | undefined;

    if (file) {
      const isSelf =
        !visaImmigration.relationWithCandidate ||
        visaImmigration.relationWithCandidate === "SELF";

      const extension = file.originalName.split(".").pop() ?? "pdf";

      s3Key = isSelf
        ? this.s3Service.generateEntityKey(
          "candidates",
          candidateId,
          DOCUMENT_TYPES.RE_STAMPING,
        )
        : this.s3Service.generateEntityKey(
          "candidate-visa-immigration",
          visaImmigrationId,
          DOCUMENT_TYPES.RE_STAMPING,
        );

      s3FileName = `${DOCUMENT_TYPES.RE_STAMPING}.${extension}`;

      const buffer = readFileSync(file.localPath);
      await this.s3Service.uploadFile({
        key: s3Key,
        body: buffer,
        contentType: file.mimeType,
      });

      if (existsSync(file.localPath)) {
        unlinkSync(file.localPath);
      }
    }

    // 6. Run DB operations in a transaction
    return prisma.$transaction(async (tx) => {
      let eventId: string;
      let approvalId: string | null = null;
      let reused = false;

      if (existingEvent) {
        eventId = existingEvent.id;
        reused = true;
      } else {
        const event = await tx.candidateEvent.create({
          data: {
            candidateId,
            eventType: CandidateEventType.RESTAMPING,
            createdBy,
          },
        });
        eventId = event.id;

        const approval = await tx.candidateApproval.create({
          data: {
            eventId,
            templateId: template.id,
            currentStep: firstStep.stepOrder,
            pendingAtId: firstStep.id,
            status: ApprovalStatus.PENDING,
          },
        });
        approvalId = approval.id;
      }

      // Reset passport handover/collection flags
      const isSelfRelation =
        !visaImmigration.relationWithCandidate ||
        visaImmigration.relationWithCandidate === "SELF";

      if (isSelfRelation) {
        await tx.candidate.update({
          where: { id: candidateId },
          data: { isPassportHandOvered: false, isPassportCollected: false },
        });
      } else {
        await tx.candidateVisaImmigration.update({
          where: { id: visaImmigrationId },
          data: { isPassportHandOvered: false, isPassportCollected: false },
        });
      }

      // Create staging CandidateRestampRequest
      const restampRequest = await tx.candidateRestampRequest.create({
        data: {
          eventId,
          visaImmigrationId,
          passportNumber,
          passportFullName,
          passportNationality,
          passportPlaceIssued,
          passportDateIssued: new Date(passportDateIssued),
          passportDateExpiry: new Date(passportDateExpiry),
          passportComments: passportComments ?? null,
          documentFileKey: s3Key ?? null,
          documentFileName: s3FileName ?? null,
          documentFileSize: file?.size ?? null,
          documentMimeType: file?.mimeType ?? null,
          isApplied: false,
        },
      });

      return {
        success: true,
        message: reused
          ? "Restamping request submitted and added to the existing active event."
          : "Restamping request submitted. Approval workflow has been initiated.",
        data: {
          eventId,
          approvalId,
          restampRequestId: restampRequest.id,
          reused,
          totalSteps: template.steps.length,
        },
      };
    });
  }

  async getCandidateRestampingEventsForApproval(
    userId: string,
    userRole: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;
    const skip = (page - 1) * limit;

    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const whereClause = {
      eventType: CandidateEventType.RESTAMPING,
      status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      candidate: {
        ...(filteredProductCodes.length
          ? { divisionCode: { in: filteredProductCodes } }
          : {}),
        ...(filteredLobCodes.length
          ? { subdivisionCode: { in: filteredLobCodes } }
          : {}),
        isDeleted: false,
      },
      approval: {
        status: ApprovalStatus.PENDING,
        pendingAt: { role: { name: userRole } },
      },
      ...(search
        ? {
          OR: [
            { candidate: { fullName: { contains: search, mode: "insensitive" as const } } },
            { candidate: { email: { contains: search, mode: "insensitive" as const } } },
            { candidate: { nicOrPassport: { contains: search, mode: "insensitive" as const } } },
            { candidate: { subdivisionCode: { contains: search, mode: "insensitive" as const } } },
            { restampRequests: { some: { passportNumber: { contains: search, mode: "insensitive" as const } } } },
            { restampRequests: { some: { passportFullName: { contains: search, mode: "insensitive" as const } } } },
          ],
        }
        : {}),
    };

    const include = {
      candidate: {
        select: {
          id: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
        },
      },
      restampRequests: {
        orderBy: { createdAt: "asc" as const },
        select: {
          id: true,
          visaImmigrationId: true,
          passportNumber: true,
          passportFullName: true,
          passportNationality: true,
          passportPlaceIssued: true,
          passportDateIssued: true,
          passportDateExpiry: true,
          passportComments: true,
          documentFileKey: true,
          isApplied: true,
          createdAt: true,
          visaImmigration: {
            select: {
              id: true,
              relationWithCandidate: true,
              passportNumber: true,
              passportFullName: true,
              passportNationality: true,
              passportPlaceIssued: true,
              passportDateIssued: true,
              passportDateExpiry: true,
              passportComments: true,
              previousPassports: {
                orderBy: { createdAt: "desc" as const },
                select: {
                  id: true,
                  passportNumber: true,
                  dateIssued: true,
                  dateExpiry: true,
                  placeIssued: true,
                  createdAt: true,
                },
              },
            },
          },
        },
      },
      approval: {
        select: {
          id: true,
          currentStep: true,
          status: true,
          pendingAt: {
            select: {
              stepOrder: true,
              role: { select: { name: true, displayName: true } },
            },
          },
          transactions: {
            orderBy: { actedAt: "asc" as const },
            select: {
              id: true,
              stepOrder: true,
              action: true,
              comment: true,
              actedAt: true,
              user: { select: { name: true, email: true } },
            },
          },
        },
      },
    };

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return {
      events,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  async getRestampingEventsByDivision(
    userId: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;
    const skip = (page - 1) * limit;

    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
        userId,
      );

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const whereClause = {
      eventType: CandidateEventType.RESTAMPING,
      candidate: {
        ...(filteredProductCodes.length
          ? { divisionCode: { in: filteredProductCodes } }
          : {}),
        ...(filteredLobCodes.length
          ? { subdivisionCode: { in: filteredLobCodes } }
          : {}),
        isDeleted: false
      },
      ...(search
        ? {
          OR: [
            { candidate: { fullName: { contains: search, mode: "insensitive" as const } } },
            { candidate: { email: { contains: search, mode: "insensitive" as const } } },
            { candidate: { nicOrPassport: { contains: search, mode: "insensitive" as const } } },
            { candidate: { subdivisionCode: { contains: search, mode: "insensitive" as const } } },
            { restampRequests: { some: { passportNumber: { contains: search, mode: "insensitive" as const } } } },
            { restampRequests: { some: { passportFullName: { contains: search, mode: "insensitive" as const } } } },
          ],
        }
        : {}),
    };

    const include = {
      candidate: {
        select: {
          id: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
        },
      },
      restampRequests: {
        orderBy: { createdAt: "asc" as const },
        select: {
          id: true,
          visaImmigrationId: true,
          passportNumber: true,
          passportFullName: true,
          passportNationality: true,
          passportPlaceIssued: true,
          passportDateIssued: true,
          passportDateExpiry: true,
          passportComments: true,
          documentFileKey: true,
          isApplied: true,
          createdAt: true,
          visaImmigration: {
            select: {
              id: true,
              relationWithCandidate: true,
              passportNumber: true,
              passportFullName: true,
              passportNationality: true,
              passportPlaceIssued: true,
              passportDateIssued: true,
              passportDateExpiry: true,
              passportComments: true,
              previousPassports: {
                orderBy: { createdAt: "desc" as const },
                select: {
                  id: true,
                  passportNumber: true,
                  dateIssued: true,
                  dateExpiry: true,
                  placeIssued: true,
                  createdAt: true,
                },
              },
            },
          },
        },
      },
      approval: {
        select: {
          id: true,
          currentStep: true,
          status: true,
          pendingAt: {
            select: {
              stepOrder: true,
              role: { select: { name: true, displayName: true } },
            },
          },
          transactions: {
            orderBy: { actedAt: "asc" as const },
            select: {
              id: true,
              stepOrder: true,
              action: true,
              comment: true,
              actedAt: true,
              user: { select: { name: true, email: true } },
            },
          },
        },
      },
    };

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return {
      events,
      scopeAssigned: filteredProductCodes.length > 0,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  async actOnRestampingApproval(
    eventId: string,
    action: "APPROVE" | "REJECT",
    actedByUserId: string,
    userRole: string,
    comment?: string,
  ) {
    const event = await prisma.candidateEvent.findUnique({
      where: { id: eventId, candidate: { isDeleted: false } },
      include: {
        candidate: true,
        approval: {
          include: {
            pendingAt: { include: { role: true } },
            template: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Restamping event not found", 404);
    if (!event.approval)
      throw new ErrorHandler("No approval record found for this event", 404);

    const approval = event.approval;

    if (approval.pendingAt.role.name !== userRole) {
      throw new ErrorHandler(
        "You are not authorised to act on this approval step",
        403,
      );
    }
    if (approval.status !== "PENDING") {
      throw new ErrorHandler("This approval has already been resolved", 409);
    }

    const allSteps = approval.template.steps;
    const currentStepOrder = approval.currentStep;

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.candidateApprovalTransaction.create({
        data: {
          approvalId: approval.id,
          stepOrder: currentStepOrder,
          userId: actedByUserId,
          action: action === "APPROVE" ? "APPROVED" : "REJECTED",
          actedBy: actedByUserId,
          comment: comment ?? null,
        },
      });

      if (action === "REJECT") {
        await tx.candidateApproval.update({
          where: { id: approval.id },
          data: { status: "REJECTED" },
        });
        await tx.candidateEvent.update({
          where: { id: eventId },
          data: { status: "REJECTED" },
        });
        return {
          success: true,
          fullyApproved: false,
          hasInvitationLetter: false,
          candidateId: null,
          message: "Restamping request rejected.",
        };
      }

      const nextStep = allSteps.find((s) => s.stepOrder > currentStepOrder);

      if (nextStep) {
        await tx.candidateApproval.update({
          where: { id: approval.id },
          data: {
            currentStep: nextStep.stepOrder,
            pendingAtId: nextStep.id,
            status: "PENDING",
          },
        });
        await tx.candidateEvent.update({
          where: { id: eventId },
          data: { status: "IN_APPROVAL" },
        });
        return {
          success: true,
          fullyApproved: false,
          hasInvitationLetter: false,
          candidateId: null,
          message: `Approved. Moved to step ${nextStep.stepOrder}.`,
        };
      }

      // Final step: apply passport changes
      await tx.candidateApproval.update({
        where: { id: approval.id },
        data: { status: "APPROVED" },
      });
      await tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: "APPROVED" },
      });

      const requests = await tx.candidateRestampRequest.findMany({
        where: { eventId, isApplied: false },
        include: {
          visaImmigration: true,
          event: { select: { candidateId: true } },
        },
      });

      const candidateId = requests[0]?.event.candidateId ?? event.candidate.id;

      // Check if the candidate has a valid invitation letter relative to leReapplyDate
      const candidateRecord = await tx.candidate.findUnique({
        where: { id: candidateId },
        select: { leReapplyDate: true },
      });

      const invitationLetterDocs = await tx.candidateDocument.findMany({
        where: {
          candidateId,
          documentType: DOCUMENT_TYPES.INVITATION_LETTER,
        },
        select: { id: true, uploadedAt: true },
        orderBy: { uploadedAt: "desc" },
      });

      let hasInvitationLetter = false;
      if (invitationLetterDocs.length > 0) {
        const leReapplyDate = candidateRecord?.leReapplyDate ?? null;
        if (leReapplyDate) {
          // Only count the letter as valid if it was uploaded on or after the last reapply date
          const latest = invitationLetterDocs[0];
          hasInvitationLetter =
            latest.uploadedAt != null && latest.uploadedAt >= leReapplyDate;
        } else {
          // No prior reapply date — any invitation letter is valid
          hasInvitationLetter = true;
        }
      }

      for (const req of requests) {
        const vi = req.visaImmigration;
        console.log("vi relation with candidate", vi.relationWithCandidate);

        await tx.candidatePreviousPassport.create({
          data: {
            visaImmigrationId: req.visaImmigrationId,
            passportNumber: vi.passportNumber,
            dateIssued: vi.passportDateIssued,
            dateExpiry: vi.passportDateExpiry,
            placeIssued: vi.passportPlaceIssued,
          },
        });

        if (vi.relationWithCandidate === "SELF") {
          await tx.candidate.update({
            where: { id: vi.candidateId },
            data: {
              nicOrPassport: req.passportNumber,
            },
          });
        }

        await tx.candidateVisaImmigration.update({
          where: { id: req.visaImmigrationId },
          data: {
            passportNumber: req.passportNumber,
            passportFullName: req.passportFullName,
            passportNationality: req.passportNationality,
            passportPlaceIssued: req.passportPlaceIssued,
            passportDateIssued: req.passportDateIssued,
            passportDateExpiry: req.passportDateExpiry,
            passportComments: req.passportComments ?? null,
          },
        });

        if (req.documentFileKey && req.documentFileName) {
          await tx.candidateDocument.upsert({
            where: { fileKey: req.documentFileKey },
            update: {
              documentType: DOCUMENT_TYPES.RE_STAMPING,
              fileName: req.documentFileName,
              fileSize: req.documentFileSize ?? null,
              mimeType: req.documentMimeType ?? null,
              isApproved: true,
            },
            create: {
              candidateId: req.event.candidateId,
              visaImmigrationId: req.visaImmigrationId,
              documentType: DOCUMENT_TYPES.RE_STAMPING,
              fileName: req.documentFileName,
              fileKey: req.documentFileKey,
              fileSize: req.documentFileSize ?? null,
              mimeType: req.documentMimeType ?? null,
              isApproved: true,
            },
          });
        }

        await tx.candidateRestampRequest.update({
          where: { id: req.id },
          data: { isApplied: true },
        });
      }

      if (hasInvitationLetter) {
        // Mark LE reapply: update all VI records, set leReapplyDate, clear isLeVisaIssued
        await tx.candidateVisaImmigration.updateMany({
          where: { candidateId },
          data: {
            landingEndorsementType: "REAPPLY",
            landingEndorsementIssuedDate: null,
          },
        });
        await tx.candidate.update({
          where: { id: candidateId },
          data: {
            leReapplyDate: new Date(),
            isLeVisaIssued: false,
          },
        });
      }

      return {
        success: true,
        fullyApproved: true,
        hasInvitationLetter,
        candidateId,
        message:
          "Fully approved. Passport details have been updated successfully.",
      };
    });

    // Add to LE work order batch outside the transaction (uses its own prisma calls)
    if (
      txResult.fullyApproved &&
      txResult.hasInvitationLetter &&
      txResult.candidateId
    ) {
      const candidate = await this.candidateRepository.findById(
        txResult.candidateId,
      );
      if (candidate?.divisionCode) {
        const division = await this.divisionsRepository.getDivisionByCode(
          candidate.divisionCode,
        );
        if (division) {
          const subDivision = candidate.subdivisionCode
            ? await prisma.subDivisions.findFirst({ where: { lobCode: candidate.subdivisionCode } })
            : null;

          await this.leWorkOrderService.addCandidateToDailyWorkOrder({
            divisionId: division.id,
            subDivisionId: subDivision!.id,
            candidateId: txResult.candidateId,
            entryType: candidate.entryType,
            purpose: LeBatchPurpose.RESTAMPING,
          });
        }
      }
    }

    return { success: txResult.success, message: txResult.message };
  }

  async reapplyRestampingEvent(eventId: string, userId: string) {
    const event = await prisma.candidateEvent.findUnique({
      where: { id: eventId },
      include: {
        approval: {
          include: {
            template: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Event not found", 404);
    if (event.status !== "REJECTED")
      throw new ErrorHandler("Only a rejected event can be reapplied", 400);
    if (!event.approval)
      throw new ErrorHandler("No approval record found", 404);

    const firstStep = event.approval.template.steps[0];
    if (!firstStep) throw new ErrorHandler("No approval steps configured", 400);

    await prisma.$transaction(async (tx) => {
      await tx.candidateApprovalTransaction.create({
        data: {
          approvalId: event.approval!.id,
          stepOrder: firstStep.stepOrder,
          userId,
          action: "RESUBMITTED",
          actedBy: userId,
          comment: "Corrections made and resubmitted for approval",
        },
      });
      await tx.candidateApproval.update({
        where: { id: event.approval!.id },
        data: {
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: "PENDING",
        },
      });
      await tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: "PENDING" },
      });
    });

    return {
      success: true,
      message: "Restamping request resubmitted for approval",
    };
  }
}
