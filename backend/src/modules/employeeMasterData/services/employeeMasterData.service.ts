import { Prisma } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import {
  CreateEmployeeSchema,
  UpdateEmployeeInput,
  UpdateEmployeeSchema,
  UpdateEmploymentStatusSchema,
} from "../dtos/employeeMasterData.dto";
import { z } from "zod";
import { EmployeeMasterDataRepository } from "../repository/employeeMasterData.repository";
import { S3Service } from "../../../services/s3.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { assertFileTypeForDocument, replacementFileKey } from "../../../utils/documentFileType.util";
import { ROLE_DOCUMENT_ACCESS } from "../../../config/documentAccess.config";
import { resolveAllowedDocTypes } from "../../../utils/documentAccess.utils";
import fs from "fs/promises";
import { C1ReportGenerator } from "../../templateEngine/pdf-templates/c1ReportGenerator";
import { prisma } from "../../../lib/prisma";
import { resolveNationalityVariants } from "../../../utils/nationalityAliases";
import { resolveOrgUnitNames } from "../../../utils/orgUnitNames";
import { UserRepository } from "../../user/repositories/user.repository";
import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { mapCandidateToEmployeeInput } from "../dtos/employeeMasterData.mapper";
import {
  CreateEmployeeInternalTransferInput,
  CreateEmployeeRejoinInput,
  HealthCheckHistoryInput,
} from "../validators/employeeMovement.schema";
import { EmployeeBillingUpdateInput } from "../validators/employeeBillingUpdate.schema";
import { syncExistingWordPressUser, syncUserStatusToCALM, syncWordPressUser } from "../../../services/wordpress.service";

export type VisaBillingChange = {
  id: string;
  fields: Record<string, unknown>;
  previousResidenceVisas: { id: string; fields: Record<string, unknown> }[];
  newPreviousResidenceVisas?: Record<string, unknown>[];
  leHistories: {
    add: string[];
    update: { id: string; leIssueDate: string }[];
    remove: string[];
  };
};

const EMPLOYEE_RELATION_KEYS = [
  "visaImmigration",
  "emergencyContacts",
  "languageSkills",
  "computerSkills",
  "previousEmployments",
  "educations",
  "personalReferences",
  "allowances",
  "variablePays",
  "documents",
  "department",
  "designation",
  "rejoins",
  "internalTransfers",
  "candidate",
] as const;

export class EmployeeMasterDataService extends BaseService {
  private repository = new EmployeeMasterDataRepository();
  private s3Service = new S3Service();
  private userRepository = new UserRepository();
  private candidateRepository = new CandidateRepository();

  stripRelations(record: Record<string, any>): Record<string, any> {
    const scalarFields: Record<string, any> = {};
    for (const key of Object.keys(record)) {
      if (!EMPLOYEE_RELATION_KEYS.includes(key as (typeof EMPLOYEE_RELATION_KEYS)[number])) {
        scalarFields[key] = record[key];
      }
    }
    return scalarFields;
  }


  /* -------------------------------------------------------------------------- */
  /*                              GET / FIND                                    */
  /* -------------------------------------------------------------------------- */

  async getEmployeeById(
    id: string,
    role: Role,
    options?: { includeMovementHistory?: boolean },
  ) {
    const employee = await this.repository.findById(id);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    // Contract end date adjustment: subtract 1 day.

const adjustedContractEndDate = employee.contractEndDate
  ? new Date(employee.contractEndDate)
  : null;

if (adjustedContractEndDate) {
  adjustedContractEndDate.setDate(adjustedContractEndDate.getDate() - 1);
}

    // Enrich documents with presigned fileUrl and add profilePhotoUrl
    const allowedTypes = await resolveAllowedDocTypes(
      role,
      (employee as any).candidateId ?? undefined,
    );
    const allDocuments = (employee as any).documents ?? [];
    const documents = allowedTypes
      ? allDocuments.filter(
          (doc: { documentType?: string }) =>
            doc.documentType && allowedTypes.has(doc.documentType),
        )
      : allDocuments;
    const documentsWithUrl = await Promise.all(
      documents.map(async (doc: { fileKey: string;[k: string]: unknown }) => {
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
      }),
    );

    const profilePhotoDoc = documentsWithUrl.find(
      (d: { documentType?: string }) =>
        (d.documentType ?? "").toUpperCase().replace(/_/g, "-") ===
        "PROFILE-PHOTO",
    );
    const profilePhotoUrl = (profilePhotoDoc?.fileUrl as string) ?? null;

    const { documents: _doc, rejoins: _rejoins, internalTransfers: _transfers, ...rest } =
      employee as any;
    const orgNames = await resolveOrgUnitNames(
      rest.divisionCode,
      rest.subdivisionCode,
    );

    if (options?.includeMovementHistory) {
      const movementHistory = await this.enrichEmployeeMovementHistory({
        rejoins: _rejoins,
        internalTransfers: _transfers,
      });
      return {
        ...rest,
        ...orgNames,
        ...movementHistory,
         contractEndDate: adjustedContractEndDate,
        documents: documentsWithUrl,
        profilePhotoUrl,
      };
    }

    return {
      ...rest,
      ...orgNames,
       contractEndDate: adjustedContractEndDate,
      documents: documentsWithUrl,
      profilePhotoUrl,
    };
  }

  private async enrichEmployeeMovementHistory(employee: {
    rejoins?: Array<{
      previousSubdivisionCode?: string | null;
      previousDesignationId?: string | null;
      [key: string]: unknown;
    }>;
    internalTransfers?: Array<{
      fromSubdivisionCode?: string | null;
      toSubdivisionCode?: string | null;
      fromDesignationId?: string | null;
      toDesignationId?: string | null;
      [key: string]: unknown;
    }>;
  }) {
    const rejoins = employee.rejoins ?? [];
    const internalTransfers = employee.internalTransfers ?? [];

    const subdivisionCodes = new Set<string>();
    const designationIds = new Set<string>();

    for (const rejoin of rejoins) {
      if (rejoin.previousSubdivisionCode) {
        subdivisionCodes.add(rejoin.previousSubdivisionCode);
      }
      if (rejoin.previousDesignationId) {
        designationIds.add(rejoin.previousDesignationId);
      }
    }

    for (const transfer of internalTransfers) {
      if (transfer.fromSubdivisionCode) {
        subdivisionCodes.add(transfer.fromSubdivisionCode);
      }
      if (transfer.toSubdivisionCode) {
        subdivisionCodes.add(transfer.toSubdivisionCode);
      }
      if (transfer.fromDesignationId) {
        designationIds.add(transfer.fromDesignationId);
      }
      if (transfer.toDesignationId) {
        designationIds.add(transfer.toDesignationId);
      }
    }

    const [subdivisions, designations] = await Promise.all([
      subdivisionCodes.size
        ? prisma.subDivisions.findMany({
          where: { lobCode: { in: [...subdivisionCodes] } },
          select: { lobCode: true, lobName: true },
        })
        : Promise.resolve([]),
      designationIds.size
        ? prisma.designation.findMany({
          where: { id: { in: [...designationIds] } },
          select: { id: true, title: true },
        })
        : Promise.resolve([]),
    ]);

    const subdivisionMap = new Map(
      subdivisions.map((subdivision) => [subdivision.lobCode, subdivision.lobName]),
    );
    const designationMap = new Map(
      designations.map((designation) => [designation.id, designation.title]),
    );

    return {
      rejoins: rejoins.map((rejoin) => ({
        ...rejoin,
        previousSubdivisionName: rejoin.previousSubdivisionCode
          ? (subdivisionMap.get(rejoin.previousSubdivisionCode) ?? null)
          : null,
        previousDesignationTitle: rejoin.previousDesignationId
          ? (designationMap.get(rejoin.previousDesignationId) ?? null)
          : null,
      })),
      internalTransfers: internalTransfers.map((transfer) => ({
        ...transfer,
        fromSubdivisionName: transfer.fromSubdivisionCode
          ? (subdivisionMap.get(transfer.fromSubdivisionCode) ?? null)
          : null,
        toSubdivisionName: transfer.toSubdivisionCode
          ? (subdivisionMap.get(transfer.toSubdivisionCode) ?? null)
          : null,
        fromDesignationTitle: transfer.fromDesignationId
          ? (designationMap.get(transfer.fromDesignationId) ?? null)
          : null,
        toDesignationTitle: transfer.toDesignationId
          ? (designationMap.get(transfer.toDesignationId) ?? null)
          : null,
      })),
    };
  }

  private async enrichEmployeesWithOrgNames<
    T extends { divisionCode?: string | null; subdivisionCode?: string | null },
  >(items: T[]): Promise<
    (T & { divisionName: string | null; subdivisionName: string | null })[]
  > {
    if (items.length === 0) return [];

    const divisionCodes = [
      ...new Set(
        items.map((e) => e.divisionCode).filter((v): v is string => !!v),
      ),
    ];
    const subdivisionCodes = [
      ...new Set(
        items.map((e) => e.subdivisionCode).filter((v): v is string => !!v),
      ),
    ];

    const [divisions, subdivisions] = await Promise.all([
      divisionCodes.length
        ? prisma.divisions.findMany({
          where: { productCode: { in: divisionCodes } },
          select: { productCode: true, companyName: true },
        })
        : Promise.resolve([]),
      subdivisionCodes.length
        ? prisma.subDivisions.findMany({
          where: { lobCode: { in: subdivisionCodes } },
          select: { lobCode: true, lobName: true },
        })
        : Promise.resolve([]),
    ]);

    const divisionMap = new Map(
      divisions.map((d) => [d.productCode, d.companyName]),
    );
    const subdivisionMap = new Map(
      subdivisions.map((s) => [s.lobCode, s.lobName]),
    );

    return items.map((item) => ({
      ...item,
      divisionName: item.divisionCode
        ? (divisionMap.get(item.divisionCode) ?? null)
        : null,
      subdivisionName: item.subdivisionCode
        ? (subdivisionMap.get(item.subdivisionCode) ?? null)
        : null,
    }));
  }

