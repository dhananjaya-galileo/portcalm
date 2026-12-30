// employee.repository.ts
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class EmployeeRepository {
  async findById(id: string) {
    return prisma.employee.findUnique({ where: { id, isDeleted: false } });
  }

  /**
   * Read-only summary of a former employee's previous employment, for the
   * Onboarding Reviewer / Approver / GM HR. Explicit select on purpose: the
   * Employee row also holds NIC/passport, bank, salary and address fields that
   * these roles must never receive. Do not widen this select without a
   * product decision.
   */
  async findPreviousEmploymentSummary(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
      select: {
        employeeId: true,
        employeeNo: true,
        divisionCode: true,
        subdivisionCode: true,
        designation: { select: { title: true } },
        commencementDate: true,
        joiningDate: true,
        contractEndDate: true,
        dateOfInactive: true,
        reasonForInactive: true,
        employmentStatus: true,
        remark: true,
        isBlacklisted: true,
        blacklistReason: true,
        blacklistedAt: true,
        rejoins: {
          orderBy: { rejoinDate: "desc" },
          select: {
            rejoinDate: true,
            previousInactiveDate: true,
            previousSubdivisionCode: true,
            previousDesignationId: true,
            remarks: true,
          },
        },
        resignations: {
          where: { status: "APPROVED" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            reason: true,
            confirmedLwd: true,
            effectiveDate: true,
            discontinuation: { select: { lastWorkingDay: true } },
          },
        },
      },
    });
  }

  async findByEmail(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.employee.findUnique({
      where: { email, isDeleted: false },
      select: { id: true, fullName: true, email: true, activeCarder: true },
    });
  }

  async findByNicOrPassport(nicOrPassport: string) {
    return prisma.employee.findUnique({
      where: { nicOrPassport, isDeleted: false },
      select: { id: true, fullName: true, email: true, activeCarder: true },
    });
  }

  /** Rejoin match — NIC/passport only. This is the sole identifier used to
   *  detect whether a new onboarding submission belongs to a former employee. */
  async findRejoinMatchByNic(nicOrPassport: string | undefined) {
    if (!nicOrPassport) return null;

    return prisma.employee.findFirst({
      where: { nicOrPassport, isDeleted: false },
      select: {
        id: true,
        fullName: true,
        email: true,
        employeeNo: true,
        nicOrPassport: true,
        divisionCode: true,
        subdivisionCode: true,
        activeCarder: true,
        candidateId: true,
        commencementDate: true,
        contractEndDate: true,
        dateOfInactive: true,
        isBlacklisted: true,
        blacklistReason: true,
        designationId: true,
      },
    });
  }

  async findByContactNumber(contactNumber: string) {
    return prisma.employee.findUnique({
      where: { contactNumber, isDeleted: false },
      select: { id: true, fullName: true, email: true, activeCarder: true },
    });
  }

  async findByTinNumber(tinNumber: string) {
    return prisma.employee.findUnique({
      where: { tinNumber, isDeleted: false },
      select: { id: true, fullName: true, email: true, activeCarder: true },
    });
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.employee.update({ where: { id }, data });
  }

  async findDocumentsByEmployeeId(employeeId: string) {
    return prisma.employeeDocument.findMany({
      where: { employeeId },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async getEmployeesByDepartmentAndDivisionScope(
    departmentId: string,
    productCodes: string[],
    lobCodes: string[],
  ) {
    return prisma.employee.findMany({
      where: {
        departmentId,
        divisionCode: { in: productCodes },
        subdivisionCode: { in: lobCodes },
        isDeleted: false,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        employeeId: true,
        employeeNo: true,
        activeCarder: true,
        isExpat: true,
        isSupervisor: true,
        designation: {
          select: {
            title: true,
          },
        },
        subordinateMappings: {
          select: {
            id: true,
            supervisor: {
              select: {
                name: true,
                email: true,
              }
            }
          }
        }
      },
    });
  }
}
