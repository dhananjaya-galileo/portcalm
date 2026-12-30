// @ts-nocheck
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { S3Service } from "../../../services/s3.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { EmployeeMasterDataRepository } from "../repository/employeeMasterData.repository";
import { EmployeeMasterDataService } from "./employeeMasterData.service";
import fs from "fs/promises";
import {
  ApprovalStatus,
  EmployeeEventType,
} from "../../../../prisma/generated/prisma/enums";
import { RolesRepository } from "../../user/repositories/roles.repository";

type SelfServiceApprovalAction = "APPROVE" | "REJECT";

type UploadedFilesShape = {
  bankDetails?: Express.Multer.File[];
  bankConfirmationLetter?: Express.Multer.File[]; // NEW
  addressProof?: Express.Multer.File[];
  bankStatement?: Express.Multer.File[];
  bankPassbook?: Express.Multer.File[];
  otherDocuments?: Express.Multer.File[];
  birthCertificate?: Express.Multer.File[];
  educationCertificate?: Express.Multer.File[];
  gramasevaka?: Express.Multer.File[];
  [key: string]: Express.Multer.File[] | undefined;
};

// NEW: bank documents are replaced on every bank change, so they skip the
// "already approved" block.
const REPLACEABLE_DOC_TYPES: string[] = [
  DOCUMENT_TYPES.BANK_CONFIRMATION_LETTER,
  DOCUMENT_TYPES.BANK_DETAILS,
];

// NEW: the seven bank fields on the employee profile
const BANK_FIELDS = [
  "bankName",
  "bankAccountNumber",
  "accountHolderName",
  "bankBranch",
  "bankCode",
  "branchCode",
  "swiftCode",
];

export class EmployeeSelfServiceService {
  private s3Service = new S3Service();
  private divisionsRepository = new DivisionsRepository();
  private employeeRepository = new EmployeeMasterDataRepository();
  private employeeService = new EmployeeMasterDataService();
  private rolesRepository = new RolesRepository();

  // Map self-service requests onto existing event types (runtime workaround for un-migrated DBs).
  private readonly PROFILE_EVENT_TYPE = EmployeeEventType.CONTRACT_UPDATE;
  private readonly DOCUMENT_EVENT_TYPE = EmployeeEventType.VISA_TRANSFER;

  private async ensureDefaultTemplateForSelfService(args: {
    templateName: string;
    eventType: EmployeeEventType;
  }) {
    const { templateName, eventType } = args;

    const existing = await prisma.approvalTemplate.findFirst({
      where: { eventType, name: templateName, isActive: true },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });
    if (existing) return existing;

    const divisionErRole = await this.rolesRepository.findByName("DIVISION_ER");
    const hrbpRole = await this.rolesRepository.findByName("HRBP");

    if (!divisionErRole || !hrbpRole) {
      throw new ErrorHandler(
        "Required roles not found (DIVISION_ER and HRBP). Please check role seeding.",
        400,
      );
    }

    // Auto-create template and its steps (Division ER -> HRBP).
    return prisma.$transaction(async (tx) => {
      const template = await tx.approvalTemplate.create({
        data: { eventType, name: templateName, isActive: true },
      });

      await tx.approvalTemplateStep.createMany({
        data: [
          {
            templateId: template.id,
            stepOrder: 1,
            roleId: divisionErRole.id,
            canSendBack: true,
          },
          {
            templateId: template.id,
            stepOrder: 2,
            roleId: hrbpRole.id,
            canSendBack: true,
          },
        ],
      });

      const created = await tx.approvalTemplate.findUnique({
        where: { id: template.id },
        include: { steps: { orderBy: { stepOrder: "asc" } } },
      });

      if (!created) {
        throw new ErrorHandler(
          "Failed to load auto-created self-service approval template.",
          500,
        );
      }
      return created;
    });
  }

  private getFirstTemplateStep(template: { steps?: Array<{ id: string; stepOrder: number }> }) {
    const steps = template.steps ?? [];
    if (!steps.length) {
      throw new ErrorHandler("Self-service approval template has no steps configured.", 400);
    }
    return steps.sort((a, b) => a.stepOrder - b.stepOrder)[0];
  }

