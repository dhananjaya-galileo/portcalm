import * as path from "path";
import * as fs from "fs";
import pLimit from "p-limit";
import { prisma } from "../../../lib/prisma";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserSignService } from "../../user/services/userSign.service";
import { DivisionService } from "../../onboarding/services/division.service";
import { DepartmentService } from "../../onboarding/services/department.service";
import { RvWorkOrderService } from "./rvWorkorder.service";
import { VisaPenaltyService } from "./visaPenalty.service";
import { HcuWorkOrderRepository } from "../repository/hcuWorkorder.repository";
import {
  buildDateParts,
  formatSalary,
  formatShift,
  periodLabel,
  probationLabel,
  salaryInWords,
} from "../../../utils/date";
import { Role } from "../../../config/roles";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { GeneralContractRepository } from "../repository/generalContract.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { splitAddress } from "../../../utils/stringFormat.util";
import { randomUUID } from "crypto";

export class VisaDocumentService {
  private s3Service = new S3Service();
  private userSignService = new UserSignService();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private generalContractRepository = new GeneralContractRepository();
  private userRepository = new UserRepository();
  private divisionService = new DivisionService();
  private departmentService = new DepartmentService();
  private rvWorkOrderService = new RvWorkOrderService();
  private visaPenaltyService = new VisaPenaltyService();
  private hcuWorkOrderRepository = new HcuWorkOrderRepository();

