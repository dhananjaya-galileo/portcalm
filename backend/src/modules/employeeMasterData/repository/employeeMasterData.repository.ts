import { Employee, Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { ConfigRepository } from "../../config/repository/config.repository";

export class EmployeeMasterDataRepository extends BaseRepository<Employee> {
  private configRepository = new ConfigRepository();


  /* -------------------------------------------------------------------------- */
  /*                                CREATE                                      */
  /* -------------------------------------------------------------------------- */

  async create(
    data: Prisma.EmployeeCreateInput,
    options?: { includeRelations?: boolean },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.create({
      data,
      include: options?.includeRelations ? this.defaultIncludes() : undefined,
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                FIND                                        */
  /* -------------------------------------------------------------------------- */

  async findById(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { id, isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  async findByCandidateId(candidateId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { candidateId, isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  async findVisaImmigrationByEmployeeId(employeeId: string) {
    return prisma.employeeVisaImmigration.findFirst({
      where: { employeeId, relationWithCandidate: "SELF" },
    });
  }

  /** Self (non-dependant) EmployeeVisaImmigration rows for many employees
   *  (employee id == candidate id) in one query. Used to batch-compute
   *  onboarding timeline stages for list-page stage filters. */
  async findVisaImmigrationByEmployeeIds(employeeIds: string[]) {
    if (employeeIds.length === 0) return [];
    return prisma.employeeVisaImmigration.findMany({
      where: { employeeId: { in: employeeIds }, relationWithCandidate: "SELF" },
    });
  }

  async findByEmployeeId(employeeId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  async findByEmployeeNo(employeeNo: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employee.findMany({
      where: { employeeNo, isDeleted: false },
    });
  }

  async findByEmail(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { email, isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  async findByNicOrPassport(
    nicOrPassport: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { nicOrPassport, isDeleted: false },
    });
  }

  async findByTinNumber(
    tinNumber?: string | null,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { tinNumber: tinNumber ?? undefined, isDeleted: false },
    });
  }

  async findByContactNumber(
    contactNumber: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { contactNumber, isDeleted: false },
    });
  }

  /** Lightweight lookup used to enrich candidate/offer views with the confirmed employee's joining date. */
  async findJoiningDatesByIds(ids: string[]) {
    if (ids.length === 0) return [];
    return prisma.employee.findMany({
      where: { id: { in: ids }, isDeleted: false },
      select: { id: true, joiningDate: true },
    });
  }

  async findAll(params?: {
    skip?: number;
    take?: number;
    where?: Prisma.EmployeeWhereInput;
    orderBy?: Prisma.EmployeeOrderByWithRelationInput;
  }) {
    const { skip, take, where, orderBy } = params || {};
    return prisma.employee.findMany({
      skip,
      take,
      where: { ...where, isDeleted: false },
      orderBy,
      include: this.defaultIncludes(),
    });
  }

  async findVisaImmigrationById(id: string) {
    return prisma.employeeVisaImmigration.findUnique({
      where: { id },
      include: { employee: true },
    });
  }

  async findAllPaginated(
    page: number,
    limit: number,
    where?: Prisma.EmployeeWhereInput,
    orderBy?: Prisma.EmployeeOrderByWithRelationInput,
  ) {
    const skip = (page - 1) * limit;

    const [items, totalCount] = await Promise.all([
      prisma.employee.findMany({
        skip,
        take: limit,
        where: { ...where, isDeleted: false },
        orderBy: orderBy || { createdAt: "desc" },
        include: {
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, title: true } },
        },
      }),
      prisma.employee.count({ where: { ...where, isDeleted: false } }),
    ]);

    return { items, totalCount };
  }

  /** List view: returns only minimal fields for the employee table. Full data via getById. */
  async findAllPaginatedForList(
    page: number,
    limit: number,
    where?: Prisma.EmployeeWhereInput,
    orderBy?: Prisma.EmployeeOrderByWithRelationInput,
  ) {
    const skip = (page - 1) * limit;

    const [items, totalCount] = await Promise.all([
      prisma.employee.findMany({
        skip,
        take: limit,
        where: { ...where, isDeleted: false },
        orderBy: orderBy || { createdAt: "desc" },
        select: {
          id: true,
          fullName: true,
          nameWithInitials: true,
          employeeId: true,
          employeeNo: true,
          nicOrPassport: true,
          bankAccountNumber: true,
          email: true,
          contactNumber: true,
          employmentStatus: true,
          isExpat: true,
          activeCarder: true,
          divisionCode: true,
          subdivisionCode: true,
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, title: true } },
          allowances: { select: { id: true, allowanceType: true, amount: true, currencyType: true } },
          variablePays: { select: { id: true, variableType: true, amount: true, currencyType: true } },
        },
      }),
      prisma.employee.count({ where: { ...where, isDeleted: false } }),
    ]);

    return { items, totalCount };
  }

  async getAllByDivisionCode(divisionCode: string) {
    return prisma.employee.findMany({
      where: { divisionCode, isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  async getEmailsByDivisionCode(divisionCode: string): Promise<string[]> {
    const employees = await prisma.employee.findMany({
      where: { divisionCode, isDeleted: false },
      select: { email: true },
    });
    return employees.map((e) => e.email);
  }

  async getAllByDivisionAndSubdivision(
    divisionCode: string,
    subdivisionCode: string,
  ) {
    return prisma.employee.findMany({
      where: { divisionCode, subdivisionCode, isDeleted: false },
      include: this.defaultIncludes(),
    });
  }

  async getDistinctDivisionCodes(
    where?: Prisma.EmployeeWhereInput,
  ): Promise<string[]> {
    const rows = await prisma.employee.groupBy({
      by: ["divisionCode"],
      where: { ...where, isDeleted: false },
      orderBy: { divisionCode: "asc" },
    });
    return rows.map((r) => r.divisionCode).filter((v): v is string => !!v);
  }

  async getDistinctSubdivisionCodes(
    where?: Prisma.EmployeeWhereInput,
  ): Promise<string[]> {
    const rows = await prisma.employee.groupBy({
      by: ["subdivisionCode"],
      where: { ...where, isDeleted: false },
      orderBy: { subdivisionCode: "asc" },
    });
    return rows.map((r) => r.subdivisionCode).filter((v): v is string => !!v);
  }

  async getDistinctNationalities(
    where?: Prisma.EmployeeWhereInput,
  ): Promise<string[]> {
    const rows = await prisma.employee.groupBy({
      by: ["nationality"],
      where: { ...where, isDeleted: false },
      orderBy: { nationality: "asc" },
    });
    return rows.map((r) => r.nationality).filter((v): v is string => !!v);
  }

  /* -------------------------------------------------------------------------- */
  /*                                UPDATE                                      */
  /* -------------------------------------------------------------------------- */

  async updateDependantVisaImmigrations(
    employeeId: string,
    data: Prisma.EmployeeVisaImmigrationUpdateManyMutationInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeVisaImmigration.updateMany({
      where: { employeeId, relationWithCandidate: { not: "SELF" } },
      data,
    });
  }

  async update(
    id: string,
    data: Prisma.EmployeeUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.update({
      where: { id, isDeleted: false },
      data,
      include: this.defaultIncludes(),
    });
  }

  async updateContractEndDate(
    id: string,
    previousContractEndDate: Date,
    contractEndDate: Date,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.update({
      where: { id },
      data: {
        previousContractEndDate,
        contractEndDate,
        hcuAppointmentConfirm: false,
        isHcuCleared: false,
        isPassportCollected: false,
        isPassportHandOvered: false,
        isPcecCleared: false,
        isRvIssued: false,
        pcecReferenceNumber: null,
        requestNumber: null,
      },
    });
  }

  async resetVisaImmigrationForRvExtension(
    id: string,
    visaUpdate: {
      residenceVisaApplicationType?: string | null;
      residenceVisaValidityPeriod?: string | null;
      residenceVisaExpiryDate?: Date | null;
    },
    isSelf: boolean,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeVisaImmigration.update({
      where: { id },
      data: {
        // Only null health check fields for the SELF record;
        // dependents retain their completed health check status.
        ...(isSelf && {
          healthCheckAppointment: null,
          healthCheckAppointmentTime: null,
          healthCheckPassedDate: null,
          healthCheckResultStatus: null,
          hcuAppointmentConfirm: false,
          isHcuCleared: false,
          residenceVisaPaymentDate: null,
        }),

        residenceVisaIssuedDate: null,
        residenceVisaNumber: null,
        isPassportCollected: false,
        isPassportHandOvered: false,
        isPcecCleared: false,
        isRvIssued: false,
        pcecReferenceNumber: null,
        requestNumber: null,
        passportDieSubmissionDate: null,
        // Balance period dates belong to the visa year that is ending
        balancePeriodPassportSubmissionDate: null,
        balancePeriodDieSubmissionDate: null,
        residenceVisaApplicationType:
          (visaUpdate.residenceVisaApplicationType ?? null) as any,
        residenceVisaValidityPeriod:
          visaUpdate.residenceVisaValidityPeriod ?? null,
        residenceVisaExpiryDate: visaUpdate.residenceVisaExpiryDate ?? null,
      },
    });
  }

  async updateVisaImmigration(
    id: string,
    data: Prisma.EmployeeVisaImmigrationUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeVisaImmigration.update({
      where: { id },
      data,
    });
  }

  async updateEmploymentStatus(
    id: string,
    employmentStatus: "PROBATION" | "CONFIRMED" | "PIP" | "NOT_CONFIRMED" | "RESIGNED" | "TERMINATED" | "DISCONTINUED",
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employee.update({
      where: { id },
      data: { employmentStatus },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                DELETE                                      */
  /* -------------------------------------------------------------------------- */

  async softDelete(id: string, email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const [employee] = await Promise.all([
      client.employee.update({
        where: { id },
        data: { isDeleted: true },
      }),
      client.user.updateMany({
        where: { email },
        data: { isActive: false },
      }),
    ]);
    return employee;
  }

  async restore(id: string, email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const [employee] = await Promise.all([
      client.employee.update({
        where: { id },
        data: { isDeleted: false },
      }),
      client.user.updateMany({
        where: { email },
        data: { isActive: true },
      }),
    ]);
    return employee;
  }

  async findDeleted(params: {
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const take = Math.min(100, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * take;

    const where: Prisma.EmployeeWhereInput = { isDeleted: true };

    if (params.search?.trim()) {
      const s = params.search.trim();
      where.OR = [
        { fullName: { contains: s, mode: "insensitive" } },
        { nameWithInitials: { contains: s, mode: "insensitive" } },
        { email: { contains: s, mode: "insensitive" } },
        { employeeId: { contains: s, mode: "insensitive" } },
        { employeeNo: { contains: s, mode: "insensitive" } },
        { nicOrPassport: { contains: s, mode: "insensitive" } },
      ];
    }

    const [employees, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          employeeId: true,
          fullName: true,
          nameWithInitials: true,
          email: true,
          contactNumber: true,
          divisionCode: true,
          subdivisionCode: true,
          nationality: true,
          isExpat: true,
          employmentStatus: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.employee.count({ where }),
    ]);

    return {
      data: employees,
      pagination: { total, page, limit: take, totalPages: Math.ceil(total / take) },
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                           NESTED HELPERS                                   */
  /* -------------------------------------------------------------------------- */

  async addEmergencyContact(
    employeeId: string,
    data: Prisma.EmployeeEmergencyContactCreateInput,
  ) {
    return prisma.employeeEmergencyContact.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addLanguageSkill(
    employeeId: string,
    data: Prisma.EmployeeLanguageSkillCreateInput,
  ) {
    return prisma.employeeLanguageSkill.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addComputerSkill(
    employeeId: string,
    data: Prisma.EmployeeComputerSkillCreateInput,
  ) {
    return prisma.employeeComputerSkill.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async updateEmployeeRequestNo(employeeId: string) {
    // Shared sequence with candidates (src/modules/config) — one counter that
    // always advances on request letter generation, editable via /config/REQUEST_NUMBER.
    const nextNo = await this.configRepository.getNextRequestNo();

    return prisma.employee.update({
      where: { id: employeeId },
      data: { requestNumber: nextNo },
    });
  }

  async addDocument(
    employeeId: string,
    data: Prisma.EmployeeDocumentCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeDocument.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addEmployeeDocument(
    employeeId: string,
    payload: {
      documentType: string;
      fileName: string;
      fileKey: string;
      fileSize?: number;
      mimeType?: string;
      notes?: string;
      isApproved?: boolean;
      approvedBy?: string;
      contractEndDate?: Date;
    },
    visaImmigrationId?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    // Check if employee exists
    const employee = await client.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
    });

    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    const isApproved = payload?.isApproved ? payload.isApproved : false;
    const approvedBy = payload?.approvedBy ? payload.approvedBy : null;
    const approvedAt = isApproved && approvedBy ? new Date() : null;

    // Create or update document
    const document = await client.employeeDocument.upsert({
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
        ...(payload.contractEndDate !== undefined && {
          contractEndDate: payload.contractEndDate,
        }),
      },
      create: {
        employeeId,
        documentType: payload.documentType,
        fileName: payload.fileName,
        fileKey: payload.fileKey,
        fileSize: payload.fileSize,
        mimeType: payload.mimeType,
        notes: payload.notes,
        isApproved: false,
        visaImmigrationId,
        ...(payload.contractEndDate !== undefined && {
          contractEndDate: payload.contractEndDate,
        }),
      },
    });

    return document;
  }

  async addManyDocuments(
    employeeId: string,
    data: Omit<Prisma.EmployeeDocumentCreateInput, "employee">[],
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const cleanData = data.map((doc) => {
      const { employee: _employee, ...rest } = doc as any;
      return {
        ...rest,
        employeeId,
      };
    });

    return client.employeeDocument.createMany({
      data: cleanData,
    });
  }

  async getDocumentsByEmployeeId(employeeId: string) {
    return prisma.employeeDocument.findMany({
      where: { employeeId },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async getDocumentById(documentId: string) {
    return prisma.employeeDocument.findUnique({
      where: { id: documentId },
    });
  }

  async findDocumentByDocTypeAndEmployeeId(
    documentType: string,
    employeeId: string,
  ) {
    return prisma.employeeDocument.findFirst({
      where: { documentType, employeeId },
    });
  }

  /** EmployeeDocument rows of the given types across many employees (employee
   *  id == candidate id) in one query — used to batch-compute each
   *  candidate's onboarding timeline stage for list-page stage filters. */
  async getDocumentsByTypesAndEmployeeIds(employeeIds: string[], documentTypes: string[]) {
    if (employeeIds.length === 0 || documentTypes.length === 0) return [];
    return prisma.employeeDocument.findMany({
      where: {
        employeeId: { in: employeeIds },
        documentType: { in: documentTypes },
      },
      select: {
        employeeId: true,
        documentType: true,
        isApproved: true,
        uploadedAt: true,
        approvedAt: true,
      },
    });
  }

  async findDocumentByTypeAndContractEndDate(
    employeeId: string,
    documentType: string,
    contractEndDate: Date | null | undefined,
  ) {
    return prisma.employeeDocument.findFirst({
      where: {
        employeeId,
        documentType,
        contractEndDate: contractEndDate ?? null,
      },
    });
  }

  /** All documents of a type for a contract end date (with upload time). */
  async findDocumentsByTypeAndContractEndDate(
    employeeId: string,
    documentType: string,
    contractEndDate: Date | null | undefined,
  ) {
    return prisma.employeeDocument.findMany({
      where: {
        employeeId,
        documentType,
        contractEndDate: contractEndDate ?? null,
      },
      select: { fileKey: true, contractEndDate: true, uploadedAt: true },
    });
  }

  async updateDocument(
    documentId: string,
    data: Prisma.EmployeeDocumentUpdateInput,
  ) {
    return prisma.employeeDocument.update({
      where: { id: documentId },
      data,
    });
  }

  async deleteDocument(documentId: string) {
    return prisma.employeeDocument.delete({
      where: { id: documentId },
    });
  }

  async addAllowance(
    employeeId: string,
    data: Prisma.EmployeeAllowanceCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeAllowance.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async upsertConveyanceAllowance(employeeId: string, amount: string, tx?: Prisma.TransactionClient) {
    return this.upsertAllowance(employeeId, "CONVEYANCE", amount, tx);
  }

  async upsertAllowance(employeeId: string, allowanceType: string, amount: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const existing = await client.employeeAllowance.findFirst({
      where: { employeeId, allowanceType },
    });
    if (existing) {
      return client.employeeAllowance.update({
        where: { id: existing.id },
        data: { amount },
      });
    }
    return client.employeeAllowance.create({
      data: { employeeId, allowanceType, amount, currencyType: "USD" },
    });
  }

  async deleteAllowance(employeeId: string, allowanceType: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employeeAllowance.deleteMany({
      where: { employeeId, allowanceType },
    });
  }

  async deleteVariablePay(employeeId: string, variableType: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employeeVariablePay.deleteMany({
      where: { employeeId, variableType: variableType as any },
    });
  }

  async upsertVariablePay(employeeId: string, variableType: string, amount: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const existing = await client.employeeVariablePay.findFirst({
      where: { employeeId, variableType: variableType as any },
    });
    if (existing) {
      return client.employeeVariablePay.update({
        where: { id: existing.id },
        data: { amount },
      });
    }
    return client.employeeVariablePay.create({
      data: { employeeId, variableType: variableType as any, amount, currencyType: "USD" },
    });
  }

  async addVariablePay(
    employeeId: string,
    data: Prisma.EmployeeVariablePayCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeVariablePay.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                        VISA IMMIGRATION HELPERS                            */
  /* -------------------------------------------------------------------------- */

  async getVisaImmigrationByEmployeeId(employeeId: string) {
    return prisma.employeeVisaImmigration.findMany({
      where: { employeeId },
      include: {
        previousPassports: true,
        previousResidenceVisas: true,
      },
    });
  }

  async findVisaImmigrationByPassportNumber(
    passportNumber: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeVisaImmigration.findUnique({
      where: { passportNumber },
    });
  }

  async findVisaImmigrationByResidenceVisaNumber(
    residenceVisaNumber: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeVisaImmigration.findUnique({
      where: { residenceVisaNumber },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                            COUNTS & STATS                                  */
  /* -------------------------------------------------------------------------- */

  async countAll(where?: Prisma.EmployeeWhereInput) {
    return prisma.employee.count({ where: { ...where, isDeleted: false } });
  }

  async getStatsByDivision(divisionCode: string) {
    const [total, probation, confirmed, pip, expat] = await Promise.all([
      prisma.employee.count({ where: { divisionCode, isDeleted: false } }),
      prisma.employee.count({
        where: { divisionCode, employmentStatus: "PROBATION", isDeleted: false },
      }),
      prisma.employee.count({
        where: { divisionCode, employmentStatus: "CONFIRMED", isDeleted: false },
      }),
      prisma.employee.count({
        where: { divisionCode, employmentStatus: "PIP", isDeleted: false },
      }),
      prisma.employee.count({ where: { divisionCode, isExpat: true, isDeleted: false } }),
    ]);

    return { total, probation, confirmed, pip, expat };
  }

  /* -------------------------------------------------------------------------- */
  /*                        RV VISA PENDING APPROVAL                           */
  /* -------------------------------------------------------------------------- */

  async getRvVisaIssuedWithPendingApproval(params?: {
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
    } as const;

    if (
      !params ||
      (!params.page && !params.limit && !params.search && !params.designation)
    ) {
      return prisma.employee.findMany({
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

    const where: Prisma.EmployeeWhereInput = {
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
      prisma.employee.findMany({
        where: { ...where, isDeleted: false },
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: selectFields,
      }),
      prisma.employee.count({ where: { ...where, isDeleted: false } }),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                       RV VISA APPROVED RV REQUEST                         */
  /* -------------------------------------------------------------------------- */

  async getRvVisaIssuedWithApprovedRvRequest(params: {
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
    } as const;

    const where: Prisma.EmployeeWhereInput = {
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
      prisma.employee.findMany({
        where: { ...where, isDeleted: false },
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        select: selectFields,
      }),
      prisma.employee.count({ where: { ...where, isDeleted: false } }),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                    SIGNATORY DOCUMENTS (EmployeeDocument)                  */
  /* -------------------------------------------------------------------------- */

  /**
   * Employees with at least one unapproved document of the given types — mirrors
   * CandidateRepository.getCandidatesWithPendingDocumentsByType, used for document types
   * (e.g. General Employment Contract) that live on EmployeeDocument rather than
   * CandidateDocument.
   */
  async getEmployeesWithPendingDocumentsByType(documentTypes: string[]) {
    if (documentTypes.length === 0) return [];
    return prisma.employee.findMany({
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
   * Employees with at least one approved document of the given types — mirrors
   * getEmployeesWithPendingDocumentsByType but for isApproved: true, and also returns
   * approvedBy/approvedAt so the caller can resolve who actually signed it.
   */
  async getEmployeesWithApprovedDocumentsByType(documentTypes: string[]) {
    if (documentTypes.length === 0) return [];
    return prisma.employee.findMany({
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

  /* -------------------------------------------------------------------------- */
  /*                             PRIVATE UTILS                                  */
  /* -------------------------------------------------------------------------- */

  private defaultIncludes() {
    return {
      visaImmigration: {
        include: {
          previousPassports: true,
          previousResidenceVisas: true,
          leHistories: { orderBy: { leIssueDate: "desc" as const } },
          documents: true,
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
      rejoins: { orderBy: { rejoinDate: "desc" as const } },
      internalTransfers: { orderBy: { transferDate: "desc" as const } },
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                      REJOIN / INTERNAL TRANSFER RECORDS                    */
  /* -------------------------------------------------------------------------- */

  async createRejoin(
    data: Prisma.EmployeeRejoinUncheckedCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeRejoin.create({ data });
  }

  async createInternalTransfer(
    data: Prisma.EmployeeInternalTransferUncheckedCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeInternalTransfer.create({ data });
  }

  async findRejoinForEmployee(
    rejoinId: string,
    employeeId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeRejoin.findFirst({
      where: { id: rejoinId, employeeId },
    });
  }

  async findInternalTransferForEmployee(
    transferId: string,
    employeeId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeInternalTransfer.findFirst({
      where: { id: transferId, employeeId },
    });
  }

  async updateRejoin(
    rejoinId: string,
    data: Prisma.EmployeeRejoinUncheckedUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeRejoin.update({ where: { id: rejoinId }, data });
  }

  async updateInternalTransfer(
    transferId: string,
    data: Prisma.EmployeeInternalTransferUncheckedUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeInternalTransfer.update({
      where: { id: transferId },
      data,
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                          LEP / RVP BILLING CHANGES                         */
  /* -------------------------------------------------------------------------- */

  async createPreviousResidenceVisa(
    data: Prisma.EmployeePreviousResidenceVisaUncheckedCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeePreviousResidenceVisa.create({ data });
  }

  async updatePreviousResidenceVisa(
    id: string,
    visaImmigrationId: string,
    data: Prisma.EmployeePreviousResidenceVisaUncheckedUpdateManyInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeePreviousResidenceVisa.updateMany({
      where: { id, visaImmigrationId },
      data,
    });
  }

  async applyLeHistoryChanges(
    employeeId: string,
    visaImmigrationId: string,
    changes: {
      add: string[];
      update: { id: string; leIssueDate: string }[];
      remove: string[];
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const scope = { employeeId, visaImmigrationId };
    if (changes.remove.length) {
      await client.employeeLeHistory.deleteMany({
        where: { ...scope, id: { in: changes.remove } },
      });
    }
    for (const { id, leIssueDate } of changes.update) {
      await client.employeeLeHistory.updateMany({
        where: { ...scope, id },
        data: { leIssueDate: new Date(leIssueDate) },
      });
    }
    if (changes.add.length) {
      await client.employeeLeHistory.createMany({
        data: changes.add.map((leIssueDate) => ({ ...scope, leIssueDate: new Date(leIssueDate) })),
      });
    }
  }

  /* -------------------------------------------------------------------------- */
  /*                           HEALTH CHECK HISTORY                             */
  /* -------------------------------------------------------------------------- */

  // Oldest passed date first: that is the record the ONB billing rule uses.
  async findHealthCheckHistories(employeeId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employeeHealthCheckHistory.findMany({
      where: { employeeId },
      orderBy: { healthCheckPassedDate: { sort: "asc", nulls: "last" } },
    });
  }

  async findHealthCheckHistoryForEmployee(
    historyId: string,
    employeeId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeHealthCheckHistory.findFirst({
      where: { id: historyId, employeeId },
    });
  }

  async hasInitialHealthCheckHistory(employeeId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const initial = await client.employeeHealthCheckHistory.findFirst({
      where: { employeeId, isInitial: true },
      select: { id: true },
    });
    return !!initial;
  }

  async createHealthCheckHistory(
    data: Prisma.EmployeeHealthCheckHistoryUncheckedCreateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeHealthCheckHistory.create({ data });
  }

  async updateHealthCheckHistory(
    historyId: string,
    data: Prisma.EmployeeHealthCheckHistoryUncheckedUpdateInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.employeeHealthCheckHistory.update({
      where: { id: historyId },
      data,
    });
  }


  /* -------------------------------------------------------------------------- */
  /*                             Division/Subdivision Filter             */
  /* -------------------------------------------------------------------------- */


  async getDivisionSubdivisionFilterOptions() {
  const [divisions, subdivisions] = await Promise.all([
    prisma.divisions.findMany({
      where: {
        isActive: true,
      },
      select: {
        id: true,
        companyName: true,
        productCode: true,
      },
      orderBy: {
        companyName: "asc",
      },
    }),

    prisma.subDivisions.findMany({
      where: {
        isActive: true,
      },
      select: {
        divisionId: true,
        lobCode: true,
        lobName: true,
      },
      orderBy: {
        lobName: "asc",
      },
    }),
  ]);

  return {
    divisions: divisions.map((division) => ({
      id: division.id,
      code: division.productCode,
      name: division.companyName,
    })),

    subdivisions: subdivisions.map((subdivision) => ({
      divisionId: subdivision.divisionId,
      code: subdivision.lobCode,
      name: subdivision.lobName,
    })),
  };
}

}