  async getEmployeeByCandidateId(candidateId: string) {
    const employee = await this.repository.findByCandidateId(candidateId);
    if (!employee) {
      throw new ErrorHandler("Employee not found for this candidate", 404);
    }
    return employee;
  }

  async getEmployeeByEmployeeId(employeeId: string) {
    const employee = await this.repository.findByEmployeeId(employeeId);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }
    return employee;
  }

  /**
   * For expatriate employees, bank/reference/emergency-contact/skills details are
   * collected from the employee themselves only after their General Employment
   * Contract has been issued and signed off.
   */
  async isGeneralContractApproved(employeeId: string) {
    const contractDoc = await this.repository.findDocumentByDocTypeAndEmployeeId(
      DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      employeeId,
    );
    return !!contractDoc?.isApproved;
  }

  async getEmployeeByEmail(email: string) {
    const employee = await this.repository.findByEmail(email);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }
    const orgNames = await resolveOrgUnitNames(
      employee.divisionCode,
      employee.subdivisionCode,
    );
    const generalContractApproved = employee.isExpat
      ? await this.isGeneralContractApproved(employee.id)
      : true;
    return { ...employee, ...orgNames, generalContractApproved };
  }

  async listEmployees(
    page: number,
    limit: number,
    filters?: {
      divisionCode?: string;
      subdivisionCode?: string;
      nationality?: string;
      departmentId?: string;
      employmentStatus?: "PROBATION" | "CONFIRMED" | "PIP" | "NOT_CONFIRMED" | "RESIGNED" | "TERMINATED" | "DISCONTINUED";
      employmentType?: string;
      isExpat?: boolean;
      activeCarder?: boolean;
      search?: string;
      createdFrom?: Date;
      createdTo?: Date;
      movementHistory?: "rejoin" | "internal_transfer" | "any";
      /** Only these employees (the records behind a dashboard stat card). */
      ids?: string[];
    },
    allowedDivisionCodes?: string[],
    allowedSubdivisionCodes?: string[],
  ) {
    const where: Prisma.EmployeeWhereInput = {};
    if (filters?.ids) where.id = { in: filters.ids };

    const cleanedAllowedSubdivisions = (allowedSubdivisionCodes ?? []).filter(
      (code): code is string =>
        typeof code === "string" && code.trim().length > 0,
    );

    // Subdivision-level restriction takes priority over division-level
    if (cleanedAllowedSubdivisions.length > 0) {
      if (
        filters?.subdivisionCode &&
        cleanedAllowedSubdivisions.includes(filters.subdivisionCode)
      ) {
        where.subdivisionCode = { in: [filters.subdivisionCode] } as any;
      } else {
        where.subdivisionCode = { in: cleanedAllowedSubdivisions } as any;
      }
    } else {
      const cleanedAllowed = (allowedDivisionCodes ?? []).filter(
        (code): code is string =>
          typeof code === "string" && code.trim().length > 0,
      );

      if (cleanedAllowed.length > 0) {
        if (
          filters?.divisionCode &&
          cleanedAllowed.includes(filters.divisionCode)
        ) {
          where.divisionCode = { in: [filters.divisionCode] } as any;
        } else {
          where.divisionCode = { in: cleanedAllowed } as any;
        }
      } else if (filters?.divisionCode) {
        where.divisionCode = filters.divisionCode;
      }
      if (filters?.subdivisionCode)
        where.subdivisionCode = filters.subdivisionCode;
    }
    if (filters?.nationality)
      where.nationality = { in: resolveNationalityVariants(filters.nationality) } as any;
    if (filters?.departmentId) where.departmentId = filters.departmentId;
    if (filters?.employmentStatus)
      where.employmentStatus = filters.employmentStatus;
    if (filters?.employmentType)
      where.employmentType = filters.employmentType as any;
    if (filters?.isExpat !== undefined) where.isExpat = filters.isExpat;
    if (filters?.activeCarder !== undefined) where.activeCarder = filters.activeCarder;
    if (filters?.createdFrom || filters?.createdTo) {
      where.createdAt = {
        ...(filters.createdFrom ? { gte: filters.createdFrom } : {}),
        ...(filters.createdTo ? { lte: filters.createdTo } : {}),
      };
    }

    const extraAnd: Prisma.EmployeeWhereInput[] = [];

    if (filters?.movementHistory === "rejoin") {
      extraAnd.push({ rejoins: { some: {} } });
    } else if (filters?.movementHistory === "internal_transfer") {
      extraAnd.push({ internalTransfers: { some: {} } });
    } else if (filters?.movementHistory === "any") {
      extraAnd.push({
        OR: [
          { rejoins: { some: {} } },
          { internalTransfers: { some: {} } },
        ],
      });
    }

    if (filters?.search) {
      extraAnd.push({
        OR: [
          { fullName: { contains: filters.search, mode: "insensitive" } },
          { nameWithInitials: { contains: filters.search, mode: "insensitive" } },
          { employeeId: { contains: filters.search, mode: "insensitive" } },
          { employeeNo: { contains: filters.search, mode: "insensitive" } },
          { nicOrPassport: { contains: filters.search, mode: "insensitive" } },
          { email: { contains: filters.search, mode: "insensitive" } },
          { contactNumber: { contains: filters.search, mode: "insensitive" } },
        ],
      });
    }

    if (extraAnd.length === 1) {
      Object.assign(where, extraAnd[0]);
    } else if (extraAnd.length > 1) {
      where.AND = extraAnd;
    }

    const { items, totalCount } = await this.repository.findAllPaginatedForList(
      page,
      limit,
      where,
    );

    const employees = await this.enrichEmployeesWithOrgNames(items);

    return {
      employees,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getEmployeesByDivision(divisionCode: string) {
    return this.repository.getAllByDivisionCode(divisionCode);
  }

  async getRvVisaIssuedWithPendingApproval(params?: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    return this.repository.getRvVisaIssuedWithPendingApproval(params);
  }

  async getRvVisaIssuedWithApprovedRvRequest(params: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    return this.repository.getRvVisaIssuedWithApprovedRvRequest(params);
  }

  /* -------------------------------------------------------------------------- */
  /*                              CREATE                                        */
  /* -------------------------------------------------------------------------- */

  async createEmployee(
    rawData: z.input<typeof CreateEmployeeSchema>,
    tx?: Prisma.TransactionClient,
  ) {
    const data = CreateEmployeeSchema.parse(rawData);

    // If transaction is provided, use it; otherwise create a new one
    const executeLogic = async (txClient: Prisma.TransactionClient) => {
      // Check for duplicates
      const existingByEmail = await this.repository.findByEmail(
        data.email,
        txClient,
      );
      if (existingByEmail) {
        throw new ErrorHandler("Employee with this email already exists", 409);
      }

      const existingByNic = await this.repository.findByNicOrPassport(
        data.nicOrPassport,
        txClient,
      );
      if (existingByNic) {
        throw new ErrorHandler(
          "Employee with this NIC/Passport already exists",
          409,
        );
      }

      const existingByContact = await this.repository.findByContactNumber(
        data.contactNumber,
        txClient,
      );
      if (existingByContact) {
        throw new ErrorHandler(
          "Employee with this contact number already exists",
          409,
        );
      }

      if (data.tinNumber) {
        const existingByTin = await this.repository.findByTinNumber(
          data.tinNumber,
          txClient,
        );
        if (existingByTin) {
          throw new ErrorHandler(
            "Employee with this TIN number already exists",
            409,
          );
        }
      }

      // Generate employeeNo and employeeId from subdivision LOB code + range
      let generatedEmployeeId: string | undefined;
      let generatedEmployeeNo: string | undefined;

      if (data.subdivisionCode) {
        const subdivision = await txClient.subDivisions.findUnique({
          where: { lobCode: data.subdivisionCode },
          select: { lobCode: true, employeeNoStart: true, employeeNoEnd: true },
        });

        if (subdivision) {
          const start = subdivision.employeeNoStart ?? 1;
          const end = subdivision.employeeNoEnd;

          console.log("Subdivision employeeNo start/end:", start, end);

          // Fetch employee with the highest numeric suffix in this subdivision.
          // Uses PostgreSQL SUBSTRING + CAST to sort numerically, not lexicographically,
          // which handles mixed formats like "20000", "123-2000", "asdv-2003" correctly.
          const result = await txClient.$queryRaw<{ employeeNo: string }[]>`
            SELECT "employeeNo"
            FROM "Employee"
            WHERE "subdivisionCode" = ${data.subdivisionCode}
              AND "employeeNo" IS NOT NULL
              AND "employeeNo" ~ '^([A-Za-z0-9]+-)?[0-9]+$'
            ORDER BY CAST(SUBSTRING("employeeNo" FROM '[0-9]+$') AS BIGINT) DESC
            LIMIT 1
          `;

          let nextNumber = start;


          if (result.length > 0 && result[0].employeeNo) {
            const match = result[0].employeeNo.match(/(\d+)$/);
            const lastNum = match ? parseInt(match[1], 10) : 0;
            if (lastNum >= start) {
              nextNumber = lastNum + 1;
            }
          }
          console.log("nextNumber after start:", nextNumber, "result from DB:", result);

          const padLength = end ? String(end).length : 2;
          const paddedNumber = String(nextNumber).padStart(padLength, "0");
          const fullId = `${subdivision.lobCode}-${paddedNumber}`;

          if (end !== null && end !== undefined && nextNumber > end) {
            // Range exceeded: both employeeNo and employeeId are the same full compound string
            generatedEmployeeId = fullId;
            generatedEmployeeNo = fullId;
          } else {
            // Within range: employeeNo is the plain padded number, employeeId is lobCode-number
            generatedEmployeeNo = paddedNumber;
            generatedEmployeeId = fullId;
          }

          console.log("Generated employeeNo / employeeId:", generatedEmployeeNo, generatedEmployeeId);
        }
      }

      // Separate nested relations from main employee data
      const {
        visaImmigration,
        emergencyContacts,
        languageSkills,
        computerSkills,
        previousEmployments,
        educations,
        personalReferences,
        allowances,
        variablePays,
        documents: _documents,
        candidateId,
        departmentId,
        designationId,
        employeeId: _employeeId,
        employeeNo: _employeeNo,
        ...employeeFields
      } = data;

      // Build Prisma create input — use candidateId as the employee id
      const createInput: Prisma.EmployeeCreateInput = {
        id: candidateId,
        ...employeeFields,
        employeeId: generatedEmployeeId,
        employeeNo: generatedEmployeeNo,
        candidate: { connect: { id: candidateId } },
        department: { connect: { id: departmentId } },
        designation: { connect: { id: designationId } },
        visaImmigration: visaImmigration?.length
          ? {
            create: visaImmigration.map((v) => {
              const {
                previousPassports,
                previousResidenceVisas,
                ...visaFields
              } = v;
              return {
                ...visaFields,
                previousPassports: previousPassports?.length
                  ? { create: previousPassports }
                  : undefined,
                previousResidenceVisas: previousResidenceVisas?.length
                  ? { create: previousResidenceVisas }
                  : undefined,
              };
            }),
          }
          : undefined,
        emergencyContacts: emergencyContacts?.length
          ? { create: emergencyContacts }
          : undefined,
        languageSkills: languageSkills?.length
          ? { create: languageSkills }
          : undefined,
        computerSkills: computerSkills?.length
          ? { create: computerSkills }
          : undefined,
        previousEmployments: previousEmployments?.length
          ? { create: previousEmployments }
          : undefined,
        educations: educations?.length ? { create: educations } : undefined,
        personalReferences: personalReferences?.length
          ? { create: personalReferences }
          : undefined,
        allowances: allowances?.length ? { create: allowances } : undefined,
        variablePays: variablePays?.length
          ? { create: variablePays }
          : undefined,
      };

      const employee = await this.repository.create(
        createInput,
        { includeRelations: true },
        txClient,
      );

      // Update the candidate's employeeId and employeeNo
      await txClient.candidate.update({
        where: { id: candidateId },
        data: {
          employeeId: generatedEmployeeId,
          employeeNo: generatedEmployeeNo,
        },
      });

      // Copy every CandidateDocument as-is into EmployeeDocument, queried fresh
      // (not via the mapper input) so documents added just before this call
      // — e.g. the General Employment Contract generated during confirm — are included.
      const candidateDocs = await txClient.candidateDocument.findMany({
        where: { candidateId },
      });
      if (candidateDocs.length) {
        await txClient.employeeDocument.createMany({
          data: candidateDocs.map((doc) => ({
            employeeId: candidateId,
            visaImmigrationId: doc.visaImmigrationId ?? undefined,
            documentType: doc.documentType,
            fileName: doc.fileName,
            fileKey: doc.fileKey,
            fileSize: doc.fileSize,
            mimeType: doc.mimeType,
            uploadedAt: doc.uploadedAt,
            isApproved: doc.isApproved,
            notes: doc.notes,
            approvedBy: doc.approvedBy,
            approvedAt: doc.approvedAt,
          })),
        });
      }

      await this.copyCandidateLeHistoryToEmployee(txClient, candidateId, candidateId);

      return employee;
    };

    // If tx is provided, execute directly; otherwise wrap in transaction
    const employee = tx
      ? await executeLogic(tx)
      : await this.executeInTransaction(executeLogic, "createEmployee");

    // Update only employee_number in WordPress when a candidate is converted to an employee
    this.syncEmployeeNoToWordPress(employee?.email, employee?.employeeNo);

    return employee;
  }

  private syncEmployeeNoToWordPress(email?: string | null, employeeNo?: string | null) {
    if (!email || !employeeNo) return;
    try {
      void syncExistingWordPressUser({ email, employeeNo }).catch((err: any) => {
        console.error(
          "Failed to sync employeeNo to WordPress:",
          err?.message || err,
        );
      });
    } catch (err: any) {
      console.error(
        "Failed to initiate employeeNo sync to WordPress:",
        err?.message || err,
      );
    }
  }

  /**
   * Copies CandidateLeHistory rows onto the employee. Once a candidate has an Employee
   * record the billing engine only evaluates the employee, so without this any past LE
   * issue dates recorded on the candidate would never be billed (landingEndorsement.service.ts).
   *
   * Idempotent — safe to call on every conversion/rejoin:
   * - Employee visa records reuse the candidate visa ids, so history is attached by id;
   *   a SELF entry whose id isn't present falls back to the employee's SELF visa.
   * - An entry already present for the same visa + date is skipped.
   * - A same-date entry left with a null visa (rejoin deletes and recreates the visa rows,
   *   and the FK is ON DELETE SET NULL) is re-linked instead of duplicated.
   */
  private async copyCandidateLeHistoryToEmployee(
    txClient: Prisma.TransactionClient,
    candidateId: string,
    employeeId: string,
  ) {
    const candidateHistory = await txClient.candidateLeHistory.findMany({
      where: { candidateId },
      select: {
        leIssueDate: true,
        visaImmigrationId: true,
        visaImmigration: { select: { relationWithCandidate: true } },
      },
    });
    if (!candidateHistory.length) return;

    const employeeVisas = await txClient.employeeVisaImmigration.findMany({
      where: { employeeId },
      select: { id: true, relationWithCandidate: true },
    });
    const employeeVisaIds = new Set(employeeVisas.map((v) => v.id));
    const selfVisaId = employeeVisas.find((v) => v.relationWithCandidate === "SELF")?.id ?? null;

    const existing = await txClient.employeeLeHistory.findMany({
      where: { employeeId },
      select: { id: true, visaImmigrationId: true, leIssueDate: true },
    });

    for (const h of candidateHistory) {
      let visaImmigrationId: string | null = null;
      if (h.visaImmigrationId && employeeVisaIds.has(h.visaImmigrationId)) {
        visaImmigrationId = h.visaImmigrationId;
      } else if (h.visaImmigration?.relationWithCandidate === "SELF") {
        visaImmigrationId = selfVisaId;
      }

      const sameDate = existing.filter((e) => e.leIssueDate.getTime() === h.leIssueDate.getTime());
      if (sameDate.some((e) => e.visaImmigrationId === visaImmigrationId)) continue;

      const orphan = visaImmigrationId ? sameDate.find((e) => e.visaImmigrationId === null) : undefined;
      if (orphan) {
        await txClient.employeeLeHistory.update({ where: { id: orphan.id }, data: { visaImmigrationId } });
        orphan.visaImmigrationId = visaImmigrationId;
        continue;
      }

      const created = await txClient.employeeLeHistory.create({
        data: { employeeId, visaImmigrationId, leIssueDate: h.leIssueDate },
        select: { id: true, visaImmigrationId: true, leIssueDate: true },
      });
      existing.push(created);
    }
  }

  /* -------------------------------------------------------------------------- */
  /*                         UPDATE FOR REJOIN                                 */
  /* -------------------------------------------------------------------------- */

  /**
   * Called during rejoin onboarding confirmation instead of createEmployee.
   * - Generates a fresh employeeNo / employeeId for the new tenure
   * - Full-replaces the existing Employee record with new candidate data
   * - Full-replaces all relations (deleteMany + createMany)
   * - Updates the Candidate record with the new employeeNo / employeeId
   */
  async updateEmployeeForRejoin(
    existingEmployeeId: string,
    rawData: z.input<typeof CreateEmployeeSchema>,
    tx?: Prisma.TransactionClient,
  ) {
    const executeLogic = async (txClient: Prisma.TransactionClient) => {
      const data = CreateEmployeeSchema.parse(rawData);

      // --- Generate new employeeNo / employeeId (same logic as createEmployee) ---
      let generatedEmployeeId: string | undefined;
      let generatedEmployeeNo: string | undefined;

      if (data.subdivisionCode) {
        const subdivision = await txClient.subDivisions.findUnique({
          where: { lobCode: data.subdivisionCode },
          select: { lobCode: true, employeeNoStart: true, employeeNoEnd: true },
        });

        if (subdivision) {
          const start = subdivision.employeeNoStart ?? 1;
          const end = subdivision.employeeNoEnd;

          const result = await txClient.$queryRaw<{ employeeNo: string }[]>`
            SELECT "employeeNo"
            FROM "Employee"
            WHERE "subdivisionCode" = ${data.subdivisionCode}
              AND "id" != ${existingEmployeeId}
              AND "employeeNo" IS NOT NULL
              AND "employeeNo" ~ '^([A-Za-z0-9]+-)?[0-9]+$'
            ORDER BY CAST(SUBSTRING("employeeNo" FROM '[0-9]+$') AS BIGINT) DESC
            LIMIT 1
          `;

          let nextNumber = start;
          if (result.length > 0 && result[0].employeeNo) {
            const match = result[0].employeeNo.match(/(\d+)$/);
            const lastNum = match ? parseInt(match[1], 10) : 0;
            if (lastNum >= start) nextNumber = lastNum + 1;
          }

          const padLength = end ? String(end).length : 2;
          const paddedNumber = String(nextNumber).padStart(padLength, "0");
          const fullId = `${subdivision.lobCode}-${paddedNumber}`;

          if (end !== null && end !== undefined && nextNumber > end) {
            generatedEmployeeId = fullId;
            generatedEmployeeNo = fullId;
          } else {
            generatedEmployeeNo = paddedNumber;
            generatedEmployeeId = fullId;
          }
        }
      }

      // --- Separate relations from scalar fields ---
      const {
        visaImmigration,
        emergencyContacts,
        languageSkills,
        computerSkills,
        previousEmployments,
        educations,
        personalReferences,
        allowances,
        variablePays,
        documents: _documents,
        candidateId,
        departmentId,
        designationId,
        employeeId: _employeeId,
        employeeNo: _employeeNo,
        ...employeeFields
      } = data;

      // --- Full-replace scalar fields ---
      await txClient.employee.update({
        where: { id: existingEmployeeId },
        data: {
          ...employeeFields,
          employeeId: generatedEmployeeId ?? null,
          employeeNo: generatedEmployeeNo ?? null,
          activeCarder: true,       // employee is active again on rejoin
          dateOfInactive: null,     // clear previous inactive date
          department: { connect: { id: departmentId } },
          designation: { connect: { id: designationId } },
        },
      });

      // --- Full-replace all relations ---
      await txClient.employeeVisaImmigration.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (visaImmigration?.length) {
        for (const v of visaImmigration) {
          const { previousPassports, previousResidenceVisas, ...visaFields } = v;
          await txClient.employeeVisaImmigration.create({
            data: {
              ...visaFields,
              employeeId: existingEmployeeId,
              previousPassports: previousPassports?.length ? { create: previousPassports } : undefined,
              previousResidenceVisas: previousResidenceVisas?.length ? { create: previousResidenceVisas } : undefined,
            },
          });
        }
      }

      await txClient.employeeEmergencyContact.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (emergencyContacts?.length) {
        await txClient.employeeEmergencyContact.createMany({ data: emergencyContacts.map((c: any) => ({ ...c, employeeId: existingEmployeeId })) });
      }

      await txClient.employeeLanguageSkill.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (languageSkills?.length) {
        await txClient.employeeLanguageSkill.createMany({ data: languageSkills.map((s: any) => ({ ...s, employeeId: existingEmployeeId })) });
      }

      await txClient.employeeComputerSkill.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (computerSkills?.length) {
        await txClient.employeeComputerSkill.createMany({ data: computerSkills.map((s: any) => ({ ...s, employeeId: existingEmployeeId })) });
      }

      await txClient.employeePreviousEmployment.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (previousEmployments?.length) {
        await txClient.employeePreviousEmployment.createMany({ data: previousEmployments.map((p: any) => ({ ...p, employeeId: existingEmployeeId })) });
      }

      await txClient.employeeEducation.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (educations?.length) {
        await txClient.employeeEducation.createMany({ data: educations.map((e: any) => ({ ...e, employeeId: existingEmployeeId })) });
      }

      await txClient.employeePersonalReference.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (personalReferences?.length) {
        await txClient.employeePersonalReference.createMany({ data: personalReferences.map((r: any) => ({ ...r, employeeId: existingEmployeeId })) });
      }

      await txClient.employeeAllowance.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (allowances?.length) {
        await txClient.employeeAllowance.createMany({ data: allowances.map((a: any) => ({ ...a, employeeId: existingEmployeeId })) });
      }

      await txClient.employeeVariablePay.deleteMany({ where: { employeeId: existingEmployeeId } });
      if (variablePays?.length) {
        await txClient.employeeVariablePay.createMany({ data: variablePays.map((vp: any) => ({ ...vp, employeeId: existingEmployeeId })) });
      }

      await this.copyCandidateLeHistoryToEmployee(txClient, candidateId, existingEmployeeId);

      // --- Sync documents from candidateDocument → employeeDocument (upsert by fileKey) ---
      const candidateDocs = await txClient.candidateDocument.findMany({
        where: { candidateId },
      });
      for (const doc of candidateDocs) {
        const payload = {
          employeeId: existingEmployeeId,
          documentType: doc.documentType,
          fileName: doc.fileName,
          fileSize: doc.fileSize,
          mimeType: doc.mimeType,
          uploadedAt: doc.uploadedAt,
          isApproved: doc.isApproved,
          notes: doc.notes,
          approvedBy: doc.approvedBy,
          approvedAt: doc.approvedAt,
        };
        await txClient.employeeDocument.upsert({
          where: { fileKey: doc.fileKey },
          update: payload,
          create: { ...payload, fileKey: doc.fileKey },
        });
      }

      // --- Sync new employeeNo / employeeId back to Candidate ---
      await txClient.candidate.update({
        where: { id: candidateId },
        data: {
          employeeId: generatedEmployeeId ?? null,
          employeeNo: generatedEmployeeNo ?? null,
        },
      });

      // --- Promote User role from CANDIDATE → EMPLOYEE ---
      const employee = await txClient.employee.findUnique({
        where: { id: existingEmployeeId, isDeleted: false },
        select: { email: true, employeeNo: true },
      });
      if (employee?.email) {
        await txClient.user.updateMany({
          where: { email: employee.email, role: Role.CANDIDATE },
          data: { role: Role.EMPLOYEE },
        });
      }
      return employee;
    };

    const rejoinWpSync = tx
      ? await executeLogic(tx)
      : await this.executeInTransaction(executeLogic, "updateEmployeeForRejoin");

    this.syncEmployeeNoToWordPress(rejoinWpSync?.email, rejoinWpSync?.employeeNo);
  }

  /* -------------------------------------------------------------------------- */
  /*                    UPSERT BY NIC/PASSPORT                                 */
  /* -------------------------------------------------------------------------- */

  /**
   * Creates a new Employee from candidate data, or — if an Employee already
   * exists with the same nicOrPassport — updates only that Employee's
   * fullName, email, and contactNumber. Every other scalar field and
   * nested relation (visa immigration, emergency contacts, allowances,
   * documents, etc.) is left completely untouched on the update path.
   *
   * Handles the case where a client pushed an Employee row directly
   * (standalone, candidateId null) while the same person is separately
   * being processed as a Candidate: on match, the existing Employee gets
   * linked to this candidateId, and its pre-existing employeeId/employeeNo
   * (assigned by the client) are synced back onto the Candidate row rather
   * than being regenerated.
   */
  async upsertEmployeeByNicOrPassport(
    rawData: z.input<typeof CreateEmployeeSchema>,
    tx?: Prisma.TransactionClient,
  ) {
    const data = CreateEmployeeSchema.parse(rawData);

    const executeLogic = async (txClient: Prisma.TransactionClient) => {
      const existing = await this.repository.findByNicOrPassport(
        data.nicOrPassport,
        txClient,
      );

      // Promote the linked User account (found by the candidate's email)
      // from CANDIDATE to EMPLOYEE, on both the create and update paths.
      const promoteCandidateUserToEmployee = async () => {
        const user = await this.userRepository.findByEmail(
          data.email,
          txClient,
        );
        if (user && user.role === Role.CANDIDATE) {
          await this.userRepository.update(
            user.id,
            { role: Role.EMPLOYEE },
            txClient,
          );
        }
      };

      if (!existing) {
        const created = await this.createEmployee(rawData, txClient);
        await promoteCandidateUserToEmployee();
        return created;
      }

      const { candidateId } = data;

      // Employee.id must always equal Candidate.id (relied on throughout the
      // codebase — rejoin, RV/HCU batch matching, audit timelines, HCU
      // booking uploads all look up Employee by candidateId directly). A
      // standalone employee pushed in with its own UUID gets re-keyed here;
      // Postgres cascades this to every child FK (documents, visa
      // immigration, allowances, etc.) automatically via ON UPDATE CASCADE.
      // Only email/phone/name are updated — every other field and relation
      // on the existing Employee is left untouched.
      await txClient.employee.update({
        where: { id: existing.id },
        data: {
          id: candidateId,
          candidateId,
          fullName: data.fullName,
          nameWithInitials: data.nameWithInitials,
          calledName: data.calledName,
          email: data.email,
          contactNumber: data.contactNumber,
        },
      });

      // Sync the SELF visa immigration record: update its name/passport
      // number if one already exists for this employee, otherwise create it
      // from the candidate's SELF entry. Dependent (SPOUSE/CHILDREN/
      // DEPENDENT) visa immigration records are left untouched.
      const selfVisaInput = data.visaImmigration?.find(
        (v) => v.relationWithCandidate === "SELF",
      );
      if (selfVisaInput) {
        const existingSelfVisa = await txClient.employeeVisaImmigration.findFirst({
          where: { employeeId: candidateId, relationWithCandidate: "SELF" },
        });

        if (existingSelfVisa) {
          await txClient.employeeVisaImmigration.update({
            where: { id: existingSelfVisa.id },
            data: {
              passportFullName: selfVisaInput.passportFullName,
              passportNumber: selfVisaInput.passportNumber,
            },
          });
        } else {
          const { previousPassports, previousResidenceVisas, ...visaFields } = selfVisaInput;
          await txClient.employeeVisaImmigration.create({
            data: {
              ...visaFields,
              employeeId: candidateId,
              previousPassports: previousPassports?.length ? { create: previousPassports } : undefined,
              previousResidenceVisas: previousResidenceVisas?.length ? { create: previousResidenceVisas } : undefined,
            },
          });
        }
      }

      // Additive and de-duplicated, so it's safe on this otherwise hands-off path —
      // needed because billing stops evaluating the candidate once it's linked.
      await this.copyCandidateLeHistoryToEmployee(txClient, candidateId, candidateId);

      // Sync the existing (client-assigned) employeeId/employeeNo onto the
      // Candidate, now that it's linked to this Employee.
      await txClient.candidate.update({
        where: { id: candidateId },
        data: {
          employeeId: existing.employeeId,
          employeeNo: existing.employeeNo,
        },
      });

      // If the candidate's email differs from the standalone employee's old
      // email, that old email belongs to a stale/duplicate User account —
      // deactivate it rather than leaving two active accounts for one person.
      if (existing.email !== data.email) {
        const oldEmailUser = await this.userRepository.findByEmail(
          existing.email,
          txClient,
        );
        if (oldEmailUser) {
          await this.userRepository.update(
            oldEmailUser.id,
            { isActive: false },
            txClient,
          );
        }
      }

      await promoteCandidateUserToEmployee();
      const updated = await this.repository.findById(candidateId, txClient);
      this.syncEmployeeNoToWordPress(updated?.email, updated?.employeeNo);
      return updated;
    };

    if (tx) {
      return executeLogic(tx);
    }
    return this.executeInTransaction(
      executeLogic,
      "upsertEmployeeByNicOrPassport",
    );
  }

  /**
   * Same as upsertEmployeeByNicOrPassport, but the caller only supplies the
   * nicOrPassport value — the matching Candidate is looked up internally,
   * mapped to Employee input, and upserted from there.
   */
  async upsertEmployeeFromCandidateByNicOrPassport(
    nicOrPassport: string,
    tx?: Prisma.TransactionClient,
  ) {
    const fullCandidate =
      await this.candidateRepository.findByNicOrPassportNumberWithRelations(
        nicOrPassport,
        tx,
      );
    if (!fullCandidate) {
      throw new ErrorHandler(
        "No candidate found for this NIC/Passport number",
        404,
      );
    }

    const employeeInput = mapCandidateToEmployeeInput(fullCandidate);
    return this.upsertEmployeeByNicOrPassport(employeeInput, tx);
  }

  /* -------------------------------------------------------------------------- */
  /*                              UPDATE                                        */
  /* -------------------------------------------------------------------------- */

  /** Partial update of just the joining date (e.g. from Onboarding Reviewer, once a candidate has become an Employee). */
  async updateJoiningDate(
    id: string,
    joiningDate: Date,
    tx?: Prisma.TransactionClient,
  ) {
    const existing = await this.repository.findById(id, tx);
    if (!existing) {
      throw new ErrorHandler("Employee not found", 404);
    }

    return await this.repository.update(id, { joiningDate }, tx);
  }

  /** Applies an approved LEP / RVP edit: only the changed visa data it holds. */
  async applyVisaBillingChanges(employeeId: string, visas: VisaBillingChange[]) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    const visaIds = new Set(employee.visaImmigration.map((v) => v.id));

    const toRowData = (fields: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(fields).map(([field, value]) => [
          field,
          field.endsWith("Date") && value ? new Date(value as string) : value,
        ]),
      );

    return this.executeInTransaction(async (tx) => {
      for (const visa of visas) {
        if (!visaIds.has(visa.id)) throw new ErrorHandler("Visa record not found", 400);
        if (Object.keys(visa.fields).length > 0) {
          await this.repository.updateVisaImmigration(visa.id, toRowData(visa.fields), tx);
        }
        for (const rv of visa.previousResidenceVisas) {
          await this.repository.updatePreviousResidenceVisa(rv.id, visa.id, toRowData(rv.fields), tx);
        }
        for (const rv of visa.newPreviousResidenceVisas ?? []) {
          await this.repository.createPreviousResidenceVisa(
            { ...toRowData(rv), visaImmigrationId: visa.id } as Prisma.EmployeePreviousResidenceVisaUncheckedCreateInput,
            tx,
          );
        }
        await this.repository.applyLeHistoryChanges(employeeId, visa.id, visa.leHistories, tx);
      }
    }, "applyVisaBillingChanges");
  }

  /** Applies an approved HRM / ONB edit: only the changed billing fields it holds. */
  async updateEmployeeBillingData(
    id: string,
    data: Partial<Omit<EmployeeBillingUpdateInput, "visas">>,
  ) {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const { healthCheckPassedDate, ...fields } = data;
    const selfVisa = existing.visaImmigration.find(
      (v) => (v.relationWithCandidate ?? "SELF") === "SELF",
    );
    if (healthCheckPassedDate !== undefined && !selfVisa) {
      throw new ErrorHandler("Employee has no visa record for the health check date", 400);
    }

    // Keep the derived values in step, as the Super Admin edit form does.
    const employeeNo = fields.employeeNo ?? existing.employeeNo;
    const prefix = `${fields.subdivisionCode ?? existing.subdivisionCode}-`;
    const payload = {
      ...fields,
      ...(fields.isExpat !== undefined && { isPassport: fields.isExpat }),
      ...(employeeNo && (fields.employeeNo || fields.subdivisionCode) && {
        employeeId: employeeNo.startsWith(prefix) ? employeeNo : `${prefix}${employeeNo}`,
      }),
      ...(fields.activeCarder && { dateOfInactive: null, reasonForInactive: null, remark: null }),
    };

    return this.updateEmployee(
      id,
      payload as unknown as UpdateEmployeeInput,
      healthCheckPassedDate !== undefined
        ? async (tx) => {
            await this.repository.updateVisaImmigration(
              selfVisa!.id,
              { healthCheckPassedDate: healthCheckPassedDate ? new Date(healthCheckPassedDate) : null },
              tx,
            );
          }
        : undefined,
    );
  }

  async updateEmployee(
    id: string,
    rawData: UpdateEmployeeInput,
    extraUpdate?: (tx: Prisma.TransactionClient) => Promise<void>,
  ) {
    const data = UpdateEmployeeSchema.parse(rawData);

    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ErrorHandler("Employee not found", 404);
    }

    // Separate nested relations from main employee fields
    const {
      visaImmigration,
      removedVisaImmigrationIds,
      emergencyContacts,
      languageSkills,
      computerSkills,
      previousEmployments,
      educations,
      personalReferences,
      allowances,
      variablePays,
      ...employeeFields
    } = data;

    // Compensate for the -1 day applied on read for locals and expats
    if (employeeFields.contractEndDate) {
      const d = new Date(employeeFields.contractEndDate);
      d.setDate(d.getDate() + 1);
      (employeeFields as any).contractEndDate = d;
    }

    const result = await this.executeInTransaction(async (tx) => {
      // Update main employee fields
      if (Object.keys(employeeFields).length > 0) {
        await tx.employee.update({
          where: { id },
          data: employeeFields,
        });
      }

      await extraUpdate?.(tx);

      // Upserts previous-passport / previous-residence-visa rows by id instead of
      // delete-and-recreate, since EmployeeDocument cascade-deletes off their id too.
      const upsertVisaChildren = async (
        delegate: any,
        items: any[] | undefined,
        visaImmigrationId: string,
        extraCreateData: Record<string, unknown> = {},
      ) => {
        if (!items?.length) return;
        const existingChildren = await delegate.findMany({
          where: { visaImmigrationId },
          select: { id: true },
        });
        const existingChildIds = new Set(existingChildren.map((c: { id: string }) => c.id));
        for (const item of items) {
          const { id: childId, ...fields } = item;
          if (childId && existingChildIds.has(childId)) {
            await delegate.update({ where: { id: childId }, data: fields });
          } else {
            await delegate.create({ data: { ...fields, ...extraCreateData, visaImmigrationId } });
          }
        }
      };

      // Delete only visa/immigration records the user explicitly removed in the form.
      // Ownership-scoped to this employee so a stray/tampered id can't delete another
      // employee's record. This is the only place a dependant's row (and, via cascade,
      // its documents) is intentionally destroyed.
      if (removedVisaImmigrationIds?.length) {
        await tx.employeeVisaImmigration.deleteMany({
          where: { id: { in: removedVisaImmigrationIds }, employeeId: id },
        });
      }

      // Upsert visa & immigration records by id. Records are never deleted here just
      // because they're missing from the payload — EmployeeDocument, EmployeePreviousPassport
      // and EmployeePreviousResidenceVisa all cascade-delete off visaImmigrationId, so replacing
      // a dependant's row wholesale would silently destroy their uploaded documents and history.
      if (visaImmigration) {
        const existing = await tx.employeeVisaImmigration.findMany({
          where: { employeeId: id },
          select: { id: true },
        });
        const existingIds = new Set(existing.map((e: { id: string }) => e.id));

        for (const v of visaImmigration) {
          const {
            id: visaId,
            previousPassports,
            previousResidenceVisas,
            leHistories,
            removedPreviousPassportIds,
            removedPreviousResidenceVisaIds,
            removedLeHistoryIds,
            ...visaFields
          } = v as any;

          if (visaId && existingIds.has(visaId)) {
            await tx.employeeVisaImmigration.update({
              where: { id: visaId },
              data: visaFields,
            });
            if (removedPreviousPassportIds?.length) {
              await tx.employeePreviousPassport.deleteMany({
                where: { id: { in: removedPreviousPassportIds }, visaImmigrationId: visaId },
              });
            }
            await upsertVisaChildren(tx.employeePreviousPassport, previousPassports, visaId);
            if (removedPreviousResidenceVisaIds?.length) {
              await tx.employeePreviousResidenceVisa.deleteMany({
                where: { id: { in: removedPreviousResidenceVisaIds }, visaImmigrationId: visaId },
              });
            }
            await upsertVisaChildren(tx.employeePreviousResidenceVisa, previousResidenceVisas, visaId);
            // LE history feeds LEP billing for past periods (landingEndorsement.service.ts).
            if (removedLeHistoryIds?.length) {
              await tx.employeeLeHistory.deleteMany({
                where: { id: { in: removedLeHistoryIds }, visaImmigrationId: visaId, employeeId: id },
              });
            }
            await upsertVisaChildren(tx.employeeLeHistory, leHistories, visaId, { employeeId: id });
          } else {
            const stripId = ({ id: _id, ...rest }: any) => rest;
            await tx.employeeVisaImmigration.create({
              data: {
                ...visaFields,
                employeeId: id,
                previousPassports: previousPassports?.length ? { create: previousPassports.map(stripId) } : undefined,
                previousResidenceVisas: previousResidenceVisas?.length
                  ? { create: previousResidenceVisas.map(stripId) }
                  : undefined,
                leHistories: leHistories?.length
                  ? { create: leHistories.map((h: any) => ({ ...stripId(h), employeeId: id })) }
                  : undefined,
              },
            });
          }
        }
      }

      // Replace emergency contacts
      if (emergencyContacts) {
        await tx.employeeEmergencyContact.deleteMany({
          where: { employeeId: id },
        });
        if (emergencyContacts.length > 0) {
          await tx.employeeEmergencyContact.createMany({
            data: emergencyContacts.map((c: any) => ({
              ...c,
              employeeId: id,
            })),
          });
        }
      }

      // Replace language skills
      if (languageSkills) {
        await tx.employeeLanguageSkill.deleteMany({
          where: { employeeId: id },
        });
        if (languageSkills.length > 0) {
          await tx.employeeLanguageSkill.createMany({
            data: languageSkills.map((s: any) => ({
              ...s,
              employeeId: id,
            })),
          });
        }
      }

      // Replace computer skills
      if (computerSkills) {
        await tx.employeeComputerSkill.deleteMany({
          where: { employeeId: id },
        });
        if (computerSkills.length > 0) {
          await tx.employeeComputerSkill.createMany({
            data: computerSkills.map((s: any) => ({
              ...s,
              employeeId: id,
            })),
          });
        }
      }

      // Replace previous employments
      if (previousEmployments) {
        await tx.employeePreviousEmployment.deleteMany({
          where: { employeeId: id },
        });
        if (previousEmployments.length > 0) {
          await tx.employeePreviousEmployment.createMany({
            data: previousEmployments.map((e: any) => ({
              ...e,
              employeeId: id,
            })),
          });
        }
      }

      // Replace educations
      if (educations) {
        await tx.employeeEducation.deleteMany({ where: { employeeId: id } });
        if (educations.length > 0) {
          await tx.employeeEducation.createMany({
            data: educations.map((e: any) => ({
              ...e,
              employeeId: id,
            })),
          });
        }
      }

      // Replace personal references
      if (personalReferences) {
        await tx.employeePersonalReference.deleteMany({
          where: { employeeId: id },
        });
        if (personalReferences.length > 0) {
          await tx.employeePersonalReference.createMany({
            data: personalReferences.map((r: any) => ({
              ...r,
              employeeId: id,
            })),
          });
        }
      }

      // Replace allowances
      if (allowances) {
        await tx.employeeAllowance.deleteMany({ where: { employeeId: id } });
        if (allowances.length > 0) {
          await tx.employeeAllowance.createMany({
            data: allowances.map((a: any) => ({
              ...a,
              employeeId: id,
            })),
          });
        }
      }

      // Replace variable pays
      if (variablePays) {
        await tx.employeeVariablePay.deleteMany({ where: { employeeId: id } });
        if (variablePays.length > 0) {
          await tx.employeeVariablePay.createMany({
            data: variablePays.map((v: any) => ({
              ...v,
              employeeId: id,
            })),
          });
        }
      }

      // Sync fields to the linked candidate if any of them changed
      if (existing.candidateId) {
        const candidateSyncData: Record<string, unknown> = {};
        if ("employeeId" in employeeFields) candidateSyncData.employeeId = (employeeFields as any).employeeId;
        if ("employeeNo" in employeeFields) candidateSyncData.employeeNo = (employeeFields as any).employeeNo;
        if ("subdivisionCode" in employeeFields) candidateSyncData.subdivisionCode = (employeeFields as any).subdivisionCode;
        if ("divisionCode" in employeeFields) candidateSyncData.divisionCode = (employeeFields as any).divisionCode;
        if ("email" in employeeFields) candidateSyncData.email = (employeeFields as any).email;
        if ("fullName" in employeeFields) candidateSyncData.fullName = (employeeFields as any).fullName;
        if ("contactNumber" in employeeFields) candidateSyncData.contactNumber = (employeeFields as any).contactNumber;

        if (Object.keys(candidateSyncData).length > 0) {
          const linkedCandidate = await tx.candidate.findUnique({
            where: { id: existing.candidateId },
            select: { id: true },
          });
          if (linkedCandidate) {
            await tx.candidate.update({
              where: { id: existing.candidateId },
              data: candidateSyncData,
            });
          }
        }
      }

      // Sync email, fullName, contactNumber, and active status to the linked User (found by old email)
      const INACTIVE_STATUSES = new Set(["RESIGNED", "TERMINATED", "DISCONTINUED"]);
      const userSyncData: Record<string, unknown> = {};
      if ("email" in employeeFields && (employeeFields as any).email !== existing.email) {
        userSyncData.email = (employeeFields as any).email;
      }
      if ("fullName" in employeeFields) userSyncData.name = (employeeFields as any).fullName;
      if ("contactNumber" in employeeFields) userSyncData.phone = (employeeFields as any).contactNumber;
      if ("employmentStatus" in employeeFields) {
        userSyncData.isActive = !INACTIVE_STATUSES.has((employeeFields as any).employmentStatus);
      }
      if ("activeCarder" in employeeFields) {
        userSyncData.isActive = !!(employeeFields as any).activeCarder;
      }

      if (Object.keys(userSyncData).length > 0) {
        const linkedUser = await tx.user.findUnique({
          where: { email: existing.email },
          select: { id: true },
        });
        if (linkedUser) {
          await this.userRepository.update(linkedUser.id, userSyncData, tx);
        }
      }

      // Return updated employee with all relations
      return tx.employee.findUnique({
        where: { id },
        include: {
          visaImmigration: {
            include: {
              previousPassports: true,
              previousResidenceVisas: true,
              leHistories: { orderBy: { leIssueDate: "desc" } },
            },
          },
          emergencyContacts: true,
          languageSkills: true,
          computerSkills: true,
          previousEmployments: true,
          educations: true,
          personalReferences: true,
          documents: true,
          allowances: true,
          variablePays: true,
          department: true,
          designation: true,
        },
      });
    }, "updateEmployee");

    // Fire-and-forget WordPress sync after DB changes are committed
    // Fire-and-forget WordPress sync after DB changes are committed
    const newEmail = ("email" in employeeFields ? (employeeFields as any).email : undefined) ?? existing.email;

    const effectiveDivisionCode =
      ("divisionCode" in employeeFields ? (employeeFields as any).divisionCode : undefined) ??
      (existing as any).divisionCode;
    const effectiveSubdivisionCode =
      ("subdivisionCode" in employeeFields ? (employeeFields as any).subdivisionCode : undefined) ??
      (existing as any).subdivisionCode;
    const orgNames = await resolveOrgUnitNames(effectiveDivisionCode, effectiveSubdivisionCode);
    const existingScalarFields = this.stripRelations(existing as any);

    const wpPayload = {
      ...existingScalarFields,
      ...employeeFields,
      email: newEmail,
      fullName: ("fullName" in employeeFields ? (employeeFields as any).fullName : undefined) ?? (existing as any).fullName,
      contactNumber: ("contactNumber" in employeeFields ? (employeeFields as any).contactNumber : undefined) ?? (existing as any).contactNumber,
      first_name: ("fullName" in employeeFields ? (employeeFields as any).fullName : undefined) ?? (existing as any).fullName ?? "",
      last_name: "",
      full_name: ("fullName" in employeeFields ? (employeeFields as any).fullName : undefined) ?? (existing as any).fullName ?? "",
      display_name: ("fullName" in employeeFields ? (employeeFields as any).fullName : undefined) ?? (existing as any).fullName ?? "",
      divisionCode: effectiveDivisionCode,
      subdivisionCode: effectiveSubdivisionCode,
      // Mapping: portCALM Division -> WP "company" meta field
      company: orgNames.divisionName ?? effectiveDivisionCode,
      companyName: orgNames.divisionName ?? effectiveDivisionCode,
      // Mapping: portCALM Subdivision -> WP "division" meta field AND
      // the LearnDash group name (syncWordPressUser's group-assignment
      // logic reads this same "division"/"divisionName" key).
      division: orgNames.subdivisionName ?? effectiveSubdivisionCode,
      divisionName: orgNames.subdivisionName ?? effectiveSubdivisionCode,
    };
    const INACTIVE_EMPLOYMENT_STATUSES = new Set(["RESIGNED", "TERMINATED", "DISCONTINUED"]);
    const effectiveEmploymentStatus =
      ("employmentStatus" in employeeFields ? (employeeFields as any).employmentStatus : undefined) ??
      (existing as any).employmentStatus;
    let calmStatus: "active" | "inactive" = INACTIVE_EMPLOYMENT_STATUSES.has(effectiveEmploymentStatus) ? "inactive" : "active";
    if ("activeCarder" in employeeFields) {
      calmStatus = (employeeFields as any).activeCarder ? "active" : "inactive";
    }

    // Status BEFORE this edit, worked out the same way as the new status above.
    // The status sync (offboard / restore) only runs when the status really changes.
    let previousCalmStatus: "active" | "inactive" = INACTIVE_EMPLOYMENT_STATUSES.has((existing as any).employmentStatus) ? "inactive" : "active";
    if (typeof (existing as any).activeCarder === "boolean") {
      previousCalmStatus = (existing as any).activeCarder ? "active" : "inactive";
    }
    const statusChanged = previousCalmStatus !== calmStatus;

    // CALM sync: ONE ordered chain, never two concurrent writers on the same user.
    //  1) profile/meta sync - finds the CALM user by the OLD email and applies the
    //     new email, name, division etc. For an inactive person it skips groups and
    //     courses so it cannot re-add what the offboarding removes.
    //  2) status sync - only when the status changed; runs after (1), with the new
    //     email once CALM has it, so deactivation/reactivation sees the final profile.
    void (async () => {
      let profileSynced = false;
      // An inactive person who was never in CALM is created by the profile sync;
      // they must then be offboarded so they exist in CALM as Inactive.
      let createdInactive = false;
      try {
        const synced = await syncWordPressUser(wpPayload, existing.email, { skipGroupsAndCourses: calmStatus === "inactive" });
        profileSynced = true;
        createdInactive = calmStatus === "inactive" && !!synced?.isNewUser;
      } catch (err: any) {
        console.error("Failed to sync employee update to WordPress", err?.message || err);
      }
      if (!statusChanged && !createdInactive) return; // nothing to offboard or restore
      // If the profile sync failed, an email change is not in CALM yet: use the old one.
      const statusEmail = profileSynced ? newEmail : existing.email;
      try {
        const res = await syncUserStatusToCALM(statusEmail, calmStatus);
        console.log(`syncUserStatusToCALM result for ${statusEmail}:`, res);
      } catch (err: any) {
        console.error(`syncUserStatusToCALM failed for ${statusEmail}:`, err?.message || err);
      }
    })();

    return result;
  }

  async updateEmploymentStatus(
    id: string,
    rawData: { employmentStatus: string },
  ) {
    const { employmentStatus } = UpdateEmploymentStatusSchema.parse(rawData);

    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ErrorHandler("Employee not found", 404);
    }

    return this.repository.updateEmploymentStatus(id, employmentStatus);
  }

  /* -------------------------------------------------------------------------- */
  /*                              DELETE                                        */
  /* -------------------------------------------------------------------------- */

  async deleteEmployee(id: string) {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const result = await this.executeInTransaction(async (tx) => {
      return this.repository.softDelete(id, existing.email, tx);
    }, "deleteEmployee");

    return result;
  }

  async getDeletedEmployees(params: { search?: string; page?: number; limit?: number }) {
    return this.repository.findDeleted(params);
  }

  async restoreEmployee(id: string) {
    const existing = await prisma.employee.findUnique({
      where: { id },
      select: { id: true, email: true, isDeleted: true },
    });

    if (!existing) {
      throw new ErrorHandler("Employee not found", 404);
    }

    if (!existing.isDeleted) {
      throw new ErrorHandler("Employee is not deleted", 400);
    }

    const result = await this.executeInTransaction(async (tx) => {
      return this.repository.restore(id, existing.email, tx);
    }, "restoreEmployee");

    return result;
  }

  /* -------------------------------------------------------------------------- */
  /*                           DOCUMENTS                                        */
  /* -------------------------------------------------------------------------- */

  async getDocuments(employeeId: string, role: Role) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const allowedTypes = await resolveAllowedDocTypes(
      role,
      (employee as any).candidateId ?? undefined,
    );
    const documents = await this.repository.getDocumentsByEmployeeId(employeeId);
    const filtered = allowedTypes
      ? documents.filter((doc) => doc.documentType && allowedTypes.has(doc.documentType))
      : documents;
    return Promise.all(
      filtered.map(async (doc) => {
        try {
          const fileUrl = await this.s3Service.getCandidateDownloadUrl({
            candidateId: employee.id,
            fileRecord: { candidateId: employee.id, s3Key: doc.fileKey },
            expiresIn: 3600,
          });
          return { ...doc, fileUrl };
        } catch {
          return { ...doc, fileUrl: null };
        }
      }),
    );
  }

  async replaceDocument(
    employeeId: string,
    documentId: string,
    userId: string,
    role: string,
    file: Express.Multer.File,
  ) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const existingDoc = await this.repository.getDocumentById(documentId);
    if (!existingDoc || existingDoc.employeeId !== employeeId) {
      throw new ErrorHandler("Document not found for this employee", 404);
    }

    assertFileTypeForDocument(existingDoc.documentType, file.mimetype);

    const body = file.buffer ?? (await fs.readFile(file.path));

    // Overwrite the existing S3 object at its current key — a true replace. Only when the
    // file type changes (e.g. PNG over a PDF) a new key with the right extension is used;
    // the old object is left in place because the matching candidate document may still
    // point at it.
    const newKey = replacementFileKey(existingDoc.fileKey, file.mimetype);
    await this.s3Service.uploadFile({
      key: newKey,
      body,
      contentType: file.mimetype,
      metadata: {
        uploadedBy: userId,
        role,
        documentType: existingDoc.documentType,
      },
    });

    if (file.path) {
      fs.unlink(file.path).catch(() => {});
    }

    return this.repository.updateDocument(documentId, {
      fileKey: newKey,
      fileName: file.originalname,
      fileSize: file.size,
      mimeType: file.mimetype,
    });
  }

  async getMyDocuments(email: string) {
    const employee = await this.repository.findByEmail(email);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }
    const allowedTypes = ROLE_DOCUMENT_ACCESS[Role.EMPLOYEE];
    const documents = await this.repository.getDocumentsByEmployeeId(
      employee.id,
    );
    const filtered = documents.filter(
      (doc) => doc.documentType && allowedTypes.has(doc.documentType),
    );
    const documentsWithUrl = await Promise.all(
      filtered.map(async (doc) => {
        try {
          const fileUrl = await this.s3Service.getCandidateDownloadUrl({
            candidateId: employee.id,
            fileRecord: { candidateId: employee.id, s3Key: doc.fileKey },
            expiresIn: 3600,
          });
          return { ...doc, fileUrl };
        } catch {
          return { ...doc, fileUrl: null };
        }
      }),
    );
    return documentsWithUrl;
  }

  async addDocument(
    employeeId: string,
    data: Prisma.EmployeeDocumentCreateInput,
  ) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    return this.repository.addDocument(employeeId, data);
  }

  async deleteDocument(employeeId: string, documentId: string) {
    const document = await this.repository.getDocumentById(documentId);
    if (!document) {
      throw new ErrorHandler("Document not found", 404);
    }

    return this.repository.deleteDocument(documentId);
  }

  async upsertConveyanceAllowance(employeeId: string, amount: number) {
    return this.upsertAllowance(employeeId, "CONVEYANCE", amount);
  }

  async upsertAllowance(employeeId: string, allowanceType: string, amount: number) {
    const VALID_ALLOWANCES = ["CONVEYANCE", "ATTENDANCE", "NIGHT_SHIFT", "LANGUAGE"];
    if (!VALID_ALLOWANCES.includes(allowanceType)) {
      throw new ErrorHandler(`Invalid allowance type. Must be one of: ${VALID_ALLOWANCES.join(", ")}`, 400);
    }
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    return this.repository.upsertAllowance(employeeId, allowanceType, String(amount));
  }

  async deleteAllowance(employeeId: string, allowanceType: string) {
    const VALID_ALLOWANCES = ["CONVEYANCE", "ATTENDANCE", "NIGHT_SHIFT", "LANGUAGE"];
    if (!VALID_ALLOWANCES.includes(allowanceType)) {
      throw new ErrorHandler(`Invalid allowance type. Must be one of: ${VALID_ALLOWANCES.join(", ")}`, 400);
    }
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    return this.repository.deleteAllowance(employeeId, allowanceType);
  }

  async deleteVariablePay(employeeId: string, variableType: string) {
    const VALID_VARIABLES = ["INCENTIVE", "ATTENDANCE", "CS_BONUS", "POSITION_BONUS"];
    if (!VALID_VARIABLES.includes(variableType)) {
      throw new ErrorHandler(`Invalid variable type. Must be one of: ${VALID_VARIABLES.join(", ")}`, 400);
    }
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    return this.repository.deleteVariablePay(employeeId, variableType);
  }

  async upsertVariablePay(employeeId: string, variableType: string, amount: number) {
    const VALID_VARIABLES = ["INCENTIVE", "ATTENDANCE", "CS_BONUS", "POSITION_BONUS"];
    if (!VALID_VARIABLES.includes(variableType)) {
      throw new ErrorHandler(`Invalid variable type. Must be one of: ${VALID_VARIABLES.join(", ")}`, 400);
    }
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    return this.repository.upsertVariablePay(employeeId, variableType, String(amount));
  }

  /* -------------------------------------------------------------------------- */
  /*                           STATS / DASHBOARD                                */
  /* -------------------------------------------------------------------------- */

  async getDivisionStats(divisionCode: string) {
    return this.repository.getStatsByDivision(divisionCode);
  }

  async getFilterOptions(
    allowedDivisionCodes?: string[],
    allowedSubdivisionCodes?: string[],
  ): Promise<{
    divisions: Array<{ code: string; name: string }>;
    subdivisions: Array<{ code: string; name: string; divisionCode: string }>;
    nationalities: string[];
  }> {
    const cleanedAllowedDivisions = (allowedDivisionCodes ?? []).filter(
      (code): code is string =>
        typeof code === "string" && code.trim().length > 0 && code !== "__NONE__",
    );
    const cleanedAllowedSubdivisions = (allowedSubdivisionCodes ?? []).filter(
      (code): code is string =>
        typeof code === "string" && code.trim().length > 0 && code !== "__NONE__",
    );

    const divisionWhere: Prisma.DivisionsWhereInput = { isActive: true };
    if (cleanedAllowedDivisions.length > 0) {
      divisionWhere.productCode = { in: cleanedAllowedDivisions };
    }

    const subdivisionsWhere: Prisma.SubDivisionsWhereInput = { isActive: true };
    if (cleanedAllowedSubdivisions.length > 0) {
      subdivisionsWhere.lobCode = { in: cleanedAllowedSubdivisions };
    } else if (cleanedAllowedDivisions.length > 0) {
      subdivisionsWhere.division = {
        productCode: { in: cleanedAllowedDivisions },
      };
    }

    const employeeWhere: Prisma.EmployeeWhereInput | undefined =
      cleanedAllowedDivisions.length > 0
        ? { divisionCode: { in: cleanedAllowedDivisions } }
        : undefined;

    const [divisionsRows, subdivisionsRows, nationalities] = await Promise.all([
      prisma.divisions.findMany({
        where: divisionWhere,
        select: { productCode: true, companyName: true },
        orderBy: { companyName: "asc" },
      }),
      prisma.subDivisions.findMany({
        where: subdivisionsWhere,
        select: {
          lobCode: true,
          lobName: true,
          division: { select: { productCode: true } },
        },
        orderBy: [{ lobName: "asc" }],
      }),
      this.repository.getDistinctNationalities(employeeWhere),
    ]);

    return {
      divisions: divisionsRows.map((d) => ({
        code: d.productCode,
        name: d.companyName,
      })),
      subdivisions: subdivisionsRows.map((s) => ({
        code: s.lobCode,
        name: s.lobName,
        divisionCode: s.division.productCode,
      })),
      nationalities,
    };
  }

  async getDashboardSummary() {
    const [total, probation, confirmed, pip, expat] = await Promise.all([
      this.repository.countAll(),
      this.repository.countAll({ employmentStatus: "PROBATION" }),
      this.repository.countAll({ employmentStatus: "CONFIRMED" }),
      this.repository.countAll({ employmentStatus: "PIP" }),
      this.repository.countAll({ isExpat: true }),
    ]);

    return { total, probation, confirmed, pip, expat };
  }

  /* -------------------- UPDATE EMPLOYEE FORM (Self-service) --------------- */

  async updateEmployeeForm(
    email: string,
    data: {
      emergencyContacts?: any[];
      languageSkills?: any[];
      computerSkills?: any[];
      educations?: any[];
      personalReferences?: any[];
      previousEmployments?: any[];
      contactNumber?: string;
      bankName?: string;
      bankAccountNumber?: string;
      accountHolderName?: string;
      bankBranch?: string;
      bankCode?: string;
      branchCode?: string;
      swiftCode?: string;
      physicalDisability?: string;
      majorIllnesses?: string;
      pcbDateOfAppointment?: Date | string;
      pcbPosition?: string;
      pcbDivision?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const employee = await this.repository.findByEmail(email, tx);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const updateInput: Prisma.EmployeeUpdateInput = {};

    // Contact Number
    if (data.contactNumber !== undefined)
      updateInput.contactNumber = data.contactNumber;

    // Bank Details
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

    const updated = await this.repository.update(employee.id, updateInput, tx);
    return updated;
  }

  /* -------------------- UPLOAD FILES (Employee self-service) -------------- */

  async uploadFiles(
    email: string,
    userId: string,
    role: string,
    files?: {
      bankDetails?: Express.Multer.File[];
      addressProof?: Express.Multer.File[];
      bankStatement?: Express.Multer.File[];
      bankPassbook?: Express.Multer.File[];
      otherDocuments?: Express.Multer.File[];
      birthCertificate?: Express.Multer.File[];
      educationCertificate?: Express.Multer.File[];
      gramasevaka?: Express.Multer.File[];
      [key: string]: Express.Multer.File[] | undefined;
    },
  ) {
    const employee = await this.repository.findByEmail(email);
    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const employeeId = employee.id;

    const documentsToInsert: Array<{
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      notes?: string;
    }> = [];

    const documentsToUpdate: Array<{
      id: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
    }> = [];

    const tempFiles: string[] = [];

    const uploadDoc = async (
      fileArray: Express.Multer.File[] | undefined,
      docType: string,
      fieldname: string,
    ) => {
      if (!fileArray?.length) return;

      const file = fileArray[0];
      const s3Key = this.s3Service.generateEntityKey(
        "employees",
        employeeId,
        fieldname,
      );

      const existing = await this.repository.findDocumentByDocTypeAndEmployeeId(
        docType,
        employeeId,
      );

      if (existing?.isApproved) {
        throw new ErrorHandler(
          `Document of type "${docType}" already exists and has been approved. It cannot be replaced.`,
          400,
        );
      }

      const body = file.buffer ?? (await fs.readFile(file.path));
      if (file.path) tempFiles.push(file.path);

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
        documentsToUpdate.push({
          id: existing.id,
          fileName: docType,
          fileKey: s3Key,
          fileSize: file.size,
        });
      } else {
        documentsToInsert.push({
          documentType: docType,
          fileName: docType,
          fileKey: s3Key,
          fileSize: file.size,
          notes: "",
        });
      }
    };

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
      files?.bankStatement,
      DOCUMENT_TYPES.BANK_STATEMENT,
      DOCUMENT_TYPES.BANK_STATEMENT,
    );
    await uploadDoc(
      files?.bankPassbook,
      DOCUMENT_TYPES.BANK_PASSBOOK,
      DOCUMENT_TYPES.BANK_PASSBOOK,
    );
    await uploadDoc(
      files?.otherDocuments,
      DOCUMENT_TYPES.OTHER_DOCUMENTS,
      DOCUMENT_TYPES.OTHER_DOCUMENTS,
    );
    await uploadDoc(
      files?.birthCertificate,
      DOCUMENT_TYPES.BIRTH_CERTIFICATE_DOC,
      DOCUMENT_TYPES.BIRTH_CERTIFICATE_DOC,
    );
    await uploadDoc(
      files?.educationCertificate,
      DOCUMENT_TYPES.EDUCATIONAL_CERTIFICATES,
      DOCUMENT_TYPES.EDUCATIONAL_CERTIFICATES,
    );
    await uploadDoc(
      files?.gramasevaka,
      DOCUMENT_TYPES.GRAMASEVAKA_REPORT,
      DOCUMENT_TYPES.GRAMASEVAKA_REPORT,
    );

    if (documentsToInsert.length) {
      await this.repository.addManyDocuments(
        employeeId,
        documentsToInsert as any,
      );
    }

    for (const doc of documentsToUpdate) {
      await this.repository.updateDocument(doc.id, {
        fileName: doc.fileName,
        fileKey: doc.fileKey,
        fileSize: doc.fileSize,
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

  /* -------------------------------------------------------------------------- */
  /*                           C-1 MONTHLY REPORT                               */
  /* -------------------------------------------------------------------------- */

  async generateC1Report(status: "active" | "inactive"): Promise<Buffer> {
    const employees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        isExpat: true,
        activeCarder: status === "active" ? true : false,
      },
      select: {
        requestNumber: true,
        policeClearanceCertificate: true,
        residentialAddress: true,
        employeeNo: true,
        departureDateTime: true,
        flightNumber: true,
        remark: true,
        fullName: true,
        nicOrPassport: true,
        isPassport: true,
        nationality: true,
        countryOfResidence: true,
        designation: { select: { title: true } },
        visaImmigration: {
          select: {
            relationWithCandidate: true,
            passportFullName: true,
            passportNumber: true,
            passportDateExpiry: true,
            passportNationality: true,
            departureCountry: true,
            residenceVisaValidityPeriod: true,
            landingEndorsementIssuedDate: true,
            arrivalDateToSriLanka: true,
            residenceVisaNumber: true,
            residenceVisaApplicationType: true,
            residenceVisaExpiryDate: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const rows = employees.map((emp, idx) =>
      C1ReportGenerator.buildRow(idx + 1, emp as any),
    );

    const generator = new C1ReportGenerator();
    return generator.generateBuffer(rows);
  }




/* -------------------------------------------------------------------------- */
  /*                           DIVISION/SUBDIVISION FILTER OPTIONS             */
  /* -------------------------------------------------------------------------- */
  async getDivisionSubdivisionFilterOptions() {
  return this.repository.getDivisionSubdivisionFilterOptions();
}

  /* -------------------------------------------------------------------------- */
  /*                      REJOIN / INTERNAL TRANSFER RECORDS                    */
  /* -------------------------------------------------------------------------- */

  async addRejoinRecord(employeeId: string, data: CreateEmployeeRejoinInput) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    return this.repository.createRejoin({
      employeeId,
      employeeNo: data.employeeNo,
      rejoinDate: new Date(data.rejoinDate),
      previousInactiveDate: data.previousInactiveDate
        ? new Date(data.previousInactiveDate)
        : undefined,
      previousSubdivisionCode: data.previousSubdivisionCode,
      previousDesignationId: data.previousDesignationId,
      remarks: data.remarks,
    });
  }

  async addInternalTransferRecord(
    employeeId: string,
    data: CreateEmployeeInternalTransferInput,
  ) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    return this.repository.createInternalTransfer({
      employeeId,
      employeeNo: employee.employeeNo || employee.employeeId || "",
      groupDateOfJoin: new Date(data.groupDateOfJoin),
      transferDate: new Date(data.transferDate),
      fromSubdivisionCode: data.fromSubdivisionCode,
      toSubdivisionCode: data.toSubdivisionCode,
      fromDesignationId: data.fromDesignationId,
      toDesignationId: data.toDesignationId,
      previousInactiveDate: data.previousInactiveDate
        ? new Date(data.previousInactiveDate)
        : undefined,
      remarks: data.remarks,
    });
  }

  // Updates replace the whole record: optional fields left blank are cleared.
  async updateRejoinRecord(
    employeeId: string,
    rejoinId: string,
    data: CreateEmployeeRejoinInput,
  ) {
    const existing = await this.repository.findRejoinForEmployee(rejoinId, employeeId);
    if (!existing) throw new ErrorHandler("Rejoin record not found", 404);

    return this.repository.updateRejoin(rejoinId, {
      employeeNo: data.employeeNo,
      rejoinDate: new Date(data.rejoinDate),
      previousInactiveDate: data.previousInactiveDate
        ? new Date(data.previousInactiveDate)
        : null,
      previousSubdivisionCode: data.previousSubdivisionCode ?? null,
      previousDesignationId: data.previousDesignationId ?? null,
      remarks: data.remarks ?? null,
    });
  }

  async updateInternalTransferRecord(
    employeeId: string,
    transferId: string,
    data: CreateEmployeeInternalTransferInput,
  ) {
    const existing = await this.repository.findInternalTransferForEmployee(
      transferId,
      employeeId,
    );
    if (!existing) throw new ErrorHandler("Internal transfer record not found", 404);

    return this.repository.updateInternalTransfer(transferId, {
      groupDateOfJoin: new Date(data.groupDateOfJoin),
      transferDate: new Date(data.transferDate),
      fromSubdivisionCode: data.fromSubdivisionCode ?? null,
      toSubdivisionCode: data.toSubdivisionCode ?? null,
      fromDesignationId: data.fromDesignationId ?? null,
      toDesignationId: data.toDesignationId ?? null,
      previousInactiveDate: data.previousInactiveDate
        ? new Date(data.previousInactiveDate)
        : null,
      remarks: data.remarks ?? null,
    });
  }

  /* ------------------------- HEALTH CHECK HISTORY -------------------------- */

  async getHealthCheckHistories(employeeId: string) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);
    return this.repository.findHealthCheckHistories(employeeId);
  }

  // Attached to the employee's own visa, since that is where the ONB rule reads history from.
  async addHealthCheckHistory(employeeId: string, data: HealthCheckHistoryInput) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const selfVisa = employee.visaImmigration.find(
      (v) => (v.relationWithCandidate ?? "SELF") === "SELF",
    );
    if (!selfVisa) {
      throw new ErrorHandler("Employee has no visa record to add health check history to", 400);
    }

    const hasInitial = await this.repository.hasInitialHealthCheckHistory(employeeId);
    return this.repository.createHealthCheckHistory({
      employeeId,
      visaImmigrationId: selfVisa.id,
      healthCheckPassedDate: new Date(data.healthCheckPassedDate),
      healthCheckAppointment: data.healthCheckAppointment
        ? new Date(data.healthCheckAppointment)
        : undefined,
      healthCheckAppointmentTime: data.healthCheckAppointmentTime,
      healthCheckResultStatus: data.healthCheckResultStatus,
      isInitial: !hasInitial,
    });
  }

  // Updates replace the whole record: optional fields left blank are cleared.
  async updateHealthCheckHistory(
    employeeId: string,
    historyId: string,
    data: HealthCheckHistoryInput,
  ) {
    const existing = await this.repository.findHealthCheckHistoryForEmployee(historyId, employeeId);
    if (!existing) throw new ErrorHandler("Health check history record not found", 404);

    return this.repository.updateHealthCheckHistory(historyId, {
      healthCheckPassedDate: new Date(data.healthCheckPassedDate),
      healthCheckAppointment: data.healthCheckAppointment
        ? new Date(data.healthCheckAppointment)
        : null,
      healthCheckAppointmentTime: data.healthCheckAppointmentTime ?? null,
      healthCheckResultStatus: data.healthCheckResultStatus ?? null,
    });
  }
}
