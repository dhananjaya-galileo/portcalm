import { Prisma } from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { Role } from "../../../config/roles";

export class GeneralContractRepository {
  async getEmployeesPaginated(
    role: Role,
    opts: {
      status?: "pending" | "approved";
      page: number;
      limit: number;
      search?: string;
    },
  ) {
    const isApprovedFilter =
      opts.status === "pending"
        ? false
        : opts.status === "approved"
          ? true
          : undefined;

    const salaryFilter = this.buildSalaryFilter(role);
    if (!salaryFilter) return { employees: [], totalCount: 0 };

    const searchFilter: Prisma.EmployeeWhereInput = opts.search?.trim()
      ? {
        OR: [
          { fullName: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
          { nameWithInitials: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
          { email: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
          { employeeId: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
          { employeeNo: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
          { nicOrPassport: { contains: opts.search.trim(), mode: Prisma.QueryMode.insensitive } },
        ],
      }
      : {};

    const where: Prisma.EmployeeWhereInput = {
      isDeleted: false,
      isExpat: true,
      ...salaryFilter,
      ...searchFilter,
      documents: {
        some: {
          documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
          ...(isApprovedFilter !== undefined && { isApproved: isApprovedFilter }),
        },
      },
    };

    const select = {
      id: true,
      fullName: true,
      nameWithInitials: true,
      employeeId: true,
      email: true,
      basicSalary: true,
      commencementDate: true,
      contractEndDate: true,
      employmentType: true,
      positionAppliedFor: true,
      designation: { select: { id: true, title: true } },
      documents: {
        where: { documentType: DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT },
        select: {
          id: true,
          fileName: true,
          fileKey: true,
          isApproved: true,
          approvedBy: true,
          approvedAt: true,
          contractEndDate: true,
          uploadedAt: true,
        },
      },
    };

    const skip = (opts.page - 1) * opts.limit;

    const [employees, totalCount] = await prisma.$transaction([
      prisma.employee.findMany({ where, select, orderBy: { createdAt: "desc" }, skip, take: opts.limit }),
      prisma.employee.count({ where }),
    ]);

    return { employees, totalCount };
  }

  private buildSalaryFilter(role: Role): Prisma.EmployeeWhereInput | null {
    switch (role) {
      case Role.CEO:
        return { basicSalary: { gt: "5000" } };
      case Role.COO:
        return { basicSalary: { gte: "3000", lte: "5000" } };
      case Role.GM:
      case Role.GENERAL_HR_MANAGER:
        return { OR: [{ basicSalary: { lt: "3000" } }, { basicSalary: "" }] };
      default:
        return null;
    }
  }
}
