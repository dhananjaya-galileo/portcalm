import {
  ApplicantType,
  OnboardingStatus,
  Prisma,
  RelationWithCandidate,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

/** Relations that may be newly added as a dependant. */
export const ADDABLE_DEPENDANT_RELATIONS: RelationWithCandidate[] = [
  RelationWithCandidate.SPOUSE,
  RelationWithCandidate.CHILDREN,
];

/** A dependant is any visaImmigration row on the employee other than the employee themself. */
const NON_SELF_RELATIONS: RelationWithCandidate[] = [
  RelationWithCandidate.SPOUSE,
  RelationWithCandidate.CHILDREN,
  RelationWithCandidate.DEPENDENT,
];
const DEPENDANT_FILTER: Prisma.EnumRelationWithCandidateNullableFilter = {
  in: NON_SELF_RELATIONS,
};

export class DependantRepository {
  findEmployeeById(employeeId: string) {
    return prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, fullName: true, isExpat: true, divisionCode: true, subdivisionCode: true },
    });
  }

  countDependants(employeeId: string) {
    return prisma.employeeVisaImmigration.count({
      where: {
        employeeId,
        relationWithCandidate: DEPENDANT_FILTER,
      },
    });
  }

  createDependant(
    employeeId: string,
    data: Omit<Prisma.EmployeeVisaImmigrationUncheckedCreateInput, "employeeId">,
  ) {
    return prisma.employeeVisaImmigration.create({
      data: { ...data, employeeId },
    });
  }

  findDependantById(id: string) {
    return prisma.employeeVisaImmigration.findUnique({ where: { id } });
  }

  updateDependant(
    id: string,
    data: Omit<Prisma.EmployeeVisaImmigrationUncheckedUpdateInput, "employeeId" | "relationWithCandidate">,
  ) {
    return prisma.employeeVisaImmigration.update({ where: { id }, data });
  }

  getEmployeeWithDependants(employeeId: string) {
    return prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        visaImmigration: {
          where: { relationWithCandidate: DEPENDANT_FILTER },
          include: {
            // Newest first: a replaced document adds a new row, and consumers pick the first match per type.
            documents: { orderBy: { uploadedAt: "desc" } },
            previousPassports: true,
            previousResidenceVisas: true,
          },
        },
      },
    });
  }

  addDependantDocument(data: {
    employeeId: string;
    visaImmigrationId: string;
    documentType: string;
    fileName: string;
    fileKey: string;
    fileSize?: number;
    mimeType?: string;
  }) {
    return prisma.employeeDocument.create({ data });
  }

  /** Dependant onboarding form for an employee in any status, if one was ever initiated. */
  findFormForEmployee(employeeId: string) {
    return prisma.onboardingForm.findFirst({
      where: {
        linkedEmployeeId: employeeId,
        applicantType: ApplicantType.DEPENDANT,
      },
    });
  }

  getFormWithTransactions(formId: string) {
    return prisma.onboardingForm.findUnique({
      where: { id: formId },
      include: {
        workflow: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
        transactions: {
          orderBy: { actedAt: "asc" },
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  async listByRoleAndStatus(params: {
    role: string;
    stepOrder: number;
    status: "pending" | "approved" | "reverted" | "corrections" | "total";
    search?: string;
    skip: number;
    take: number;
  }) {
    const { role, stepOrder, status, search, skip, take } = params;

    const baseWhere: Prisma.OnboardingFormWhereInput = {
      applicantType: ApplicantType.DEPENDANT,
      ...(search
        ? { candidateName: { contains: search, mode: "insensitive" } }
        : {}),
    };

    let where: Prisma.OnboardingFormWhereInput = baseWhere;

    if (status === "pending") {
      // Currently pending at this role's step, OR already approved by this role
      // (shown here too, with their full timeline, per requirement).
      where = {
        ...baseWhere,
        OR: [
          { currentStepOrder: stepOrder, status: OnboardingStatus.IN_PROGRESS },
          { transactions: { some: { role, action: "APPROVED" } } },
        ],
      };
    } else if (status === "approved") {
      where = {
        ...baseWhere,
        transactions: { some: { role, action: "APPROVED" } },
      };
    } else if (status === "reverted") {
      where = {
        ...baseWhere,
        transactions: { some: { role, action: "RETURNED" } },
      };
    } else if (status === "corrections") {
      // Currently sitting at this role's step, having arrived via a RETURNED
      // transaction from a later role (i.e. an incoming correction).
      where = {
        ...baseWhere,
        currentStepOrder: stepOrder,
        status: { notIn: [OnboardingStatus.APPROVED, OnboardingStatus.REJECTED] },
        transactions: { some: { action: "RETURNED", role: { not: role } } },
      };
    } else {
      // total: anything that has ever reached this role's step
      where = {
        ...baseWhere,
        OR: [
          { currentStepOrder: { gte: stepOrder } },
          { transactions: { some: { role } } },
        ],
      };
    }

    const [forms, total] = await Promise.all([
      prisma.onboardingForm.findMany({
        where,
        include: {
          transactions: { orderBy: { actedAt: "asc" } },
          employee: {
            select: {
              visaImmigration: {
                where: { relationWithCandidate: DEPENDANT_FILTER },
                select: {
                  id: true,
                  passportFullName: true,
                  relationWithCandidate: true,
                  passportNumber: true,
                  passportNationality: true,
                  passportDateExpiry: true,
                  dateOfBirth: true,
                  gender: true,
                },
              },
            },
          },
        },
        orderBy: { candidateName: "asc" },
        skip,
        take,
      }),
      prisma.onboardingForm.count({ where }),
    ]);

    return { forms, total };
  }
}