  async generatePassportAcknowledgement(
    employeeId: string,
    onlyEmployee = false,
  ) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
    });

    if (!employee) {
      throw new ErrorHandler("Employee not found", 404);
    }

    // The RV batch carries over the HCU batch's purpose (ONBOARDING/RENEWAL).
    // Check the employee can go into an RV batch before saving anything, so a
    // failure doesn't leave the passport handed over with no RV batch.
    let hcuPurpose: "ONBOARDING" | "RENEWAL" = "ONBOARDING";
    if (!onlyEmployee) {
      hcuPurpose =
        (await this.hcuWorkOrderRepository.getEmployeeHcuBatchPurpose(employeeId)) ??
        "ONBOARDING";
      await this.rvWorkOrderService.assertEmployeeCanJoinBatch(
        employee.divisionCode,
        employee.subdivisionCode,
        employeeId,
        "EMPLOYEE",
        hcuPurpose,
      );
    }

    const templatePath = path.resolve(
      __dirname,
      "../templates/Passport_Acknowledgement.docx",
    );

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      employeeId,
      DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
    );

    const issueDate = buildDateParts(new Date());
    const baseFields = {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      full_name: employee.fullName,
      passport_no: employee.nicOrPassport || "",
      nationality: employee.nationality || "",
    };

    const contentType =
      "application/pdf"
    const mimeType = contentType;

    // Generate and upload acknowledgement for the main employee
    const mainBuffer = await DocumentService.generatePdf(
      templatePath,
      baseFields,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: mainBuffer,
      contentType: "application/pdf",
    });

    await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
      documentType: DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
      fileName: `${DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT}.pdf`,
      fileKey: s3Key,
      fileSize: mainBuffer.length,
      mimeType,
      contractEndDate: employee.contractEndDate,
    });

    // Mark employee passport as handed over
    await prisma.employee.update({
      where: { id: employeeId },
      data: { isPassportHandOvered: true },
    });

    // If onlyEmployee=true, skip dependants and RV work order
    if (onlyEmployee) {
      return {
        employeeId,
        fileKey: s3Key,
        dependantFileKeys: [],
      };
    }


    // Add candidate to RV work order and batch, carrying over the HCU
    // batch's purpose (ONBOARDING/RENEWAL) so the RV batch matches it.
    const rvResult = await this.rvWorkOrderService.addEmployeeWithBatch(
      employee.divisionCode,
      employee.subdivisionCode!,
      employeeId,
      hcuPurpose,
    );

    // The passport submission: check the penalty now (after the RV batch, which
    // decides RV / RRV). The DIE submission checks it again if none is created.
    const { penalty } = await this.visaPenaltyService.evaluateEmployeeAtPassportSubmission(employeeId);

    return {
      employeeId,
      fileKey: s3Key,
      rvWorkOrder: rvResult,
      penalty,
    };
  }

  async markEmployeePassportHandedOver(employeeId: string) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    await prisma.employee.update({
      where: { id: employeeId },
      data: { isPassportCollected: true },
    });
  }

  async markDependantPassportHandedOver(visaImmigrationId: string) {
    const vi = await prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
    });
    if (!vi) throw new ErrorHandler("Visa immigration record not found", 404);

    await prisma.employeeVisaImmigration.update({
      where: { id: visaImmigrationId },
      data: { isPassportCollected: true },
    });
  }

  async generateDependantPassportAcknowledgement(visaImmigrationId: string) {
    const visaImmigration = await prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
      include: { employee: true },
    });

    if (!visaImmigration) {
      throw new ErrorHandler("Visa immigration record not found", 404);
    }

    // If this is the employee's last dependant still to hand over a passport,
    // the employee goes into an RV DEPENDANT batch. Check that is possible
    // before saving anything, so a failure doesn't leave the passport handed
    // over with no RV batch.
    const otherRemainingDependants = await prisma.employeeVisaImmigration.count({
      where: {
        employeeId: visaImmigration.employeeId,
        relationWithCandidate: { not: "SELF" },
        id: { not: visaImmigrationId },
        isPassportHandOvered: { not: true },
      },
    });
    // Regenerating an already handed-over dependant's acknowledgement must not
    // add the employee to the RV batch again.
    const isLastDependant =
      otherRemainingDependants === 0 && visaImmigration.isPassportHandOvered !== true;
    let hcuPurpose: "ONBOARDING" | "RENEWAL" = "ONBOARDING";
    if (isLastDependant) {
      hcuPurpose =
        (await this.hcuWorkOrderRepository.getEmployeeHcuBatchPurpose(
          visaImmigration.employeeId,
        )) ?? "ONBOARDING";
      await this.rvWorkOrderService.assertEmployeeCanJoinBatch(
        visaImmigration.employee.divisionCode,
        visaImmigration.employee.subdivisionCode,
        visaImmigration.employeeId,
        "DEPENDANT",
        hcuPurpose,
      );
    }

    const templatePath = path.resolve(
      __dirname,
      "../templates/Passport_Acknowledgement.docx",
    );

    const s3Key = this.s3Service.generateEntityKey(
      "visa-immigration",
      visaImmigrationId,
      DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
    );

    const issueDate = buildDateParts(new Date());
    const fields = {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      full_name: visaImmigration.passportFullName || "",
      passport_no: visaImmigration.passportNumber || "",
      nationality: visaImmigration.passportNationality || "",
    };

    

    const buffer = await DocumentService.generatePdf(templatePath, fields);

    await this.s3Service.uploadFile({
      key: s3Key,
      body: buffer,
      contentType: "application/pdf",
    });

    await this.employeeMasterDataRepository.addEmployeeDocument(
      visaImmigration.employeeId,
      {
        documentType: DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
        fileName: `${DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT}.pdf`,
        fileKey: s3Key,
        fileSize: buffer.length,
        mimeType: "application/pdf",
        contractEndDate: visaImmigration.employee.contractEndDate,
      },
      visaImmigrationId,
    );

    await prisma.employeeVisaImmigration.update({
      where: { id: visaImmigrationId },
      data: { isPassportHandOvered: true },
    });

    // Once every dependant of this employee has their passport acknowledgement
    // handed over, push the employee into an RV DEPENDANT batch.
    let rvDependantBatch = null;
    if (isLastDependant) {
      rvDependantBatch = await this.rvWorkOrderService.addEmployeeToDependantBatch(
        visaImmigration.employee.divisionCode,
        visaImmigration.employee.subdivisionCode!,
        visaImmigration.employeeId,
        hcuPurpose,
      );
    }

    // The passport submission: check the dependant's penalty now (after the
    // RV batch, which decides RV / RRV)
    const { penalty } = await this.visaPenaltyService.evaluateAtPassportSubmission(visaImmigrationId);

    return {
      visaImmigrationId,
      fileKey: s3Key,
      rvDependantBatch,
      penalty,
    };
  }

  async generateGeneralContract(employeeId: string) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
    });

    if (!employee) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const approvedRvDoc = await prisma.employeeDocument.findFirst({
      where: {
        employeeId,
        documentType: {
          in: [
            DOCUMENT_TYPES.REQUEST_DIE_RV,
          ],
        },
        isApproved: true,
        ...(employee.contractEndDate && {
          contractEndDate: employee.contractEndDate,
        }),
      },
    });
    console.log("approved doc", approvedRvDoc)
    if (!approvedRvDoc) {
      throw new ErrorHandler(
        "RV application must be approved before generating the general contract.",
        400,
      );
    }

    const visaImmigration = await prisma.employeeVisaImmigration.findFirst({
      where: {
        employeeId,
        relationWithCandidate: "SELF",
      },
      include: {
        previousResidenceVisas: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    const designation = await this.departmentService.getDesignationById(
      employee.designationId,
    );

    const division = await this.divisionService.getDivisionByDivisionCode(
      employee.divisionCode,
    );

    const subDivision = employee.subdivisionCode
      ? await this.divisionService.getSubDivisionByLobCode(
        employee.subdivisionCode,
      )
      : null;

    const templatePath = path.resolve(
      __dirname,
      "../templates/General_Contract.docx",
    );

    // Determine salutation based on gender and marital status
    let salutationName = employee.nameWithInitials;
    if (employee.gender === "MALE") {
      salutationName = `Sir`;
    } else if (employee.gender === "FEMALE") {
      salutationName = `Madam`;
    } else {
      salutationName = `Sir / Madam`;
    }

    
    const effectiveStartDate = employee?.previousContractEndDate
      ? new Date(new Date(employee.previousContractEndDate).setDate(new Date(employee.previousContractEndDate).getDate() + 1))
      : employee.joiningDate || new Date();

    const joinDate = buildDateParts(new Date(effectiveStartDate));
    const contractEndDateRaw = new Date(employee.contractEndDate);
    contractEndDateRaw.setDate(contractEndDateRaw.getDate() - 1);
    const contractEndDate = buildDateParts(contractEndDateRaw);

    console.log("contract end date", employee.contractEndDate);
    console.log("commencement date", effectiveStartDate);

    const period = periodLabel(effectiveStartDate, employee.contractEndDate);
    console.log("period ----------", period);

    const docxBuffer = await DocumentService.generateDocxBuffer(templatePath, {
      jd: joinDate.day,
      jd_suffix: joinDate.suffix,
      jd_my: joinDate.monthyear,
      full_name: employee.fullName,
      address: splitAddress(employee.permanentAddress || ""),
      salutation: salutationName,
      designation: designation?.title || "",
      position: designation?.title || "",
      main_division: division?.companyName || "",
      work_location: employee.workLocation || "",
      period: periodLabel(effectiveStartDate, employee.contractEndDate),
      ced: contractEndDate.day,
      ced_suffix: contractEndDate.suffix,
      ced_my: contractEndDate.monthyear,
      salary: employee.basicSalary ? formatSalary(employee.basicSalary) : "",
      salary_in_words: employee.basicSalary
        ? salaryInWords(employee.basicSalary)
        : "",
      probation_period: probationLabel(Number(employee.probationPeriod) || 0),
      working_hr: subDivision?.shiftTime?.length
        ? formatShift(subDivision.shiftTime)
        : formatShift(employee.shiftTime) || "",
      sign: "<%%sign%>",
      sign_name: "<%sign_name%>",
      sign_deg: "<%sign_deg%>",
    });

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      employeeId,
      DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: docxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
      documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      fileName: `${DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT}.pdf`,
      fileKey: s3Key,
      fileSize: docxBuffer.length,
      mimeType: "application/pdf",
      contractEndDate: employee.contractEndDate,
    });

    return {
      employeeId,
      fileKey: s3Key,
    };
  }

  async approveGeneralContracts(
    employeeIds: string[],
    signatureFile: Express.Multer.File | undefined,
    approvedBy: { id: string; name: string },
  ) {
    let signatureTempPath: string;
    if (signatureFile) {
      const fileBuffer = fs.readFileSync(signatureFile.path);
      signatureTempPath = path.resolve(
        __dirname,
        `temp_gc_sign_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, fileBuffer);
    } else {
      const profileSignBuffer = await this.userSignService.getUserSignBuffer(
        approvedBy.id,
      );
      if (!profileSignBuffer) {
        throw new ErrorHandler(
          "Please upload your signature in the Profile section first.",
          400,
        );
      }
      signatureTempPath = path.resolve(
        __dirname,
        `temp_gc_sign_${randomUUID()}.png`,
      );
      fs.writeFileSync(signatureTempPath, profileSignBuffer);
    }

    const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approvedBy.id);

    const limit = pLimit(5);

    let results: {
      employeeId: string;
      status: string;
      fileKey?: string;
      error?: string;
    }[];

    console.log("Starting contract approval for employeeIds: ", employeeIds);
    try {
      results = await Promise.all(
        employeeIds.map((employeeId) =>
          limit(async () => {
            const tempDocxPath = path.resolve(
              __dirname,
              `temp_gc_${employeeIds}_${randomUUID()}.docx`,
            );
            try {
              const employee = await prisma.employee.findUnique({
                where: { id: employeeId, isDeleted: false },
                select: { contractEndDate: true },
              });

              const approvedRvDoc = await prisma.employeeDocument.findFirst({
                where: {
                  employeeId,
                  documentType: {
                    in: [
                      DOCUMENT_TYPES.REQUEST_DIE_RV,
                      DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT,
                    ],
                  },
                  isApproved: true,
                  ...(employee?.contractEndDate && {
                    contractEndDate: employee.contractEndDate,
                  }),
                },
              });

              if (!approvedRvDoc) {
                return {
                  employeeId,
                  status: "failed",
                  error: "RV application must be approved before approving the general contract.",
                };
              }

              const document = await prisma.employeeDocument.findFirst({
                where: {
                  employeeId,
                  documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
                  ...(employee?.contractEndDate && {
                    contractEndDate: employee.contractEndDate,
                  }),
                },
              });

              if (!document) {
                return {
                  employeeId,
                  status: "failed",
                  error: "General contract document not found",
                };
              }

              if (document.isApproved) {
                return {
                  employeeId,
                  status: "failed",
                  error: "General contract already approved",
                };
              }


              console.log("Signing document | employeeId: ", document.employeeId, " fileKey: ", document.fileKey);

              const { buffer: docxBuffer } = await this.s3Service.getFileByKey(
                document.fileKey,
              );

              // If already a signed PDF from a previous partial run, skip
              const isPdf =
                docxBuffer[0] === 0x25 &&
                docxBuffer[1] === 0x50 &&
                docxBuffer[2] === 0x44 &&
                docxBuffer[3] === 0x46; // %PDF

              console.log(`Document format check | isPdf: ${isPdf} | employeeId: ${document.employeeId} | fileKey: ${document.fileKey}`
              );
              if (isPdf) {
                console.log(
                  `Document already a PDF, skipping | fileKey: ${document.fileKey}`,
                );
                return {
                  employeeId,
                  status: "approved",
                  fileKey: document.fileKey,
                };
              }

              fs.writeFileSync(tempDocxPath, docxBuffer);

              const signedPdfBuffer =
                await DocumentService.generatePdfWithSignature(
                  tempDocxPath,
                  { sign_name: approvedBy.name, sign_deg: approverRoleDisplayName || "" },
                  { sign: signatureTempPath },
                );

              if (!signedPdfBuffer || signedPdfBuffer.length === 0) {
                throw new ErrorHandler("Error while signing document", 400);
              }

              await this.s3Service.uploadFile({
                key: document.fileKey,
                body: signedPdfBuffer,
                contentType: "application/pdf",
              });

              await prisma.employeeDocument.update({
                where: { id: document.id },
                data: {
                  isApproved: true,
                  approvedBy: approvedBy.id,
                  approvedAt: new Date(),
                },
              });

              return {
                employeeId,
                status: "approved",
                fileKey: document.fileKey,
              };
            } catch (err: any) {
              return {
                employeeId,
                status: "failed",
                error: err.message || "Unknown error",
              };
            } finally {
              if (fs.existsSync(tempDocxPath)) {
                fs.unlinkSync(tempDocxPath);
              }
            }
          }),
        ),
      );
    } finally {
      if (fs.existsSync(signatureTempPath)) {
        fs.unlinkSync(signatureTempPath);
      }
    }

    console.log("results ^^^^^^^^^^^^^^^^^^^^^", results)
    // Update onboarding form status to APPROVED for successfully approved EXPAT candidates
    // (form ID == candidate ID)
    const approvedEmployeeIds = results
      .filter((r) => r.status === "approved")
      .map((r) => r.employeeId);

    if (approvedEmployeeIds.length > 0) {
      const expatEmployees = await prisma.employee.findMany({
        where: {
          isDeleted: false,
          id: { in: approvedEmployeeIds },
          isExpat: true,
        },
        select: { id: true },
      });

      const expatIds = expatEmployees.map((c) => c.id);

      if (expatIds.length > 0) {
        await prisma.onboardingForm.updateMany({
          where: { id: { in: expatIds } },
          data: { status: "APPROVED" },
        });
      }
    }

    return results;
  }

  async getGeneralContractEmployes(
    role: Role,
    status?: "pending" | "approved",
    opts: { page: number; limit: number; search?: string } = { page: 1, limit: 10 },
  ) {
    const { employees, totalCount } =
      await this.generalContractRepository.getEmployeesPaginated(role, {
        status,
        ...opts,
      });

    // Filter documents to only the one matching the employee's current contract end date
    const result = employees.map((emp) => ({
      ...emp,
      documents: emp.documents.filter(
        (doc) =>
          emp.contractEndDate &&
          doc.contractEndDate?.getTime() === emp.contractEndDate?.getTime(),
      ),
    }));

    const totalPages = Math.ceil(totalCount / opts.limit) || 1;
    return { employees: result, totalCount, totalPages };
  }

  async getGeneralContractPdfUrl(employeeId: string): Promise<string> {
    const document = await prisma.employeeDocument.findFirst({
      where: {
        employeeId,
        documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
      },
    });
    if (!document?.fileKey) {
      throw new ErrorHandler(
        "General contract not found for this candidate",
        404,
      );
    }
    return document.fileKey;
  }
}
