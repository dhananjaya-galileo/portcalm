// restamping.service.ts
import { readFileSync, unlinkSync, existsSync } from "fs";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { S3Service } from "../../../services/s3.service";
import { PDFCompressionService } from "../../../services/pdfCompression.service";
import {
  EmployeeEventType,
  ApprovalStatus,
  EventStatus,
} from "../../../../prisma/generated/prisma/enums";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { PcecService } from "../../visa/services/pcec.service";

export interface UploadedLocalFile {
  localPath: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface RestampingPayload {
  visaImmigrationId: string;
  passportNumber: string;
  passportFullName: string;
  passportNationality: string;
  passportPlaceIssued: string;
  passportDateIssued: string; // ISO date string
  passportDateExpiry: string; // ISO date string
  passportComments?: string | null;
  file?: UploadedLocalFile;
}

export class RestampingService {
  private s3Service = new S3Service();
  private divisionsRepository = new DivisionsRepository();
  private pcecService = new PcecService();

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
      eventType: EmployeeEventType.RESTAMPING,
      employee: {
        ...(filteredProductCodes.length
          ? { divisionCode: { in: filteredProductCodes } }
          : {}),
        ...(filteredLobCodes.length
          ? { subdivisionCode: { in: filteredLobCodes } }
          : {}),
        isDeleted: false,
      },
      ...(search
        ? {
            OR: [
              {
                employee: {
                  fullName: { contains: search, mode: "insensitive" as const },
                },
              },
              {
                employee: {
                  email: { contains: search, mode: "insensitive" as const },
                },
              },
              {
                employee: {
                  nicOrPassport: { contains: search, mode: "insensitive" as const },
                },
              },
              {
                employee: {
                  subdivisionCode: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
              },
              {
                restampRequests: {
                  some: {
                    passportNumber: {
                      contains: search,
                      mode: "insensitive" as const,
                    },
                  },
                },
              },
              {
                restampRequests: {
                  some: {
                    passportFullName: {
                      contains: search,
                      mode: "insensitive" as const,
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const include = {
      employee: {
        select: {
          id: true,
          fullName: true,
          employeeNo: true,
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
      prisma.employeeEvent.findMany({
        where: whereClause,
        include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.employeeEvent.count({ where: whereClause }),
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

  async submitRestamping(
    employeeId: string,
    createdBy: string,
    payload: RestampingPayload,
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

    // ── 1. Verify the visa immigration record belongs to this employee ───────
    const visaImmigration = await prisma.employeeVisaImmigration.findFirst({
      where: { id: visaImmigrationId, employeeId },
    });

    if (!visaImmigration) {
      throw new ErrorHandler(
        "Visa immigration record not found for this employee",
        404,
      );
    }

    // ── 2. Block if this visa immigration already has a pending restamp request
    // A pending request means isApplied=false and its event is still active.
    // This prevents the same passport from being submitted multiple times before
    // the current request is approved/rejected.
    const pendingRequest = await prisma.employeeRestampRequest.findFirst({
      where: {
        visaImmigrationId,
        isApplied: false,
        event: {
          status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
        },
      },
    });

    if (pendingRequest) {
      throw new ErrorHandler(
        "A restamping request for this passport is already pending approval. Please wait for it to be resolved before submitting again.",
        409,
      );
    }

    // ── 3. Find active RESTAMPING approval template ──────────────────────────
    const template = await prisma.approvalTemplate.findFirst({
      where: { eventType: EmployeeEventType.RESTAMPING, isActive: true },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });

    if (!template) {
      throw new ErrorHandler(
        "No active approval template found for RESTAMPING. Please configure one in Visa Approval settings.",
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

    // ── 4. Check if there is an existing active event to reuse ───────────────
    const existingEvent = await prisma.employeeEvent.findFirst({
      where: {
        employeeId,
        eventType: EmployeeEventType.RESTAMPING,
        status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      },
    });

    // ── 5. Upload file to S3 before the DB transaction ───────────────────────
    // Key format follows existing conventions:
    //   SELF relation  → employees/{employeeId}/RE_STAMPING_{timestamp}.ext
    //   Dependent      → visa-immigration/{visaImmigrationId}/RE_STAMPING_{timestamp}.ext
    // The file is stored now; actual EmployeeDocument record is NOT created here.
    // It will be created when the request is applied (on approval).
    let s3Key: string | undefined;
    let s3FileName: string | undefined;

    if (file) {
      const isSelf =
        !visaImmigration.relationWithCandidate ||
        visaImmigration.relationWithCandidate === "SELF";

      const extension = file.originalName.split(".").pop() ?? "pdf";

      s3Key = isSelf
        ? this.s3Service.generateEntityKey(
            "employees",
            employeeId,
            DOCUMENT_TYPES.RE_STAMPING,
          )
        : this.s3Service.generateEntityKey(
            "visa-immigration",
            visaImmigrationId,
            DOCUMENT_TYPES.RE_STAMPING,
          );

      s3FileName = `${DOCUMENT_TYPES.RE_STAMPING}.${extension}`;

      let buffer = readFileSync(file.localPath);

      // Compress passport PDFs before upload to save S3 space
      if (file.mimeType === "application/pdf") {
        const originalSize = buffer.length;
        try {
          const compressionResult =
            await PDFCompressionService.compressPassportPDF(buffer);
          buffer = compressionResult.compressedBuffer as any;
          console.log(
            `[Passport Compression] RE_STAMPING: ${(originalSize / 1024 / 1024).toFixed(2)}MB → ${(buffer.length / 1024 / 1024).toFixed(2)}MB`,
          );
        } catch (error) {
          console.warn(`[Passport Compression Failed] RE_STAMPING:`, error);
          // Continue with uncompressed file if compression fails
        }
      }

      await this.s3Service.uploadFile({
        key: s3Key,
        body: buffer,
        contentType: file.mimeType,
      });

      if (existsSync(file.localPath)) {
        unlinkSync(file.localPath);
      }
    }

    // ── 6. Run DB operations in a transaction ─────────────────────────────────
    // IMPORTANT: EmployeeVisaImmigration and EmployeePreviousPassport are NOT
    // touched here. Actual passport data only changes when the request is approved.
    return prisma.$transaction(async (tx) => {
      // 6a. Reuse existing active event or create a new one
      let eventId: string;
      let approvalId: string | null = null;
      let reused = false;

      if (existingEvent) {
        eventId = existingEvent.id;
        reused = true;
      } else {
        const event = await tx.employeeEvent.create({
          data: {
            employeeId,
            eventType: EmployeeEventType.RESTAMPING,
            createdBy,
          },
        });
        eventId = event.id;

        const approval = await tx.employeeApproval.create({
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

      // 6b. Reset passport handover/collection flags so the new restamp cycle
      //     can be tracked from scratch.
      //     SELF relation → reset on the Employee record.
      //     Dependant     → reset on the EmployeeVisaImmigration record.
      const isSelfRelation =
        !visaImmigration.relationWithCandidate ||
        visaImmigration.relationWithCandidate === "SELF";

      if (isSelfRelation) {
        await tx.employee.update({
          where: { id: employeeId },
          data: { isPassportHandOvered: false, isPassportCollected: false },
        });
      } else {
        await tx.employeeVisaImmigration.update({
          where: { id: visaImmigrationId },
          data: { isPassportHandOvered: false, isPassportCollected: false },
        });
      }

      // 6c. Create a staging EmployeeRestampRequest (no passport data changed yet)
      const restampRequest = await tx.employeeRestampRequest.create({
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
          ? "Restamping request submitted and added to the existing active event. Passport data will be updated once approved."
          : "Restamping request submitted. Approval workflow has been initiated. Passport data will be updated once approved.",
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

  // ── Called by the approval action when the event is approved ────────────────
  // Applies all pending restamp requests for the event:
  // archives old passports, updates visa immigration records, saves documents.
  async applyRestampingRequests(eventId: string) {
    const requests = await prisma.employeeRestampRequest.findMany({
      where: { eventId, isApplied: false },
      include: {
        visaImmigration: true,
        event: { select: { employeeId: true } },
      },
    });

    if (requests.length === 0) return;

    await prisma.$transaction(async (tx) => {
      for (const req of requests) {
        const vi = req.visaImmigration;

        // Archive current passport
        await tx.employeePreviousPassport.create({
          data: {
            visaImmigrationId: req.visaImmigrationId,
            passportNumber: vi.passportNumber,
            dateIssued: vi.passportDateIssued,
            dateExpiry: vi.passportDateExpiry,
            placeIssued: vi.passportPlaceIssued,
          },
        });

        // Update visa immigration with new passport details
        await tx.employeeVisaImmigration.update({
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

        // Save document record if a file was uploaded
        if (req.documentFileKey && req.documentFileName) {
          await tx.employeeDocument.upsert({
            where: { fileKey: req.documentFileKey },
            update: {
              documentType: DOCUMENT_TYPES.RE_STAMPING,
              fileName: req.documentFileName,
              fileSize: req.documentFileSize ?? null,
              mimeType: req.documentMimeType ?? null,
              isApproved: false,
            },
            create: {
              employeeId: req.event.employeeId,
              visaImmigrationId: req.visaImmigrationId,
              documentType: DOCUMENT_TYPES.RE_STAMPING,
              fileName: req.documentFileName,
              fileKey: req.documentFileKey,
              fileSize: req.documentFileSize ?? null,
              mimeType: req.documentMimeType ?? null,
              isApproved: false,
            },
          });
        }

        // Mark the request as applied
        await tx.employeeRestampRequest.update({
          where: { id: req.id },
          data: { isApplied: true },
        });
      }
    });
  }

  // ── Approval queries ────────────────────────────────────────────────────────

  /** Returns RESTAMPING events whose approval is currently pending at the
   *  acting user's role, scoped to that user's division. */
  async getRestampingEventsForApproval(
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
      eventType: EmployeeEventType.RESTAMPING,
      status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      employee: {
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
              {
                employee: {
                  fullName: { contains: search, mode: "insensitive" as const },
                },
              },
              {
                employee: {
                  email: { contains: search, mode: "insensitive" as const },
                },
              },
              {
                employee: {
                  nicOrPassport: { contains: search, mode: "insensitive" as const },
                },
              },
              {
                employee: {
                  subdivisionCode: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
              },
              {
                restampRequests: {
                  some: {
                    passportNumber: {
                      contains: search,
                      mode: "insensitive" as const,
                    },
                  },
                },
              },
              {
                restampRequests: {
                  some: {
                    passportFullName: {
                      contains: search,
                      mode: "insensitive" as const,
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const include = {
      employee: {
        select: {
          id: true,
          fullName: true,
          employeeNo: true,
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
          templateId: true,
          pendingAt: {
            select: {
              id: true,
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
      prisma.employeeEvent.findMany({
        where: whereClause,
        include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.employeeEvent.count({ where: whereClause }),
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

  /** Approve or reject a RESTAMPING event approval.
   *  - APPROVE: advance to next step, or fully approve + apply passport changes.
   *  - REJECT:  mark event/approval rejected so Division ER can correct and resubmit. */
  async actOnRestampingApproval(
    eventId: string,
    action: "APPROVE" | "REJECT",
    actedByUserId: string,
    userRole: string,
    comment?: string,
  ) {
    // ── Load event with approval and all template steps ──────────────────────
    const event = await prisma.employeeEvent.findUnique({
      where: { id: eventId },
      include: {
        employee: true,
        approval: {
          include: {
            pendingAt: {
              include: { role: true },
            },
            template: {
              include: { steps: { orderBy: { stepOrder: "asc" } } },
            },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Restamping event not found", 404);
    if (!event.approval)
      throw new ErrorHandler("No approval record found for this event", 404);

    const approval = event.approval;

    // ── Verify the acting user's role matches the expected step role ──────────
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
      // ── Record the transaction ───────────────────────────────────────────────
      await tx.employeeApprovalTransaction.create({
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
        await tx.employeeApproval.update({
          where: { id: approval.id },
          data: { status: "REJECTED" },
        });
        await tx.employeeEvent.update({
          where: { id: eventId },
          data: { status: "REJECTED" },
        });

        return {
          success: true,
          fullyApproved: false,
          message:
            "Restamping request rejected. Division ER has been notified to make corrections.",
        };
      }

      // ── Approve: check for next step ─────────────────────────────────────────
      const nextStep = allSteps.find((s) => s.stepOrder > currentStepOrder);

      if (nextStep) {
        await tx.employeeApproval.update({
          where: { id: approval.id },
          data: {
            currentStep: nextStep.stepOrder,
            pendingAtId: nextStep.id,
            status: ApprovalStatus.PENDING,
          },
        });
        await tx.employeeEvent.update({
          where: { id: eventId },
          data: { status: "IN_APPROVAL" },
        });

        return {
          success: true,
          fullyApproved: false,
          message: `Approved. Moved to step ${nextStep.stepOrder}.`,
        };
      }

      // ── Final step approved: apply passport changes + mark complete ───────────
      await tx.employeeApproval.update({
        where: { id: approval.id },
        data: { status: "APPROVED" },
      });
      await tx.employeeEvent.update({
        where: { id: eventId },
        data: { status: "APPROVED" },
      });

      const requests = await tx.employeeRestampRequest.findMany({
        where: { eventId, isApplied: false },
        include: {
          visaImmigration: true,
          event: { select: { employee: true } },
        },
      });

      for (const req of requests) {
        const vi = req.visaImmigration;
        // console.log("requests -----------------", JSON.stringify(vi, null, 2));

        await tx.employeePreviousPassport.create({
          data: {
            visaImmigrationId: req.visaImmigrationId,
            passportNumber: vi.passportNumber,
            dateIssued: vi.passportDateIssued,
            dateExpiry: vi.passportDateExpiry,
            placeIssued: vi.passportPlaceIssued,
          },
        });

        await tx.employeeVisaImmigration.update({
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

        if (vi.relationWithCandidate === "SELF") {
          await tx.employee.update({
            where: { id: vi.employeeId },
            data: { nicOrPassport: req.passportNumber },
          });
        }

        if (req.documentFileKey && req.documentFileName) {
          await tx.employeeDocument.upsert({
            where: { fileKey: req.documentFileKey },
            update: {
              documentType: DOCUMENT_TYPES.RE_STAMPING,
              fileName: req.documentFileName,
              fileSize: req.documentFileSize ?? null,
              mimeType: req.documentMimeType ?? null,
              isApproved: true,
            },
            create: {
              employeeId: req.event.employee.id,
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

        await tx.employeeRestampRequest.update({
          where: { id: req.id },
          data: { isApplied: true },
        });
      }

      // ── Add employee to PCEC RESTAMPING batch (inside tx so failures abort approval) ──
      const division = await tx.divisions.findFirst({
        where: { productCode: event.employee.divisionCode },
      });
      if (!division)
        throw new ErrorHandler(
          "Division not found for PCEC batch assignment",
          400,
        );

      const subDivision = event.employee.subdivisionCode
        ? await tx.subDivisions.findFirst({ where: { lobCode: event.employee.subdivisionCode } })
        : null;

      const pcecBatch = await this.pcecService.findOrCreateEmployeePcecBatch(tx, {
        purpose: "RESTAMPING",
        divisionId: division.id,
        subDivisionId: subDivision?.id,
      });

      await this.pcecService.addEmployeeToPcecBatch(tx, pcecBatch.id, event.employee.id);

      return {
        success: true,
        fullyApproved: true,
        message:
          "Fully approved. Passport details have been updated successfully.",
      };
    });

    return { success: txResult.success, message: txResult.message };
  }

  // ── Correction + Reapply ─────────────────────────────────────────────────────

  /** Division ER can update a staged restamp request's new passport details after
   *  the event has been REJECTED. Does NOT touch actual visa immigration data. */
  async updateRestampRequest(
    eventId: string,
    requestId: string,
    userId: string,
    payload: Omit<RestampingPayload, "visaImmigrationId" | "file">,
  ) {
    const event = await prisma.employeeEvent.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new ErrorHandler("Event not found", 404);
    if (event.status !== "REJECTED") {
      throw new ErrorHandler(
        "Restamp request can only be edited when the event is rejected",
        400,
      );
    }

    const request = await prisma.employeeRestampRequest.findFirst({
      where: { id: requestId, eventId, isApplied: false },
    });
    if (!request)
      throw new ErrorHandler(
        "Restamp request not found or already applied",
        404,
      );

    await prisma.employeeRestampRequest.update({
      where: { id: requestId },
      data: {
        passportNumber: payload.passportNumber,
        passportFullName: payload.passportFullName,
        passportNationality: payload.passportNationality,
        passportPlaceIssued: payload.passportPlaceIssued,
        passportDateIssued: new Date(payload.passportDateIssued),
        passportDateExpiry: new Date(payload.passportDateExpiry),
        passportComments: payload.passportComments ?? null,
      },
    });

    return { success: true, message: "Restamp request updated successfully" };
  }

  /** Reset a REJECTED restamping event back to PENDING step 1, record a
   *  RESUBMITTED transaction, so the approval workflow starts over. */
  async reapplyRestampingEvent(eventId: string, userId: string) {
    const event = await prisma.employeeEvent.findUnique({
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
    if (event.status !== "REJECTED") {
      throw new ErrorHandler("Only a rejected event can be reapplied", 400);
    }
    if (!event.approval)
      throw new ErrorHandler("No approval record found", 404);

    const firstStep = event.approval.template.steps[0];
    if (!firstStep) throw new ErrorHandler("No approval steps configured", 400);

    await prisma.$transaction(async (tx) => {
      await tx.employeeApprovalTransaction.create({
        data: {
          approvalId: event.approval!.id,
          stepOrder: firstStep.stepOrder,
          userId,
          action: "RESUBMITTED",
          actedBy: userId,
          comment: "Corrections made and resubmitted for approval",
        },
      });

      await tx.employeeApproval.update({
        where: { id: event.approval!.id },
        data: {
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: ApprovalStatus.PENDING,
        },
      });

      await tx.employeeEvent.update({
        where: { id: eventId },
        data: { status: EventStatus.PENDING },
      });
    });

    return {
      success: true,
      message: "Restamping request resubmitted for approval",
    };
  }
}
