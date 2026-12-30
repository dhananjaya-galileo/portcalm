import {
  Candidate,
  EmploymentType,
  EntryType,
  OnboardingStatus,
  ApprovalAction,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { Role } from "../../../config/roles";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { ConfigRepository } from "../../config/repository/config.repository";
import { CandidateBase, CandidateWithRelations } from "../types/type";
import { HCU_ELIGIBLE_CANDIDATE } from "../utils/hcuEligibility";

export class CandidateRepository extends BaseRepository<Candidate> {
  private configRepository = new ConfigRepository();


  /* -------------------------------------------------------------------------- */
  /*                                CREATE                                      */
  /* -------------------------------------------------------------------------- */

  async create<T extends boolean>(
    data: Prisma.CandidateCreateInput,
    options?: { includeRelations?: T },
    tx?: Prisma.TransactionClient,
  ): Promise<T extends true ? CandidateWithRelations : CandidateBase> {
    const client = getPrismaClient(tx);

    return client.candidate.create({
      data,
      include: options?.includeRelations
        ? {
          visaImmigration: true,
          emergencyContacts: true,
          languageSkills: true,
          computerSkills: true,
          previousEmployments: true,
          educations: true,
          personalReferences: true,
          documents: true,
          allowances: true,
          variablePays: true,
        }
        : undefined,
    }) as any;
  }

  /* -------------------------------------------------------------------------- */
  /*                                FIND                                        */
  /* -------------------------------------------------------------------------- */

  async findById(
    id: string,
    tx?: Prisma.TransactionClient,
    options?: { allowedDocTypes?: Set<string> },
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { id, isDeleted: false },
      include: this.defaultIncludes(options?.allowedDocTypes),
    });
  }

  /**
   * Existence/approval status only (no fileKey/fileUrl) for a fixed set of
   * document types, bypassing role-based document visibility. Used to drive
   * visa status/timeline flags, which must reflect real progress regardless
   * of which document types a viewing role is allowed to download.
   */
  async findDocumentStatusByTypes(candidateId: string, documentTypes: string[]) {
    return prisma.candidateDocument.findMany({
      where: { candidateId, documentType: { in: documentTypes } },
      select: { documentType: true, isApproved: true, isHold: true, uploadedAt: true, approvedAt: true },
    });
  }

  async findByEmail(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { email, isDeleted: false },
    });
  }

  async findByEmailWithProfile(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { email, isDeleted: false },
      include: {
        emergencyContacts: true,
        educations: true,
        languageSkills: true,
        computerSkills: true,
        personalReferences: true,
        previousEmployments: true,
      },
    });
  }

  async findByEmployeeNo(employeeNo: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.candidate.findFirst({
      where: { employeeNo, isDeleted: false },
    });
  }

  // async findByNIC(nicNumber: string) {
  //   return prisma.candidate.findUnique({
  //     where: { nicNumber },
  //   });
  // }

  async findByNicOrPassportNumber(
    nicOrPassport: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { nicOrPassport, isDeleted: false },
    });
  }

  /** Same match as findByNicOrPassportNumber, but with full relations included. */
  async findByNicOrPassportNumberWithRelations(
    nicOrPassport: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { nicOrPassport, isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  async findAll(params?: {
    skip?: number;
    take?: number;
    where?: Prisma.CandidateWhereInput;
    orderBy?: Prisma.CandidateOrderByWithRelationInput;
  }) {
    const { skip, take, where, orderBy } = params || {};

    return prisma.candidate.findMany({
      skip,
      take,
      where: { ...where, isDeleted: false },
      orderBy,
      include: this.defaultIncludes(),
    });
  }

  async getAllCandidates() {
    return prisma.candidate.findMany({
      where: { isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                UPDATE                                      */
  /* -------------------------------------------------------------------------- */

  async update(
    id: string,
    data: Prisma.CandidateUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.update({
      where: { id },
      data,
      include: this.defaultIncludes(),
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                DELETE                                      */
  /* -------------------------------------------------------------------------- */

  async delete(id: string) {
    return prisma.candidate.delete({
      where: { id },
    });
  }

  /**
   * Delete a candidate and all related records that do not have onDelete: Cascade.
   * Runs inside a single transaction so it's all-or-nothing.
   * Cascade-delete relations (e.g. CandidateAllowance, CandidateVisaImmigration, etc.)
   * are handled automatically by the DB; this method cleans up the Restrict ones first.
   */
  async deleteWithAllRelations(candidateId: string) {
    return prisma.$transaction(async (tx) => {
      // 0. Fetch the candidate's email to locate the corresponding User record
      const candidate = await tx.candidate.findUnique({
        where: { id: candidateId },
        select: { email: true },
      });

      // 1. Approval transactions → cascade from OnboardingForm, so delete the form first
      await tx.onboardingForm.deleteMany({ where: { id: candidateId } });

      // 2. Relations with default Restrict (no onDelete configured)
      await tx.leBatchItem.deleteMany({ where: { candidateId } });
      await tx.hcuBatchItem.deleteMany({ where: { candidateId } });
      await tx.rvBatchItem.deleteMany({ where: { candidateId } });
      await tx.pcecRequestItem.deleteMany({ where: { candidateId } });
      await tx.rvRequestItem.deleteMany({ where: { candidateId } });
      await tx.dieRequestCandidate.deleteMany({ where: { candidateId } });
      await tx.performanceReview.deleteMany({
        where: {
          OR: [{ supervisorId: candidateId }, { employeeId: candidateId }],
        },
      });

      // 3. Delete the candidate — DB cascades the rest (Allowances, VisaImmigration, etc.)
      const deleted = await tx.candidate.delete({ where: { id: candidateId } });

      // 4. Delete the corresponding User account (matched by email), if one exists
      if (candidate?.email) {
        const user = await tx.user.findUnique({
          where: { email: candidate.email },
          select: { id: true },
        });

        if (user) {
          // Clear Restrict FK relations before deleting the user
          await tx.passwordResetToken.deleteMany({
            where: { userId: user.id },
          });
          await tx.approvalTransaction.deleteMany({
            where: { actedBy: user.id },
          });
          await tx.onboardingForm.deleteMany({ where: { createdBy: user.id } });

          await tx.user.delete({ where: { id: user.id } });
        }
      }

      return deleted;
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                           NESTED HELPERS                                   */
  /* -------------------------------------------------------------------------- */

  async addEmergencyContact(
    candidateId: string,
    data: Prisma.CandidateEmergencyContactCreateInput,
  ) {
    return prisma.candidateEmergencyContact.create({
      data: {
        ...data,
        candidate: { connect: { id: candidateId } },
      },
    });
  }

  async addLanguageSkill(
    candidateId: string,
    data: Prisma.CandidateLanguageSkillCreateInput,
  ) {
    return prisma.candidateLanguageSkill.create({
      data: {
        ...data,
        candidate: { connect: { id: candidateId } },
      },
    });
  }

  async addComputerSkill(
    candidateId: string,
    data: Prisma.CandidateComputerSkillCreateInput,
  ) {
    return prisma.candidateComputerSkill.create({
      data: {
        ...data,
        candidate: { connect: { id: candidateId } },
      },
    });
  }

  async addDocument(
    candidateId: string,
    data: Prisma.CandidateDocumentCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateDocument.create({
      data: {
        ...data,
        candidate: { connect: { id: candidateId } },
      },
    });
  }

  async addManyDocument(
    data: Array<{
      candidateId?: string;
      visaImmigrationId?: string;
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      mimeType?: string;
      notes?: string;
      isApproved?: boolean;
      approvedBy?: string;
      approvedAt?: Date;
    }>,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateDocument.createMany({ data });
  }

  async approveAllDocuments(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateDocument.updateMany({
      where: { candidateId },
      data: { isApproved: true },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                             PRIVATE UTILS                                  */
  /* -------------------------------------------------------------------------- */

  private defaultIncludes(allowedDocTypes?: Set<string>) {
    const documentsInclude = allowedDocTypes
      ? { where: { documentType: { in: [...allowedDocTypes] } } }
      : true;

    return {
      visaImmigration: {
        include: {
          previousPassports: true,
          previousResidenceVisas: true,
          leHistories: { orderBy: { leIssueDate: "desc" as const } },
          documents: documentsInclude,
        },
      },
      designation: { select: { id: true, title: true, level: true } },
      emergencyContacts: true,
      languageSkills: true,
      computerSkills: true,
      // employmentHistory: true,
      previousEmployments: true,
      // educationRecords: true,
      educations: true,
      employees: { include: { documents: documentsInclude } },
      // healthDeclaration: true,
      // references: true,
      personalReferences: true,
      // previousEmploymentPCB: true,
      // connections: true,
      documents: documentsInclude,
      allowances: true,
      variablePays: true,
      department: true,
    };
  }

  async findByEmployeeId(employeeId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { employeeId, isDeleted: false },
    });
  }

  async findByTinNumber(tinNumber: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { tinNumber, isDeleted: false },
    });
  }

  async findByContactNumber(
    contactNumber: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { contactNumber, isDeleted: false },
    });
  }

  async findByPassportNumberInVisaEmigration(
    passportNumber: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateVisaImmigration.findUnique({
      where: { passportNumber },
    });
  }

  async findByRVNumber(
    residenceVisaNumber: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateVisaImmigration.findUnique({
      where: { residenceVisaNumber },
    });
  }

  async getAllCandidatesByIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.candidate.findMany({
      where: {
        id: { in: candidateIds },
        isDeleted: false,
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        nicOrPassport: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        joiningDate: true,
        createdAt: true,
        updatedAt: true,
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
        joiningConfirmation: {
          select: {
            divisionHeadConfirmed: true,
            hrbpConfirmed: true,
          },
        },
        basicSalary: true,
        currencyType: true,
        documents: {
          where: {
            documentType: {
              in: [
                DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
                DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
                DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
              ],
            },
          },
          select: { documentType: true, fileKey: true },
        },
      },
    });
  }

  /**
   * Candidates with at least one unapproved document of the given types — independent
   * of onboarding workflow step/status. Used to resolve Document Signatory Rule dashboards,
   * where "pending" means the document itself hasn't been signed off yet, not that the
   * candidate is sitting at any particular workflow step.
   */
  async getCandidatesWithPendingDocumentsByType(documentTypes: string[]) {
    if (documentTypes.length === 0) return [];
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        documents: {
          some: {
            documentType: { in: documentTypes },
            isApproved: false,
          },
        },
      },
      select: {
        id: true,
        employeeId: true,
        fullName: true,
        email: true,
        nicOrPassport: true,
        positionAppliedFor: true,
        divisionCode: true,
        isExpat: true,
        basicSalary: true,
        currencyType: true,
        documents: {
          where: { documentType: { in: documentTypes } },
          select: { documentType: true, fileKey: true, isApproved: true },
        },
      },
    });
  }

  /**
   * Candidates with at least one approved document of the given types — mirrors
   * getCandidatesWithPendingDocumentsByType but for isApproved: true, and also
   * returns approvedBy/approvedAt so the caller can resolve who actually signed it.
   */
  async getCandidatesWithApprovedDocumentsByType(documentTypes: string[]) {
    if (documentTypes.length === 0) return [];
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        documents: {
          some: {
            documentType: { in: documentTypes },
            isApproved: true,
          },
        },
      },
      select: {
        id: true,
        employeeId: true,
        fullName: true,
        email: true,
        nicOrPassport: true,
        positionAppliedFor: true,
        divisionCode: true,
        isExpat: true,
        basicSalary: true,
        currencyType: true,
        documents: {
          where: { documentType: { in: documentTypes }, isApproved: true },
          select: {
            documentType: true,
            fileKey: true,
            isApproved: true,
            approvedBy: true,
            approvedAt: true,
          },
        },
      },
    });
  }

  /** Same as getAllCandidatesByIds but includes PROFILE-PHOTO document for avatar URL enrichment. */
  async getAllCandidatesByIdsWithProfilePhoto(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.candidate.findMany({
      where: { id: { in: candidateIds }, isDeleted: false },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        hrNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        grade: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        dateOfBirth: true,
        gender: true,
        maritalStatus: true,
        nicOrPassport: true,
        permanentAddress: true,
        residentialAddress: true,
        countryOfResidence: true,
        workLocation: true,
        workEmail: true,
        commencementDate: true,
        contractEndDate: true,
        poeaClearanceDate: true,
        flightNumber: true,
        departureDateTime: true,
        arrivalDateTime: true,
        isLeVisaIssued: true,
        isEntryVisaIssued: true,
        isRvIssued: true,
        hasPoeaApproval: true,
        isPcecCleared: true,
        policeClearanceCertificate: true,
        createdAt: true,
        updatedAt: true,
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
        visaImmigration: {
          take: 1,
          select: {
            passportNumber: true,
            passportPlaceIssued: true,
            passportDateIssued: true,
            passportDateExpiry: true,
            entryVisaIssuedDate: true,
            entryVisaReissuedDate: true,
            landingEndorsementType: true,
            landingEndorsementIssuedDate: true,
            residenceVisaNumber: true,
            residenceVisaIssuedDate: true,
            residenceVisaExpiryDate: true,
            healthCheckAppointment: true,
            healthCheckResultStatus: true,
          },
        },
        documents: {
          where: { documentType: "PROFILE-PHOTO" },
          take: 1,
          select: { fileKey: true },
        },
      },
    });
  }



  // Add new method with filtering, sorting, and pagination
  async getAllCandidatesByIdsWithProfilePhotoPaginated(
    candidateIds: string[],
    options?: {
      search?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      sortBy?: string;
      sortOrder?: "asc" | "desc";
      page?: number;
      limit?: number;
    }
  ) {
    if (candidateIds.length === 0) {
      return {
        data: [],
        total: 0,
        page: options?.page || 1,
        limit: options?.limit || 10,
        totalPages: 0,
      };
    }

    const {
      search,
      divisionCode,
      subdivisionCode,
      sortBy = "updatedAt",
      sortOrder = "desc",
      page = 1,
      limit = 10,
    } = options || {};

    // Build where clause
    const where: any = {
      id: { in: candidateIds },
      isDeleted: false,
    };

    // Search filter
    if (search) {
      where.OR = [
        { employeeId: { contains: search, mode: 'insensitive' } },
        { employeeNo: { contains: search, mode: 'insensitive' } },
        { fullName: { contains: search, mode: 'insensitive' } },
        { nameWithInitials: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { nicOrPassport: { contains: search, mode: 'insensitive' } },
        { positionAppliedFor: { contains: search, mode: 'insensitive' } },
        { designation: { contains: search, mode: 'insensitive' } },
        { divisionCode: { contains: search, mode: 'insensitive' } },
        { nationality: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Division filter
    if (divisionCode) {
      where.divisionCode = divisionCode;
    }

    // Subdivision filter
    if (subdivisionCode) {
      where.subdivisionCode = subdivisionCode;
    }

    // Build order by
    const orderBy: any = {};
    const sortFieldMap: Record<string, string> = {
      employeeId: 'employeeId',
      fullName: 'fullName',
      email: 'email',
      positionAppliedFor: 'positionAppliedFor',
      nationality: 'nationality',
      divisionCode: 'divisionCode',
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
    };

    const field = sortFieldMap[sortBy] || 'updatedAt';
    orderBy[field] = sortOrder;

    // Get total count
    const total = await prisma.candidate.count({ where });

    // Get paginated data
    const candidates = await prisma.candidate.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        hrNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        grade: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        dateOfBirth: true,
        gender: true,
        maritalStatus: true,
        nicOrPassport: true,
        permanentAddress: true,
        residentialAddress: true,
        countryOfResidence: true,
        workLocation: true,
        workEmail: true,
        commencementDate: true,
        contractEndDate: true,
        poeaClearanceDate: true,
        flightNumber: true,
        departureDateTime: true,
        arrivalDateTime: true,
        isLeVisaIssued: true,
        isEntryVisaIssued: true,
        isRvIssued: true,
        hasPoeaApproval: true,
        isPcecCleared: true,
        policeClearanceCertificate: true,
        createdAt: true,
        updatedAt: true,
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
        visaImmigration: {
          take: 1,
          select: {
            passportNumber: true,
            passportPlaceIssued: true,
            passportDateIssued: true,
            passportDateExpiry: true,
            entryVisaIssuedDate: true,
            entryVisaReissuedDate: true,
            landingEndorsementType: true,
            landingEndorsementIssuedDate: true,
            residenceVisaNumber: true,
            residenceVisaIssuedDate: true,
            residenceVisaExpiryDate: true,
            healthCheckAppointment: true,
            healthCheckResultStatus: true,
          },
        },
        documents: {
          where: { documentType: "PROFILE-PHOTO" },
          take: 1,
          select: { fileKey: true },
        },
      },
    });

    return {
      data: candidates,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /** Returns IDs of candidates matching LE / ENTRY_VISA / POEA entry types from the given ID set. */
  async getLeEntryVisaIdsByIds(
    candidateIds: string[],
    filters?: {
      search?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      nationality?: string;
      employmentType?: string;
      createdFrom?: Date;
      createdTo?: Date;
    },
  ): Promise<string[]> {
    if (candidateIds.length === 0) return [];
    const extra: Prisma.CandidateWhereInput = {};
    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      extra.OR = [
        { fullName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { employeeId: { contains: q, mode: "insensitive" } },
        { contactNumber: { contains: q, mode: "insensitive" } },
        { positionAppliedFor: { contains: q, mode: "insensitive" } },
        { divisionCode: { contains: q, mode: "insensitive" } },
        { nicOrPassport: { contains: q, mode: "insensitive" } },
        {
          visaImmigration: {
            some: { passportNumber: { contains: q, mode: "insensitive" } },
          },
        },
      ];
    }
    if (filters?.divisionCode) extra.divisionCode = filters.divisionCode;
    if (filters?.subdivisionCode) extra.subdivisionCode = filters.subdivisionCode;
    if (filters?.nationality) extra.nationality = filters.nationality;
    if (filters?.employmentType) extra.employmentType = filters.employmentType as EmploymentType;
    if (filters?.createdFrom || filters?.createdTo) {
      extra.createdAt = {
        ...(filters.createdFrom ? { gte: filters.createdFrom } : {}),
        ...(filters.createdTo ? { lte: filters.createdTo } : {}),
      };
    }
    const rows = await prisma.candidate.findMany({
      where: {
        id: { in: candidateIds },
        isDeleted: false,
        entryType: { in: ["LE", "ENTRY_VISA", "POEA"] },
        ...extra,
      },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => r.id);
  }

  /** Returns only the IDs from the given set that have no police clearance document (POL-CLEAR). */
  async filterIdsByNoPoliceClearanceDoc(candidateIds: string[]): Promise<string[]> {
    if (candidateIds.length === 0) return [];
    const rows = await prisma.candidate.findMany({
      where: {
        id: { in: candidateIds },
        isDeleted: false,
        NOT: {
          documents: {
            some: { documentType: "POL-CLEAR" },
          },
        },
      },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => r.id);
  }

  /** LE visa issued candidates scoped by user's division (productCodes) and subdivision (lobCodes). */
  async getCandidatesWithLeVisaIssuedByScopePaginated(
    productCodes: string[],
    lobCodes: string[],
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
    } = {},
  ) {
    const validProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const validLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    if (!validProductCodes.length) return { candidates: [], totalCount: 0, totalPages: 0, statusCounts: { pending: 0, booked: 0 } };

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim();

    const andConditions: Prisma.CandidateWhereInput[] = [
      {
        isDeleted: false,
        divisionCode: { in: validProductCodes },
      },
      // Entry-type conditions: LE visa issued + approved invitation letter, or ENTRY_VISA with stamp approved, or POEA with stamp approved
      {
        OR: [
          {
            entryType: "LE",
            isLeVisaIssued: true,
            documents: { some: { documentType: DOCUMENT_TYPES.INVITATION_LETTER, isApproved: true } },
          },
          {
            entryType: "ENTRY_VISA",
            isEntryVisaIssued: true,
            documents: { some: { documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP, isApproved: true } },
          },
          {
            entryType: "POEA",
            hasPoeaApproval: true,
            documents: { some: { documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP, isApproved: true } },
          },
        ],
      },
    ];

    if (validLobCodes.length > 0) {
      andConditions.push({
        OR: [{ subdivisionCode: { in: validLobCodes } }, { subdivisionCode: null }],
      });
    }

    if (search) {
      andConditions.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const baseWhere: Prisma.CandidateWhereInput = { AND: andConditions };

    const statusCondition: Prisma.CandidateWhereInput | null =
      params.statusFilter === "pending"
        ? {
          AND: [
            { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] },
            { OR: [{ hcuSlotNotAvailable: false }, { hcuSlotNotAvailable: null }] },
          ],
        }
        : params.statusFilter === "booked"
          ? { hcuAppointmentConfirm: true }
          : params.statusFilter === "slot-not-available"
            ? { hcuSlotNotAvailable: true }
            : null;

    const where: Prisma.CandidateWhereInput = statusCondition
      ? { AND: [baseWhere, statusCondition] }
      : baseWhere;

    const select = {
      id: true,
      employeeId: true,
      employeeNo: true,
      fullName: true,
      email: true,
      divisionCode: true,
      subdivisionCode: true,
      hcuAppointmentConfirm: true,
      hcuSlotNotAvailable: true,
      isHcuCleared: true,
      isPassportHandOvered: true,
      commencementDate: true,
      flightApprovalStatus: true,
      flightRejectionReason: true,
      arrivalStatus: true,
      hrbpConfirmed: true,
      hrbpRejectionReason: true,
      arrivalDateTime: true,
      flightNumber: true,
      departureDateTime: true,
      departureLocation: true,
      arrivalLocation: true,
      designation: { select: { title: true } },
      visaImmigration: {
        where: {
          OR: [
            { relationWithCandidate: "SELF" as const },
            { relationWithCandidate: null },
          ],
        },
        select: {
          id: true,
          relationWithCandidate: true,
          passportFullName: true,
          passportNumber: true,
          passportNationality: true,
          landingEndorsementIssuedDate: true,
          landingEndorsementReissuedDate: true,
          flightApprovalStatus: true,
          flightRejectionReason: true,
          arrivalStatus: true,
          healthCheckAppointment: true,
          healthCheckAppointmentTime: true,
          hcuBookedAppointmentTime: true,
          healthCheckResultStatus: true,
          arrivalDateToSriLanka: true,
          isHcuCleared: true,
          hcuAppointmentConfirm: true,
        },
      },
      documents: {
        where: { documentType: DOCUMENT_TYPES.AIR_TICKET },
        select: { documentType: true, fileKey: true },
        orderBy: { uploadedAt: "desc" as const },
        take: 1,
      },
    };

    const [orderedIds, totalCount, pendingCount, bookedCount, slotNotAvailableCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        select: {
          id: true,
          documents: {
            where: { documentType: DOCUMENT_TYPES.INVITATION_LETTER },
            select: { uploadedAt: true },
            orderBy: { uploadedAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.candidate.count({ where }),
      prisma.candidate.count({
        where: {
          AND: [
            baseWhere,
            { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] },
            { OR: [{ hcuSlotNotAvailable: false }, { hcuSlotNotAvailable: null }] },
          ],
        },
      }),
      prisma.candidate.count({
        where: { AND: [baseWhere, { hcuAppointmentConfirm: true }] },
      }),
      prisma.candidate.count({
        where: { AND: [baseWhere, { hcuSlotNotAvailable: true }] },
      }),
    ]);

    const pageIds = orderedIds
      .map((c) => ({ id: c.id, issuedAt: c.documents[0]?.uploadedAt ?? null }))
      .sort((a, b) => (b.issuedAt?.getTime() ?? 0) - (a.issuedAt?.getTime() ?? 0))
      .slice(skip, skip + limit)
      .map((c) => c.id);

    const candidateRecords = pageIds.length
      ? await prisma.candidate.findMany({ where: { id: { in: pageIds } }, select })
      : [];
    const candidatesById = new Map(candidateRecords.map((c) => [c.id, c]));
    const candidates = pageIds.map((id) => candidatesById.get(id)!).filter(Boolean);

    return {
      candidates,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
      statusCounts: { pending: pendingCount, booked: bookedCount, slotNotAvailable: slotNotAvailableCount },
    };
  }

  async getEmployeesWithLeVisaIssuedByScopePaginated(
    productCodes: string[],
    lobCodes: string[],
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
    } = {},
  ) {
    const validProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const validLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    if (!validProductCodes.length) return { employees: [], totalCount: 0, totalPages: 0, statusCounts: { pending: 0, booked: 0, slotNotAvailable: 0 } };

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim();

    const andConditions: Prisma.EmployeeWhereInput[] = [
      { isDeleted: false, isLeVisaIssued: true, divisionCode: { in: validProductCodes } },
    ];

    if (validLobCodes.length > 0) {
      andConditions.push({
        OR: [{ subdivisionCode: { in: validLobCodes } }, { subdivisionCode: null }],
      });
    }

    if (search) {
      andConditions.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeNo: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const baseWhere: Prisma.EmployeeWhereInput = { AND: andConditions };

    const statusCondition: Prisma.EmployeeWhereInput | null =
      params.statusFilter === "pending"
        ? {
          AND: [
            { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] },
            { OR: [{ hcuSlotNotAvailable: false }, { hcuSlotNotAvailable: null }] },
          ],
        }
        : params.statusFilter === "booked"
          ? { hcuAppointmentConfirm: true }
          : params.statusFilter === "slot-not-available"
            ? { hcuSlotNotAvailable: true }
            : null;

    const where: Prisma.EmployeeWhereInput = statusCondition
      ? { AND: [baseWhere, statusCondition] }
      : baseWhere;

    const select = {
      id: true,
      employeeNo: true,
      fullName: true,
      email: true,
      divisionCode: true,
      subdivisionCode: true,
      hcuAppointmentConfirm: true,
      hcuSlotNotAvailable: true,
      commencementDate: true,
      flightApprovalStatus: true,
      flightRejectionReason: true,
      arrivalStatus: true,
      hrbpConfirmed: true,
      hrbpRejectionReason: true,
      arrivalDateTime: true,
      flightNumber: true,
      departureDateTime: true,
      departureLocation: true,
      arrivalLocation: true,
      visaImmigration: {
        take: 1,
        select: {
          id: true,
          landingEndorsementIssuedDate: true,
          landingEndorsementReissuedDate: true,
          flightApprovalStatus: true,
          flightRejectionReason: true,
          arrivalStatus: true,
          healthCheckAppointment: true,
          healthCheckAppointmentTime: true,
          hcuBookedAppointmentTime: true,
          hcuAppointmentConfirm: true,
          hcuSlotNotAvailable: true,
        },
      },
    };

    const [orderedIds, totalCount, pendingCount, bookedCount, slotNotAvailableCount] = await Promise.all([
      prisma.employee.findMany({
        where,
        select: {
          id: true,
          documents: {
            where: { documentType: DOCUMENT_TYPES.INVITATION_LETTER, visaImmigrationId: null },
            select: { uploadedAt: true },
            orderBy: { uploadedAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.employee.count({ where }),
      prisma.employee.count({
        where: {
          AND: [
            baseWhere,
            { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] },
            { OR: [{ hcuSlotNotAvailable: false }, { hcuSlotNotAvailable: null }] },
          ],
        },
      }),
      prisma.employee.count({ where: { AND: [baseWhere, { hcuAppointmentConfirm: true }] } }),
      prisma.employee.count({ where: { AND: [baseWhere, { hcuSlotNotAvailable: true }] } }),
    ]);

    const pageIds = orderedIds
      .map((e) => ({ id: e.id, issuedAt: e.documents[0]?.uploadedAt ?? null }))
      .sort((a, b) => (b.issuedAt?.getTime() ?? 0) - (a.issuedAt?.getTime() ?? 0))
      .slice(skip, skip + limit)
      .map((e) => e.id);

    const employeeRecords = pageIds.length
      ? await prisma.employee.findMany({ where: { id: { in: pageIds } }, select })
      : [];
    const employeesById = new Map(employeeRecords.map((e) => [e.id, e]));
    const employees = pageIds.map((id) => employeesById.get(id)!).filter(Boolean);

    return {
      employees,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
      statusCounts: { pending: pendingCount, booked: bookedCount, slotNotAvailable: slotNotAvailableCount },
    };
  }

  async getDependantsWithLeVisaIssuedByScopePaginated(
    productCodes: string[],
    lobCodes: string[],
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
    } = {},
  ) {
    const validProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const validLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    if (!validProductCodes.length) return { dependants: [], totalCount: 0, totalPages: 0, statusCounts: { pending: 0, booked: 0, slotNotAvailable: 0 } };

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim();

    const employeeWhere: Prisma.EmployeeWhereInput = {
      isDeleted: false,
      isLeVisaIssued: true,
      divisionCode: { in: validProductCodes },
      ...(validLobCodes.length > 0
        ? { OR: [{ subdivisionCode: { in: validLobCodes } }, { subdivisionCode: null }] }
        : {}),
    };

    const andConditions: Prisma.EmployeeVisaImmigrationWhereInput[] = [
      { relationWithCandidate: { not: "SELF" }, employee: employeeWhere },
    ];

    if (search) {
      andConditions.push({
        OR: [
          { passportFullName: { contains: search, mode: "insensitive" } },
          { passportNumber: { contains: search, mode: "insensitive" } },
          { employee: { fullName: { contains: search, mode: "insensitive" } } },
          { employee: { employeeNo: { contains: search, mode: "insensitive" } } },
        ],
      });
    }

    const baseWhere: Prisma.EmployeeVisaImmigrationWhereInput = { AND: andConditions };

    const statusCondition: Prisma.EmployeeVisaImmigrationWhereInput | null =
      params.statusFilter === "pending"
        ? {
          AND: [
            { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] },
            { OR: [{ hcuSlotNotAvailable: false }, { hcuSlotNotAvailable: null }] },
          ],
        }
        : params.statusFilter === "booked"
          ? { hcuAppointmentConfirm: true }
          : params.statusFilter === "slot-not-available"
            ? { hcuSlotNotAvailable: true }
            : null;

    const where: Prisma.EmployeeVisaImmigrationWhereInput = statusCondition
      ? { AND: [baseWhere, statusCondition] }
      : baseWhere;

    const select = {
      id: true,
      passportFullName: true,
      passportNumber: true,
      relationWithCandidate: true,
      hcuAppointmentConfirm: true,
      hcuSlotNotAvailable: true,
      arrivalDateTime: true,
      flightNumber: true,
      departureDateTime: true,
      departureLocation: true,
      arrivalLocation: true,
      healthCheckAppointment: true,
      healthCheckAppointmentTime: true,
      hcuBookedAppointmentTime: true,
      employee: {
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
        },
      },
    };

    const [orderedIds, totalCount, pendingCount, bookedCount, slotNotAvailableCount] = await Promise.all([
      prisma.employeeVisaImmigration.findMany({
        where,
        select: {
          id: true,
          documents: {
            where: { documentType: DOCUMENT_TYPES.DEPENDENT_INVITATION_LETTER },
            select: { uploadedAt: true },
            orderBy: { uploadedAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.employeeVisaImmigration.count({ where }),
      prisma.employeeVisaImmigration.count({
        where: {
          AND: [
            baseWhere,
            { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] },
            { OR: [{ hcuSlotNotAvailable: false }, { hcuSlotNotAvailable: null }] },
          ],
        },
      }),
      prisma.employeeVisaImmigration.count({ where: { AND: [baseWhere, { hcuAppointmentConfirm: true }] } }),
      prisma.employeeVisaImmigration.count({ where: { AND: [baseWhere, { hcuSlotNotAvailable: true }] } }),
    ]);

    const pageIds = orderedIds
      .map((d) => ({ id: d.id, issuedAt: d.documents[0]?.uploadedAt ?? null }))
      .sort((a, b) => (b.issuedAt?.getTime() ?? 0) - (a.issuedAt?.getTime() ?? 0))
      .slice(skip, skip + limit)
      .map((d) => d.id);

    const dependantRecords = pageIds.length
      ? await prisma.employeeVisaImmigration.findMany({ where: { id: { in: pageIds } }, select })
      : [];
    const dependantsById = new Map(dependantRecords.map((d) => [d.id, d]));
    const dependants = pageIds.map((id) => dependantsById.get(id)!).filter(Boolean);

    return {
      dependants,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
      statusCounts: { pending: pendingCount, booked: bookedCount, slotNotAvailable: slotNotAvailableCount },
    };
  }

  async getCandidatesWithLeVisaIssuedByScope(
    productCodes: string[],
    lobCodes: string[],
  ) {
    const validProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const validLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    if (!validProductCodes.length) return [];
    const where =
      validLobCodes.length > 0
        ? {
          isLeVisaIssued: true,
          divisionCode: { in: validProductCodes },
          OR: [
            { subdivisionCode: { in: validLobCodes } },
            { subdivisionCode: null },
          ],
        }
        : {
          isLeVisaIssued: true,
          divisionCode: { in: validProductCodes },
        };
    return prisma.candidate.findMany({
      where: { ...where, isDeleted: false },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        isLeVisaIssued: true,
        isEntryVisaIssued: true,
        isHcuCleared: true,
        isPcecCleared: true,
        hcuAppointmentConfirm: true,
        arrivalDateTime: true,
        departureDateTime: true,
        flightNumber: true,
        arrivalLocation: true,
        departureLocation: true,
        visaImmigration: {
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
            passportNumber: true,
            passportNationality: true,
            dateOfBirth: true,
            gender: true,
            healthCheckAppointment: true,
            healthCheckAppointmentTime: true,
            healthCheckResultStatus: true,
            arrivalDateToSriLanka: true,
            documents: {
              select: { documentType: true },
            },
          },
        },
        documents: {
          select: { documentType: true, fileKey: true },
        },
      },
    });
  }

  /** Candidates where LE visa has been issued. Includes arrival + health data for Div ER to assign. */
  async getEmailsByDivisionCode(divisionCode: string): Promise<string[]> {
    const candidates = await prisma.candidate.findMany({
      where: { divisionCode, isDeleted: false },
      select: { email: true },
    });
    return candidates.map((c) => c.email);
  }

  async getCandidatesWithLeVisaIssued(
    divisionCode?: string,
    subdivisionCode?: string,
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isLeVisaIssued: true,
        ...(divisionCode && { divisionCode }),
        ...(subdivisionCode && { subdivisionCode }),
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        isLeVisaIssued: true,
        isEntryVisaIssued: true,
        isHcuCleared: true,
        isPcecCleared: true,
        hcuAppointmentConfirm: true,
        arrivalDateTime: true,
        departureDateTime: true,
        flightNumber: true,
        arrivalLocation: true,
        departureLocation: true,
        visaImmigration: {
          select: {
            id: true,
            healthCheckAppointment: true,
            healthCheckAppointmentTime: true,
            healthCheckResultStatus: true,
            arrivalDateToSriLanka: true,
          },
        },
      },
    });
  }

  /** Candidates where LE visa issued but HCU not yet cleared – for division to track pending HCU. */
  async getLeVisaIssuedHcuPendingCandidates(
    divisionCode?: string,
    subdivisionCode?: string,
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isLeVisaIssued: true,
        isHcuCleared: false,
        ...(divisionCode && { divisionCode }),
        ...(subdivisionCode && { subdivisionCode }),
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        isLeVisaIssued: true,
        isHcuCleared: true,
        hcuAppointmentConfirm: true,
        arrivalDateTime: true,
        departureDateTime: true,
        flightNumber: true,
        arrivalLocation: true,
        departureLocation: true,
        visaImmigration: {
          select: {
            id: true,
            healthCheckAppointment: true,
            healthCheckAppointmentTime: true,
            healthCheckResultStatus: true,
            arrivalDateToSriLanka: true,
          },
        },
      },
    });
  }

  /** Candidates marked "joined" by Division ER – used for onboarding reviewer list/summary (candidate-first). */
  async getCandidatesWithdivisionErMarkJoined() {
    return prisma.candidate.findMany({
      where: { isDeleted: false, divisionErMarkJoined: true },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
      },
    });
  }

  /** Get candidate IDs for division scope (dashboard summary). When lobCodes is empty, filters by divisionCode only. */
  async getCandidateIdsByDivisionScope(
    productCodes: string[],
    lobCodes: string[],
  ): Promise<string[]> {
    const where =
      lobCodes.length > 0
        ? {
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
        }
        : { divisionCode: { in: productCodes } };

    const rows = await prisma.candidate.findMany({
      where: { ...where, isDeleted: false },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async getAllCandidatesByDivisionAndSubDevonsCode(
    divisionCode: string[],
    subDivisionCode?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCode },
        subdivisionCode: { in: subDivisionCode },
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        nicOrPassport: true,
        commencementDate: true,
        contractEndDate: true,
        createdAt: true,
        updatedAt: true,
        divisionErMarkJoined: true,
        joiningDate: true,
        onBoardingReviewerConfirmed: true,
        activeCarder: true,
        documents: {
          where: { documentType: "PROFILE-PHOTO" },
          take: 1,
          select: { fileKey: true },
        },
      },
    });
  }

  // ─── REPOSITORY: Candidate Repository ──────────────────────────────────────

  async getPaginatedByDivisionScope(params: {
    productCodes: string[];
    lobCodes: string[];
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
    preResolvedCandidateIds?: string[];
    createdFrom?: Date;
    createdTo?: Date;
    page: number;
    limit: number;
  }): Promise<{ items: any[]; total: number }> {
    const {
      productCodes,
      lobCodes,
      search,
      isExpat,
      workflowStatus,
      approvedByRole,
      returnedByRole,
      contractStatus,
      activeCarder,
      pendingAtStep,
      divisionCode,
      subDivisionCode,
      employmentType,
      preResolvedCandidateIds,
      createdFrom,
      createdTo,
      page,
      limit,
    } = params;

    // Build where clause using the shared helper
    const where = await this.buildCandidateWhereClause({
      productCodes,
      lobCodes,
      search,
      isExpat,
      workflowStatus,
      approvedByRole,
      returnedByRole,
      contractStatus,
      activeCarder,
      pendingAtStep,
      divisionCode,
      subDivisionCode,
      employmentType,
      preResolvedCandidateIds,
      createdFrom,
      createdTo,
    });

    const [items, total] = await Promise.all([
      prisma.candidate.findMany({
        where,
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          hrNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: { select: { id: true, title: true } },
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          nationality: true,
          isExpat: true,
          nicOrPassport: true,
          commencementDate: true,
          contractEndDate: true,
          workLocation: true,
          createdAt: true,
          updatedAt: true,
          divisionErMarkJoined: true,
          onBoardingReviewerConfirmed: true,
          activeCarder: true,
          documents: {
            where: { documentType: "PROFILE-PHOTO" },
            take: 1,
            select: { fileKey: true },
          },
        },
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.candidate.count({ where }),
    ]);

    return { items, total };
  }

  /**
   * 🔥 SHARED HELPER: Build the where clause for candidate queries
   * Used by both paginated queries and filter options
   */
  private async buildCandidateWhereClause(params: {
    productCodes: string[];
    lobCodes: string[];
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
    preResolvedCandidateIds?: string[];
    createdFrom?: Date;
    createdTo?: Date;
  }): Promise<Prisma.CandidateWhereInput> {
    const {
      productCodes,
      lobCodes,
      search,
      isExpat,
      workflowStatus,
      approvedByRole,
      returnedByRole,
      contractStatus,
      activeCarder,
      pendingAtStep,
      divisionCode,
      subDivisionCode,
      employmentType,
      preResolvedCandidateIds,
      createdFrom,
      createdTo,
    } = params;

    const andConditions: Prisma.CandidateWhereInput[] = [];

    // Division scope
    if (lobCodes.length > 0) {
      andConditions.push({
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
      });
    } else {
      andConditions.push({ divisionCode: { in: productCodes } });
    }

    // Full-text search across key fields
    if (search?.trim()) {
      andConditions.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { contactNumber: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { employeeNo: { contains: search, mode: "insensitive" } },
          { positionAppliedFor: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    // Local / expat filter
    if (isExpat !== undefined) {
      andConditions.push({ isExpat });
    }

    // Workflow status (resolved from OnboardingForm IDs above)
    let workflowIds: string[] | undefined;
    if (pendingAtStep !== undefined) {
      const forms = await prisma.onboardingForm.findMany({
        where: { currentStepOrder: pendingAtStep, status: OnboardingStatus.IN_PROGRESS },
        select: { id: true },
      });
      workflowIds = forms.map((f) => f.id);
    } else if (approvedByRole) {
      const txs = await prisma.approvalTransaction.findMany({
        where: { role: approvedByRole, action: ApprovalAction.APPROVED },
        select: { formId: true },
        distinct: ["formId"],
      });
      workflowIds = txs.map((t) => t.formId);
    } else if (returnedByRole) {
      const txs = await prisma.approvalTransaction.findMany({
        where: { role: returnedByRole, action: ApprovalAction.RETURNED },
        select: { formId: true },
        distinct: ["formId"],
      });
      workflowIds = txs.map((t) => t.formId);
    } else if (workflowStatus) {
      const validStatuses = Object.values(OnboardingStatus) as string[];
      if (validStatuses.includes(workflowStatus)) {
        const forms = await prisma.onboardingForm.findMany({
          where: { status: workflowStatus as OnboardingStatus },
          select: { id: true },
        });
        workflowIds = forms.map((f) => f.id);
      } else {
        workflowIds = [];
      }
    }

    if (workflowIds !== undefined) {
      andConditions.push({ id: { in: workflowIds } });
    }

    // Pre-resolved candidate IDs (e.g. CORRECTION_REQUESTED computed by service layer)
    if (preResolvedCandidateIds !== undefined) {
      andConditions.push({ id: { in: preResolvedCandidateIds } });
    }

    // Active carder filter
    if (activeCarder === true) {
      andConditions.push({ activeCarder: true });
    }

    // Active / inactive based on contractEndDate
    if (contractStatus === "active") {
      andConditions.push({ contractEndDate: { gte: new Date() } });
    } else if (contractStatus === "inactive") {
      andConditions.push({ contractEndDate: { lt: new Date() } });
    }

    // Specific division code within scope
    if (divisionCode) {
      andConditions.push({ divisionCode });
    }

    // Specific subdivision code within scope
    if (subDivisionCode) {
      andConditions.push({ subdivisionCode: subDivisionCode });
    }

    // Employment type filter
    if (employmentType) {
      andConditions.push({ employmentType: employmentType as EmploymentType });
    }

    // Day / month filter — scoped to the Division Head's APPROVED transaction date
    if (createdFrom || createdTo) {
      const divisionHeadApprovals = await prisma.approvalTransaction.findMany({
        where: {
          role: Role.DIVISION_HEAD,
          action: ApprovalAction.APPROVED,
          actedAt: {
            ...(createdFrom ? { gte: createdFrom } : {}),
            ...(createdTo ? { lte: createdTo } : {}),
          },
        },
        select: { formId: true },
        distinct: ["formId"],
      });
      andConditions.push({ id: { in: divisionHeadApprovals.map((t) => t.formId) } });
    }

    return {
      isDeleted: false,
      AND: andConditions,
    };
  }

  /**
   * 🔥 NEW: Get filter options (divisions and subdivisions) independent of pagination
   * Reuses the shared where clause builder
   */
  async getFilterOptions(params: {
    productCodes: string[];
    lobCodes: string[];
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
    preResolvedCandidateIds?: string[];
    createdFrom?: Date;
    createdTo?: Date;
  }): Promise<{
    divisions: Array<{ code: string; name: string | null }>;
    subdivisionOptions: Array<{ code: string; name: string | null; divisionCode: string }>;
  }> {
    const {
      productCodes,
      lobCodes,
      search,
      isExpat,
      workflowStatus,
      approvedByRole,
      returnedByRole,
      contractStatus,
      activeCarder,
      pendingAtStep,
      divisionCode,
      subDivisionCode,
      employmentType,
      preResolvedCandidateIds,
      createdFrom,
      createdTo,
    } = params;

    // 🔥 Reuse the shared where clause builder
    const where = await this.buildCandidateWhereClause({
      productCodes,
      lobCodes,
      search,
      isExpat,
      workflowStatus,
      approvedByRole,
      returnedByRole,
      contractStatus,
      activeCarder,
      pendingAtStep,
      divisionCode,
      subDivisionCode,
      employmentType,
      preResolvedCandidateIds,
      createdFrom,
      createdTo,
    });

    // 🔥 Fetch ALL candidates (without pagination) to get filter options
    const allCandidates = await prisma.candidate.findMany({
      where,
      select: {
        divisionCode: true,
        subdivisionCode: true,
      },
      distinct: ["divisionCode", "subdivisionCode"],
    });

    // Get unique division and subdivision codes
    const divisionCodes = [...new Set(
      allCandidates
        .map(c => c.divisionCode)
        .filter((code): code is string => Boolean(code))
    )];

    const subdivisionCodes = [...new Set(
      allCandidates
        .map(c => c.subdivisionCode)
        .filter((code): code is string => Boolean(code))
    )];

    // 🔥 Use the existing helper to get names
    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      divisionCodes,
      subdivisionCodes,
    );

    // Build division options
    const divisions = divisionCodes
      .map((code) => ({
        code,
        name: divisionMap[code] ?? null,
      }))
      .sort((a, b) => a.code.localeCompare(b.code));

    // Build subdivision options with division association
    // Deduplicate by code (assuming globally unique subdivision codes)
    const subdivisionOptions = Array.from(
      new Map(
        allCandidates
          .filter((c): c is typeof c & { subdivisionCode: string } =>
            Boolean(c.subdivisionCode) && Boolean(c.divisionCode)
          )
          .map((c) => [
            c.subdivisionCode!, // Use code as key for deduplication
            {
              code: c.subdivisionCode!,
              name: subdivisionMap[c.subdivisionCode!] ?? null,
              divisionCode: c.divisionCode!,
            },
          ])
      ).values()
    ).sort((a, b) => a.code.localeCompare(b.code));

    return { divisions, subdivisionOptions };
  }



  /** Returns aggregate metadata for the division scope: total, expat count, unique division codes, unique employment types. */
  async getCandidateScopeMetadata(productCodes: string[], lobCodes: string[]) {
    const validProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const validLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    if (!validProductCodes.length) {
      return { total: 0, expatCount: 0, availableDivisions: [], availableEmploymentTypes: [] };
    }

    const scopeWhere: Prisma.CandidateWhereInput = {
      isDeleted: false,
      divisionCode: { in: validProductCodes },
      ...(validLobCodes.length > 0 && { subdivisionCode: { in: validLobCodes } }),
    };

    const [total, expatCount, divisionRows, employmentTypeRows] = await Promise.all([
      prisma.candidate.count({ where: scopeWhere }),
      prisma.candidate.count({ where: { ...scopeWhere, isExpat: true } }),
      prisma.candidate.findMany({
        where: scopeWhere,
        select: { divisionCode: true },
        distinct: ["divisionCode"],
        orderBy: { divisionCode: "asc" },
      }),
      prisma.candidate.findMany({
        where: scopeWhere,
        select: { employmentType: true },
        distinct: ["employmentType"],
        orderBy: { employmentType: "asc" },
      }),
    ]);

    return {
      total,
      expatCount,
      availableDivisions: divisionRows.map((r) => r.divisionCode).filter(Boolean) as string[],
      availableEmploymentTypes: employmentTypeRows.map((r) => r.employmentType).filter(Boolean) as string[],
    };
  }

  /** Paginated query scoped to a pre-resolved set of form/candidate IDs with optional search and filters.
   *  Used by Onboarding Reviewer / Approver paginated list endpoints. */
  async getPaginatedByFormIds(params: {
    formIds: string[];
    search?: string;
    divisionCode?: string;
    subdivisionCode?: string;
    employmentType?: string;
    createdFrom?: Date;
    createdTo?: Date;
    page: number;
    limit: number;
  }): Promise<{ items: any[]; total: number }> {
    const { formIds, search, divisionCode, subdivisionCode, employmentType, createdFrom, createdTo, page, limit } = params;

    if (formIds.length === 0) return { items: [], total: 0 };

    const andConditions: Prisma.CandidateWhereInput[] = [
      { id: { in: formIds } },
    ];

    if (search?.trim()) {
      andConditions.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { contactNumber: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { employeeNo: { contains: search, mode: "insensitive" } },
          { positionAppliedFor: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    if (divisionCode) andConditions.push({ divisionCode });
    if (subdivisionCode) {
      andConditions.push({ subdivisionCode });
    }
    if (employmentType) andConditions.push({ employmentType: employmentType as EmploymentType });
    if (createdFrom || createdTo) {
      andConditions.push({
        createdAt: {
          ...(createdFrom ? { gte: createdFrom } : {}),
          ...(createdTo ? { lte: createdTo } : {}),
        },
      });
    }

    const where: Prisma.CandidateWhereInput = { isDeleted: false, AND: andConditions };

    const [items, total] = await Promise.all([
      prisma.candidate.findMany({
        where,
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          hrNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: { select: { id: true, title: true } },
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          isExpat: true,
          nicOrPassport: true,
          commencementDate: true,
          contractEndDate: true,
          workLocation: true,
          createdAt: true,
          updatedAt: true,
          divisionErMarkJoined: true,
          onBoardingReviewerConfirmed: true,
          documents: {
            where: { documentType: "PROFILE-PHOTO" },
            take: 1,
            select: { fileKey: true },
          },
        },
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.candidate.count({ where }),
    ]);

    return { items, total };
  }

  /** Paginated query for Visa Approver — scoped to resolved form IDs with search, entryType filter, sort, and pagination. */
  /**
 * Paginated query for Visa Approver — scoped to resolved form IDs with search, entryType filter, sort, and pagination.
 * Supports both normal database sorting and workflow-based ordering (e.g., receivedAt).
 */
  async getPaginatedVisaApproverCandidates(params: {
    formIds: string[];
    search?: string;
    entryType?: string;
    divisionCode?: string;
    subdivisionCode?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
    page: number;
    limit: number;
    workflowOrdered?: boolean;
  }): Promise<{ items: any[]; total: number }> {
    const {
      formIds,
      search,
      entryType,
      divisionCode,
      subdivisionCode,
      sortBy,
      sortOrder = "desc",
      page,
      limit,
      workflowOrdered = false
    } = params;

    if (formIds.length === 0) return { items: [], total: 0 };

    const entryTypes =
      entryType && entryType !== "all"
        ? ([entryType] as EntryType[])
        : (["LE", "ENTRY_VISA", "POEA"] as EntryType[]);

    const andConditions: Prisma.CandidateWhereInput[] = [
      { id: { in: formIds } },
      { entryType: { in: entryTypes } },
    ];

    if (divisionCode) {
      andConditions.push({ divisionCode });
    }

    if (subdivisionCode) {
      andConditions.push({ subdivisionCode });
    }

    if (search?.trim()) {
      const q = search.trim();
      andConditions.push({
        OR: [
          { fullName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { employeeId: { contains: q, mode: "insensitive" } },
          { nicOrPassport: { contains: q, mode: "insensitive" } },
          { contactNumber: { contains: q, mode: "insensitive" } },
          { positionAppliedFor: { contains: q, mode: "insensitive" } },
          { nationality: { contains: q, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.CandidateWhereInput = { isDeleted: false, AND: andConditions };

    // Type-safe select with Prisma validator
    const select = {
      id: true,
      employeeId: true,
      employeeNo: true,
      fullName: true,
      nameWithInitials: true,
      email: true,
      contactNumber: true,
      positionAppliedFor: true,
      divisionCode: true,
      subdivisionCode: true,
      employmentType: true,
      nationality: true,
      isExpat: true,
      entryType: true,
      commencementDate: true,
      createdAt: true,
      updatedAt: true,
      divisionErMarkJoined: true,
      onBoardingReviewerConfirmed: true,
      documents: {
        where: { documentType: "PROFILE-PHOTO" },
        take: 1,
        select: { fileKey: true },
      },
    };
    // NORMAL SORTING: Use database pagination and ordering
    if (!workflowOrdered) {
      const allowedSortFields: Record<
        string,
        Prisma.CandidateOrderByWithRelationInput
      > = {
        fullName: { fullName: sortOrder },
        nationality: { nationality: sortOrder },
        entryType: { entryType: sortOrder },
        positionAppliedFor: { positionAppliedFor: sortOrder },
        updatedAt: { updatedAt: sortOrder },
        createdAt: { createdAt: sortOrder },
      };

      // Explicitly typed orderBy with fallback
      const orderBy: Prisma.CandidateOrderByWithRelationInput =
        allowedSortFields[sortBy ?? "updatedAt"] ?? {
          updatedAt: sortOrder,
        };

      const [items, total] = await Promise.all([
        prisma.candidate.findMany({
          where,
          select,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.candidate.count({
          where,
        }),
      ]);

      return { items, total };
    }

    // WORKFLOW SORTING: Fetch all candidates and paginate in memory
    // (used for workflow-based sorting like receivedAt)
    const candidates = await prisma.candidate.findMany({
      where,
      select,
    });

    // Build map for O(1) lookups
    const candidateMap = new Map(
      candidates.map((candidate) => [candidate.id, candidate]),
    );

    // Order candidates according to formIds (which already has the correct workflow order)
    // and filter out any that might have been removed by the WHERE clause
    const orderedCandidates = formIds
      .map((id) => candidateMap.get(id))
      .filter(
        (candidate): candidate is (typeof candidates)[number] =>
          candidate !== undefined,
      );

    // In-memory pagination
    const start = (page - 1) * limit;
    const items = orderedCandidates.slice(start, start + limit);

    return {
      items,
      total: orderedCandidates.length,
    };
  }

  /** Distinct division codes + employment types for a set of form/candidate IDs — used for Reviewer filter dropdowns. */
  async getMetadataByFormIds(formIds: string[]): Promise<{
    availableDivisions: string[];
    availableEmploymentTypes: string[];
    total: number;
  }> {
    if (formIds.length === 0) return { availableDivisions: [], availableEmploymentTypes: [], total: 0 };

    const where: Prisma.CandidateWhereInput = { isDeleted: false, id: { in: formIds } };

    const [total, divisionRows, employmentTypeRows] = await Promise.all([
      prisma.candidate.count({ where }),
      prisma.candidate.findMany({ where, select: { divisionCode: true }, distinct: ["divisionCode"], orderBy: { divisionCode: "asc" } }),
      prisma.candidate.findMany({ where, select: { employmentType: true }, distinct: ["employmentType"], orderBy: { employmentType: "asc" } }),
    ]);

    return {
      total,
      availableDivisions: divisionRows.map((r) => r.divisionCode).filter(Boolean) as string[],
      availableEmploymentTypes: employmentTypeRows.map((r) => r.employmentType).filter(Boolean) as string[],
    };
  }

  /** Count candidates with activeCarder=true within division scope. */
  async countActiveCarderByDivisionScope(
    productCodes: string[],
    lobCodes: string[],
  ): Promise<number> {
    const where =
      lobCodes.length > 0
        ? {
          divisionCode: { in: productCodes },
          subdivisionCode: { in: lobCodes },
          activeCarder: true,
        }
        : {
          divisionCode: { in: productCodes },
          activeCarder: true,
        };

    return prisma.candidate.count({ where: { ...where, isDeleted: false } });
  }

  async getCandidateIdsWithApprovedPoliceClearance(candidateIds: string[]): Promise<string[]> {
    if (candidateIds.length === 0) return [];

    // Step 1: candidates whose own police clearance is approved
    const ownDocs = await prisma.candidateDocument.findMany({
      where: {
        candidateId: { in: candidateIds },
        documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
        visaImmigrationId: null,
        isApproved: true,
      },
      select: { candidateId: true },
      distinct: ["candidateId"],
    });

    const candidatesWithOwnClearance = ownDocs
      .map((d) => d.candidateId)
      .filter((id): id is string => id !== null);

    if (candidatesWithOwnClearance.length === 0) return [];

    // Step 2: fetch all dependents (non-SELF visa immigration records) for these candidates
    const dependents = await prisma.candidateVisaImmigration.findMany({
      where: {
        candidateId: { in: candidatesWithOwnClearance },
        relationWithCandidate: { not: "SELF" },
      },
      select: { id: true, candidateId: true },
    });

    if (dependents.length === 0) return candidatesWithOwnClearance;

    // Step 3: find which dependent visa records have an approved police clearance
    const dependentVisaIds = dependents.map((d) => d.id);
    const approvedDependentDocs = await prisma.candidateDocument.findMany({
      where: {
        documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
        visaImmigrationId: { in: dependentVisaIds },
        isApproved: true,
      },
      select: { visaImmigrationId: true },
      distinct: ["visaImmigrationId"],
    });

    const approvedDependentVisaIds = new Set(
      approvedDependentDocs
        .map((d) => d.visaImmigrationId)
        .filter((id): id is string => id !== null),
    );

    // Step 4: group dependent visa record ids by candidateId
    const depsByCandidateId = dependents.reduce<Record<string, string[]>>(
      (acc, dep) => {
        if (dep.candidateId) {
          (acc[dep.candidateId] ??= []).push(dep.id);
        }
        return acc;
      },
      {},
    );

    // Keep only candidates where every dependent also has an approved clearance
    return candidatesWithOwnClearance.filter((candidateId) => {
      const deps = depsByCandidateId[candidateId];
      if (!deps || deps.length === 0) return true;
      return deps.every((depId) => approvedDependentVisaIds.has(depId));
    });
  }

  async hasOfferLetter(candidateId: string): Promise<boolean> {
    const doc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
        visaImmigrationId: null,
        isApproved: true,
      },
    });
    return !!doc;
  }

  /**
   * For rejoin candidates: checks whether an offer letter exists for the CURRENT cycle.
   * Uses the most recent EmployeeRejoin.rejoinDate as the cycle boundary —
   * any offer letter uploaded after that date belongs to the new cycle.
   * Falls back to hasOfferLetter for non-rejoin candidates.
   */
  async hasOfferLetterForCurrentCycle(candidateId: string): Promise<boolean> {
    const rejoin = await prisma.employeeRejoin.findFirst({
      where: { employeeId: candidateId },
      orderBy: { rejoinDate: "desc" },
      select: { rejoinDate: true },
    });

    if (!rejoin) {
      // Not a rejoin — use normal check
      return this.hasOfferLetter(candidateId);
    }

    const doc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
        visaImmigrationId: null,
        uploadedAt: { gt: rejoin.rejoinDate },
      },
    });
    return !!doc;
  }

  /** Check if PC offer letter has been signed and sent (PDF exists).
   *  Always returns the MOST RECENT document — for rejoin candidates with multiple
   *  offer letters (one per cycle), this ensures we act on the current cycle's letter. */
  async hasSignedOfferLetter(candidateId: string) {
    const doc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
        visaImmigrationId: null,
      },
      orderBy: { uploadedAt: "desc" },
    });

    // console.log("document ::::::: ", doc);
    return doc;
  }

  /** Check if offer letter has been generated (for Senior Manager HR approval validation). */
  async hasOfferLetterGenerated(
    candidateId: string,
    isExpat: boolean,
  ): Promise<boolean> {
    const documentType = isExpat
      ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
      : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;
    const doc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType,
        visaImmigrationId: null,
      },
    });
    return !!doc;
  }

  /** Check if the offer letter has already been signed and approved by its designated signatory. */
  async hasApprovedOfferLetter(
    candidateId: string,
    isExpat: boolean,
  ): Promise<boolean> {
    const documentType = isExpat
      ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
      : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;
    const doc = await prisma.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType,
        visaImmigrationId: null,
        isApproved: true,
      },
    });
    return !!doc;
  }

  async addCandidateDocument(
    candidateId: string,
    payload: {
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      mimeType?: string;
      notes?: string;
      isApproved?: boolean;
      approvedBy?: string;
    },
    visaImmigrationId?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    // Check if candidate exists
    const candidate = await client.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const isApproved = payload?.isApproved ? payload.isApproved : false;
    const approvedBy = payload?.approvedBy ? payload.approvedBy : null;
    const approvedAt = isApproved && approvedBy ? new Date() : null;

    // Create or update document
    const document = await client.candidateDocument.upsert({
      where: { fileKey: payload.fileKey },
      update: {
        documentType: payload.documentType,
        fileName: payload.fileName,
        fileSize: payload.fileSize,
        mimeType: payload.mimeType,
        notes: payload.notes,
        isApproved,
        approvedBy,
        approvedAt,
      },
      create: {
        candidateId,
        documentType: payload.documentType,
        fileName: payload.fileName,
        fileKey: payload.fileKey,
        fileSize: payload.fileSize,
        mimeType: payload.mimeType,
        notes: payload.notes,
        isApproved,
        visaImmigrationId,
        approvedBy,
        approvedAt,
      },
    });

    return document;
  }

  /** Finds a candidate's existing document of a given type, if any (e.g. to reuse its S3 key on regeneration instead of uploading to a new one). */
  async findCandidateDocumentByType(
    candidateId: string,
    documentType: string,
    visaImmigrationId?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateDocument.findFirst({
      where: {
        candidateId,
        documentType,
        visaImmigrationId: visaImmigrationId ?? null,
      },
    });
  }

  async markDivisionErJoined(
    candidateId: string,
    joiningDate: Date,
    contractEndDate?: Date,
  ) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (candidate.divisionErMarkJoined) {
      throw new ErrorHandler(
        "Candidate already marked as joined by Division ER",
        401,
      );
    }

    return await prisma.candidate.update({
      where: { id: candidateId },
      data: {
        divisionErMarkJoined: true,
        joiningDate,
        ...(contractEndDate ? { contractEndDate } : {}),
      },
    });
  }

  /** Division can revise the joining date at any time after the candidate has already been marked as joined. */
  async updateDivisionErJoiningDate(
    candidateId: string,
    joiningDate: Date,
    contractEndDate?: Date,
  ) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (!candidate.divisionErMarkJoined) {
      throw new ErrorHandler(
        "Candidate has not been marked as joined yet",
        400,
      );
    }

    return await prisma.candidate.update({
      where: { id: candidateId },
      data: {
        joiningDate,
        ...(contractEndDate ? { contractEndDate } : {}),
      },
    });
  }

  async confirmDivisionHeadJoined(candidateId: string, confirmedByUserId?: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      include: { joiningConfirmation: true },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (!candidate.divisionErMarkJoined) {
      throw new ErrorHandler("Division ER must mark joined first", 400);
    }

    if (candidate.joiningConfirmation?.divisionHeadConfirmed) {
      throw new ErrorHandler("Division Head has already confirmed", 400);
    }

    return await prisma.candidateJoiningConfirmation.upsert({
      where: { candidateId },
      create: {
        candidateId,
        divisionHeadConfirmed: true,
        divisionHeadConfirmedAt: new Date(),
        divisionHeadConfirmedBy: confirmedByUserId,
      },
      update: {
        divisionHeadConfirmed: true,
        divisionHeadConfirmedAt: new Date(),
        divisionHeadConfirmedBy: confirmedByUserId,
      },
    });
  }

  async confirmHrbpJoined(candidateId: string, confirmedByUserId?: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      include: { joiningConfirmation: true },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (!candidate.joiningConfirmation?.divisionHeadConfirmed) {
      throw new ErrorHandler("Division Head must confirm first", 400);
    }

    if (candidate.joiningConfirmation?.hrbpConfirmed) {
      throw new ErrorHandler("HRBP has already confirmed", 400);
    }

    return await prisma.candidateJoiningConfirmation.update({
      where: { candidateId },
      data: {
        hrbpConfirmed: true,
        hrbpConfirmedAt: new Date(),
        hrbpConfirmedBy: confirmedByUserId,
      },
    });
  }

  async findJoinedCandidatesForDivisionHead(
    divisionCodes: string[],
    subDivisionCodes?: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: divisionCodes },
        subdivisionCode: subDivisionCodes
          ? { in: subDivisionCodes }
          : undefined,
        divisionErMarkJoined: true,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        contactNumber: true,
        divisionCode: true,
        subdivisionCode: true,
        designation: true,
        employmentType: true,
        isExpat: true,
        commencementDate: true,
        joiningDate: true,
        divisionErMarkJoined: true,
        updatedAt: true,
        joiningConfirmation: {
          select: {
            divisionHeadConfirmed: true,
            hrbpConfirmed: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });
  }

  async confirmOnboardingReviewer(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const candidate = await client.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      include: { joiningConfirmation: true },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    if (!candidate.divisionErMarkJoined) {
      throw new ErrorHandler("Division ER must mark joined first", 401);
    }

    if (!candidate.joiningConfirmation?.divisionHeadConfirmed) {
      throw new ErrorHandler("Division Head must confirm first", 401);
    }

    if (!candidate.joiningConfirmation?.hrbpConfirmed) {
      throw new ErrorHandler("HRBP must confirm first", 401);
    }

    if (candidate.onBoardingReviewerConfirmed) {
      throw new ErrorHandler("Onboarding already confirmed", 401);
    }

    return await client.candidate.update({
      where: { id: candidateId },
      data: {
        onBoardingReviewerConfirmed: true,
      },
    });
  }

  /** Resets the join/contract-generation gate flags so the standard
   *  "Division ER marks joined -> Onboarding Reviewer confirms" stages can
   *  run again for a candidate re-onboarding on the same offer. */
  async resetJoiningAndReviewerFlags(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.update({
      where: { id: candidateId },
      data: {
        divisionErMarkJoined: false,
        onBoardingReviewerConfirmed: false,
      },
    });
  }

  async isdivisionErJoined(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        divisionErMarkJoined: true,
      },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    return {
      divisionErMarkJoined: candidate.divisionErMarkJoined,
    };
  }

  async getJoiningConfirmation(candidateId: string) {
    return prisma.candidateJoiningConfirmation.findUnique({
      where: { candidateId },
    });
  }

  async isOnboardingReviewerConfirmed(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        onBoardingReviewerConfirmed: true,
      },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    return {
      onBoardingReviewerConfirmed: candidate.onBoardingReviewerConfirmed,
    };
  }

  async getVisaImmigrationByCandidateId(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        visaImmigration: {
          select: {
            id: true,
            passportFullName: true,
            passportNumber: true,
            passportNationality: true,
            relationWithCandidate: true,
            dateOfBirth: true,
            gender: true,
            employmentVisaReferences: true,
          },
        },
      },
    });
  }

  async findVisaImmigrationById(id: string) {
    return prisma.candidateVisaImmigration.findUnique({ where: { id } });
  }

  async findVisaImmigrationByCandidateId(candidateId: string) {
    return prisma.candidateVisaImmigration.findFirst({
      where: { candidateId },
    });
  }

  async findVisaImmigrationsByCandidateId(candidateId: string) {
    return prisma.candidateVisaImmigration.findMany({
      where: { candidateId },
    });
  }

  async findAllVisaImmigrationsByCandidateId(candidateId: string) {
    return prisma.candidateVisaImmigration.findMany({
      where: { candidateId },
    });
  }

  async updateVisaImmigration(
    id: string,
    data: Prisma.CandidateVisaImmigrationUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateVisaImmigration.update({
      where: { id },
      data,
    });
  }

  async updateManyVisaImmigrationByCandidateId(
    candidateId: string,
    data: Prisma.CandidateVisaImmigrationUpdateManyMutationInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateVisaImmigration.updateMany({
      where: { candidateId },
      data,
    });
  }

  async updateSelfVisaImmigrationByCandidateId(
    candidateId: string,
    data: Prisma.CandidateVisaImmigrationUpdateManyMutationInput,
    tx?: Prisma.TransactionClient,
  ) {
    getPrismaClient(tx);
    return prisma.candidateVisaImmigration.updateMany({
      where: {
        candidateId,
        OR: [{ relationWithCandidate: "SELF" }, { relationWithCandidate: null }],
      },
      data,
    });
  }

  async updateDependantVisaImmigrations(
    candidateId: string,
    data: Prisma.CandidateVisaImmigrationUpdateManyMutationInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateVisaImmigration.updateMany({
      where: { candidateId, relationWithCandidate: { not: "SELF" } },
      data,
    });
  }

  async getDocumentsByCandidateId(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateDocument.findMany({
      where: {
        OR: [
          { candidateId },
          {
            visaImmigration: { candidateId },
          },
        ],
      },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async areDocumentsApproved(
    candidateId: string,
    documentTypes: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);
    const approvedDocs = await client.candidateDocument.findMany({
      where: {
        candidateId,
        documentType: { in: documentTypes },
        isApproved: true,
      },
      select: { documentType: true },
    });

    const approvedSet = new Set(approvedDocs.map((d) => d.documentType));
    return documentTypes.every((type) => approvedSet.has(type));
  }

  async approveDocuments(
    candidateId: string,
    documentTypes: string[],
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const docs = await client.candidateDocument.findMany({
      where: {
        candidateId,
        documentType: { in: documentTypes },
      },
      select: { id: true },
    });

    const ids = docs.map((d) => d.id);

    return client.candidateDocument.updateMany({
      where: { id: { in: ids } },
      data: { isApproved: true },
    });
  }

  async getDocumentById(documentId: string) {
    return prisma.candidateDocument.findUnique({
      where: { id: documentId },
    });
  }

  async findDocumentByFileKey(fileKey: string) {
    return prisma.candidateDocument.findFirst({
      where: { fileKey },
    });
  }

  async findDocumentByDocTypeAndVisaId(
    documentType: string,
    visaImmigrationId: string,
  ) {
    return prisma.candidateDocument.findFirst({
      where: { documentType, visaImmigrationId },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async findDocumentByDocTypeAndCandidateId(
    documentType: string,
    candidateId: string,
  ) {
    return prisma.candidateDocument.findFirst({
      where: { documentType, candidateId, visaImmigrationId: null },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async getDocumentByType(candidateId: string, documentType: string) {
    return prisma.candidateDocument.findFirst({
      where: { candidateId, documentType },
      orderBy: [
        { isApproved: "desc" },
        { uploadedAt: "desc" },
      ],
    });
  }

  async updateDocument(
    documentId: string,
    data: Prisma.CandidateDocumentUpdateInput,
  ) {
    return prisma.candidateDocument.update({
      where: { id: documentId },
      data,
    });
  }

  async deleteDocument(documentId: string) {
    return prisma.candidateDocument.delete({
      where: { id: documentId },
    });
  }

  async updateCandidateRequestNo(candidateId: string) {
    // Shared sequence with employees (src/modules/config) — one counter that
    // always advances on request letter generation, editable via /config/REQUEST_NUMBER.
    const nextNo = await this.configRepository.getNextRequestNo();

    return prisma.candidate.update({
      where: { id: candidateId },
      data: { requestNumber: nextNo },
      select: {
        requestNumber: true,
      },
    });
  }

  async getCandidatesForHcuAppointment(
    hcuAppointmentConfirm: boolean,
    divisionCode?: string,
    subdivisionCode?: string,
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isLeVisaIssued: true,
        hcuAppointmentConfirm: hcuAppointmentConfirm,
        ...(divisionCode && { divisionCode }),
        ...(subdivisionCode && { subdivisionCode }),
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        isLeVisaIssued: true,
        isEntryVisaIssued: true,
        isHcuCleared: true,
        isPcecCleared: true,
        hcuAppointmentConfirm: true,
        arrivalDateTime: true,
        departureDateTime: true,
        flightNumber: true,
        arrivalLocation: true,
        departureLocation: true,
        visaImmigration: {
          select: {
            id: true,
            healthCheckAppointment: true,
            healthCheckAppointmentTime: true,
            healthCheckResultStatus: true,
            arrivalDateToSriLanka: true,
          },
        },
      },
    });
  }

  /**
   * LE completed candidates ready for HCU booking (Visa Team Head).
   * Must have: arrival date + health check data assigned by Div ER, not yet booked.
   */
  async getLeCompletedCandidatesForHcuBooking() {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isLeVisaIssued: true,
        hcuAppointmentConfirm: false,
        OR: [
          { arrivalDateTime: { not: null } },
          {
            visaImmigration: {
              some: {
                arrivalDateToSriLanka: { not: null },
              },
            },
          },
        ],
        visaImmigration: {
          some: {
            healthCheckAppointment: { not: null },
          },
        },
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        isLeVisaIssued: true,
        isHcuCleared: true,
        hcuAppointmentConfirm: true,
        arrivalDateTime: true,
        departureDateTime: true,
        flightNumber: true,
        arrivalLocation: true,
        departureLocation: true,
        visaImmigration: {
          select: {
            id: true,
            healthCheckAppointment: true,
            healthCheckAppointmentTime: true,
            healthCheckResultStatus: true,
            arrivalDateToSriLanka: true,
            passportFullName: true,
            passportNumber: true,
          },
        },
      },
    });
  }

  /**
   * Paginated candidates where Division ER has filled arrival + health check schedule
   * (arrivalDateTime set, healthCheckAppointment + healthCheckAppointmentTime set).
   * Used by Visa Team / Visa Team Head to confirm/upload booking or mark slot not available.
   */
  async getCandidatesForHcuSlotConfirmPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    statusFilter?: "pending" | "confirmed" | "all";
  }) {
    const { page, limit, search, statusFilter = "pending" } = params;
    const skip = (page - 1) * limit;

    const baseConditions: Prisma.CandidateWhereInput[] = [
      { isDeleted: false },
      HCU_ELIGIBLE_CANDIDATE,
      { arrivalDateTime: { not: null } },
      {
        visaImmigration: {
          some: {
            healthCheckAppointment: { not: null },
            healthCheckAppointmentTime: { not: null },
          },
        },
      },
    ];

    if (search?.trim()) {
      baseConditions.push({
        OR: [
          { fullName: { contains: search.trim(), mode: "insensitive" } },
          { employeeId: { contains: search.trim(), mode: "insensitive" } },
          { employeeNo: { contains: search.trim(), mode: "insensitive" } },
          { email: { contains: search.trim(), mode: "insensitive" } },
          { nicOrPassport: { contains: search.trim(), mode: "insensitive" } },
        ],
      });
    }

    const baseWhere: Prisma.CandidateWhereInput = { AND: baseConditions };

    const statusCondition: Prisma.CandidateWhereInput | null =
      statusFilter === "pending"
        ? { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] }
        : statusFilter === "confirmed"
          ? { hcuAppointmentConfirm: true }
          : null;

    const where = statusCondition
      ? { AND: [baseWhere, statusCondition] }
      : baseWhere;

    const pendingWhere: Prisma.CandidateWhereInput = {
      AND: [baseWhere, { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] }],
    };
    const confirmedWhere: Prisma.CandidateWhereInput = {
      AND: [baseWhere, { hcuAppointmentConfirm: true }],
    };

    const [candidates, total, pendingCount, confirmedCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: true,
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          nationality: true,
          isExpat: true,
          entryType: true,
          commencementDate: true,
          isLeVisaIssued: true,
          isEntryVisaIssued: true,
          hasPoeaApproval: true,
          isHcuCleared: true,
          hcuAppointmentConfirm: true,
          arrivalDateTime: true,
          departureDateTime: true,
          flightNumber: true,
          arrivalLocation: true,
          departureLocation: true,
          createdAt: true,
          visaImmigration: {
            where: {
              OR: [
                { relationWithCandidate: "SELF" as const },
                { relationWithCandidate: null },
              ],
            },
            select: {
              id: true,
              relationWithCandidate: true,
              passportFullName: true,
              passportNumber: true,
              healthCheckAppointment: true,
              healthCheckAppointmentTime: true,
              hcuBookedAppointmentTime: true,
              hcuAppointmentConfirm: true,
              healthCheckResultStatus: true,
              arrivalDateToSriLanka: true,
            },
          },
          documents: {
            where: { documentType: DOCUMENT_TYPES.AIR_TICKET },
            select: { fileKey: true },
            take: 1,
          },
        },
      }),
      prisma.candidate.count({ where }),
      prisma.candidate.count({ where: pendingWhere }),
      prisma.candidate.count({ where: confirmedWhere }),
    ]);

    return {
      candidates,
      statusCounts: { pending: pendingCount, confirmed: confirmedCount },
      pagination: {
        page,
        limit,
        totalCount: total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getEmployeesForHcuSlotConfirmPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    statusFilter?: "pending" | "confirmed" | "all";
  }) {
    const { page, limit, search, statusFilter = "pending" } = params;
    const skip = (page - 1) * limit;

    const baseConditions: Prisma.EmployeeWhereInput[] = [
      { isDeleted: false, isLeVisaIssued: true },
      { arrivalDateTime: { not: null } },
      {
        visaImmigration: {
          some: {
            healthCheckAppointment: { not: null },
            healthCheckAppointmentTime: { not: null },
          },
        },
      },
    ];

    if (search?.trim()) {
      baseConditions.push({
        OR: [
          { fullName: { contains: search.trim(), mode: "insensitive" } },
          { employeeNo: { contains: search.trim(), mode: "insensitive" } },
          { email: { contains: search.trim(), mode: "insensitive" } },
          { nicOrPassport: { contains: search.trim(), mode: "insensitive" } },
        ],
      });
    }

    const baseWhere: Prisma.EmployeeWhereInput = { AND: baseConditions };

    const statusCondition: Prisma.EmployeeWhereInput | null =
      statusFilter === "pending"
        ? { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] }
        : statusFilter === "confirmed"
          ? { hcuAppointmentConfirm: true }
          : null;

    const where = statusCondition ? { AND: [baseWhere, statusCondition] } : baseWhere;

    const [employees, total, pendingCount, confirmedCount] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          email: true,
          divisionCode: true,
          subdivisionCode: true,
          hcuAppointmentConfirm: true,
          arrivalDateTime: true,
          departureDateTime: true,
          flightNumber: true,
          arrivalLocation: true,
          departureLocation: true,
          createdAt: true,
          visaImmigration: {
            take: 1,
            select: {
              id: true,
              healthCheckAppointment: true,
              healthCheckAppointmentTime: true,
              hcuBookedAppointmentTime: true,
              hcuAppointmentConfirm: true,
            },
          },
          documents: {
            where: { documentType: DOCUMENT_TYPES.AIR_TICKET },
            select: { fileKey: true },
            take: 1,
          },
        },
      }),
      prisma.employee.count({ where }),
      prisma.employee.count({
        where: { AND: [baseWhere, { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] }] },
      }),
      prisma.employee.count({ where: { AND: [baseWhere, { hcuAppointmentConfirm: true }] } }),
    ]);

    return {
      employees,
      statusCounts: { pending: pendingCount, confirmed: confirmedCount },
      pagination: {
        page,
        limit,
        totalCount: total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getDependantsForHcuSlotConfirmPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    statusFilter?: "pending" | "confirmed" | "all";
  }) {
    const { page, limit, search, statusFilter = "pending" } = params;
    const skip = (page - 1) * limit;

    const baseConditions: Prisma.EmployeeVisaImmigrationWhereInput[] = [
      { relationWithCandidate: { not: "SELF" } },
      { arrivalDateTime: { not: null } },
      { healthCheckAppointment: { not: null }, healthCheckAppointmentTime: { not: null } },
      { employee: { isDeleted: false, isLeVisaIssued: true } },
    ];

    if (search?.trim()) {
      baseConditions.push({
        OR: [
          { passportFullName: { contains: search.trim(), mode: "insensitive" } },
          { passportNumber: { contains: search.trim(), mode: "insensitive" } },
          { employee: { fullName: { contains: search.trim(), mode: "insensitive" } } },
          { employee: { employeeNo: { contains: search.trim(), mode: "insensitive" } } },
        ],
      });
    }

    const baseWhere: Prisma.EmployeeVisaImmigrationWhereInput = { AND: baseConditions };

    const statusCondition: Prisma.EmployeeVisaImmigrationWhereInput | null =
      statusFilter === "pending"
        ? { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] }
        : statusFilter === "confirmed"
          ? { hcuAppointmentConfirm: true }
          : null;

    const where = statusCondition ? { AND: [baseWhere, statusCondition] } : baseWhere;

    const select = {
      id: true,
      passportFullName: true,
      passportNumber: true,
      relationWithCandidate: true,
      hcuAppointmentConfirm: true,
      arrivalDateTime: true,
      healthCheckAppointment: true,
      healthCheckAppointmentTime: true,
      hcuBookedAppointmentTime: true,
      employee: {
        select: { id: true, employeeNo: true, fullName: true, divisionCode: true, subdivisionCode: true },
      },
      documents: {
        where: { documentType: DOCUMENT_TYPES.AIR_TICKET },
        select: { fileKey: true },
        take: 1,
      },
    };

    const [dependants, total, pendingCount, confirmedCount] = await Promise.all([
      prisma.employeeVisaImmigration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select,
      }),
      prisma.employeeVisaImmigration.count({ where }),
      prisma.employeeVisaImmigration.count({
        where: { AND: [baseWhere, { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] }] },
      }),
      prisma.employeeVisaImmigration.count({ where: { AND: [baseWhere, { hcuAppointmentConfirm: true }] } }),
    ]);

    return {
      dependants,
      statusCounts: { pending: pendingCount, confirmed: confirmedCount },
      pagination: {
        page,
        limit,
        totalCount: total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Candidates with HCU booking confirmed, ready for status update (passed report + receipt).
   */
  async getHcuStatusUpdateCandidates() {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isLeVisaIssued: true,
        hcuAppointmentConfirm: true,
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        isLeVisaIssued: true,
        isHcuCleared: true,
        hcuAppointmentConfirm: true,
        arrivalDateTime: true,
        departureDateTime: true,
        flightNumber: true,
        visaImmigration: {
          select: {
            id: true,
            healthCheckAppointment: true,
            healthCheckAppointmentTime: true,
            hcuBookedAppointmentTime: true,
            healthCheckResultStatus: true,
            arrivalDateToSriLanka: true,
            passportFullName: true,
            passportNumber: true,
          },
        },
      },
    });
  }

  async getInductionCandidatesForOnboarding(divisionScope?: {
    divisionCode: string[];
    subDivisionCode?: string[];
  }) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        OR: [
          // Legacy flow: Joined candidates
          {
            divisionErMarkJoined: true,
            OR: [
              { isExpat: false, onBoardingReviewerConfirmed: true },
              { isExpat: true, isHcuCleared: true },
            ],
          },
          // PP-1006: Parallel induction booking once marked Arrived
          {
            arrivalStatus: "ARRIVED",
          },
          // Local onboarding "joins" through Division ER's explicit
          // mark-joined action; expats never go through that gate — they're
          // induction-ready once HCU clears them (see buildExpatOnboardingTimeline,
          // which never checks divisionErMarkJoined).
          { isExpat: false, divisionErMarkJoined: true, onBoardingReviewerConfirmed: true },
          { isExpat: true, isHcuCleared: true },
        ],
        ...(divisionScope
          ? {
              divisionCode: { in: divisionScope.divisionCode },
              ...(divisionScope.subDivisionCode?.length
                ? { subdivisionCode: { in: divisionScope.subDivisionCode } }
                : {}),
            }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        isExpat: true,
        entryType: true,
        positionAppliedFor: true,
        divisionCode: true,
        subdivisionCode: true,
        nationality: true,
        commencementDate: true,
        inductionCompleted: true,
        inductionDate: true,
        inductionBooked: true,
        inductionBookedDate: true,
        inductionBookingNotes: true,
        hcuAppointmentConfirm: true,
        isHcuCleared: true,
        onBoardingReviewerConfirmed: true,
        visaImmigration: {
          where: {
            OR: [
              { relationWithCandidate: "SELF" },
              { relationWithCandidate: null },
            ],
          },
          take: 1,
          select: {
            healthCheckAppointment: true,
            hcuBookedAppointmentTime: true,
            healthCheckResultStatus: true,
            passportNumber: true,
          },
        },
      },
    });
  }

  async getLeVisaIssuedCandidatesWithPendingInviteLetter(params?: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    if (
      !params ||
      (!params.page && !params.limit && !params.search && !params.designation)
    ) {
      return prisma.candidate.findMany({
        where: {
          isDeleted: false,
          isLeVisaIssued: true,
          documents: {
            some: {
              documentType: DOCUMENT_TYPES.REQUEST_DIE_RV,
              isApproved: false,
            },
          },
        },
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: true,
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          nationality: true,
          isExpat: true,
          entryType: true,
          commencementDate: true,
          createdAt: true,
          updatedAt: true,
          isLeVisaIssued: true,
          documents: {
            where: {
              documentType: {
                in: [
                  DOCUMENT_TYPES.REQUEST_DIE_RV,
                  DOCUMENT_TYPES.INVITATION_LETTER,
                ],
              },
              visaImmigrationId: null,
            },
            select: {
              id: true,
              documentType: true,
              fileName: true,
              fileKey: true,
              isApproved: true,
              uploadedAt: true,
            },
          },
        },
      });
    }

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(5, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const where: Prisma.CandidateWhereInput = {
      isDeleted: false,
      isLeVisaIssued: true,
      documents: {
        some: {
          documentType: DOCUMENT_TYPES.INVITATION_LETTER,
          isApproved: false,
        },
      },
    };

    if (params.search?.trim()) {
      const search = params.search.trim().toLowerCase();
      where.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { nameWithInitials: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { employeeId: { contains: search, mode: "insensitive" } },
        { employeeNo: { contains: search, mode: "insensitive" } },
        { nicOrPassport: { contains: search, mode: "insensitive" } },
        { positionAppliedFor: { contains: search, mode: "insensitive" } },
      ];
    }

    if (params.designation?.trim()) {
      where.designation = {
        title: { contains: params.designation.trim(), mode: "insensitive" },
      };
    }

    const [items, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: { select: { id: true, title: true } },
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          nationality: true,
          isExpat: true,
          entryType: true,
          commencementDate: true,
          createdAt: true,
          updatedAt: true,
          isLeVisaIssued: true,
          documents: {
            where: {
              documentType: DOCUMENT_TYPES.INVITATION_LETTER,
              visaImmigrationId: null,
            },
            select: {
              id: true,
              documentType: true,
              fileName: true,
              fileKey: true,
              isApproved: true,
              uploadedAt: true,
            },
          },
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getLeVisaIssuedCandidatesWithApprovedInviteLetter(params: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(5, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const where: Prisma.CandidateWhereInput = {
      isDeleted: false,
      isLeVisaIssued: true,
      documents: {
        some: {
          documentType: DOCUMENT_TYPES.INVITATION_LETTER,
          isApproved: true,
        },
      },
    };

    if (params.search?.trim()) {
      const search = params.search.trim().toLowerCase();
      where.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { nameWithInitials: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { employeeId: { contains: search, mode: "insensitive" } },
        { employeeNo: { contains: search, mode: "insensitive" } },
        { nicOrPassport: { contains: search, mode: "insensitive" } },
        { positionAppliedFor: { contains: search, mode: "insensitive" } },
      ];
    }

    if (params.designation?.trim()) {
      where.designation = {
        title: { contains: params.designation.trim(), mode: "insensitive" },
      };
    }

    const [items, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: { select: { id: true, title: true } },
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          nationality: true,
          isExpat: true,
          entryType: true,
          commencementDate: true,
          createdAt: true,
          updatedAt: true,
          isLeVisaIssued: true,
          documents: {
            where: {
              documentType: DOCUMENT_TYPES.INVITATION_LETTER,
              isApproved: true,
              visaImmigrationId: null,
            },
            select: {
              id: true,
              documentType: true,
              fileName: true,
              fileKey: true,
              isApproved: true,
              uploadedAt: true,
            },
          },
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getHcuClearedAndLeVisaIssuedCandidates() {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        isLeVisaIssued: true,
        isPassportHandOvered: false,
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        contactNumber: true,
        positionAppliedFor: true,
        designation: true,
        divisionCode: true,
        subdivisionCode: true,
        employmentType: true,
        nationality: true,
        isExpat: true,
        entryType: true,
        commencementDate: true,
        createdAt: true,
        updatedAt: true,
        isLeVisaIssued: true,
        isHcuCleared: true,
        documents: {
          where: {
            documentType: DOCUMENT_TYPES.INVITATION_LETTER,
          },
          select: {
            id: true,
            documentType: true,
            fileName: true,
            fileKey: true,
            isApproved: true,
            uploadedAt: true,
          },
        },
      },
    });
  }

  async getRvVisaIssuedCandidatesWithPendingApproval(params?: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    const selectFields = {
      id: true,
      employeeId: true,
      employeeNo: true,
      fullName: true,
      nameWithInitials: true,
      email: true,
      contactNumber: true,
      positionAppliedFor: true,
      designation: { select: { id: true, title: true } },
      divisionCode: true,
      subdivisionCode: true,
      employmentType: true,
      nationality: true,
      isExpat: true,
      entryType: true,
      commencementDate: true,
      createdAt: true,
      updatedAt: true,
      isRvIssued: true,
      documents: {
        where: {
          OR: [
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV },
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT },
          ] as Array<{ documentType: string }>,
          isApproved: false,
        },
        select: {
          id: true,
          documentType: true,
          fileName: true,
          fileKey: true,
          isApproved: true,
          uploadedAt: true,
        },
      },
      visaImmigration: {
        where: {
          NOT: { relationWithCandidate: "SELF" as const },
        },
        select: {
          id: true,
          relationWithCandidate: true,
          passportFullName: true,
          passportNumber: true,
          passportNationality: true,
        },
      },
    } as const;

    if (
      !params ||
      (!params.page && !params.limit && !params.search && !params.designation)
    ) {
      return prisma.candidate.findMany({
        where: {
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
        },
        select: selectFields,
      });
    }

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(5, params.limit ?? 10));
    const skip = (page - 1) * limit;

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

    if (params.search?.trim()) {
      const search = params.search.trim().toLowerCase();
      where.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { nameWithInitials: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { employeeId: { contains: search, mode: "insensitive" } },
        { employeeNo: { contains: search, mode: "insensitive" } },
        { nicOrPassport: { contains: search, mode: "insensitive" } },
        { positionAppliedFor: { contains: search, mode: "insensitive" } },
      ];
    }

    if (params.designation?.trim()) {
      where.designation = {
        title: { contains: params.designation.trim(), mode: "insensitive" },
      };
    }

    const [items, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: selectFields,
      }),
      prisma.candidate.count({ where }),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getRvVisaIssuedCandidatesWithApprovedRvRequest(params: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(5, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const selectFields = {
      id: true,
      employeeId: true,
      employeeNo: true,
      fullName: true,
      nameWithInitials: true,
      email: true,
      contactNumber: true,
      positionAppliedFor: true,
      designation: { select: { id: true, title: true } },
      divisionCode: true,
      subdivisionCode: true,
      employmentType: true,
      nationality: true,
      isExpat: true,
      entryType: true,
      commencementDate: true,
      createdAt: true,
      updatedAt: true,
      isRvIssued: true,
      documents: {
        where: {
          OR: [
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV },
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT },
          ] as Array<{ documentType: string }>,
          isApproved: true,
        },
        select: {
          id: true,
          documentType: true,
          fileName: true,
          fileKey: true,
          isApproved: true,
          uploadedAt: true,
        },
      },
      visaImmigration: {
        where: {
          NOT: { relationWithCandidate: "SELF" as const },
        },
        select: {
          id: true,
          relationWithCandidate: true,
          passportFullName: true,
          passportNumber: true,
          passportNationality: true,
        },
      },
    } as const;

    const where: Prisma.CandidateWhereInput = {
      isDeleted: false,
      isRvIssued: true,
      documents: {
        some: {
          OR: [
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV },
            { documentType: DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT },
          ],
          isApproved: true,
        },
      },
    };

    if (params.search?.trim()) {
      const search = params.search.trim().toLowerCase();
      where.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { nameWithInitials: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { employeeId: { contains: search, mode: "insensitive" } },
        { employeeNo: { contains: search, mode: "insensitive" } },
        { nicOrPassport: { contains: search, mode: "insensitive" } },
        { positionAppliedFor: { contains: search, mode: "insensitive" } },
      ];
    }

    if (params.designation?.trim()) {
      where.designation = {
        title: { contains: params.designation.trim(), mode: "insensitive" },
      };
    }

    const [items, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: selectFields,
      }),
      prisma.candidate.count({ where }),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getCandidatesWithoutPoliceClearance(params?: {
    page?: number;
    limit?: number;
    search?: string;
    designation?: string;
    offerLetterStatus?: "pending" | "approved" | "all";
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(50, Math.max(5, params?.limit ?? 10));
    const skip = (page - 1) * limit;
    const statusFilter = params?.offerLetterStatus ?? "all";

    let where: Prisma.CandidateWhereInput = {
      isDeleted: false,
    }

    if (statusFilter === "approved") {
      // Only: expat + offer letter approved by VISA_TEAM or VISA_TEAM_HEAD
      const visaTeamUsers = await prisma.user.findMany({
        where: {
          role: { in: [Role.VISA_TEAM, Role.VISA_TEAM_HEAD] },
          isDeleted: false,
        },
        select: { id: true },
      });
      const visaTeamUserIds = visaTeamUsers.map((u) => u.id);

      where = {
        AND: [
          { isExpat: true },
          {
            documents: {
              some: {
                documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
                visaImmigrationId: null,
                isApproved: true,
                approvedBy: { in: visaTeamUserIds },
              },
            },
          },
        ],
      };
    } else {
      // Base: expat where NOT allCleared (mirrors checkPoliceClearanceStatus logic)
      const baseConditions: Prisma.CandidateWhereInput[] = [
        { isExpat: true },
        {
          OR: [
            // Candidate's own police clearance is missing
            {
              documents: {
                none: {
                  documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
                  visaImmigrationId: null,
                },
              },
            },
            // Any non-SELF dependent is missing police clearance
            {
              visaImmigration: {
                some: {
                  relationWithCandidate: { not: "SELF" },
                  documents: {
                    none: {
                      documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
                    },
                  },
                },
              },
            },
          ],
        },
      ];

      if (statusFilter === "pending") {
        // Offer letter not yet generated or not approved
        baseConditions.push({
          NOT: {
            documents: {
              some: {
                documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
                visaImmigrationId: null,
                isApproved: true,
              },
            },
          },
        });
      }

      where = { AND: baseConditions };
    }

    if (params?.search?.trim()) {
      const search = params.search.trim().toLowerCase();
      (where.AND as Prisma.CandidateWhereInput[]).push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { nameWithInitials: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { employeeNo: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { positionAppliedFor: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    if (params?.designation?.trim()) {
      (where.AND as Prisma.CandidateWhereInput[]).push({
        designation: {
          title: { contains: params.designation.trim(), mode: "insensitive" },
        },
      });
    }

    const [items, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          employeeNo: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          positionAppliedFor: true,
          designation: { select: { id: true, title: true } },
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          nationality: true,
          isExpat: true,
          entryType: true,
          commencementDate: true,
          createdAt: true,
          updatedAt: true,
          policeClearanceCertificate: true,
          documents: {
            where: {
              documentType: {
                in: [
                  DOCUMENT_TYPES.POLICE_CLEARANCE,
                  DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
                ],
              },
            },
            select: {
              id: true,
              documentType: true,
              visaImmigrationId: true,
              fileKey: true,
              mimeType: true,
              isApproved: true,
            },
          },
          visaImmigration: {
            where: { relationWithCandidate: { not: "SELF" } },
            select: {
              id: true,
              relationWithCandidate: true,
              passportFullName: true,
              passportNumber: true,
              documents: {
                where: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
                select: { id: true },
              },
            },
          },
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    // OnboardingForm shares its id with the Candidate it belongs to (no FK),
    // so the current pending-step role is looked up via a separate batch query.
    const forms = await prisma.onboardingForm.findMany({
      where: { id: { in: items.map((item) => item.id) } },
      select: {
        id: true,
        currentStepOrder: true,
        workflow: { select: { steps: { select: { stepOrder: true, role: true } } } },
      },
    });
    const pendingRoleByCandidateId = new Map(
      forms.map((form) => [
        form.id,
        form.workflow.steps.find((s) => s.stepOrder === form.currentStepOrder)
          ?.role ?? null,
      ]),
    );

    const mappedItems = items.map((item) => {
      const candidateHasPoliceClearance = item.documents.some(
        (doc) =>
          doc.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE &&
          !doc.visaImmigrationId,
      );

      const offerLetterDoc = item.documents.find(
        (doc) =>
          doc.documentType === DOCUMENT_TYPES.OFFER_LETTER_EXPAT &&
          !doc.visaImmigrationId,
      );
      const isOfferLetterSent = !!offerLetterDoc?.isApproved;
      const isOfferLetterApproved = !!offerLetterDoc?.isApproved;
      const offerLetterFileKey = offerLetterDoc?.fileKey ?? null;

      const dependents = item.visaImmigration.map((vi) => ({
        relation: vi.relationWithCandidate,
        fullName: vi.passportFullName,
        passportNumber: vi.passportNumber,
        hasPoliceClearance: vi.documents.length > 0,
      }));

      const {
        documents: _docs,
        visaImmigration: _visa,
        ...candidateData
      } = item;

      return {
        ...candidateData,
        candidateHasPoliceClearance,
        isOfferLetterSent,
        isOfferLetterApproved,
        offerLetterFileKey,
        dependents,
        pendingStepRole: pendingRoleByCandidateId.get(item.id) ?? null,
      };
    });

    return {
      items: mappedItems,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  /**
   * Expat candidates whose offer letter has been approved by Visa Team but who still
   * have a missing police clearance (their own, or a dependent's). Used exclusively by
   * the dashboard "Awaiting Police Clearance" widget — kept separate from
   * getCandidatesWithoutPoliceClearance so that method's "approved" browse tab (which
   * intentionally lists ALL approved offer letters regardless of clearance status, for
   * division-head/division-er/visa-team/visa-team-head to view/download letters) is unaffected.
   */
  async getExpatsAwaitingPoliceClearance(params: {
    page: number;
    limit: number;
    search?: string;
  }) {
    const { page, limit, search } = params;
    const skip = (page - 1) * limit;

    const visaTeamUsers = await prisma.user.findMany({
      where: {
        role: { in: [Role.VISA_TEAM, Role.VISA_TEAM_HEAD] },
        isDeleted: false,
      },
      select: { id: true },
    });
    const visaTeamUserIds = visaTeamUsers.map((u) => u.id);

    const andConditions: Prisma.CandidateWhereInput[] = [
      { isExpat: true },
      {
        documents: {
          some: {
            documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
            visaImmigrationId: null,
            isApproved: true,
            approvedBy: { in: visaTeamUserIds },
          },
        },
      },
      {
        OR: [
          // Candidate's own police clearance is missing
          {
            documents: {
              none: {
                documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
                visaImmigrationId: null
              },
            },
          },
          // Any non-SELF dependent is missing police clearance
          {
            visaImmigration: {
              some: {
                relationWithCandidate: { not: "SELF" },
                documents: {
                  none: { documentType: DOCUMENT_TYPES.POLICE_CLEARANCE },
                },
              },
            },
          },
        ],
      },
    ];

    if (search?.trim()) {
      const q = search.trim();
      andConditions.push({
        OR: [
          { fullName: { contains: q, mode: "insensitive" } },
          { nameWithInitials: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { employeeId: { contains: q, mode: "insensitive" } },
          { employeeNo: { contains: q, mode: "insensitive" } },
          { nicOrPassport: { contains: q, mode: "insensitive" } },
          { positionAppliedFor: { contains: q, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.CandidateWhereInput = {
      isDeleted: false,
      AND: andConditions,
    };

    const [items, totalCount] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          fullName: true,
          positionAppliedFor: true,
          designation: { select: { id: true, title: true } },
          nationality: true,
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit) || 1,
    };
  }

  async markPcecCleared(candidateId: string) {
    return prisma.candidate.update({
      where: { id: candidateId },
      data: { isPcecCleared: true },
    });
  }

  async getCandidatesByDepartmentAndDivisionScope(
    departmentId: string,
    divisionCodes: string[],
    lobCodes: string[],
  ) {
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        departmentId: departmentId, // ⚠ must exist in schema
        divisionCode: { in: divisionCodes },
        ...(lobCodes.length > 0 && {
          subdivisionCode: { in: lobCodes },
        }),
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        workEmail: true,
        designation: true,
        departmentId: true,
        divisionCode: true,
        subdivisionCode: true,
        createdAt: true,
      },
    });
  }

  async getVisaImmigrationByVisaImmigrationId(id: string) {
    return prisma.candidateVisaImmigration.findUnique({
      where: { id },
      select: {
        id: true,
        relationWithCandidate: true,
        passportFullName: true,
        passportNumber: true,
      },
    });
  }

  /** Candidates who uploaded ENTRY_VISA_EMBASSY_STAMP, scoped by division product/lob codes. */
  async getCandidatesWithEntryVisaEmbassyStampByScope(
    productCodes: string[],
    lobCodes: string[],
  ) {
    const validProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const validLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    if (!validProductCodes.length) return [];

    const scopeWhere =
      validLobCodes.length > 0
        ? {
          divisionCode: { in: validProductCodes },
          OR: [
            { subdivisionCode: { in: validLobCodes } },
            { subdivisionCode: null },
          ],
        }
        : { divisionCode: { in: validProductCodes } };

    return prisma.candidate.findMany({
      where: {
        ...scopeWhere,
        isDeleted: false,
        documents: {
          some: {
            documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
            visaImmigrationId: null,
          },
        },
      },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        positionAppliedFor: true,
        designation: { select: { id: true, title: true } },
        divisionCode: true,
        subdivisionCode: true,
        isExpat: true,
        documents: {
          where: { documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP },
          select: {
            id: true,
            documentType: true,
            fileName: true,
            fileKey: true,
            isApproved: true,
            isRejected: true,
            visaImmigrationId: true,
            uploadedAt: true,
          },
        },
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
          },
        },
      },
    });
  }

  /** Approve all ENTRY_VISA_EMBASSY_STAMP documents for a candidate (own + dependents). */
  async approveEntryVisaEmbassyStamp(candidateId: string) {
    return prisma.candidateDocument.updateMany({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
      },
      data: { isApproved: true, isRejected: false },
    });
  }

  /** Reject all ENTRY_VISA_EMBASSY_STAMP documents for a candidate (own + dependents). */
  async rejectEntryVisaEmbassyStamp(candidateId: string) {
    return prisma.candidateDocument.updateMany({
      where: {
        candidateId,
        documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP,
      },
      data: { isRejected: true, isApproved: false },
    });
  }

  async getExecutiveSidebarCounts() {
    const [invitationLetters, rvPendingCandidates, rvPendingEmployees] = await Promise.all([
      prisma.candidate.count({
        where: {
          isDeleted: false,
          isLeVisaIssued: true,
          documents: {
            some: {
              documentType: DOCUMENT_TYPES.INVITATION_LETTER,
              isApproved: false,
            },
          },
        },
      }),
      prisma.candidate.count({
        where: {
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
        },
      }),
      prisma.employee.count({
        where: {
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
        },
      }),
    ]);

    return {
      invitationLetters,
      rvPending: rvPendingCandidates + rvPendingEmployees,
    };
  }

  /** Candidates eligible for LE reapply:
   *  - landingEndorsementIssuedDate is set on any visa immigration record (SELF or dependant)
   *  - arrivalDateToSriLanka is null (haven't arrived yet)
   *  - Days since issue >= 30 for LE entry type, >= 90 for ENTRY_VISA / POEA
   *  Returns all visa immigration records so matching dependants can be identified.
   */
  async getLeReapplyCandidatesByScope(
    productCodes: string[],
    lobCodes: string[],
    opts: { page: number; limit: number; search?: string },
  ) {
    const validProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const validLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    if (!validProductCodes.length) return { candidates: [], totalCount: 0 };

    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const ninetyDaysAgo = new Date(now);
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const where: Prisma.CandidateWhereInput = {
      isDeleted: false,
      divisionCode: { in: validProductCodes },
      ...(validLobCodes.length > 0 ? { subdivisionCode: { in: validLobCodes } } : {}),
      NOT: {
        candidateEvents: {
          some: {
            eventType: "LE_REAPPLY",
            status: { in: ["PENDING", "IN_APPROVAL", "REJECTED"] },
          },
        },
      },
      AND: [
        ...(opts.search?.trim()
          ? [
            {
              OR: [
                { fullName: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
                { email: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
                { employeeNo: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
                { nicOrPassport: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
                { divisionCode: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
                { subdivisionCode: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
              ],
            },
          ]
          : []),
        {
          OR: [
            {
              entryType: "LE",
              visaImmigration: {
                some: {
                  landingEndorsementIssuedDate: { not: null, lte: thirtyDaysAgo },
                  arrivalDateToSriLanka: null,
                  isHcuCleared: false,
                },
              },
            },
            {
              entryType: { in: ["ENTRY_VISA", "POEA"] },
              visaImmigration: {
                some: {
                  landingEndorsementIssuedDate: { not: null, lte: ninetyDaysAgo },
                  arrivalDateToSriLanka: null,
                  isHcuCleared: false,
                },
              },
            },
          ],
        },
      ],
    };

    const skip = (opts.page - 1) * opts.limit;

    const select = {
      id: true,
      fullName: true,
      employeeId: true,
      employeeNo: true,
      email: true,
      contactNumber: true,
      positionAppliedFor: true,
      divisionCode: true,
      subdivisionCode: true,
      entryType: true,
      isExpat: true,
      nationality: true,
      commencementDate: true,
      createdAt: true,
      visaImmigration: {
        select: {
          id: true,
          relationWithCandidate: true,
          passportFullName: true,
          passportNumber: true,
          passportNationality: true,
          landingEndorsementIssuedDate: true,
          landingEndorsementReissuedDate: true,
          landingEndorsementType: true,
          arrivalDateToSriLanka: true,
        },
      },
    };

    const [candidates, totalCount] = await prisma.$transaction([
      prisma.candidate.findMany({ where, select, orderBy: { createdAt: "desc" }, skip, take: opts.limit }),
      prisma.candidate.count({ where }),
    ]);

    return { candidates, totalCount };
  }

  async approvePcecCoverLetterDocuments(candidateId: string): Promise<void> {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          select: { id: true },
        },
      },
    });

    if (!candidate) return;

    const now = new Date();

    // Approve candidate's own PCEC_COVER_LETTER document if not yet approved
    await prisma.candidateDocument.updateMany({
      where: {
        candidateId,
        visaImmigrationId: null,
        documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
        isApproved: false,
      },
      data: { isApproved: true, approvedAt: now },
    });

    // Approve dependents' PCEC_COVER_LETTER documents if not yet approved
    // const dependentIds = candidate.visaImmigration.map((vi) => vi.id);
    // if (dependentIds.length > 0) {
    //   await prisma.candidateDocument.updateMany({
    //     where: {
    //       candidateId,
    //       visaImmigrationId: { in: dependentIds },
    //       documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
    //       isApproved: false,
    //     },
    //     data: { isApproved: true, approvedAt: now },
    //   });
    // }
  }


  async markPcecCoverLetterAsHold(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = getPrismaClient(tx);

    const candidate = await client.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          select: { id: true },
        },
      },
    });

    if (!candidate) return;

    // Candidate's own document
    await client.candidateDocument.updateMany({
      where: {
        candidateId,
        visaImmigrationId: null,
        documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
        isHold: false,
      },
      data: {
        isHold: true,
      },
    });

    // Dependents' documents
    // const dependentIds = candidate.visaImmigration.map((vi) => vi.id);

    // if (dependentIds.length > 0) {
    //   await client.candidateDocument.updateMany({
    //     where: {
    //       candidateId,
    //       visaImmigrationId: { in: dependentIds },
    //       documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
    //       isHold: false,
    //     },
    //     data: {
    //       isHold: true,
    //     },
    //   });
    // }
  }


  async resumePcecCoverLetter(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = getPrismaClient(tx);

    const candidate = await client.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } },
          select: { id: true },
        },
      },
    });

    if (!candidate) return;

    // Resume candidate's own document
    await client.candidateDocument.updateMany({
      where: {
        candidateId,
        visaImmigrationId: null,
        documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
        isHold: true,
      },
      data: {
        isHold: false,
      },
    });

    // Resume dependents' documents
    // const dependentIds = candidate.visaImmigration.map((vi) => vi.id);

    // if (dependentIds.length > 0) {
    //   await client.candidateDocument.updateMany({
    //     where: {
    //       candidateId,
    //       visaImmigrationId: { in: dependentIds },
    //       documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
    //       isHold: true,
    //     },
    //     data: {
    //       isHold: false,
    //     },
    //   });
    // }
  }

  /** Candidates in a division scope with the fields the dashboard stats need. */
  async getCandidatesForDashboardStats(
    productCodes: string[],
    lobCodes: string[],
  ) {
    if (productCodes.length === 0) return [];
    return prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        ...(lobCodes.length > 0 && { subdivisionCode: { in: lobCodes } }),
      },
      select: { id: true, createdAt: true },
    });
  }

  /** Creation time of every employee (same set as the employee list total). */
  async getAllEmployeesForDashboardStats() {
    return prisma.employee.findMany({
      where: { isDeleted: false },
      select: { id: true, createdAt: true },
    });
  }

  /** Approval times of the police clearances (own + dependants') of the given
   *  candidates — to date when their clearance became complete. */
  async getPoliceClearanceApprovalsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return { own: [], dependants: [], dependantDocs: [] };
    const [own, dependants] = await Promise.all([
      prisma.candidateDocument.findMany({
        where: {
          candidateId: { in: candidateIds },
          documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
          visaImmigrationId: null,
          isApproved: true,
        },
        select: { candidateId: true, approvedAt: true },
      }),
      prisma.candidateVisaImmigration.findMany({
        where: {
          candidateId: { in: candidateIds },
          relationWithCandidate: { not: "SELF" },
        },
        select: { id: true, candidateId: true },
      }),
    ]);
    const dependantDocs = dependants.length
      ? await prisma.candidateDocument.findMany({
          where: {
            documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
            visaImmigrationId: { in: dependants.map((d) => d.id) },
            isApproved: true,
          },
          select: { visaImmigrationId: true, approvedAt: true },
        })
      : [];
    return { own, dependants, dependantDocs };
  }

  /** Creation time and entry type of the given (non-deleted) candidates. */
  async getCandidatesCreatedAtByIds(ids: string[]) {
    if (ids.length === 0) return [];
    return prisma.candidate.findMany({
      where: { id: { in: ids }, isDeleted: false },
      select: { id: true, createdAt: true, entryType: true },
    });
  }

  /** Employee records (employee id == candidate id) with the dates that bound
   *  when each was active: created on activation, `dateOfInactive` (last working
   *  day) on exit. `updatedAt` covers exits that saved no `dateOfInactive`. */
  async getEmployeeActivityForDashboardStats(ids: string[]) {
    if (ids.length === 0) return [];
    return prisma.employee.findMany({
      where: { id: { in: ids }, isDeleted: false },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        activeCarder: true,
        dateOfInactive: true,
      },
    });
  }

  /** Approval time of each employee's general employment contract (employee id ==
   *  candidate id). Used as the end of "in progress" for EXPAT forms that were
   *  marked APPROVED by the contract approval rather than by the last workflow step. */
  async getGeneralContractApprovedAtByIds(ids: string[]) {
    if (ids.length === 0) return [];
    return prisma.employeeDocument.findMany({
      where: {
        employeeId: { in: ids },
        documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        approvedAt: { not: null },
      },
      select: { employeeId: true, approvedAt: true },
    });
  }

  /** CandidateDocument rows (own documents, not dependants') of the given
   *  types across many candidates in one query — used to batch-compute each
   *  candidate's onboarding timeline stage for list-page stage filters. */
  async getCandidateDocumentsByTypesAndIds(candidateIds: string[], documentTypes: string[]) {
    if (candidateIds.length === 0 || documentTypes.length === 0) return [];
    return prisma.candidateDocument.findMany({
      where: {
        candidateId: { in: candidateIds },
        visaImmigrationId: null,
        documentType: { in: documentTypes },
      },
      select: {
        candidateId: true,
        documentType: true,
        isApproved: true,
        uploadedAt: true,
        approvedAt: true,
      },
    });
  }

  /** CandidateJoiningConfirmation rows for many candidates in one query —
   *  used to batch-compute each candidate's onboarding timeline stage. */
  async getJoiningConfirmationsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.candidateJoiningConfirmation.findMany({
      where: { candidateId: { in: candidateIds } },
    });
  }

  /** Self (non-dependant) CandidateVisaImmigration rows for many candidates
   *  in one query — used to batch-compute onboarding timeline stages for
   *  list-page stage filters. A candidate whose only visaImmigration rows are
   *  dependants' (no SELF/null row) resolves to no self record here, unlike
   *  getCandidateById's single-candidate lookup which falls back to the first
   *  dependant row in that rare case — acceptable for a filter dropdown. */
  async getSelfVisaImmigrationByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.candidateVisaImmigration.findMany({
      where: {
        candidateId: { in: candidateIds },
        OR: [{ relationWithCandidate: null }, { relationWithCandidate: "SELF" }],
      },
    });
  }

  /** Candidate fields needed to compute onboarding timeline stages for stage filters. */
  async getCandidatesForOnboardingStageByIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.candidate.findMany({
      where: { id: { in: candidateIds }, isDeleted: false },
      select: {
        id: true,
        isExpat: true,
        createdAt: true,
        divisionErMarkJoined: true,
        onBoardingReviewerConfirmed: true,
        joiningDate: true,
        inductionDate: true,
        inductionBooked: true,
        inductionBookedDate: true,
        inductionCompleted: true,
        isPassportHandOvered: true,
        flightNumber: true,
        departureDateTime: true,
        arrivalDateTime: true,
      },
    });
  }
}
