import { Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { prisma } from "../../../lib/prisma";
import {
  CreateCentralEmployeeInput,
  CreateCentralEmployeeSchema,
  UpdateCentralEmployeeInput,
  UpdateCentralEmployeeSchema,
  UpdateCentralEmployeeStatusSchema,
} from "../dtos/centralEmployee.dto";
import { CentralEmployeeRepository } from "../repository/centralEmployee.repository";
import { S3Service } from "../../../services/s3.service";
import {
  COMMON_REQUIRED_DOCUMENTS,
  EXPAT_REQUIRED_DOCUMENTS,
  LOCAL_REQUIRED_DOCUMENTS,
  FIELD_TO_DOCUMENT_TYPE,
} from "../../../config/documentTypes.config";
import fs from "fs/promises";

export class CentralEmployeeService extends BaseService {
  private repository = new CentralEmployeeRepository();
  private s3Service = new S3Service();

  /* -------------------------------------------------------------------------- */
  /*                              GET / FIND                                    */
  /* -------------------------------------------------------------------------- */

  async getCentralEmployeeById(id: string) {
    // 1. Direct lookup by CentralEmployee.id (UUID)
    let employee = await this.repository.findById(id);

    // 2. Fallback: lookup by CentralEmployee.employeeId string
    if (!employee) {
      const byEmployeeId = await this.repository.findByEmployeeId(id);
      if (byEmployeeId) {
        employee = await this.repository.findById(byEmployeeId.id);
      }
    }

    // 3. Fallback: resolve Employee.id (UUID from employees list) → employeeId → CentralEmployee
    if (!employee) {
      const empRecord = await prisma.employee.findUnique({
        where: { id, isDeleted: false },
        select: { employeeId: true },
      });
      if (empRecord?.employeeId) {
        const byEmpId = await this.repository.findByEmployeeId(empRecord.employeeId);
        if (byEmpId) {
          employee = await this.repository.findById(byEmpId.id);
        }
      }
    }

    if (!employee) {
      throw new ErrorHandler("Central employee not found", 404);
    }
    return employee;
  }

  async getCentralEmployeeByEmployeeId(employeeId: string) {
    const employee = await this.repository.findByEmployeeId(employeeId);
    if (!employee) {
      throw new ErrorHandler("Central employee not found", 404);
    }
    return employee;
  }

  async listCentralEmployees(
    page: number,
    limit: number,
    filters?: {
      departmentId?: string;
      employeeStatus?: "ACTIVE" | "INACTIVE" | "TERMINATED" | "ONBOARDING";
      employmentType?: string;
      isExpat?: boolean;
      visaStatus?: string;
      search?: string;
    }
  ) {
    const where: Prisma.CentralEmployeeWhereInput = {};

    if (filters?.departmentId) where.departmentId = filters.departmentId;
    if (filters?.employeeStatus) where.employeeStatus = filters.employeeStatus;
    if (filters?.employmentType) where.employmentType = filters.employmentType as any;
    if (filters?.isExpat !== undefined) where.isExpat = filters.isExpat;
    if (filters?.visaStatus) where.visaStatus = filters.visaStatus as any;

    if (filters?.search) {
      where.OR = [
        { fullName: { contains: filters.search, mode: "insensitive" } },
        { nameWithInitials: { contains: filters.search, mode: "insensitive" } },
        { employeeId: { contains: filters.search, mode: "insensitive" } },
        { employeeNo: { contains: filters.search, mode: "insensitive" } },
        { nicOrPassport: { contains: filters.search, mode: "insensitive" } },
        { email: { contains: filters.search, mode: "insensitive" } },
        { contactNumber: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    const { items, totalCount } = await this.repository.findAllPaginated(
      page,
      limit,
      where
    );

    return {
      employees: items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  /* -------------------------------------------------------------------------- */
  /*                              CREATE                                        */
  /* -------------------------------------------------------------------------- */

  async createCentralEmployee(
    rawData: CreateCentralEmployeeInput,
    user?: { id: string; role: string; email: string },
    files?: Express.Multer.File[]
  ) {
    const data = CreateCentralEmployeeSchema.parse(rawData);

    return this.executeInTransaction(async (tx) => {
      // Check for duplicates
      const existingByEmail = await this.repository.findByEmail(data.email, tx);
      if (existingByEmail) {
        throw new ErrorHandler("Central employee with this email already exists", 409);
      }

      const existingByNic = await this.repository.findByNicOrPassport(data.nicOrPassport, tx);
      if (existingByNic) {
        throw new ErrorHandler("Central employee with this NIC/Passport already exists", 409);
      }

      const existingByContact = await this.repository.findByContactNumber(data.contactNumber, tx);
      if (existingByContact) {
        throw new ErrorHandler("Central employee with this contact number already exists", 409);
      }

      const existingByTin = await this.repository.findByTinNumber(data.tinNumber, tx);
      if (existingByTin) {
        throw new ErrorHandler("Central employee with this TIN number already exists", 409);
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
        departmentId,
        designationId,
        ...employeeFields
      } = data;

      // Build Prisma create input
      const createInput: Prisma.CentralEmployeeCreateInput = {
        ...employeeFields,
        department: { connect: { id: departmentId } },
        designation: { connect: { id: designationId } },
        visaImmigration: visaImmigration?.length
          ? {
            create: visaImmigration.map((v) => {
              const { previousPassports, previousResidenceVisas, ...visaFields } = v;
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
        educations: educations?.length
          ? { create: educations }
          : undefined,
        personalReferences: personalReferences?.length
          ? { create: personalReferences }
          : undefined,
        allowances: allowances?.length
          ? { create: allowances }
          : undefined,
        variablePays: variablePays?.length
          ? { create: variablePays }
          : undefined,
      };

      const employee = await this.repository.create(
        createInput,
        { includeRelations: true },
        tx
      );

      // Upload files to S3 and save document records
      if (files && files.length > 0 && user) {
        try {
          const uploadPromises = files.map(async (file) => {
            const fileBuffer = await fs.readFile(file.path);

            const documentType = FIELD_TO_DOCUMENT_TYPE[file.fieldname];

            if (!documentType) {
              console.warn(
                `Unknown field name: ${file.fieldname}, skipping file`
              );
              await fs.unlink(file.path);
              return null;
            }

            const s3Key = this.s3Service.generateEntityKey(
              "central-employees",
              employee.id,
              documentType
            );

            await this.s3Service.uploadFile({
              key: s3Key,
              body: fileBuffer,
              contentType: file.mimetype,
              metadata: {
                originalName: file.originalname,
                fieldName: file.fieldname,
                documentType: documentType,
                uploadedBy: user.id,
                employeeId: employee.id,
                uploadedAt: new Date().toISOString(),
              },
            });

            await fs.unlink(file.path);

            return {
              employeeId: employee.id,
              documentType: documentType,
              fileKey: s3Key,
              fileName: file.originalname,
              fileSize: file.size,
            };
          });

          const results = await Promise.all(uploadPromises);
          const dbData = results.filter((result) => result !== null);

          if (dbData.length > 0) {
            await this.repository.addManyDocuments(employee.id, dbData, tx);
          }
        } catch (error) {
          // Clean up local files if S3 upload fails
          await Promise.all(
            files.map((file) =>
              fs
                .unlink(file.path)
                .catch((err) =>
                  console.error(`Failed to delete ${file.path}:`, err)
                )
            )
          );
          throw error;
        }
      }

      return employee;
    }, "createCentralEmployee");
  }

  /* -------------------------------------------------------------------------- */
  /*                              UPDATE                                        */
  /* -------------------------------------------------------------------------- */

  async updateCentralEmployee(id: string, rawData: UpdateCentralEmployeeInput) {
    const data = UpdateCentralEmployeeSchema.parse(rawData);

    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ErrorHandler("Central employee not found", 404);
    }

    // Separate nested relations from main employee fields
    const {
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

    return this.executeInTransaction(async (tx) => {
      // Update main employee fields
      if (Object.keys(employeeFields).length > 0) {
        await tx.centralEmployee.update({
          where: { id },
          data: employeeFields,
        });
      }

      // Replace emergency contacts
      if (emergencyContacts) {
        await tx.centralEmployeeEmergencyContact.deleteMany({ where: { employeeId: id } });
        if (emergencyContacts.length > 0) {
          await tx.centralEmployeeEmergencyContact.createMany({
            data: emergencyContacts.map((c: any) => ({
              ...c,
              employeeId: id,
            })),
          });
        }
      }

      // Replace language skills
      if (languageSkills) {
        await tx.centralEmployeeLanguageSkill.deleteMany({ where: { employeeId: id } });
        if (languageSkills.length > 0) {
          await tx.centralEmployeeLanguageSkill.createMany({
            data: languageSkills.map((s: any) => ({
              ...s,
              employeeId: id,
            })),
          });
        }
      }

      // Replace computer skills
      if (computerSkills) {
        await tx.centralEmployeeComputerSkill.deleteMany({ where: { employeeId: id } });
        if (computerSkills.length > 0) {
          await tx.centralEmployeeComputerSkill.createMany({
            data: computerSkills.map((s: any) => ({
              ...s,
              employeeId: id,
            })),
          });
        }
      }

      // Replace previous employments
      if (previousEmployments) {
        await tx.centralEmployeePreviousEmployment.deleteMany({ where: { employeeId: id } });
        if (previousEmployments.length > 0) {
          await tx.centralEmployeePreviousEmployment.createMany({
            data: previousEmployments.map((e: any) => ({
              ...e,
              employeeId: id,
            })),
          });
        }
      }

      // Replace educations
      if (educations) {
        await tx.centralEmployeeEducation.deleteMany({ where: { employeeId: id } });
        if (educations.length > 0) {
          await tx.centralEmployeeEducation.createMany({
            data: educations.map((e: any) => ({
              ...e,
              employeeId: id,
            })),
          });
        }
      }

      // Replace personal references
      if (personalReferences) {
        await tx.centralEmployeePersonalReference.deleteMany({ where: { employeeId: id } });
        if (personalReferences.length > 0) {
          await tx.centralEmployeePersonalReference.createMany({
            data: personalReferences.map((r: any) => ({
              ...r,
              employeeId: id,
            })),
          });
        }
      }

      // Replace allowances
      if (allowances) {
        await tx.centralEmployeeAllowance.deleteMany({ where: { employeeId: id } });
        if (allowances.length > 0) {
          await tx.centralEmployeeAllowance.createMany({
            data: allowances.map((a: any) => ({
              ...a,
              employeeId: id,
            })),
          });
        }
      }

      // Replace variable pays
      if (variablePays) {
        await tx.centralEmployeeVariablePay.deleteMany({ where: { employeeId: id } });
        if (variablePays.length > 0) {
          await tx.centralEmployeeVariablePay.createMany({
            data: variablePays.map((v: any) => ({
              ...v,
              employeeId: id,
            })),
          });
        }
      }

      // Return updated employee with all relations
      return tx.centralEmployee.findUnique({
        where: { id },
        include: {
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
        },
      });
    }, "updateCentralEmployee");
  }

  async updateEmployeeStatus(id: string, rawData: { employeeStatus: string }) {
    const { employeeStatus } = UpdateCentralEmployeeStatusSchema.parse(rawData);

    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ErrorHandler("Central employee not found", 404);
    }

    return this.repository.updateEmployeeStatus(id, employeeStatus);
  }

  /* -------------------------------------------------------------------------- */
  /*                              DELETE                                        */
  /* -------------------------------------------------------------------------- */

  async deleteCentralEmployee(id: string) {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ErrorHandler("Central employee not found", 404);
    }

    return this.repository.delete(id);
  }

  /* -------------------------------------------------------------------------- */
  /*                           DOCUMENTS                                        */
  /* -------------------------------------------------------------------------- */

  async getAllDocuments(employeeId: string) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Central employee not found", 404);
    }

    const documents =
      await this.repository.getDocumentsByEmployeeId(employeeId);

    const documentsWithUrl = await Promise.all(
      documents.map(async (doc) => {
        try {
          const fileUrl = await this.s3Service.getCandidateDownloadUrl({
            candidateId: employeeId,
            fileRecord: { candidateId: employeeId, s3Key: doc.fileKey },
            expiresIn: 3600,
          });
          return { ...doc, fileUrl };
        } catch {
          return { ...doc, fileUrl: null };
        }
      })
    );

    const requiredTypes = [
      ...COMMON_REQUIRED_DOCUMENTS,
      ...(employee.isExpat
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

  async addDocument(
    employeeId: string,
    userId: string,
    role: string,
    file: Express.Multer.File,
    documentType: string
  ) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Central employee not found", 404);
    }

    const s3Key = this.s3Service.generateEntityKey(
      "central-employees",
      employeeId,
      documentType
    );

    const body = file.buffer ?? (await fs.readFile(file.path));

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

    const document = await this.repository.addDocument(employeeId, {
      documentType,
      fileName: file.originalname,
      fileKey: s3Key,
      fileSize: file.size,
      mimeType: file.mimetype,
    });

    return document;
  }

  async updateDocument(
    employeeId: string,
    documentId: string,
    userId: string,
    role: string,
    file: Express.Multer.File,
    documentType?: string
  ) {
    const employee = await this.repository.findById(employeeId);
    if (!employee) {
      throw new ErrorHandler("Central employee not found", 404);
    }

    const existingDoc = await this.repository.getDocumentById(documentId);
    if (!existingDoc || existingDoc.employeeId !== employeeId) {
      throw new ErrorHandler(
        "Document not found for this employee",
        404
      );
    }

    const docType = documentType || existingDoc.documentType;
    const s3Key = this.s3Service.generateEntityKey(
      "central-employees",
      employeeId,
      docType
    );

    const body = file.buffer ?? (await fs.readFile(file.path));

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

    const updated = await this.repository.updateDocument(documentId, {
      documentType: docType,
      fileName: file.originalname,
      fileKey: s3Key,
      fileSize: file.size,
      mimeType: file.mimetype,
    });

    return updated;
  }

  async deleteDocument(employeeId: string, documentId: string) {
    const document = await this.repository.getDocumentById(documentId);
    if (!document) {
      throw new ErrorHandler("Document not found", 404);
    }

    return this.repository.deleteDocument(documentId);
  }

  /* -------------------------------------------------------------------------- */
  /*                           STATS / DASHBOARD                                */
  /* -------------------------------------------------------------------------- */

  async getDashboardSummary() {
    return this.repository.getStatsByStatus();
  }
}
