import { CentralEmployee, Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class CentralEmployeeRepository extends BaseRepository<CentralEmployee> {
  /* -------------------------------------------------------------------------- */
  /*                                CREATE                                      */
  /* -------------------------------------------------------------------------- */

  async create(
    data: Prisma.CentralEmployeeCreateInput,
    options?: { includeRelations?: boolean },
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.create({
      data,
      include: options?.includeRelations ? this.defaultIncludes() : undefined,
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                FIND                                        */
  /* -------------------------------------------------------------------------- */

  async findById(id: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.findUnique({
      where: { id },
      include: this.defaultIncludes(),
    });
  }

  async findByEmployeeId(employeeId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.findUnique({
      where: { employeeId },
    });
  }

  async findByEmployeeNo(employeeNo: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.findUnique({
      where: { employeeNo },
    });
  }

  async findByEmail(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.findUnique({
      where: { email },
    });
  }

  async findByNicOrPassport(nicOrPassport: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.findUnique({
      where: { nicOrPassport },
    });
  }

  async findByTinNumber(tinNumber: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.findUnique({
      where: { tinNumber },
    });
  }

  async findByContactNumber(contactNumber: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.findUnique({
      where: { contactNumber },
    });
  }

  async findAll(params?: {
    skip?: number;
    take?: number;
    where?: Prisma.CentralEmployeeWhereInput;
    orderBy?: Prisma.CentralEmployeeOrderByWithRelationInput;
  }) {
    const { skip, take, where, orderBy } = params || {};
    return prisma.centralEmployee.findMany({
      skip,
      take,
      where,
      orderBy,
      include: this.defaultIncludes(),
    });
  }

  async findAllPaginated(
    page: number,
    limit: number,
    where?: Prisma.CentralEmployeeWhereInput,
    orderBy?: Prisma.CentralEmployeeOrderByWithRelationInput
  ) {
    const skip = (page - 1) * limit;

    const [items, totalCount] = await Promise.all([
      prisma.centralEmployee.findMany({
        skip,
        take: limit,
        where,
        orderBy: orderBy || { createdAt: "desc" },
        include: {
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, title: true } },
        },
      }),
      prisma.centralEmployee.count({ where }),
    ]);

    return { items, totalCount };
  }

  /* -------------------------------------------------------------------------- */
  /*                                UPDATE                                      */
  /* -------------------------------------------------------------------------- */

  async update(
    id: string,
    data: Prisma.CentralEmployeeUpdateInput,
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.update({
      where: { id },
      data,
      include: this.defaultIncludes(),
    });
  }

  async updateEmployeeStatus(
    id: string,
    employeeStatus: "ACTIVE" | "INACTIVE" | "TERMINATED" | "ONBOARDING",
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployee.update({
      where: { id },
      data: { employeeStatus },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                DELETE                                      */
  /* -------------------------------------------------------------------------- */

  async delete(id: string) {
    return prisma.centralEmployee.delete({
      where: { id },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                           NESTED HELPERS                                   */
  /* -------------------------------------------------------------------------- */

  async addEmergencyContact(
    employeeId: string,
    data: Prisma.CentralEmployeeEmergencyContactCreateInput
  ) {
    return prisma.centralEmployeeEmergencyContact.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addLanguageSkill(
    employeeId: string,
    data: Prisma.CentralEmployeeLanguageSkillCreateInput
  ) {
    return prisma.centralEmployeeLanguageSkill.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addComputerSkill(
    employeeId: string,
    data: Prisma.CentralEmployeeComputerSkillCreateInput
  ) {
    return prisma.centralEmployeeComputerSkill.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addDocument(
    employeeId: string,
    data: Omit<Prisma.CentralEmployeeDocumentCreateInput, "employee">,
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployeeDocument.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addManyDocuments(
    employeeId: string,
    data: Omit<Prisma.CentralEmployeeDocumentCreateInput, "employee">[],
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    const cleanData = data.map((doc) => {
      const { employee: _employee, ...rest } = doc as any;
      return {
        ...rest,
        employeeId,
      };
    });

    return client.centralEmployeeDocument.createMany({
      data: cleanData,
    });
  }

  async getDocumentsByEmployeeId(employeeId: string) {
    return prisma.centralEmployeeDocument.findMany({
      where: { employeeId },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async getDocumentById(documentId: string) {
    return prisma.centralEmployeeDocument.findUnique({
      where: { id: documentId },
    });
  }

  async updateDocument(
    documentId: string,
    data: Prisma.CentralEmployeeDocumentUpdateInput
  ) {
    return prisma.centralEmployeeDocument.update({
      where: { id: documentId },
      data,
    });
  }

  async deleteDocument(documentId: string) {
    return prisma.centralEmployeeDocument.delete({
      where: { id: documentId },
    });
  }

  async addAllowance(
    employeeId: string,
    data: Prisma.CentralEmployeeAllowanceCreateInput,
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployeeAllowance.create({
      data: {
        ...data,
        employee: { connect: { id: employeeId } },
      },
    });
  }

  async addVariablePay(
    employeeId: string,
    data: Prisma.CentralEmployeeVariablePayCreateInput,
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployeeVariablePay.create({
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
    return prisma.centralEmployeeVisaImmigration.findMany({
      where: { employeeId },
      include: {
        previousPassports: true,
        previousResidenceVisas: true,
      },
    });
  }

  async findVisaImmigrationByPassportNumber(
    passportNumber: string,
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployeeVisaImmigration.findUnique({
      where: { passportNumber },
    });
  }

  async findVisaImmigrationByResidenceVisaNumber(
    residenceVisaNumber: string,
    tx?: Prisma.TransactionClient
  ) {
    const client = getPrismaClient(tx);
    return client.centralEmployeeVisaImmigration.findUnique({
      where: { residenceVisaNumber },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                            COUNTS & STATS                                  */
  /* -------------------------------------------------------------------------- */

  async countAll(where?: Prisma.CentralEmployeeWhereInput) {
    return prisma.centralEmployee.count({ where });
  }

  async getStatsByStatus() {
    const [total, active, inactive, terminated, onboarding, expat] =
      await Promise.all([
        prisma.centralEmployee.count(),
        prisma.centralEmployee.count({ where: { employeeStatus: "ACTIVE" } }),
        prisma.centralEmployee.count({ where: { employeeStatus: "INACTIVE" } }),
        prisma.centralEmployee.count({ where: { employeeStatus: "TERMINATED" } }),
        prisma.centralEmployee.count({ where: { employeeStatus: "ONBOARDING" } }),
        prisma.centralEmployee.count({ where: { isExpat: true } }),
      ]);

    return { total, active, inactive, terminated, onboarding, expat };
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
    };
  }
}