  private normalizeJsonArray(val: unknown): any[] {
    if (Array.isArray(val)) return val;
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
        if (
          parsed &&
          typeof parsed === "object" &&
          Array.isArray((parsed as any).documents)
        ) {
          return (parsed as any).documents;
        }
      } catch {
        return [];
      }
    }
    if (val && typeof val === "object") {
      const maybe = (val as any).documents;
      if (Array.isArray(maybe)) return maybe;
    }
    return [];
  }

  private normalizeJsonObject(val: unknown): Record<string, any> | null {
    if (!val) return null;
    if (typeof val === "object") return val as Record<string, any>;
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        if (parsed && typeof parsed === "object") return parsed as Record<string, any>;
      } catch {
        return null;
      }
    }
    return null;
  }

  async submitProfileUpdate(args: {
    email: string;
    createdByUserId: string;
    payload: Record<string, any>;
  }) {
    const { email, createdByUserId, payload } = args;

    const employee = await this.employeeRepository.findByEmail(email);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    if (employee.isExpat) {
      const GATED_FIELDS = [
        "bankName",
        "bankAccountNumber",
        "accountHolderName",
        "bankBranch",
        "bankCode",
        "branchCode",
        "swiftCode",
        "emergencyContacts",
        "languageSkills",
        "computerSkills",
        "educations",
        "personalReferences",
        "previousEmployments",
      ] as const;

      const touchesGatedField = GATED_FIELDS.some(
        (field) => payload[field] !== undefined,
      );

      if (touchesGatedField) {
        const generalContractApproved =
          await this.employeeService.isGeneralContractApproved(employee.id);
        if (!generalContractApproved) {
          throw new ErrorHandler(
            "These details can only be filled in after your General Employment Contract has been issued and approved",
            403,
          );
        }
      }
    }

    const existingEvent = await prisma.employeeEvent.findFirst({
      where: {
        employeeId: employee.id,
        eventType: this.PROFILE_EVENT_TYPE,
        status: { in: ["PENDING", "IN_APPROVAL"] },
      },
    });
    if (existingEvent) {
      throw new ErrorHandler(
        "A profile update request is already pending approval. Please wait.",
        409,
      );
    }

    // NEW: bank fields must be accompanied by a pending bank confirmation letter
    if (BANK_FIELDS.some((f) => payload[f] !== undefined)) {
      const pendingDocEvents = await prisma.employeeEvent.findMany({
        where: {
          employeeId: employee.id,
          eventType: this.DOCUMENT_EVENT_TYPE,
          status: { in: ["PENDING", "IN_APPROVAL"] },
        },
        select: { id: true },
      });

      let hasLetter = false;
      for (const ev of pendingDocEvents) {
        const stage = await prisma.employeeDocumentUploadRequest.findUnique({
          where: { eventId: ev.id },
          select: { documents: true },
        });
        if (
          this.normalizeJsonArray(stage?.documents).some(
            (d: any) =>
              d?.documentType === DOCUMENT_TYPES.BANK_CONFIRMATION_LETTER,
          )
        ) {
          hasLetter = true;
          break;
        }
      }

      if (!hasLetter) {
        throw new ErrorHandler(
          "Bank confirmation letter is mandatory when updating bank details",
          400,
        );
      }
    }

    const template = await this.ensureDefaultTemplateForSelfService({
      templateName: "SELF_PROFILE_UPDATE_DEFAULT",
      eventType: this.PROFILE_EVENT_TYPE,
    });
    if (!template) {
      throw new ErrorHandler(
        "Failed to resolve self-service approval template for profile update.",
        500,
      );
    }

    const firstStep = this.getFirstTemplateStep(template);
    const totalSteps = (template.steps ?? []).length;

    // Important: create event/approval in transaction only.
    // Do NOT create staged payload inside this transaction, because if the staging
    // tables don't exist yet Postgres marks the whole transaction as aborted.
    const created = await prisma.$transaction(async (tx) => {
      const event = await tx.employeeEvent.create({
        data: {
          employeeId: employee.id,
          eventType: this.PROFILE_EVENT_TYPE,
          createdBy: createdByUserId,
        },
      });

      const approval = await tx.employeeApproval.create({
        data: {
          eventId: event.id,
          templateId: template.id,
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: ApprovalStatus.PENDING,
        },
      });

      return {
        eventId: event.id,
        approvalId: approval.id,
        totalSteps,
      };
    });

    // Insert staged payload outside the event/approval transaction.
    try {
      await prisma.employeeProfileUpdateRequest.create({
        data: { eventId: created.eventId, payload },
      });
    } catch (err: any) {
      const msgLower = String(err?.message ?? err).toLowerCase();
      if (!msgLower.includes("employeeprofileupdaterequest") && !msgLower.includes("does not exist")) {
        throw err;
      }
    }

    return created;
  }

  async submitDocumentUpload(args: {
    email: string;
    createdByUserId: string;
    role: string;
    files: UploadedFilesShape;
  }) {
    const { email, createdByUserId, files } = args;

    const employee = await this.employeeRepository.findByEmail(email);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    // NEW: a bank details upload must be accompanied by the bank confirmation letter
    if (files.bankDetails?.length && !files.bankConfirmationLetter?.length) {
      throw new ErrorHandler(
        "Bank confirmation letter is mandatory when updating bank details",
        400,
      );
    }

    const existingEvent = await prisma.employeeEvent.findFirst({
      where: {
        employeeId: employee.id,
        eventType: this.DOCUMENT_EVENT_TYPE,
        status: { in: ["PENDING", "IN_APPROVAL"] },
      },
    });
    if (existingEvent) {
      throw new ErrorHandler(
        "A document upload request is already pending approval. Please wait.",
        409,
      );
    }

    const template = await this.ensureDefaultTemplateForSelfService({
      templateName: "SELF_DOCUMENT_UPLOAD_DEFAULT",
      eventType: this.DOCUMENT_EVENT_TYPE,
    });
    if (!template) {
      throw new ErrorHandler(
        "Failed to resolve self-service approval template for document upload.",
        500,
      );
    }

    const firstStep = this.getFirstTemplateStep(template);
    const totalSteps = (template.steps ?? []).length;

    const fieldMappings: Array<{ field: keyof UploadedFilesShape; docType: string }> = [
      { field: "bankDetails", docType: DOCUMENT_TYPES.BANK_DETAILS },
      { field: "bankConfirmationLetter", docType: DOCUMENT_TYPES.BANK_CONFIRMATION_LETTER }, // NEW
      { field: "addressProof", docType: DOCUMENT_TYPES.ADDRESS_PROOF },
      { field: "bankStatement", docType: DOCUMENT_TYPES.BANK_STATEMENT },
      { field: "bankPassbook", docType: DOCUMENT_TYPES.BANK_PASSBOOK },
      { field: "otherDocuments", docType: DOCUMENT_TYPES.OTHER_DOCUMENTS },
      { field: "birthCertificate", docType: DOCUMENT_TYPES.BIRTH_CERTIFICATE_DOC },
      { field: "educationCertificate", docType: DOCUMENT_TYPES.EDUCATIONAL_CERTIFICATES },
      { field: "gramasevaka", docType: DOCUMENT_TYPES.GRAMASEVAKA_REPORT },
    ];

    const documentsToStage: Array<{
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      mimeType?: string;
    }> = [];

    const tempFilesToDelete: string[] = [];

    for (const m of fieldMappings) {
      const fileArray = files[m.field];
      if (!fileArray?.length) continue;
      const file = fileArray[0];

      // NEW: bank documents can be replaced, so they skip the "already approved" block
      if (!REPLACEABLE_DOC_TYPES.includes(m.docType)) {
        const alreadyApproved = await prisma.employeeDocument.findFirst({
          where: {
            employeeId: employee.id,
            documentType: m.docType,
            isApproved: true,
          },
        });

        if (alreadyApproved) {
          throw new ErrorHandler(
            `Document "${m.docType}" is already approved and cannot be replaced.`,
            400,
          );
        }
      }

      const s3Key = this.s3Service.generateEntityKey(
        "employees",
        employee.id,
        m.docType,
      );

      const body = file.buffer ? file.buffer : await fs.readFile(file.path as string);
      if (file.path) tempFilesToDelete.push(file.path);

      await this.s3Service.uploadFile({
        key: s3Key,
        body,
        contentType: file.mimetype,
        metadata: {
          uploadedBy: createdByUserId,
          fieldName: m.field as string,
          documentType: m.docType,
        },
      });

      documentsToStage.push({
        documentType: m.docType,
        // Keep the name the employee uploaded (multer decodes it as latin1, so re-decode
        // as UTF-8 for Sinhala and other non-ASCII names); fall back to the type.
        fileName:
          Buffer.from(String(file.originalname ?? ""), "latin1").toString("utf8").trim() ||
          m.docType,
        fileKey: s3Key,
        fileSize: file.size,
        mimeType: file.mimetype,
      });
    }

    // Clean up local temp storage
    for (const p of tempFilesToDelete) {
      await fs.unlink(p).catch(() => { });
    }

    if (documentsToStage.length === 0) {
      throw new ErrorHandler("No documents provided for upload", 400);
    }

    const created = await prisma.$transaction(async (tx) => {
      const event = await tx.employeeEvent.create({
        data: {
          employeeId: employee.id,
          eventType: this.DOCUMENT_EVENT_TYPE,
          createdBy: createdByUserId,
        },
      });

      const approval = await tx.employeeApproval.create({
        data: {
          eventId: event.id,
          templateId: template.id,
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: ApprovalStatus.PENDING,
        },
      });

      return { eventId: event.id, approvalId: approval.id, totalSteps };
    });

    // Insert staged documents outside the event/approval transaction.
    try {
      await prisma.employeeDocumentUploadRequest.create({
        data: { eventId: created.eventId, documents: documentsToStage },
      });
    } catch (err: any) {
      const msgLower = String(err?.message ?? err).toLowerCase();
      if (!msgLower.includes("employeedocumentuploadrequest") && !msgLower.includes("does not exist")) {
        throw err;
      }
    }

    return created;
  }

  async getMySelfServiceRequests(email: string) {
    const employee = await this.employeeRepository.findByEmail(email);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const baseQuery: any = {
      where: {
        employeeId: employee.id,
        eventType: { in: [this.PROFILE_EVENT_TYPE, this.DOCUMENT_EVENT_TYPE] },
      },
      orderBy: { createdAt: "desc" },
      include: {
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
            template: {
              select: {
                steps: {
                  orderBy: { stepOrder: "asc" },
                  select: {
                    stepOrder: true,
                    role: { select: { name: true, displayName: true } },
                  },
                },
              },
            },
            transactions: {
              orderBy: { actedAt: "asc" },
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
      },
    };

    const events = await prisma.employeeEvent.findMany(baseQuery);

    // Attach staged self-service details (documents/payload) when staging tables exist.
    // This powers "what exactly was submitted" on the employee dashboard.
    return Promise.all(
      events.map(async (e: any) => {
        const staged: any = {};

        if (e.eventType === this.DOCUMENT_EVENT_TYPE) {
          try {
            const docStage = await prisma.employeeDocumentUploadRequest.findUnique({
              where: { eventId: e.id },
              select: { documents: true },
            });
            const docs = this.normalizeJsonArray(docStage?.documents);
            staged.documentsCount = docs.length;
            if (docs.length) {
              // Add signed URLs so approvers can view/download documents securely.
              // Documents are staged as JSON records containing `fileKey`.
              const enriched = await Promise.all(
                docs.map(async (d: any) => {
                  if (!d?.fileKey) return d;
                  try {
                    const fileUrl = await this.s3Service.getSignedDownloadUrl(
                      d.fileKey,
                      3600,
                    );
                    return { ...d, fileUrl };
                  } catch {
                    // If signing fails, keep the raw data and let UI hide download buttons.
                    return d;
                  }
                }),
              );
              staged.documents = enriched;
            }
          } catch (err: any) {
            staged.documentsError =
              err instanceof Error
                ? err.message
                : `Failed to load document staging request: ${String(err)}`;
          }
        }

        if (e.eventType === this.PROFILE_EVENT_TYPE) {
          try {
            const profileStage = await prisma.employeeProfileUpdateRequest.findUnique({
              where: { eventId: e.id },
              select: { payload: true },
            });
            const payloadObj = this.normalizeJsonObject(profileStage?.payload);
            staged.payloadPresent = !!(payloadObj ?? profileStage?.payload);
            staged.payload = payloadObj ?? profileStage?.payload ?? undefined;
          } catch (err: any) {
            staged.payloadError =
              err instanceof Error
                ? err.message
                : `Failed to load profile staging request: ${String(err)}`;
          }
        }

        return { ...e, staged };
      }),
    );
  }

  async getSelfServiceEventsForApproval(
    userId: string,
    userRole: string,
    tab: "PENDING" | "HISTORY" | "ALL" = "PENDING",
  ) {
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const isPendingTab = tab === "PENDING";

    const baseQuery: any = {
      where: {
        eventType: { in: [this.PROFILE_EVENT_TYPE, this.DOCUMENT_EVENT_TYPE] },
        status: isPendingTab
          ? { in: ["PENDING", "IN_APPROVAL"] }
          : { in: ["APPROVED", "REJECTED"] },
        approval: isPendingTab
          ? {
            status: ApprovalStatus.PENDING,
            pendingAt: { role: { name: userRole } },
          }
          : {
            status: { in: [ApprovalStatus.APPROVED, ApprovalStatus.REJECTED] },
          },
        employee: {
          isDeleted: false,
          divisionCode: filteredProductCodes.length ? { in: filteredProductCodes } : undefined,
          ...(filteredLobCodes.length ? { subdivisionCode: { in: filteredLobCodes } } : {}),
        },
      },
      orderBy: { createdAt: "desc" },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeNo: true,
            email: true,
            divisionCode: true,
            subdivisionCode: true,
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
            template: {
              select: {
                steps: {
                  orderBy: { stepOrder: "asc" },
                  select: {
                    stepOrder: true,
                    role: { select: { name: true, displayName: true } },
                  },
                },
              },
            },
            transactions: {
              orderBy: { actedAt: "asc" },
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
      },
    };

    const allEvents = await prisma.employeeEvent.findMany(baseQuery);

    // For history, only include items where the current role has already acted.
    // This keeps HRBP and Division ER histories scoped to their own decisions.
    const events = !isPendingTab
      ? allEvents.filter((e: any) => {
        const roleStepOrders = new Set<number>(
          (e?.approval?.template?.steps ?? [])
            .filter((s: any) => String(s?.role?.name ?? "") === userRole)
            .map((s: any) => Number(s?.stepOrder))
            .filter((n: number) => Number.isFinite(n)),
        );
        if (!roleStepOrders.size) return false;

        return (e?.approval?.transactions ?? []).some((t: any) => {
          const action = String(t?.action ?? "");
          return (
            roleStepOrders.has(Number(t?.stepOrder)) &&
            (action === "APPROVED" || action === "REJECTED")
          );
        });
      })
      : allEvents;

    // Attach staged self-service details (documents/payload) when staging tables exist.
    // This lets approvers see exactly what the employee submitted.
    return Promise.all(
      events.map(async (e: any) => {
        const staged: any = {};

        if (e.eventType === this.DOCUMENT_EVENT_TYPE) {
          try {
            const docStage = await prisma.employeeDocumentUploadRequest.findUnique({
              where: { eventId: e.id },
              select: { documents: true },
            });
            const docs = this.normalizeJsonArray(docStage?.documents);
            staged.documentsCount = docs.length;
            if (docs.length) {
              const enriched = await Promise.all(
                docs.map(async (d: any) => {
                  if (!d?.fileKey) return d;
                  try {
                    const fileUrl = await this.s3Service.getSignedDownloadUrl(
                      d.fileKey,
                      3600,
                    );
                    return { ...d, fileUrl };
                  } catch {
                    return d;
                  }
                }),
              );
              staged.documents = enriched;
            }
          } catch (err: any) {
            staged.documentsError =
              err instanceof Error
                ? err.message
                : `Failed to load document staging request: ${String(err)}`;
          }
        }

        if (e.eventType === this.PROFILE_EVENT_TYPE) {
          try {
            const profileStage = await prisma.employeeProfileUpdateRequest.findUnique({
              where: { eventId: e.id },
              select: { payload: true },
            });
            const payloadObj = this.normalizeJsonObject(profileStage?.payload);
            staged.payloadPresent = !!(payloadObj ?? profileStage?.payload);
            staged.payload = payloadObj ?? profileStage?.payload ?? undefined;
          } catch (err: any) {
            staged.payloadError =
              err instanceof Error
                ? err.message
                : `Failed to load profile staging request: ${String(err)}`;
          }
        }

        return { ...e, staged };
      }),
    );
  }

  async getSelfServiceDocumentFile(args: {
    eventId: string;
    fileKey: string;
    requesterUserId: string;
    requesterRole: string;
    requesterEmail: string;
  }) {
    const { eventId, fileKey, requesterUserId, requesterRole, requesterEmail } = args;

    const event = await prisma.employeeEvent.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        employeeId: true,
        eventType: true,
        employee: {
          select: {
            id: true,
            email: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Self-service event not found", 404);
    if (event.eventType !== this.DOCUMENT_EVENT_TYPE) {
      throw new ErrorHandler("This event does not contain staged documents", 400);
    }

    // Role-based access rules for document preview/download.
    if (requesterRole === "EMPLOYEE") {
      const employee = await this.employeeRepository.findByEmail(requesterEmail);
      if (!employee || employee.id !== event.employeeId) {
        throw new ErrorHandler("Access denied", 403);
      }
    } else if (requesterRole === "DIVISION_ER" || requesterRole === "HRBP") {
      const { productCodes, lobCodes } =
        await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
          requesterUserId,
        );

      const allowedDivisions = (productCodes ?? []).filter(
        (code): code is string => typeof code === "string" && code.trim().length > 0,
      );
      const allowedSubdivisions = (lobCodes ?? []).filter(
        (code): code is string => typeof code === "string" && code.trim().length > 0,
      );

      // Fail closed: a Division ER / HRBP with no assigned division or sub-division
      // must not be able to open every employee's documents.
      if (allowedDivisions.length === 0 && allowedSubdivisions.length === 0) {
        throw new ErrorHandler("Access denied", 403);
      }

      if (
        allowedDivisions.length > 0 &&
        !allowedDivisions.includes(String(event.employee?.divisionCode ?? ""))
      ) {
        throw new ErrorHandler("Access denied", 403);
      }

      if (
        allowedSubdivisions.length > 0 &&
        !allowedSubdivisions.includes(String(event.employee?.subdivisionCode ?? ""))
      ) {
        throw new ErrorHandler("Access denied", 403);
      }
    } else if (requesterRole !== "SUPER_ADMIN") {
      throw new ErrorHandler("Access denied", 403);
    }

    const stage = await prisma.employeeDocumentUploadRequest.findUnique({
      where: { eventId },
      select: { documents: true },
    });
    const docs = this.normalizeJsonArray(stage?.documents);
    const matched = docs.find((d: any) => String(d?.fileKey ?? "") === fileKey);
    if (!matched) throw new ErrorHandler("Document not found in this request", 404);

    const streamResult = await this.s3Service.getFileStreamByPath(fileKey);
    const fallbackName = String(fileKey.split("/").pop() ?? "document");
    const fileName = String(matched?.fileName ?? fallbackName);

    return {
      ...streamResult,
      fileName,
    };
  }

  async actOnSelfServiceApproval(args: {
    eventId: string;
    action: SelfServiceApprovalAction;
    actedByUserId: string;
    userRole: string;
    comment?: string;
  }) {
    const { eventId, action, actedByUserId, userRole, comment } = args;

    // Do NOT include staged request relations here, because the staging tables
    // might not exist yet in your DB. We'll fetch staged records later inside a try/catch.
    const event: any = await prisma.employeeEvent.findUnique({
      where: { id: eventId },
      include: {
        employee: { select: { id: true, email: true } },
        approval: {
          include: {
            pendingAt: { include: { role: true } },
            template: { include: { steps: { orderBy: { stepOrder: "asc" }, include: { role: true } } } },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Self-service event not found", 404);
    if (!event.approval) throw new ErrorHandler("No approval record found", 404);

    const approval = event.approval;
    if (approval.pendingAt.role.name !== userRole) {
      throw new ErrorHandler("You are not authorised to act on this approval step", 403);
    }
    if (approval.status !== ApprovalStatus.PENDING) {
      throw new ErrorHandler("This approval has already been resolved", 409);
    }

    const allSteps = approval.template.steps;
    const currentStepOrder = approval.currentStep;
    const actionEnum = action === "APPROVE" ? "APPROVED" : "REJECTED";

    // This approval action can do multiple DB writes (documents + profile updates).
    // Increase transaction timeout to avoid "expired transaction" errors.
    const result: any = await prisma.$transaction(
      async (tx) => {
        await tx.employeeApprovalTransaction.create({
          data: {
            approvalId: approval.id,
            stepOrder: currentStepOrder,
            userId: actedByUserId,
            action: actionEnum,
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
            message: "Request rejected. The employee will be able to submit corrections.",
          };
        }

        const nextStep = allSteps.find((s: any) => s.stepOrder > currentStepOrder);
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

        // Final step approved: apply staged changes (if staging tables exist).
        await tx.employeeApproval.update({
          where: { id: approval.id },
          data: { status: "APPROVED" },
        });
        await tx.employeeEvent.update({
          where: { id: eventId },
          data: { status: "APPROVED" },
        });

        try {
          if (event.eventType === this.DOCUMENT_EVENT_TYPE) {
            const staged = await tx.employeeDocumentUploadRequest.findUnique({
              where: { eventId },
            });
            const documents = (staged?.documents ?? []) as any[];

            for (const d of documents) {
              const existing = await tx.employeeDocument.findFirst({
                where: {
                  employeeId: event.employee.id,
                  documentType: d.documentType,
                },
                orderBy: { uploadedAt: "desc" },
              });

              // NEW: bank documents can be replaced by a newer approved upload
              if (
                existing?.isApproved &&
                !REPLACEABLE_DOC_TYPES.includes(d.documentType)
              ) {
                throw new ErrorHandler(
                  `Document "${d.documentType}" already approved. Cannot apply replacement.`,
                  400,
                );
              }

              if (existing) {
                await tx.employeeDocument.update({
                  where: { id: existing.id },
                  data: {
                    fileName: d.fileName,
                    fileKey: d.fileKey,
                    fileSize: d.fileSize ?? null,
                    mimeType: d.mimeType ?? null,
                    isApproved: true,
                    approvedBy: actedByUserId,
                    approvedAt: new Date(),
                  },
                });
              } else {
                await tx.employeeDocument.create({
                  data: {
                    employeeId: event.employee.id,
                    documentType: d.documentType,
                    fileName: d.fileName,
                    fileKey: d.fileKey,
                    fileSize: d.fileSize ?? null,
                    mimeType: d.mimeType ?? null,
                    isApproved: true,
                    approvedBy: actedByUserId,
                    approvedAt: new Date(),
                  },
                });
              }
            }
          }

          if (event.eventType === this.PROFILE_EVENT_TYPE) {
            const staged = await tx.employeeProfileUpdateRequest.findUnique({
              where: { eventId },
            });

            if (!staged) {
              throw new ErrorHandler("Profile update staging request not found", 404);
            }
            if (!event.employee.email) {
              throw new ErrorHandler("Employee email not found", 404);
            }

            // Apply staged profile updates
            await this.employeeService.updateEmployeeForm(
              event.employee.email,
              staged.payload,
              tx,
            );
          }
        } catch (_e) {
          // If staging tables don't exist (migration not applied yet), we still resolve
          // the approval workflow so the queue doesn't crash.
          return {
            success: true,
            fullyApproved: true,
            message:
              "Approval resolved, but applying employee changes requires database migration to create self-service request tables.",
          };
        }

        return {
          success: true,
          fullyApproved: true,
          message: "Request fully approved and applied successfully.",
        };
      },
      { timeout: 20000, maxWait: 20000 },
    );

    return { success: true, message: result.message };
  }
}